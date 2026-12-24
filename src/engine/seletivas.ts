// Seletivas de seleções que atravessam temporadas: Eliminatórias Sul-Americanas (18 rodadas em 3 anos),
// Eliminatórias Europeias (fase de liga) e UEFA Nations League. Jogam nas Datas FIFA (comp 'selecoes', cup = id).
// A virada de ano apaga os jogos: a pontuação acumulada fica em SelState.base. Quem se classifica muda a lista da Copa do Mundo.
import { FIFA_WINDOWS, NATIONAL_STADIUM } from '../data/friendlies';
import { VENUES } from '../data/world';
import {
  BRA_M, CUPS, EDITIONS, NATION_CLUBS, SEL_IDS, isBrazilTeam, isSelId, nationId, nationInfo, nationLabel, type Edition, type SelId,
} from '../data/nations';
import { clubById } from '../data/clubs';
import { kickoffHour } from './friendlies';
import { addNews, koFixture, matchWinner, roundRobin, tieWinner, type StandingRow } from './league';
import { autoPickBrazil, ensureNationTeams, tvFor } from './nations';
import { createRng, hashSeed, type Rng } from './rng';
import { DAY, HOUR, mk, weekdayOnOrAfter } from './time';
import { venueOf } from './world';
import type { Fixture, GameState, LeagueState } from './types';
import { notify } from './util';

export interface SelState {
  /** ano da Copa do Mundo disputada (Eliminatórias) ou das finais (Nations League) */
  cycle: number;
  groups: Record<string, string[]>;
  /** pontuação das temporadas anteriores: [v, e, d, gp, gc] */
  base: Record<string, number[]>;
  /** temporada cujos jogos já foram montados */
  built?: number;
  /** Nations League: os 4 das finais */
  semis?: string[];
  /** Eliminatórias: classificados do grupo (códigos) */
  qualified?: string[];
  done?: boolean;
  /** última rodada com resumo do Brasil no jornal */
  told?: number;
}

const WC0 = 2030;
type Conf = 'CONMEBOL' | 'UEFA';
/** Seleções da casa já classificadas para a Copa; de 2038 em diante as sedes se alternam (laterEditions em data/nations.ts). */
const WC_HOSTS: Record<number, string[]> = { 2030: ['ESP', 'POR', 'MAR', 'URU', 'ARG', 'PAR'], 2034: ['KSA'] };
const wcHosts = (year: number) => WC_HOSTS[WC0 + ((year - WC0) % 8)] ?? [];
const CONFED: Partial<Record<SelId, Conf>> = { eliminatorias: 'CONMEBOL', 'elim-europa': 'UEFA' };
const codeOf = (id: string) => nationInfo(id)!.code;
export const menOf = (c: Conf) => NATION_CLUBS.filter((n) => !n.id.endsWith('-f') && nationInfo(n.id)!.confed === c).map((n) => n.id);
const strengthOf = (L: LeagueState, id: string) => L.strength[id] ?? clubById(id).strength;
const yearOf = (t: number) => new Date(t).getUTCFullYear();

/** Quartas de final reais da Nations League 2026/27 (sorteio da UEFA em 20/11/2026): [1º jogo em casa, 2º jogo em casa, dia de março da ida]. */
export const NL27_QF: [string, string, number][] = [['ESP', 'FRA', 25], ['NED', 'POR', 26], ['BEL', 'GER', 26], ['NOR', 'ENG', 27]];
/** Liga A de 2028: os que ficaram na elite em 2026/27, os 4 que subiram e mais 2 (a UEFA terá 18 por liga; as 2 últimas são simuladas). */
const NL_A = ['FRA', 'BEL', 'ITA', 'GER', 'NED', 'GRE', 'ENG', 'ESP', 'CRO', 'POR', 'NOR', 'DEN', 'AUT', 'NIR', 'SWE', 'SUI', 'SRB', 'HUN'];

// ---------- Calendário ----------

const windowDays = (year: number, id: string) => {
  const w = FIFA_WINDOWS.find((x) => x.id === id)!;
  const d = weekdayOnOrAfter(year, w.month, w.day, 5);
  return [d, d + 4 * DAY];
};
const AUTUMN = ['m-set', 'm-out', 'm-nov'];
const nextWC = (season: number) => { let w = WC0; while (w <= season) w += 4; return w; };

/** Ciclo em disputa na temporada (null = não há jogos nem tabela nova neste ano). */
export function cycleOf(id: SelId, season: number): number | null {
  if (id === 'nations-league') return season % 2 ? season : season + 1;
  const w = nextWC(season);
  if (id === 'eliminatorias') return w - season <= 3 ? w : null;
  return w - season === 1 ? w : null;
}

/** Dia de cada rodada do ciclo (rodada 1 = índice 0). */
export function roundDays(id: SelId, cycle: number): number[] {
  const plan: [number, string[]][] = id === 'eliminatorias'
    ? [[cycle - 3, AUTUMN], [cycle - 2, ['m-mar', ...AUTUMN]], [cycle - 1, ['m-mar', 'm-jun']]]
    : cycle === 2027 && id === 'nations-league' ? [] : [[cycle - 1, AUTUMN]];
  return plan.flatMap(([y, ws]) => ws.flatMap((w) => windowDays(y, w)));
}
const semiDay = (cycle: number) => weekdayOnOrAfter(cycle, 6, 8, 3);

// ---------- Grupos e tabela ----------

function drawGroups(L: LeagueState, rng: Rng, teams: string[], letters: string[]): Record<string, string[]> {
  const groups: Record<string, string[]> = Object.fromEntries(letters.map((g) => [g, []]));
  const ranked = [...teams].sort((a, b) => strengthOf(L, b) - strengthOf(L, a));
  for (let i = 0; i < ranked.length; i += letters.length) {
    const pot = ranked.slice(i, i + letters.length);
    for (const g of letters) groups[g].push(pot.splice(rng.int(0, pot.length - 1), 1)[0]);
  }
  return groups;
}

function makeGroups(s: GameState, id: SelId, cycle: number, rng: Rng): Record<string, string[]> {
  const L = s.league;
  if (id === 'eliminatorias') return { A: menOf('CONMEBOL') };
  if (id === 'elim-europa') return drawGroups(L, rng, menOf('UEFA'), ['A', 'B', 'C']);
  if (cycle === 2027) return {};
  const lg = (L.nlLeagues ??= { a: NL_A, b: menOf('UEFA').map(codeOf).filter((c) => !NL_A.includes(c)) });
  const ids = (list: string[]) => list.map((c) => nationId(c, 'm'));
  return { ...drawGroups(L, rng, ids(lg.a), ['A1', 'A2', 'A3']), ...drawGroups(L, rng, ids(lg.b), ['B1', 'B2', 'B3']) };
}

/** Rodadas de um grupo: Eliminatórias em ida e volta; Europa em 6 jogos por seleção. */
function roundsOf(s: GameState, id: SelId, cycle: number, g: string, teams: string[]): [string, string][][] {
  const rr = roundRobin(createRng(hashSeed('seletivas', id, cycle, g, s.createdAt)), teams);
  const back = (r: [string, string][]) => r.map(([a, b]) => [b, a] as [string, string]);
  if (id === 'eliminatorias') return [...rr, ...rr.map(back)];
  return id === 'elim-europa' ? rr.slice(0, 6) : [...rr, back(rr[0])];
}

const rank = (x: StandingRow, y: StandingRow) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || y.w - x.w;
const selGames = (L: LeagueState, id?: SelId) => L.fixtures.filter((f) => f.comp === 'selecoes' && (id ? f.cup === id : isSelId(f.cup)));

/** Classificação do grupo, somando as temporadas anteriores do ciclo. */
export function selTable(L: LeagueState, id: SelId, group: string, games = selGames(L, id)): StandingRow[] {
  const st = L.seletivas?.[id];
  const rows: Record<string, StandingRow> = {};
  for (const t of st?.groups[group] ?? []) {
    const [w, d, l, gf, ga] = st!.base[t] ?? [0, 0, 0, 0, 0];
    rows[t] = { clubId: t, p: w + d + l, w, d, l, gf, ga, pts: w * 3 + d, form: [] };
  }
  const add = (r: StandingRow, gf: number, ga: number) => {
    r.p++; r.gf += gf; r.ga += ga;
    if (gf > ga) { r.w++; r.pts += 3; r.form.push('V'); } else if (gf < ga) { r.l++; r.form.push('D'); } else { r.d++; r.pts++; r.form.push('E'); }
  };
  for (const f of games.filter((x) => x.played && !x.stage && rows[x.home] && rows[x.away]).sort((a, b) => a.kickoff - b.kickoff)) { add(rows[f.home], f.hg, f.ag); add(rows[f.away], f.ag, f.hg); }
  return Object.values(rows).map((r) => ({ ...r, form: r.form.slice(-5) })).sort(rank);
}

/** Vagas do grupo que levam à Copa: quantos primeiros se classificam hoje. */
export function selSlots(id: SelId, cycle: number): number {
  const c = CONFED[id];
  const ed = EDITIONS.find((e) => e.cup === 'copa-mundo' && e.year === cycle);
  return c && ed ? ed.teams.filter((t) => nationInfo(nationId(t, 'm'))!.confed === c).length : c === 'CONMEBOL' ? 7 : 16;
}
export const selHosts = (id: SelId, cycle: number) => wcHosts(cycle).filter((c) => nationInfo(nationId(c, 'm'))!.confed === CONFED[id]);

/** Quem estaria na Copa com a tabela de agora (anfitriões primeiro). */
export function qualifiedNow(L: LeagueState, id: SelId): string[] {
  const st = L.seletivas![id]!;
  const hosts = selHosts(id, st.cycle);
  const games = selGames(L, id);
  const order = Object.keys(st.groups).flatMap((g) => selTable(L, id, g, games).map((r, i) => ({ r, i })))
    .sort((a, b) => a.i - b.i || rank(a.r, b.r)).map((x) => codeOf(x.r.clubId));
  return [...hosts, ...order.filter((c) => !hosts.includes(c))].slice(0, selSlots(id, st.cycle));
}

/** Seleções da edição: na Copa do Mundo, entram os classificados pelas Eliminatórias do jogo. */
export function cupTeams(L: LeagueState, ed: Edition): string[] {
  const q = ed.cup === 'copa-mundo' ? L.worldQual?.[ed.year] : undefined;
  if (!q) return ed.teams;
  const left = { CONMEBOL: [...(q.CONMEBOL ?? [])], UEFA: [...(q.UEFA ?? [])] };
  return ed.teams.map((c) => left[nationInfo(nationId(c, 'm'))!.confed as Conf]?.shift() ?? c);
}

// ---------- Montagem ----------

/** Placar rápido para rodadas que já passaram quando o save entrou na competição. */
function quickResult(L: LeagueState, rng: Rng, st: SelState, home: string, away: string) {
  const diff = Math.max(-2.6, Math.min(2.6, (strengthOf(L, home) - strengthOf(L, away)) / 10));
  const goals = (m: number) => { let k = 0, p = rng.next(); const lim = Math.exp(-m); while (p > lim && k < 6) { k++; p *= rng.next(); } return k; };
  const hg = goals(Math.exp(0.35 + 0.19 * diff)), ag = goals(Math.exp(0.07 - 0.19 * diff));
  fold(st, home, hg, ag); fold(st, away, ag, hg);
}
function fold(st: SelState, id: string, gf: number, ga: number) {
  const b = (st.base[id] ??= [0, 0, 0, 0, 0]);
  b[gf > ga ? 0 : gf === ga ? 1 : 2]++; b[3] += gf; b[4] += ga;
}

function homeVenue(rng: Rng, home: string) {
  const own = NATIONAL_STADIUM[codeOf(home)]?.filter((v) => VENUES[v]);
  return own?.length ? rng.pick(own) : undefined;
}
const hourAt = (venue: string | undefined, home: string, second: boolean) =>
  venue ? kickoffHour(venue, second) : nationInfo(home)!.confed === 'CONMEBOL' ? (second ? 20 : 18) * HOUR : (second ? 16 : 13) * HOUR;

/** Tira amistosos (sem ingresso comprado) de quem agora joga nesta data: só em saves que já tinham as Datas FIFA montadas. */
function clearFriendlies(s: GameState, created: Fixture[]) {
  const L = s.league;
  if (L.friendliesYear !== L.season || !created.length) return;
  const by = new Map<string, number[]>();
  for (const f of created) for (const t of [f.home, f.away]) by.set(t, [...(by.get(t) ?? []), f.kickoff]);
  const held = new Set(s.tickets.map((t) => t.fixtureId));
  const gone = new Set(L.fixtures.filter((f) => f.comp === 'amistoso' && !f.played && !f.live && !held.has(f.id)
    && [f.home, f.away].some((t) => by.get(t)?.some((k) => Math.abs(k - f.kickoff) < 3 * DAY))).map((f) => f.id));
  if (!gone.size) return;
  L.fixtures = L.fixtures.filter((f) => !gone.has(f.id));
  if (s.tvPicks) s.tvPicks = s.tvPicks.filter((id) => !gone.has(id));
}

/** A TV marca só a próxima Data FIFA do Brasil (duas rodadas), para não encher a lista. */
function pickNext(s: GameState, games: Fixture[]) {
  autoPickBrazil(s, games.filter((f) => !f.played && (isBrazilTeam(f.home) || isBrazilTeam(f.away))).sort((a, b) => a.kickoff - b.kickoff).slice(0, 2));
}

function buildSeason(s: GameState, id: SelId, st: SelState, fresh: boolean) {
  const L = s.league;
  const days = roundDays(id, st.cycle);
  const rng = createRng(hashSeed('seletivas-jogos', id, st.cycle, L.season, s.createdAt));
  const created: Fixture[] = [];
  for (const [g, teams] of Object.entries(st.groups)) {
    const rounds = roundsOf(s, id, st.cycle, g, teams);
    rounds.forEach((pairs, r) => {
      const day = days[r];
      if (day <= s.now) { if (fresh) for (const [h, a] of pairs) quickResult(L, rng, st, h, a); return; }
      if (yearOf(day) !== L.season) return;
      pairs.forEach(([home, away], i) => {
        const venue = homeVenue(rng, home);
        created.push({
          id: `SEL-${id}-${st.cycle}-${g}-${r + 1}-${home}`, comp: 'selecoes', cup: id, group: g, round: r + 1, home, away, kickoff: day + hourAt(venue, home, i % 2 === 1),
          ...(venue ? { venue } : {}), played: false, hg: 0, ag: 0, events: [], broadcast: tvFor(home, away),
        });
      });
    });
  }
  L.fixtures.push(...created);
  if (id === 'eliminatorias') pickNext(s, created);
  st.built = L.season;
  return created;
}

/** Cria os ciclos da temporada e os jogos do ano (início do ano, save antigo). */
export function ensureSeletivas(s: GameState, only: SelId[] = SEL_IDS) {
  const L = s.league;
  for (const id of only) {
    const cycle = cycleOf(id, L.season);
    if (cycle == null) continue;
    let st = L.seletivas?.[id];
    if (st?.cycle === cycle && st.built === L.season) continue;
    ensureNationTeams(s);
    const fresh = st?.cycle !== cycle;
    if (!st || fresh) {
      const rng = createRng(hashSeed('seletivas-sorteio', id, cycle, s.createdAt));
      st = (L.seletivas ??= {})[id] = { cycle, groups: makeGroups(s, id, cycle, rng), base: {} };
      if (id === 'eliminatorias') addNews(s, null, `Vêm aí as Eliminatórias da Copa de ${cycle}`, `18 rodadas nas Datas FIFA, de setembro de ${cycle - 3} a junho de ${cycle - 1}. ${selSlots(id, cycle)} vagas para a América do Sul.`, 'geral');
      else if (Object.keys(st.groups).length) addNews(s, null, `Sorteio: ${CUPS[id].name}`, Object.entries(st.groups).slice(0, 3).map(([g, t]) => `Grupo ${g}: ${t.map((x) => clubById(x).short).join(', ')}`).join(' • '), 'geral');
    }
    const before = L.fixtures.length;
    buildSeason(s, id, st, fresh);
    if (id === 'nations-league') nlKnockout(s, st);
    clearFriendlies(s, L.fixtures.slice(before));
  }
}

// ---------- Mata-mata da Nations League ----------

function pickWinner(L: LeagueState, rng: Rng, a: string, b: string) {
  return rng.chance(Math.max(0.15, Math.min(0.85, 0.5 + (strengthOf(L, a) - strengthOf(L, b)) / 40))) ? a : b;
}

const NL_HOME: [string, string][] = [['ENG', 'wembley'], ['FRA', 'stade-de-france'], ['ESP', 'metropolitano'], ['POR', 'estadio-da-luz'], ['GER', 'allianz-arena'], ['ITA', 'olimpico'], ['NED', 'johan-cruyff-arena']];
const nlVenue = (semis: string[]) => (NL_HOME.find(([c]) => semis.includes(nationId(c, 'm'))) ?? NL_HOME[0])[1];

function nlKnockout(s: GameState, st: SelState, games = selGames(s.league, 'nations-league')) {
  const L = s.league;
  if (st.done || L.season !== st.cycle) return;
  const y = st.cycle;
  const tv = ['ESPN', 'Disney+'];
  const rng = createRng(hashSeed('nl-mata', y, s.createdAt));
  const qf = games.filter((f) => f.stage === 'Quartas');
  if (!st.semis && y === 2027) {
    if (!qf.length) {
      if (s.now < mk(y, 3, 24)) {
        NL27_QF.forEach(([a, b, day], i) => {
          const [A, B] = [nationId(a, 'm'), nationId(b, 'm')];
          const mkLeg = (leg: 1 | 2, h: string, w: string, d: number) => koFixture(s, 'selecoes', `SEL-nations-league-${y}-Q${i}-${leg}`, 'Quartas', 10 + leg, h, w, mk(y, 3, d) + 16 * HOUR,
            { cup: 'nations-league', leg, venue: homeVenue(rng, h), broadcast: tv });
          mkLeg(1, A, B, day); mkLeg(2, B, A, day + 3);
        });
        addNews(s, null, 'Nations League: quartas em março', NL27_QF.map(([a, b]) => `${a} x ${b}`).join(' • '), 'geral');
        return;
      }
      st.semis = NL27_QF.map(([a, b]) => pickWinner(L, rng, nationId(a, 'm'), nationId(b, 'm')));
    } else if (qf.every((f) => f.played)) {
      st.semis = qf.filter((f) => f.leg === 2).sort((a, b) => a.id.localeCompare(b.id)).map((f) => tieWinner(L, f)!);
      addNews(s, null, 'Nations League: definidos os 4 das finais', `${st.semis.map(nationLabel).join(', ')}. Finais em junho.`, 'geral');
    }
  }
  if (!st.semis) {
    // save que entrou no ano das finais: os 4 mais fortes da Liga A
    if (y === 2027) return;
    st.semis = Object.keys(st.groups).filter((g) => g[0] === 'A').map((g) => selTable(L, 'nations-league', g, games)[0].clubId);
    st.semis.push(bestSecond(L, games));
  }
  const day = semiDay(y);
  const venue = nlVenue(st.semis);
  const semis = games.filter((f) => f.stage === 'Semifinal').sort((a, b) => a.id.localeCompare(b.id));
  if (!semis.length) {
    if (s.now >= day) { st.done = true; return; }
    const [a, b, c, d] = st.semis;
    [[a, d], [b, c]].forEach(([h, w], i) => koFixture(s, 'selecoes', `SEL-nations-league-${y}-S${i}`, 'Semifinal', 13, h, w, day + i * DAY + 16 * HOUR, { cup: 'nations-league', venue, broadcast: tv }));
    return;
  }
  const fin = games.find((f) => f.stage === 'Final');
  if (!fin) {
    if (semis.some((f) => !f.played)) return;
    const w = semis.map((f) => matchWinner(f)!), l = semis.map((f, i) => (w[i] === f.home ? f.away : f.home));
    koFixture(s, 'selecoes', `SEL-nations-league-${y}-T`, 'Disputa do 3º lugar', 14, l[0], l[1], day + 4 * DAY + 10 * HOUR, { cup: 'nations-league', venue, broadcast: tv });
    koFixture(s, 'selecoes', `SEL-nations-league-${y}-F`, 'Final', 15, w[0], w[1], day + 4 * DAY + 16 * HOUR, { cup: 'nations-league', venue, broadcast: tv });
    addNews(s, null, `Nations League: ${nationLabel(w[0])} x ${nationLabel(w[1])} na final`, `Domingo, no ${venueOf({ home: '', venue }).stadium}.`, 'geral');
    return;
  }
  if (!fin.played) return;
  const champ = matchWinner(fin)!;
  st.done = true;
  (L.nationsHistory ??= []).unshift({ cup: 'nations-league', year: y, champion: champ, vice: champ === fin.home ? fin.away : fin.home, bra: null });
  (L.titles[champ] ??= []).push(`Nations League ${y}`);
  addNews(s, null, `${nationLabel(champ)} é campeão da Nations League`, `Título na final contra ${nationLabel(champ === fin.home ? fin.away : fin.home)}.`, 'titulo');
}

const bestSecond = (L: LeagueState, games: Fixture[]) =>
  ['A1', 'A2', 'A3'].map((g) => selTable(L, 'nations-league', g, games)[1]).sort(rank)[0].clubId;

/** Fim da fase de liga: finalistas, quem cai e quem sobe. */
function nlLeagueEnd(s: GameState, st: SelState, games: Fixture[]) {
  const L = s.league;
  const t = Object.fromEntries(Object.keys(st.groups).map((g) => [g, selTable(L, 'nations-league', g, games)]));
  st.semis = [...['A1', 'A2', 'A3'].map((g) => t[g][0]).sort(rank).map((r) => r.clubId), bestSecond(L, games)];
  const down = ['A1', 'A2', 'A3'].map((g) => codeOf(t[g][5].clubId));
  const up = ['B1', 'B2', 'B3'].map((g) => codeOf(t[g][0].clubId));
  const lg = L.nlLeagues!;
  L.nlLeagues = { a: [...lg.a.filter((c) => !down.includes(c)), ...up], b: [...lg.b.filter((c) => !up.includes(c)), ...down] };
  addNews(s, null, 'Nations League: definidos os 4 das finais', `${st.semis.map(nationLabel).join(', ')}. Sobem: ${up.join(', ')}. Caem: ${down.join(', ')}.`, 'geral');
}

// ---------- Avanço ----------

function elimEnd(s: GameState, id: SelId, st: SelState) {
  const L = s.league;
  const conf = CONFED[id]!;
  const q = qualifiedNow(L, id);
  st.qualified = q;
  st.done = true;
  ((L.worldQual ??= {})[st.cycle] ??= {})[conf] = q;
  addNews(s, null, `${CUPS[id].name}: classificados para a Copa de ${st.cycle}`, q.map((c) => nationLabel(nationId(c, 'm'))).join(', '), 'geral');
  if (id !== 'eliminatorias') return;
  const table = selTable(L, id, 'A');
  const pos = table.findIndex((r) => r.clubId === BRA_M) + 1;
  (L.nationsHistory ??= []).unshift({ cup: id, year: st.cycle, champion: table[0].clubId, vice: table[1].clubId, bra: `${pos}º lugar` });
  const ok = q.includes('BRA');
  s.needs.happiness = Math.max(0, Math.min(100, s.needs.happiness + (ok ? 6 : -15)));
  notify(s, ok ? `🇧🇷 Brasil na Copa de ${st.cycle}!` : `Brasil fora da Copa de ${st.cycle} 😭`, `Terminou as Eliminatórias em ${pos}º, com ${table[pos - 1].pts} pontos.`, ok ? 'sucesso' : 'perigo');
}

/** Fecha as fases quando os jogos do ano acabam (chamado todo dia). */
export function progressSeletivas(s: GameState) {
  const L = s.league;
  if (!L.seletivas) return;
  const all = selGames(L);
  for (const id of SEL_IDS) {
    const st = L.seletivas[id];
    if (!st || st.done || st.built !== L.season) continue;
    const games = all.filter((f) => f.cup === id);
    if (id === 'eliminatorias') braWindow(s, st, games);
    if (id === 'nations-league' && L.season === st.cycle) { nlKnockout(s, st, games); continue; }
    const days = roundDays(id, st.cycle);
    if (!days.length || yearOf(days[days.length - 1]) !== L.season || games.some((f) => !f.played)) continue;
    if (id === 'nations-league') { if (!st.semis) nlLeagueEnd(s, st, games); } else elimEnd(s, id, st);
  }
}

/** Depois de cada Data FIFA, diz como o Brasil ficou na tabela. */
function braWindow(s: GameState, st: SelState, games: Fixture[]) {
  const last = games.filter((f) => f.played).reduce((m, f) => Math.max(m, f.round), 0);
  if (!last || last % 2 || last === 18 || games.some((f) => f.round === last && !f.played)) return;
  if (st.told === last) return;
  st.told = last;
  pickNext(s, games);
  const t = selTable(s.league, 'eliminatorias', 'A', games);
  const pos = t.findIndex((r) => r.clubId === BRA_M);
  const inn = qualifiedNow(s.league, 'eliminatorias').includes('BRA');
  addNews(s, null, `Eliminatórias, rodada ${last}/18 • Copa de ${st.cycle}`, `Líder: ${nationLabel(t[0].clubId)}, ${t[0].pts} pontos. Brasil em ${pos + 1}º, com ${t[pos].pts}, ${inn ? 'dentro da zona de vaga' : 'fora da zona de vaga'}.`, 'geral');
  if (!inn) notify(s, '🇧🇷 Brasil fora da zona de vaga', `${pos + 1}º nas Eliminatórias depois de ${last} rodadas.`, 'perigo');
}

/** Virada de ano: guarda a pontuação da temporada (os jogos serão apagados). */
export function seletivasClose(s: GameState) {
  const L = s.league;
  for (const id of SEL_IDS) {
    const st = L.seletivas?.[id];
    if (!st) continue;
    for (const f of selGames(L, id)) if (f.played && !f.stage) { fold(st, f.home, f.hg, f.ag); fold(st, f.away, f.ag, f.hg); }
  }
}

/** Próximo jogo do Brasil nas Eliminatórias. */
export const nextBraElim = (L: LeagueState, now: number) =>
  selGames(L, 'eliminatorias').filter((f) => !f.played && f.kickoff > now && (isBrazilTeam(f.home) || isBrazilTeam(f.away))).sort((a, b) => a.kickoff - b.kickoff)[0];
