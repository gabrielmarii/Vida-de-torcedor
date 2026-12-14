// Nomes reais de jogadores por clube. Só os nomes são reais; atributos são simulados.
import type { SquadPlayer } from '../../engine/types';
import { SQUADS_A } from './serieA';
import { SQUADS_EU } from './europa';
import { SQUADS_OUTROS } from './outros';

type Pos = SquadPlayer['pos'];
const RAW: Record<string, string> = { ...SQUADS_A, ...SQUADS_EU, ...SQUADS_OUTROS };
const cache = new Map<string, Partial<Record<Pos, string[]>>>();

/** Nomes reais do clube por posição (sem repetir), ou {} se o clube não tem elenco real cadastrado. */
export function realNames(clubId: string): Partial<Record<Pos, string[]>> {
  const hit = cache.get(clubId);
  if (hit) return hit;
  const out: Partial<Record<Pos, string[]>> = {};
  const seen = new Set<string>();
  for (const part of (RAW[clubId] ?? '').split(';')) {
    const [pos, list] = part.split(':');
    if (!list) continue;
    out[pos.trim() as Pos] = list.split(',').map((n) => n.trim()).filter((n) => n && !seen.has(n) && seen.add(n));
  }
  cache.set(clubId, out);
  return out;
}

export const realSquadClubs = () => Object.keys(RAW);
