// Mapa de estádio desenhado a partir da ficha de cada arena (src/data/stadiums.ts):
// formato (oval, arena, ferradura), anéis, setores com os nomes usados na venda
// de ingressos, lado da torcida visitante e nível de preço. O desenho é uma
// representação ORIGINAL e aproximada, não o mapa oficial da arena.
// A disponibilidade de lugares por partida continua SIMULADA.
import { clubById } from '../data/clubs';
import { VENUES } from '../data/world';
import { stadiumDefFor, type Level, type Side, type StadiumDef } from '../data/stadiums';
import { createRng } from './rng';
import { isClassic, isFinal } from './league';
import type { Fixture, GameState, SeatSector, Ticket } from './types';

export type { Side } from '../data/stadiums';

export interface StadiumBlock {
  id: string; // ex.: "B104"
  num: number; // número do setor no mapa (104, 201, 312…)
  name: string; // ex.: "Arquibancada Norte 104"
  sector: string; // nome do setor real, ex.: "Arquibancada Norte"
  side: Side;
  ring: 1 | 2; // 1 = anel inferior/único (e camarotes), 2 = anel superior
  level: string; // "anel inferior", "camarotes", "anel superior", "anel único"
  type: SeatSector;
  priceMult: number;
  rows: number;
  perRow: number;
  /** polígono SVG (viewBox do layout) */
  points: [number, number][];
  label: [number, number];
  small: boolean; // setor estreito (rótulo menor)
}

export interface StandLabel {
  text: string;
  x: number;
  y: number;
  rotate: number;
}

export interface StadiumLayout {
  stadium: string;
  def: StadiumDef;
  rings: 1 | 2;
  view: { w: number; h: number };
  pitch: { x: number; y: number; w: number; h: number };
  /** pista de atletismo (contorno externo e interno) */
  track?: { outer: string; inner: string };
  /** contorno do lado aberto (ferradura), desenhado como área livre */
  open?: { points: [number, number][]; label: [number, number]; text: string };
  standLabels: StandLabel[];
  blocks: StadiumBlock[];
}

export function hashStr(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ---------- Geometria ----------

const PITCH_W = 110;
const PITCH_H = 160;
const SIDE_CENTER: Record<Side, number> = { L: 0, S: 90, O: 180, N: 270 };
const THICK = { one: 44, low: 32, cam: 10, up: 28 };
const GAP_PX = 3;

/** Ponto na superelipse de semi-eixos a,b e expoente n, no parâmetro t (graus; 0 = direita, 90 = baixo). */
function se(cx: number, cy: number, a: number, b: number, n: number, tDeg: number): [number, number] {
  const t = (tDeg * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const x = cx + a * Math.sign(c) * Math.abs(c) ** (2 / n);
  const y = cy + b * Math.sign(s) * Math.abs(s) ** (2 / n);
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

function arcPoly(cx: number, cy: number, ai: number, bi: number, ao: number, bo: number, n: number, t0: number, t1: number) {
  const steps = Math.max(3, Math.ceil(Math.abs(t1 - t0) / 1.5));
  const outer: [number, number][] = [];
  const inner: [number, number][] = [];
  for (let k = 0; k <= steps; k++) {
    const t = t0 + ((t1 - t0) * k) / steps;
    outer.push(se(cx, cy, ao, bo, n, t));
    inner.push(se(cx, cy, ai, bi, n, t));
  }
  return [...outer, ...inner.reverse()];
}

function ringPath(cx: number, cy: number, a: number, b: number, n: number) {
  const pts: string[] = [];
  for (let t = 0; t < 360; t += 4) pts.push(se(cx, cy, a, b, n, t).join(','));
  return pts.join(' ');
}

const ROWS: Record<SeatSector, [number, number]> = {
  arquibancada: [14, 16],
  cadeira: [12, 14],
  'cadeira-especial': [10, 12],
  camarote: [4, 8],
  visitante: [12, 14],
};

const cache = new Map<string, StadiumLayout>();

/** Layout do estádio do mandante (ou do campo neutro, pelo id em VENUES). Determinístico: mesmo clube, mesmo mapa. */
export function stadiumLayout(homeClubId: string): StadiumLayout {
  const hit = cache.get(homeClubId);
  if (hit) return hit;
  const club = VENUES[homeClubId] ?? clubById(homeClubId);
  const def = stadiumDefFor(homeClubId);
  const n = def.n ?? (def.shape === 'oval' ? 2.6 : def.shape === 'arena' ? 6 : 4.5);
  const hasUpper = def.stands.some((s) => s.level === 2);
  const hasCam = def.stands.some((s) => s.level === 'cam');
  const rings: 1 | 2 = hasUpper ? 2 : 1;

  // Quanto a superelipse precisa "inflar" para não cortar os cantos do gramado.
  const k = 2 ** (1 / n);
  const gap = def.track ? 20 : def.gap ?? 7;
  const a0 = (PITCH_W / 2 + 4) * k + gap;
  const b0 = (PITCH_H / 2 + 4) * k + gap;
  const bands: Record<string, [number, number]> = {};
  let r = 0;
  const t1 = rings === 2 ? THICK.low : THICK.one;
  bands['1'] = [r, r + t1];
  r += t1 + 2;
  if (hasCam) {
    bands.cam = [r, r + THICK.cam];
    r += THICK.cam + 2;
  }
  if (hasUpper) {
    bands['2'] = [r + 2, r + 2 + THICK.up];
    r += THICK.up + 4;
  }
  const outerA = a0 + r;
  const outerB = b0 + r;
  const margin = 20;
  const view = { w: Math.ceil((outerA + margin) * 2), h: Math.ceil((outerB + margin) * 2) };
  const cx = view.w / 2;
  const cy = view.h / 2;
  const pitch = { x: cx - PITCH_W / 2, y: cy - PITCH_H / 2, w: PITCH_W, h: PITCH_H };

  // Converte posição ao longo do lado (0 a 1, pelo comprimento real do contorno) no parâmetro da superelipse,
  // para que setores do mesmo tamanho fiquem do mesmo tamanho também no meio das retas.
  const refA = a0 + r / 2;
  const refB = b0 + r / 2;
  const sideLut = new Map<Side, { t: number[]; len: number[] }>();
  const lut = (side: Side) => {
    let hitL = sideLut.get(side);
    if (!hitL) {
      const c = SIDE_CENTER[side];
      const t: number[] = [];
      const len: number[] = [0];
      const STEPS = 360;
      let prev = se(cx, cy, refA, refB, n, c - 45);
      for (let i = 0; i <= STEPS; i++) {
        const tt = c - 45 + (90 * i) / STEPS;
        t.push(tt);
        if (i > 0) {
          const pt = se(cx, cy, refA, refB, n, tt);
          len.push(len[i - 1] + Math.hypot(pt[0] - prev[0], pt[1] - prev[1]));
          prev = pt;
        }
      }
      hitL = { t, len };
      sideLut.set(side, hitL);
    }
    return hitL;
  };
  const tAt = (side: Side, u: number) => {
    const { t, len } = lut(side);
    const target = Math.max(0, Math.min(1, u)) * len[len.length - 1];
    let i = 1;
    while (i < len.length - 1 && len[i] < target) i++;
    const f = (target - len[i - 1]) / (len[i] - len[i - 1] || 1);
    return t[i - 1] + (t[i] - t[i - 1]) * f;
  };
  const sideLen = (side: Side) => lut(side).len.at(-1)!;

  type Raw = Omit<StadiumBlock, 'id' | 'num' | 'name'> & { t: number; lvl: Level };
  const raw: Raw[] = [];
  for (const st of def.stands) {
    const lvl: Level = st.level ?? 1;
    const [ri, ro] = bands[String(lvl)];
    const span = st.span ?? def.span ?? (def.shape === 'arena' || def.shape === 'oval' ? [0, 1] : [0.1, 0.9]);
    const pieces = st.secs.flatMap((sec) => Array.from({ length: sec.n ?? 1 }, () => sec));
    const weights = pieces.map((p) => p.w ?? 1);
    const total = weights.reduce((x, y) => x + y, 0);
    let acc = 0;
    const rev = st.side === 'S' || st.side === 'O'; // autoria: N/S da esquerda p/ direita, L/O de cima p/ baixo
    pieces.forEach((sec, i) => {
      const u0 = span[0] + ((span[1] - span[0]) * acc) / total;
      acc += weights[i];
      const u1 = span[0] + ((span[1] - span[0]) * acc) / total;
      const g = GAP_PX / 2 / sideLen(st.side);
      let ta = tAt(st.side, rev ? 1 - u0 - g : u0 + g);
      let tb = tAt(st.side, rev ? 1 - u1 + g : u1 - g);
      if (ta > tb) [ta, tb] = [tb, ta];
      const pts = arcPoly(cx, cy, a0 + ri, b0 + ri, a0 + ro, b0 + ro, n, ta, tb);
      const tm = (ta + tb) / 2;
      const label = se(cx, cy, a0 + (ri + ro) / 2, b0 + (ri + ro) / 2, n, tm);
      const [rows, perRow] = ROWS[sec.type];
      const ring: 1 | 2 = lvl === 2 ? 2 : 1;
      const level = lvl === 'cam' ? 'camarotes' : lvl === 2 ? 'anel superior' : rings === 2 ? 'anel inferior' : 'anel único';
      const p1 = se(cx, cy, a0 + ro, b0 + ro, n, ta);
      const p2 = se(cx, cy, a0 + ro, b0 + ro, n, tb);
      const width = Math.hypot(p1[0] - p2[0], p1[1] - p2[1]);
      raw.push({
        sector: sec.name,
        side: st.side,
        ring,
        level,
        type: sec.type,
        priceMult: Math.round((sec.mult ?? 1) * (def.priceLevel ?? 1) * 100) / 100,
        rows: lvl === 2 ? rows - 2 : rows,
        perRow,
        points: pts,
        label,
        small: lvl === 'cam' || width < 24,
        t: ((tm % 360) + 360 - 225) % 360, // numeração começa no canto superior esquerdo
        lvl,
      });
    });
  }

  const base: Record<string, number> = { '1': 101, cam: 201, '2': 301 };
  const blocks: StadiumBlock[] = [];
  for (const lvl of ['1', 'cam', '2']) {
    const list = raw.filter((b) => String(b.lvl) === lvl).sort((x, y) => x.t - y.t);
    list.forEach((b, i) => {
      const num = base[lvl] + i;
      const { t: _t, lvl: _l, ...rest } = b;
      blocks.push({ ...rest, id: `B${num}`, num, name: `${b.sector} ${num}` });
    });
  }

  // Rótulos de cada lado, por fora do anel.
  const outer = (t: number, extra: number) => se(cx, cy, outerA + extra, outerB + extra, n, t);
  const standLabels: StandLabel[] = (['N', 'L', 'S', 'O'] as Side[])
    .filter((sd) => def.labels[sd])
    .map((sd) => {
      const [x, y] = outer(SIDE_CENTER[sd], sd === 'N' || sd === 'S' ? 9 : 8);
      return { text: def.labels[sd]!, x, y: sd === 'N' ? y + 3 : sd === 'S' ? y + 3 : y, rotate: sd === 'O' ? -90 : sd === 'L' ? 90 : 0 };
    });

  let open: StadiumLayout['open'];
  if (def.open) {
    const c = SIDE_CENTER[def.open.side];
    const [ri, ro] = [bands['1'][0], r - 4];
    const pts = arcPoly(cx, cy, a0 + ri, b0 + ri, a0 + ro, b0 + ro, n, c - 40, c + 40);
    open = { points: pts, label: se(cx, cy, a0 + (ri + ro) / 2, b0 + (ri + ro) / 2, n, c), text: def.open.text };
  }

  let track: StadiumLayout['track'];
  if (def.track) {
    const kk = 2 ** (1 / 2.2);
    track = {
      outer: ringPath(cx, cy, a0 - 3, b0 - 3, n),
      inner: ringPath(cx, cy, (PITCH_W / 2 + 3) * kk * 0.92, (PITCH_H / 2 + 3) * kk * 0.92, 2.2),
    };
  }

  const layout: StadiumLayout = { stadium: club.stadium, def, rings, view, pitch, track, open, standLabels, blocks };
  cache.set(homeClubId, layout);
  return layout;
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
