// Torneios de verão, supercopas e amistosos de Datas FIFA (comp 'amistoso'). Seu clube não joga: você assiste
// pela TV ou viaja ao estádio (aeroportos reais em data/cities.ts). Estrutura em data/friendlies.ts.
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { EDITIONS, BRA_F, BRA_M, NATION_CLUBS, nationId, nationInfo, type Edition } from '../data/nations';
import { FIFA_WINDOWS, NATIONAL_STADIUM, NEUTRAL_STADIUMS, TOURS, tourById, type TourDef } from '../data/friendlies';
import { VENUES } from '../data/world';
import { BRA_TV } from './nations';
import { addNews, koFixture } from './league';
import { createRng, hashSeed, type Rng } from './rng';
import { DAY, HOUR, MIN, mk, weekdayOnOrAfter } from './time';
import type { Fixture, GameState, LeagueState } from './types';

const TV_OTHER = ['SporTV', 'CazéTV'];
const ASIA_OCEANIA = ['Japão', 'Coreia do Sul', 'Austrália', 'Nova Zelândia', 'China'];

/** Nome do torneio/Data FIFA de um amistoso (group guarda o id). */
export function friendlyName(f: Pick<Fixture, 'group'>, short = false): string {
  const t = tourById(f.group);
  if (t) return short ? t.short : t.name;
  const w = FIFA_WINDOWS.find((x) => f.group?.startsWith(x.id));
  return w ? (short ? 'Data FIFA' : w.label) : 'Amistoso';
}

function pickWeighted(rng: Rng, L: LeagueState, pool: string[], exclude: string[] = []) {
  const list = pool.filter((c) => !exclude.includes(c));
  const w = list.map((c) => Math.max(1, (L.strength[c] ?? clubById(c).strength) - 60) ** 2);
  let x = rng.next() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) { x -= w[i]; if (x <= 0) return list[i]; }
  return list[list.length - 1];
}

function mkFix(s: GameState, f: Partial<Fixture> & Pick<Fixture, 'id' | 'home' | 'away' | 'kickoff'>): Fixture {
  const fx: Fixture = { comp: 'amistoso', round: 0, played: false, hg: 0, ag: 0, events: [], broadcast: TV_OTHER, ...f };
  s.league.fixtures.push(fx);
  return fx;
}

// ---------- Torneios de verão e supercopas ----------

function tourSetup(s: GameState, t: TourDef, year: number) {
  const L = s.league;
  if (t.parity === 'odd' && year % 2 === 0) return;
  if (t.parity === 'even' && year % 2 === 1) return;
  const rng = createRng(hashSeed('torneio', t.id, year, s.createdAt));
  const day = weekdayOnOrAfter(year, t.anchor[0], t.anchor[1], t.wd);
  const at = (d: number, hh = t.time[0], mm = t.time[1]) => d + hh * HOUR + mm * MIN;
  const base = { group: t.id, venue: t.venue, broadcast: t.tv };
  if (t.kind === 'single') {
    let home: string, away: string;
    if (t.host) { home = t.host; away = pickWeighted(rng, L, t.pool, [home]); }
    else { home = pickWeighted(rng, L, t.pool); away = pickWeighted(rng, L, t.pool, [home]); }
    if (at(day) <= s.now) return;
    mkFix(s, { ...base, id: `AMI${year}-${t.id}`, home, away, kickoff: at(day), ...(t.decisive ? { stage: 'Final' } : {}) });
    return;
  }
  // cup4: semifinais em dois dias seguidos; final e 3º lugar depois
  const field = [...(t.always ?? [])];
  while (field.length < 4) field.push(pickWeighted(rng, L, t.pool, field));
  for (let i = field.length - 1; i > 0; i--) { const j = rng.int(0, i); [field[i], field[j]] = [field[j], field[i]]; }
  const semis: [string, string][] = [[field[0], field[1]], [field[2], field[3]]];
  semis.forEach(([home, away], i) => {
    const k = at(day + i * DAY, i === 0 ? t.time[0] : t.time[0] + 2, t.time[1]);
    if (k > s.now) mkFix(s, { ...base, id: `AMI${year}-${t.id}-S${i + 1}`, home, away, kickoff: k, stage: 'Semifinal' });
  });
}

/** Final e disputa do 3º lugar assim que as duas semifinais terminam. */
function tourProgress(s: GameState) {
  const L = s.league;
  for (const t of TOURS.filter((x) => x.kind === 'cup4')) {
    const semis = L.fixtures.filter((f) => f.comp === 'amistoso' && f.group === t.id && f.stage === 'Semifinal');
    for (const year of new Set(semis.map((f) => new Date(f.kickoff).getUTCFullYear()))) {
      const yr = semis.filter((f) => new Date(f.kickoff).getUTCFullYear() === year);
      if (yr.length < 2 || yr.some((f) => !f.played)) continue;
      if (L.fixtures.some((f) => f.comp === 'amistoso' && f.group === t.id && f.stage === 'Final' && new Date(f.kickoff).getUTCFullYear() === year)) continue;
      const w = yr.map((f) => (f.hg > f.ag || (f.hg === f.ag && f.pens && f.pens[0] > f.pens[1]) ? f.home : f.away));
      const l = yr.map((f, i) => (w[i] === f.home ? f.away : f.home));
      const last = Math.max(...yr.map((f) => f.kickoff));
      const off = t.id === 'supercopa-espanha' ? 3 : t.id === 'supercopa-italia' ? 2 : 1;
      const fday = (Math.floor(last / DAY) + off) * DAY;
      const base = { group: t.id, venue: t.venue, broadcast: t.tv };
      if (t.id === 'audi-cup') koFixture(s, 'amistoso', `AMI${year}-${t.id}-3L`, 'Disputa do 3º lugar', 0, l[0], l[1], fday + 12 * HOUR + 30 * MIN, base);
      koFixture(s, 'amistoso', `AMI${year}-${t.id}-F`, 'Final', 0, w[0], w[1], fday + 16 * HOUR + 30 * MIN, base);
      addNews(s, null, `${t.name}: final definida`, `${clubById(w[0]).name} x ${clubById(w[1]).name}.`, 'geral');
    }
  }
}

// ---------- Datas FIFA ----------

const stadiumFor = (rng: Rng, code: string, avoid?: string) => {
  const own = NATIONAL_STADIUM[code]?.filter((v) => VENUES[v] && v !== avoid);
  return own?.length ? rng.pick(own) : null;
};

export function kickoffHour(venueId: string, second: boolean) {
  const country = cityById(VENUES[venueId].cityId).country;
  if (ASIA_OCEANIA.includes(country)) return second ? 8 * HOUR : 7 * HOUR;
  if (['Brasil', 'Argentina', 'Uruguai', 'Paraguai', 'Chile', 'Peru', 'Colômbia', 'México', 'Estados Unidos'].includes(country)) return second ? 21 * HOUR + 30 * MIN : 21 * HOUR;
  return second ? 16 * HOUR : 15 * HOUR + 45 * MIN;
}

const editionSpan = (ed: Edition) => {
  const lastKo = ed.ko[ed.ko.length - 1];
  return [mk(ed.year, ed.groupStart[0], ed.groupStart[1]) - 16 * DAY, mk(ed.year, lastKo.day[0], lastKo.day[1]) + 8 * DAY] as const;
};
const blockedByCup = (t: number) => EDITIONS.some((ed) => { const [a, b] = editionSpan(ed); return t >= a && t <= b; });

function windowSetup(s: GameState, w: (typeof FIFA_WINDOWS)[number], year: number) {
  const L = s.league;
  const day1 = weekdayOnOrAfter(year, w.month, w.day, 5);
  const day2 = day1 + 4 * DAY;
  if (blockedByCup(day1) || blockedByCup(day2)) return;
  const rng = createRng(hashSeed('data-fifa', w.id, year, s.createdAt));
  const bra = w.gender === 'm' ? BRA_M : BRA_F;
  const pool = NATION_CLUBS.filter((c) => (w.gender === 'f' ? c.id.endsWith('-f') : !c.id.endsWith('-f')) && c.id !== bra && (L.strength[c.id] ?? 0) >= (w.gender === 'm' ? 70 : 62)).map((c) => c.id);
  const code = (id: string) => nationInfo(id)!.code;
  // quem tem Eliminatórias, Nations League ou outra copa nesta Data FIFA não faz amistoso
  const busy = new Set(L.fixtures.filter((f) => f.comp === 'selecoes' && f.kickoff > day1 - 3 * DAY && f.kickoff < day2 + 4 * DAY).flatMap((f) => [f.home, f.away]));
  const used = new Set<string>([bra, ...busy]);
  const take = (exclude: string[] = []) => { const p = pickWeighted(rng, L, pool.filter((x) => !used.has(x)), exclude); used.add(p); return p; };
  const games: { home: string; away: string; day: number; n: number }[] = [];
  // Brasil: duas partidas (uma por data), contra adversários diferentes
  if (!busy.has(bra)) [day1, day2].forEach((d, i) => {
    const opp = take();
    const brazilHome = rng.chance(0.4);
    games.push({ home: brazilHome ? bra : opp, away: brazilHome ? opp : bra, day: d, n: i });
  });
  // demais jogos das Datas FIFA: três por data entre as seleções mais fortes
  [day1, day2].forEach((d, i) => {
    for (let k = 0; k < 3; k++) {
      if (pool.filter((x) => !used.has(x)).length < 2) break;
      const a = take(); const b = take([a]);
      games.push({ home: a, away: b, day: d, n: i });
    }
  });
  games.forEach((g, idx) => {
    // estádio: o da seleção da casa, senão campo neutro (os EUA recebem muitos amistosos)
    const own = stadiumFor(rng, code(g.home));
    const venue = own ?? rng.pick(NEUTRAL_STADIUMS);
    const kickoff = g.day + kickoffHour(venue, g.n === 1) + (idx % 3) * 0;
    if (kickoff <= s.now) return;
    const isBra = g.home === bra || g.away === bra;
    mkFix(s, { id: `AMI${year}-${w.id}-${idx}`, group: w.id, home: g.home, away: g.away, kickoff, venue, broadcast: isBra ? BRA_TV : TV_OTHER });
  });
}

// ---------- Montagem e avanço ----------

/** Monta os torneios e Datas FIFA da temporada (início do ano, virada de temporada ou save antigo). */
export function friendliesSetup(s: GameState) {
  const L = s.league;
  L.fixtures = L.fixtures.filter((f) => f.comp !== 'amistoso' || f.played);
  for (const t of TOURS) tourSetup(s, t, L.season);
  for (const w of FIFA_WINDOWS) windowSetup(s, w, L.season);
  L.friendliesYear = L.season;
}

export function ensureFriendlies(s: GameState) {
  if (s.focus || s.league.friendliesYear === s.league.season) return;
  // as seleções precisam ter força/elenco criados antes
  if (!s.league.nationsInit || s.league.strength[BRA_M] == null) return;
  friendliesSetup(s);
}

export const progressFriendlies = (s: GameState) => { ensureFriendlies(s); tourProgress(s); };

/** Id de seleção a partir do código (útil nos testes). */
export const friendlyNation = nationId;
