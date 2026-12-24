// Estado do modo online: conta, jogos na nuvem e amigos. O jogo continua funcionando inteiro sem isto.
import { create } from 'zustand';
import { fanStats } from '../engine/fanCard';
import type { GameState } from '../engine/types';
import { importSave, useGame } from '../store/gameStore';
import { activeSlotId, listSlots, readSlot, renameSlot, serializeGame, type SlotMeta } from '../store/saves';
import { logError } from '../store/errorLog';
import type { Backend, CloudSave, Friend, Profile } from './backend';
import { ONLINE_CONFIG, onlineAvailable } from './config';
import { pack, unpack } from './gzip';

const KEY = 'minha-vida-meu-futebol:online';
/** Envio automático: a cada tanto tempo jogando, e ao sair do app se já passou um pouco do último. */
export const AUTO_EVERY_MS = 10 * 60_000;
export const LEAVE_EVERY_MS = 3 * 60_000;
const CLOUD_SLOTS = 10;

/** Ligação entre um jogo do aparelho e o mesmo jogo na nuvem. */
export interface Link {
  slot: string;
  gameId: string;
  /** versão da nuvem que este aparelho conhece */
  rev: number;
  /** número da gravação local que foi enviada */
  seq: number;
  at: number;
  /** cópia antiga, trocada pela da nuvem: não vai mais sozinha */
  off?: boolean;
}
interface Local { uid: string; code: string; auto: boolean; links: Record<string, Link> }

export type Status = 'fechado' | 'abrindo' | 'entrar' | 'convite' | 'dentro' | 'erro';
export interface Conflict { slotId: string; save: CloudSave }
interface OnlineState {
  status: Status;
  email: string;
  code: string;
  auto: boolean;
  /** null: ainda não carregou */
  saves: CloudSave[] | null;
  friends: Friend[] | null;
  profile: Profile | null;
  busy: boolean;
  /** último problema para mostrar na tela */
  error: string;
  conflict: Conflict | null;
  /** janela Online aberta fora do jogo (Meus jogos, criação) */
  open: boolean;
  setOpen: (o: boolean) => void;
}
const CLEAR = { code: '', saves: null, friends: null, profile: null, conflict: null, error: '' };
export const useOnline = create<OnlineState>((set) => ({
  status: 'fechado', email: '', auto: true, busy: false, open: false, ...CLEAR, setOpen: (open) => set({ open }),
}));
const set = useOnline.setState;
const get = useOnline.getState;

// ---------- Memória do aparelho ----------
function readLocal(): Local | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Local | null;
    return v && typeof v.uid === 'string' ? { ...v, links: v.links ?? {} } : null;
  } catch { return null; }
}
function patchLocal(f: (l: Local) => void): void {
  const l = readLocal();
  if (!l) return;
  f(l);
  try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* sem espaço: a próxima verificação resolve */ }
}
/** Começa a memória deste aparelho para a conta; outra conta recomeça do zero. */
function openLocal(uid: string, code: string): void {
  const old = readLocal();
  const l: Local = old?.uid === uid ? { ...old, code } : { uid, code, auto: true, links: {} };
  try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* idem */ }
  set({ auto: l.auto });
}
export const linkOf = (slotId: string): Link | undefined => readLocal()?.links[slotId];
const setLink = (slotId: string, link: Link) => patchLocal((l) => { l.links[slotId] = link; });
export function setAuto(auto: boolean) { patchLocal((l) => { l.auto = auto; }); set({ auto }); }

// ---------- Ligação com o servidor ----------
let backend: Backend | null = null;
let mod: Promise<typeof import('./backend')> | null = null;
let userId = '';
const load = () => (mod ??= import('./backend').catch((e: unknown) => { mod = null; throw e; }));

export const currentBackend = (): Backend | null => backend;
export const currentUser = (): string => userId;

/** Mensagem para o jogador; o detalhe técnico vai para o relatório do aparelho. */
export async function explain(e: unknown): Promise<string> {
  logError('online', e);
  try { return (await load()).friendlyError(e); } catch { return 'Sem internet agora.'; }
}
/** Executa uma ação da tela com "aguarde" e erro em português. */
async function act(f: (b: Backend) => Promise<void>): Promise<boolean> {
  if (get().busy || !backend) return false;
  set({ busy: true, error: '' });
  try { await f(backend); return true; } catch (e) { set({ error: await explain(e) }); return false; } finally { set({ busy: false }); }
}

/** Liga o modo online. Na abertura só roda se este aparelho já entrou numa conta. */
export async function startOnline(): Promise<void> {
  if (!onlineAvailable() || !['fechado', 'erro'].includes(get().status)) return;
  set({ status: 'abrindo', error: '' });
  try {
    if (!backend) {
      attach((await load()).createBackend(ONLINE_CONFIG!));
      return; // o login guardado responde em onUser
    }
    await enter();
  } catch (e) { set({ status: 'erro', error: await explain(e) }); }
}
export function attach(b: Backend): void {
  backend = b;
  b.onUser((u) => {
    userId = u?.uid ?? '';
    set({ ...CLEAR, email: u?.email ?? '', status: u ? 'abrindo' : 'entrar' });
    if (u) void enter();
  });
}
/** Conta aberta: descobre se a pessoa já está no grupo. Sem internet, usa o que o aparelho lembra. */
async function enter(): Promise<void> {
  const b = backend!;
  const who = userId;
  if (!who) { set({ status: 'entrar' }); return; }
  try {
    let code = await b.membership();
    if (who !== userId) return; // trocou de conta no meio
    const fresh = !code && newcomer;
    newcomer = null;
    if (fresh) {
      try { code = await b.join(fresh.name, fresh.invite); } catch (e) { const error = await explain(e); if (who === userId) set({ status: 'convite', error }); return; }
    }
    if (!code) { set({ status: 'convite' }); return; }
    await inside(who, code, !!fresh);
    checkNewer();
  } catch (e) {
    const known = readLocal();
    const error = await explain(e);
    if (who !== userId) return;
    if (known?.uid === who) set({ status: 'dentro', code: known.code, auto: known.auto, error });
    else set({ status: 'erro', error });
  }
}

async function inside(who: string, code: string, fresh: boolean): Promise<void> {
  openLocal(who, code);
  set({ status: 'dentro', code });
  await refresh();
  if (fresh) void autoUpload(0); // o jogo aberto já fica guardado
}

// ---------- Conta ----------
/** Conta que acabou de ser criada: assim que o login abrir, entra no grupo com este nome e convite. */
let newcomer: { name: string; invite: string } | null = null;
const cleanName = (n: string) => n.trim().slice(0, 30);
export const signUp = (name: string, email: string, pass: string, invite: string) => act(async (b) => {
  newcomer = { name: cleanName(name), invite };
  try { await b.signUp(email, pass, invite); } catch (e) { newcomer = null; throw e; }
});
export const signIn = (email: string, pass: string) => act((b) => b.signIn(email, pass));
export const signOut = () => act(async (b) => { await b.signOut(); });
/** Conta que ficou sem entrar no grupo (a internet caiu no meio do cadastro). */
export const join = (name: string, invite: string) => act(async (b) => inside(userId, await b.join(cleanName(name), invite), true));
export const deleteAccount = (pass: string) => act(async (b) => {
  await b.deleteAccount(pass);
  try { localStorage.removeItem(KEY); } catch { /* sem acesso */ }
});

// ---------- Amigos ----------
export async function refresh(): Promise<void> {
  const b = backend;
  if (!b || get().status !== 'dentro') return;
  const who = userId;
  try {
    const [saves, friends, profile] = await Promise.all([b.listSaves(), b.listFriends(), b.myProfile()]);
    if (who === userId) set({ saves, friends, profile, error: '' });
  } catch (e) { const error = await explain(e); if (who === userId) set({ error }); }
}
export const addFriend = (code: string) => act(async (b) => {
  const name = await b.addFriend(code);
  useGame.getState().toast(`${name} agora é seu amigo online.`);
  set({ friends: await b.listFriends() });
});
const newCode = (code: string) => { patchLocal((l) => { l.code = code; }); set({ code }); };
export const removeFriend = (uid: string) => act(async (b) => {
  newCode(await b.removeFriend(uid));
  set({ friends: await b.listFriends() });
});
export const changeCode = () => act(async (b) => newCode(await b.changeCode()));

/** Atualiza o cartão que os amigos veem (só com o jogo escolhido para aparecer). */
async function publish(b: Backend, g: GameState, gameId: string, force = false): Promise<void> {
  const cur = get().profile ?? await b.myProfile();
  if (!cur || (!force && cur.gameId && cur.gameId !== gameId)) return;
  const p = { name: cur.name, clubId: g.character.clubId, cityId: g.location.cityId, season: g.league.season, gameNow: Math.max(0, g.now), gameId, stats: fanStats(g) };
  await b.publish(p);
  set({ profile: { ...p, at: Date.now() } });
}
/** Faz o jogo aberto ser o que aparece no ranking. */
export const showThisGame = () => act(async (b) => {
  const g = useGame.getState().game;
  const id = activeSlotId();
  if (g && id) await publish(b, g, linkOf(id)?.gameId ?? id, true);
});

// ---------- Jogos na nuvem ----------
const device = (): string => (/Android/.test(navigator.userAgent) ? 'Celular Android' : /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone/iPad' : 'Computador');
const slotMeta = (id: string): SlotMeta | undefined => listSlots().find((s) => s.id === id);

export type UploadResult = 'ok' | 'conflito' | 'cheio' | 'nada';
/**
 * Envia um jogo do aparelho. Nunca troca uma versão da nuvem que este aparelho não conhecia: devolve 'conflito',
 * e só com `force` (escolha do jogador) a versão daqui vence.
 */
async function upload(b: Backend, slotId: string, force = false): Promise<UploadResult> {
  const local = slotMeta(slotId);
  if (!local) return 'nada';
  const game = activeSlotId() === slotId ? useGame.getState().game : null;
  const seq = local.seq ?? 0;
  const json = game ? serializeGame(game) : await readSlot(slotId);
  if (!json) return 'nada';
  const saves = await b.listSaves();
  set({ saves });
  const link = linkOf(slotId);
  const gameId = link?.gameId ?? slotId;
  // o lugar da nuvem pode ter sido apagado e reusado por outro jogo: vale o gameId
  const cur = saves.find((s) => s.gameId === gameId) ?? null;
  if (cur && !force && cur.rev !== link?.rev) { set({ conflict: { slotId, save: cur } }); return 'conflito'; }
  const slot = cur?.slot ?? Array.from({ length: CLOUD_SLOTS }, (_, i) => String(i)).find((n) => !saves.some((s) => s.slot === n));
  if (slot === undefined) return 'cheio';
  const info = {
    name: local.name.slice(0, 40), player: local.player.slice(0, 80), clubId: local.clubId, cityId: local.cityId,
    season: local.season, gameNow: local.now, balance: local.balance, device: device(), gameId,
  };
  let rev: number;
  try { rev = await b.putSave(slot, cur, info, await pack(json)); } catch (e) {
    if (e && typeof e === 'object' && 'kind' in e && e.kind === 'conflito') {
      const now = (await b.listSaves()).find((s) => s.gameId === gameId);
      if (now) { set({ conflict: { slotId, save: now } }); return 'conflito'; }
    }
    throw e;
  }
  setLink(slotId, { slot, gameId, rev, seq, at: Date.now() });
  set({ saves: await b.listSaves(), conflict: get().conflict?.slotId === slotId ? null : get().conflict });
  if (game) await publish(b, game, gameId);
  return 'ok';
}

const RESULT_MSG: Partial<Record<UploadResult, string>> = {
  cheio: `A nuvem guarda ${CLOUD_SLOTS} jogos. Apague um para enviar outro.`,
  nada: 'Não consegui ler esse jogo.',
};
let uploading = false;
export const uploadSlot = (slotId: string, force = false) => act(async (b) => {
  if (uploading) throw new Error('já enviando');
  uploading = true;
  try {
    const r = await upload(b, slotId, force);
    if (RESULT_MSG[r]) set({ error: RESULT_MSG[r] });
    else if (r === 'ok') useGame.getState().toast('Jogo guardado na nuvem.');
  } finally { uploading = false; }
});

/** Envio sozinho do jogo aberto, sem avisos. `every`: tempo mínimo desde o último envio. */
export async function autoUpload(every: number): Promise<UploadResult | null> {
  const id = activeSlotId();
  const { status, auto, conflict } = get();
  if (!backend || status !== 'dentro' || !auto || !id || !useGame.getState().game || uploading || conflict) return null;
  const link = linkOf(id);
  if (link?.off || (link && (link.seq === slotMeta(id)?.seq || Date.now() - link.at < every))) return null;
  uploading = true;
  try { return await upload(backend, id); } catch (e) { logError('online', e); return null; } finally { uploading = false; }
}

/** Baixa como jogo NOVO e abre. Se já existia aqui, a cópia antiga fica guardada, sem ir mais para a nuvem. */
export const downloadSave = (save: CloudSave) => act(async (b) => {
  const json = await unpack(await b.getSave(save));
  if (!await importSave(json, save.name)) throw new Error('save inválido ou sem espaço');
  const id = activeSlotId()!;
  for (const [old, link] of Object.entries(readLocal()?.links ?? {})) {
    if (link.gameId !== save.gameId || link.off) continue;
    // vira outro jogo: se a pessoa mandar a cópia para a nuvem, ela não disputa lugar com a versão nova
    setLink(old, { ...link, off: true, gameId: `${old}-${save.rev}` });
    const m = slotMeta(old);
    if (m) renameSlot(old, `${m.name.slice(0, 20)} (antigo)`);
  }
  setLink(id, { slot: save.slot, gameId: save.gameId, rev: save.rev, seq: slotMeta(id)?.seq ?? 0, at: Date.now() });
  set({ conflict: null });
  useGame.getState().toast('Jogo da nuvem aberto neste aparelho.');
});
export const deleteCloudSave = (save: CloudSave) => act(async (b) => {
  await b.deleteSave(save);
  patchLocal((l) => { for (const k of Object.keys(l.links)) if (l.links[k].gameId === save.gameId) l.links[k].off = true; });
  set({ saves: await b.listSaves(), conflict: get().conflict?.save.gameId === save.gameId ? null : get().conflict });
});
/** A nuvem está à frente do jogo aberto (jogou em outro aparelho)? Avisa antes que os dois sigam caminhos diferentes. */
export function checkNewer(): void {
  const id = activeSlotId();
  const link = id ? linkOf(id) : undefined;
  if (!id || !link || link.off || !useGame.getState().game) return;
  const save = get().saves?.find((s) => s.gameId === link.gameId);
  if (save && save.rev > link.rev) set({ conflict: { slotId: id, save } });
}
/** Decide depois: para de perguntar até a próxima abertura do jogo. */
export function postponeConflict() { set({ conflict: null, auto: false }); }

// ---------- Abertura ----------
export function initOnline(): void {
  if (!onlineAvailable()) return;
  if (readLocal()) void startOnline();
  setInterval(() => { if (!document.hidden) void autoUpload(AUTO_EVERY_MS); }, 60_000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) void autoUpload(LEAVE_EVERY_MS); });
}
