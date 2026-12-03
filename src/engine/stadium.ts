// Mapa de estádio (layout ORIGINAL e genérico, gerado por estádio) e
// disponibilidade SIMULADA de lugares por partida. Nada aqui reproduz o mapa
// oficial de nenhuma arena: o desenho é montado a partir da capacidade e de
// uma semente derivada do nome do estádio.
import { clubById } from '../data/clubs';
import { createRng } from './rng';
import { isClassic, isFinal } from './league';
import type { Fixture, GameState, SeatSector, Ticket } from './types';

export type Stand = 'norte' | 'sul' | 'leste' | 'oeste';
export const STAND_NAMES: Record<Stand, string> = { norte: 'Norte', sul: 'Sul', leste: 'Leste', oeste: 'Oeste' };

export interface StadiumBlock {
  id: string; // ex.: "O104"
  num: number; // número do setor (104, 312…)
  name: string; // ex.: "Oeste 104"
  stand: Stand;
  ring: 1 | 2; // 1 = anel inferior, 2 = anel superior
  type: SeatSector;
  priceMult: number; // setores centrais custam um pouco mais
  rows: number;
  perRow: number;
  /** polígono SVG (viewBox 0 0 VIEW_W VIEW_H) */
  points: [number, number][];
  label: [number, number];
}

export interface StadiumLayout {
  stadium: string;
  rings: 1 | 2;
  pitch: { x: number; y: number; w: number; h: number };
  blocks: StadiumBlock[];
}

export const VIEW_W = 360;
export const VIEW_H = 370;

export function hashStr(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const cache = new Map<string, StadiumLayout>();

/** Layout do estádio do mandante. Determinístico: mesmo estádio, mesmo mapa. */
export function stadiumLayout(homeClubId: string): StadiumLayout {
  const club = clubById(homeClubId);
  const key = `${club.stadium}|${club.capacity}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const rng = createRng(hashStr(club.stadium));
  const rings: 1 | 2 = club.capacity >= 40000 ? 2 : 1;
  const big = club.capacity >= 60000;
  // Torcida visitante fica num dos cantos de uma das cabeceiras (varia por estádio).
  const awayStand: Stand = rng.chance(0.5) ? 'sul' : 'norte';
  const awaySide: 'leste' | 'oeste' = rng.chance(0.5) ? 'leste' : 'oeste';

  const pitch = { x: 125, y: 105, w: 110, h: 160 };
  const gap = 8;
  const t1 = rings === 2 ? 34 : 46;
  const t2 = 30;
  const blocks: StadiumBlock[] = [];
  const chamfer = 14;

  const ringDefs: { ring: 1 | 2; inset: number; t: number }[] = [{ ring: 1, inset: gap, t: t1 }];
  if (rings === 2) ringDefs.push({ ring: 2, inset: gap + t1 + 5, t: t2 });

  for (const { ring, inset, t } of ringDefs) {
    const x0 = pitch.x - inset;
    const y0 = pitch.y - inset;
    const x1 = pitch.x + pitch.w + inset;
    const y1 = pitch.y + pitch.h + inset;
    let num = ring === 1 ? 101 : 301;
    const sideN = ring === 1 ? (big ? 6 : 5) : 5;
    const endN = ring === 1 ? (big ? 4 : 3) : 3;
    const rows = ring === 1 ? (rings === 1 ? 14 : 12) : 10;

    const push = (stand: Stand, idx: number, n: number, pts: [number, number][], corner = false) => {
      const type = blockType(stand, idx, n, ring, rings, corner);
      const center = Math.abs(idx - (n - 1) / 2) <= 0.6;
      const lx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
      const ly = pts.reduce((a, p) => a + p[1], 0) / pts.length;
      const camarote = type === 'camarote';
      blocks.push({
        id: `${STAND_NAMES[stand][0]}${num}`,
        num,
        name: `${STAND_NAMES[stand]} ${num}`,
        stand,
        ring,
        type,
        priceMult: corner ? 0.9 : center && !camarote ? 1.1 : 1,
        rows: camarote ? 4 : rows,
        perRow: camarote ? 8 : corner ? 10 : 14,
        points: pts,
        label: [lx, ly],
      });
      num++;
    };

    // Oeste (esquerda), de cima para baixo
    for (let i = 0; i < sideN; i++) {
      const ya = y0 + ((y1 - y0) * i) / sideN;
      const yb = y0 + ((y1 - y0) * (i + 1)) / sideN;
      push('oeste', i, sideN, [[x0 - t, ya + 1], [x0, ya + 1], [x0, yb - 1], [x0 - t, yb - 1]]);
    }
    // canto SO
    push(awayStand === 'sul' ? 'sul' : 'oeste', 0, 1, [[x0 - t, y1 + 1], [x0 - 1, y1 + 1], [x0 - 1, y1 + t], [x0 - t + chamfer, y1 + t], [x0 - t, y1 + t - chamfer]], true);
    // Sul (baixo), da esquerda para a direita
    for (let i = 0; i < endN; i++) {
      const xa = x0 + ((x1 - x0) * i) / endN;
      const xb = x0 + ((x1 - x0) * (i + 1)) / endN;
      push('sul', i, endN, [[xa + 1, y1], [xb - 1, y1], [xb - 1, y1 + t], [xa + 1, y1 + t]]);
    }
    // canto SE
    push(awayStand === 'sul' ? 'sul' : 'leste', 0, 1, [[x1 + 1, y1 + 1], [x1 + t, y1 + 1], [x1 + t, y1 + t - chamfer], [x1 + t - chamfer, y1 + t], [x1 + 1, y1 + t]], true);
    // Leste (direita), de baixo para cima
    for (let i = 0; i < sideN; i++) {
      const yb = y1 - ((y1 - y0) * i) / sideN;
      const ya = y1 - ((y1 - y0) * (i + 1)) / sideN;
      push('leste', i, sideN, [[x1, ya + 1], [x1 + t, ya + 1], [x1 + t, yb - 1], [x1, yb - 1]]);
    }
    // canto NE
    push(awayStand === 'norte' ? 'norte' : 'leste', 0, 1, [[x1 + 1, y0 - t + chamfer], [x1 + t - chamfer, y0 - t], [x1 + t, y0 - t], [x1 + t, y0 - 1], [x1 + 1, y0 - 1]], true);
    // Norte (cima), da direita para a esquerda
    for (let i = 0; i < endN; i++) {
      const xb = x1 - ((x1 - x0) * i) / endN;
      const xa = x1 - ((x1 - x0) * (i + 1)) / endN;
      push('norte', i, endN, [[xa + 1, y0 - t], [xb - 1, y0 - t], [xb - 1, y0], [xa + 1, y0]]);
    }
    // canto NO
    push(awayStand === 'norte' ? 'norte' : 'oeste', 0, 1, [[x0 - t, y0 - t + chamfer], [x0 - t + chamfer, y0 - t], [x0 - 1, y0 - t], [x0 - 1, y0 - 1], [x0 - t, y0 - 1]], true);
  }

  // Marca os cantos da torcida visitante (só no anel inferior).
  const awayCorner = blocks.find((b) => b.ring === 1 && b.priceMult === 0.9 && b.stand === awayStand && isCornerOn(b, awayStand, awaySide, pitch));
  if (awayCorner) awayCorner.type = 'visitante';

  const layout: StadiumLayout = { stadium: club.stadium, rings, pitch, blocks };
  cache.set(key, layout);
  return layout;
}

function isCornerOn(b: StadiumBlock, stand: Stand, side: 'leste' | 'oeste', pitch: { x: number; y: number; w: number; h: number }) {
  const [lx, ly] = b.label;
  const okY = stand === 'norte' ? ly < pitch.y : ly > pitch.y + pitch.h;
  const okX = side === 'oeste' ? lx < pitch.x : lx > pitch.x + pitch.w;
  return okY && okX;
}

function blockType(stand: Stand, idx: number, n: number, ring: 1 | 2, rings: 1 | 2, corner: boolean): SeatSector {
  if (corner) return 'arquibancada';
  const mid = (n - 1) / 2;
  const dist = Math.abs(idx - mid);
  if (stand === 'oeste') {
    if (ring === 1) {
      if (rings === 1 && dist < 0.6) return 'camarote';
      return dist <= 1.1 ? 'cadeira-especial' : 'cadeira';
    }
    return dist < 0.6 ? 'camarote' : 'cadeira';
  }
  if (stand === 'leste') return ring === 1 ? 'cadeira' : 'arquibancada';
  return 'arquibancada'; // cabeceiras
}

// ---------- Disponibilidade simulada ----------

const ROW_LETTERS = 'ABCDEFGHIJKLMNOP';
export const seatLabel = (row: number, n: number) => `${ROW_LETTERS[row]}${n + 1}`;
export const seatId = (blockId: string, row: number, n: number) => `${blockId}-${seatLabel(row, n)}`;

/** Procura de 0 a 1 para a partida (clássico, final, força do mandante). */
export function demandFor(s: GameState, f: Fixture) {
  const r = createRng(hashStr(`demanda|${f.id}`));
  let d = 0.32 + ((s.league.strength[f.home] ?? 60) - 60) / 150 + r.next() * 0.2;
  if (isClassic(f)) d += 0.2;
  if (isFinal(f)) d += 0.35;
  else if (f.comp === 'copa') d += 0.08;
  return Math.max(0.25, Math.min(0.99, d));
}

export interface BlockAvailability {
  taken: Set<string>; // ids de lugares ocupados
  free: number;
  total: number;
  soldOut: boolean;
}

/** Lugares ocupados no setor (determinístico por partida+setor), já descontando os do jogador. */
export function blockAvailability(s: GameState, f: Fixture, b: StadiumBlock): BlockAvailability {
  const demand = demandFor(s, f);
  const r = createRng(hashStr(`${f.id}|${b.id}`));
  const typeAdj: Record<SeatSector, number> = { arquibancada: 0.1, cadeira: 0, 'cadeira-especial': -0.05, camarote: -0.18, visitante: -0.15 };
  let occ = demand + typeAdj[b.type] + (r.next() - 0.55) * 0.35;
  if (b.ring === 2) occ -= 0.08;
  // alguns setores esgotam de vez
  if (occ > 0.97 || r.chance(Math.max(0, demand - 0.8) * 0.5)) occ = 1;
  occ = Math.max(0.05, Math.min(1, occ));

  const taken = new Set<string>();
  for (let row = 0; row < b.rows; row++) {
    for (let n = 0; n < b.perRow; n++) {
      // fileiras da frente enchem primeiro
      const pRow = occ >= 1 ? 1 : Math.min(1, occ * (1.15 - (row / b.rows) * 0.3));
      if (r.next() < pRow) taken.add(seatId(b.id, row, n));
    }
  }
  // lugares já comprados pelo jogador para esta partida
  for (const t of s.tickets) if (t.fixtureId === f.id && t.block === b.id) for (const id of t.seats ?? []) taken.add(id);
  const total = b.rows * b.perRow;
  return { taken, free: total - taken.size, total, soldOut: taken.size >= total };
}

/** Sugere `qty` lugares lado a lado, o mais perto do meio e do campo possível. */
export function bestSeats(b: StadiumBlock, taken: Set<string>, qty: number): string[] {
  let best: { ids: string[]; score: number } | null = null;
  for (let row = 0; row < b.rows; row++) {
    for (let start = 0; start + qty <= b.perRow; start++) {
      const ids: string[] = [];
      for (let k = 0; k < qty; k++) ids.push(seatId(b.id, row, start + k));
      if (ids.some((id) => taken.has(id))) continue;
      const score = row * 2 + Math.abs(start + qty / 2 - b.perRow / 2);
      if (!best || score < best.score) best = { ids, score };
    }
  }
  return best?.ids ?? [];
}

/** "Fila C • lugares 4, 5" a partir de ids de lugares. */
export function describeSeats(ids: string[]) {
  const byRow = new Map<string, number[]>();
  for (const id of ids) {
    const lab = id.split('-').pop()!;
    const row = lab[0];
    byRow.set(row, [...(byRow.get(row) ?? []), Number(lab.slice(1))]);
  }
  return [...byRow.entries()].sort().map(([row, ns]) => `fila ${row}: ${ns.sort((a, b) => a - b).join(', ')}`).join(' • ');
}

const SECTOR_LABEL: Record<SeatSector, string> = { arquibancada: 'Arquibancada', cadeira: 'Cadeira', 'cadeira-especial': 'Cadeira especial', camarote: 'Camarote', visitante: 'Setor visitante' };
export const sectorLabel = (s: SeatSector) => SECTOR_LABEL[s] ?? s;

/** Texto do lugar de um ingresso: "Cadeira • Oeste 104 • fila C: 4, 5" (ingressos antigos mostram só o tipo). */
export function ticketPlace(t: Ticket) {
  const parts = [sectorLabel(t.sector)];
  if (t.blockName) parts.push(t.blockName);
  if (t.seats?.length) parts.push(describeSeats(t.seats));
  return parts.join(' • ');
}
