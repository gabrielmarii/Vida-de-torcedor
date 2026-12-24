// Europa: ligas nacionais, Champions, Europa League, Conference League e supercopas.
// A temporada 2026/27 usa os jogos, datas e resultados REAIS (data/euroSeason.ts, gerado por script do Transfermarkt);
// o que ainda não aconteceu é simulado pelo jogo. As temporadas seguintes repetem o calendário real deslocado
// em semanas inteiras, com acesso/rebaixamento e classificados definidos pelo desempenho dentro do jogo.

import { ALL_CLUBS, clubById } from '../data/clubs';
import { FIRST_M, LAST } from '../data/names';
import { CUP_OF, EURO_CUPS, EURO_DEFS, EURO_LEAGUES, EURO_SUPERS, EURO_UEFA, SUPER_OF, UEFA_FINALS_2027, UEFA_KO, isEuroComp, type EuroComp, type EuroLeagueId, type EuroUefaId } from '../data/euro';
import { CHAMPIONS_FINAL_VENUES } from '../data/champions';
import { EU_CLUB, EU_KO, EU_LEAGUE, EU_POOL, EU_ROWS, EU_SEASON, EU_UEFA } from '../data/euroSeason';
import { cupSetup, needsCups, progressCups, superEspNext } from './copas';
import { createRng, hashSeed } from './rng';
import { DAY, HOUR, MIN, mk, startOfDay } from './time';
import { addNews, applyOutcome, generateSquad, koFixture, matchWinner, rollOutcome, standings, tieWinner } from './league';
import type { EuroState, Fixture, GameState, LeagueState } from './types';

type Row = [number, number, number, number, number, number];

export const SHIFT_WEEK = 7 * DAY;
/** Semanas de deslocamento do calendário real de 2026/27 para a temporada que começa em `season`. */
export const weeksShift = (season: number) => Math.round(((season - EU_SEASON) * 365.2422) / 7);
export const shiftMs = (season: number) => weeksShift(season) * SHIFT_WEEK;

// ---------- Relógio ----------

/** Horário de verão da Europa (último domingo de março a último domingo de outubro). */
export function euDst(dayTs: number): boolean {
  const y = new Date(dayTs).getUTCFullYear();
  const lastSun = (m: number) => { let t = mk(y, m, 31); while (new Date(t).getUTCDay() !== 0) t -= DAY; return t; };
  return dayTs >= lastSun(3) && dayTs < lastSun(10);
}

/** Hora de parede da Europa Central (CET/CEST) no dia `dayTs` -> relógio do jogo (Brasília, UTC-3). */
export const cetToGame = (dayTs: number, h: number, m = 0) => startOfDay(dayTs) + (h - (euDst(dayTs) ? 5 : 4)) * HOUR + m * MIN;

const id = (i: number) => EU_CLUB[i];

// ---------- Fixtures ----------

export function mkFix(comp: EuroComp, fid: string, round: number, home: string, away: string, kickoff: number, extra: Partial<Fixture> = {}): Fixture {
  const def = EURO_DEFS[comp];
  return { id: fid, comp, round, home, away, kickoff, played: false, hg: 0, ag: 0, events: [], broadcast: def.broadcast, ...extra };
}

/** Linhas do calendário real (já com resultado) viram partidas; as seguintes são deslocadas em semanas inteiras. */
function fixturesFromRows(comp: EuroComp, season: number, rows: Row[], map: (i: number) => string = id): Fixture[] {
  const def = EURO_DEFS[comp];
  const sh = shiftMs(season);
  const prefix = `${def.code}${String(season).slice(2)}`;
  return rows.map((r, n) => {
    const f = mkFix(comp, `${prefix}-${n}`, r[5], map(r[0]), map(r[1]), r[2] + sh);
    if (r[3] >= 0 && sh === 0) { f.hg = r[3]; f.ag = r[4]; f.played = true; f.attendance = 0; (f as Fixture & { real?: true }).real = true; }
    return f;
  });
}

// ---------- Resultado real ou simulado, sem notificar ----------

/** Aplica o placar real (ou sorteia) a uma partida que já passou no calendário. */
export function settle(s: GameState, f: Fixture) {
  const x = f as Fixture & { real?: true; realPens?: [number, number] };
  const real = x.real;
  const o = rollOutcome(s, f, real ? [f.hg, f.ag] : undefined);
  const sc: [number, number] = real ? [f.hg, f.ag] : [o.hg, o.ag];
  f.played = false;
  // pênaltis reais (copas): a disputa já aconteceu; empates reais sem dado ficam com o sorteio do jogo
  applyOutcome(s, f, { ...o, hg: sc[0], ag: sc[1], pens: real && x.realPens ? x.realPens : o.pens });
  delete x.real;
  delete x.realPens;
}

// ---------- Criação ----------

/** Final da UEFA: sede e dia. */
function finalOf(comp: EuroUefaId, season: number, seed: number) {
  const base = UEFA_FINALS_2027[comp];
  const endYear = season + 1;
  if (endYear === base.day[0]) return { venue: base.venue, day: mk(...base.day), real: true };
  const sh = shiftMs(season);
  const pool = comp === 'champions' ? Object.keys(CHAMPIONS_FINAL_VENUES) : ['waldstadion', 'besiktas-park', 'san-mames', 'dragao', 'johan-cruyff', 'stade-de-france', 'olimpico', 'estadio-da-luz'];
  const venue = pool[createRng(hashSeed('uefa-final', comp, season, seed)).int(0, pool.length - 1)];
  return { venue, day: mk(...base.day) + sh, real: false };
}

/** Sede e dia (início do dia) da final da UEFA na temporada que começa em `season`. */
export const uefaFinalInfo = (comp: EuroUefaId, season: number, seed: number) => finalOf(comp, season, seed);

/** Ano de início da temporada europeia em andamento. */
export const euroSeasonOf = (L: LeagueState) => L.euro?.season ?? L.season - 1;

/** Datas (início do dia) das fases de mata-mata para a temporada. */
export function koDays(comp: EuroUefaId, season: number, seed: number): Record<string, number[]> {
  const sh = shiftMs(season);
  const t = EU_KO[comp];
  const fin = finalOf(comp, season, seed);
  const out: Record<string, number[]> = {};
  for (const st of UEFA_KO) {
    if (st === 'Final') { out.Final = [fin.day]; continue; }
    out[st] = (t[st] as number[]).map((d) => d + sh);
  }
  return out;
}

/** Monta a Europa da temporada `season` (2026 = 2026/27) a partir do calendário real. */
export function euroSetup(s: GameState, season = EU_SEASON) {
  const L = s.league;
  const old = L.euro;
  L.fixtures = L.fixtures.filter((f) => !isEuroComp(f.comp));
  const clubs: Record<string, string[]> = {};
  const fixtures: Fixture[] = [];
  for (const c of EURO_LEAGUES) {
    const rows = EU_ROWS[c] as Row[];
    clubs[c] = EU_LEAGUE[c].map(id);
    fixtures.push(...fixturesFromRows(c, season, rows));
  }
  for (const c of EURO_UEFA) {
    const rows = EU_ROWS[c] as Row[];
    clubs[c] = EU_UEFA[c].map(id);
    fixtures.push(...fixturesFromRows(c, season, rows));
  }
  for (const c of EURO_SUPERS) {
    const rows = (EU_ROWS[c] ?? []) as Row[];
    fixtures.push(...fixturesFromRows(c, season, rows));
  }
  const ko: EuroState['ko'] = {};
  for (const c of EURO_UEFA) ko[c] = koDays(c, season, s.createdAt);
  const pool: Record<string, string[]> = {};
  for (const c of EURO_LEAGUES) pool[c] = (old?.pool[c] ?? EU_POOL[c].map(id)).slice();
  L.euro = { season, clubs, ko, winners: old?.winners ?? {}, finals: old?.finals ?? {}, pool };
  L.champions = { clubs: [...clubs.champions] };
  L.fixtures.push(...fixtures);
  ensureEuroClubs(s);
  cupSetup(s);
  // o que já passou ganha resultado (real ou sorteado) sem notificar
  catchUp(s);
}

/** Resolve o que já passou no calendário europeu e avança as fases (sem notificações). */
export function catchUp(s: GameState) {
  const L = s.league;
  const keep = s.rng; // o passado europeu não mexe na sequência de sorteios do jogo
  try {
    for (let guard = 0; guard < 40; guard++) {
      const late = L.fixtures.filter((f) => isEuroComp(f.comp) && !f.played && f.kickoff + 2 * HOUR < s.now);
      if (!late.length) break;
      for (const f of late.sort((a, b) => a.kickoff - b.kickoff)) settle(s, f);
      progressEuro(s);
    }
  } finally {
    s.rng = keep;
  }
}

/** Saves antigos e saves sem os elencos europeus (não são gravados): cria força, elenco e diretoria que faltam. */
export function ensureEuroClubs(s: GameState) {
  const L = s.league;
  const rng = createRng(hashSeed('euro-clubs', s.createdAt));
  for (const c of ALL_CLUBS) {
    if (L.strength[c.id] == null) {
      L.strength[c.id] = c.strength + rng.int(-2, 2);
      L.coaches[c.id] = `${rng.pick(FIRST_M)} ${rng.pick(LAST)}`;
      L.presidents[c.id] = `${rng.pick(FIRST_M)} ${rng.pick(LAST)}`;
      L.boardApproval[c.id] = rng.int(55, 85);
    }
    if (!L.squads[c.id]) L.squads[c.id] = generateSquad(c.id, L.strength[c.id], s.createdAt);
  }
}

/** Saves antigos (Champions compactada) ganham a Europa real. Roda uma vez. */
export function ensureEuro(s: GameState) {
  const L = s.league;
  ensureEuroClubs(s);
  if (L.euro) {
    // saves da Europa sem as copas nacionais: monta a temporada de copas e resolve o que já passou
    if (needsCups(L)) { cupSetup(s); catchUp(s); }
    return;
  }
  euroSetup(s);
  // save já avançado: roda temporadas europeias até alcançar o relógio
  for (let i = 0; i < 6 && L.euro && euroSeasonOver(s) ; i++) { nextSeason(s); catchUp(s); }
}

// ---------- Mata-mata da UEFA ----------

const KO_ROUND: Record<string, number> = { Playoff: 20, Oitavas: 22, Quartas: 24, Semifinal: 26, Final: 30 };
const SLOT = [[18, 45], [21, 0]];
const stageGames = (L: LeagueState, comp: EuroUefaId, stage: string) => L.fixtures.filter((f) => f.comp === comp && f.stage === stage);
const winnersOf = (L: LeagueState, comp: EuroUefaId, stage: string) =>
  stageGames(L, comp, stage).filter((f) => f.leg === 2).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true })).map((f) => tieWinner(L, f)!);

function tie(s: GameState, comp: EuroUefaId, stage: string, i: number, lower: string, higher: string) {
  const L = s.league;
  const days = L.euro!.ko[comp]![stage];
  const base = days[0] + (comp === 'champions' && i % 2 ? DAY : 0);
  const back = days[1] + (comp === 'champions' && i % 2 ? DAY : 0);
  const sl = SLOT[i % 2];
  const def = EURO_DEFS[comp];
  const fid = `${def.code}${String(L.euro!.season).slice(2)}-${stage}-${String(i).padStart(2, '0')}`;
  koFixture(s, comp, `${fid}-1`, stage, KO_ROUND[stage], lower, higher, cetToGame(base, sl[0], sl[1]), { leg: 1, broadcast: def.broadcast });
  koFixture(s, comp, `${fid}-2`, stage, KO_ROUND[stage] + 1, higher, lower, cetToGame(back, sl[0], sl[1]), { leg: 2, broadcast: def.broadcast });
}

const doneStages = (L: LeagueState, comp: EuroUefaId) => UEFA_KO.filter((st) => L.fixtures.some((f) => f.comp === comp && f.stage === st));

/** Avança a fase eliminatória de uma competição da UEFA. */
function progressUefa(s: GameState, comp: EuroUefaId) {
  const L = s.league;
  const E = L.euro!;
  const games = L.fixtures.filter((f) => f.comp === comp);
  if (!games.length || games.some((f) => !f.played)) return;
  const done = doneStages(L, comp);
  const last = done[done.length - 1];
  if (last === 'Final') return;
  const def = EURO_DEFS[comp];
  const table = standings(L, comp).map((r) => r.clubId);
  const short = (c: string) => clubById(c).short;
  if (!last) {
    for (let i = 0; i < 8; i++) tie(s, comp, 'Playoff', i, table[23 - i], table[8 + i]);
    addNews(s, null, `${def.name}: definido o playoff`, `Direto nas oitavas: ${table.slice(0, 8).map(short).join(', ')}. Playoff: ${Array.from({ length: 8 }, (_, i) => `${short(table[8 + i])} x ${short(table[23 - i])}`).join(' • ')}.`, 'geral');
    return;
  }
  if (last === 'Playoff') {
    const w = winnersOf(L, comp, 'Playoff');
    for (let i = 0; i < 8; i++) tie(s, comp, 'Oitavas', i, w[7 - i], table[i]);
    addNews(s, null, `${def.name}: oitavas definidas`, Array.from({ length: 8 }, (_, i) => `${short(table[i])} x ${short(w[7 - i])}`).join(' • '), 'geral');
    return;
  }
  const next = last === 'Oitavas' ? 'Quartas' : last === 'Quartas' ? 'Semifinal' : 'Final';
  const w = winnersOf(L, comp, last);
  if (next !== 'Final') {
    for (let i = 0; i < w.length; i += 2) {
      const [hi, lo] = table.indexOf(w[i]) <= table.indexOf(w[i + 1]) ? [w[i], w[i + 1]] : [w[i + 1], w[i]];
      tie(s, comp, next, i / 2, lo, hi);
    }
    addNews(s, null, `${def.name}: ${next === 'Quartas' ? 'quartas' : 'semifinais'} definidas`, Array.from({ length: w.length / 2 }, (_, i) => `${short(w[2 * i])} x ${short(w[2 * i + 1])}`).join(' • '), 'geral');
    return;
  }
  const fin = finalOf(comp, E.season, s.createdAt);
  koFixture(s, comp, `${def.code}${String(E.season).slice(2)}-final`, 'Final', KO_ROUND.Final, w[0], w[1], E.ko[comp]!.Final[0] + (comp === 'champions' ? 16 * HOUR : 16 * HOUR), { venue: fin.venue, broadcast: def.broadcastFinal ?? def.broadcast });
  addNews(s, null, `Final da ${def.full}: ${clubById(w[0]).name} x ${clubById(w[1]).name}`, `Jogo único, ${new Date(E.ko[comp]!.Final[0]).toISOString().slice(8, 10)}/${new Date(E.ko[comp]!.Final[0]).toISOString().slice(5, 7)}.`, 'geral');
}

// ---------- Consultas ----------

/** Vencedor da competição europeia na temporada que termina em `endYear` (default: ano do jogo). */
export function euroWinner(L: LeagueState, comp: EuroComp, endYear?: number): string | null {
  const E = L.euro;
  const year = endYear ?? L.season;
  const rec = E?.winners[comp]?.[year];
  if (rec) return rec;
  if (!E || E.season + 1 !== year) return null;
  const def = EURO_DEFS[comp];
  if (def.kind === 'uefa' || def.kind === 'cup') {
    const fin = L.fixtures.find((f) => f.comp === comp && f.stage === 'Final');
    return fin?.played ? matchWinner(fin) : null;
  }
  if (def.kind === 'super') {
    const f = L.fixtures.filter((x) => x.comp === comp).sort((a, b) => b.kickoff - a.kickoff)[0];
    return f?.played ? matchWinner(f) : null;
  }
  const g = L.fixtures.filter((f) => f.comp === comp);
  if (!g.length || g.some((f) => !f.played)) return null;
  return standings(L, comp as EuroLeagueId)[0].clubId;
}

/** Em que competições europeias o clube joga nesta temporada. */
export function euroCompsOf(L: LeagueState, clubId: string): EuroComp[] {
  const E = L.euro;
  if (!E) return [];
  return [...EURO_LEAGUES, ...EURO_UEFA].filter((c) => E.clubs[c]?.includes(clubId));
}

export const euroTable = (L: LeagueState, comp: EuroLeagueId | EuroUefaId) => standings(L, comp);

export const isEuroSeasonDone = (L: LeagueState) => {
  const E = L.euro;
  if (!E) return false;
  const fx = L.fixtures.filter((f) => isEuroComp(f.comp) && EURO_DEFS[f.comp].kind !== 'super');
  return fx.length > 0 && fx.every((f) => f.played);
};

function euroSeasonOver(s: GameState): boolean {
  const L = s.league;
  if (!isEuroSeasonDone(L)) return false;
  const last = Math.max(...L.fixtures.filter((f) => isEuroComp(f.comp)).map((f) => f.kickoff));
  return s.now > last + 12 * DAY;
}

// ---------- Rotina diária ----------

export function progressEuro(s: GameState) {
  const L = s.league;
  if (!L.euro) return;
  for (const c of EURO_UEFA) progressUefa(s, c);
  progressCups(s);
  if (!s.focus && euroSeasonOver(s)) nextSeason(s);
}

// ---------- Virada de temporada europeia ----------

const UEFA_OTHERS = (L: LeagueState, comp: EuroUefaId) => {
  const inLeagues = new Set(EURO_LEAGUES.flatMap((c) => L.euro!.clubs[c]));
  return L.euro!.clubs[comp].filter((c) => !inLeagues.has(c));
};

/** Encerra a temporada europeia, registra campeões e monta a seguinte. */
function nextSeason(s: GameState) {
  const L = s.league;
  const E = L.euro!;
  const endYear = E.season + 1;
  const rng = createRng(hashSeed('euro-next', E.season, s.createdAt));
  const tables: Record<string, string[]> = {};
  for (const c of [...EURO_LEAGUES, ...EURO_UEFA]) tables[c] = standings(L, c).map((r) => r.clubId);
  // campeões
  for (const c of [...EURO_LEAGUES, ...EURO_UEFA, ...EURO_CUPS, ...EURO_SUPERS]) {
    const w = euroWinner(L, c, endYear);
    if (!w) continue;
    (E.winners[c] ??= {})[endYear] = w;
    const def = EURO_DEFS[c];
    (L.titles[w] ??= []).push(`${def.name} ${E.season}/${String(endYear).slice(2)}`);
    if (def.kind !== 'super') addNews(s, w, `${clubById(w).name} é campeão: ${def.name} ${E.season}/${String(endYear).slice(2)}`, `${def.trophy} fica com o ${clubById(w).name}.`, 'titulo');
  }
  for (const c of EURO_LEAGUES) (E.finals[c] ??= {})[endYear] = tables[c];
  const next = E.season + 1;
  // acesso e rebaixamento
  const leagues: Record<string, string[]> = {};
  const slotsFor: Record<string, { ucl: string[]; uel: string[]; uecl: string[] }> = {};
  const cupWinners: Record<string, string | null> = {};
  const cupFinalEsp = L.fixtures.find((f) => f.comp === 'copa-rey' && f.stage === 'Final');
  for (const c of EURO_LEAGUES) {
    const def = EURO_DEFS[c];
    const n = def.relegated ?? 3;
    const t = tables[c];
    const down = t.slice(-n);
    const pool = E.pool[c];
    const up = pool.splice(0, n);
    pool.push(...down);
    leagues[c] = [...t.slice(0, t.length - n), ...up];
    const sl = def.slots!;
    const order = t.slice(0, t.length - n);
    slotsFor[c] = { ucl: order.slice(0, sl.ucl), uel: order.slice(sl.ucl, sl.ucl + sl.uel), uecl: order.slice(sl.ucl + sl.uel, sl.ucl + sl.uel + sl.uecl) };
    // o campeão da copa nacional joga a Europa League; se já estava na Champions, a vaga fica com o próximo da liga
    const cupW = euroWinner(L, CUP_OF[c], endYear);
    cupWinners[c] = cupW;
    if (cupW && !slotsFor[c].ucl.includes(cupW) && sl.uel > 0) {
      const rest = order.slice(sl.ucl).filter((x) => x !== cupW);
      slotsFor[c].uel = [cupW, ...rest.slice(0, sl.uel - 1)];
      slotsFor[c].uecl = rest.slice(sl.uel - 1, sl.uel - 1 + sl.uecl);
    }
    if (down.length) addNews(s, null, `${def.name}: rebaixados`, `${down.map((x) => clubById(x).name).join(', ')} caem. Sobem: ${up.map((x) => clubById(x).name).join(', ')}.`, 'geral');
  }
  // outros países: sobe/desce entre as copas pela campanha na fase de liga
  const oth: Record<EuroUefaId, string[]> = { champions: UEFA_OTHERS(L, 'champions'), europa: UEFA_OTHERS(L, 'europa'), conference: UEFA_OTHERS(L, 'conference') };
  const pos = (comp: EuroUefaId, c: string) => tables[comp].indexOf(c);
  const sortBy = (comp: EuroUefaId, arr: string[]) => [...arr].sort((a, b) => pos(comp, a) - pos(comp, b));
  const swap = (hi: EuroUefaId, lo: EuroUefaId, n: number) => {
    const down = sortBy(hi, oth[hi]).slice(-n);
    const up = sortBy(lo, oth[lo]).slice(0, n);
    oth[hi] = [...oth[hi].filter((c) => !down.includes(c)), ...up];
    oth[lo] = [...oth[lo].filter((c) => !up.includes(c)), ...down];
  };
  swap('champions', 'europa', 2);
  swap('europa', 'conference', 2);
  const clubs: Record<string, string[]> = { ...leagues };
  const take = (_comp: EuroUefaId, key: 'ucl' | 'uel' | 'uecl') => {
    const set = new Set<string>();
    for (const c of EURO_LEAGUES) for (const x of slotsFor[c][key]) set.add(x);
    return [...set];
  };
  const fill = (comp: EuroUefaId, key: 'ucl' | 'uel' | 'uecl') => {
    const fromLeagues = take(comp, key);
    let others = oth[comp].filter((c) => !fromLeagues.includes(c));
    const need = 36 - fromLeagues.length;
    if (others.length > need) others = others.slice(0, need);
    // faltam vagas (clube já classificado por outra via): completa com os melhores da copa abaixo
    if (others.length < need) {
      const extra = tables[comp].filter((c) => !fromLeagues.includes(c) && !others.includes(c));
      others.push(...extra.slice(0, need - others.length));
    }
    clubs[comp] = [...fromLeagues, ...others];
  };
  // clubes de liga já na Champions não podem repetir na Europa League
  fill('champions', 'ucl');
  for (const comp of ['europa', 'conference'] as EuroUefaId[]) {
    const used = new Set(comp === 'europa' ? clubs.champions : [...clubs.champions, ...clubs.europa]);
    const key = comp === 'europa' ? 'uel' : 'uecl';
    const from = take(comp, key).filter((c) => !used.has(c));
    const inLeagues = new Set(EURO_LEAGUES.flatMap((c) => leagues[c]));
    let others = oth[comp].filter((c) => !from.includes(c) && !used.has(c) && !inLeagues.has(c));
    const need = 36 - from.length;
    others = others.slice(0, need);
    if (others.length < need) {
      const extra = tables[comp].filter((c) => !from.includes(c) && !others.includes(c) && !used.has(c));
      others.push(...extra.slice(0, need - others.length));
    }
    clubs[comp] = [...from, ...others];
  }
  E.season = next;
  E.clubs = clubs;
  L.champions = { clubs: [...clubs.champions] };
  const keepOld = L.fixtures.filter((f) => !isEuroComp(f.comp));
  const fresh: Fixture[] = [];
  // calendário-modelo (real, 2026/27) preenchido com os pares do ano
  for (const c of EURO_LEAGUES) fresh.push(...leagueFixtures(c, next, clubs[c], rng.int(0, 1e9), s.createdAt));
  for (const c of EURO_UEFA) fresh.push(...uefaPhaseFixtures(c, next, clubs[c], rng.int(0, 1e9)));
  L.fixtures = [...keepOld, ...fresh];
  E.ko = {};
  for (const c of EURO_UEFA) E.ko[c] = koDays(c, next, s.createdAt);
  // supercopas do início da temporada
  const ucl = E.winners.champions?.[endYear];
  const uel = E.winners.europa?.[endYear];
  const supers = superFixtures(s, next, tables, ucl ?? null, uel ?? null, cupWinners);
  L.fixtures.push(...supers);
  cupSetup(s);
  superEspNext(s, tables.laliga, cupFinalEsp);
  addNews(s, null, `Temporada europeia ${next}/${String(next + 1).slice(2)} definida`, 'Ligas, Champions, Europa League e Conference com os classificados da temporada anterior.', 'geral');
}

// ---------- Geração (temporadas após 2026/27) ----------

function roundRobinDouble(rng: ReturnType<typeof createRng>, clubs: string[]): [string, string][][] {
  const ids = [...clubs];
  for (let i = ids.length - 1; i > 0; i--) { const j = rng.int(0, i); [ids[i], ids[j]] = [ids[j], ids[i]]; }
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
  const second = rounds.map((rd) => rd.map(([h, a]) => [a, h] as [string, string]));
  return [...rounds, ...second];
}

/** Horários-modelo por rodada: do calendário real de 2026/27. */
function templateSlots(comp: EuroComp): Map<number, number[]> {
  const m = new Map<number, number[]>();
  for (const r of EU_ROWS[comp] as Row[]) { const a = m.get(r[5]) ?? []; a.push(r[2]); m.set(r[5], a); }
  for (const a of m.values()) a.sort((x, y) => x - y);
  return m;
}

export function leagueFixtures(comp: EuroLeagueId, season: number, clubs: string[], seed: number, createdAt: number): Fixture[] {
  const rng = createRng(hashSeed('euro-league', comp, season, createdAt, seed));
  const rounds = roundRobinDouble(rng, clubs);
  const slots = templateSlots(comp);
  const sh = shiftMs(season);
  const def = EURO_DEFS[comp];
  const out: Fixture[] = [];
  rounds.forEach((pairs, ri) => {
    const sl = slots.get(ri + 1) ?? slots.get(slots.size)!;
    // jogos de seleção forte nos melhores horários: embaralha pares e distribui
    const idx = pairs.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { const j = rng.int(0, i); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    pairs.forEach(([h, a], k) => {
      out.push(mkFix(comp, `${def.code}${String(season).slice(2)}-${ri + 1}-${h}`, ri + 1, h, a, (sl[idx[k] % sl.length] ?? sl[0]) + sh));
    });
  });
  return out;
}

export function uefaPhaseFixtures(comp: EuroUefaId, season: number, clubs: string[], seed: number): Fixture[] {
  const def = EURO_DEFS[comp];
  const rng = createRng(hashSeed('uefa-phase', comp, season, seed));
  const ring = [...clubs];
  for (let i = ring.length - 1; i > 0; i--) { const j = rng.int(0, i); [ring[i], ring[j]] = [ring[j], ring[i]]; }
  const n = ring.length;
  const D = def.games === 6 ? [1, 5, 11] : [1, 5, 11, 17];
  const k = D.length;
  const rounds: [string, string][][] = Array.from({ length: k * 2 }, () => []);
  for (let e = 0; e < n; e += 2) {
    D.forEach((d, q) => rounds[q].push([ring[e], ring[(e + d) % n]]));
    D.forEach((d, q) => rounds[k + q].push([ring[(e - d + n) % n], ring[e]]));
  }
  const slots = templateSlots(comp);
  const sh = shiftMs(season);
  const out: Fixture[] = [];
  rounds.forEach((pairs, ri) => {
    const sl = slots.get(ri + 1)!;
    pairs.forEach(([h, a], i) => {
      out.push(mkFix(comp, `${def.code}${String(season).slice(2)}-L${ri + 1}-${h}`, ri + 1, h, a, sl[i % sl.length] + sh));
    });
  });
  return out;
}

/** Supercopas do início da temporada `season`: UEFA (campeões da Champions e da Europa League) e as nacionais. */
export function superFixtures(s: GameState, season: number, tables: Record<string, string[]>, ucl: string | null, uel: string | null, cupWinners: Record<string, string | null> = {}): Fixture[] {
  const out: Fixture[] = [];
  const sh = shiftMs(season);
  const rng = createRng(hashSeed('euro-super', season, s.createdAt));
  const tmpl = (c: EuroComp) => (EU_ROWS[c]?.[0] as Row | undefined)?.[2];
  const when = (c: EuroComp, dflt: number) => (tmpl(c) ?? dflt) + sh;
  if (ucl && uel && ucl !== uel) {
    const venues = Object.keys(CHAMPIONS_FINAL_VENUES);
    out.push(mkFix('super-uefa', `USC${String(season).slice(2)}`, 1, ucl, uel, when('super-uefa', mk(season, 8, 11, 16)), { stage: 'Final', venue: venues[rng.int(0, venues.length - 1)] }));
  }
  for (const lg of EURO_LEAGUES) {
    const sup = SUPER_OF[lg];
    if (sup === 'super-esp') continue; // a Supercopa da Espanha é montada com as copas (data/copas.ts, engine/copas.ts)
    const t = tables[lg];
    if (!t || t.length < 2) continue;
    const home = t[0];
    // campeão da liga x campeão da copa (se for o mesmo clube, o vice da liga)
    const guest = sup !== 'super-ita' && cupWinners[lg] && cupWinners[lg] !== home ? cupWinners[lg]! : t[1];
    out.push(mkFix(sup, `${EURO_DEFS[sup].code}${String(season).slice(2)}`, 1, home, guest, when(sup, mk(season, 8, 8, 16)), { stage: 'Final', ...(sup === 'super-eng' ? { venue: 'wembley' } : {}) }));
  }
  return out;
}

