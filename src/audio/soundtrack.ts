// Trilha sonora por campeonato: um som em loop para a semana de cada competição.
// Preferências ficam no aparelho (não entram no save). Padrão: DESLIGADO.
import type { BackdropId } from '../data/compBackdrop';
import paulistao from '../assets/audio/paulistao.mp3';
import libertadores from '../assets/audio/libertadores.mp3';
import sulamericana from '../assets/audio/sulamericana.mp3';
import recopa from '../assets/audio/recopa.mp3';
import intercontinental from '../assets/audio/intercontinental.mp3';
import mundial from '../assets/audio/mundial.mp3';
import brasil from '../assets/audio/brasil.mp3';

export type TrackId = 'paulistao' | 'libertadores' | 'sulamericana' | 'recopa' | 'intercontinental' | 'mundial' | 'brasil';

export const TRACK_URL: Record<TrackId, string> = { paulistao, libertadores, sulamericana, recopa, intercontinental, mundial, brasil };

/** Brasileirão A/B, Copa do Brasil e Supercopa dividem o mesmo áudio; outros estaduais usam o do Paulistão. */
export function trackFor(id: BackdropId | undefined): TrackId | undefined {
  switch (id) {
    case 'paulistao': case 'estaduais': return 'paulistao';
    case 'brasileirao': case 'copa': case 'supercopa': return 'brasil';
    case 'libertadores': case 'sulamericana': case 'recopa': case 'intercontinental': case 'mundial': return id;
    default: return undefined;
  }
}

export interface SoundPrefs { on: boolean; volume: number }
const KEY = 'minha-vida-meu-futebol:trilha';
const DEFAULT: SoundPrefs = { on: false, volume: 0.25 };

export function loadPrefs(): SoundPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (p && typeof p === 'object') return { on: p.on === true, volume: Math.min(1, Math.max(0, Number(p.volume) || 0)) };
  } catch { /* sem armazenamento */ }
  return { ...DEFAULT };
}
function savePrefs(p: SoundPrefs) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* vale só nesta sessão */ } }

const FADE_MS = 1500;
let prefs: SoundPrefs = loadPrefs();
let wanted: TrackId | undefined;
let current: { id: TrackId; el: HTMLAudioElement } | undefined;
let unlocked = false; // só toca depois de um gesto do usuário
let hidden = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const getPrefs = () => prefs;
export const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

function fade(el: HTMLAudioElement, to: number, done?: () => void) {
  const from = el.volume; const t0 = Date.now();
  const step = () => {
    const k = Math.min(1, (Date.now() - t0) / FADE_MS);
    el.volume = Math.min(1, Math.max(0, from + (to - from) * k));
    if (k < 1) setTimeout(step, 50); else done?.();
  };
  step();
}

function sync() {
  const should = prefs.on && unlocked && !hidden ? wanted : undefined;
  if (current && current.id !== should) {
    const old = current; current = undefined;
    fade(old.el, 0, () => { old.el.pause(); });
  }
  if (!should) return;
  if (current) { current.el.volume = prefs.volume; return; }
  const el = new Audio(TRACK_URL[should]);
  el.loop = true; el.volume = 0;
  current = { id: should, el };
  el.play().then(() => { if (current?.el === el) fade(el, prefs.volume); }).catch(() => { if (current?.el === el) current = undefined; });
}

/** Campeonato da semana atual (muda ao trocar de jogo/competição). */
export function setWanted(id: TrackId | undefined) { wanted = id; sync(); }

export function setPrefs(p: Partial<SoundPrefs>) {
  prefs = { ...prefs, ...p, volume: Math.min(1, Math.max(0, p.volume ?? prefs.volume)) };
  savePrefs(prefs);
  if (p.on) unlocked = true; // ligar é um gesto do usuário
  if (current && p.volume !== undefined && prefs.on) current.el.volume = prefs.volume;
  sync(); emit();
}

/** Liga o escutador de gesto (autoplay) e de visibilidade (pausa ao sair do app). */
export function initSoundtrack() {
  const unlock = () => { if (unlocked) return; unlocked = true; sync(); };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; sync(); });
}

/** Só para testes. */
export function _resetForTests() { prefs = loadPrefs(); wanted = undefined; current = undefined; unlocked = false; hidden = false; }
