// Sons de estádio sintetizados na hora (Web Audio): murmúrio da torcida, apito, rugido
// do gol, "ooh" da trave. Sem arquivos de áudio e bem leves. Preferência no aparelho
// (não entra no save). Só toca depois de um toque do usuário (regra dos navegadores).

import { buzz } from './haptics';

export interface StadiumPrefs { on: boolean; volume: number }
const KEY = 'minha-vida-meu-futebol:som-estadio';

export function loadStadiumPrefs(): StadiumPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (p && typeof p === 'object') return { on: p.on !== false, volume: Math.min(1, Math.max(0, Number(p.volume ?? 0.4))) };
  } catch { /* sem armazenamento */ }
  return { on: true, volume: 0.4 };
}

let prefs: StadiumPrefs = loadStadiumPrefs();
const listeners = new Set<() => void>();
export const getStadiumPrefs = () => prefs;
export const subscribeStadium = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function setStadiumPrefs(p: Partial<StadiumPrefs>) {
  prefs = { ...prefs, ...p, volume: Math.min(1, Math.max(0, p.volume ?? prefs.volume)) };
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* vale só nesta sessão */ }
  if (master) master.gain.value = prefs.on ? prefs.volume * 0.5 : 0;
  if (!prefs.on) stopAmbience();
  listeners.forEach((l) => l());
}

type Ctx = AudioContext;
let ctx: Ctx | undefined;
let master: GainNode | undefined;
let noise: AudioBuffer | undefined;
let amb: { src: AudioBufferSourceNode; gain: GainNode } | undefined;
let unlocked = false;

function ensure(): Ctx | undefined {
  if (!prefs.on || !unlocked || typeof window === 'undefined') return undefined;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return undefined;
  if (!ctx) {
    try { ctx = new AC(); } catch { return undefined; }
    master = ctx.createGain();
    master.gain.value = prefs.volume * 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  return ctx;
}

function noiseBuf(c: Ctx) {
  if (noise) return noise;
  const len = c.sampleRate * 2;
  const b = c.createBuffer(1, len, c.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; d[i] = last * 6; }
  noise = b;
  return b;
}

export function initStadiumAudio() {
  if (typeof window === 'undefined') return;
  const un = () => { unlocked = true; window.removeEventListener('pointerdown', un); window.removeEventListener('keydown', un); };
  window.addEventListener('pointerdown', un);
  window.addEventListener('keydown', un);
}
export function _unlockForTests() { unlocked = true; }

/** Murmúrio contínuo da torcida; `level` de 0 a 1 muda o volume e o brilho. */
export function setAmbience(level: number) {
  const c = ensure();
  if (!c || !master || document.hidden) return;
  if (!amb) {
    const src = c.createBufferSource();
    src.buffer = noiseBuf(c);
    src.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 0.5;
    const gain = c.createGain();
    gain.gain.value = 0;
    src.connect(bp); bp.connect(gain); gain.connect(master);
    src.start();
    amb = { src, gain };
  }
  amb.gain.gain.setTargetAtTime(0.05 + level * 0.28, c.currentTime, 0.8);
}

export function stopAmbience() {
  if (!amb || !ctx) { amb = undefined; return; }
  const a = amb;
  amb = undefined;
  a.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
  setTimeout(() => { try { a.src.stop(); } catch { /* já parou */ } }, 800);
}

function burst(c: Ctx, from: number, to: number, dur: number, peak: number, attack = 0.15) {
  if (!master) return;
  const src = c.createBufferSource();
  src.buffer = noiseBuf(c);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass'; bp.Q.value = 0.7;
  const g = c.createGain();
  const t = c.currentTime;
  bp.frequency.setValueAtTime(from, t);
  bp.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp); bp.connect(g); g.connect(master);
  src.start(t, Math.random());
  src.stop(t + dur + 0.1);
}

function whistle(c: Ctx, at: number, dur: number) {
  if (!master) return;
  const o = c.createOscillator();
  const lfo = c.createOscillator();
  const lg = c.createGain();
  const g = c.createGain();
  o.type = 'sine'; o.frequency.value = 2900;
  lfo.frequency.value = 38; lg.gain.value = 90;
  lfo.connect(lg); lg.connect(o.frequency);
  const t = c.currentTime + at;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.35, t + 0.03);
  g.gain.setValueAtTime(0.35, t + dur - 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
}

export type Cue = 'apito' | 'fim' | 'gol' | 'gol-contra' | 'trave' | 'chance' | 'cartao';

export function cue(kind: Cue) {
  buzz(kind);
  const c = ensure();
  if (!c || document.hidden) return;
  switch (kind) {
    case 'apito': whistle(c, 0, 0.18); whistle(c, 0.28, 0.5); break;
    case 'fim': whistle(c, 0, 0.35); whistle(c, 0.5, 0.35); whistle(c, 1, 0.7); break;
    case 'cartao': whistle(c, 0, 0.3); break;
    case 'gol': burst(c, 350, 1500, 3.4, 0.9, 0.35); burst(c, 900, 500, 2.4, 0.4, 0.8); break;
    case 'gol-contra': burst(c, 900, 220, 1.6, 0.35, 0.2); break;
    case 'trave': burst(c, 400, 1300, 1.1, 0.55, 0.5); setTimeout(() => ctx && burst(ctx, 1000, 260, 0.9, 0.4, 0.05), 700); break;
    case 'chance': burst(c, 450, 1000, 0.9, 0.35, 0.35); break;
  }
}

/** Saída de áudio compartilhada (mesma preferência e volume), para sons montados fora daqui. */
export function audioBus(): { ctx: AudioContext; out: GainNode; noise: AudioBuffer } | null {
  const c = ensure();
  return c && master && !document.hidden ? { ctx: c, out: master, noise: noiseBuf(c) } : null;
}
