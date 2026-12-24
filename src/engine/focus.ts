// Save de um campeonato só: o calendário tem apenas os jogos do campeonato escolhido, da primeira rodada ao campeão.
// Quando ele termina, o save guarda a campanha e monta a edição seguinte (com acesso e rebaixamento onde existe).
// A vida do torcedor (trabalho, viagens, amigos, estádio) segue igual. O jogo completo não passa por aqui.

import { baseClubId, clubById } from '../data/clubs';
import { CONTINENTAL, RECOPA, SUPERCOPA } from '../data/competitions';
import { FIRST_F, FIRST_M, LAST } from '../data/names';
import { EURO_DEFS, EURO_LEAGUES, EURO_UEFA, SUPER_OF, isEuroComp, type EuroComp, type EuroCupId, type EuroLeagueId, type EuroUefaId } from '../data/euro';
import { EU_SEASON } from '../data/euroSeason';
import { ARG_IDS, FEM_A1, FEM_A2, FEM_LIB_BR_INITIAL } from '../data/mais';
import { CUPS, editionOf, isSelId, nationInfo, type CupId, type SelId } from '../data/nations';
import { INTERCONTINENTAL, MUNDIAL, nextMundialYear } from '../data/world';
import { GROUPS, REG_DEFS, brasilFixtures, entrantsOf, isRegional, regChampion, regSemifinalists, youthSquad } from './brasil';
import { titleFestStart, isMajorTitle } from './clubMood';
import { cupSetup, superEspNext } from './copas';
import { ensureEuroClubs, euroSetup, euroWinner, koDays, leagueFixtures, superFixtures, uefaPhaseFixtures } from './euro';
import { pushEvent } from './events';
import { editionLabel, focusDef, isEuroFocus, type FocusDef } from './focusCatalog';
import {
  addNews, addRecopa, ageSquads, continentalChampion, continentalSetup, cupChampion, cupClubsFor, estadualChampion, estadualName, generateEstaduais, generateLeagueFixtures,
  initialQualifiers, matchWinner, progressCompetitions, serieBPromoted, standings, strengthOf, supercopaFixture, tieWinner, type StandingRow,
} from './league';
import { addXp } from './achievements';
import { MAIS_DEFS, femSquad, isFemId, isMais, maisChampion, maisFixtures, maisGroups, maisRunnerUp, type MaisComp } from './mais';
import { cupChampion as nationChampion, cupVice, ensureNationTeams, groupTable, nationsSetup } from './nations';
import { createRng, hashSeed } from './rng';
import { ensureSeletivas, selSlots, selTable, seletivasClose } from './seletivas';
import { DAY, HOUR, mk, startOfDay } from './time';
import type { ContinentalComp, Fixture, GameState, LeagueState } from './types';
import { R, clamp, notify, uid } from './util';
import { ensureWorldClubs, intercontinentalChampion, mundialChampion, mundialEntries, mundialSetup } from './world';

export interface FocusHist {
  key: string;
  season: number;
  /** Torneio dentro da edição (Apertura e Clausura). */
  tag?: string;
  champion: string;
  runnerUp?: string;
  /** Campanha do seu time ("Campeão", "Semifinal", "7º lugar"). */
  run: string;
  attended: number;
  t: number;
}

export interface FocusState {
  key: string;
  /** Edição em disputa (ano; nas ligas europeias, o ano em que começa; nas Eliminatórias, o ano da Copa). */
  season: number;
  /** Participantes da edição. */
  clubs: string[];
  history: FocusHist[];
  /** Quando o campeonato acabou (a próxima edição ainda não foi montada). */
  closedAt?: number;
  /** Intercontinental: campeão da Libertadores. */
  libChampion?: string;
  /** O que aconteceu com o time entre edições (acesso, queda, vaga). */
  note?: string;
}

const REST_DAYS = 10;
const my = (s: GameState) => s.character.clubId;
const selOf = (d: FocusDef): SelId | null => (d.cup && isSelId(d.cup) ? d.cup : null);
/** Primeiro ano de calendário da edição (o relógio do jogo começa pouco antes do primeiro jogo). */
function firstYear(d: FocusDef, season: number) {
  const sel = selOf(d);
  if (!sel) return season;
  return sel === 'eliminatorias' ? season - 3 : sel === 'elim-europa' || season !== 2027 ? season - 1 : season;
}
const leagueSeason = (d: FocusDef, season: number) => (isEuroFocus(d.key) ? season + 1 : firstYear(d, season));

// ---------- Montagem da edição ----------

/** Forças da temporada com o seu time garantido entre os escolhidos (`entrants` decide quem entra pela força). */
function keepIn(s: GameState, entrants: (st: Record<string, number>) => string[]): Record<string, number> {
  const st = { ...s.league.strength };
  const v = (c: string) => st[c] ?? clubById(c).strength;
  const list = entrants(st);
  if (!list.includes(my(s))) st[my(s)] = Math.min(...list.map(v)) + 0.01;
  return st;
}

const pickSome = (s: GameState, pool: string[], n: number, avoid: string[] = []): string[] => {
  const r = R(s);
  const str = Object.fromEntries(pool.map((c) => [c, strengthOf(s.league, c) + r.int(-6, 6)]));
  return pool.filter((c) => !avoid.includes(c)).sort((a, b) => str[b] - str[a]).slice(0, n);
};
/** Seu time e mais `n - 1` do grupo de candidatos, em ordem sorteada. */
const withMine = (s: GameState, pool: string[], n: number) => { const l = [my(s), ...pickSome(s, pool, n - 1, [my(s)])]; return R(s).chance(0.5) ? l : l.reverse(); };

/** Jogo real já disputado volta a ser jogo por disputar: aqui o campeonato começa do zero. */
function fresh(f: Fixture): Fixture {
  const x = f as Fixture & { real?: true; realPens?: unknown };
  delete x.real; delete x.realPens; delete x.attendance; delete x.pens;
  Object.assign(x, { played: false, hg: 0, ag: 0, events: [] });
  return x;
}

function buildEuro(s: GameState, comp: EuroComp, season: number) {
  const L = s.league;
  const kind = EURO_DEFS[comp].kind;
  if (season === EU_SEASON) {
    euroSetup(s, season);
    L.fixtures = L.fixtures.filter((f) => f.comp === comp).map(fresh);
    // supercopa é decisão: empate vai aos pênaltis
    if (kind === 'super' && L.fixtures.length === 1) L.fixtures[0].stage = 'Final';
    return;
  }
  const E = L.euro!;
  E.season = season;
  const seed = createRng(hashSeed('focus-euro', comp, season, s.createdAt)).int(0, 1e9);
  if (kind === 'league') L.fixtures.push(...leagueFixtures(comp as EuroLeagueId, season, E.clubs[comp], seed, s.createdAt));
  if (kind === 'uefa') {
    E.ko = { [comp]: koDays(comp as EuroUefaId, season, s.createdAt) };
    L.fixtures.push(...uefaPhaseFixtures(comp as EuroUefaId, season, E.clubs[comp], seed));
  }
  if (kind === 'cup') cupSetup(s, comp as EuroCupId, my(s));
  if (kind !== 'super') return;
  // supercopas: o seu time se classificou de novo; o adversário sai da mesma liga (ou da Champions)
  if (comp === 'super-uefa') { const [a, b] = withMine(s, E.clubs.champions, 2); L.fixtures.push(...superFixtures(s, season, {}, a, b)); return; }
  const lg = EURO_LEAGUES.find((l) => SUPER_OF[l] === comp)!;
  if (comp === 'super-esp') superEspNext(s, withMine(s, E.clubs[lg], 4), undefined);
  else L.fixtures.push(...superFixtures(s, season, { [lg]: withMine(s, E.clubs[lg], 2) }, null, null));
}

function buildNation(s: GameState, d: FocusDef, season: number) {
  const L = s.league;
  const sel = selOf(d);
  if (sel) { ensureSeletivas(s, [sel]); return; }
  let ed = editionOf(d.cup!, season)!;
  const code = nationInfo(my(s))!.code;
  if (!ed.teams.includes(code)) {
    // seleção fora da lista desta edição: entra no lugar da última da mesma confederação
    const { draw: _draw, ...rest } = ed;
    const conf = (c: string) => nationInfo(d.clubs(d.editions[0])[0].endsWith('-f') ? `sel-${c.toLowerCase()}-f` : `sel-${c.toLowerCase()}`)?.confed;
    const out = [...ed.teams].reverse().find((c) => conf(c) === nationInfo(my(s))!.confed) ?? ed.teams[ed.teams.length - 1];
    ed = { ...rest, teams: ed.teams.map((c) => (c === out ? code : c)) };
  }
  delete L.nations;
  nationsSetup(s, ed);
}

function buildInterconti(s: GameState, first: boolean) {
  const F = s.focus!;
  const p = INTERCONTINENTAL.pools;
  const mine = my(s);
  const lib = [...CONTINENTAL.libertadores.initialBr, ...CONTINENTAL.libertadores.foreign];
  const one = (pool: string[]) => (pool.includes(mine) ? mine : pickSome(s, pool, 1)[0]);
  F.libChampion = lib.includes(mine) ? mine : first ? MUNDIAL.realLibChampions[2026] : pickSome(s, lib, 1)[0];
  s.league.intercontinental = { concacaf: one(p.concacaf), challenger: one(p.challenger), uefa: one(p.uefa) };
}

function buildMundial(s: GameState, first: boolean) {
  const L = s.league;
  const base = mundialEntries({ ...L, season: 2027, history: [] }, 2027);
  if (first) { mundialSetup(s, base); return; }
  // edições seguintes: metade das vagas da América do Sul muda de dono, a sua fica
  const lib = [...CONTINENTAL.libertadores.initialBr, ...CONTINENTAL.libertadores.foreign, ...CONTINENTAL.sulamericana.foreign];
  const ids = base.map((e) => e.clubId);
  const news = pickSome(s, lib, 3, ids);
  let k = 0;
  mundialSetup(s, base.map((e, i) => (e.confed === 'CONMEBOL' && e.clubId !== my(s) && i % 2 && k < news.length ? { ...e, clubId: news[k++] } : e)));
}

function buildMais(s: GameState, comp: MaisComp, season: number, first: boolean) {
  const L = s.league;
  const d = L.divisions!;
  const base = baseClubId(my(s));
  const M = (L.mais ??= { history: [] });
  if (!first && comp === 'fem-lib') M.femQual = FEM_A1.includes(base) ? [base, ...pickSome(s, FEM_A1, 3, [base])] : pickSome(s, [...FEM_LIB_BR_INITIAL, ...FEM_A1.slice(0, 8)].filter((c, i, l) => l.indexOf(c) === i), 4);
  if (!first && comp === 'lib-sub20') M.subQual = d.a.includes(base) ? [base, ...pickSome(s, d.a, 3, [base])] : pickSome(s, d.a, 4);
  // copas: os cruzamentos mudam a cada edição com a força do momento
  const strength = comp === 'copa-sub20' ? keepIn(s, (x) => [...focusDef(comp).clubs(season)].sort((a, b) => (x[b] ?? clubById(b).strength) - (x[a] ?? clubById(a).strength)).slice(0, 32)) : first ? undefined : L.strength;
  L.fixtures.push(...maisFixtures(season, s.createdAt, { a: d.a, b: d.b, femQual: M.femQual, femA1: M.femA1, femA2: M.femA2, subQual: M.subQual, strength }).filter((f) => f.comp === comp));
}

/** Monta o calendário da edição `F.season` do campeonato. */
function build(s: GameState, first: boolean) {
  const F = s.focus!;
  const L = s.league;
  const def = focusDef(F.key);
  const { comp } = def;
  const season = F.season;
  const seed = s.createdAt;
  const d = L.divisions!;
  L.fixtures = [];
  L.season = leagueSeason(def, season);
  if (isEuroComp(comp)) buildEuro(s, comp, season);
  else if (comp === 'selecoes') buildNation(s, def, season);
  else if (isMais(comp)) buildMais(s, comp, season, first);
  else if (isRegional(comp)) {
    const st = first && entrantsOf(comp, d).includes(my(s)) ? undefined : keepIn(s, (x) => entrantsOf(comp, d, x));
    L.fixtures.push(...brasilFixtures(season, seed, d, st).filter((f) => f.comp === comp));
  } else switch (comp) {
    case 'brasileirao': L.fixtures.push(...generateLeagueFixtures(season, seed, d.a, comp)); break;
    case 'serie-b': L.fixtures.push(...generateLeagueFixtures(season, seed, d.b, comp)); break;
    case 'estadual': L.fixtures.push(...generateEstaduais(season, seed, [def.uf!])); break;
    case 'copa': L.cupClubs = cupClubsFor(L.strength, d, my(s)); break;
    case 'supercopa': L.supercopa = (first ? [...SUPERCOPA.initial] : withMine(s, d.a, 2)) as [string, string]; L.fixtures.push(supercopaFixture(season, seed, L.supercopa)); break;
    case 'recopa': {
      const lib = [...CONTINENTAL.libertadores.initialBr, ...CONTINENTAL.libertadores.foreign];
      const sula = [...CONTINENTAL.sulamericana.initialBr, ...CONTINENTAL.sulamericana.foreign];
      const mineLib = lib.includes(my(s));
      delete L.recopa;
      addRecopa(s, mineLib ? [my(s), pickSome(s, sula, 1)[0]] : [first ? MUNDIAL.realLibChampions[2026] : pickSome(s, lib, 1)[0], my(s)]);
      break;
    }
    case 'libertadores': case 'sulamericana': {
      const br = first ? initialQualifiers() : nextContinental(s, comp);
      const cont = continentalSetup(season, seed, br);
      L.continental = cont.continental;
      L.fixtures.push(...cont.fixtures.filter((f) => f.comp === comp));
      break;
    }
    case 'mundial': buildMundial(s, first); break;
    case 'intercontinental': buildInterconti(s, first); break;
    default: break;
  }
  progressCompetitions(s); // copas com sorteio (Copa do Brasil, Intercontinental) já nascem com a primeira fase
  L.fixtures.sort((a, b) => a.kickoff - b.kickoff);
  F.clubs = Array.from(new Set([...L.fixtures.flatMap((f) => [f.home, f.away]), ...(comp === 'copa-arg' ? ARG_IDS : []), ...(L.intercontinental && comp === 'intercontinental' ? Object.values(L.intercontinental) : [])]));
  delete F.closedAt;
}

/** Brasileiros da próxima Libertadores ou Sul-Americana: os mais fortes do momento, com o seu time garantido. */
function nextContinental(s: GameState, comp: ContinentalComp): Record<ContinentalComp, string[]> {
  const pool = s.league.divisions!.a;
  const mine = my(s);
  const out = { libertadores: pickSome(s, pool, CONTINENTAL.libertadores.brSlots, comp === 'sulamericana' ? [mine] : []), sulamericana: [] as string[] };
  out.sulamericana = pickSome(s, pool, CONTINENTAL.sulamericana.brSlots, comp === 'libertadores' ? [...out.libertadores, mine] : out.libertadores);
  if (!CONTINENTAL[comp].foreign.includes(mine) && !out[comp].includes(mine)) out[comp][out[comp].length - 1] = mine;
  return out;
}

export const firstKickoff = (L: LeagueState) => L.fixtures.reduce((m, f) => Math.min(m, f.kickoff), Infinity);

/** Seu time feminino, de base ou seleção: elenco próprio no save, técnico e diretoria (os outros são gerados na hora). */
function ensureMyTeam(s: GameState, renew = false) {
  const L = s.league;
  const id = my(s);
  const youth = /-(sub20|sub17)$/.test(id);
  if (L.squads[id] && !(renew && youth)) return;
  L.strength[id] = strengthOf(L, id);
  // cópia: os elencos gerados ficam num cache compartilhado
  if (isFemId(id)) L.squads[id] = structuredClone(femSquad(id, L.season, L.strength[id]));
  else if (youth) L.squads[id] = structuredClone(youthSquad(id, L.season, L.strength[id]));
  const rng = createRng(hashSeed('focus-diretoria', id, s.createdAt));
  const name = (first: string[]) => `${rng.pick(first)} ${rng.pick(LAST)}`;
  L.coaches[id] ??= name(isFemId(id) ? FIRST_F : FIRST_M);
  L.presidents[id] ??= name(FIRST_M);
  L.boardApproval[id] ??= rng.int(55, 85);
}

/** Começa o save: monta a primeira edição e devolve quando o relógio do jogo deve começar (uma semana antes da bola rolar). */
export function startFocus(s: GameState, key: string, season: number): number {
  s.focus = { key, season, clubs: [], history: [] };
  s.league.season = leagueSeason(focusDef(key), season);
  s.now = mk(firstYear(focusDef(key), season), isEuroFocus(key) ? 6 : 1, 1, 8);
  focusMigrate(s);
  build(s, true);
  return startOfDay(firstKickoff(s.league)) - 7 * DAY + 8 * HOUR;
}

/** Ano de calendário em que o save começa (idade do personagem na criação). */
export const focusStartYear = (key: string, season: number) => firstYear(focusDef(key), season);

/** Ao abrir o save: só refaz os elencos que não são gravados. Nenhum outro campeonato entra no calendário. */
export function focusMigrate(s: GameState) {
  ensureWorldClubs(s);
  ensureEuroClubs(s);
  if (focusDef(s.focus!.key).comp === 'selecoes') ensureNationTeams(s);
  ensureMyTeam(s);
}

// ---------- Consultas ----------

export interface FocusTable { id: string; title: string; rows: StandingRow[]; /** quantos avançam (verde) */ good: number; /** quantos ainda têm chance (amarelo) */ mid?: number; /** quantos caem (vermelho) */ bad?: number }

/** Tabelas da edição: uma nos pontos corridos, várias quando há grupos, nenhuma nas copas. */
export function focusTables(s: GameState): FocusTable[] {
  const F = s.focus!;
  const L = s.league;
  const { comp, uf, cup } = focusDef(F.key);
  const one = (rows: StandingRow[], good: number, extra: Partial<FocusTable> = {}): FocusTable[] => (rows.length ? [{ id: '', title: 'Classificação', rows, good, ...extra }] : []);
  const many = (ids: string[], rows: (g: string) => StandingRow[], good: number, name = (g: string) => `Grupo ${g}`): FocusTable[] => ids.map((g) => ({ id: g, title: name(g), rows: rows(g), good }));
  if (cup) {
    if (isSelId(cup)) {
      const st = L.seletivas?.[cup];
      if (!st) return [];
      const good = cup === 'eliminatorias' ? selSlots(cup, st.cycle) : cup === 'elim-europa' ? Math.floor(selSlots(cup, st.cycle) / 3) : 1;
      return Object.keys(st.groups).map((g) => ({ id: g, title: cup === 'eliminatorias' ? 'Classificação' : `Grupo ${g}`, rows: selTable(L, cup, g), good, bad: cup === 'nations-league' && g[0] === 'A' ? 1 : 0 }));
    }
    return many(Object.keys(L.nations?.[cup]?.groups ?? {}), (g) => groupTable(L, cup, g), 2);
  }
  if (isEuroComp(comp)) {
    const d = EURO_DEFS[comp];
    if (d.kind === 'uefa') return one(standings(L, comp as EuroUefaId), 8, { mid: 16 });
    return d.kind === 'league' ? one(standings(L, comp as EuroLeagueId), d.slots!.ucl, { mid: d.slots!.uel + d.slots!.uecl, bad: d.relegated ?? 3 }) : [];
  }
  if (isMais(comp)) {
    const groups = maisGroups(L, comp);
    const good = comp === 'argentina' || comp === 'fem-a1' || comp === 'sub20' || comp === 'sub17' ? 8 : comp === 'fem-a2' || comp === 'fem-lib' || comp === 'lib-sub20' ? 2 : 1;
    if (groups.length) return many(groups.filter((g) => g !== 'Final'), (g) => standings(L, comp, g), good, (g) => (g.length > 1 ? g : `Grupo ${g}`));
    return L.fixtures.some((f) => !f.stage) ? one(standings(L, comp), good, { bad: comp === 'fem-a1' ? 2 : 0 }) : [];
  }
  if (isRegional(comp)) {
    if (comp === 'verde') return [];
    if (comp === 'serie-c') return one(standings(L, comp), 8, { bad: 4 });
    return many(GROUPS[comp] ?? [], (g) => standings(L, comp, g), comp === 'copinha' ? 2 : 4);
  }
  if (comp === 'brasileirao') return one(standings(L, comp), 4, { mid: 10, bad: 4 });
  if (comp === 'serie-b') return one(standings(L, comp), 2, { mid: 4, bad: 4 });
  if (comp === 'estadual') { const rows = standings(L, comp, uf); return one(rows, rows.length >= 10 ? 8 : rows.length >= 4 ? 4 : 2); }
  if (comp === 'libertadores' || comp === 'sulamericana') return many(Object.keys(L.continental?.[comp]?.groups ?? {}), (g) => standings(L, comp, g), 2);
  if (comp === 'mundial') return many(Object.keys(L.mundial?.groups ?? {}), (g) => standings(L, comp, g), 2);
  return [];
}

const allDone = (L: LeagueState) => L.fixtures.length > 0 && L.fixtures.every((f) => f.played);
const loserOf = (L: LeagueState, champ: string): string | undefined => {
  const f = L.fixtures.filter((x) => x.stage === 'Final').pop();
  return f ? (f.home === champ ? f.away : f.home) : undefined;
};

/** Campeão e vice da edição quando ela acaba (null enquanto há jogo). Na Argentina, o do último torneio. */
export function focusChampion(s: GameState): { champion: string; runnerUp?: string } | null {
  const L = s.league;
  const { comp, uf, cup } = focusDef(s.focus!.key);
  const table = (rows: StandingRow[]) => (allDone(L) && rows.length ? { champion: rows[0].clubId, runnerUp: rows[1]?.clubId } : null);
  const final = (c: string | null, vice?: string | null) => (c ? { champion: c, runnerUp: vice ?? loserOf(L, c) } : null);
  if (cup) {
    if (!isSelId(cup)) return allDone(L) ? final(nationChampion(L, cup), cupVice(L, cup)) : null;
    const st = L.seletivas?.[cup];
    if (!st?.done || !allDone(L)) return null;
    if (cup === 'nations-league') { const f = L.fixtures.find((x) => x.stage === 'Final'); return f ? final(matchWinner(f)) : null; }
    const g = Object.keys(st.groups).find((x) => st.groups[x].includes(my(s))) ?? 'A';
    return table(selTable(L, cup, g));
  }
  if (isEuroComp(comp)) {
    const d = EURO_DEFS[comp];
    if (d.kind === 'league') return table(standings(L, comp as EuroLeagueId));
    if (comp === 'super-esp' && !L.fixtures.some((f) => f.stage === 'Final')) return null;
    return final(euroWinner(L, comp, s.focus!.season + 1));
  }
  if (isMais(comp)) {
    if (comp === 'fem-a2') return table(standings(L, comp));
    const tag = MAIS_DEFS[comp].tags[MAIS_DEFS[comp].tags.length - 1];
    return final(maisChampion(L, comp, tag), maisRunnerUp(L, comp, tag));
  }
  if (isRegional(comp)) return final(regChampion(L, comp));
  switch (comp) {
    case 'brasileirao': return table(standings(L));
    case 'serie-b': return L.fixtures.some((f) => f.stage) ? table(standings(L, comp)) : null;
    case 'estadual': return final(estadualChampion(L, uf!));
    case 'copa': return final(cupChampion(L));
    case 'supercopa': return final(L.fixtures[0] ? matchWinner(L.fixtures[0]) : null);
    case 'recopa': { const f = L.fixtures.find((x) => x.leg === 2); return final(f ? tieWinner(L, f) : null); }
    case 'libertadores': case 'sulamericana': return final(continentalChampion(L, comp));
    case 'mundial': return final(mundialChampion(L));
    case 'intercontinental': return final(intercontinentalChampion(L));
    default: return null;
  }
}

/** Posição do time na tabela em que ele está. */
export function focusPosition(s: GameState, club = my(s)): { pos: number; table: FocusTable; row: StandingRow } | null {
  const hits = focusTables(s).flatMap((t) => { const i = t.rows.findIndex((r) => r.clubId === club); return i < 0 ? [] : [{ pos: i + 1, table: t, row: t.rows[i] }]; });
  // Apertura e Clausura: vale o torneio que já começou
  return [...hits].reverse().find((h) => h.row.p > 0) ?? hits[0] ?? null;
}

/** Campanha do time até aqui: fase em que caiu, posição na tabela ou "Campeão". */
export function focusRun(s: GameState, club = my(s)): string {
  const L = s.league;
  const c = focusChampion(s);
  if (c?.champion === club) return 'Campeão';
  if (c?.runnerUp === club && L.fixtures.some((f) => f.stage === 'Final')) return 'Vice-campeão';
  const pos = focusPosition(s, club);
  const ko = L.fixtures.filter((f) => f.stage && (f.home === club || f.away === club)).sort((a, b) => b.kickoff - a.kickoff)[0];
  if (ko?.stage === 'Disputa do 3º lugar' && ko.played) return matchWinner(ko) === club ? '3º lugar' : '4º lugar';
  if (ko && ko.stage !== 'Playoff de acesso') return ko.stage!;
  if (!pos || (pos.row.p === 0 && !c)) return 'A estrear';
  return `${pos.pos}º ${pos.table.title === 'Classificação' ? 'lugar' : `no ${pos.table.title.replace(/^(Apertura|Clausura)/, 'torneio $1')}`}`;
}

export const focusName = (s: GameState) => `${focusDef(s.focus!.key).name} ${editionLabel(s.focus!.key, s.focus!.season)}`;

// ---------- Fim da edição ----------

/** Nome do título na estante, igual ao do jogo completo. */
function titleName(d: FocusDef, season: number): string {
  const y = leagueSeason(d, season);
  const { comp } = d;
  if (d.cup) return `${CUPS[d.cup].titleName} ${season}`;
  if (comp === 'champions') return `${EURO_DEFS.champions.name} ${editionLabel(d.key, season)}`;
  if (isEuroComp(comp)) return `${EURO_DEFS[comp].name} ${editionLabel(d.key, season)}`;
  if (isRegional(comp)) return `${REG_DEFS[comp].name} ${y}`;
  const short: Partial<Record<Fixture['comp'], string>> = {
    brasileirao: 'Brasileirão', 'serie-b': 'Série B', copa: 'Copa', supercopa: SUPERCOPA.name, recopa: RECOPA.name, estadual: d.uf ? estadualName(d.uf) : 'Estadual',
    libertadores: 'Libertadores', sulamericana: 'Sul-Americana', mundial: 'Mundial de Clubes', intercontinental: 'Intercontinental',
  };
  return `${short[comp] ?? d.name} ${y}`;
}

/** O campeonato acabou: guarda a campanha, o título e a festa. Os jogos ficam no calendário por mais alguns dias. */
function closeEdition(s: GameState, end: { champion: string; runnerUp?: string }) {
  const F = s.focus!;
  const L = s.league;
  const d = focusDef(F.key);
  const mine = my(s);
  const ids = new Set(L.fixtures.map((f) => f.id));
  const seen = s.matchLog.filter((e) => ids.has(e.fixtureId));
  const attended = seen.filter((e) => e.how === 'estadio').length;
  const rec = (champion: string, runnerUp: string | undefined, run: string, tag?: string) => {
    F.history.unshift({ key: F.key, season: F.season, ...(tag ? { tag } : {}), champion, ...(runnerUp ? { runnerUp } : {}), run, attended, t: s.now });
    (L.titles[champion] ??= []).push(tag ? titleName(d, F.season).replace(d.name, `${d.name} ${tag}`) : titleName(d, F.season));
  };
  // dois torneios por edição (Argentina): o primeiro entra na lista antes
  const tags = isMais(d.comp) && d.comp === 'argentina' ? MAIS_DEFS[d.comp].tags : [];
  if (tags.length) {
    const c = maisChampion(L, d.comp as MaisComp, tags[0]);
    if (c) rec(c, maisRunnerUp(L, d.comp as MaisComp, tags[0]) ?? undefined, c === mine ? 'Campeão' : 'Sem título', tags[0]);
  }
  const run = focusRun(s);
  rec(end.champion, end.runnerUp, run, tags[1]);
  if (F.history.length > 60) F.history.length = 60;
  F.closedAt = s.now;
  const name = focusName(s);
  const champName = clubById(end.champion).name;
  const won = end.champion === mine;
  addNews(s, end.champion, `${champName} é campeão: ${name}`, end.runnerUp ? `Vice: ${clubById(end.runnerUp).name}.` : 'Fim de campeonato.', 'titulo');
  const hasFinal = L.fixtures.some((f) => f.stage === 'Final');
  if (won && !hasFinal) {
    // pontos corridos: não há final para disparar a festa
    s.needs.happiness = clamp(s.needs.happiness + 30);
    s.inventory.push({ id: uid(s, 'i'), itemId: 'historico', name: `Pôster: ${champName} campeão, ${name}`, category: 'historico', acquiredAt: s.now, note: name, displayed: true, value: 200 });
    titleFestStart(s, { key: `${F.key}-${F.season}`, name, trophy: d.name, major: isMajorTitle(d.comp) || F.clubs.length >= 16 });
    if (d.comp === 'brasileirao') s.achievements['campeao-brasileiro'] ??= s.now;
  }
  const followed = seen.filter((e) => e.how !== 'perdeu').length;
  if (followed > 0 && followed >= seen.length * 0.7) { s.fan.seasonsFollowed += 1; addXp(s, 150); }
  notify(s, won ? `🏆 ${champName} campeão!` : `Fim do campeonato: ${name}`, won ? `Você viveu a campanha inteira: ${followed} jogos acompanhados, ${attended} no estádio.` : `Título: ${champName}. Seu time: ${run}.`, won ? 'sucesso' : 'jogo');
  pushEvent(s, {
    title: won ? 'É campeão!' : 'Fim do campeonato', emoji: won ? '🏆' : '🏁',
    body: `${name}. Campeão: ${champName}${end.runnerUp ? `. Vice: ${clubById(end.runnerUp).name}` : ''}. ${clubById(mine).name}: ${run}. A próxima edição sai em Meu Time › Meu campeonato.`,
    options: [{ label: 'Continuar', action: 'ok' }],
  });
}

/** Classificação simulada de uma divisão que não está no save. */
const simOrder = (s: GameState, ids: string[]) => pickSome(s, ids, ids.length);

/** Séries A a D: sobem e caem quatro. Devolve a divisão em que o seu time ficou. */
function moveDivisions(s: GameState, key: string): { key: string; up: string[]; down: string[] } {
  const L = s.league;
  const d = L.divisions!;
  const div = { a: d.a, b: d.b, c: d.c ?? entrantsOf('serie-c', d), d: d.d ?? entrantsOf('serie-d', d) };
  const tail = (l: string[], up: string[]) => l.filter((c) => !up.includes(c)).slice(-4);
  const a = key === 'brasileirao' ? standings(L).map((r) => r.clubId) : simOrder(s, div.a);
  const b = key === 'serie-b' ? standings(L, 'serie-b').map((r) => r.clubId) : simOrder(s, div.b);
  const c = key === 'serie-c' ? standings(L, 'serie-c').map((r) => r.clubId) : simOrder(s, div.c);
  const upB = key === 'serie-b' ? serieBPromoted(L) : b.slice(0, 4);
  const upC = key === 'serie-c' ? regSemifinalists(L, 'serie-c') : c.slice(0, 4);
  const upD = key === 'serie-d' ? regSemifinalists(L, 'serie-d') : simOrder(s, div.d).slice(0, 4);
  const downA = tail(a, []), downB = tail(b, upB), downC = tail(c, upC);
  const mix = (l: string[], out: string[], add: string[]) => [...l.filter((x) => !out.includes(x)), ...add];
  L.divisions = { a: mix(div.a, downA, upB), b: mix(div.b, [...upB, ...downB], [...downA, ...upC]), c: mix(div.c, [...upC, ...downC], [...downB, ...upD]), d: mix(div.d, upD, downC) };
  const n = L.divisions;
  const id = my(s);
  return { key: n.a.includes(id) ? 'brasileirao' : n.b.includes(id) ? 'serie-b' : n.c!.includes(id) ? 'serie-c' : 'serie-d', up: [...upB, ...upC, ...upD], down: [...downA, ...downB, ...downC] };
}

/** Quem joga a próxima edição e em que campeonato. Devolve quantas temporadas passam até ela. */
function qualifyNext(s: GameState): { gap: number; up: string[]; down: string[] } {
  const F = s.focus!;
  const L = s.league;
  const { comp } = focusDef(F.key);
  const id = my(s);
  const none = { gap: 1, up: [] as string[], down: [] as string[] };
  delete F.note;
  if (comp === 'brasileirao' || comp === 'serie-b' || comp === 'serie-c' || comp === 'serie-d') {
    const r = moveDivisions(s, F.key);
    if (r.key !== F.key) F.note = r.up.includes(id) ? `Acesso! ${clubById(id).name} sobe para: ${focusDef(r.key).name}.` : `Rebaixado. ${clubById(id).name} joga agora: ${focusDef(r.key).name}.`;
    F.key = r.key;
    return { gap: 1, up: r.up, down: r.down };
  }
  if (comp === 'fem-a1' || comp === 'fem-a2') {
    const M = (L.mais ??= { history: [] });
    const femOf = (c: 'fem-a1' | 'fem-a2', list: string[]) => (comp === c ? standings(L, c).map((r) => baseClubId(r.clubId)) : simOrder(s, list.map((x) => `${x}-fem`)).map(baseClubId));
    const a1 = femOf('fem-a1', M.femA1 ?? FEM_A1), a2 = femOf('fem-a2', M.femA2 ?? FEM_A2);
    const down = a1.slice(-2), up = a2.slice(0, 2);
    M.femA1 = [...a1.slice(0, -2), ...up];
    M.femA2 = [...a2.slice(2), ...down];
    const key = M.femA1.includes(baseClubId(id)) ? 'fem-a1' : 'fem-a2';
    if (key !== F.key) F.note = `${key === 'fem-a1' ? 'Acesso!' : 'Rebaixado.'} ${clubById(id).name} joga agora: ${focusDef(key).name}.`;
    F.key = key;
    return none;
  }
  if (!isEuroComp(comp)) return none;
  const E = L.euro!;
  const kind = EURO_DEFS[comp].kind;
  if (kind === 'league') {
    const t = standings(L, comp as EuroLeagueId).map((r) => r.clubId);
    const n = EURO_DEFS[comp].relegated ?? 3;
    const down = t.slice(-n);
    const fell = down.includes(id);
    const pool = E.pool[comp];
    // rebaixado: passa um ano na segunda divisão (sem jogos no save) e volta com o acesso
    const up = pool.splice(0, fell ? n - 1 : n);
    pool.push(...down.filter((c) => c !== id));
    E.clubs[comp] = [...t.filter((c) => !down.includes(c)), ...up, ...(fell ? [id] : [])];
    if (fell) F.note = `${clubById(id).name} caiu, passou um ano na segunda divisão e subiu de volta.`;
    return { gap: fell ? 2 : 1, up, down };
  }
  if (kind === 'uefa') {
    // os oito piores dão lugar a clubes das outras copas europeias
    const t = standings(L, comp as EuroUefaId).map((r) => r.clubId);
    const out = t.filter((c) => c !== id).slice(-8);
    const others = (EURO_UEFA as EuroUefaId[]).filter((c) => c !== comp);
    const pool = others.flatMap((c) => E.clubs[c]).filter((c) => !t.includes(c));
    const add = pickSome(s, pool, 8);
    E.clubs[comp] = [...t.filter((c) => !out.includes(c)), ...add];
    for (const c of others) E.clubs[c] = E.clubs[c].map((x) => (add.includes(x) ? out[add.indexOf(x)] : x));
  }
  return none;
}

/** Edição seguinte à `season` no calendário do campeonato. */
export function seasonAfter(key: string, season: number): number {
  const d = focusDef(key);
  if (d.comp === 'mundial') return nextMundialYear(season + 1);
  if (!d.cup) return season + 1;
  if (d.cup === 'nations-league') return season + 2;
  if (isSelId(d.cup)) return season + 4;
  let y = season + 1;
  while (!editionOf(d.cup as CupId, y) && y < season + 12) y++;
  return y;
}

/** Monta a próxima edição (quem sobe, quem cai, elencos um ano mais velhos). */
export function nextEdition(s: GameState): { ok: boolean; msg: string } {
  const F = s.focus;
  if (!F?.closedAt) return { ok: false, msg: 'O campeonato ainda está em disputa.' };
  const L = s.league;
  const from = F.season;
  const q = qualifyNext(s);
  let to = from;
  for (let i = 0; i < q.gap; i++) to = seasonAfter(F.key, to);
  // o save pode ter passado muito tempo parado: a edição precisa começar no futuro
  for (let guard = 0; guard < 30; guard++) {
    F.season = to;
    if (mk(firstYear(focusDef(F.key), to), 12, 31) > s.now) {
      build(s, false);
      if (firstKickoff(L) > s.now + DAY) break;
    }
    to = seasonAfter(F.key, to);
  }
  for (let i = 0; i < Math.min(4, Math.max(1, F.season - from)); i++) ageSquads(s, i ? [] : q.up, i ? [] : q.down);
  if (isFemId(my(s))) renameNewcomers(s);
  ensureMyTeam(s, true);
  const start = firstKickoff(L);
  addNews(s, my(s), `${focusName(s)}: tabela definida`, `${F.note ? `${F.note} ` : ''}A bola rola em ${new Date(start).toISOString().slice(8, 10)}/${new Date(start).toISOString().slice(5, 7)}/${new Date(start).getUTCFullYear()}.`, 'geral');
  notify(s, `📅 ${focusName(s)}`, F.note ?? 'A tabela da nova edição já está no calendário.', 'jogo');
  return { ok: true, msg: `${focusName(s)} no calendário.` };
}

/** Reposições do elenco feminino ganham nome feminino. */
function renameNewcomers(s: GameState) {
  const r = R(s);
  const names = new Set(FIRST_M);
  for (const p of s.league.squads[my(s)] ?? []) if (names.has(p.name.split(' ')[0]) && p.age <= 21) p.name = `${r.pick(FIRST_F)} ${r.pick(LAST)}`;
}

/** Rotina diária do save de um campeonato só (no lugar do fim de temporada do jogo completo). */
export function focusDaily(s: GameState) {
  const F = s.focus!;
  const L = s.league;
  if (F.closedAt) {
    if (s.now > F.closedAt + REST_DAYS * DAY) nextEdition(s);
    return;
  }
  const end = focusChampion(s);
  if (end) { closeEdition(s, end); return; }
  // Eliminatórias e Nations League passam de um ano para o outro com a pontuação guardada
  const sel = selOf(focusDef(F.key));
  if (sel && allDone(L)) {
    seletivasClose(s);
    L.fixtures = [];
    L.season += 1;
    ensureSeletivas(s, [sel]);
    L.fixtures.sort((a, b) => a.kickoff - b.kickoff);
  }
}

/** Próximo dia que interessa no campeonato: véspera do próximo jogo do seu time ou do campeonato. */
export function focusNextDay(s: GameState): { t: number; label: string } | null {
  const id = my(s);
  const left = s.league.fixtures.filter((f) => !f.played && f.kickoff > s.now + DAY);
  const f = left.find((x) => x.home === id || x.away === id) ?? left[left.length - 1];
  return f ? { t: startOfDay(f.kickoff) + 8 * HOUR, label: f.home === id || f.away === id ? 'dia do próximo jogo' : 'fim da fase' } : null;
}
