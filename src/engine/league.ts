import { ALL_CLUBS, CLUBS, SERIE_B_CLUBS, SERIE_C_POOL, clubById, isRival } from '../data/clubs';
import { EURO_CLUBS } from '../data/euroClubs';
import { ARG_IDS, ARG_NEW, URU_IDS, URU_NEW } from '../data/mais';
import { LIGAS_DEFS, LIGAS_NEW } from '../data/ligasMundo';
import { CUP_CLUBS } from '../data/copasClubs';
import { CONTINENTAL, CONT_IDS, CUP_STAGES, ESTADUAIS, RECOPA, SUPERCOPA, isContinental } from '../data/competitions';
import { finalInfo } from './finals';
import { cityById } from '../data/cities';
import { FIRST_M, LAST, NICK } from '../data/names';
import { ROSTERS } from '../data/rosters';
import { ROSTERS_EURO } from '../data/rostersEuro';
import { createRng, hashSeed, poisson, type Rng } from './rng';
import { DAY, HOUR, MIN, mk, startOfDay, weekday, weekdayOnOrAfter } from './time';
import { INTERCONTINENTAL, MUNDIAL, isMundialYear } from '../data/world';
import { championsChampion } from './champions';
import { progressEuro } from './euro';
import { EURO_DEFS, isEuroComp, type EuroComp, type EuroLeagueId, type EuroUefaId } from '../data/euro';
import { ensureNations, nationsClose, progressNations } from './nations';
import { progressSeletivas, seletivasClose } from './seletivas';
import { ensureFriendlies, friendlyName, progressFriendlies } from './friendlies';
import { CUPS, isBrazilTeam } from '../data/nations';
import { intercontinentalChampion, libRankingPoints, mundialChampion, mundialRun, mundialSetup, progressWorld, venueOf } from './world';
import type { ContinentalComp, Fixture, FixtureOutcome, GameState, LeagueState, MatchEvent, SquadPlayer } from './types';
import { R, clamp, uid } from './util';
import { closeMais, fitCupStarts, femSquad, isFemId, isMais, maisClubsOf, maisFixtures, maisLabel, progressMais, seedMaisStrength, type MaisComp } from './mais';
import { REG_DEFS, brasilFixtures, fitFree, isRegional, progressRegional, regChampion, regSemifinalists, youthSquad, regClubsOf, SERIE_C_INITIAL, serieDInitial, type RegComp } from './brasil';

const POS_PLAN: [SquadPlayer['pos'], number][] = [['GOL', 3], ['ZAG', 4], ['LAT', 4], ['VOL', 3], ['MEI', 4], ['ATA', 5]];
const BROADCASTS = [['Globo', 'Premiere'], ['SporTV', 'Premiere'], ['CazéTV'], ['Amazon Prime Video'], ['Record', 'CazéTV'], ['Band'], ['Premiere']];
export const BROADCAST_KIND: Record<string, string> = { Globo: 'TV aberta', Record: 'TV aberta', Band: 'TV aberta', SporTV: 'TV paga', Premiere: 'Pay-per-view', CazéTV: 'YouTube', 'Amazon Prime Video': 'streaming', ESPN: 'TV paga', 'Disney+': 'streaming', 'Paramount+': 'streaming', DAZN: 'streaming' };
const CONT_BROADCASTS: Record<ContinentalComp, string[][]> = { libertadores: [['Globo', 'ESPN'], ['ESPN', 'Disney+'], ['Paramount+']], sulamericana: [['ESPN', 'Disney+'], ['Paramount+']] };

function playerName(rng: Rng) {
  return rng.chance(0.3) ? `${rng.pick(NICK)} ${rng.pick(LAST)}` : `${rng.pick(FIRST_M)} ${rng.pick(LAST)}`;
}

export function makePlayer(rng: Rng, pos: SquadPlayer['pos'], base: number, number: number, id: string, young = false): SquadPlayer {
  const age = young ? rng.int(17, 21) : rng.int(18, 35);
  const overall = clamp(Math.round(rng.normal(base - 3, 5)), 45, 92);
  const ageFactor = age < 24 ? 1.4 : age < 29 ? 1.1 : age < 32 ? 0.7 : 0.35;
  const value = Math.max(0.3, Math.round(Math.pow((overall - 45) / 10, 2.6) * ageFactor * 10) / 10);
  return { id, name: playerName(rng), pos, age, overall, value, goals: 0, number };
}

const POS_MIN: Record<SquadPlayer['pos'], number> = { GOL: 3, ZAG: 4, LAT: 4, VOL: 3, MEI: 4, ATA: 4 };
const SQUAD_MAX = 30;

/** Elenco com jogadores reais (data/rosters.ts); null se o clube não tem dados. Overall vem do valor de mercado relativo ao elenco. */
export function realSquad(clubId: string, strength: number, seed: number): SquadPlayer[] | null {
  const rows = ROSTERS[clubId] ?? ROSTERS_EURO[clubId];
  if (!rows) return null;
  const rng = createRng(hashSeed(`${clubId}-real`, seed));
  const sorted = [...rows].sort((a, b) => b[4] - a[4]);
  const picked: typeof rows = [];
  for (const pos of Object.keys(POS_MIN) as SquadPlayer['pos'][]) {
    picked.push(...sorted.filter((r) => r[2] === pos).slice(0, POS_MIN[pos]));
  }
  for (const r of sorted) if (picked.length < SQUAD_MAX && !picked.includes(r)) picked.push(r);
  const lns = picked.map((r) => Math.log(Math.max(r[4], 0.2) + 0.4)).sort((a, b) => a - b);
  const med = lns[Math.floor(lns.length / 2)];
  const used = new Set(picked.map((r) => r[0]).filter((n) => n > 0));
  const out: SquadPlayer[] = [];
  const seen = new Set<number>();
  let free = 1;
  picked.forEach((r, i) => {
    let number = r[0];
    if (number <= 0 || seen.has(number)) {
      while (used.has(free) || seen.has(free)) free++;
      number = free;
    }
    seen.add(number);
    const overall = clamp(Math.round(strength - 3 + 3.4 * (Math.log(Math.max(r[4], 0.2) + 0.4) - med)), 45, 92);
    out.push({ id: `${clubId}-r${i}`, name: r[1], pos: r[2], age: r[3], overall, value: Math.max(0.3, r[4]), goals: 0, number });
  });
  // posição sem jogador suficiente: completa com gerado
  for (const pos of Object.keys(POS_MIN) as SquadPlayer['pos'][]) {
    let have = out.filter((p) => p.pos === pos).length;
    while (have < POS_MIN[pos]) {
      while (seen.has(free)) free++;
      seen.add(free);
      out.push(makePlayer(rng, pos, strength, free, `${clubId}-g${have}${pos}`));
      have++;
    }
  }
  return out;
}

/** Saves antigos: troca os nomes gerados pelos reais mantendo ids (lances antigos) e gols por posição. */
export function ensureRealRosters(g: GameState) {
  const L = g.league;
  if (L.realRosters) return;
  for (const id of Object.keys(L.squads)) {
    const fresh = realSquad(id, L.strength[id] ?? clubById(id)?.strength ?? 70, g.createdAt);
    if (!fresh) continue;
    const old = L.squads[id];
    for (const pos of Object.keys(POS_MIN) as SquadPlayer['pos'][]) {
      const o = old.filter((p) => p.pos === pos).sort((a, b) => b.overall - a.overall);
      const n = fresh.filter((p) => p.pos === pos).sort((a, b) => b.overall - a.overall);
      n.forEach((p, i) => { if (o[i]) { p.id = o[i].id; p.goals = o[i].goals; } });
    }
    L.squads[id] = fresh;
  }
  L.realRosters = true;
}

export function generateSquad(clubId: string, strength: number, seed: number): SquadPlayer[] {
  const real = realSquad(clubId, strength, seed);
  if (real) return real;
  const rng = createRng(hashSeed(clubId, seed));
  const out: SquadPlayer[] = [];
  let n = 1;
  for (const [pos, qty] of POS_PLAN) {
    for (let i = 0; i < qty; i++) out.push(makePlayer(rng, pos, strength, n++, `${clubId}-${n}`));
  }
  return out;
}

function shuffle<T>(rng: Rng, a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Rodadas de turno único pelo método do círculo (número ímpar ganha folga). */
export function roundRobin(rng: Rng, clubs: string[]): [string, string][][] {
  const ids = shuffle(rng, [...clubs]);
  if (ids.length % 2) ids.push('');
  const n = ids.length;
  const rounds: [string, string][][] = [];
  const arr = [...ids];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a && b) pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    arr.splice(1, 0, arr.pop()!);
  }
  return rounds;
}

/** Série A: sábado a segunda. Série B: sexta a segunda (nunca terça/quarta, dias de copa). */
const SLOTS_A = [[0, 16, 0], [0, 18, 30], [0, 21, 0], [1, 11, 0], [1, 16, 0], [1, 16, 0], [1, 18, 30], [1, 18, 30], [1, 20, 30], [2, 20, 0]];
const SLOTS_B = [[-1, 21, 30], [-1, 19, 0], [0, 16, 0], [0, 18, 30], [0, 20, 30], [1, 16, 0], [1, 18, 30], [1, 11, 0], [2, 19, 0], [2, 21, 30]];

export const divisionsOf = (L: LeagueState) => L.divisions ?? { a: CLUBS.map((c) => c.id), b: SERIE_B_CLUBS.map((c) => c.id) };

/** Primeira rodada do Brasileirão: último sábado de janeiro. */
export function leagueStart(season: number) {
  let start = mk(season, 1, 25);
  while (weekday(start) !== 6) start += DAY;
  return start;
}

/** Tabela de turno e returno (método do círculo) com datas no calendário. */
export function generateLeagueFixtures(season: number, seed: number, clubs: string[] = CLUBS.map((c) => c.id), comp: 'brasileirao' | 'serie-b' = 'brasileirao'): Fixture[] {
  const rng = createRng(hashSeed(comp === 'brasileirao' ? 'liga' : 'serie-b', season, seed));
  const rounds = roundRobin(rng, clubs);
  const all = [...rounds, ...rounds.map((p) => p.map(([a, b]) => [b, a] as [string, string]))];
  const start = leagueStart(season);
  const breaks = new Set([10, 21, 22, 30]); // semanas sem rodada (Data FIFA)
  const slots = comp === 'brasileirao' ? SLOTS_A : SLOTS_B;
  const fixtures: Fixture[] = [];
  let week = 0;
  all.forEach((pairs, ri) => {
    while (breaks.has(week)) week++;
    const sat = start + week * 7 * DAY;
    const order = shuffle(rng, [...slots]);
    pairs.forEach(([home, away], i) => {
      const [dOff, h, m] = order[i];
      fixtures.push({
        id: `${comp === 'brasileirao' ? 'L' : 'B'}${season}-${ri + 1}-${home}`,
        comp,
        round: ri + 1,
        home,
        away,
        kickoff: sat + dOff * DAY + h * HOUR + m * MIN,
        played: false,
        hg: 0,
        ag: 0,
        events: [],
        broadcast: rng.pick(BROADCASTS),
      });
    });
    week++;
  });
  return fixtures;
}

export { CUP_STAGES };

export const wednesdayNear = (y: number, m: number, d: number) => weekdayOnOrAfter(y, m, d, 3);

export function drawCupStage(s: GameState, stageIdx: number, clubs: string[]) {
  const r = R(s);
  const L = s.league;
  const st = CUP_STAGES[stageIdx];
  const pool = shuffle(r, [...clubs]);
  const date = wednesdayNear(L.season, st.month, st.day);
  const fin = st.stage === 'Final' ? finalInfo('copa', L.season, s.createdAt) : null;
  for (let i = 0; i < pool.length; i += 2) {
    let [home, away] = [pool[i], pool[i + 1]];
    if (fin && L.strength[away] > L.strength[home]) [home, away] = [away, home];
    const cf: Fixture = {
      id: `C${L.season}-${stageIdx}-${home}`,
      comp: 'copa',
      round: stageIdx + 1,
      stage: st.stage,
      home,
      away,
      kickoff: date + (i % 4 < 2 ? 19 * HOUR + 30 * MIN : 21 * HOUR + 30 * MIN),
      played: false,
      hg: 0,
      ag: 0,
      events: [],
      broadcast: r.pick(BROADCASTS),
    };
    if (fin) {
      // final única em campo neutro, com sede definida desde o começo do ano
      cf.venue = fin.venue.id;
      cf.kickoff = fin.kickoff;
      cf.broadcast = ['Globo', 'SporTV', 'Premiere'];
      L.fixtures.push(cf);
      clearForFinal(s, [home, away], cf.kickoff, 'Copa do Brasil', 'copa');
      addNews(s, null, `Final da Copa do Brasil: ${clubById(home).name} x ${clubById(away).name}`, `Jogo único no ${fin.venue.stadium} (${cityById(fin.venue.cityId).name}), ${new Date(cf.kickoff).toISOString().slice(8, 10)}/${new Date(cf.kickoff).toISOString().slice(5, 7)}.`, 'geral');
      continue;
    }
    L.fixtures.push(cf);
    fitKickoff(L.fixtures, cf); // sem choque com a Libertadores e a Sul-Americana
  }
}

/** Clubes das ligas da Argentina e do Uruguai: as copas continentais respeitam as 40h dos jogos de liga deles. */
const FOREIGN_LEAGUE = new Set([...ARG_IDS, ...URU_IDS, ...LIGAS_DEFS.flatMap((l) => l.clubs)]);

const EURO_ONLY_IDS = new Set([...EURO_CLUBS, ...CUP_CLUBS, ...ARG_NEW, ...URU_NEW, ...LIGAS_NEW].map((c) => c.id));

/** `bare`: sem calendário (o save de um campeonato só monta os próprios jogos em engine/focus.ts). */
export function newLeague(seed: number, season: number, myClub: string, bare = false): LeagueState {
  const rng = createRng(hashSeed('init', seed));
  const strength: Record<string, number> = {};
  const squads: Record<string, SquadPlayer[]> = {};
  const coaches: Record<string, string> = {};
  const presidents: Record<string, string> = {};
  const board: Record<string, number> = {};
  // clubes só europeus sorteiam num gerador à parte: a sequência dos demais não muda
  const rngEu = createRng(hashSeed('init-euro', seed));
  for (const c of ALL_CLUBS) {
    const r = EURO_ONLY_IDS.has(c.id) ? rngEu : rng;
    strength[c.id] = c.strength + r.int(-2, 2);
    squads[c.id] = generateSquad(c.id, strength[c.id], seed);
    coaches[c.id] = `${r.pick(FIRST_M)} ${r.pick(LAST)}`;
    presidents[c.id] = `${r.pick(FIRST_M)} ${r.pick(LAST)}`;
    board[c.id] = r.int(55, 85);
  }
  const divisions = { a: CLUBS.map((c) => c.id), b: SERIE_B_CLUBS.map((c) => c.id) };
  const cont = continentalSetup(season, seed, initialQualifiers());
  const league: LeagueState = {
    season,
    divisions,
    continental: cont.continental,
    supercopa: [...SUPERCOPA.initial] as [string, string],
    fixtures: bare ? [] : addSupercopa(withContinental(seasonFixtures(season, seed, divisions, strength), cont.fixtures), season, seed, SUPERCOPA.initial),
    squads,
    realRosters: true,
    coaches,
    presidents,
    strength,
    boardApproval: board,
    news: [],
    history: [],
    titles: {},
    cupClubs: cupClubsFor(strength, divisions, myClub),
    seasonClosed: false,
    mais: { history: [] },
  };
  seedMaisStrength(league, seed);
  return league;
}

/** Copa do Brasil: os 16 mais fortes das Séries A e B (o seu time sempre entra). */
export function cupClubsFor(strength: Record<string, number>, d: { a: string[]; b: string[] }, myClub: string) {
  const ranked = [...d.a, ...d.b].sort((x, y) => strength[y] - strength[x]);
  const cup = ranked.slice(0, 16);
  return cup.includes(myClub) ? cup : [...cup.slice(0, 15), myClub];
}

// ---------- Recopa Sul-Americana ----------

/** Ida (Sul-Americana em casa) e volta (Libertadores em casa), duas quartas-feiras de fevereiro. */
export function addRecopa(s: GameState, pair: [string, string]) {
  const L = s.league;
  const id = `${RECOPA.code}${L.season}`;
  if (L.fixtures.some((f) => f.id === `${id}-1`)) return;
  const ida = weekdayOnOrAfter(L.season, 2, 11, 3) + 21 * HOUR;
  const l1 = koFixture(s, 'recopa', `${id}-1`, 'Final', 1, pair[1], pair[0], ida, { leg: 1, broadcast: ['SporTV', 'ESPN'] });
  fitKickoff(L.fixtures, l1);
  const l2 = koFixture(s, 'recopa', `${id}-2`, 'Final', 2, pair[0], pair[1], startOfDay(l1.kickoff) + 14 * DAY + 21 * HOUR, { leg: 2, broadcast: ['SporTV', 'ESPN'] });
  fitKickoff(L.fixtures, l2);
  L.recopa = pair;
}

/** Saves antigos: cria a Recopa da temporada a partir dos campeões continentais do ano anterior (joga o que já passou). */
export function ensureRecopa(s: GameState) {
  const L = s.league;
  if (L.seasonClosed || L.fixtures.some((f) => f.comp === 'recopa')) return;
  const h = L.history[0];
  const pair = L.recopa ?? (h?.libertadores && h?.sulamericana ? [h.libertadores, h.sulamericana] as [string, string] : null);
  if (!pair || pair.some((c) => L.strength[c] == null)) return;
  addRecopa(s, pair);
  for (const f of L.fixtures.filter((x) => x.comp === 'recopa').sort((a, b) => a.kickoff - b.kickoff)) {
    if (f.kickoff + 2 * HOUR < s.now) applyOutcome(s, f, rollOutcome(s, f));
  }
}

// ---------- Supercopa do Brasil ----------

/** Duelo da Supercopa: campeão do Brasileirão x campeão da Copa do Brasil (o vice do Brasileirão se for o mesmo clube). */
export function supercopaPair(champion: string, cup: string | null, runnerUp: string): [string, string] {
  return [champion, cup && cup !== champion ? cup : runnerUp];
}

/** Jogo único em campo neutro, no domingo antes do Brasileirão (sede e horário vêm de finalInfo). */
export function supercopaFixture(season: number, seed: number, pair: [string, string]): Fixture {
  const fin = finalInfo('supercopa', season, seed);
  return {
    id: `${SUPERCOPA.code}${season}`, comp: 'supercopa', round: 1, stage: 'Final', venue: fin.venue.id,
    home: pair[0], away: pair[1], kickoff: fin.kickoff, played: false, hg: 0, ag: 0, events: [], broadcast: ['Globo', 'SporTV', 'Premiere'],
  };
}

/** Adia jogos dos dois clubes que ficariam a menos de 40h da Supercopa (estaduais) e põe o jogo no calendário. */
export function addSupercopa(fixtures: Fixture[], season: number, seed: number, pair: [string, string]): Fixture[] {
  const sc = supercopaFixture(season, seed, pair);
  for (const f of fixtures) {
    if (f.played || !pair.some((c) => c === f.home || c === f.away) || Math.abs(f.kickoff - sc.kickoff) >= 2 * DAY) continue;
    const others = fixtures.filter((x) => x !== f && [x.home, x.away].some((c) => c === f.home || c === f.away)).map((x) => x.kickoff);
    let k = startOfDay(sc.kickoff) + 2 * DAY + (f.kickoff % DAY);
    while (k - sc.kickoff < MIN_GAP || others.some((x) => Math.abs(x - k) < MIN_GAP)) k += DAY;
    f.kickoff = k;
  }
  return [...fixtures, sc];
}

/** Saves antigos (ou abertos antes da Supercopa existir): inclui a Supercopa da temporada, com resultado se já passou. */
export function ensureSupercopa(s: GameState) {
  const L = s.league;
  if (L.fixtures.some((f) => f.comp === 'supercopa' && f.id === `${SUPERCOPA.code}${L.season}`)) return;
  if (L.seasonClosed) return;
  let pair = L.supercopa;
  if (!pair) {
    const h = L.history[0];
    if (L.season <= 2027 || !h) pair = SUPERCOPA.initial;
    else {
      const a = divisionsOf(L).a;
      const second = [...a].filter((c) => c !== h.champion).sort((x, y) => L.strength[y] - L.strength[x])[0];
      pair = supercopaPair(h.champion, h.cupChampion, second);
    }
  }
  if (pair.some((c) => L.strength[c] == null)) return;
  L.supercopa = pair;
  L.fixtures = addSupercopa(L.fixtures, L.season, s.createdAt, pair);
  const f = L.fixtures.find((x) => x.id === `${SUPERCOPA.code}${L.season}`)!;
  if (f.kickoff + 2 * HOUR < s.now) applyOutcome(s, f, rollOutcome(s, f));
}

/** Todas as partidas já conhecidas da temporada: Séries A e B e estaduais. */
export function seasonFixtures(season: number, seed: number, d: { a: string[]; b: string[]; c?: string[]; d?: string[] }, strength?: Record<string, number>, femQual?: string[], fem?: { a1?: string[]; a2?: string[]; sub?: string[] }): Fixture[] {
  const base = [...generateLeagueFixtures(season, seed, d.a, 'brasileirao'), ...generateLeagueFixtures(season, seed, d.b, 'serie-b'), ...generateEstaduais(season, seed)];
  const reg = brasilFixtures(season, seed, d, strength);
  const all = [...base, ...reg];
  // Copa do Nordeste, Copa Verde e Séries C/D respeitam o intervalo de 40h dos clubes que jogam estaduais e copas
  for (const f of reg.filter((x) => x.comp !== 'copinha').sort((a, b) => a.kickoff - b.kickoff)) fitFree(all, f);
  const mais = maisFixtures(season, seed, { a: d.a, b: d.b, femQual, femA1: fem?.a1, femA2: fem?.a2, subQual: fem?.sub, strength });
  fitCupStarts(all, mais);
  return [...all, ...mais];
}

// ---------- Estaduais ----------

/** Datas do estadual: sábados e quartas até o Brasileirão começar, depois só quartas. */
export function estadualDates(season: number, count: number) {
  const out: number[] = [];
  const league = leagueStart(season);
  let t = mk(season, 1, 14);
  while (weekday(t) !== 6) t += DAY;
  while (out.length < count) {
    const wd = weekday(t);
    if (wd === 3 || (wd === 6 && t < league - DAY)) out.push(t);
    t += DAY;
  }
  return out;
}

export const estadualKoSize = (n: number) => (n >= 10 ? 8 : n >= 4 ? 4 : 2);
export const ESTADUAL_KO: Record<number, string[]> = { 8: ['Quartas de final', 'Semifinal', 'Final'], 4: ['Semifinal', 'Final'], 2: ['Final'] };

export function generateEstaduais(season: number, seed: number, only?: string[]): Fixture[] {
  const out: Fixture[] = [];
  for (const e of ESTADUAIS) {
    if (only && !only.includes(e.uf)) continue;
    const rng = createRng(hashSeed('estadual', e.uf, season, seed));
    const rounds = roundRobin(rng, e.clubs).slice(0, 8);
    const dates = estadualDates(season, rounds.length);
    rounds.forEach((pairs, ri) => {
      const day = dates[ri];
      const sat = weekday(day) === 6;
      pairs.forEach(([home, away], i) => {
        out.push({
          id: `E${season}-${e.uf}-${ri + 1}-${home}`,
          comp: 'estadual',
          group: e.uf,
          round: ri + 1,
          home,
          away,
          kickoff: day + (sat ? (i % 2 ? 18 * HOUR + 30 * MIN : 16 * HOUR) : i % 2 ? 21 * HOUR + 30 * MIN : 19 * HOUR + 30 * MIN),
          played: false,
          hg: 0,
          ag: 0,
          events: [],
          broadcast: [rng.pick(['Globo', 'Record', 'CazéTV', 'Premiere', 'SporTV'])],
        });
      });
    });
  }
  return out;
}

// ---------- Simulação de partidas ----------

function scorer(rng: Rng, squad: SquadPlayer[]) {
  const w = { ATA: 6, MEI: 3, VOL: 1.2, LAT: 0.8, ZAG: 0.8, GOL: 0.01 };
  const total = squad.reduce((a, p) => a + w[p.pos] * (p.overall / 70), 0);
  let x = rng.next() * total;
  for (const p of squad) {
    x -= w[p.pos] * (p.overall / 70);
    if (x <= 0) return p;
  }
  return squad[squad.length - 1];
}

/** Jogo de ida do confronto (playoff em ida e volta). */
export const firstLeg = (L: LeagueState, f: Fixture) =>
  L.fixtures.find((x) => x.leg === 1 && x.comp === f.comp && x.stage === f.stage && x.home === f.away && x.away === f.home);

/** Mata-mata empatado vai para os pênaltis (na volta, pelo placar agregado). */
function needsPenalties(L: LeagueState, f: Fixture, hg: number, ag: number) {
  if (!f.stage) return false;
  if (f.leg === 1) return false;
  if (f.leg === 2) {
    const a = firstLeg(L, f);
    return !!a && hg + a.ag === ag + a.hg;
  }
  return hg === ag;
}

/** Quem avança no confronto (volta considera o agregado). */
export function tieWinner(L: LeagueState, f: Fixture): string | null {
  if (!f.played) return null;
  if (f.leg !== 2) return matchWinner(f);
  const a = firstLeg(L, f);
  if (!a) return matchWinner(f);
  const home = f.hg + a.ag;
  const away = f.ag + a.hg;
  if (home !== away) return home > away ? f.home : f.away;
  return f.pens ? (f.pens[0] > f.pens[1] ? f.home : f.away) : null;
}

/** Minuto de um gol: mais gols no fim de cada tempo (acréscimos incluídos). */
export function goalMinute(r: Rng): number {
  const u = r.next();
  if (u < 0.08) return r.int(1, 15);
  if (u < 0.2) return r.int(16, 30);
  if (u < 0.36) return r.int(31, 45);
  if (u < 0.42) return r.int(46, 47);
  if (u < 0.57) return r.int(48, 60);
  if (u < 0.74) return r.int(61, 75);
  if (u < 0.95) return r.int(76, 90);
  return r.int(91, 94);
}

/** Disputa de pênaltis: 5 cobranças (~76% de acerto) e depois morte súbita; nunca empata. */
export function shootout(r: Rng): [number, number] {
  let a = 0;
  let b = 0;
  for (let i = 0; i < 5; i++) {
    if (r.chance(0.76)) a++;
    if (r.chance(0.76)) b++;
    const left = 4 - i;
    if (a > b + left || b > a + left) return [a, b];
  }
  while (a === b) {
    if (r.chance(0.76)) a++;
    if (r.chance(0.76)) b++;
  }
  return [a, b];
}

/** Sorteia o resultado da partida sem aplicá-lo (usado também no jogo ao vivo). */
/** Força do clube; o Sub-20 da Copinha usa a do time principal um pouco menor. */
export function strengthOf(L: LeagueState, id: string) {
  return L.strength[id] ?? Math.max(40, (L.strength[id.replace(/-(sub20|sub17|fem)$/, '')] ?? clubById(id).strength) - 8);
}

/** Elenco usado na partida: o sub-20 da Copinha é gerado na hora, não vai para o save. */
export function squadOf(L: LeagueState, f: Fixture, clubId: string): SquadPlayer[] {
  // save de um campeonato só: o seu time feminino ou de base tem elenco próprio guardado
  if (L.squads[clubId]) return L.squads[clubId];
  if (isFemId(clubId)) return femSquad(clubId, L.season, strengthOf(L, clubId));
  return f.comp === 'copinha' || f.comp === 'sub20' || f.comp === 'copa-sub20' || f.comp === 'sub17' || f.comp === 'lib-sub20' ? youthSquad(clubId, L.season, strengthOf(L, clubId)) : L.squads[clubId];
}

export function rollOutcome(s: GameState, f: Fixture, force?: [number, number]): FixtureOutcome {
  const r = R(s);
  const L = s.league;
  const hs = strengthOf(L, f.home);
  const as = strengthOf(L, f.away);
  // diferença de força limitada: até o maior abismo vira favorito claro, não massacre garantido
  const diff = clamp((hs - as) / 10, -2.6, 2.6);
  // altitude (La Paz, Quito, Bogotá): o visitante de baixo sofre
  const venue = venueOf(f);
  const alt = cityById(venue.cityId).altitude ?? 0;
  const altBoost = alt >= 2500 && (cityById(clubById(f.away).cityId).altitude ?? 0) < 2000 ? (alt > 3500 ? 0.22 : 0.12) : 0;
  // mando de campo: menor em final e quase nulo em campo neutro (torneios da FIFA)
  const neutralBoost = (venue.neutral ? 0.02 : f.stage === 'Final' ? 0.05 : 0.17) + altBoost;
  // média de ~2,5 gols/jogo, mando ≈ +0,35 gol; favorito marca mais e sofre menos
  let hg = poisson(r, Math.exp(0.2 + 0.19 * diff + neutralBoost));
  let ag = poisson(r, Math.exp(0.07 - 0.19 * diff));
  // time que já vai ganhar de goleada "descansa": goleadas de 5+ ficam raras
  if (hg - ag >= 4 && r.chance(0.5)) hg--;
  if (ag - hg >= 4 && r.chance(0.5)) ag--;
  hg = Math.min(hg, 7);
  ag = Math.min(ag, 7);
  if (force) { hg = force[0]; ag = force[1]; }
  const events: MatchEvent[] = [];
  const scorers: string[] = [];
  const addGoals = (n: number, side: 'home' | 'away') => {
    const squad = squadOf(L, f, side === 'home' ? f.home : f.away);
    for (let i = 0; i < n; i++) {
      const p = scorer(r, squad);
      scorers.push(p.id);
      events.push({ minute: goalMinute(r), type: r.chance(0.08) ? 'penalti' : 'gol', side, player: p.name });
    }
  };
  addGoals(hg, 'home');
  addGoals(ag, 'away');
  const nCards = r.int(2, 7);
  for (let i = 0; i < nCards; i++) {
    // o mais fraco (e o visitante) leva um pouco mais cartão
    const side = r.chance(0.5 - diff * 0.03 - (venue.neutral ? 0 : 0.04)) ? 'home' : 'away';
    const squad = squadOf(L, f, side === 'home' ? f.home : f.away);
    events.push({ minute: r.int(5, 90), type: r.chance(0.035) ? 'vermelho' : 'amarelo', side, player: r.pick(squad).name });
  }
  events.sort((a, b) => a.minute - b.minute);
  const attendance = Math.round(venue.capacity * (0.55 + r.next() * 0.43) * (f.comp === 'fem-a1' || f.comp === 'fem-lib' ? 0.3 : f.comp === 'fem-a2' || f.comp === 'copa-fem' ? 0.15 : f.comp === 'sub20' || f.comp === 'copa-sub20' || f.comp === 'lib-sub20' ? 0.12 : f.comp === 'sub17' ? 0.08 : 1));
  let pens: [number, number] | undefined;
  if (needsPenalties(L, f, hg, ag)) {
    pens = shootout(r);
  }
  return { hg, ag, events, pens, attendance, scorers };
}

/** Grava o resultado na partida e aplica efeitos (artilharia, moral, diretoria). */
export function applyOutcome(s: GameState, f: Fixture, o: FixtureOutcome) {
  const L = s.league;
  for (const id of o.scorers) {
    const p = L.squads[f.home]?.find((x) => x.id === id) ?? L.squads[f.away]?.find((x) => x.id === id);
    if (p) p.goals += 1;
  }
  f.hg = o.hg;
  f.ag = o.ag;
  // jogos dos campeonatos extras guardam só os gols (save e calendário mais leves)
  // idem para seleções sem o Brasil em campo
  f.events = isMais(f.comp) || (f.comp === 'selecoes' && !isBrazilTeam(f.home) && !isBrazilTeam(f.away)) ? o.events.filter((e) => e.type === 'gol' || e.type === 'penalti') : o.events;
  f.played = true;
  f.attendance = o.attendance;
  if (o.pens) f.pens = o.pens;
  // moral/forma: vitórias aumentam levemente a força
  const winner = matchWinner(f);
  if (winner && f.comp !== 'copinha' && L.boardApproval[winner] != null && L.boardApproval[winner === f.home ? f.away : f.home] != null) {
    L.strength[winner] = clamp(L.strength[winner] + 0.12, 50, 95);
    const loser = winner === f.home ? f.away : f.home;
    L.strength[loser] = clamp(L.strength[loser] - 0.12, 50, 95);
    L.boardApproval[winner] = clamp(L.boardApproval[winner] + 1.5);
    L.boardApproval[loser] = clamp(L.boardApproval[loser] - 2);
  }
}

export function simulateFixture(s: GameState, f: Fixture) {
  if (f.live) {
    const o = f.live.outcome;
    delete f.live;
    applyOutcome(s, f, o);
    return;
  }
  applyOutcome(s, f, rollOutcome(s, f));
}

export function matchWinner(f: Fixture): string | null {
  if (!f.played) return null;
  if (f.hg > f.ag) return f.home;
  if (f.ag > f.hg) return f.away;
  if (f.pens) return f.pens[0] > f.pens[1] ? f.home : f.away;
  return null;
}

export const isClassic = (f: Fixture) => isRival(f.home, f.away);
export const isFinal = (f: Fixture) => f.stage === 'Final';

export interface StandingRow {
  clubId: string;
  p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number; form: string[];
}

/** Classificação da fase de pontos corridos (Série A por padrão; Série B; estadual pela UF). */
export function standings(L: LeagueState, comp: 'brasileirao' | 'serie-b' | 'estadual' | ContinentalComp | 'mundial' | 'champions' | EuroLeagueId | EuroUefaId | RegComp | MaisComp = 'brasileirao', uf?: string): StandingRow[] {
  const d = divisionsOf(L);
  const clubs = comp === 'brasileirao' ? d.a : comp === 'serie-b' ? d.b : isContinental(comp) ? (L.continental?.[comp]?.groups[uf ?? ''] ?? []) : comp === 'mundial' ? (L.mundial?.groups[uf ?? ''] ?? []) : comp === 'champions' ? (L.champions?.clubs ?? L.euro?.clubs.champions ?? []) : isEuroComp(comp) ? (L.euro?.clubs[comp] ?? []) : isRegional(comp) ? regClubsOf(L, comp, uf) : isMais(comp) ? maisClubsOf(L, comp, uf) : (ESTADUAIS.find((e) => e.uf === uf)?.clubs ?? []);
  const rows: Record<string, StandingRow> = {};
  for (const id of clubs) rows[id] = { clubId: id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] };
  // Copa do Nordeste: cada jogo é de um grupo contra o outro, então conta para quem estiver na tabela
  const cross = comp === 'nordeste';
  const played = L.fixtures.filter((f) => f.comp === comp && !f.stage && f.played && (cross || !uf || f.group === uf) && (cross ? rows[f.home] || rows[f.away] : rows[f.home] && rows[f.away])).sort((a, b) => a.kickoff - b.kickoff);
  for (const f of played) {
    const h = rows[f.home];
    const a = rows[f.away];
    const win = f.hg > f.ag ? 'h' : f.hg < f.ag ? 'a' : 'd';
    if (h) { h.p++; h.gf += f.hg; h.ga += f.ag; if (win === 'h') { h.w++; h.pts += 3; h.form.push('V'); } else if (win === 'a') { h.l++; h.form.push('D'); } else { h.d++; h.pts++; h.form.push('E'); } }
    if (a) { a.p++; a.gf += f.ag; a.ga += f.hg; if (win === 'a') { a.w++; a.pts += 3; a.form.push('V'); } else if (win === 'h') { a.l++; a.form.push('D'); } else { a.d++; a.pts++; a.form.push('E'); } }
  }
  return Object.values(rows)
    .map((r) => ({ ...r, form: r.form.slice(-5) }))
      .sort((x, y) => comp === 'champions' || comp === 'europa' || comp === 'conference' || EURO_DEFS[comp as EuroComp]?.kind === 'league' ? y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || y.w - x.w : y.pts - x.pts || y.w - x.w || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf);
}

export function addNews(s: GameState, clubId: string | null, title: string, body: string, kind: LeagueState['news'][number]['kind']) {
  s.league.news.unshift({ id: uid(s, 'nw'), t: s.now, clubId, title, body, kind });
  if (s.league.news.length > 120) s.league.news.length = 120;
}

/** Após cada fase da copa, sorteia a próxima. */
export function progressCup(s: GameState) {
  const L = s.league;
  for (let i = 0; i < CUP_STAGES.length; i++) {
    const stage = L.fixtures.filter((f) => f.comp === 'copa' && f.round === i + 1);
    if (stage.length === 0) {
      if (i === 0 && (!s.focus || s.focus.key === 'copa')) drawCupStage(s, 0, L.cupClubs);
      return;
    }
    if (stage.some((f) => !f.played)) return;
    const winners = stage.map((f) => matchWinner(f)!);
    if (i === CUP_STAGES.length - 1) return;
    if (L.fixtures.some((f) => f.comp === 'copa' && f.round === i + 2)) continue;
    drawCupStage(s, i + 1, winners);
    addNews(s, null, `Sorteio da Copa: ${CUP_STAGES[i + 1].stage}`, `Classificados: ${winners.map((w) => clubById(w).name).join(', ')}.`, 'geral');
    return;
  }
}

export function cupChampion(L: LeagueState): string | null {
  const fin = L.fixtures.find((f) => f.comp === 'copa' && f.stage === 'Final');
  return fin && fin.played ? matchWinner(fin) : null;
}

// ---------- Mercado de transferências ----------

/** Seleção, sub-20 e sub-17 não contratam. */
const isBaseId = (id: string) => id.startsWith('sel-') || /-(sub20|sub17)$/.test(id);

export function dailyTransfers(s: GameState, inWindow: boolean) {
  const r = R(s);
  const L = s.league;
  if (!r.chance(inWindow ? 0.35 : 0.04)) return null;
  const d = divisionsOf(L);
  const pool = s.focus ? s.focus.clubs.filter((c) => L.squads[c] && L.strength[c] >= 50 && !isBaseId(c)) : [...d.a, ...d.b];
  if (!pool.length) return null;
  const club = r.pick(pool);
  const squad = L.squads[club];
  const pos = r.pick(POS_PLAN)[0];
  const signing = makePlayer(r, pos, L.strength[club] + 4, 0, uid(s, 'pl'));
  const worst = squad.filter((p) => p.pos === pos).sort((a, b) => a.overall - b.overall)[0];
  const free = new Set(squad.map((p) => p.number));
  let num = r.int(2, 40);
  while (free.has(num)) num++;
  signing.number = num;
  if (worst) {
    squad.splice(squad.indexOf(worst), 1);
    addNews(s, club, `${clubById(club).name} negocia ${worst.name}`, `${worst.name} (${worst.pos}, ${worst.age} anos) deixa o clube.`, 'saida');
  }
  squad.push(signing);
  L.strength[club] = clamp(L.strength[club] + (signing.overall - (worst?.overall ?? 60)) / 25, 50, 95);
  addNews(s, club, `${clubById(club).name} anuncia ${signing.name}`, `Contratação de ${signing.name} (${signing.pos}, ${signing.age} anos, overall ${signing.overall}) por R$ ${signing.value.toFixed(1)} mi.`, 'contratacao');
  return { club, signing };
}

export function maybeCoachChange(s: GameState, clubId: string) {
  const L = s.league;
  if (L.boardApproval[clubId] > 30) return false;
  const r = R(s);
  const old = L.coaches[clubId];
  L.coaches[clubId] = `${r.pick(FIRST_M)} ${r.pick(LAST)}`;
  L.boardApproval[clubId] = 60;
  addNews(s, clubId, `${clubById(clubId).name} demite ${old}`, `Após sequência ruim, a diretoria anuncia ${L.coaches[clubId]} como novo treinador.`, 'treinador');
  return true;
}

// ---------- Mata-mata dos estaduais e playoff da Série B ----------

export function koFixture(s: GameState, comp: Fixture['comp'], id: string, stage: string, round: number, home: string, away: string, kickoff: number, extra: Partial<Fixture> = {}): Fixture {
  const f: Fixture = { id, comp, round, stage, home, away, kickoff, played: false, hg: 0, ag: 0, events: [], broadcast: R(s).pick(BROADCASTS), ...extra };
  s.league.fixtures.push(f);
  return f;
}

/** Próxima quarta-feira livre (sem jogo de copa) depois de `t`. */
export function nextWednesday(L: LeagueState, t: number) {
  let d = startOfDay(t) + DAY;
  const busy = new Set(L.fixtures.filter((f) => f.comp === 'copa').map((f) => startOfDay(f.kickoff)));
  while (weekday(d) !== 3 || busy.has(d)) d += DAY;
  return d;
}

export function progressEstaduais(s: GameState) {
  const L = s.league;
  for (const e of ESTADUAIS) {
    const games = L.fixtures.filter((f) => f.comp === 'estadual' && f.group === e.uf);
    if (!games.length || games.some((f) => !f.played)) continue;
    const ko = estadualKoSize(e.clubs.length);
    const stages = ESTADUAL_KO[ko];
    const done = games.filter((f) => f.stage);
    const last = games.reduce((m, f) => Math.max(m, f.kickoff), 0);
    const date = nextWednesday(L, last);
    const label = estadualName(e.uf);
    if (!done.length) {
      const table = standings(L, 'estadual', e.uf).slice(0, ko).map((r) => r.clubId);
      for (let i = 0; i < ko / 2; i++) fitFree(L.fixtures, koFixture(s, 'estadual', `E${L.season}-${e.uf}-ko0-${i}`, stages[0], 100, table[i], table[ko - 1 - i], date + (i % 2 ? 21 * HOUR + 30 * MIN : 19 * HOUR + 30 * MIN), { group: e.uf }), 12);
      addNews(s, null, `${label}: definido o mata-mata`, `Classificados: ${table.map((c) => clubById(c).name).join(', ')}.`, 'geral');
      continue;
    }
    const lastStage = done.filter((f) => f.stage === done[done.length - 1].stage);
    const idx = stages.indexOf(lastStage[0].stage!);
    if (idx === stages.length - 1) continue; // final já jogada
    // vencedores em ordem de campanha: o mais bem colocado manda o jogo
    const seed = standings(L, 'estadual', e.uf).map((r) => r.clubId);
    const winners = lastStage.map((f) => matchWinner(f)!).sort((x, y) => seed.indexOf(x) - seed.indexOf(y));
    for (let i = 0; i < winners.length / 2; i++) fitFree(L.fixtures, koFixture(s, 'estadual', `E${L.season}-${e.uf}-ko${idx + 1}-${i}`, stages[idx + 1], 101 + idx, winners[i], winners[winners.length - 1 - i], date + (i % 2 ? 19 * HOUR + 30 * MIN : 21 * HOUR + 30 * MIN), { group: e.uf }), 12);
  }
}

export const PLAYOFF_STAGE = 'Playoff de acesso';

function progressSerieB(s: GameState) {
  const L = s.league;
  const b = L.fixtures.filter((f) => f.comp === 'serie-b');
  if (!b.length || b.some((f) => !f.played && !f.stage) || b.some((f) => f.stage === PLAYOFF_STAGE)) return;
  const table = standings(L, 'serie-b').map((r) => r.clubId);
  const last = b.reduce((m, f) => Math.max(m, f.kickoff), 0);
  const ida = nextWednesday(L, last);
  let volta = ida + 3 * DAY;
  while (weekday(volta) !== 6) volta += DAY;
  const pairs: [string, string][] = [[table[2], table[5]], [table[3], table[4]]];
  pairs.forEach(([best, worst], i) => {
    // o mais bem colocado decide em casa
    koFixture(s, 'serie-b', `BP${L.season}-${i}-1`, PLAYOFF_STAGE, 39, worst, best, ida + (i ? 21 * HOUR + 30 * MIN : 19 * HOUR), { leg: 1 });
    koFixture(s, 'serie-b', `BP${L.season}-${i}-2`, PLAYOFF_STAGE, 40, best, worst, volta + (i ? 18 * HOUR + 30 * MIN : 16 * HOUR), { leg: 2 });
  });
  addNews(s, null, 'Série B: definido o playoff de acesso', `${clubById(table[0]).name} e ${clubById(table[1]).name} sobem direto. Playoff: ${pairs.map(([x, y]) => `${clubById(x).short} x ${clubById(y).short}`).join(' e ')} (ida e volta).`, 'geral');
}

/** Avança estaduais, Copa e playoff da Série B (chamado todo dia). */
export function progressCompetitions(s: GameState) {
  progressCup(s);
  progressEstaduais(s);
  progressSerieB(s);
  progressRegional(s);
  progressMais(s);
  progressContinental(s);
  progressEuro(s);
  progressNations(s);
  progressSeletivas(s);
  progressFriendlies(s);
  progressWorld(s);
}

export const estadualName = (uf: string) => ESTADUAIS.find((e) => e.uf === uf)?.name ?? 'Estadual';

export function estadualChampion(L: LeagueState, uf: string): string | null {
  const fin = L.fixtures.find((f) => f.comp === 'estadual' && f.group === uf && f.stage === 'Final');
  return fin && fin.played ? matchWinner(fin) : null;
}

/** Quem sobe da Série B: campeão, vice e os dois vencedores do playoff. */
export function serieBPromoted(L: LeagueState): string[] {
  const table = standings(L, 'serie-b').map((r) => r.clubId);
  const playoff = L.fixtures.filter((f) => f.comp === 'serie-b' && f.leg === 2).map((f) => tieWinner(L, f)).filter((x): x is string => !!x);
  return [table[0], table[1], ...playoff];
}

/** Rótulo da competição de uma partida (ex.: "Paulistão • Semifinal"). */
export function compLabel(f: Fixture, short = false) {
  if (isMais(f.comp)) return maisLabel(f, short);
  const name = isRegional(f.comp) ? (short ? REG_DEFS[f.comp].short : REG_DEFS[f.comp].name) : isContinental(f.comp) ? CONTINENTAL[f.comp].name : f.comp === 'intercontinental' ? INTERCONTINENTAL.name : f.comp === 'mundial' ? (short ? 'Mundial' : MUNDIAL.name) : isEuroComp(f.comp) ? (short ? EURO_DEFS[f.comp].short : EURO_DEFS[f.comp].name) : f.comp === 'amistoso' ? friendlyName(f, short) : f.comp === 'selecoes' ? (f.cup ? (short ? CUPS[f.cup].short : CUPS[f.cup].name) : 'Seleções') : f.comp === 'estadual' ? estadualName(f.group ?? '') : f.comp === 'serie-b' ? 'Série B' : f.comp === 'copa' ? (short ? 'Copa' : 'Copa do Brasil') : f.comp === 'supercopa' ? (short ? SUPERCOPA.short : SUPERCOPA.name) : f.comp === 'recopa' ? (short ? RECOPA.short : RECOPA.name) : 'Brasileirão';
  const group = (isContinental(f.comp) || f.comp === 'mundial' || (f.comp === 'selecoes' && f.cup !== 'eliminatorias') || f.comp === 'serie-d' || f.comp === 'nordeste' || f.comp === 'copinha') && !f.stage ? (short ? `Gr. ${f.group} ` : `Grupo ${f.group}, `) : '';
  const phase = f.stage ? `${f.stage}${f.leg ? ` (${f.leg === 1 ? 'ida' : 'volta'})` : ''}` : `${group}${short ? 'R' : group ? 'rodada ' : 'Rodada '}${f.round}`;
  if (f.comp === 'amistoso' && !f.stage) return name;
  return `${name} • ${phase}`;
}

export const compName = (f: Fixture) => compLabel(f).split(' • ')[0];

/** "da Libertadores", "do Brasileirão"... */
export const ofComp = (f: Fixture) => f.cup === 'olimp-m' || f.cup === 'olimp-f' ? 'das Olimpíadas' : f.cup === 'eliminatorias' || f.cup === 'elim-europa' ? `das ${compName(f)}` : `${f.comp === 'brasileirao' || f.comp === 'estadual' || f.comp === 'mundial' ? 'do' : 'da'} ${compName(f)}`;

/** Virada de temporada: envelhece e renova os elencos; quem sobe se reforça, quem cai perde peças. */
export function ageSquads(s: GameState, up: string[] = [], down: string[] = []) {
  const L = s.league;
  const r = R(s);
  for (const id of Object.keys(L.squads)) {
    const squad = L.squads[id];
    for (const p of squad) {
      p.age += 1;
      p.goals = 0;
      p.overall = clamp(p.overall + (p.age < 24 ? r.int(0, 4) : p.age > 31 ? -r.int(1, 4) : r.int(-1, 2)), 40, 94);
    }
    const retired = squad.filter((p) => p.age >= 37);
    for (const p of retired) {
      squad.splice(squad.indexOf(p), 1, makePlayer(r, p.pos, L.strength[id], p.number, uid(s, 'pl'), true));
    }
    // quem sobe se reforça, quem cai perde peças
    const bump = up.includes(id) ? 2 : down.includes(id) ? -2 : 0;
    L.strength[id] = clamp(L.strength[id] * 0.85 + (clubById(id).strength + bump + r.int(-4, 4)) * 0.15 + bump, 45, 92);
  }
}

/** Fecha a temporada: títulos, rebaixamento/acesso e calendário novo. */
export function closeSeason(s: GameState, attended: number) {
  const L = s.league;
  const my = s.character.clubId;
  const div = divisionsOf(L);
  const table = standings(L);
  const tableB = standings(L, 'serie-b');
  const champion = table[0].clubId;
  const cup = cupChampion(L);
  const inA = div.a.includes(my);
  const inC = !inA && !div.b.includes(my) && (div.c ?? []).includes(my);
  const inD = !inA && !div.b.includes(my) && !inC && (div.d ?? []).includes(my);
  const myTable = inA ? table : inC ? standings(L, 'serie-c') : inD ? standings(L, 'serie-d', L.fixtures.find((f) => f.comp === 'serie-d' && f.group && (f.home === my || f.away === my))?.group) : tableB;
  const myIdx = myTable.findIndex((r) => r.clubId === my);
  const relegated = table.slice(-4).map((r) => r.clubId);
  const promoted = serieBPromoted(L);
  const downToC = tableB.slice(-4).map((r) => r.clubId);
  const estaduais: Record<string, string> = {};
  for (const e of ESTADUAIS) {
    const c = estadualChampion(L, e.uf);
    if (c) {
      estaduais[e.uf] = c;
      (L.titles[c] ??= []).push(`${e.name} ${L.season}`);
    }
  }
  const lib = continentalChampion(L, 'libertadores');
  const sula = continentalChampion(L, 'sulamericana');
  if (lib) (L.titles[lib] ??= []).push(`Libertadores ${L.season}`);
  if (sula) (L.titles[sula] ??= []).push(`Sul-Americana ${L.season}`);
  const scFinal = L.fixtures.find((f) => f.comp === 'supercopa' && f.stage === 'Final');
  const sc = scFinal?.played ? matchWinner(scFinal) : null;
  if (sc) (L.titles[sc] ??= []).push(`${SUPERCOPA.name} ${L.season}`);
  const rcLeg2 = L.fixtures.find((f) => f.comp === 'recopa' && f.leg === 2);
  const rc = rcLeg2?.played ? tieWinner(L, rcLeg2) : null;
  if (rc) (L.titles[rc] ??= []).push(`${RECOPA.name} ${L.season}`);
  const nextSupercopa = supercopaPair(champion, cup, table[1]?.clubId ?? champion);
  const itc = intercontinentalChampion(L);
  const cwc = mundialChampion(L);
  nationsClose(s);
  seletivasClose(s);
  const ucl = championsChampion(L);
  if (ucl) (L.titles[ucl] ??= []).push(`Champions League ${L.season}`);
  if (itc) (L.titles[itc] ??= []).push(`Intercontinental ${L.season}`);
  if (cwc) (L.titles[cwc] ??= []).push(`Mundial de Clubes ${L.season}`);
  const myWorld = mundialRun(L, my);
  const myRun = [continentalRun(L, my), myWorld && `Mundial • ${myWorld}`, itc === my ? 'Intercontinental • Campeão' : null].filter(Boolean).join(' / ') || null;
  const qualified = continentalQualifiers(table.map((r) => r.clubId), cup, lib, sula);
  L.history.unshift({ season: L.season, champion, cupChampion: cup, myClubPos: myIdx + 1, myClubPts: myIdx >= 0 ? myTable[myIdx].pts : 0, attended, myDivision: inA ? 'A' : inC ? 'C' : inD ? 'D' : 'B', serieBChampion: tableB[0]?.clubId, relegated, promoted, estaduais, libertadores: lib, sulamericana: sula, intercontinental: itc, mundial: cwc, champions: ucl, supercopa: sc, recopa: rc, libPoints: libRankingPoints(L), ...(myRun ? { myContinental: myRun } : {}) });
  (L.titles[champion] ??= []).push(`Brasileirão ${L.season}`);
  if (tableB[0]) (L.titles[tableB[0].clubId] ??= []).push(`Série B ${L.season}`);
  if (cup) (L.titles[cup] ??= []).push(`Copa ${L.season}`);
  addNews(s, champion, `${clubById(champion).name} é campeão brasileiro ${L.season}!`, `Com ${table[0].pts} pontos, o título ficou com o ${clubById(champion).name}.`, 'titulo');
  addNews(s, null, `Rebaixados: ${relegated.map((c) => clubById(c).name).join(', ')}`, `Sobem para a Série A: ${promoted.map((c) => clubById(c).name).join(', ')}.`, 'geral');
  // Séries C e D: os 4 últimos da B descem; sobem os 4 semifinalistas da C. Os 4 últimos da C descem; sobem os 4 semifinalistas da D.
  const r = R(s);
  const divC = div.c ?? SERIE_C_INITIAL;
  const divD = div.d ?? serieDInitial();
  const cPlayed = L.fixtures.some((f) => f.comp === 'serie-c' && f.stage === 'Final' && f.played);
  const dPlayed = L.fixtures.some((f) => f.comp === 'serie-d' && f.stage === 'Final' && f.played);
  const fromC: string[] = cPlayed ? regSemifinalists(L, 'serie-c').filter((c) => divC.includes(c)).slice(0, downToC.length) : [];
  const toD: string[] = cPlayed ? standings(L, 'serie-c').slice(-4).map((x) => x.clubId).filter((c) => !fromC.includes(c)) : [];
  const fromD: string[] = dPlayed && toD.length ? regSemifinalists(L, 'serie-d').filter((c) => divD.includes(c)).slice(0, toD.length) : [];
  if (fromC.length < downToC.length) {
    // C não foi disputada (save antigo): sobem os mais fortes do grupo de acesso
    const pool = new Set([...SERIE_C_POOL, ...divC]);
    const candidates = [...pool].filter((id) => !downToC.includes(id) && !div.b.includes(id) && !div.a.includes(id) && !fromC.includes(id));
    while (fromC.length < downToC.length && candidates.length) {
      candidates.sort((x, y) => L.strength[y] + r.int(-6, 6) - L.strength[x]);
      fromC.push(candidates.shift()!);
    }
  }
  const newC = [...divC.filter((c) => !fromC.includes(c) && !toD.includes(c)), ...downToC, ...fromD];
  const newD = [...divD.filter((c) => !fromD.includes(c)), ...toD];
  L.divisions = {
    a: [...div.a.filter((c) => !relegated.includes(c)), ...promoted],
    b: [...div.b.filter((c) => !promoted.includes(c) && !downToC.includes(c)), ...relegated, ...fromC],
    c: newC,
    d: newD,
  };
  for (const comp of ['serie-c', 'serie-d', 'nordeste', 'verde', 'copinha'] as RegComp[]) {
    const champ = regChampion(L, comp);
    if (!champ) continue;
    (L.titles[champ.replace(/-sub20$/, '')] ??= []).push(`${REG_DEFS[comp].name} ${L.season}`);
    addNews(s, champ.replace(/-sub20$/, ''), `${clubById(champ).name} é campeão da ${REG_DEFS[comp].name}`, `Título da temporada ${L.season}.`, 'geral');
  }
  if (cPlayed) addNews(s, null, 'Série C: acesso e queda', `Sobem para a Série B: ${fromC.map((c) => clubById(c).name).join(', ')}. Caem para a Série D: ${toD.map((c) => clubById(c).name).join(', ')}.`, 'geral');
  ageSquads(s, L.divisions.a.filter((c) => promoted.includes(c)), relegated);
  closeMais(s);
  L.season += 1;
  const cont = continentalSetup(L.season, s.createdAt, qualified);
  L.continental = cont.continental;
  L.supercopa = nextSupercopa;
  const keepEuro = L.fixtures.filter((f) => isEuroComp(f.comp));
  seedMaisStrength(L, s.createdAt);
  L.fixtures = [...addSupercopa(withContinental(seasonFixtures(L.season, s.createdAt, L.divisions, L.strength, L.mais?.femQual, { a1: L.mais?.femA1, a2: L.mais?.femA2, sub: L.mais?.subQual }), cont.fixtures), L.season, s.createdAt, nextSupercopa), ...keepEuro];
  L.cupClubs = cupClubsFor(L.strength, L.divisions, my);
  L.seasonClosed = false;
  delete L.recopa;
  if (lib && sula) { addRecopa(s, [lib, sula]); addNews(s, null, `${RECOPA.name} ${L.season}: ${clubById(sula).name} x ${clubById(lib).name}`, 'Ida e volta em fevereiro: campeão da Sul-Americana contra o campeão da Libertadores.', 'geral'); }
  delete L.intercontinental;
  delete L.mundial;
  ensureNations(s);
  ensureFriendlies(s);
  if (isMundialYear(L.season)) mundialSetup(s);
  addNews(s, null, `${SUPERCOPA.name} ${L.season}: ${clubById(nextSupercopa[0]).name} x ${clubById(nextSupercopa[1]).name}`, `Jogo único em ${new Date(L.fixtures.find((f) => f.comp === 'supercopa')!.kickoff).toISOString().slice(8, 10)}/01, no ${venueOf(L.fixtures.find((f) => f.comp === 'supercopa')!).stadium}.`, 'geral');
  addNews(s, null, `Sorteio da Libertadores ${L.season}`, `Brasileiros: ${qualified.libertadores.map((c) => clubById(c).name).join(', ')}. Na Sul-Americana: ${qualified.sulamericana.map((c) => clubById(c).name).join(', ')}.`, 'geral');
  return { relegated, promoted, champion, estaduais, libertadores: lib, sulamericana: sula, intercontinental: itc, mundial: cwc, qualified };
}

/** Ingressos 'valido' de jogo que não existe mais (virada de temporada) ou que já passou há horas viram 'perdido'. */
export function expireStaleTickets(s: GameState): number {
  let n = 0;
  for (const t of s.tickets) {
    if (t.status !== 'valido') continue;
    const f = s.league.fixtures.find((x) => x.id === t.fixtureId);
    if (!f || (f.played && f.kickoff + 6 * 3600_000 < s.now)) { t.status = 'perdido'; t.lostReason ??= f ? 'O jogo passou e o ingresso não foi usado.' : 'O jogo saiu do calendário (nova temporada).'; n++; }
  }
  return n;
}

export const nextFixtureOf = (L: LeagueState, clubId: string, now: number) =>
  L.fixtures.filter((f) => !f.played && (f.home === clubId || f.away === clubId) && f.kickoff + 2 * HOUR > now).sort((a, b) => a.kickoff - b.kickoff)[0] ?? null;

export const clubFixtures = (L: LeagueState, clubId: string) =>
  L.fixtures.filter((f) => f.home === clubId || f.away === clubId).sort((a, b) => a.kickoff - b.kickoff);

/** Saves antigos: cria Série B, estaduais e times novos sem trocar SAVE_VERSION. */
export function ensureCompetitions(s: GameState) {
  const L = s.league;
  if (L.divisions) return;
  const rng = createRng(hashSeed('migra-comp', s.createdAt));
  for (const c of ALL_CLUBS) {
    if (L.strength[c.id] != null) continue;
    L.strength[c.id] = c.strength + rng.int(-2, 2);
    L.squads[c.id] = generateSquad(c.id, L.strength[c.id], s.createdAt);
    L.coaches[c.id] = `${rng.pick(FIRST_M)} ${rng.pick(LAST)}`;
    L.presidents[c.id] = `${rng.pick(FIRST_M)} ${rng.pick(LAST)}`;
    L.boardApproval[c.id] = rng.int(55, 85);
  }
  L.divisions = { a: CLUBS.map((c) => c.id), b: SERIE_B_CLUBS.map((c) => c.id) };
  L.fixtures.push(...generateLeagueFixtures(L.season, s.createdAt, L.divisions.b, 'serie-b'), ...generateEstaduais(L.season, s.createdAt));
  // o que já passou no calendário ganha resultado sem notificar
  for (let guard = 0; guard < 12; guard++) {
    const late = L.fixtures.filter((f) => !f.played && (f.comp === 'serie-b' || f.comp === 'estadual') && f.kickoff + 2 * HOUR < s.now);
    if (!late.length) break;
    for (const f of late.sort((a, b) => a.kickoff - b.kickoff)) applyOutcome(s, f, rollOutcome(s, f));
    progressEstaduais(s);
    progressSerieB(s);
  }
}

// ---------- Libertadores e Sul-Americana ----------

export const GROUP_LETTERS = ['A', 'B', 'C', 'D'];
/** Semanas da fase de grupos a partir da 3ª semana de abril (depois das oitavas da Copa do Brasil). */
const GROUP_WEEKS = [0, 1, 2, 3, 4, 5];

/** Libertadores às terças, Sul-Americana às quintas (quartas ficam para a Copa e os estaduais). */
export const contDay = (comp: ContinentalComp, y: number, m: number, d: number) => weekdayOnOrAfter(y, m, d, 2) + (comp === 'sulamericana' ? 2 * DAY : 0);

/** Brasileiros da primeira temporada (classificação real de 2025). */
export const initialQualifiers = (): Record<ContinentalComp, string[]> => ({ libertadores: [...CONTINENTAL.libertadores.initialBr], sulamericana: [...CONTINENTAL.sulamericana.initialBr] });

const isBrazilian = (clubId: string) => cityById(clubById(clubId).cityId).country === 'Brasil';

/** Vagas do Brasil: campeões continentais, campeão da Copa e o G-8 da Série A; os 6 seguintes vão à Sul-Americana. */
export function continentalQualifiers(tableA: string[], cup: string | null, lib: string | null, sula: string | null): Record<ContinentalComp, string[]> {
  const libList: string[] = [];
  const add = (c: string | null) => { if (c && isBrazilian(c) && !libList.includes(c) && libList.length < CONTINENTAL.libertadores.brSlots) libList.push(c); };
  [lib, sula, cup, ...tableA].forEach(add);
  const sulaList = tableA.filter((c) => !libList.includes(c)).slice(0, CONTINENTAL.sulamericana.brSlots);
  return { libertadores: libList, sulamericana: sulaList };
}

/** Sorteio dos grupos e tabela da fase de grupos (puro: jogo novo, migração e virada de temporada). */
export function continentalSetup(season: number, seed: number, br: Record<ContinentalComp, string[]>) {
  const continental = {} as NonNullable<LeagueState['continental']>;
  const fixtures: Fixture[] = [];
  for (const comp of CONT_IDS) {
    const def = CONTINENTAL[comp];
    const rng = createRng(hashSeed(def.code, season, seed));
    const clubs = [...shuffle(rng, [...br[comp]]), ...shuffle(rng, def.foreign.filter((c) => !br[comp].includes(c)))];
    // potes: os brasileiros se espalham (no máximo 2 por grupo)
    const groups: Record<string, string[]> = Object.fromEntries(GROUP_LETTERS.map((g) => [g, [] as string[]]));
    clubs.slice(0, 16).forEach((c, i) => groups[GROUP_LETTERS[i % 4]].push(c));
    continental[comp] = { groups };
    GROUP_LETTERS.forEach((g, gi) => {
      const rounds = roundRobin(rng, groups[g]);
      const all = [...rounds, ...rounds.map((p) => p.map(([a, b]) => [b, a] as [string, string]))];
      all.forEach((pairs, ri) => {
        const day = contDay(comp, season, 4, 20) + GROUP_WEEKS[ri] * 7 * DAY + (gi >= 2 ? DAY : 0);
        pairs.forEach(([home, away], i) => {
          fixtures.push({
            id: `${def.code}${season}-${g}-${ri + 1}-${home}`, comp, group: g, round: ri + 1, home, away,
            kickoff: day + (i % 2 ? 21 * HOUR + 30 * MIN : 19 * HOUR), played: false, hg: 0, ag: 0, events: [],
            broadcast: rng.pick(CONT_BROADCASTS[comp]),
          });
        });
      });
    });
  }
  return { continental, fixtures };
}

const MIN_GAP = 40 * HOUR;

/** Junta o calendário nacional com as copas continentais, sem jogos a menos de 40h. */
function withContinental(national: Fixture[], cont: Fixture[]) {
  const all = [...national, ...cont];
  fitContinentalFixtures(all);
  return all;
}

/** Acha o horário mais perto do previsto em que nenhum clube brasileiro joga duas vezes em menos de 40h. */
export function fitKickoff(all: Fixture[], f: Fixture) {
  const base = f.kickoff;
  const clubs = [f.home, f.away].filter((c) => isBrazilian(c) || FOREIGN_LEAGUE.has(c));
  if (!clubs.length) return;
  const busy = all.filter((x) => x !== f && (clubs.includes(x.home) || clubs.includes(x.away)));
  const free = (t: number) => busy.every((x) => Math.abs(x.kickoff - t) >= MIN_GAP);
  const tod = base - startOfDay(base);
  for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
    // evita dias de jogo de fim de semana (sábado/domingo) para as copas continentais
    const day = startOfDay(base) + k * DAY;
    if ([0, 6].includes(weekday(day))) continue;
    // mesmo dia com outro horário de noite (19h, 21h30) antes de mudar de dia
    for (const h of [tod, 19 * HOUR, 21 * HOUR + 30 * MIN]) if (free(day + h)) { f.kickoff = day + h; return; }
  }
}

/** Ajusta as partidas continentais de uma lista (jogos de grupo no sorteio). */
export function fitContinentalFixtures(all: Fixture[]) {
  all.filter((f) => isContinental(f.comp)).sort((a, b) => a.kickoff - b.kickoff).forEach((f) => fitKickoff(all, f));
}

/** Pontos e saldo do clube em todo o torneio (desempate da melhor campanha). */
function campaign(L: LeagueState, comp: ContinentalComp, club: string) {
  let pts = 0;
  let gd = 0;
  for (const f of L.fixtures) {
    if (f.comp !== comp || !f.played || (f.home !== club && f.away !== club)) continue;
    const mine = f.home === club ? f.hg : f.ag;
    const theirs = f.home === club ? f.ag : f.hg;
    pts += mine > theirs ? 3 : mine === theirs ? 1 : 0;
    gd += mine - theirs;
  }
  return pts * 1000 + gd;
}

/** Confronto em ida e volta: o de melhor campanha decide em casa. */
function contTie(s: GameState, comp: ContinentalComp, stage: string, code: string, i: number, a: string, b: string, ida: number, round: number) {
  const L = s.league;
  const [best, worst] = campaign(L, comp, a) >= campaign(L, comp, b) ? [a, b] : [b, a];
  const id = `${CONTINENTAL[comp].code}${L.season}-${code}-${i}`;
  const time = i % 2 ? 21 * HOUR + 30 * MIN : 19 * HOUR;
  const r = R(s);
  const l1 = koFixture(s, comp, `${id}-1`, stage, round, worst, best, ida + time, { leg: 1, broadcast: r.pick(CONT_BROADCASTS[comp]) });
  fitKickoff(L.fixtures, l1);
  const l2 = koFixture(s, comp, `${id}-2`, stage, round + 1, best, worst, startOfDay(l1.kickoff) + 7 * DAY + time, { leg: 2, broadcast: r.pick(CONT_BROADCASTS[comp]) });
  fitKickoff(L.fixtures, l2);
}

/** Adia jogos dos finalistas que caem perto da final. */
function clearForFinal(s: GameState, finalists: string[], t: number, name: string, comp: Fixture['comp']) {
  for (const f of s.league.fixtures) {
    if (f.played || f.comp === comp || !finalists.some((c) => c === f.home || c === f.away) || Math.abs(f.kickoff - t) > 2.5 * DAY) continue;
    // primeiro dia depois da final sem jogo dos dois clubes a menos de 40h
    const others = s.league.fixtures.filter((x) => x !== f && [x.home, x.away].some((c) => c === f.home || c === f.away)).map((x) => x.kickoff);
    let k = startOfDay(t) + 2 * DAY + (f.kickoff % DAY);
    while (k - t < MIN_GAP || others.some((x) => Math.abs(x - k) < MIN_GAP)) k += DAY;
    f.kickoff = k;
    addNews(s, null, `Jogo adiado por causa da final da ${name}`, `${clubById(f.home).name} x ${clubById(f.away).name} foi remarcado para ${new Date(f.kickoff).toISOString().slice(8, 10)}/${new Date(f.kickoff).toISOString().slice(5, 7)}.`, 'geral');
  }
}

export function progressContinental(s: GameState) {
  const L = s.league;
  if (!L.continental) return;
  for (const comp of CONT_IDS) {
    const def = CONTINENTAL[comp];
    const games = L.fixtures.filter((f) => f.comp === comp);
    if (!games.length || games.some((f) => !f.played)) continue;
    const ko = games.filter((f) => f.stage);
    if (!ko.length) {
      const first = GROUP_LETTERS.map((g) => standings(L, comp, g)[0].clubId);
      const second = GROUP_LETTERS.map((g) => standings(L, comp, g)[1].clubId);
      const pairs = [[first[0], second[1]], [first[1], second[0]], [first[2], second[3]], [first[3], second[2]]];
      const ida = contDay(comp, L.season, 7, 20);
      pairs.forEach(([a, b], i) => contTie(s, comp, 'Quartas de final', 'qf', i, a, b, ida, 7));
      addNews(s, null, `${def.name}: definidas as quartas`, pairs.map(([a, b]) => `${clubById(a).short} x ${clubById(b).short}`).join(' • '), 'geral');
      continue;
    }
    const lastStage = ko.reduce((m, f) => (f.round > m.round ? f : m)).stage;
    if (lastStage === 'Final') continue;
    const winners = ko.filter((f) => f.stage === lastStage && f.leg === 2).sort((a, b) => a.id.localeCompare(b.id)).map((f) => tieWinner(L, f)!);
    if (lastStage === 'Quartas de final') {
      const ida = contDay(comp, L.season, 9, 21);
      contTie(s, comp, 'Semifinal', 'sf', 0, winners[0], winners[1], ida, 9);
      contTie(s, comp, 'Semifinal', 'sf', 1, winners[2], winners[3], ida, 9);
      addNews(s, null, `${def.name}: semifinais definidas`, `${clubById(winners[0]).name} x ${clubById(winners[1]).name} e ${clubById(winners[2]).name} x ${clubById(winners[3]).name}.`, 'geral');
    } else if (lastStage === 'Semifinal') {
      const [home, away] = campaign(L, comp, winners[0]) >= campaign(L, comp, winners[1]) ? winners : [winners[1], winners[0]];
      const fin = finalInfo(comp, L.season, s.createdAt);
      clearForFinal(s, [home, away], fin.kickoff, def.name, comp);
      koFixture(s, comp, `${def.code}${L.season}-final`, 'Final', 11, home, away, fin.kickoff, { venue: fin.venue.id, broadcast: comp === 'libertadores' ? ['Globo', 'ESPN', 'Paramount+'] : ['ESPN', 'Disney+'] });
      addNews(s, null, `Final da ${def.name}: ${clubById(home).name} x ${clubById(away).name}`, `Jogo único no ${fin.venue.stadium}, em ${cityById(fin.venue.cityId).name}, sábado às 17h.`, 'geral');
    }
  }
}

export function continentalChampion(L: LeagueState, comp: ContinentalComp): string | null {
  const fin = L.fixtures.find((f) => f.comp === comp && f.stage === 'Final');
  return fin && fin.played ? matchWinner(fin) : null;
}

/** Em que torneio continental o clube está nesta temporada. */
export const continentalOf = (L: LeagueState, club: string): ContinentalComp | null =>
  CONT_IDS.find((c) => Object.values(L.continental?.[c]?.groups ?? {}).some((g) => g.includes(club))) ?? null;

/** Até onde o clube foi (ex.: "Libertadores • Semifinal"). */
export function continentalRun(L: LeagueState, club: string): string | null {
  const comp = continentalOf(L, club);
  if (!comp) return null;
  const name = CONTINENTAL[comp].name;
  if (continentalChampion(L, comp) === club) return `${name} • Campeão`;
  const ko = L.fixtures.filter((f) => f.comp === comp && f.stage && (f.home === club || f.away === club)).sort((a, b) => b.round - a.round)[0];
  return `${name} • ${ko ? (ko.stage === 'Final' ? 'Vice' : ko.stage) : 'Fase de grupos'}`;
}

/** Saves antigos: cria Libertadores e Sul-Americana (e os clubes de fora) sem trocar SAVE_VERSION. */
export function ensureContinental(s: GameState) {
  const L = s.league;
  if (L.continental) return;
  const rng = createRng(hashSeed('migra-cont', s.createdAt));
  for (const c of ALL_CLUBS) {
    if (L.strength[c.id] != null) continue;
    L.strength[c.id] = c.strength + rng.int(-2, 2);
    L.squads[c.id] = generateSquad(c.id, L.strength[c.id], s.createdAt);
    L.coaches[c.id] = `${rng.pick(FIRST_M)} ${rng.pick(LAST)}`;
    L.presidents[c.id] = `${rng.pick(FIRST_M)} ${rng.pick(LAST)}`;
    L.boardApproval[c.id] = rng.int(55, 85);
  }
  const cont = continentalSetup(L.season, s.createdAt, initialQualifiers());
  L.continental = cont.continental;
  L.fixtures = withContinental(L.fixtures, cont.fixtures);
  // o que já passou no calendário ganha resultado sem notificar
  for (let guard = 0; guard < 12; guard++) {
    const late = L.fixtures.filter((f) => !f.played && isContinental(f.comp) && f.kickoff + 2 * HOUR < s.now);
    if (!late.length) break;
    for (const f of late.sort((a, b) => a.kickoff - b.kickoff)) applyOutcome(s, f, rollOutcome(s, f));
    progressContinental(s);
  }
}
