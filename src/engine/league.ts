import { ALL_CLUBS, CLUBS, SERIE_B_CLUBS, SERIE_C_POOL, clubById, isRival } from '../data/clubs';
import { ESTADUAIS } from '../data/competitions';
import { FIRST_M, LAST, NICK } from '../data/names';
import { createRng, hashSeed, poisson, type Rng } from './rng';
import { DAY, HOUR, MIN, mk, startOfDay, weekday } from './time';
import type { Fixture, FixtureOutcome, GameState, LeagueState, MatchEvent, SquadPlayer } from './types';
import { R, clamp, uid } from './util';

const POS_PLAN: [SquadPlayer['pos'], number][] = [['GOL', 3], ['ZAG', 4], ['LAT', 4], ['VOL', 3], ['MEI', 4], ['ATA', 5]];
const BROADCASTS = [['Globo', 'Premiere'], ['SporTV', 'Premiere'], ['CazéTV'], ['Amazon Prime Video'], ['Record', 'CazéTV'], ['Premiere']];
export const BROADCAST_KIND: Record<string, string> = { Globo: 'TV aberta', Record: 'TV aberta', SporTV: 'TV paga', Premiere: 'Pay-per-view', CazéTV: 'YouTube', 'Amazon Prime Video': 'streaming' };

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

export function generateSquad(clubId: string, strength: number, seed: number): SquadPlayer[] {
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

export const CUP_STAGES = [
  { stage: 'Oitavas de final', month: 4, day: 14 },
  { stage: 'Quartas de final', month: 6, day: 16 },
  { stage: 'Semifinal', month: 8, day: 18 },
  { stage: 'Final', month: 10, day: 20 },
];

function wednesdayNear(y: number, m: number, d: number) {
  let t = mk(y, m, d);
  while (weekday(t) !== 3) t += DAY;
  return t;
}

export function drawCupStage(s: GameState, stageIdx: number, clubs: string[]) {
  const r = R(s);
  const L = s.league;
  const st = CUP_STAGES[stageIdx];
  const pool = shuffle(r, [...clubs]);
  const date = wednesdayNear(L.season, st.month, st.day);
  for (let i = 0; i < pool.length; i += 2) {
    let [home, away] = [pool[i], pool[i + 1]];
    if (st.stage === 'Final' && L.strength[away] > L.strength[home]) [home, away] = [away, home];
    L.fixtures.push({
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
    });
  }
}

export function newLeague(seed: number, season: number, myClub: string): LeagueState {
  const rng = createRng(hashSeed('init', seed));
  const strength: Record<string, number> = {};
  const squads: Record<string, SquadPlayer[]> = {};
  const coaches: Record<string, string> = {};
  const presidents: Record<string, string> = {};
  const board: Record<string, number> = {};
  for (const c of ALL_CLUBS) {
    strength[c.id] = c.strength + rng.int(-2, 2);
    squads[c.id] = generateSquad(c.id, strength[c.id], seed);
    coaches[c.id] = `${rng.pick(FIRST_M)} ${rng.pick(LAST)}`;
    presidents[c.id] = `${rng.pick(FIRST_M)} ${rng.pick(LAST)}`;
    board[c.id] = rng.int(55, 85);
  }
  const divisions = { a: CLUBS.map((c) => c.id), b: SERIE_B_CLUBS.map((c) => c.id) };
  return {
    season,
    divisions,
    fixtures: seasonFixtures(season, seed, divisions),
    squads,
    coaches,
    presidents,
    strength,
    boardApproval: board,
    news: [],
    history: [],
    titles: {},
    cupClubs: cupClubsFor(strength, divisions, myClub),
    seasonClosed: false,
  };
}

/** Copa do Brasil: os 16 mais fortes das Séries A e B (o seu time sempre entra). */
export function cupClubsFor(strength: Record<string, number>, d: { a: string[]; b: string[] }, myClub: string) {
  const ranked = [...d.a, ...d.b].sort((x, y) => strength[y] - strength[x]);
  const cup = ranked.slice(0, 16);
  return cup.includes(myClub) ? cup : [...cup.slice(0, 15), myClub];
}

/** Todas as partidas já conhecidas da temporada: Séries A e B e estaduais. */
export function seasonFixtures(season: number, seed: number, d: { a: string[]; b: string[] }): Fixture[] {
  return [...generateLeagueFixtures(season, seed, d.a, 'brasileirao'), ...generateLeagueFixtures(season, seed, d.b, 'serie-b'), ...generateEstaduais(season, seed)];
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

export function generateEstaduais(season: number, seed: number): Fixture[] {
  const out: Fixture[] = [];
  for (const e of ESTADUAIS) {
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

/** Sorteia o resultado da partida sem aplicá-lo (usado também no jogo ao vivo). */
export function rollOutcome(s: GameState, f: Fixture): FixtureOutcome {
  const r = R(s);
  const L = s.league;
  const hs = L.strength[f.home];
  const as = L.strength[f.away];
  const diff = (hs - as) / 10;
  const neutralBoost = f.stage === 'Final' ? 0.05 : 0.17;
  let hg = poisson(r, Math.exp(0.18 + 0.2 * diff + neutralBoost));
  let ag = poisson(r, Math.exp(0.05 - 0.2 * diff));
  hg = Math.min(hg, 7);
  ag = Math.min(ag, 7);
  const events: MatchEvent[] = [];
  const scorers: string[] = [];
  const addGoals = (n: number, side: 'home' | 'away') => {
    const squad = L.squads[side === 'home' ? f.home : f.away];
    for (let i = 0; i < n; i++) {
      const p = scorer(r, squad);
      scorers.push(p.id);
      events.push({ minute: r.int(1, 94), type: r.chance(0.1) ? 'penalti' : 'gol', side, player: p.name });
    }
  };
  addGoals(hg, 'home');
  addGoals(ag, 'away');
  for (let i = 0; i < r.int(1, 6); i++) {
    const side = r.chance(0.5) ? 'home' : 'away';
    const squad = L.squads[side === 'home' ? f.home : f.away];
    events.push({ minute: r.int(5, 90), type: r.chance(0.08) ? 'vermelho' : 'amarelo', side, player: r.pick(squad).name });
  }
  events.sort((a, b) => a.minute - b.minute);
  const attendance = Math.round(clubById(f.home).capacity * (0.55 + r.next() * 0.43));
  let pens: [number, number] | undefined;
  if (needsPenalties(L, f, hg, ag)) {
    let ph = r.int(2, 5);
    let pa = r.int(2, 5);
    if (ph === pa) r.chance(0.5) ? ph++ : pa++;
    pens = [ph, pa];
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
  f.events = o.events;
  f.played = true;
  f.attendance = o.attendance;
  if (o.pens) f.pens = o.pens;
  // moral/forma: vitórias aumentam levemente a força
  const winner = matchWinner(f);
  if (winner) {
    L.strength[winner] = clamp(L.strength[winner] + 0.15, 50, 95);
    const loser = winner === f.home ? f.away : f.home;
    L.strength[loser] = clamp(L.strength[loser] - 0.1, 50, 95);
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
export function standings(L: LeagueState, comp: 'brasileirao' | 'serie-b' | 'estadual' = 'brasileirao', uf?: string): StandingRow[] {
  const d = divisionsOf(L);
  const clubs = comp === 'brasileirao' ? d.a : comp === 'serie-b' ? d.b : (ESTADUAIS.find((e) => e.uf === uf)?.clubs ?? []);
  const rows: Record<string, StandingRow> = {};
  for (const id of clubs) rows[id] = { clubId: id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] };
  const played = L.fixtures.filter((f) => f.comp === comp && !f.stage && f.played && (!uf || f.group === uf) && rows[f.home] && rows[f.away]).sort((a, b) => a.kickoff - b.kickoff);
  for (const f of played) {
    const h = rows[f.home];
    const a = rows[f.away];
    h.p++; a.p++;
    h.gf += f.hg; h.ga += f.ag; a.gf += f.ag; a.ga += f.hg;
    if (f.hg > f.ag) { h.w++; a.l++; h.pts += 3; h.form.push('V'); a.form.push('D'); }
    else if (f.hg < f.ag) { a.w++; h.l++; a.pts += 3; a.form.push('V'); h.form.push('D'); }
    else { h.d++; a.d++; h.pts++; a.pts++; h.form.push('E'); a.form.push('E'); }
  }
  return Object.values(rows)
    .map((r) => ({ ...r, form: r.form.slice(-5) }))
    .sort((x, y) => y.pts - x.pts || y.w - x.w || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf);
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
      if (i === 0) drawCupStage(s, 0, L.cupClubs);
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

export function dailyTransfers(s: GameState, inWindow: boolean) {
  const r = R(s);
  const L = s.league;
  if (!r.chance(inWindow ? 0.35 : 0.04)) return null;
  const d = divisionsOf(L);
  const club = r.pick([...d.a, ...d.b]);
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

function koFixture(s: GameState, comp: Fixture['comp'], id: string, stage: string, round: number, home: string, away: string, kickoff: number, extra: Partial<Fixture> = {}): Fixture {
  const f: Fixture = { id, comp, round, stage, home, away, kickoff, played: false, hg: 0, ag: 0, events: [], broadcast: R(s).pick(BROADCASTS), ...extra };
  s.league.fixtures.push(f);
  return f;
}

/** Próxima quarta-feira livre (sem jogo de copa) depois de `t`. */
function nextWednesday(L: LeagueState, t: number) {
  let d = startOfDay(t) + DAY;
  const busy = new Set(L.fixtures.filter((f) => f.comp === 'copa').map((f) => startOfDay(f.kickoff)));
  while (weekday(d) !== 3 || busy.has(d)) d += DAY;
  return d;
}

function progressEstaduais(s: GameState) {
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
      for (let i = 0; i < ko / 2; i++) koFixture(s, 'estadual', `E${L.season}-${e.uf}-ko0-${i}`, stages[0], 100, table[i], table[ko - 1 - i], date + (i % 2 ? 21 * HOUR + 30 * MIN : 19 * HOUR + 30 * MIN), { group: e.uf });
      addNews(s, null, `${label}: definido o mata-mata`, `Classificados: ${table.map((c) => clubById(c).name).join(', ')}.`, 'geral');
      continue;
    }
    const lastStage = done.filter((f) => f.stage === done[done.length - 1].stage);
    const idx = stages.indexOf(lastStage[0].stage!);
    if (idx === stages.length - 1) continue; // final já jogada
    // vencedores em ordem de campanha: o mais bem colocado manda o jogo
    const seed = standings(L, 'estadual', e.uf).map((r) => r.clubId);
    const winners = lastStage.map((f) => matchWinner(f)!).sort((x, y) => seed.indexOf(x) - seed.indexOf(y));
    for (let i = 0; i < winners.length / 2; i++) koFixture(s, 'estadual', `E${L.season}-${e.uf}-ko${idx + 1}-${i}`, stages[idx + 1], 101 + idx, winners[i], winners[winners.length - 1 - i], date + (i % 2 ? 19 * HOUR + 30 * MIN : 21 * HOUR + 30 * MIN), { group: e.uf });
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
  const name = f.comp === 'estadual' ? estadualName(f.group ?? '') : f.comp === 'serie-b' ? 'Série B' : f.comp === 'copa' ? (short ? 'Copa' : 'Copa do Brasil') : 'Brasileirão';
  const phase = f.stage ? `${f.stage}${f.leg ? ` (${f.leg === 1 ? 'ida' : 'volta'})` : ''}` : `${short ? 'R' : 'Rodada '}${f.round}`;
  return `${name} • ${phase}`;
}

export const compName = (f: Fixture) => compLabel(f).split(' • ')[0];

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
  const myTable = inA ? table : tableB;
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
  L.history.unshift({ season: L.season, champion, cupChampion: cup, myClubPos: myIdx + 1, myClubPts: myIdx >= 0 ? myTable[myIdx].pts : 0, attended, myDivision: inA ? 'A' : 'B', serieBChampion: tableB[0]?.clubId, relegated, promoted, estaduais });
  (L.titles[champion] ??= []).push(`Brasileirão ${L.season}`);
  if (tableB[0]) (L.titles[tableB[0].clubId] ??= []).push(`Série B ${L.season}`);
  if (cup) (L.titles[cup] ??= []).push(`Copa ${L.season}`);
  addNews(s, champion, `${clubById(champion).name} é campeão brasileiro ${L.season}!`, `Com ${table[0].pts} pontos, o título ficou com o ${clubById(champion).name}.`, 'titulo');
  addNews(s, null, `Rebaixados: ${relegated.map((c) => clubById(c).name).join(', ')}`, `Sobem para a Série A: ${promoted.map((c) => clubById(c).name).join(', ')}.`, 'geral');
  // Série C: os 4 últimos da B descem; sobem 4 clubes da C (sorteio pela força)
  const r = R(s);
  const pool = new Set([...SERIE_C_POOL, ...CLUBS.map((c) => c.id), ...SERIE_B_CLUBS.map((c) => c.id)]);
  const fromC: string[] = [];
  const candidates = [...pool].filter((id) => !downToC.includes(id) && !div.b.includes(id) && !div.a.includes(id));
  while (fromC.length < downToC.length && candidates.length) {
    candidates.sort((x, y) => L.strength[y] + r.int(-6, 6) - L.strength[x]);
    fromC.push(candidates.shift()!);
  }
  L.divisions = {
    a: [...div.a.filter((c) => !relegated.includes(c)), ...promoted],
    b: [...div.b.filter((c) => !promoted.includes(c) && !downToC.includes(c)), ...relegated, ...fromC],
  };
  // envelhece elencos e renova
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
    const bump = L.divisions.a.includes(id) && promoted.includes(id) ? 2 : relegated.includes(id) ? -2 : 0;
    L.strength[id] = clamp(L.strength[id] * 0.85 + (clubById(id).strength + bump + r.int(-4, 4)) * 0.15 + bump, 45, 92);
  }
  L.season += 1;
  L.fixtures = seasonFixtures(L.season, s.createdAt, L.divisions);
  L.cupClubs = cupClubsFor(L.strength, L.divisions, my);
  L.seasonClosed = false;
  return { relegated, promoted, champion, estaduais };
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
