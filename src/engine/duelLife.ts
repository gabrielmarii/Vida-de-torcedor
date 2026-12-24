// O que um duelo ao vivo contra um amigo de verdade deixa na vida do torcedor.
import { clubById } from '../data/clubs';
import type { DuelResult } from './duel';
import type { GameState } from './types';
import { clamp, notify } from './util';

export interface DuelLog {
  id: string;
  /** momento do jogo */
  t: number;
  foe: string;
  foeName: string;
  home: string;
  away: string;
  score: [number, number];
  mine: number;
  theirs: number;
  result: DuelResult;
}
const KEEP = 60;

/** Guarda o resultado uma vez só. Mexe pouco no humor: é zoeira entre amigos, não muda o campeonato. */
export function recordDuel(s: GameState, d: Omit<DuelLog, 't'>): boolean {
  const log = (s.duels ??= []);
  if (log.some((x) => x.id === d.id)) return false;
  log.unshift({ ...d, t: s.now });
  if (log.length > KEEP) log.length = KEEP;
  s.needs.happiness = clamp(s.needs.happiness + (d.result === 'V' ? 4 : d.result === 'E' ? 1 : -1));
  const match = `${clubById(d.home).name} ${d.score[0]} x ${d.score[1]} ${clubById(d.away).name}`;
  notify(s, d.result === 'V' ? `Você venceu ${d.foeName} no duelo!` : d.result === 'D' ? `${d.foeName} venceu o duelo` : `Duelo empatado com ${d.foeName}`,
    `${d.mine} a ${d.theirs} nos palpites de ${match}.`, 'social');
  return true;
}
/** Vitórias, empates e derrotas contra um amigo. */
export function duelRecord(s: GameState, foe: string): Record<DuelResult, number> {
  const out = { V: 0, E: 0, D: 0 };
  for (const d of s.duels ?? []) if (d.foe === foe) out[d.result]++;
  return out;
}
