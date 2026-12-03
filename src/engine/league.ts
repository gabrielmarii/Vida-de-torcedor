import { CLUBS, clubById, isRival } from '../data/clubs';
import { FIRST_M, LAST, NICK } from '../data/names';
import { createRng, hashSeed, poisson, type Rng } from './rng';
import { DAY, HOUR, MIN, mk, weekday } from './time';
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

/** Tabela de turno e returno (método do círculo) com datas no calendário. */
export function generateLeagueFixtures(season: number, seed: number): Fixture[] {
  const rng = createRng(hashSeed('liga', season, seed));
  const ids = shuffle(rng, CLUBS.map((c) => c.id));
  const n = ids.length;
  const rounds: [string, string][][] = [];
  const arr = [...ids];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    arr.splice(1, 0, arr.pop()!);
  }
  const all = [...rounds, ...rounds.map((p) => p.map(([a, b]) => [b, a] as [string, string]))];
  // primeira rodada: último sábado de janeiro
  let start = mk(season, 1, 25);
  while (weekday(start) !== 6) start += DAY;
  const breaks = new Set([10, 21, 22, 30]); // semanas sem rodada (Data FIFA)
  const slots = [
    [0, 16, 0], [0, 18, 30], [0, 21, 0], [1, 11, 0], [1, 16, 0], [1, 16, 0], [1, 18, 30], [1, 18, 30], [1, 20, 30], [2, 20, 0],
  ];
  const fixtures: Fixture[] = [];
  let week = 0;
  all.forEach((pairs, ri) => {
    while (breaks.has(week)) week++;
    const sat = start + week * 7 * DAY;
    const order = shuffle(rng, [...slots]);
    pairs.forEach(([home, away], i) => {
      const [dOff, h, m] = order[i];
      fixtures.push({
        id: `L${season}-${ri + 1}-${home}`,
        comp: 'brasileirao',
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
  for (const c of CLUBS) {
    strength[c.id] = c.strength + rng.int(-2, 2);
    squads[c.id] = generateSquad(c.id, strength[c.id], seed);
    coaches[c.id] = `${rng.pick(FIRST_M)} ${rng.pick(LAST)}`;
    presidents[c.id] = `${rng.pick(FIRST_M)} ${rng.pick(LAST)}`;
    board[c.id] = rng.int(55, 85);
  }
  const ranked = [...CLUBS].sort((a, b) => strength[b.id] - strength[a.id]).map((c) => c.id);
  let cupClubs = ranked.slice(0, 16);
  if (!cupClubs.includes(myClub)) cupClubs = [...cupClubs.slice(0, 15), myClub];
  return {
    season,
    fixtures: generateLeagueFixtures(season, seed),
    squads,
    coaches,
    presidents,
    strength,
    boardApproval: board,
    news: [],
    history: [],
    titles: {},
    cupClubs,
    seasonClosed: false,
  };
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
  if (f.comp === 'copa' && hg === ag) {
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

export function standings(L: LeagueState): StandingRow[] {
  const rows: Record<string, StandingRow> = {};
  for (const c of CLUBS) rows[c.id] = { clubId: c.id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] };
  const played = L.fixtures.filter((f) => f.comp === 'brasileirao' && f.played).sort((a, b) => a.kickoff - b.kickoff);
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
  const club = r.pick(CLUBS).id;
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

/** Fecha a temporada e gera a próxima. */
export function closeSeason(s: GameState, attended: number) {
  const L = s.league;
  const table = standings(L);
  const champion = table[0].clubId;
  const cup = cupChampion(L);
  const myIdx = table.findIndex((r) => r.clubId === s.character.clubId);
  L.history.unshift({ season: L.season, champion, cupChampion: cup, myClubPos: myIdx + 1, myClubPts: table[myIdx].pts, attended });
  (L.titles[champion] ??= []).push(`Brasileirão ${L.season}`);
  if (cup) (L.titles[cup] ??= []).push(`Copa ${L.season}`);
  addNews(s, champion, `${clubById(champion).name} é campeão brasileiro ${L.season}!`, `Com ${table[0].pts} pontos, o título ficou com o ${clubById(champion).name}.`, 'titulo');
  // envelhece elencos e renova
  const r = R(s);
  for (const c of CLUBS) {
    const squad = L.squads[c.id];
    for (const p of squad) {
      p.age += 1;
      p.goals = 0;
      p.overall = clamp(p.overall + (p.age < 24 ? r.int(0, 4) : p.age > 31 ? -r.int(1, 4) : r.int(-1, 2)), 40, 94);
    }
    const retired = squad.filter((p) => p.age >= 37);
    for (const p of retired) {
      squad.splice(squad.indexOf(p), 1, makePlayer(r, p.pos, L.strength[c.id], p.number, uid(s, 'pl'), true));
    }
    L.strength[c.id] = clamp(L.strength[c.id] * 0.85 + (clubById(c.id).strength + r.int(-4, 4)) * 0.15, 55, 92);
  }
  L.season += 1;
  L.fixtures = generateLeagueFixtures(L.season, s.createdAt);
  const ranked = [...CLUBS].sort((a, b) => L.strength[b.id] - L.strength[a.id]).map((c) => c.id);
  L.cupClubs = ranked.slice(0, 16);
  if (!L.cupClubs.includes(s.character.clubId)) L.cupClubs = [...L.cupClubs.slice(0, 15), s.character.clubId];
  L.seasonClosed = false;
}

export const nextFixtureOf = (L: LeagueState, clubId: string, now: number) =>
  L.fixtures.filter((f) => !f.played && (f.home === clubId || f.away === clubId) && f.kickoff + 2 * HOUR > now).sort((a, b) => a.kickoff - b.kickoff)[0] ?? null;

export const clubFixtures = (L: LeagueState, clubId: string) =>
  L.fixtures.filter((f) => f.home === clubId || f.away === clubId).sort((a, b) => a.kickoff - b.kickoff);
