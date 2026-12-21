// Camisaria: camisas de clubes e seleções. Preços, raridades e estados são SIMULADOS (nada de marcas reais).
import { ALL_CLUBS, clubById } from './clubs';
import { ROSTERS } from './rosters';
import { hashSeed } from '../engine/rng';

export type ShirtKind = 'titular' | 'reserva' | 'retro' | 'autografada';
export type ShirtRarity = 'comum' | 'rara' | 'lendaria';
export type ShirtSize = 'P' | 'M' | 'G' | 'GG';

export interface ShirtInfo {
  teamId: string;
  teamName: string;
  season: number;
  kind: ShirtKind;
  size: ShirtSize;
  /** estado de conservação, 0-100 */
  condition: number;
  rarity: ShirtRarity;
  signedBy?: string;
  worn: number;
  lastWorn?: number;
  /** Personalização (nome e número nas costas). */
  printName?: string;
  printNumber?: number;
  /** Na moldura (quadro de autografadas). */
  framed?: boolean;
  /** Veio de troca e é falsificada (só se sabe depois de conferir). */
  fake?: boolean;
  /** Autenticidade já conferida. */
  checked?: boolean;
}

export const PRINT_FEE = 90;

/** Valida nome/número da personalização; devolve erro ou o texto normalizado. */
export function checkPrint(name: string, number: number): { error?: string; name: string } {
  const n = name.trim().replace(/\s+/g, ' ').toUpperCase();
  if (n.length < 2 || n.length > 12) return { error: 'O nome precisa ter de 2 a 12 letras.', name: n };
  if (!/^[A-ZÀ-Ý][A-ZÀ-Ý '-]*$/.test(n)) return { error: 'Só letras no nome da camisa.', name: n };
  if (!Number.isInteger(number) || number < 0 || number > 99) return { error: 'O número vai de 0 a 99.', name: n };
  return { name: n };
}

export interface ShirtTeam { id: string; name: string; emoji: string; colors: [string, string]; national: boolean }

export const SIZES: ShirtSize[] = ['P', 'M', 'G', 'GG'];
export const KIND_LABEL: Record<ShirtKind, string> = { titular: 'Titular', reserva: 'Reserva', retro: 'Retrô', autografada: 'Autografada' };
export const RARITY_LABEL: Record<ShirtRarity, string> = { comum: 'Comum', rara: 'Rara', lendaria: 'Lendária' };

const NATIONALS: [string, string, string, string, string][] = [
  ['sel-brasil', 'Brasil', '🇧🇷', '#f6c400', '#0b8a3a'], ['sel-argentina', 'Argentina', '🇦🇷', '#6cace4', '#ffffff'],
  ['sel-uruguai', 'Uruguai', '🇺🇾', '#6cace4', '#111111'], ['sel-franca', 'França', '🇫🇷', '#1a3e8c', '#d8232a'],
  ['sel-alemanha', 'Alemanha', '🇩🇪', '#ffffff', '#111111'], ['sel-italia', 'Itália', '🇮🇹', '#1d4fa3', '#ffffff'],
  ['sel-espanha', 'Espanha', '🇪🇸', '#c4161c', '#f6c400'], ['sel-inglaterra', 'Inglaterra', '🏴󠁧󠁢󠁥󠁮󠁧󠁿', '#ffffff', '#1a3e8c'],
  ['sel-portugal', 'Portugal', '🇵🇹', '#a3121a', '#0b6b3a'], ['sel-holanda', 'Holanda', '🇳🇱', '#f28c1c', '#111111'],
  ['sel-croacia', 'Croácia', '🇭🇷', '#d8232a', '#ffffff'], ['sel-colombia', 'Colômbia', '🇨🇴', '#f6c400', '#1a3e8c'],
  ['sel-mexico', 'México', '🇲🇽', '#0b6b3a', '#d8232a'], ['sel-eua', 'Estados Unidos', '🇺🇸', '#ffffff', '#1a3e8c'],
  ['sel-japao', 'Japão', '🇯🇵', '#1a3e8c', '#ffffff'], ['sel-marrocos', 'Marrocos', '🇲🇦', '#a3121a', '#0b6b3a'],
  ['sel-bra-fem', 'Brasil feminina', '🇧🇷', '#f6c400', '#0b8a3a'], ['sel-eua-fem', 'Estados Unidos feminina', '🇺🇸', '#ffffff', '#1a3e8c'],
];

export const NATIONAL_TEAMS: ShirtTeam[] = NATIONALS.map(([id, name, emoji, a, b]) => ({ id, name, emoji, colors: [a, b], national: true }));

export function shirtTeam(id: string): ShirtTeam {
  const n = NATIONAL_TEAMS.find((t) => t.id === id);
  if (n) return n;
  const c = clubById(id);
  return { id, name: c.name, emoji: '👕', colors: c.colors, national: false };
}

export function shirtTeams(): ShirtTeam[] {
  const seen = new Set<string>();
  const clubs = ALL_CLUBS.filter((c) => !seen.has(c.id) && seen.add(c.id)).map((c) => ({ id: c.id, name: c.name, emoji: '👕', colors: c.colors, national: false }));
  return [...clubs, ...NATIONAL_TEAMS];
}

export const shirtKey = (teamId: string, season: number, kind: ShirtKind) => `${teamId}:${season}:${kind}`;
const h = (...p: (string | number)[]) => hashSeed('shirt', ...p);

export function rarityOf(teamId: string, season: number, kind: ShirtKind): ShirtRarity {
  if (kind === 'autografada') return 'rara';
  if (kind !== 'retro') return 'comum';
  const r = h(teamId, season) % 100;
  return r < 5 ? 'lendaria' : r < 22 ? 'rara' : 'comum';
}

/** Estado de uma camisa retrô à venda (nova com etiqueta até desgastada). */
export function retroCondition(teamId: string, season: number): number {
  return [100, 88, 74, 55][h(teamId, season, 'cond') % 4];
}
export const conditionLabel = (c: number) => (c >= 98 ? 'Nova com etiqueta' : c >= 85 ? 'Ótimo estado' : c >= 70 ? 'Bom estado' : c >= 50 ? 'Desgastada' : 'Gasta');

/** Quem assinou: um dos cinco jogadores de maior valor do elenco. */
export function signerOf(teamId: string, season: number): string | undefined {
  const rows = ROSTERS[teamId];
  if (!rows?.length) return undefined;
  const top = rows.slice().sort((a, b) => b[4] - a[4]).slice(0, 5);
  return top[h(teamId, season, 'sig') % top.length][1];
}
export const canSign = (teamId: string) => !!ROSTERS[teamId]?.length;

const RARITY_MULT: Record<ShirtRarity, number> = { comum: 1, rara: 2.4, lendaria: 6 };

/** Preço de tabela (antes de desconto de sócio). */
export function shirtPrice(teamId: string, season: number, kind: ShirtKind, nowYear: number): number {
  const t = shirtTeam(teamId);
  const tier = t.national ? 1.15 : clubById(teamId).strength >= 78 ? 1.1 : 1;
  let base: number;
  if (kind === 'titular') base = 399;
  else if (kind === 'reserva') base = 379;
  else if (kind === 'retro') {
    const age = Math.max(0, nowYear - season);
    base = (249 + Math.min(age, 60) * 7) * RARITY_MULT[rarityOf(teamId, season, kind)] * (retroCondition(teamId, season) / 100 * 0.5 + 0.5);
  } else {
    const rows = ROSTERS[teamId] ?? [];
    const star = rows.find((r) => r[1] === signerOf(teamId, season));
    base = 850 + Math.min(star ? star[4] : 1, 40) * 90;
  }
  return Math.round(base * tier);
}

export const SHIRT_ART_COLORS = (teamId: string): [string, string] => shirtTeam(teamId).colors;
