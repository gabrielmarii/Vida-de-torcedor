// Sede e horário das finais em jogo único (Copa do Brasil, Libertadores e
// Sul-Americana). Função pura da temporada e da semente do save: a sede já é
// conhecida na abertura do ano e não muda (saves antigos não precisam migrar).

import { CONTINENTAL, CUP_STAGES } from '../data/competitions';
import { FINAL_CANDIDATES, KNOWN_FINALS, type FinalComp } from '../data/finals';
import { VENUES, type Venue } from '../data/world';
import { createRng, hashSeed } from './rng';
import { DAY, HOUR, MIN, mk, weekday, weekdayOnOrAfter } from './time';

/** Domingo da Supercopa: seis dias antes da primeira rodada do Brasileirão (último sábado de janeiro). */
export function supercopaDay(season: number) {
  let start = mk(season, 1, 25);
  while (weekday(start) !== 6) start += DAY;
  return start - 6 * DAY;
}

export interface FinalInfo {
  comp: FinalComp;
  season: number;
  venue: Venue;
  /** sede oficial (CBF/Conmebol) ou sorteada pelo jogo */
  real: boolean;
  note?: string;
  kickoff: number;
}

export function finalInfo(comp: FinalComp, season: number, seed: number): FinalInfo {
  const known = KNOWN_FINALS[comp][season];
  let venueId = known?.venue;
  if (!venueId) {
    const c = FINAL_CANDIDATES[comp];
    const pool = c.bySeason?.[season] ?? c.default;
    venueId = createRng(hashSeed('final', comp, season, seed)).pick(pool);
  }
  let kickoff: number;
  if (known?.date) kickoff = mk(season, known.date[0], known.date[1], known.date[2]);
  else if (comp === 'supercopa') kickoff = supercopaDay(season) + 16 * HOUR;
  else if (comp === 'copa') {
    const st = CUP_STAGES[CUP_STAGES.length - 1];
    kickoff = weekdayOnOrAfter(season, st.month, st.day, 3) + 21 * HOUR + 30 * MIN;
  }
  else kickoff = weekdayOnOrAfter(season, CONTINENTAL[comp].final[0], CONTINENTAL[comp].final[1], 6) + 17 * HOUR;
  return { comp, season, venue: VENUES[venueId], real: !!known?.venue, note: known?.note, kickoff };
}
