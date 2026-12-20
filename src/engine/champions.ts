// UEFA Champions League (e utilidades europeias comuns): o calendário, a fase de liga e o mata-mata
// ficam em engine/euro.ts (jogos reais de 2026/27). Aqui: consultas da Champions, TV e pacote de viagem.
// Seu clube não joga: você assiste pela TV (tvPicks), compra ingresso e viaja. Resultados futuros SIMULADOS.

import { clubById } from '../data/clubs';
import { VENUES } from '../data/world';
import { cityById } from '../data/cities';
import { standings } from './league';
import { euroWinner, uefaFinalInfo } from './euro';
import { DAY, MIN, startOfDay } from './time';
import { newEuroDraft, type EuroDraft } from './eurotrip';
import { venueOf } from './world';
import type { Fixture, GameState, LeagueState } from './types';

/** Sede e data da final da Champions da temporada europeia que começa em `season` (2026 = 2026/27). */
export function championsFinalInfo(season: number, seed: number) {
  const f = uefaFinalInfo('champions', season, seed);
  return { venue: VENUES[f.venue], kickoff: f.day + 16 * 3600_000, real: f.real };
}

export const championsTable = (L: LeagueState) => standings(L, 'champions');

/** Fase do mata-mata onde cada clube está (ex.: 'Oitavas'), ou 'Fase de liga'/'Eliminado'. */
export function championsRun(L: LeagueState, club: string): string {
  if (championsChampion(L) === club) return 'Campeão';
  const ko = L.fixtures.filter((f) => f.comp === 'champions' && f.stage && (f.home === club || f.away === club)).sort((a, b) => b.round - a.round)[0];
  if (ko) return ko.stage === 'Final' ? 'Vice' : ko.stage!;
  const pos = championsTable(L).findIndex((r) => r.clubId === club) + 1;
  return pos ? `${pos}º na fase de liga` : '—';
}

/** Campeão da Champions que termina no ano do jogo (a final é em maio/junho). */
export function championsChampion(L: LeagueState): string | null {
  return euroWinner(L, 'champions', L.season);
}

/** Marca ou desmarca um jogo da Champions para assistir pela TV (a tela ao vivo abre sozinha no apito). */
export function toggleTvPick(s: GameState, f: Fixture): { ok: boolean; msg: string } {
  if (f.played || f.kickoff < s.now - 100 * MIN) return { ok: false, msg: 'Esse jogo já passou.' };
  const picks = (s.tvPicks ??= []);
  const i = picks.indexOf(f.id);
  if (i >= 0) { picks.splice(i, 1); return { ok: true, msg: 'Jogo tirado da sua lista de TV.' }; }
  if (picks.length >= 12) return { ok: false, msg: 'Você já marcou 12 jogos. Assista a alguns antes.' };
  picks.push(f.id);
  return { ok: true, msg: `Marcado: ${clubById(f.home).short} x ${clubById(f.away).short}. A transmissão abre no apito inicial.` };
}

// ---------- Pacote da Champions (jogo ou final) ----------

/** Rascunho da Eurotrip de uma parada só: chega na véspera e fica 3 noites na cidade do jogo. */
export function championsPackageDraft(s: GameState, f: Fixture, over: Partial<EuroDraft> = {}): EuroDraft {
  const city = venueOf(f).cityId;
  return newEuroDraft(s, { start: startOfDay(f.kickoff) - DAY, stops: [{ cityId: city, nights: 3 }], modes: [], spots: 1, matches: [`ucl-${f.id}`], stay: 'hotel', food: 'medio', ...over });
}

/** Dá para fazer pacote: a cidade tem aeroporto e o jogo é futuro. */
export const championsPackageOk = (f: Fixture, now: number) => !f.played && f.kickoff > now + 2 * DAY && cityById(venueOf(f).cityId).airports.length > 0;
