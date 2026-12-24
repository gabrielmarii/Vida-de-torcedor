import { create } from 'zustand';
import { Capacitor } from '@capacitor/core';
import { focusMigrate } from '../engine/focus';
import { ensureGarage } from '../engine/car';
import { produce, setAutoFreeze } from 'immer';
import type { GameState } from '../engine/types';
import { advance, finishActivity } from '../engine/sim';
import { liveFixture, nextMyKickoff } from '../engine/live';
import { MIN, startOfDay } from '../engine/time';
import { guardRun, nextPlanStart } from '../engine/tripGuard';
import { autopilotAdvance, autopilotPrep, autoReport, autoSnap, type AutoOpts, type AutoReport, type AutoSnap } from '../engine/autopilot';
import { SAVE_VERSION } from '../engine/newGame';
import { activeSlotId, addSlotFromJson, compactStorage, openSaves, readSlot, refreshUsage, restoreBackup, savesBlocked, setActiveSlot, serializeGame, setBackupSync, storageUsage, unpackText, writeActive, writeExitSave } from './saves';
import { ensurePhone } from '../engine/phone';
import { ensureTourism } from '../engine/tourism';
import { ensureTicketStubs } from '../engine/ticketStub';
import { ensureBrasil } from '../engine/brasil';
import { ensureMais } from '../engine/mais';
import { ensureRealRosters, ensureCompetitions, ensureContinental, ensureSupercopa, ensureRecopa, expireStaleTickets } from '../engine/league';
import { ensureWorld } from '../engine/world';
import { ensureDocs } from '../engine/abroad';
import { ensureRentals } from '../engine/rental';
import { ensureMemories } from '../engine/memories';
import { ensureAlbum } from '../engine/album';
import { ensureSocio } from '../engine/socio';
import { ensureTorcida } from '../engine/torcida';
import { ensureVoyage } from '../engine/voyage';
import { dreamSync } from '../engine/dream';
import { ensureFood } from '../engine/food';
import { ensureBoteco } from '../engine/boteco';
import { ensureBastidores } from '../engine/bastidores';
import { ensureVarzea } from '../engine/varzea';
import { dropMoments } from '../engine/removedMoments';
import { ensureClubMood } from '../engine/clubMood';
import { ensureClubLife } from '../engine/clubLife';
import { ensureFanLife } from '../engine/fanLife';
import { ensureHome } from '../engine/housing';
import { ensureMoney } from '../engine/finance';
import { ensureLottery } from '../engine/lottery';
import { ensureIncome } from '../engine/income';
import { ensureLife } from '../engine/life';
import { ensureConversa } from '../engine/conversa';
import { ensureFriends } from '../engine/friends';
import { ensureGifts } from '../engine/gifts';
import { ensureWorkJob } from '../engine/workFlex';

setAutoFreeze(false);


export type Speed = 0 | 1 | 2 | 3;
/** Intervalo do relógio da interface (ms). O tempo anda em passos pequenos para fluir suave. */
export const TICK_MS = 250;
/** Minutos de jogo por tick em cada velocidade (1x ≈ 8 min/s, 3x ≈ 24 min/s, 12x ≈ 96 min/s). */
const nativeHidden = () => typeof document !== 'undefined' && document.hidden && Capacitor.isNativePlatform();

export const SPEED_MINUTES: Record<Speed, number> = { 0: 0, 1: 2, 2: 6, 3: 24 };
export const SPEED_LABEL: Record<Speed, string> = { 0: 'Pausado', 1: '1x', 2: '3x', 3: '12x' };
export const SPEED_HINT: Record<Speed, string> = { 0: 'Relógio parado', 1: '1 hora ≈ 8 segundos', 2: '1 hora ≈ 2,5 segundos', 3: '1 dia ≈ 15 segundos' };
/** Durante uma partida ao vivo o relógio desacelera: minutos de jogo por tick. */
const LIVE_MINUTES: Record<Speed, number> = { 0: 0, 1: 0.5, 2: 1, 3: 3 };

export interface Toast {
  id: number;
  text: string;
  ok: boolean;
}

/** Avanço rápido animado do relógio até um horário. */
export interface Skip {
  from: number;
  target: number;
  label: string;
}

/** Piloto automático de vários dias em andamento. */
export interface AutoRun {
  target: number;
  label: string;
  opts: AutoOpts;
  snap: AutoSnap;
}

interface Store {
  game: GameState | null;
  auto: AutoRun | null;
  autoReport: { report: AutoReport; resume: AutoRun | null } | null;
  startAuto: (target: number, label: string, opts: AutoOpts, resume?: AutoRun) => void;
  stopAuto: () => void;
  closeAutoReport: () => void;
  speed: Speed;
  toasts: Toast[];
  lastSaved: number | null;
  skip: Skip | null;
  liveOpen: boolean;
  /** 'pre': escalações no apito inicial (relógio parado); 'play': jogo rolando. */
  liveStage: 'pre' | 'play';
  setGame: (g: GameState | null) => void;
  /** Executa uma mutação no estado do jogo (via immer) e retorna o resultado. */
  act: <T>(fn: (s: GameState) => T) => T;
  /** Executa ação e mostra a mensagem como toast. */
  run: (fn: (s: GameState) => { ok: boolean; msg: string }) => boolean;
  setSpeed: (s: Speed) => void;
  /** Avança o relógio de forma animada (para no próximo jogo do seu time ou em eventos). */
  skipTo: (target: number, label: string) => void;
  skipMinutes: (minutes: number, label: string) => void;
  cancelSkip: () => void;
  setLiveOpen: (open: boolean) => void;
  setLiveStage: (stage: 'pre' | 'play') => void;
  toast: (text: string, ok?: boolean) => void;
  dismissToast: (id: number) => void;
  tick: () => void;
}

let toastId = 1;
let liveAcc = 0;

/** Se uma ação acabou de iniciar uma atividade com duração, acelera até o fim dela. */
function autoSkip(prev: GameState, next: GameState): Skip | null {
  const a = next.activity;
  if (!a || !a.timed || a === prev.activity || a.until <= next.now) return null;
  return { from: next.now, target: a.until, label: a.label };
}

export const useGame = create<Store>((set, get) => ({
  game: null, // bootGame carrega o jogo antes da primeira tela
  speed: 0,
  toasts: [],
  lastSaved: null,
  skip: null,
  auto: null,
  autoReport: null,
  startAuto: (target, label, opts, resume) => {
    const g = get().game;
    if (!g || target <= g.now) return;
    let snap = resume?.snap;
    if (!snap) {
      const prepared = produce(g, (d) => { autopilotPrep(d as GameState); });
      set({ game: prepared });
      snap = autoSnap(prepared);
    }
    set({ auto: { target, label, opts, snap }, autoReport: null, skip: null, speed: 0 });
  },
  stopAuto: () => {
    const { auto, game } = get();
    if (!auto || !game) return;
    set({ auto: null, autoReport: { report: autoReport(game, auto.snap, null), resume: auto } });
  },
  closeAutoReport: () => set({ autoReport: null }),
  liveOpen: false,
  liveStage: 'play',
  setGame: (g) => set({ game: g, speed: 0, skip: null, auto: null, autoReport: null, liveOpen: false, liveStage: 'play' }),
  act: (fn) => {
    const g = get().game;
    if (!g) throw new Error('Sem jogo ativo');
    let out: ReturnType<typeof fn> | undefined;
    const next = produce(g, (draft) => {
      out = fn(draft as GameState);
    });
    const sk = autoSkip(g, next);
    set(sk ? { game: next, skip: sk } : { game: next });
    return out as ReturnType<typeof fn>;
  },
  run: (fn) => {
    const g = get().game;
    if (!g) return false;
    let res: { ok: boolean; msg: string } = { ok: false, msg: '' };
    let next = produce(g, (d) => { res = fn(d as GameState); });
    // Começou outra atividade no meio de uma: termina a anterior antes (como no relógio real).
    const busy = g.activity?.timed && g.activity.until > g.now;
    if (busy && next.activity !== g.activity && next.activity?.timed) {
      next = produce(g, (d) => { finishActivity(d as GameState); res = fn(d as GameState); });
    }
    const sk = autoSkip(g, next);
    set(sk ? { game: next, skip: sk } : { game: next });
    if (res.msg) get().toast(res.msg, res.ok);
    return res.ok;
  },
  setSpeed: (speed) => set({ speed, ...(speed === 0 ? { skip: null } : {}) }),
  skipTo: (target, label) => {
    const g = get().game;
    if (!g || target <= g.now) return;
    set({ skip: { from: g.now, target, label } });
  },
  skipMinutes: (minutes, label) => {
    const g = get().game;
    if (g) get().skipTo(g.now + Math.round(minutes) * MIN, label);
  },
  cancelSkip: () => set({ skip: null }),
  setLiveOpen: (liveOpen) => set({ liveOpen }),
  setLiveStage: (liveStage) => set({ liveStage }),
  toast: (text, ok = true) => {
    const id = toastId++;
    set((st) => ({ toasts: [...st.toasts.slice(-3), { id, text, ok }] }));
    setTimeout(() => get().dismissToast(id), 4200);
  },
  dismissToast: (id) => set((st) => ({ toasts: st.toasts.filter((t) => t.id !== id) })),
  tick: () => {
    // No celular o relógio para com o app minimizado: os avisos e o widget contam com isso.
    if (nativeHidden()) return;
    const { game, speed, skip, auto } = get();
    if (auto && game) {
      const work = structuredClone(game) as GameState;
      const stop = autopilotAdvance(work, auto.target, auto.opts, auto.snap, 110);
      const done = work.now >= auto.target;
      if (stop || done) {
        const resume = stop && !done ? auto : null;
        set({ game: work, auto: null, speed: 0, autoReport: { report: autoReport(work, auto.snap, stop), resume } });
        if (stop?.reason === 'jogo' && liveFixture(work)) set({ liveOpen: true, liveStage: 'pre' });
      } else set({ game: work });
      return;
    }
    if (!game || game.pendingEvents.length) return;
    let minutes: number;
    if (skip) {
      if (skip.target <= game.now) { set({ skip: null }); return; }
      // Viagem comprada ou jogo com ingresso: o pulo para antes do preparo, para não perder nada.
      const prep = nextPlanStart(game);
      if (prep && prep > game.now + 15 * MIN && skip.target > prep) {
        set({ skip: { ...skip, target: prep } });
        get().toast('Pulo parado antes da sua viagem/jogo para você se preparar.', true);
        return;
      }
      const total = (skip.target - skip.from) / MIN;
      minutes = Math.min((skip.target - game.now) / MIN, Math.max(15, Math.ceil(total / 4)));
    } else {
      if (speed === 0) return;
      if (liveFixture(game)) {
        liveAcc += LIVE_MINUTES[speed];
        if (liveAcc < 1) return;
        minutes = Math.floor(liveAcc);
        liveAcc -= minutes;
      } else minutes = SPEED_MINUTES[speed];
    }
    // Para exatamente no apito inicial do seu time: o jogo passa a ser ao vivo.
    const kick = nextMyKickoff(game);
    let kickoffHit = false;
    if (kick && kick <= game.now + minutes * MIN) {
      minutes = Math.max(1, Math.round((kick - game.now) / MIN));
      kickoffHit = true;
    }
    if (skip) {
      // Pulo de tempo: copia o estado uma vez e avança em lotes com orçamento de tempo,
      // sem os proxies do immer (10x mais lentos). O resultado é idêntico.
      const work = structuredClone(game) as GameState;
      const end = work.now + minutes * MIN;
      const t0 = performance.now();
      let guardMsg: string | null = null;
      while (work.now < end && !work.pendingEvents.length && performance.now() - t0 < 45) {
        const g = guardRun(work);
        if (g) { guardMsg = g.title + '. ' + g.body; break; }
        advance(work, Math.min(60, (end - work.now) / MIN));
      }
      if (guardMsg) { set({ game: work, skip: null, speed: 0 }); get().toast(guardMsg, false); return; }
      const sk = autoSkip(game, work);
      set(sk ? { game: work, skip: sk } : { game: work });
    } else if (startOfDay(game.now + minutes * MIN) !== startOfDay(game.now)) {
      // Virada do dia: a rotina diária (campeonatos, celular, finanças) é pesada. Fora do immer ela é ~4x mais rápida
      // e o resultado é idêntico; assim o relógio não "engasga" à meia-noite.
      const work = structuredClone(game) as GameState;
      advance(work, minutes);
      const sk = autoSkip(game, work);
      set(sk ? { game: work, skip: sk } : { game: work });
    } else get().act((s) => advance(s, minutes));
    const g2 = get().game!;
    if (kickoffHit && liveFixture(g2)) {
      liveAcc = 0;
      // para no apito: mostra as escalações e só roda quando o jogador escolher (Jogar / Simular)
      set({ skip: null, liveOpen: true, liveStage: 'pre', speed: 0 });
      return;
    }
    if (get().skip && g2.now >= get().skip!.target) set({ skip: null });
    if (g2.pendingEvents.length && !get().skip) set({ speed: 0 });
  },
}));

// ---------- Persistência (salvamento automático) ----------

/** Atualiza saves antigos (ensure*) sem perder progresso. */
export function migrateGame(g: GameState): GameState {
  ensurePhone(g); // saves antigos ganham o celular sem perder o progresso
  ensureTourism(g);
  ensureRentals(g);
  if (g.focus) focusMigrate(g); // save de um campeonato só: nenhum outro entra no calendário
  else {
    ensureCompetitions(g);
    ensureContinental(g);
    ensureRealRosters(g);
    ensureSupercopa(g);
    ensureRecopa(g);
    ensureWorld(g);
    ensureBrasil(g);
    ensureMais(g);
  }
  ensureDocs(g);
  ensureSocio(g);
  ensureTicketStubs(g);
  expireStaleTickets(g); // ingresso de jogo que não existe mais travava a aba Meu Time
  ensureTorcida(g);
  ensureMemories(g);
  ensureAlbum(g);
  ensureVoyage(g);
  dreamSync(g);
  ensureFood(g);
  ensureBoteco(g);
  ensureVarzea(g);
  ensureBastidores(g);
  ensureClubMood(g);
  ensureClubLife(g);
  ensureFanLife(g);
  ensureHome(g);
  ensureMoney(g);
  ensureLottery(g);
  ensureIncome(g);
  ensureConversa(g);
  ensureLife(g);
  ensureGarage(g);
  ensureFriends(g);
  ensureGifts(g);
  ensureWorkJob(g);
  dropMoments(g);
  return g;
}

function parseSave(raw: string | null): GameState | null {
  try {
    if (!raw) return null;
    const g = JSON.parse(raw) as GameState;
    if (!g || g.version !== SAVE_VERSION || !g.character) return null;
    return migrateGame(g);
  } catch {
    return null;
  }
}

/** Abre o armazenamento e carrega o jogo do slot ativo. Chamar uma vez, antes da primeira tela. */
export async function bootGame(): Promise<void> {
  await openSaves();
  const id = activeSlotId();
  const game = id ? parseSave(await readSlot(id)) : null;
  if (game) useGame.setState({ game });
  if (savesBlocked()) useGame.getState().toast(BLOCKED_MSG, false);
}
export const BLOCKED_MSG = '⚠️ O armazenamento do aparelho não respondeu. Seus jogos estão guardados: feche o jogo e abra de novo.';

/** Trocando ou restaurando um jogo: gravar agora colocaria o jogo antigo por cima do escolhido. */
let holding = false;
let lastExit: GameState | null = null;
/** Grava o jogo aberto; true quando o aparelho confirmou. `leaving`: saindo do app (não pode esperar o banco). */
export async function saveNow(leaving = false): Promise<boolean> {
  const { game: g, speed, skip, auto } = useGame.getState();
  if (!g || holding) return false; // sem jogo ativo: os slots ficam como estão
  if (leaving && g === lastExit) return true; // fechar dispara vários eventos seguidos com o mesmo jogo
  setBackupSync(speed === 0 && !skip && !auto);
  if (leaving) lastExit = g;
  if (await (leaving ? writeExitSave(g) : writeActive(g))) {
    useGame.setState({ lastSaved: Date.now() });
    void checkStorage();
    return true;
  }
  if (leaving) lastExit = null;
  if (Date.now() - lastFailWarn > 30000) {
    lastFailWarn = Date.now();
    useGame.getState().toast('⚠️ NÃO consegui salvar! Seu progresso recente pode se perder. Apague jogos antigos em Meus jogos ou use Exportar save.', false);
  }
  return false;
}
let lastFailWarn = 0;
let lastUsageCheck = 0;
let lastUsageWarn = 0;
/** A cada ~1 min: se o armazenamento passa de 80%, comprime o que dá; se continua alto, avisa (no máximo a cada 10 min). */
async function checkStorage() {
  const now = Date.now();
  if (now - lastUsageCheck < 60_000) return;
  lastUsageCheck = now;
  await refreshUsage();
  let u = storageUsage();
  if (u.pct < 80) return;
  await compactStorage();
  u = storageUsage();
  if (u.pct >= 80 && now - lastUsageWarn > 600_000) {
    lastUsageWarn = now;
    useGame.getState().toast(`💾 Armazenamento do jogo em ${u.pct}%. Exporte e apague saves antigos em Meus jogos para não perder progresso.`, false);
  }
}

export function exportSave(): string {
  return useGame.getState().game ? serializeGame(useGame.getState().game!) : 'null';
}

/** Importa um save como NOVO slot e abre ele (não sobrescreve nenhum jogo). */
export async function importSave(text: string): Promise<boolean> {
  const json = unpackText(text);
  const g = json ? parseSave(json) : null;
  if (!g) return false;
  await saveNow();
  const id = await addSlotFromJson(serializeGame(g), g, 'Importado');
  if (!id) return false;
  setActiveSlot(id);
  useGame.getState().setGame(g);
  return true;
}

/** Abre o slot sem gravar o jogo atual por cima (`before` roda antes de ler). */
async function openSlot(id: string, before?: () => Promise<boolean>): Promise<boolean> {
  if (holding) return false;
  holding = true;
  try {
    if (before && !await before()) return false;
    const g = parseSave(await readSlot(id));
    if (!g) return false;
    setActiveSlot(id);
    useGame.getState().setGame(g);
    return true;
  } finally { holding = false; }
}

/** Troca para outro slot: grava o atual antes e abre o escolhido. */
export async function switchSlot(id: string): Promise<boolean> {
  await saveNow();
  return openSlot(id);
}

/** Volta o jogo aberto para o backup automático e recarrega. */
export const restoreSlot = (id: string): Promise<boolean> => openSlot(id, () => restoreBackup(id));

/** Guarda o jogo atual no slot e vai para a criação de personagem (novo slot na hora de salvar). */
export function startNewSlot() {
  void saveNow(); // o texto e o slot de destino são definidos na hora; só a confirmação vem depois
  setActiveSlot(null);
  useGame.getState().setGame(null);
}

// Salvamento automático com limite de frequência: o relógio roda em ticks
// curtos, então gravamos no máximo a cada 4 s (e sempre ao pausar/sair).
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let lastWrite = 0;
useGame.subscribe((st, prev) => {
  if (st.game === prev.game) return;
  if (saveTimer) return;
  // relógio correndo (principalmente jogo ao vivo): grava a cada 15 s, pois o save tem MBs e trava celular fraco.
  // Ao pausar, minimizar ou sair o jogo é gravado na hora (veja abaixo).
  const every = st.speed > 0 || st.skip || st.auto ? 15000 : 4000;
  const wait = Math.max(600, every - (Date.now() - lastWrite));
  saveTimer = setTimeout(() => { saveTimer = null; lastWrite = Date.now(); void saveNow(); }, wait);
});
useGame.subscribe((st, prev) => {
  if (st.speed === 0 && prev.speed !== 0) void saveNow();
});

if (typeof window !== 'undefined') {
  const leave = () => { void saveNow(true); };
  window.addEventListener('beforeunload', leave);
  window.addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') leave(); });
}
