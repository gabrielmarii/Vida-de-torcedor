// Torneios da FIFA: Copa Intercontinental (todo dezembro, no Catar) e Copa do
// Mundo de Clubes (de 4 em 4 anos). Campo neutro, adversários de outras
// confederações sorteados pela força e resultados simulados.

import { LIGAS_DEFS } from '../data/ligasMundo';
import { ALL_CLUBS, clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { FIRST_M, LAST } from '../data/names';
import { INTERCONTINENTAL, MUNDIAL, VENUES, WORLD_CLUBS, confedOf, isMundialYear, nextMundialYear, type Confed } from '../data/world';
import { championsChampion } from './champions';
import { ensureEuro } from './euro';
import { ensureNations } from './nations';
import { ensureFriendlies } from './friendlies';
import { addNews, generateSquad, koFixture, matchWinner, roundRobin, standings } from './league';
import { createRng, hashSeed, type Rng } from './rng';
import { DAY, HOUR, mk, startOfDay, weekday } from './time';
import type { Fixture, GameState, LeagueState } from './types';

// ---------- Local da partida ----------

export interface VenueInfo { id: string; stadium: string; cityId: string; capacity: number; neutral: boolean }

/** Estádio e cidade da partida: campo neutro nos torneios da FIFA, senão a casa do mandante. */
export function venueOf(f: { home: string; venue?: string }): VenueInfo {
  const v = f.venue ? VENUES[f.venue] : undefined;
  if (v) return { ...v, neutral: true };
  const c = clubById(f.home);
  return { id: c.id, stadium: c.stadium, cityId: c.cityId, capacity: c.capacity, neutral: false };
}

const LIGA_CLUB_IDS = new Set(LIGAS_DEFS.flatMap((l) => l.clubs));
const isBrazilian = (clubId: string) => cityById(clubById(clubId).cityId).country === 'Brasil';

function pickByStrength(rng: Rng, L: LeagueState, pool: string[], exclude: string[] = []) {
  const list = pool.filter((c) => !exclude.includes(c));
  const w = list.map((c) => Math.max(1, (L.strength[c] ?? clubById(c).strength) - 60) ** 2);
  let x = rng.next() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) {
    x -= w[i];
    if (x <= 0) return list[i];
  }
  return list[list.length - 1];
}

/**
 * Tira jogos dos clubes do intervalo [from, to] (estão no torneio da FIFA) e
 * remarca no primeiro dia livre depois, sem dois jogos em menos de 40h.
 */
function clearWindow(s: GameState, clubs: string[], from: number, to: number, why: string) {
  const L = s.league;
  const moved: Fixture[] = [];
  for (const f of L.fixtures) {
    if (f.played || f.venue || !clubs.some((c) => c === f.home || c === f.away) || f.kickoff < from || f.kickoff > to) continue;
    const involved = [f.home, f.away];
    const busy = (t: number) => L.fixtures.some((x) => x !== f && !moved.includes(x) && (involved.includes(x.home) || involved.includes(x.away)) && Math.abs(x.kickoff - t) < 40 * HOUR)
      || moved.some((x) => (involved.includes(x.home) || involved.includes(x.away)) && Math.abs(x.kickoff - t) < 40 * HOUR);
    let t = startOfDay(to) + 2 * DAY + (f.kickoff - startOfDay(f.kickoff));
    for (let k = 0; k < 90 && (busy(t) || ![3, 4].includes(weekday(t))); k++) t += DAY;
    f.kickoff = t;
    moved.push(f);
  }
  if (moved.length) addNews(s, null, `Jogos adiados por causa ${why}`, moved.slice(0, 6).map((f) => `${clubById(f.home).short} x ${clubById(f.away).short} → ${new Date(f.kickoff).toISOString().slice(8, 10)}/${new Date(f.kickoff).toISOString().slice(5, 7)}`).join(' • '), 'geral');
}

/** Força, elenco e diretoria dos clubes que o save ainda não tem. */
export function ensureWorldClubs(s: GameState) {
  const L = s.league;
  const rng = createRng(hashSeed('migra-world', s.createdAt));
  for (const c of [...WORLD_CLUBS, ...ALL_CLUBS]) {
    if (L.strength[c.id] != null) continue;
    L.strength[c.id] = c.strength + rng.int(-2, 2);
    L.squads[c.id] = generateSquad(c.id, L.strength[c.id], s.createdAt);
    L.coaches[c.id] = `${rng.pick(FIRST_M)} ${rng.pick(LAST)}`;
    L.presidents[c.id] = `${rng.pick(FIRST_M)} ${rng.pick(LAST)}`;
    L.boardApproval[c.id] = rng.int(55, 85);
  }
}

/** Clubes de fora (Europa, Concacaf, Ásia, África, Oceania) em saves antigos. */
export function ensureWorld(s: GameState) {
  const L = s.league;
  ensureWorldClubs(s);
  // save no ano do Mundial e antes da abertura: monta o torneio
  if (isMundialYear(L.season) && !L.mundial && s.now < mundialStart(L.season) - DAY) mundialSetup(s);
  ensureEuro(s);
  ensureNations(s);
  ensureFriendlies(s);
}

// ---------- Copa Intercontinental ----------

const ITC_BROADCAST = ['Globo', 'SporTV'];

export function intercontinentalDay(season: number) {
  let t = mk(season, INTERCONTINENTAL.start[0], INTERCONTINENTAL.start[1]);
  while (weekday(t) !== 3) t += DAY;
  return t;
}

/** Campeões das outras confederações (definidos quando sai o campeão da Libertadores). */
function intercontinentalSides(s: GameState) {
  const L = s.league;
  if (L.intercontinental) return L.intercontinental;
  const rng = createRng(hashSeed(INTERCONTINENTAL.code, L.season, s.createdAt));
  const p = INTERCONTINENTAL.pools;
  L.intercontinental = { concacaf: pickByStrength(rng, L, p.concacaf), challenger: pickByStrength(rng, L, p.challenger), uefa: championsChampion(L) ?? pickByStrength(rng, L, p.uefa) };
  const { concacaf, challenger, uefa } = L.intercontinental;
  addNews(s, null, `${clubById(uefa).name} é o campeão europeu`, `Na Intercontinental, espera o vencedor da Copa Challenger. ${clubById(concacaf).name} (Concacaf) e ${clubById(challenger).name} (playoff África-Ásia-Pacífico) também estão no Catar.`, 'geral');
  return L.intercontinental;
}

export function progressIntercontinental(s: GameState) {
  const L = s.league;
  const lib = L.fixtures.find((f) => f.comp === 'libertadores' && f.stage === 'Final');
  // no save só da Intercontinental, o campeão da América já vem definido
  const america = s.focus ? s.focus.libChampion : lib?.played ? matchWinner(lib) : null;
  if (!america) return;
  const games = L.fixtures.filter((f) => f.comp === 'intercontinental').sort((a, b) => a.round - b.round);
  if (games.some((f) => !f.played) || games.length >= INTERCONTINENTAL.stages.length) return;
  const sides = intercontinentalSides(s);
  let day = intercontinentalDay(L.season);
  while (day < startOfDay(s.now) + 3 * DAY) day += 7 * DAY;
  if (games.length) day = startOfDay(games[0].kickoff);
  const i = games.length;
  const st = INTERCONTINENTAL.stages[i];
  const home = i === 0 ? america : matchWinner(games[i - 1])!;
  const away = i === 0 ? sides.concacaf : i === 1 ? sides.challenger : sides.uefa;
  const f = koFixture(s, 'intercontinental', `${INTERCONTINENTAL.code}${L.season}-${i}`, st.stage, i + 1, home, away, day + st.dayOffset * DAY + st.hour * HOUR, { venue: st.venue, broadcast: isBrazilian(home) ? ITC_BROADCAST : ['CazéTV'] });
  if (i === 0) {
    const end = day + INTERCONTINENTAL.stages[2].dayOffset * DAY + DAY;
    clearWindow(s, [home], day - 3 * DAY, end, 'da Copa Intercontinental');
  }
  addNews(s, null, `Intercontinental: ${clubById(home).name} x ${clubById(away).name}`, `${st.stage} no ${VENUES[st.venue].stadium}, em Doha (Catar), ${new Date(f.kickoff).toISOString().slice(8, 10)}/12 às ${st.hour}h de Brasília.`, 'geral');
}

export function intercontinentalChampion(L: LeagueState): string | null {
  const fin = L.fixtures.find((f) => f.comp === 'intercontinental' && f.stage === 'Final');
  return fin?.played ? matchWinner(fin) : null;
}

// ---------- Copa do Mundo de Clubes ----------

export const MUNDIAL_GROUPS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const MUNDIAL_TIMES = [13, 16, 19, 22];
/** dia (desde a abertura) de cada fase do mata-mata */
export const KO_DAYS: Record<string, number> = { Oitavas: 15, 'Quartas de final': 20, Semifinal: 24, Final: 28 };
export const KO_ORDER = ['Oitavas', 'Quartas de final', 'Semifinal', 'Final'];

export const mundialStart = (season: number) => mk(season, MUNDIAL.start[0], MUNDIAL.start[1]);

/** Pontos de cada clube na Libertadores da temporada (vitória 3, empate 1, bônus por fase). */
export function libRankingPoints(L: LeagueState): Record<string, number> {
  const pts: Record<string, number> = {};
  const bonus: Record<string, number> = { 'Quartas de final': 2, Semifinal: 4, Final: 6 };
  for (const f of L.fixtures) {
    if (f.comp !== 'libertadores' || !f.played) continue;
    const w = matchWinner(f);
    for (const c of [f.home, f.away]) {
      pts[c] = (pts[c] ?? 0) + (w === c ? 3 : !w ? 1 : 0);
    }
  }
  // bônus por chegar à fase (conta uma vez por confronto: o jogo de ida ou a final)
  for (const f of L.fixtures.filter((x) => x.comp === 'libertadores' && x.stage && x.leg !== 2)) {
    for (const c of [f.home, f.away]) pts[c] = (pts[c] ?? 0) + (bonus[f.stage!] ?? 0);
  }
  const fin = L.fixtures.find((f) => f.comp === 'libertadores' && f.stage === 'Final');
  const champ = fin?.played ? matchWinner(fin) : null;
  if (champ) pts[champ] += 6;
  return pts;
}

export interface MundialEntry { clubId: string; reason: string; confed: Confed }

/** Libertadores que valem vaga (as 4 temporadas antes do Mundial). */
const libWindow = (year: number) => [year - 4, year - 3, year - 2, year - 1];

function libChampionOf(L: LeagueState, season: number): string | null {
  return MUNDIAL.realLibChampions[season] ?? L.history.find((h) => h.season === season)?.libertadores ?? (L.season === season ? (() => {
    const fin = L.fixtures.find((f) => f.comp === 'libertadores' && f.stage === 'Final');
    return fin?.played ? matchWinner(fin) : null;
  })() : null);
}

/** Ranking da Conmebol para o Mundial (soma das 4 Libertadores; a temporada atual entra parcial). */
export function conmebolRanking(L: LeagueState, year: number): [string, number][] {
  const total: Record<string, number> = {};
  const add = (pts: Record<string, number>) => { for (const [c, p] of Object.entries(pts)) total[c] = (total[c] ?? 0) + p; };
  if (libWindow(year)[0] <= 2026) add(MUNDIAL.seedRanking);
  for (const season of libWindow(year)) {
    const h = L.history.find((x) => x.season === season);
    if (h?.libPoints) add(h.libPoints);
    else if (season === L.season) add(libRankingPoints(L));
  }
  return Object.entries(total).sort((a, b) => b[1] - a[1]);
}

/** Classificados ao Mundial do ano (vagas da Conmebol pelo jogo; demais confederações fixas). */
export function mundialEntries(L: LeagueState, year: number): MundialEntry[] {
  const out: MundialEntry[] = [];
  const has = (c: string) => out.some((e) => e.clubId === c);
  // Libertadores ainda sem campeão seguram a vaga (prévia antes do Mundial)
  let pending = 0;
  for (const season of libWindow(year)) {
    const c = libChampionOf(L, season);
    if (!c) pending++;
    else if (!has(c)) out.push({ clubId: c, reason: `Campeão da Libertadores ${season}`, confed: 'CONMEBOL' });
  }
  const guest = MUNDIAL.invited[year];
  if (guest && !has(guest)) out.push({ clubId: guest, reason: 'Vaga de convite', confed: 'CONMEBOL' });
  const country = (c: string) => cityById(clubById(c).cityId).country;
  for (const [c] of conmebolRanking(L, year)) {
    if (out.filter((e) => e.confed === 'CONMEBOL').length + pending >= MUNDIAL.slots.CONMEBOL) break;
    if (has(c) || !clubById(c)) continue;
    if (out.filter((e) => e.confed === 'CONMEBOL' && country(e.clubId) === country(c)).length >= 2) continue;
    out.push({ clubId: c, reason: 'Ranking da Conmebol', confed: 'CONMEBOL' });
  }
  for (const w of WORLD_CLUBS) {
    const confed = confedOf(w.id);
    if (w.id === MUNDIAL.hostClub) out.push({ clubId: w.id, reason: 'Vaga do país-sede', confed });
    else if (out.filter((e) => e.confed === confed).length < MUNDIAL.slots[confed]) out.push({ clubId: w.id, reason: confed === 'UEFA' ? 'Campeão europeu ou ranking da UEFA' : `Vaga da ${confed}`, confed });
  }
  return out;
}

/** Sorteio dos grupos e tabela da fase de grupos do Mundial (no início da temporada). */
export function mundialSetup(s: GameState, entries = mundialEntries(s.league, s.league.season)) {
  const L = s.league;
  const year = L.season;
  const rng = createRng(hashSeed(MUNDIAL.code, year, s.createdAt));
  const ranked = [...entries].sort((a, b) => (L.strength[b.clubId] ?? 0) - (L.strength[a.clubId] ?? 0));
  const groups: Record<string, string[]> = Object.fromEntries(MUNDIAL_GROUPS.map((g) => [g, [] as string[]]));
  for (let pot = 0; pot < 4; pot++) {
    const list = ranked.slice(pot * 8, pot * 8 + 8);
    for (let i = list.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [list[i], list[j]] = [list[j], list[i]];
    }
    for (const e of list) {
      const open = MUNDIAL_GROUPS.filter((g) => groups[g].length === pot);
      // mesma confederação não se cruza no grupo (a UEFA pode ter dois)
      const fits = open.filter((g) => groups[g].filter((c) => confedOf(c) === e.confed).length < (e.confed === 'UEFA' ? 2 : 1));
      groups[(fits.length ? fits : open)[0]].push(e.clubId);
    }
  }
  L.mundial = { groups, qualified: Object.fromEntries(entries.map((e) => [e.clubId, e.reason])) };
  const start = mundialStart(year);
  MUNDIAL_GROUPS.forEach((g, gi) => {
    roundRobin(rng, groups[g]).forEach((pairs, ri) => {
      // 2 grupos por dia; na última rodada os dois jogos do grupo são no mesmo horário
      const day = start + (ri * 5 + Math.floor(gi / 2)) * DAY;
      pairs.forEach(([home, away], i) => {
        const slot = (gi % 2) * 2 + (ri === 2 ? 1 : i);
        L.fixtures.push({
          id: `${MUNDIAL.code}${year}-${g}-${ri + 1}-${home}`, comp: 'mundial', group: g, round: ri + 1, home, away,
          kickoff: day + MUNDIAL_TIMES[slot] * HOUR,
          venue: MUNDIAL.venues[(gi + ri + i) % MUNDIAL.venues.length], played: false, hg: 0, ag: 0, events: [],
          broadcast: [home, away].some(isBrazilian) ? ['Globo', 'SporTV', 'CazéTV'] : ['CazéTV', 'DAZN'],
        });
      });
    });
  });
  const br = entries.filter((e) => isBrazilian(e.clubId)).map((e) => e.clubId);
  // clubes de ligas do módulo de ligas do mundo (MLS, Japão...) também têm jogos adiados
  const dom = entries.filter((e) => isBrazilian(e.clubId) || LIGA_CLUB_IDS.has(e.clubId)).map((e) => e.clubId);
  clearWindow(s, dom, start - 3 * DAY, start + (KO_DAYS.Final + 1) * DAY, 'do Mundial de Clubes');
  addNews(s, null, `Sorteio do Mundial de Clubes ${year}`, `${MUNDIAL_GROUPS.map((g) => `Grupo ${g}: ${groups[g].map((c) => clubById(c).short).join(', ')}`).join(' • ')}. Brasileiros: ${br.map((c) => clubById(c).name).join(', ') || 'nenhum'}.`, 'geral');
}

/** Vencedores da fase anterior em ordem de chave. */
const koWinners = (L: LeagueState, stage: string) =>
  L.fixtures.filter((f) => f.comp === 'mundial' && f.stage === stage).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true })).map((f) => matchWinner(f)!);

export function progressMundial(s: GameState) {
  const L = s.league;
  if (!L.mundial) return;
  const games = L.fixtures.filter((f) => f.comp === 'mundial');
  if (!games.length || games.some((f) => !f.played)) return;
  const done = KO_ORDER.filter((st) => games.some((f) => f.stage === st));
  const last = done[done.length - 1];
  if (last === 'Final') return;
  let pairs: [string, string][];
  let stage: string;
  if (!last) {
    const pos = (g: string, i: number) => standings(L, 'mundial', g)[i].clubId;
    stage = 'Oitavas';
    pairs = [['A', 'B'], ['C', 'D'], ['E', 'F'], ['G', 'H'], ['B', 'A'], ['D', 'C'], ['F', 'E'], ['H', 'G']].map(([x, y]) => [pos(x, 0), pos(y, 1)]);
  } else {
    stage = KO_ORDER[KO_ORDER.indexOf(last) + 1];
    const w = koWinners(L, last);
    pairs = [];
    for (let i = 0; i < w.length; i += 2) pairs.push([w[i], w[i + 1]]);
  }
  const start = mundialStart(L.season);
  const rng = createRng(hashSeed(MUNDIAL.code, stage, L.season, s.createdAt));
  pairs.forEach(([home, away], i) => {
    const perDay = stage === 'Final' ? 1 : 2;
    const day = start + (KO_DAYS[stage] + Math.floor(i / perDay)) * DAY;
    const venue = stage === 'Final' ? MUNDIAL.finalVenue : stage === 'Semifinal' ? MUNDIAL.venues[i] : MUNDIAL.venues[rng.int(0, MUNDIAL.venues.length - 1)];
    koFixture(s, 'mundial', `${MUNDIAL.code}${L.season}-${stage}-${i}`, stage, 10 + KO_ORDER.indexOf(stage), home, away, day + (stage === 'Final' ? 16 : i % 2 ? 22 : 16) * HOUR, {
      venue, broadcast: [home, away].some(isBrazilian) || stage === 'Final' ? ['Globo', 'SporTV', 'CazéTV'] : ['CazéTV', 'DAZN'],
    });
  });
  addNews(s, null, `Mundial de Clubes: ${stage === 'Final' ? 'a final' : stage.toLowerCase()}`, pairs.map(([a, b]) => `${clubById(a).short} x ${clubById(b).short}`).join(' • '), 'geral');
}

export function mundialChampion(L: LeagueState): string | null {
  const fin = L.fixtures.find((f) => f.comp === 'mundial' && f.stage === 'Final');
  return fin?.played ? matchWinner(fin) : null;
}

/** Até onde o clube foi no Mundial (ou null se não jogou). */
export function mundialRun(L: LeagueState, club: string): string | null {
  if (!L.mundial?.qualified[club]) return null;
  if (mundialChampion(L) === club) return 'Campeão do mundo';
  const ko = L.fixtures.filter((f) => f.comp === 'mundial' && f.stage && (f.home === club || f.away === club)).sort((a, b) => b.round - a.round)[0];
  return ko ? (ko.stage === 'Final' ? 'Vice-campeão' : ko.stage!) : 'Fase de grupos';
}

/** Torneios da FIFA: chamado todo dia junto com as outras competições. */
export function progressWorld(s: GameState) {
  progressIntercontinental(s);
  progressMundial(s);
}

export { nextMundialYear };
