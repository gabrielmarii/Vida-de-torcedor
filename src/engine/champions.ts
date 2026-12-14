// UEFA Champions League: fase de liga (36 clubes, 8 jogos), playoff, oitavas,
// quartas, semifinais e final única. Seu clube não joga: você assiste pela TV
// (ver tvPicks em sim.ts), compra ingresso e viaja. Tudo SIMULADO.

import { clubById } from '../data/clubs';
import { CHAMPIONS, CHAMPIONS_FIELD, CHAMPIONS_FINAL_VENUES } from '../data/champions';
import { VENUES } from '../data/world';
import { addNews, koFixture, matchWinner, standings, tieWinner } from './league';
import { createRng, hashSeed } from './rng';
import { DAY, HOUR, MIN, startOfDay, weekdayOnOrAfter } from './time';
import { cityById } from '../data/cities';
import { newEuroDraft, type EuroDraft } from './eurotrip';
import { venueOf } from './world';
import type { Fixture, GameState, LeagueState } from './types';

const KO_ROUND: Record<string, number> = { Playoff: 20, Oitavas: 22, Quartas: 24, Semifinal: 26, Final: 30 };
const TIMES = [13 * HOUR + 45 * MIN, 16 * HOUR];

/** Fixtures da fase de liga: grafo circular bipartido com 8 adversários por clube (4 em casa, 4 fora). */
export function championsLeagueFixtures(season: number, seed: number, clubs: string[]): Fixture[] {
  const rng = createRng(hashSeed(CHAMPIONS.code, season, seed));
  const ring = [...clubs];
  for (let i = ring.length - 1; i > 0; i--) { const j = rng.int(0, i); [ring[i], ring[j]] = [ring[j], ring[i]]; }
  const n = ring.length;
  const D = [1, 5, 11, 17];
  const rounds: [string, string][][] = Array.from({ length: 8 }, () => []);
  for (let e = 0; e < n; e += 2) {
    // clube par: (e, e+d) com e mandante, ou (e-d, e) com e visitante; a cor da aresta é a posição do deslocamento
    D.forEach((d, k) => rounds[k].push([ring[e], ring[(e + d) % n]]));
    D.forEach((d, k) => rounds[4 + k].push([ring[(e - d + n) % n], ring[e]]));
  }
  const out: Fixture[] = [];
  rounds.forEach((pairs, ri) => {
    const [m, d] = CHAMPIONS.matchdays[ri];
    const tue = weekdayOnOrAfter(season, m, d, 2);
    pairs.forEach(([home, away], i) => {
      const day = tue + (i < 9 ? 0 : DAY);
      const slot = i % 9 < 3 ? 0 : 1;
      out.push({
        id: `${CHAMPIONS.code}${season}-L${ri + 1}-${home}`, comp: 'champions', round: ri + 1, home, away, kickoff: day + TIMES[slot],
        played: false, hg: 0, ag: 0, events: [], broadcast: CHAMPIONS.broadcast,
      });
    });
  });
  return out;
}

/** Cria a Champions da temporada (início do ano, virada de temporada ou save antigo). */
export function championsSetup(s: GameState) {
  const L = s.league;
  L.champions = { clubs: [...CHAMPIONS_FIELD] };
  L.fixtures = L.fixtures.filter((f) => f.comp !== 'champions');
  L.fixtures.push(...championsLeagueFixtures(L.season, s.createdAt, L.champions.clubs));
}

export function ensureChampions(s: GameState) {
  const L = s.league;
  if (L.champions && L.fixtures.some((f) => f.comp === 'champions')) return;
  // clubes novos em saves antigos: força e elenco (mesma base de ensureWorld)
  championsSetup(s);
}

/** Sede e data da final (conhecida desde o início da temporada). */
export function championsFinalInfo(season: number, seed: number) {
  const known = CHAMPIONS.knownFinals[season];
  const ids = Object.keys(CHAMPIONS_FINAL_VENUES);
  const venueId = known ?? ids[createRng(hashSeed('ucl-final', season, seed)).int(0, ids.length - 1)];
  const venue = VENUES[venueId];
  const kickoff = weekdayOnOrAfter(season, CHAMPIONS.finalDate[0], CHAMPIONS.finalDate[1], 6) + 16 * HOUR;
  return { venue, kickoff, real: !!known };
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

export function championsChampion(L: LeagueState): string | null {
  const fin = L.fixtures.find((f) => f.comp === 'champions' && f.stage === 'Final');
  return fin?.played ? matchWinner(fin) : null;
}

const stageGames = (L: LeagueState, stage: string) => L.fixtures.filter((f) => f.comp === 'champions' && f.stage === stage);
/** Vencedores dos confrontos de uma fase, na ordem das chaves (id termina em -<n>-2). */
const winnersOf = (L: LeagueState, stage: string) =>
  stageGames(L, stage).filter((f) => f.leg === 2).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true })).map((f) => tieWinner(L, f)!);

function tie(s: GameState, stage: string, i: number, lower: string, higher: string, round: number) {
  const L = s.league;
  const [m, d] = CHAMPIONS.ko[stage];
  const ida = weekdayOnOrAfter(L.season, m, d, 2) + (i % 2 ? DAY : 0);
  const time = TIMES[i % 2];
  const id = `${CHAMPIONS.code}${L.season}-${stage}-${String(i).padStart(2, '0')}`;
  // o melhor classificado decide em casa
  koFixture(s, 'champions', `${id}-1`, stage, round, lower, higher, ida + time, { leg: 1, broadcast: CHAMPIONS.broadcast });
  koFixture(s, 'champions', `${id}-2`, stage, round + 1, higher, lower, ida + 7 * DAY + time, { leg: 2, broadcast: CHAMPIONS.broadcast });
}

/** Avança a fase eliminatória (chamado todo dia). */
export function progressChampions(s: GameState) {
  const L = s.league;
  if (!L.champions) return;
  const games = L.fixtures.filter((f) => f.comp === 'champions');
  if (!games.length || games.some((f) => !f.played)) return;
  const done = CHAMPIONS_KO_ORDER_DONE(L);
  const last = done[done.length - 1];
  if (last === 'Final') return;
  const table = championsTable(L).map((r) => r.clubId);
  if (!last) {
    // 9º ao 24º: playoff (9x24, 10x23...), 1º ao 8º vão direto às oitavas
    for (let i = 0; i < 8; i++) tie(s, 'Playoff', i, table[23 - i], table[8 + i], KO_ROUND.Playoff);
    addNews(s, null, 'Champions League: definido o playoff', `Direto nas oitavas: ${table.slice(0, 8).map((c) => clubById(c).short).join(', ')}. Playoff: ${Array.from({ length: 8 }, (_, i) => `${clubById(table[8 + i]).short} x ${clubById(table[23 - i]).short}`).join(' • ')}.`, 'geral');
    return;
  }
  if (last === 'Playoff') {
    const w = winnersOf(L, 'Playoff'); // w[i] = vencedor de (9+i) x (24-i)
    // 1º pega o vencedor de 16x17 (i=7) ... 8º pega 9x24 (i=0)
    for (let i = 0; i < 8; i++) tie(s, 'Oitavas', i, w[7 - i], table[i], KO_ROUND.Oitavas);
    addNews(s, null, 'Champions League: oitavas definidas', Array.from({ length: 8 }, (_, i) => `${clubById(table[i]).short} x ${clubById(w[7 - i]).short}`).join(' • '), 'geral');
    return;
  }
  const next = last === 'Oitavas' ? 'Quartas' : last === 'Quartas' ? 'Semifinal' : 'Final';
  const w = winnersOf(L, last);
  if (next !== 'Final') {
    for (let i = 0; i < w.length; i += 2) {
      const [hi, lo] = table.indexOf(w[i]) <= table.indexOf(w[i + 1]) ? [w[i], w[i + 1]] : [w[i + 1], w[i]];
      tie(s, next, i / 2, lo, hi, KO_ROUND[next]);
    }
    addNews(s, null, `Champions League: ${next === 'Quartas' ? 'quartas' : 'semifinais'} definidas`, Array.from({ length: w.length / 2 }, (_, i) => `${clubById(w[2 * i]).short} x ${clubById(w[2 * i + 1]).short}`).join(' • '), 'geral');
    return;
  }
  const info = championsFinalInfo(L.season, s.createdAt);
  koFixture(s, 'champions', `${CHAMPIONS.code}${L.season}-final`, 'Final', KO_ROUND.Final, w[0], w[1], info.kickoff, { venue: info.venue.id, broadcast: CHAMPIONS.broadcastFinal });
  addNews(s, null, `Final da Champions League: ${clubById(w[0]).name} x ${clubById(w[1]).name}`, `Jogo único no ${info.venue.stadium}, sábado às 16h.`, 'geral');
}

const CHAMPIONS_KO_ORDER_DONE = (L: LeagueState) =>
  ['Playoff', 'Oitavas', 'Quartas', 'Semifinal', 'Final'].filter((st) => L.fixtures.some((f) => f.comp === 'champions' && f.stage === st));

/** Jogos de hoje/amanhã e destaques, para a tela. */
export const championsUpcoming = (L: LeagueState, now: number, limit = 12): Fixture[] =>
  L.fixtures.filter((f) => f.comp === 'champions' && !f.played && f.kickoff > now - 2 * HOUR).sort((a, b) => a.kickoff - b.kickoff).slice(0, limit);

export const isChampionsWeek = (L: LeagueState, now: number) =>
  L.fixtures.some((f) => f.comp === 'champions' && Math.abs(f.kickoff - now) < 3 * DAY);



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
