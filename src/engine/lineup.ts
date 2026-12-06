// Escalações: formação, titulares, banco, capitão, condição física e notas.
// Tudo é determinístico (clube + partida): a mesma escalação aparece no
// pré-jogo, no campo animado e nas abas, sem guardar nada extra no save.

import { createRng, hashSeed } from './rng';
import { FIRST_M, LAST } from '../data/names';
import type { Fixture, LiveItem, SquadPlayer } from './types';

type Pos = SquadPlayer['pos'];

export interface Slot {
  pos: Pos;
  /** Profundidade: 0 = linha do próprio gol, 1 = linha do gol adversário. */
  d: number;
  /** Largura: 0 = esquerda do time, 1 = direita. */
  w: number;
}

export type FormationId = '4-3-3' | '4-4-2' | '4-2-3-1' | '3-5-2' | '5-3-2';

const gk: Slot = { pos: 'GOL', d: 0, w: 0.5 };

export const FORMATIONS: Record<FormationId, Slot[]> = {
  '4-3-3': [gk,
    { pos: 'LAT', d: 0.24, w: 0.92 }, { pos: 'ZAG', d: 0.2, w: 0.64 }, { pos: 'ZAG', d: 0.2, w: 0.36 }, { pos: 'LAT', d: 0.24, w: 0.08 },
    { pos: 'VOL', d: 0.42, w: 0.5 }, { pos: 'MEI', d: 0.55, w: 0.72 }, { pos: 'MEI', d: 0.55, w: 0.28 },
    { pos: 'ATA', d: 0.82, w: 0.86 }, { pos: 'ATA', d: 0.9, w: 0.5 }, { pos: 'ATA', d: 0.82, w: 0.14 }],
  '4-4-2': [gk,
    { pos: 'LAT', d: 0.24, w: 0.92 }, { pos: 'ZAG', d: 0.2, w: 0.64 }, { pos: 'ZAG', d: 0.2, w: 0.36 }, { pos: 'LAT', d: 0.24, w: 0.08 },
    { pos: 'MEI', d: 0.5, w: 0.9 }, { pos: 'VOL', d: 0.44, w: 0.62 }, { pos: 'VOL', d: 0.44, w: 0.38 }, { pos: 'MEI', d: 0.5, w: 0.1 },
    { pos: 'ATA', d: 0.86, w: 0.62 }, { pos: 'ATA', d: 0.86, w: 0.38 }],
  '4-2-3-1': [gk,
    { pos: 'LAT', d: 0.24, w: 0.92 }, { pos: 'ZAG', d: 0.2, w: 0.64 }, { pos: 'ZAG', d: 0.2, w: 0.36 }, { pos: 'LAT', d: 0.24, w: 0.08 },
    { pos: 'VOL', d: 0.4, w: 0.64 }, { pos: 'VOL', d: 0.4, w: 0.36 },
    { pos: 'MEI', d: 0.64, w: 0.84 }, { pos: 'MEI', d: 0.66, w: 0.5 }, { pos: 'MEI', d: 0.64, w: 0.16 },
    { pos: 'ATA', d: 0.9, w: 0.5 }],
  '3-5-2': [gk,
    { pos: 'ZAG', d: 0.2, w: 0.74 }, { pos: 'ZAG', d: 0.18, w: 0.5 }, { pos: 'ZAG', d: 0.2, w: 0.26 },
    { pos: 'LAT', d: 0.46, w: 0.94 }, { pos: 'MEI', d: 0.52, w: 0.68 }, { pos: 'VOL', d: 0.4, w: 0.5 }, { pos: 'MEI', d: 0.52, w: 0.32 }, { pos: 'LAT', d: 0.46, w: 0.06 },
    { pos: 'ATA', d: 0.86, w: 0.62 }, { pos: 'ATA', d: 0.86, w: 0.38 }],
  '5-3-2': [gk,
    { pos: 'LAT', d: 0.3, w: 0.94 }, { pos: 'ZAG', d: 0.2, w: 0.7 }, { pos: 'ZAG', d: 0.17, w: 0.5 }, { pos: 'ZAG', d: 0.2, w: 0.3 }, { pos: 'LAT', d: 0.3, w: 0.06 },
    { pos: 'MEI', d: 0.5, w: 0.72 }, { pos: 'VOL', d: 0.4, w: 0.5 }, { pos: 'MEI', d: 0.5, w: 0.28 },
    { pos: 'ATA', d: 0.86, w: 0.62 }, { pos: 'ATA', d: 0.86, w: 0.38 }],
};

/** Pesos: o 4-3-3 e o 4-4-2 são os mais comuns. */
const FORMATION_BAG: FormationId[] = ['4-3-3', '4-3-3', '4-4-2', '4-4-2', '4-2-3-1', '4-2-3-1', '3-5-2', '5-3-2'];

export interface LineupPlayer extends SquadPlayer {
  slot: Slot;
}

export interface TeamSheet {
  clubId: string;
  formation: FormationId;
  starters: LineupPlayer[]; // 11, na ordem dos slots (goleiro primeiro)
  bench: SquadPlayer[];
  captainId: string;
  /** Média de overall dos titulares. */
  avg: number;
}

export function pickFormation(clubId: string, seed: string): FormationId {
  const r = createRng(hashSeed('formacao', clubId, seed));
  return FORMATION_BAG[Math.floor(r.next() * FORMATION_BAG.length)];
}

/** Monta a escalação: melhores de cada posição, 7 reservas (1 goleiro). `seed` varia a formação por partida. */
export function buildSheet(clubId: string, squad: SquadPlayer[], seed: string): TeamSheet {
  const formation = pickFormation(clubId, seed);
  const used = new Set<string>();
  const byPos = (pos: Pos) => squad.filter((p) => p.pos === pos).sort((a, b) => b.overall - a.overall);
  const starters: LineupPlayer[] = [];
  for (const slot of FORMATIONS[formation]) {
    const p = byPos(slot.pos).find((x) => !used.has(x.id)) ?? squad.filter((x) => !used.has(x.id)).sort((a, b) => b.overall - a.overall)[0];
    if (!p) continue;
    used.add(p.id);
    starters.push({ ...p, slot });
  }
  const rest = squad.filter((p) => !used.has(p.id)).sort((a, b) => b.overall - a.overall);
  const bench: SquadPlayer[] = [];
  const g2 = rest.find((p) => p.pos === 'GOL');
  if (g2) bench.push(g2);
  for (const p of rest) {
    if (bench.length >= 7) break;
    if (!bench.includes(p)) bench.push(p);
  }
  const captain = [...starters].filter((p) => p.pos !== 'GOL').sort((a, b) => b.overall + b.age * 0.6 - (a.overall + a.age * 0.6))[0] ?? starters[0];
  const avg = Math.round(starters.reduce((a, p) => a + p.overall, 0) / Math.max(1, starters.length));
  return { clubId, formation, starters, bench, captainId: captain?.id ?? '', avg };
}

/** Árbitro (fictício, estável por partida). */
export function refereeOf(f: Pick<Fixture, 'id'>) {
  const r = createRng(hashSeed('arbitro', f.id));
  return `${r.pick(FIRST_M)} ${r.pick(LAST)}`;
}

// ---------- Escalação em campo (substituições e expulsões) ----------

export interface FieldPlayer {
  player: SquadPlayer;
  slot: Slot;
  /** Minuto real em que entrou em campo (0 = titular). */
  since: number;
  yellow: number;
  red: boolean;
}

export interface FieldSide {
  sheet: TeamSheet;
  /** Quem está em campo agora (expulsos continuam na lista, com red = true). */
  field: FieldPlayer[];
  /** Quem saiu (ordem de saída) e quem entrou. */
  out: string[];
  inn: string[];
  subs: number;
}

/** Aplica sobre a escalação inicial o que já foi revelado (substituições e cartões). */
export function applyFeed(sheet: TeamSheet, squad: SquadPlayer[], feed: LiveItem[], side: 'home' | 'away'): FieldSide {
  const field: FieldPlayer[] = sheet.starters.map((p) => ({ player: p, slot: p.slot, since: 0, yellow: 0, red: false }));
  const out: string[] = [];
  const inn: string[] = [];
  const find = (name?: string) => (name ? field.find((x) => x.player.name === name) : undefined);
  for (const it of [...feed].sort((a, b) => a.at - b.at)) {
    if (it.side !== side) continue;
    if (it.kind === 'substituicao' && it.out && it.inn) {
      const f = field.find((x) => x.player.name === it.out && !out.includes(x.player.id));
      const entering = squad.find((p) => p.name === it.inn && !field.some((x) => x.player.id === p.id));
      if (f && entering) {
        out.push(f.player.id);
        inn.push(entering.id);
        f.player = entering;
        f.since = it.at;
        f.yellow = 0;
      }
    } else if (it.kind === 'amarelo') {
      const f = find(it.player);
      if (f) f.yellow++;
    } else if (it.kind === 'vermelho') {
      const f = find(it.player);
      if (f) f.red = true;
    }
  }
  return { sheet, field, out, inn, subs: out.length };
}

// ---------- Condição física e notas ----------

const TIRE: Record<Pos, number> = { GOL: 0.12, ZAG: 0.5, LAT: 0.72, VOL: 0.68, MEI: 0.66, ATA: 0.58 };

/** Condição física (0-100) de quem está em campo, `elapsed` minutos reais desde o apito. */
export function fitnessOf(p: SquadPlayer, since: number, elapsed: number): number {
  // minutos jogados de verdade (o intervalo não cansa)
  const pm = (e: number) => (e <= 47 ? e : e < 62 ? 47 : 47 + Math.min(e, 112) - 62);
  const played = Math.max(0, pm(elapsed) - pm(since));
  const r = createRng(hashSeed('cond', p.id));
  const start = since > 0 ? 100 : 94 + r.next() * 6;
  const age = 1 + (p.age - 26) * 0.025;
  return Math.max(8, Math.min(100, Math.round(start - played * TIRE[p.pos] * age * 0.62)));
}

/** Nota (3-10) da atuação até agora. */
export function ratingOf(p: SquadPlayer, f: { goals: number; assists?: number; yellow: number; red: boolean; saves?: number; teamDiff: number; played: number }): number {
  const r = createRng(hashSeed('nota', p.id));
  let n = 6 + (p.overall - 65) / 42 + (r.next() - 0.5) * 0.7;
  n += f.goals * 1.1 + (f.saves ?? 0) * 0.35 - f.yellow * 0.3 - (f.red ? 1.6 : 0);
  n += Math.max(-0.5, Math.min(0.5, f.teamDiff * 0.18));
  if (f.played <= 0) n = 6;
  return Math.max(3, Math.min(10, Math.round(n * 10) / 10));
}

export function ratingTone(n: number): 'bad' | 'warn' | 'good' | 'gold' {
  return n >= 8.5 ? 'gold' : n >= 6.8 ? 'good' : n >= 5.8 ? 'warn' : 'bad';
}

// ---------- Plano de jogo ----------

export interface GamePlan {
  formation: FormationId;
  mentality: string;
  pressing: string;
  build: string;
  width: string;
}

/** Plano do técnico: depende da diferença de força entre os dois times (só descritivo). */
export function planOf(clubId: string, myStrength: number, oppStrength: number, home: boolean, formation: FormationId): GamePlan {
  const diff = myStrength - oppStrength + (home ? 2 : -2);
  const r = createRng(hashSeed('plano', clubId, formation));
  return {
    formation,
    mentality: diff > 5 ? 'Ofensiva' : diff < -5 ? 'Defensiva' : 'Equilibrada',
    pressing: diff > 3 ? 'Pressão alta' : diff < -4 ? 'Bloco baixo' : 'Bloco médio',
    build: r.chance(0.5) ? 'Toque curto, saída de bola' : r.chance(0.5) ? 'Ligação direta' : 'Jogo pelas laterais',
    width: formation === '3-5-2' || formation === '5-3-2' ? 'Laterais abertos (alas)' : formation === '4-3-3' ? 'Pontas abertos' : 'Equilíbrio no corredor',
  };
}

// ---------- Uniformes ----------

export interface Kit { main: string; trim: string; text: string }

const hex = (c: string) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const dist = (a: string, b: string) => { const x = hex(a), y = hex(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
const lum = (c: string) => { const [r, g, b] = hex(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };

/** Uniforme do time; o visitante troca de cor se for parecido com o do mandante. */
export function kitFor(colors: [string, string], vs?: [string, string], away = false): Kit {
  let main = colors[0];
  let trim = colors[1];
  if (away && vs && dist(main, vs[0]) < 110) {
    main = colors[1];
    trim = colors[0];
    if (dist(main, vs[0]) < 110) { main = lum(vs[0]) > 0.6 ? '#1b1b1f' : '#f4f4f4'; trim = colors[0]; }
  }
  return { main, trim, text: lum(main) > 0.58 ? '#14070b' : '#ffffff' };
}

/** Uniforme do goleiro: cor que não briga com os dois times. */
export function keeperKit(a: Kit, b: Kit, other?: Kit): Kit {
  const opts = ['#f2c200', '#2fbf71', '#ff8a2b', '#8b5cf6', '#2bb3d6'];
  const main = opts.find((o) => dist(o, a.main) > 120 && dist(o, b.main) > 120 && (!other || dist(o, other.main) > 60)) ?? '#f2c200';
  return { main, trim: '#14070b', text: lum(main) > 0.58 ? '#14070b' : '#ffffff' };
}
