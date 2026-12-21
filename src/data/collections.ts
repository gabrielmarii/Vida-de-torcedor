// Catálogo das coleções do torcedor: bolas, cachecóis, revistas, pôsteres, moedas, medalhas e figurinhas.
// Produtos e preços simulados; times e competições são reais.
import { CLUBS } from './clubs';
import { ROSTERS } from './rosters';
import { hashSeed } from '../engine/rng';
import type { ShirtRarity } from './shirts';

export type ColKind = 'bola' | 'cachecol' | 'revista' | 'poster' | 'moeda' | 'medalha';
export interface ColInfo { kind: ColKind; ref: string; subject: string; season: number; rarity: ShirtRarity; condition: number; clubId?: string; read?: boolean; framed?: boolean }

export const COL_LABEL: Record<ColKind, string> = { bola: 'Bola oficial', cachecol: 'Cachecol', revista: 'Revista', poster: 'Pôster', moeda: 'Moeda comemorativa', medalha: 'Medalha' };
export const COL_EMOJI: Record<ColKind, string> = { bola: '⚽', cachecol: '🧣', revista: '📰', poster: '🖼️', moeda: '🪙', medalha: '🏅' };
export const COL_CATEGORY = { bola: 'bola', cachecol: 'cachecol', revista: 'historico', poster: 'historico', moeda: 'lembranca', medalha: 'lembranca' } as const;

export interface Subject { id: string; name: string; /** anos disponíveis */ ok: (y: number, now: number) => boolean }

const everyYear = (from: number) => (y: number, now: number) => y >= from && y <= now;
const cycle = (first: number, step: number) => (y: number, now: number) => y >= first && y <= now && (y - first) % step === 0;

export const BALL_COMPS: Subject[] = [
  { id: 'brasileirao', name: 'Brasileirão', ok: everyYear(1995) },
  { id: 'copa-brasil', name: 'Copa do Brasil', ok: everyYear(1995) },
  { id: 'libertadores', name: 'Libertadores', ok: everyYear(1995) },
  { id: 'champions', name: 'Champions League', ok: everyYear(1995) },
  { id: 'copa-mundo', name: 'Copa do Mundo', ok: cycle(1970, 4) },
  { id: 'estadual', name: 'Campeonato Estadual', ok: everyYear(1995) },
];
export const COIN_EVENTS: Subject[] = [
  { id: 'copa-mundo', name: 'Copa do Mundo', ok: cycle(1950, 4) },
  { id: 'olimpiadas', name: 'Olimpíadas', ok: cycle(1952, 4) },
  { id: 'libertadores', name: 'Libertadores', ok: everyYear(1960) },
  { id: 'brasileirao', name: 'Brasileirão', ok: everyYear(1971) },
  { id: 'centenario', name: 'Centenário de clube', ok: (y, now) => y >= 1950 && y <= now && y % 5 === 0 },
];
const CUR_FIRST = 1950;
export const clubSubjects = (): Subject[] => CLUBS.map((c) => ({ id: c.id, name: c.name, ok: everyYear(CUR_FIRST) }));
export const subjectsOf = (k: ColKind): Subject[] => (k === 'bola' ? BALL_COMPS : k === 'moeda' ? COIN_EVENTS : clubSubjects());

const BASE: Record<ColKind, number> = { bola: 189, cachecol: 79, revista: 24, poster: 36, moeda: 129, medalha: 0 };

export const colRef = (kind: ColKind, subject: string, season: number) => `${kind}:${subject}:${season}`;

/** Raridade determinística: peça nova é comum; as antigas podem ser raras ou lendárias. */
export function colRarity(kind: ColKind, subject: string, season: number, now: number): ShirtRarity {
  const age = now - season;
  if (age < 4) return 'comum';
  const h = hashSeed('rar', kind, subject, season) % 100;
  if (kind === 'moeda' && (age > 25 || h < 6)) return h < 40 ? 'lendaria' : 'rara';
  if (h < 4 + Math.min(age, 40) / 10) return 'lendaria';
  return h < 22 ? 'rara' : 'comum';
}
export const colCondition = (kind: ColKind, subject: string, season: number, now: number) => (now - season < 1 ? 100 : 55 + (hashSeed('cond', kind, subject, season) % 41));

export function colPrice(kind: ColKind, subject: string, season: number, now: number): number {
  const age = Math.max(0, now - season);
  const rar = colRarity(kind, subject, season, now);
  const mul = (rar === 'lendaria' ? 5 : rar === 'rara' ? 2.2 : 1) * (1 + Math.min(age, 50) * 0.05);
  const jitter = 0.9 + (hashSeed('pr', kind, subject, season) % 21) / 100;
  return Math.round(BASE[kind] * mul * jitter);
}

// ---------- Figurinhas ----------
export const ALBUM_CLUBS = CLUBS.slice(0, 20);
export const STICKERS_PER_CLUB = 6; // 0 = escudo brilhante, 1..5 = jogadores
export const PACK_SIZE = 5;
export const PACK_PRICE = 7;
export const ALBUM_TOTAL = ALBUM_CLUBS.length * STICKERS_PER_CLUB;
export const ALBUM_PRIZE = 800;

export interface StickerDef { slot: string; clubId: string; n: number; name: string; shiny: boolean }
export const stickerSlot = (year: number, clubId: string, n: number) => `${year}:${clubId}:${n}`;

/** Os cinco jogadores mais valiosos do clube viram figurinhas. */
export function stickerPlayers(clubId: string): string[] {
  return (ROSTERS[clubId] ?? []).slice().sort((a, b) => b[4] - a[4]).slice(0, 5).map((r) => r[1]);
}
export function stickerList(year: number): StickerDef[] {
  const out: StickerDef[] = [];
  for (const c of ALBUM_CLUBS) {
    const players = stickerPlayers(c.id);
    for (let n = 0; n < STICKERS_PER_CLUB; n++) {
      out.push({ slot: stickerSlot(year, c.id, n), clubId: c.id, n, shiny: n === 0, name: n === 0 ? `Escudo ${c.short}` : players[n - 1] ?? `Jogador ${n}` });
    }
  }
  return out;
}

// ---------- Almanaque ----------
const FOUNDED: Record<string, number> = {
  flamengo: 1895, palmeiras: 1914, cruzeiro: 1921, mirassol: 1925, fluminense: 1902, botafogo: 1904, bahia: 1931, 'sao-paulo': 1930, gremio: 1903, bragantino: 1928,
  'atletico-mg': 1908, santos: 1912, corinthians: 1910, vasco: 1898, vitoria: 1899, internacional: 1909, coritiba: 1909, 'athletico-pr': 1924, chapecoense: 1973, remo: 1905,
};
export const foundedOf = (clubId: string) => FOUNDED[clubId];
export const ALMANAC_PRICE = 24;
export const ALMANAC_CHAPTERS = ['Fundação', 'Estádio', 'Ídolos de hoje', 'Rivais', 'Títulos'] as const;
