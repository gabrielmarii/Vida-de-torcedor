// Batucada da caravana sintetizada na hora: surdo, palma, chocalho e um coro simples.
// Melodias originais e curtas. Usa a mesma preferência de som do estádio.

import { audioBus } from './stadium';

/** Um compasso tem 8 meias batidas. s = surdo, p = palma, . = pausa. */
export interface Chart { bpm: number; beat: string; tune: (number | null)[] }

const _ = null;
export const CHARTS: Record<string, Chart> = {
  hino: { bpm: 100, beat: 's...s.p.s...s.p.s.s.p.p.s...p...', tune: [0, _, 4, 4, 7, _, _, _, 5, _, 4, 2, 4, _, _, _, 0, _, 4, 4, 9, _, 7, _, 5, 4, 2, _, 0, _, _, _] },
  vamos: { bpm: 126, beat: 's.s.p.p.s.s.p...s.s.p.p.s.p.s...', tune: [7, _, 7, _, 9, 7, 4, _, 7, _, 7, _, 4, _, _, _, 5, _, 5, _, 7, 5, 2, _, 4, _, 2, _, 0, _, _, _] },
  sambinha: { bpm: 104, beat: 's.p.s.ps..p.s.p.s.p.s.ps..p.s...', tune: [4, _, 5, 7, _, 7, 9, _, 7, _, 5, 4, _, 2, _, _, 2, _, 4, 5, _, 5, 7, _, 4, _, 2, 2, 0, _, _, _] },
  provoca: { bpm: 118, beat: 's.p.s.p.ssp.s...s.p.s.p.ssp.p...', tune: [0, _, 0, _, 3, _, 0, _, 5, 3, 0, _, _, _, _, _, 0, _, 0, _, 3, _, 5, _, 7, 5, 3, _, 0, _, _, _] },
  pagode: { bpm: 98, beat: 's.ps.p.ss.p.s.p.s.ps.p.ss.p.p...', tune: [7, _, 9, 7, _, 5, 4, _, 5, _, 7, 5, _, 4, 2, _, 4, _, 5, 4, _, 2, 0, _, 2, _, 4, _, 0, _, _, _] },
  sertanejo: { bpm: 112, beat: 's..ps.p.s..ps.p.s..ps.p.s.p.s...', tune: [4, _, 4, 5, 7, _, _, _, 9, _, 7, 5, 4, _, _, _, 2, _, 2, 4, 5, _, 4, _, 2, _, 0, _, 0, _, _, _] },
};

export const COUNT_IN = 4;
export interface Beat { t: number; lane: 's' | 'p' }
export const stepSec = (c: Chart) => 30 / c.bpm;
/** Notas da música, em segundos a partir do começo da contagem. */
export function notesOf(songId: string): { notes: Beat[]; total: number; step: number } {
  const c = CHARTS[songId] ?? CHARTS.vamos;
  const step = stepSec(c);
  const lead = COUNT_IN * 2 * step;
  const notes = [...c.beat].flatMap((x, i) => (x === 's' || x === 'p' ? [{ t: lead + i * step, lane: x as 's' | 'p' }] : []));
  return { notes, total: lead + c.beat.length * step + 0.4, step };
}

function surdo(ctx: AudioContext, out: AudioNode, t: number, vol: number) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(125, t);
  o.frequency.exponentialRampToValueAtTime(52, t + 0.16);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(g); g.connect(out);
  o.start(t); o.stop(t + 0.32);
}
function hiss(ctx: AudioContext, out: AudioNode, noise: AudioBuffer, t: number, vol: number, freq: number, dur: number) {
  const n = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  n.buffer = noise;
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.9;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  n.connect(f); f.connect(g); g.connect(out);
  n.start(t, (t * 7) % 1.5); n.stop(t + dur + 0.02);
}

/** Toque do jogador. */
export function hit(lane: 's' | 'p') {
  const b = audioBus();
  if (!b) return;
  if (lane === 's') surdo(b.ctx, b.out, b.ctx.currentTime, 1);
  else hiss(b.ctx, b.out, b.noise, b.ctx.currentTime, 2.4, 1500, 0.09);
}

/** Toca a base da música (contagem, chocalho e coro). Devolve a função que para tudo. */
export function playSong(songId: string): () => void {
  const b = audioBus();
  if (!b) return () => {};
  const c = CHARTS[songId] ?? CHARTS.vamos;
  const { ctx, noise } = b;
  const bus = ctx.createGain();
  bus.gain.value = 0.8;
  bus.connect(b.out);
  const step = stepSec(c);
  const t0 = ctx.currentTime;
  for (let i = 0; i < COUNT_IN; i++) hiss(ctx, bus, noise, t0 + i * 2 * step, 1.4, 2400, 0.05);
  const lead = t0 + COUNT_IN * 2 * step;
  for (let i = 0; i < c.beat.length; i++) hiss(ctx, bus, noise, lead + i * step, i % 2 ? 0.35 : 0.7, 5200, 0.04);
  // coro: uma voz só, com o timbre filtrado, para não pesar no celular
  const voice = ctx.createOscillator();
  const vf = ctx.createBiquadFilter();
  const vg = ctx.createGain();
  voice.type = 'sawtooth';
  vf.type = 'lowpass'; vf.frequency.value = 900;
  vg.gain.value = 0;
  voice.connect(vf); vf.connect(vg); vg.connect(bus);
  c.tune.forEach((n, i) => {
    if (n === null) return;
    const t = lead + i * step;
    let len = 1;
    while (i + len < c.tune.length && c.tune[i + len] === null && len < 3) len++;
    voice.frequency.setTargetAtTime(196 * 2 ** (n / 12), t, 0.012);
    vg.gain.setTargetAtTime(0.16, t, 0.015);
    vg.gain.setTargetAtTime(0, t + len * step * 0.8, 0.04);
  });
  const end = lead + c.beat.length * step + 0.5;
  voice.start(t0); voice.stop(end);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    bus.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    window.setTimeout(() => bus.disconnect(), 200);
  };
}
