// Vibração e preferências de toque (gestos, cartões recolhíveis). Ficam no aparelho (não entram no save).
export interface TouchPrefs { vibrate: boolean; swipe: boolean; fold: boolean }
const KEY = 'minha-vida-meu-futebol:toque';

export function loadTouchPrefs(): TouchPrefs {
  const d: TouchPrefs = { vibrate: true, swipe: true, fold: true };
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (p && typeof p === 'object') return { vibrate: p.vibrate !== false, swipe: p.swipe !== false, fold: p.fold !== false };
  } catch { /* sem armazenamento */ }
  return d;
}

let prefs = loadTouchPrefs();
const listeners = new Set<() => void>();
export const getTouchPrefs = () => prefs;
export const subscribeTouch = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function setTouchPrefs(p: Partial<TouchPrefs>) {
  prefs = { ...prefs, ...p };
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* vale só nesta sessão */ }
  if (!prefs.vibrate) buzz(0);
  listeners.forEach((l) => l());
}

export type Buzz = 'toque' | 'gol' | 'gol-contra' | 'apito' | 'fim' | 'cartao' | 'trave' | 'chance' | 'aviso';
const PATTERNS: Record<Buzz, number | number[]> = {
  toque: 8, gol: [120, 60, 220, 60, 320], 'gol-contra': [260], apito: [60, 40, 140], fim: [100, 60, 100, 60, 260],
  cartao: [90], trave: [40, 40, 40], chance: 25, aviso: [30, 40, 30],
};

/** Vibra (se o aparelho tiver e a opção estiver ligada). `0` cancela. */
export function buzz(kind: Buzz | 0) {
  try {
    if (typeof navigator === 'undefined' || !navigator.vibrate) return;
    if (kind === 0) { navigator.vibrate(0); return; }
    if (!prefs.vibrate || document.hidden) return;
    navigator.vibrate(PATTERNS[kind]);
  } catch { /* sem vibração */ }
}
export function _resetTouchForTests() { prefs = loadTouchPrefs(); }
