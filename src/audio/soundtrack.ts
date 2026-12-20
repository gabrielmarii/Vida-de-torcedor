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
import estadual1 from '../assets/audio/estadual1.mp3';
import estadual2 from '../assets/audio/estadual2.mp3';
import estadual3 from '../assets/audio/estadual3.mp3';
import estadual4 from '../assets/audio/estadual4.mp3';
import estadual5 from '../assets/audio/estadual5.mp3';
import estadual6 from '../assets/audio/estadual6.mp3';
import hino from '../assets/audio/hino.mp3';
import champions from '../assets/audio/champions.mp3';

export type TrackId = 'estadual1' | 'estadual2' | 'estadual3' | 'estadual4' | 'estadual5' | 'estadual6' | 'paulistao' | 'libertadores' | 'sulamericana' | 'recopa' | 'intercontinental' | 'mundial' | 'brasil' | 'champions';

export const TRACK_URL: Record<TrackId, string> = { estadual1, estadual2, estadual3, estadual4, estadual5, estadual6, paulistao, libertadores, sulamericana, recopa, intercontinental, mundial, brasil, champions };

/** Brasileirão A/B, Copa do Brasil e Supercopa dividem o mesmo áudio. Outros estaduais sorteiam uma das 6 trilhas (fixa por estado, pela semente). */
export function trackFor(id: BackdropId | undefined, seed = ''): TrackId | undefined {
  switch (id) {
    case 'paulistao': return 'paulistao';
    case 'estaduais': {
      let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      return `estadual${(h % 6) + 1}` as TrackId;
    }
    case 'brasileirao': case 'copa': case 'supercopa': return 'brasil';
    case 'libertadores': case 'sulamericana': case 'recopa': case 'intercontinental': case 'mundial': case 'champions': return id;
    case 'europa': case 'conference': return 'champions';
    // copas de seleções: ainda sem áudio próprio, usam trilhas existentes
    case 'copa-mundo': case 'copa-feminina': case 'olimpiadas': return 'mundial';
    case 'copa-america': return 'libertadores';
    default: return undefined;
  }
}

export interface SoundPrefs { on: boolean; volume: number; anthem: boolean }
const KEY = 'minha-vida-meu-futebol:trilha';
const DEFAULT: SoundPrefs = { on: false, volume: 0.3, anthem: true };

export function loadPrefs(): SoundPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (p && typeof p === 'object') return { on: p.on === true, volume: Math.min(1, Math.max(0, Number(p.volume) || 0)), anthem: p.anthem !== false };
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
let anthemEl: HTMLAudioElement | undefined; // hino tocando: a trilha pausa
let liveSilence = false; // partida ao vivo rolando: sem trilha
/** Ganho mestre: os mp3 são masterizados altos; o controle de volume vai de 0 a 100% deste teto. */
const MASTER = 0.4;
const ANTHEM_GAIN = 0.7;
const vol = (k = 1) => Math.min(1, Math.max(0, prefs.volume * MASTER * k));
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
  const should = prefs.on && unlocked && !hidden && !anthemEl && !liveSilence ? wanted : undefined;
  if (current && current.id !== should) {
    const old = current; current = undefined;
    fade(old.el, 0, () => { old.el.pause(); });
  }
  if (!should) return;
  if (current) { current.el.volume = vol(); return; }
  const el = new Audio(TRACK_URL[should]);
  el.loop = true; el.volume = 0;
  current = { id: should, el };
  el.play().then(() => { if (current?.el === el) fade(el, vol()); }).catch(() => { if (current?.el === el) current = undefined; });
}

/** Jogo de mata-mata (fase eliminatória ou final). Pontos corridos e fase de grupos não têm. */
export const hasAnthem = (f: { stage?: string; comp?: string }) => !!f.stage || f.comp === 'selecoes';

/** Toca o hino (se ligado nas preferências). A trilha pausa e volta ao fim. Devolve a função que o interrompe. */
export function playAnthem(onEnd: () => void, which: 'nacional' | 'champions' = 'nacional'): () => void {
  if (!prefs.anthem || anthemEl) { return () => {}; }
  const el = new Audio(which === 'champions' ? champions : hino);
  el.volume = vol(ANTHEM_GAIN);
  anthemEl = el;
  let over = false;
  const finish = () => {
    if (over) return; over = true;
    el.pause();
    if (anthemEl === el) anthemEl = undefined;
    sync(); onEnd();
  };
  sync();
  el.addEventListener('ended', finish);
  el.play().catch(finish); // sem gesto do usuário: segue sem som
  return finish;
}

/** Liga/desliga o silêncio da trilha durante a partida ao vivo. */
export function setLiveSilence(on: boolean) { if (liveSilence === on) return; liveSilence = on; sync(); }

/** Campeonato da semana atual (muda ao trocar de jogo/competição). */
export function setWanted(id: TrackId | undefined) { wanted = id; sync(); }

export function setPrefs(p: Partial<SoundPrefs>) {
  prefs = { ...prefs, ...p, volume: Math.min(1, Math.max(0, p.volume ?? prefs.volume)) };
  savePrefs(prefs);
  if (p.on) unlocked = true; // ligar é um gesto do usuário
  if (current && p.volume !== undefined && prefs.on) current.el.volume = vol();
  if (anthemEl) anthemEl.volume = vol(ANTHEM_GAIN);
  sync(); emit();
}

/** Liga o escutador de gesto (autoplay) e de visibilidade (pausa ao sair do app). */
export function initSoundtrack() {
  const unlock = () => { if (unlocked) return; unlocked = true; sync(); };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; if (hidden && anthemEl) anthemEl.pause(); else if (anthemEl) anthemEl.play().catch(() => {}); sync(); });
}

/** Só para testes. */
export function _resetForTests() { anthemEl = undefined; prefs = loadPrefs(); wanted = undefined; current = undefined; unlocked = false; hidden = false; liveSilence = false; }
