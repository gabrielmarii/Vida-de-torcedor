// Duelo ao vivo: convite, relógio em comum e troca de respostas. As duas telas montam a mesma partida (engine/duel.ts);
// pelo servidor só passam o convite, a hora do início e as respostas de cada um.
import { create } from 'zustand';
import { buildDuel, duelCheck, duelClubs, duelPoints, duelResult, type DuelAnswer, type DuelAnswers, type DuelScript } from '../engine/duel';
import { recordDuel } from '../engine/duelLife';
import { useGame } from '../store/gameStore';
import { logError } from '../store/errorLog';
import type { Backend } from './backend';
import { currentBackend, currentUser, explain, useOnline } from './online';

export interface DuelRow {
  id: string;
  host: string; guest: string;
  hostName: string; guestName: string;
  home: string; away: string;
  seed: number;
  check: number;
  status: 'convite' | 'marcado' | 'recusado' | 'cancelado';
  /** relógio do servidor (ms) */
  createdAt: number;
  startAt: number | null;
}
type DuelApi = Pick<Backend, 'serverNow' | 'createDuel' | 'myDuels' | 'replyDuel' | 'cancelDuel' | 'sendAnswer' | 'duelAnswers'>;

export const INVITE_MS = 2 * 60_000;
/** o servidor aceita respostas até 2 s depois do fim; só depois disso o resultado é o mesmo nos dois aparelhos */
const GRACE_MS = 4_000;

export interface ActiveDuel { row: DuelRow; script: DuelScript; mine: DuelAnswers; theirs: DuelAnswers; done: boolean }
interface DuelState {
  /** relógio do servidor menos o do aparelho */
  offset: number;
  /** convite que mandei e espera resposta */
  waiting: DuelRow | null;
  /** convite recebido */
  invite: DuelRow | null;
  active: ActiveDuel | null;
  /** última vez que o servidor respondeu durante o duelo (relógio do aparelho) */
  seenAt: number;
  open: boolean;
  busy: boolean;
  error: string;
}
export const useDuel = create<DuelState>(() => ({ offset: 0, waiting: null, invite: null, active: null, seenAt: 0, open: false, busy: false, error: '' }));
const set = useDuel.setState;
const get = useDuel.getState;

export const duelNow = (): number => Date.now() + get().offset;
export const duelTime = (a: ActiveDuel): number => duelNow() - (a.row.startAt ?? Infinity);
export const foeOf = (row: DuelRow): { uid: string; name: string } => (row.host === currentUser() ? { uid: row.guest, name: row.guestName } : { uid: row.host, name: row.hostName });

/** Acerta o relógio: usa a medida de ida e volta mais rápida. */
async function syncClock(api: DuelApi): Promise<void> {
  let best = Infinity;
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    const server = await api.serverNow();
    const trip = Date.now() - t0;
    if (trip < best) { best = trip; set({ offset: Math.round(server + trip / 2 - Date.now()) }); }
  }
}
async function guarded(f: (api: DuelApi) => Promise<void>): Promise<boolean> {
  const api = currentBackend();
  if (!api || get().busy) return false;
  set({ busy: true, error: '' });
  try { await f(api); return true; } catch (e) { set({ error: await explain(e) }); return false; } finally { set({ busy: false }); }
}

export const myClub = (): string => useGame.getState().game?.character.clubId ?? useOnline.getState().profile?.clubId ?? '';
/** Chama um amigo. `club`: o time escolhido para este duelo (sem escolha, o do coração). */
export const challenge = (guest: string, guestClub: string, club?: string) => guarded(async (api) => {
  const me = useOnline.getState().profile;
  const mine = club || myClub();
  if (!me || !mine || !guestClub) throw new Error('sem time');
  await syncClock(api);
  const seed = crypto.getRandomValues(new Uint32Array(1))[0] % 2_000_000_000;
  const [home, away] = duelClubs(mine, guestClub, seed);
  const script = buildDuel({ seed, home, away });
  const row = await api.createDuel({ guest, home, away, seed, check: duelCheck(script), ms: script.end });
  set({ waiting: row, active: null, open: true });
  if (row.status === 'marcado') begin(row); // o amigo me chamou no mesmo instante
});
export const cancelChallenge = () => guarded(async (api) => {
  const w = get().waiting;
  set({ waiting: null, open: false });
  if (w) await api.cancelDuel(w.id);
});
export const replyInvite = (accept: boolean) => guarded(async (api) => {
  const row = get().invite;
  if (!row) return;
  if (accept) {
    if (!sameMatch(row)) {
      await api.replyDuel(row.id, false);
      set({ invite: null });
      useGame.getState().toast(OLD_VERSION, false);
      return;
    }
    await syncClock(api);
  }
  await api.replyDuel(row.id, accept);
  set({ invite: null });
  if (accept) await check(api); // já vem com a hora do início
});

/** Guarda a resposta na hora e manda; se a internet falhar, tenta de novo até o fim da partida. */
const unsent = new Map<string, { id: string; step: string; a: DuelAnswer }>();
export function answer(step: string, pick: number): void {
  const a = get().active;
  const s = a?.script.steps.find((x) => x.id === step);
  if (!a || !s || a.mine[step]) return;
  const t = duelTime(a);
  if (t < s.at || t >= s.close) return;
  const given = { pick, ms: Math.round(t - s.at) };
  set({ active: { ...a, mine: { ...a.mine, [step]: given } } });
  unsent.set(`${a.row.id}/${step}`, { id: a.row.id, step, a: given });
  void flush();
}
async function flush(): Promise<void> {
  const api = currentBackend();
  if (!api) return;
  for (const [k, u] of [...unsent]) {
    try { await api.sendAnswer(u.id, u.step, u.a); unsent.delete(k); } catch (e) {
      if (e && typeof e === 'object' && 'kind' in e) unsent.delete(k); // o servidor recusou: não adianta insistir
      else logError('duelo', e);
    }
  }
}

const OLD_VERSION = 'Vocês estão em versões diferentes do jogo. Atualizem os dois e tentem de novo.';
/** Este aparelho monta a mesma partida que o do amigo? (versões diferentes do jogo podem ter outros elencos) */
function sameMatch(row: DuelRow): boolean {
  try { return duelCheck(buildDuel(row)) === row.check; } catch { return false; } // clube que esta versão não conhece
}
function begin(row: DuelRow, answers: Record<string, DuelAnswers> = {}): void {
  if (!sameMatch(row)) {
    markFinished(row.id);
    set({ waiting: null, invite: null, open: false });
    useGame.getState().toast(OLD_VERSION, false);
    return;
  }
  useGame.getState().setSpeed(0); // a vida do torcedor espera o duelo
  set({ active: { row, script: buildDuel(row), mine: answers[currentUser()] ?? {}, theirs: answers[foeOf(row).uid] ?? {}, done: false }, waiting: null, invite: null, open: true, seenAt: Date.now() });
}

/** Procura novidades: convite, resposta ao meu convite ou um duelo em andamento (volta depois de fechar o jogo). */
async function check(api: DuelApi): Promise<void> {
  const rows = (await api.myDuels()).sort((a, b) => b.createdAt - a.createdAt);
  const me = currentUser();
  const { waiting, active } = get();
  if (active) return;
  if (waiting) {
    const row = rows.find((r) => r.id === waiting.id);
    if (row?.status === 'marcado') { begin(row); return; }
    const expired = duelNow() - waiting.createdAt > INVITE_MS;
    if (row?.status === 'recusado' || expired) {
      set({ waiting: null, open: false });
      useGame.getState().toast(expired ? `${waiting.guestName} não respondeu ao duelo.` : `${waiting.guestName} não pode jogar agora.`, false);
      if (expired) await api.cancelDuel(waiting.id);
    }
    return;
  }
  const running = rows.find((r) => r.status === 'marcado' && r.startAt !== null && !readFinished().includes(r.id));
  // passou um pouco do fim? ainda abre, para o resultado entrar na vida do torcedor
  if (running && duelNow() - running.startAt! < 6 * 60_000) { begin(running, await api.duelAnswers(running.id)); return; }
  const invite = rows.find((r) => r.status === 'convite' && r.guest === me && duelNow() - r.createdAt < INVITE_MS) ?? null;
  if (invite?.id !== get().invite?.id) set({ invite });
}
/** Duelos já encerrados neste aparelho: não reabrem, nem depois de fechar o jogo ou trocar de save. */
const FINISHED = 'minha-vida-meu-futebol:duelos';
function readFinished(): string[] {
  try { const v = JSON.parse(localStorage.getItem(FINISHED) ?? '[]') as unknown; return Array.isArray(v) ? v as string[] : []; } catch { return []; }
}
function markFinished(id: string): void {
  try { localStorage.setItem(FINISHED, JSON.stringify([id, ...readFinished()].slice(0, 10))); } catch { /* sem espaço: no máximo o resultado reaparece */ }
}

/** Durante a partida: respostas do amigo; no fim, fecha o placar e leva o resultado para a vida. */
async function follow(api: DuelApi): Promise<void> {
  const a = get().active;
  if (!a || a.done) return;
  await flush();
  const t = duelTime(a);
  const all = await api.duelAnswers(a.row.id);
  const theirs = all[foeOf(a.row).uid] ?? {};
  const cur = get().active;
  if (!cur || cur.row.id !== a.row.id) return;
  const done = t >= a.script.end + GRACE_MS;
  // no fim vale o que o servidor guardou: é o que o amigo também vê
  const next = { ...cur, theirs, done, mine: done ? all[currentUser()] ?? {} : cur.mine };
  set({ active: next, seenAt: Date.now() });
  if (done) finish(next);
}
function finish(a: ActiveDuel): void {
  markFinished(a.row.id);
  unsent.clear();
  const mine = duelPoints(a.script, a.mine);
  const theirs = duelPoints(a.script, a.theirs);
  const foe = foeOf(a.row);
  if (!useGame.getState().game) return;
  useGame.getState().act((s) => recordDuel(s, { id: a.row.id, foe: foe.uid, foeName: foe.name, home: a.row.home, away: a.row.away, score: a.script.final, mine, theirs, result: duelResult(mine, theirs) }));
}
/** Fecha o resultado; no meio da partida só minimiza (continua valendo). */
export function closeDuel(): void {
  set(get().active?.done ? { active: null, open: false } : { open: false });
}
export function rematch(): void {
  const a = get().active;
  if (!a?.done) return;
  const { uid } = foeOf(a.row);
  const club = useOnline.getState().friends?.find((f) => f.uid === uid)?.profile?.clubId;
  void challenge(uid, club || (a.row.host === currentUser() ? a.row.away : a.row.home), a.row.host === currentUser() ? a.row.home : undefined);
}

// ---------- Verificação periódica ----------
let last = 0;
let running = false;
let synced = false;
/** De quanto em quanto tempo falar com o servidor: rápido só quando há duelo ou convite no ar. */
export const pollEvery = (): number => {
  const { active, waiting } = get();
  if (active) return active.done ? Infinity : 1_500;
  return waiting ? 2_000 : 20_000;
};
export async function duelPoll(now = Date.now()): Promise<void> {
  const api = currentBackend();
  if (running || !api || useOnline.getState().status !== 'dentro' || now - last < pollEvery()) return;
  running = true;
  last = now;
  try {
    if (!synced) { await syncClock(api); synced = true; }
    await (get().active ? follow(api) : check(api));
  } catch (e) { logError('duelo', e); } finally { running = false; }
}
export function initDuels(): void {
  useOnline.subscribe((s, old) => {
    if (s.status !== old.status && s.status === 'entrar') { synced = false; set({ waiting: null, invite: null, active: null, open: false, error: '' }); }
  });
  setInterval(() => { if (!document.hidden || get().active) void duelPoll(); }, 500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = 0; void duelPoll(); } });
}
