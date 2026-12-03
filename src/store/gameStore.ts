import { create } from 'zustand';
import { produce, setAutoFreeze } from 'immer';
import type { GameState } from '../engine/types';
import { advance } from '../engine/sim';
import { SAVE_VERSION } from '../engine/newGame';

setAutoFreeze(false);

const SAVE_KEY = 'minha-vida-meu-futebol:save';

export type Speed = 0 | 1 | 2 | 3;
export const SPEED_MINUTES: Record<Speed, number> = { 0: 0, 1: 10, 2: 30, 3: 120 };
export const SPEED_LABEL: Record<Speed, string> = { 0: 'Pausado', 1: '1x', 2: '3x', 3: '12x' };

export interface Toast {
  id: number;
  text: string;
  ok: boolean;
}

interface Store {
  game: GameState | null;
  speed: Speed;
  toasts: Toast[];
  lastSaved: number | null;
  setGame: (g: GameState | null) => void;
  /** Executa uma mutação no estado do jogo (via immer) e retorna o resultado. */
  act: <T>(fn: (s: GameState) => T) => T;
  /** Executa ação e mostra a mensagem como toast. */
  run: (fn: (s: GameState) => { ok: boolean; msg: string }) => boolean;
  setSpeed: (s: Speed) => void;
  toast: (text: string, ok?: boolean) => void;
  dismissToast: (id: number) => void;
  tick: () => void;
}

let toastId = 1;

export const useGame = create<Store>((set, get) => ({
  game: loadGame(),
  speed: 0,
  toasts: [],
  lastSaved: null,
  setGame: (g) => set({ game: g, speed: 0 }),
  act: (fn) => {
    const g = get().game;
    if (!g) throw new Error('Sem jogo ativo');
    let out: ReturnType<typeof fn> | undefined;
    const next = produce(g, (draft) => {
      out = fn(draft as GameState);
    });
    set({ game: next });
    return out as ReturnType<typeof fn>;
  },
  run: (fn) => {
    const res = get().act(fn);
    if (res.msg) get().toast(res.msg, res.ok);
    return res.ok;
  },
  setSpeed: (speed) => set({ speed }),
  toast: (text, ok = true) => {
    const id = toastId++;
    set((st) => ({ toasts: [...st.toasts.slice(-3), { id, text, ok }] }));
    setTimeout(() => get().dismissToast(id), 4200);
  },
  dismissToast: (id) => set((st) => ({ toasts: st.toasts.filter((t) => t.id !== id) })),
  tick: () => {
    const { game, speed } = get();
    if (!game || speed === 0) return;
    if (game.pendingEvents.length) return;
    get().act((s) => advance(s, SPEED_MINUTES[speed]));
    const g2 = get().game!;
    if (g2.pendingEvents.length) set({ speed: 0 });
  },
}));

// ---------- Persistência (salvamento automático) ----------

export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const g = JSON.parse(raw) as GameState;
    if (g.version !== SAVE_VERSION) return null;
    return g;
  } catch {
    return null;
  }
}

export function saveNow() {
  const g = useGame.getState().game;
  try {
    if (g) localStorage.setItem(SAVE_KEY, JSON.stringify(g));
    else localStorage.removeItem(SAVE_KEY);
    useGame.setState({ lastSaved: Date.now() });
  } catch {
    /* armazenamento indisponível: o jogo continua sem salvar */
  }
}

export function exportSave(): string {
  return JSON.stringify(useGame.getState().game);
}

export function importSave(json: string): boolean {
  try {
    const g = JSON.parse(json) as GameState;
    if (!g || g.version !== SAVE_VERSION || !g.character) return false;
    useGame.getState().setGame(g);
    saveNow();
    return true;
  } catch {
    return false;
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
useGame.subscribe((st, prev) => {
  if (st.game === prev.game) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 800);
});

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', saveNow);
}
