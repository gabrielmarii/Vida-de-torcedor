// Campo visto de cima: posição dos 22 jogadores, da bola e do árbitro em cada
// instante da animação. É uma função pura de (partida, tempo da animação, lance
// atual): sem estado guardado, então a animação nunca sai do compasso do jogo.
//
// O time da casa ataca para a direita (x = 105), o visitante para a esquerda.

import { createRng, hashSeed } from './rng';
import type { FieldSide } from './lineup';
import type { LiveKind } from './types';

export const PITCH_W = 105;
export const PITCH_H = 68;

export interface Dot {
  id: string;
  side: 'home' | 'away';
  x: number;
  y: number;
  num: number;
  name: string;
  gk: boolean;
  yellow: number;
  red: boolean;
  /** Destaque temporário (gol, cartão, chute, entrada). */
  hot?: 'gol' | 'chute' | 'amarelo' | 'vermelho' | 'entrou';
  /** Está com a bola agora. */
  ball?: boolean;
}

export interface Frame {
  dots: Dot[];
  ball: { x: number; y: number; lift: number };
  referee: { x: number; y: number };
}

/** Último lance revelado e há quantos segundos de animação ele começou. */
export interface Moment {
  kind: LiveKind;
  side?: 'home' | 'away';
  player?: string;
  out?: string;
  inn?: string;
  t: number;
}

export interface FrameInput {
  fixtureId: string;
  home: FieldSide;
  away: FieldSide;
  possHome: number; // 0-100
  /** A bola está rolando (1º/2º tempo). Nos outros momentos todos ficam nas posições base. */
  live: boolean;
  a: number; // segundos de animação
  moment?: Moment | null;
}

/** Duração (s) de cada lance na animação. */
export const MOMENT_SECONDS: Partial<Record<LiveKind, number>> = {
  gol: 5, penalti: 5, chance: 2.6, trave: 2.8, defesa: 2.6, escanteio: 3, falta: 2, impedimento: 2, var: 2.5, amarelo: 3, vermelho: 3.5, substituicao: 3,
};

const PASS = 1.15;
const CHAIN = 3;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const rnd = (...p: (string | number)[]) => createRng(hashSeed(...p)).next();

/** Posição base (sem movimento) de um jogador no campo inteiro. */
export function basePos(side: 'home' | 'away', d: number, w: number) {
  const x = 4.5 + d * 50;
  const y = 5 + w * 58;
  return side === 'home' ? { x, y } : { x: PITCH_W - x, y: PITCH_H - y };
}

const SHIFT: Record<string, number> = { GOL: 0.08, ZAG: 0.7, LAT: 0.85, VOL: 0.95, MEI: 1, ATA: 1.1 };

interface Anchor { x: number; y: number }

function anchorAt(fid: string, possHome: number, a: number): Anchor & { chainSide: 'home' | 'away' } {
  const g = a / (PASS * CHAIN);
  const c = Math.floor(g);
  const at = (i: number) => {
    const side: 'home' | 'away' = rnd(fid, 'c', i) * 100 < possHome ? 'home' : 'away';
    const depth = 0.3 + rnd(fid, 'cx', i) * 0.5;
    return { side, x: side === 'home' ? PITCH_W * depth : PITCH_W * (1 - depth), y: 12 + rnd(fid, 'cy', i) * 44 };
  };
  const cur = at(c);
  const prev = at(c - 1);
  const k = smooth(0, 0.45, g - c);
  return { x: lerp(prev.x, cur.x, k), y: lerp(prev.y, cur.y, k), chainSide: cur.side };
}

export function frameAt(inp: FrameInput): Frame {
  const { fixtureId: fid, a, moment } = inp;
  const live = inp.live;
  const base = anchorAt(fid, inp.possHome, a);
  const mom = moment && MOMENT_SECONDS[moment.kind] ? moment : null;
  const dur = mom ? MOMENT_SECONDS[mom.kind]! : 0;
  const mk = mom ? smooth(0, 0.5, mom.t) * (1 - smooth(dur - 0.7, dur, mom.t)) : 0;
  const dir = mom?.side === 'away' ? -1 : 1;
  const goalX = dir > 0 ? PITCH_W : 0;

  // âncora (onde a ação está)
  let ax = base.x;
  let ay = base.y;
  if (!live) { ax = PITCH_W / 2; ay = PITCH_H / 2; }
  if (live && mom && mom.side) {
    const attacking = ['gol', 'penalti', 'chance', 'trave', 'defesa', 'escanteio'].includes(mom.kind);
    if (attacking) {
      ax = lerp(ax, goalX - dir * 20, mk);
      ay = lerp(ay, mom.kind === 'escanteio' ? (rnd(fid, 'esc', mom.player ?? '') < 0.5 ? 12 : 56) : PITCH_H / 2, mk);
    }
  }

  const sides = [inp.home, inp.away] as const;
  const dots: Dot[] = [];
  const pull = new Map<string, { x: number; y: number; k: number; hot?: Dot['hot'] }>();
  const find = (side: 'home' | 'away', name?: string) => {
    const fs = side === 'home' ? inp.home : inp.away;
    return fs.field.find((p) => p.player.name === name && !p.red) ?? [...fs.field].filter((p) => !p.red).sort((x, y) => (side === 'home' ? y.slot.d - x.slot.d : y.slot.d - x.slot.d))[0];
  };

  // movimentos especiais do lance atual
  let ballOverride: { x: number; y: number; lift: number } | null = null;
  let refTarget: { x: number; y: number } | null = null;
  if (live && mom && mom.side) {
    const shooter = find(mom.side, mom.player);
    const t = mom.t;
    const spread = (rnd(fid, 'sp', mom.player ?? '') - 0.5) * 8;
    if (mom.kind === 'gol' || mom.kind === 'penalti' || mom.kind === 'chance' || mom.kind === 'trave' || mom.kind === 'defesa') {
      const shotFrom = mom.kind === 'penalti' ? { x: goalX - dir * 11, y: PITCH_H / 2 } : { x: goalX - dir * 17, y: PITCH_H / 2 + spread };
      if (shooter) pull.set(shooter.player.id, { x: shotFrom.x, y: shotFrom.y, k: mk, hot: mom.kind === 'gol' || mom.kind === 'penalti' ? 'gol' : 'chute' });
      const target =
        mom.kind === 'gol' || mom.kind === 'penalti' ? { x: goalX + dir * 0.8, y: PITCH_H / 2 + (rnd(fid, 'gy', mom.player ?? '') - 0.5) * 6 }
        : mom.kind === 'trave' ? { x: goalX, y: PITCH_H / 2 + (rnd(fid, 'ty', mom.player ?? '') < 0.5 ? -3.66 : 3.66) }
        : mom.kind === 'defesa' ? { x: goalX - dir * 2, y: PITCH_H / 2 + spread * 0.4 }
        : { x: goalX + dir * 2.5, y: PITCH_H / 2 + (rnd(fid, 'ey', mom.player ?? '') < 0.5 ? -10 : 10) };
      // 0-0.9: bola vai ao batedor; 0.9-1.7: voo até o gol; depois: fica / rebate
      const toShooter = smooth(0, 0.9, t);
      const shot = smooth(0.9, 1.7, t);
      let bx = lerp(lerp(ax, shotFrom.x, toShooter), target.x, shot);
      let by = lerp(lerp(ay, shotFrom.y, toShooter), target.y, shot);
      let lift = Math.sin(Math.PI * shot) * (mom.kind === 'chance' ? 5 : 3);
      if (mom.kind === 'trave') { const back = smooth(1.7, 2.6, t); bx = lerp(bx, goalX - dir * 10, back); by = lerp(by, target.y + (target.y < 34 ? 6 : -6), back); lift = 0; }
      if (mom.kind === 'defesa') { const back = smooth(1.9, 2.6, t); bx = lerp(bx, goalX - dir * 7, back); by = lerp(by, target.y + 5, back); lift = Math.sin(Math.PI * back) * 2; }
      ballOverride = { x: bx, y: by, lift };
      // goleiro do outro lado
      const gk = (mom.side === 'home' ? inp.away : inp.home).field.find((p) => p.slot.pos === 'GOL' && !p.red);
      if (gk) {
        const dive = mom.kind === 'defesa' || mom.kind === 'trave' ? smooth(0.9, 1.6, t) : mom.kind === 'gol' || mom.kind === 'penalti' ? smooth(0.9, 1.7, t) * 0.9 : smooth(0.9, 1.7, t) * 0.4;
        pull.set(gk.player.id, { x: goalX - dir * 2, y: lerp(PITCH_H / 2, target.y, dive), k: mk });
      }
      if (mom.kind === 'gol' || mom.kind === 'penalti') {
        // comemoração: o time se junta ao autor do gol
        const cel = smooth(1.9, 3, t);
        const mates = (mom.side === 'home' ? inp.home : inp.away).field.filter((p) => !p.red && p.slot.pos !== 'GOL' && p.player.id !== shooter?.player.id);
        const cx = goalX - dir * 12;
        for (const m of mates) {
          const ang = rnd(fid, 'cel', m.player.id) * Math.PI * 2;
          pull.set(m.player.id, { x: cx + Math.cos(ang) * 4, y: PITCH_H / 2 + Math.sin(ang) * 4, k: cel * mk * 0.85 });
        }
        if (shooter) pull.set(shooter.player.id, { x: lerp(shotFrom.x, cx, cel), y: lerp(shotFrom.y, PITCH_H / 2, cel), k: mk, hot: 'gol' });
        if (t > 1.7) ballOverride = { x: goalX + dir * 0.9, y: target.y, lift: 0 };
      }
    } else if (mom.kind === 'escanteio') {
      const top = rnd(fid, 'esc', mom.player ?? '') < 0.5;
      const corner = { x: goalX - dir * 0.6, y: top ? 0.8 : PITCH_H - 0.8 };
      const cross = smooth(1.6, 2.6, t);
      ballOverride = { x: lerp(lerp(ax, corner.x, smooth(0, 0.8, t)), goalX - dir * 9, cross), y: lerp(lerp(ay, corner.y, smooth(0, 0.8, t)), PITCH_H / 2 + spread, cross), lift: Math.sin(Math.PI * cross) * 6 };
      const taker = shooter;
      if (taker) pull.set(taker.player.id, { x: corner.x + dir * 1.2, y: corner.y + (top ? 1.2 : -1.2), k: mk, hot: 'chute' });
      const mates = (mom.side === 'home' ? inp.home : inp.away).field.filter((p) => !p.red && p.slot.pos !== 'GOL' && p.player.id !== taker?.player.id && (p.slot.d > 0.55 || p.slot.pos === 'ZAG'));
      mates.forEach((m, i) => pull.set(m.player.id, { x: goalX - dir * (7 + (i % 3) * 2.5), y: PITCH_H / 2 + (i - mates.length / 2) * 3.4, k: mk * 0.8 }));
    } else if (mom.kind === 'amarelo' || mom.kind === 'vermelho') {
      const p = find(mom.side, mom.player);
      if (p && mom.player === p.player.name) {
        const pos = basePos(mom.side, p.slot.d, p.slot.w);
        const px = lerp(pos.x, ax, 0.5);
        const py = lerp(pos.y, ay, 0.5);
        pull.set(p.player.id, { x: px, y: py, k: mk, hot: mom.kind });
        refTarget = { x: px + 1.6, y: py + 1.6 };
      }
    } else if (mom.kind === 'substituicao') {
      const p = (mom.side === 'home' ? inp.home : inp.away).field.find((x) => x.player.name === mom.inn);
      if (p) pull.set(p.player.id, { x: basePos(mom.side, p.slot.d, p.slot.w).x, y: basePos(mom.side, p.slot.d, p.slot.w).y, k: 0, hot: 'entrou' });
    }
  }
  if (live && mom && (mom.kind === 'falta' || mom.kind === 'impedimento' || mom.kind === 'var' || mom.kind === 'replay')) ballOverride = { x: ax, y: ay, lift: 0 };

  // jogadores
  const still = !live ? 0.15 : mom && (mom.kind === 'falta' || mom.kind === 'impedimento' || mom.kind === 'var' || mom.kind === 'replay') ? 0.25 : 1;
  const possSide = base.chainSide;
  for (const fs of sides) {
    const side = fs.sheet.clubId === inp.home.sheet.clubId && fs === inp.home ? 'home' : 'away';
    const dirS = side === 'home' ? 1 : -1;
    for (const fp of fs.field) {
      const p = basePos(side, fp.slot.d, fp.slot.w);
      let x = p.x;
      let y = p.y;
      if (live) {
        const sh = SHIFT[fp.slot.pos] ?? 1;
        x += (ax - PITCH_W / 2) * 0.34 * sh + (possSide === side ? dirS * 3.2 * sh : -dirS * 1.5 * sh);
        y += (ay - PITCH_H / 2) * 0.12 * sh;
        // quem está perto da bola vai nela
        const dd = Math.hypot(x - ax, y - ay);
        if (dd < 15 && fp.slot.pos !== 'GOL') { const k = (1 - dd / 15) * 0.32; x = lerp(x, ax, k); y = lerp(y, ay, k); }
      }
      const ph = rnd(fid, 'ph', fp.player.id) * 6.28;
      x += Math.sin(a * 0.8 + ph) * 1.5 * still * (fp.slot.pos === 'GOL' ? 0.2 : 1);
      y += Math.cos(a * 0.62 + ph * 1.7) * 2.2 * still * (fp.slot.pos === 'GOL' ? 0.5 : 1);
      let hot: Dot['hot'];
      const pl = pull.get(fp.player.id);
      if (pl) { x = lerp(x, pl.x, pl.k); y = lerp(y, pl.y, pl.k); hot = pl.hot; }
      if (fp.red && !(mom && mom.kind === 'vermelho' && mom.player === fp.player.name && mom.t < dur)) continue; // expulso sai de campo
      dots.push({ id: fp.player.id, side, x: Math.max(1, Math.min(PITCH_W - 1, x)), y: Math.max(1, Math.min(PITCH_H - 1, y)), num: fp.player.number, name: fp.player.name, gk: fp.slot.pos === 'GOL', yellow: fp.yellow, red: fp.red, hot });
    }
  }

  // bola: passa entre os jogadores do time com a posse
  let ball = { x: PITCH_W / 2, y: PITCH_H / 2, lift: 0 };
  if (live) {
    const g = Math.floor(a / PASS);
    const holder = (i: number) => {
      const c = Math.floor(i / CHAIN);
      const step = i - c * CHAIN;
      const side: 'home' | 'away' = rnd(fid, 'c', c) * 100 < inp.possHome ? 'home' : 'away';
      const mine = dots.filter((d) => d.side === side && !d.red);
      if (!mine.length) return dots[0];
      const target = clamp01(0.3 + step * 0.22 + (rnd(fid, 'tg', i) - 0.5) * 0.3);
      const sortKey = (d: Dot) => {
        const fs = side === 'home' ? inp.home : inp.away;
        const slot = fs.field.find((f) => f.player.id === d.id)!.slot;
        return Math.abs((slot.pos === 'GOL' ? 0 : slot.d) - target) + rnd(fid, 'h', i, d.id) * 0.25;
      };
      return [...mine].sort((x, y) => sortKey(x) - sortKey(y))[0];
    };
    const cur = holder(g);
    const prev = holder(g - 1);
    const f = a / PASS - g;
    const k = smooth(0, 0.7, f);
    if (cur && prev) {
      ball = { x: lerp(prev.x, cur.x, k), y: lerp(prev.y, cur.y, k), lift: Math.sin(Math.PI * k) * 1.6 };
      if (k >= 1 || f > 0.7) { ball.x = cur.x + (cur.side === 'home' ? 0.9 : -0.9); ball.y = cur.y; }
      if (f > 0.7 && !ballOverride) { const d = dots.find((x) => x.id === cur.id); if (d) d.ball = true; }
    }
    if (ballOverride) ball = { x: lerp(ball.x, ballOverride.x, mk), y: lerp(ball.y, ballOverride.y, mk), lift: ballOverride.lift * mk };
  }

  // árbitro: acompanha o lance de longe
  const refBase = { x: lerp(ax, PITCH_W / 2, 0.35) + 5, y: Math.max(4, Math.min(PITCH_H - 4, ay + (ay > PITCH_H / 2 ? -8 : 8))) };
  const referee = refTarget ? { x: lerp(refBase.x, refTarget.x, mk), y: lerp(refBase.y, refTarget.y, mk) } : refBase;
  return { dots, ball, referee };
}
