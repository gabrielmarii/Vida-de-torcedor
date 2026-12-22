// Campeonatos brasileiros além das Séries A e B: Série C, Série D, Copa do
// Nordeste, Copa Verde e Copa São Paulo (Copinha). Participantes reais; tabelas,
// datas e resultados SIMULADOS no calendário aproximado da CBF/federações.

import { ALL_CLUBS, CLUBS, SERIE_B_CLUBS, SERIE_C_POOL, SUB20_SUFFIX, clubById } from '../data/clubs';
import { ESTADUAIS, estadualOf } from '../data/competitions';
import { REGIONAL_CLUBS } from '../data/brasilClubs';
import { DAY, HOUR, MIN, mk, startOfDay, weekday } from './time';
import { createRng, hashSeed } from './rng';
import { R } from './util';
import { addNews, applyOutcome, generateEstaduais, koFixture, matchWinner, progressEstaduais, rollOutcome, roundRobin, standings, tieWinner } from './league';
import type { Fixture, GameState, LeagueState, SquadPlayer } from './types';

export const REG_IDS = ['serie-c', 'serie-d', 'nordeste', 'verde', 'copinha'] as const;
export type RegComp = (typeof REG_IDS)[number];
export const isRegional = (c: string): c is RegComp => (REG_IDS as readonly string[]).includes(c);

export interface RegDef {
  id: RegComp;
  name: string;
  short: string;
  full: string;
  emoji: string;
  code: string;
  /** Resumo do regulamento (mostrado na tela). */
  rules: string;
  /** Quando acontece no calendário do jogo. */
  when: string;
}

export const REG_DEFS: Record<RegComp, RegDef> = {
  'serie-c': { id: 'serie-c', name: 'Série C', short: 'Série C', full: 'Campeonato Brasileiro Série C', emoji: '🇧🇷', code: 'SC3',
    rules: '20 clubes, pontos corridos em turno único (19 rodadas). Os 8 primeiros fazem quartas, semifinal e final em ida e volta. Os 4 semifinalistas sobem para a Série B; os 4 últimos caem para a Série D.', when: 'abril a outubro' },
  'serie-d': { id: 'serie-d', name: 'Série D', short: 'Série D', full: 'Campeonato Brasileiro Série D', emoji: '🇧🇷', code: 'SD4',
    rules: '64 clubes em 8 grupos de 8 (turno único). Os 4 primeiros de cada grupo vão ao mata-mata em ida e volta (fase de 32 até a final). Os 4 semifinalistas sobem para a Série C.', when: 'abril a outubro' },
  nordeste: { id: 'nordeste', name: 'Copa do Nordeste', short: 'Nordeste', full: 'Copa do Nordeste', emoji: '🏆', code: 'NE',
    rules: '16 clubes do Nordeste em 2 grupos de 8; cada um enfrenta os 8 do outro grupo. Os 4 melhores de cada grupo vão às quartas (jogo único); semifinal e final em ida e volta.', when: 'janeiro a maio' },
  verde: { id: 'verde', name: 'Copa Verde', short: 'Copa Verde', full: 'Copa Verde', emoji: '🏆', code: 'CV',
    rules: '16 clubes do Norte, Centro-Oeste e Espírito Santo em mata-mata de ida e volta, das oitavas à final.', when: 'fevereiro a junho' },
  copinha: { id: 'copinha', name: 'Copa São Paulo de Futebol Júnior', short: 'Copinha', full: 'Copa São Paulo de Futebol Júnior (Copinha)', emoji: '🏆', code: 'CP',
    rules: '64 equipes sub-20 em 16 grupos de 4 (turno único). Os 2 primeiros vão ao mata-mata em jogo único (pênaltis se empatar). Semifinais e final no Pacaembu, a final sempre em 25 de janeiro.', when: 'janeiro' },
};

/** Grupos por competição regional (letras). */
export const GROUPS: Partial<Record<RegComp, string[]>> = {
  'serie-d': 'ABCDEFGH'.split(''),
  nordeste: ['A', 'B'],
  copinha: 'ABCDEFGHIJKLMNOP'.split(''),
};

// ---------- Participantes ----------

export const SERIE_C_INITIAL = [...SERIE_C_POOL, 'volta-redonda', 'botafogo-pb', 'confianca', 'ypiranga-rs', 'brusque', 'floresta-ce', 'maringa', 'tombense', 'sampaio-correa', 'itabaiana-ec', 'inter-de-limeira', 'anapolis'];

/** Vagas da Série D por estado (campeões e melhores colocados dos estaduais). */
const D_QUOTA: Record<string, number> = { SP: 4, RJ: 4, MG: 4, RS: 4, PR: 2, SC: 2, BA: 3, PE: 2, CE: 3, GO: 3, PA: 3, AL: 2, MA: 2, MT: 2, MS: 2, PB: 3, PI: 3, RN: 3, SE: 2, DF: 2, ES: 2, AM: 2, AC: 1, AP: 1, RO: 1, RR: 1, TO: 1 };

const NE_UFS = ['BA', 'SE', 'AL', 'PE', 'PB', 'RN', 'CE', 'PI', 'MA'];
const VERDE_UFS = ['AC', 'AP', 'AM', 'PA', 'RO', 'RR', 'TO', 'MT', 'MS', 'DF', 'GO', 'ES'];

type Str = Record<string, number>;
const sOf = (st: Str | undefined, id: string) => st?.[id] ?? clubById(id).strength;
const byStrength = (st: Str | undefined) => (a: string, b: string) => sOf(st, b) - sOf(st, a) || a.localeCompare(b);
const inUfs = (id: string, ufs: string[]) => ufs.includes(estadualOf(id)?.uf ?? '');
const allEstadualClubs = () => ESTADUAIS.flatMap((e) => e.clubs);

export function serieDInitial(): string[] {
  const taken = new Set([...CLUBS.map((c) => c.id), ...SERIE_B_CLUBS.map((c) => c.id), ...SERIE_C_INITIAL]);
  const out: string[] = [];
  for (const e of ESTADUAIS) {
    const pool = e.clubs.filter((c) => !taken.has(c)).sort(byStrength(undefined));
    out.push(...pool.slice(0, D_QUOTA[e.uf] ?? 1));
  }
  // estado com menos clubes do que a cota: completa com os mais fortes que sobraram
  const rest = allEstadualClubs().filter((c) => !taken.has(c) && !out.includes(c)).sort(byStrength(undefined));
  while (out.length < 64 && rest.length) out.push(rest.shift()!);
  return out;
}

export interface BrDivs { a: string[]; b: string[]; c?: string[]; d?: string[] }

export function entrantsOf(comp: RegComp, d: BrDivs, st?: Str): string[] {
  const rank = byStrength(st);
  switch (comp) {
    case 'serie-c': return d.c ?? SERIE_C_INITIAL;
    case 'serie-d': return d.d ?? serieDInitial();
    case 'nordeste': return allEstadualClubs().filter((c) => inUfs(c, NE_UFS)).sort(rank).slice(0, 16);
    case 'verde': return allEstadualClubs().filter((c) => inUfs(c, VERDE_UFS)).sort(rank).slice(0, 16);
    case 'copinha': return allEstadualClubs().sort(rank).slice(0, 64).map((c) => c + SUB20_SUFFIX);
  }
}

// ---------- Calendário ----------

const BROADCAST: Record<RegComp, string[][]> = {
  'serie-c': [['CazéTV'], ['SporTV', 'Premiere'], ['Band'], ['CazéTV'], ['Premiere']],
  'serie-d': [['CazéTV'], ['Band'], ['CazéTV'], ['Premiere']],
  nordeste: [['SporTV', 'Premiere'], ['CazéTV'], ['Globo', 'Premiere'], ['SporTV']],
  verde: [['CazéTV'], ['SporTV'], ['Premiere']],
  copinha: [['Globo', 'SporTV'], ['CazéTV'], ['SporTV']],
};

const MIN_GAP = 40 * HOUR;

/** Acha o dia/horário mais perto do previsto em que nenhum dos dois clubes joga a menos de 40h de outra partida. */
export function fitFree(all: Fixture[], f: Fixture, maxDays = 40) {
  const busy = all.filter((x) => x !== f && (x.home === f.home || x.away === f.home || x.home === f.away || x.away === f.away));
  const free = (t: number) => busy.every((x) => Math.abs(x.kickoff - t) >= MIN_GAP);
  const base = startOfDay(f.kickoff);
  const hours = [f.kickoff - base, 19 * HOUR, 21 * HOUR + 30 * MIN, 16 * HOUR, 11 * HOUR];
  for (let k = 0; k <= maxDays; k++) {
    for (const sign of k === 0 ? [1] : [1, -1]) {
      const day = base + sign * k * DAY;
      if (sign < 0 && k > 3) continue;
      for (const h of hours) if (free(day + h)) { f.kickoff = day + h; return; }
    }
  }
}

const firstOn = (y: number, m: number, d: number, wd: number) => { let t = mk(y, m, d); while (weekday(t) !== wd) t += DAY; return t; };

function mkFixture(comp: RegComp, season: number, id: string, round: number, home: string, away: string, kickoff: number, bc: string, extra: Partial<Fixture> = {}): Fixture {
  void season;
  return { id, comp, round, home, away, kickoff, played: false, hg: 0, ag: 0, events: [], broadcast: [bc], ...extra } as Fixture;
}

const pickBc = (comp: RegComp, i: number) => BROADCAST[comp][i % BROADCAST[comp].length];
const withBc = (comp: RegComp, i: number, f: Fixture): Fixture => ({ ...f, broadcast: pickBc(comp, i) });

/** Sorteio dos grupos: potes por força, em "cobrinha". */
function drawGroups(comp: RegComp, clubs: string[], st: Str | undefined, seed: number, season: number): Record<string, string[]> {
  const letters = GROUPS[comp]!;
  const rng = createRng(hashSeed(comp, 'grupos', season, seed));
  const sorted = [...clubs].sort(byStrength(st));
  const out: Record<string, string[]> = Object.fromEntries(letters.map((l) => [l, [] as string[]]));
  const n = letters.length;
  for (let pot = 0; pot * n < sorted.length; pot++) {
    const slice = sorted.slice(pot * n, pot * n + n);
    for (let i = slice.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [slice[i], slice[j]] = [slice[j], slice[i]]; }
    slice.forEach((c, i) => out[letters[i]].push(c));
  }
  return out;
}

const SLOT_WEEKEND = [[0, 16, 0], [0, 19, 0], [1, 11, 0], [1, 16, 0], [1, 18, 30], [1, 15, 30], [0, 18, 0], [1, 20, 0]];

function leagueRounds(comp: 'serie-c' | 'serie-d', season: number, seed: number, clubs: string[], group: string | undefined, start: number): Fixture[] {
  const rng = createRng(hashSeed(comp, group ?? 'u', season, seed));
  const rounds = roundRobin(rng, clubs);
  const out: Fixture[] = [];
  rounds.forEach((pairs, ri) => {
    const sat = start + ri * 7 * DAY;
    pairs.forEach(([home, away], i) => {
      const [d, h, m] = SLOT_WEEKEND[(i + ri) % SLOT_WEEKEND.length];
      out.push(withBc(comp, i, mkFixture(comp, season, `${REG_DEFS[comp].code}${season}${group ?? ''}-${ri + 1}-${home}`, ri + 1, home, away, sat + d * DAY + h * HOUR + m * MIN, '', group ? { group } : {})));
    });
  });
  return out;
}

function groupGames(comp: 'nordeste' | 'copinha', season: number, seed: number, st: Str | undefined, clubs: string[]): Fixture[] {
  const out: Fixture[] = [];
  const groups = drawGroups(comp, clubs, st, seed, season);
  const rng = createRng(hashSeed(comp, 'jogos', season, seed));
  if (comp === 'nordeste') {
    // cada clube enfrenta os 8 do outro grupo (8 rodadas, quartas-feiras e quintas)
    const A = groups.A;
    const B = groups.B;
    const start = firstOn(season, 1, 20, 3);
    for (let r = 0; r < 8; r++) {
      A.forEach((a, i) => {
        const b = B[(i + r) % 8];
        const home = (i + r) % 2 === 0 ? a : b;
        const away = home === a ? b : a;
        const k = start + r * 7 * DAY + (i % 2 ? 1 * DAY : 0) + (i % 3 === 0 ? 21 * HOUR + 30 * MIN : 19 * HOUR);
        out.push(withBc('nordeste', i + r, mkFixture('nordeste', season, `NE${season}-${r + 1}-${home}`, r + 1, home, away, k, '', { group: i % 2 === 0 ? 'A' : 'B' })));
      });
    }
    // o grupo da partida é o do mandante/visitante que pertence a A ou B: já corrigido abaixo
    out.forEach((f) => { f.group = A.includes(f.home) ? 'A' : 'B'; });
    // grupos A/B só servem à tabela, e a tabela de cada grupo conta os jogos de seus clubes (inclusive contra o outro grupo)
    return out;
  }
  // Copinha: 3 rodadas por grupo (12, 14 e 16 de janeiro)
  const days = [mk(season, 1, 12), mk(season, 1, 14), mk(season, 1, 16)];
  const slots = [15 * HOUR + 30 * MIN, 18 * HOUR, 20 * HOUR, 21 * HOUR + 30 * MIN];
  for (const [g, clubsG] of Object.entries(groups)) {
    const rounds = roundRobin(rng, clubsG);
    rounds.forEach((pairs, ri) => {
      pairs.forEach(([home, away], i) => {
        const gi = 'ABCDEFGHIJKLMNOP'.indexOf(g);
        out.push(withBc('copinha', gi + i, mkFixture('copinha', season, `CP${season}${g}-${ri + 1}-${home}`, ri + 1, home, away, days[ri] + slots[(gi + i) % 4], '', { group: g })));
      });
    });
  }
  return out;
}

/** Fixtures iniciais da temporada para as competições regionais (chamado por seasonFixtures). */
export function brasilFixtures(season: number, seed: number, d: BrDivs, st?: Str): Fixture[] {
  const out: Fixture[] = [];
  // Série C: primeiro sábado depois de 10/04
  out.push(...leagueRounds('serie-c', season, seed, entrantsOf('serie-c', d, st), undefined, firstOn(season, 4, 10, 6)));
  // Série D: 8 grupos de 8, sábado depois de 17/04
  const gd = drawGroups('serie-d', entrantsOf('serie-d', d, st), st, seed, season);
  for (const [g, clubs] of Object.entries(gd)) out.push(...leagueRounds('serie-d', season, seed, clubs, g, firstOn(season, 4, 17, 6)));
  out.push(...groupGames('nordeste', season, seed, st, entrantsOf('nordeste', d, st)));
  out.push(...groupGames('copinha', season, seed, st, entrantsOf('copinha', d, st)));
  // Copa Verde: oitavas em ida e volta já no começo da temporada
  const verde = entrantsOf('verde', d, st).sort(byStrength(st));
  const order = bracketOrder(16);
  const ida = firstOn(season, 2, 3, 2);
  for (let i = 0; i < 8; i++) {
    const hi = verde[order[2 * i]];
    const lo = verde[order[2 * i + 1]];
    const [best, worst] = sOf(st, hi) >= sOf(st, lo) ? [hi, lo] : [lo, hi];
    const t = i % 2 ? 21 * HOUR + 30 * MIN : 19 * HOUR;
    out.push(withBc('verde', i, mkFixture('verde', season, `CV${season}-oit-${i}-1`, 1, worst, best, ida + (i % 3) * DAY + t, '', { stage: 'Oitavas de final', leg: 1 })));
    out.push(withBc('verde', i, mkFixture('verde', season, `CV${season}-oit-${i}-2`, 2, best, worst, ida + 7 * DAY + (i % 3) * DAY + t, '', { stage: 'Oitavas de final', leg: 2 })));
  }
  return out;
}

/** Ordem do chaveamento: posições vizinhas se enfrentam; 1º x 16º, 8º x 9º... */
export function bracketOrder(n: number): number[] {
  if (n === 2) return [0, 1];
  const prev = bracketOrder(n / 2);
  const out: number[] = [];
  for (const p of prev) out.push(p, n - 1 - p);
  return out;
}

// ---------- Mata-mata ----------

interface Stage { name: string; legs: 1 | 2; key: string }
interface KoSpec {
  comp: RegComp;
  stages: Stage[];
  /** primeira fase do mata-mata (para as que começam depois dos grupos) */
  seeds: (L: LeagueState) => string[] | null;
  /** primeiro dia de cada fase (a partir do fim da anterior) */
  next: (L: LeagueState, stageIdx: number, after: number) => number;
  venue?: (stage: string) => string | undefined;
}

const nextDow = (after: number, gapDays: number, dow: number) => { let t = startOfDay(after) + gapDays * DAY; while (weekday(t) !== dow) t += DAY; return t; };
const lastKick = (L: LeagueState, comp: RegComp) => L.fixtures.filter((f) => f.comp === comp).reduce((m, f) => Math.max(m, f.kickoff), 0);

function camp(L: LeagueState, comp: RegComp, club: string) {
  let pts = 0; let gd = 0;
  for (const f of L.fixtures) {
    if (f.comp !== comp || !f.played || (f.home !== club && f.away !== club)) continue;
    const mine = f.home === club ? f.hg : f.ag;
    const theirs = f.home === club ? f.ag : f.hg;
    pts += mine > theirs ? 3 : mine === theirs ? 1 : 0;
    gd += mine - theirs;
  }
  return pts * 1000 + gd;
}

const groupLetters = (comp: RegComp) => GROUPS[comp] ?? [];
const topOf = (L: LeagueState, comp: RegComp, g: string | undefined, n: number) => standings(L, comp as never, g).slice(0, n).map((r) => r.clubId);

const SPECS: KoSpec[] = [
  {
    comp: 'serie-c',
    stages: [{ name: 'Quartas de final', legs: 2, key: 'qf' }, { name: 'Semifinal', legs: 2, key: 'sf' }, { name: 'Final', legs: 2, key: 'fin' }],
    seeds: (L) => topOf(L, 'serie-c', undefined, 8),
    next: (_L, i, after) => nextDow(after, i === 0 ? 7 : 4, 6),
  },
  {
    comp: 'serie-d',
    stages: [{ name: 'Fase de 32', legs: 2, key: 'r32' }, { name: 'Oitavas de final', legs: 2, key: 'r16' }, { name: 'Quartas de final', legs: 2, key: 'qf' }, { name: 'Semifinal', legs: 2, key: 'sf' }, { name: 'Final', legs: 2, key: 'fin' }],
    seeds: (L) => {
      // 1º dos 8 grupos, depois 2º, 3º e 4º: por pontos
      const ranked: string[] = [];
      for (let pos = 0; pos < 4; pos++) {
        const part = groupLetters('serie-d').map((g) => standings(L, 'serie-d' as never, g)[pos]).sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf);
        ranked.push(...part.map((r) => r.clubId));
      }
      return ranked;
    },
    next: (_L, i, after) => nextDow(after, i === 0 ? 7 : 4, 6),
  },
  {
    comp: 'nordeste',
    stages: [{ name: 'Quartas de final', legs: 1, key: 'qf' }, { name: 'Semifinal', legs: 2, key: 'sf' }, { name: 'Final', legs: 2, key: 'fin' }],
    seeds: (L) => {
      const a = topOf(L, 'nordeste', 'A', 4);
      const b = topOf(L, 'nordeste', 'B', 4);
      return [a[0], b[0], a[1], b[1], a[2], b[2], a[3], b[3]];
    },
    next: (_L, i, after) => nextDow(after, i === 0 ? 7 : 6, 3),
  },
  {
    comp: 'verde',
    stages: [{ name: 'Oitavas de final', legs: 2, key: 'oit' }, { name: 'Quartas de final', legs: 2, key: 'qf' }, { name: 'Semifinal', legs: 2, key: 'sf' }, { name: 'Final', legs: 2, key: 'fin' }],
    seeds: () => null, // as oitavas já nascem no calendário
    next: (_L, i, after) => nextDow(after, i <= 1 ? 14 : 21, 2),
  },
  {
    comp: 'copinha',
    stages: [{ name: 'Fase de 32', legs: 1, key: 'r32' }, { name: 'Oitavas de final', legs: 1, key: 'r16' }, { name: 'Quartas de final', legs: 1, key: 'qf' }, { name: 'Semifinal', legs: 1, key: 'sf' }, { name: 'Final', legs: 1, key: 'fin' }],
    seeds: (L) => {
      const out: string[] = [];
      for (let pos = 0; pos < 2; pos++) {
        const part = groupLetters('copinha').map((g) => standings(L, 'copinha' as never, g)[pos]).sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf);
        out.push(...part.map((r) => r.clubId));
      }
      return out;
    },
    // 18, 20, 22, 23 e 25 de janeiro (a final é sempre no aniversário de São Paulo)
    next: (L, i) => mk(L.season, 1, [18, 20, 22, 23, 25][i]),
    venue: (stage) => (stage === 'Semifinal' || stage === 'Final' ? 'pacaembu' : undefined),
  },
];

const tieIndex = (id: string) => Number(id.split('-').slice(-2, -1)[0]) || 0;

function tieWinners(L: LeagueState, comp: RegComp, stage: string): string[] | null {
  const games = L.fixtures.filter((f) => f.comp === comp && f.stage === stage);
  if (!games.length || games.some((f) => !f.played)) return null;
  const two = games.some((f) => f.leg === 2);
  const deciders = games.filter((f) => (two ? f.leg === 2 : true)).sort((a, b) => tieIndex(a.id) - tieIndex(b.id));
  return deciders.map((f) => (two ? tieWinner(L, f) : matchWinner(f)) ?? f.home);
}

function addTie(s: GameState, spec: KoSpec, st: Stage, i: number, a: string, b: string, day: number, round: number, tag: string) {
  const L = s.league;
  const [best, worst] = camp(L, spec.comp, a) >= camp(L, spec.comp, b) ? [a, b] : [b, a];
  const slot = i % 2 ? 21 * HOUR + 30 * MIN : 19 * HOUR + (spec.comp === 'copinha' ? 30 * MIN : 0);
  const afternoon = spec.comp === 'serie-c' || spec.comp === 'serie-d' ? [16 * HOUR, 18 * HOUR + 30 * MIN, 16 * HOUR + 0, 11 * HOUR][i % 4] : slot;
  const venue = spec.venue?.(st.name);
  const id = `${REG_DEFS[spec.comp].code}${L.season}-${st.key}-${i}`;
  const bc = pickBc(spec.comp, i);
  if (st.legs === 1) {
    const f = koFixture(s, spec.comp as never, `${id}-1`, st.name, round, best, worst, day + (spec.comp === 'copinha' ? [15 * HOUR + 30 * MIN, 18 * HOUR, 20 * HOUR, 21 * HOUR + 30 * MIN][i % 4] : slot), { broadcast: bc, ...(venue ? { venue } : {}) });
    fitFree(L.fixtures, f, spec.comp === 'copinha' ? 0 : 6);
    return;
  }
  const l1 = koFixture(s, spec.comp as never, `${id}-1`, st.name, round, worst, best, day + afternoon, { leg: 1, broadcast: bc });
  fitFree(L.fixtures, l1);
  const l2 = koFixture(s, spec.comp as never, `${id}-2`, st.name, round + 1, best, worst, startOfDay(l1.kickoff) + 7 * DAY + afternoon, { leg: 2, broadcast: bc });
  fitFree(L.fixtures, l2);
  void tag;
}

function progressOne(s: GameState, spec: KoSpec) {
  const L = s.league;
  const games = L.fixtures.filter((f) => f.comp === spec.comp);
  if (!games.length) return;
  const phase = games.filter((f) => !f.stage);
  if (phase.some((f) => !f.played)) return;
  const ko = games.filter((f) => f.stage);
  const def = REG_DEFS[spec.comp];
  if (!ko.length) {
    const seeds = spec.seeds(L);
    if (!seeds || seeds.length < 2) return;
    const order = bracketOrder(seeds.length);
    // 8 de Quartas do Nordeste e demais: mesma regra, 1º x último, etc.
    const day = spec.next(L, 0, lastKick(L, spec.comp));
    const st = spec.stages[0];
    // chaveamento: posições vizinhas na ordem do chaveamento se enfrentam
    for (let i = 0; i < seeds.length / 2; i++) addTie(s, spec, st, i, seeds[order[2 * i]], seeds[order[2 * i + 1]], day + (spec.comp === 'copinha' ? 0 : 0), 100, 'ko');
    addNews(s, null, `${def.name}: definido o mata-mata`, `${st.name}: ${Array.from({ length: seeds.length / 2 }, (_, i) => `${clubById(seeds[order[2 * i]]).short} x ${clubById(seeds[order[2 * i + 1]]).short}`).join(' • ')}.`, 'geral');
    return;
  }
  const last = [...spec.stages].reverse().find((st) => ko.some((f) => f.stage === st.name));
  if (!last) return;
  const idx = spec.stages.indexOf(last);
  if (idx === spec.stages.length - 1) return;
  const winners = tieWinners(L, spec.comp, last.name);
  if (!winners) return;
  const nextSt = spec.stages[idx + 1];
  if (ko.some((f) => f.stage === nextSt.name)) return;
  const day = spec.next(L, idx + 1, lastKick(L, spec.comp));
  const round = 100 + 2 * (idx + 1);
  for (let i = 0; i < winners.length / 2; i++) addTie(s, spec, nextSt, i, winners[2 * i], winners[2 * i + 1], day, round, 'ko');
  addNews(s, null, `${def.name}: ${nextSt.name}`, winners.length >= 2 ? `Confrontos definidos: ${Array.from({ length: winners.length / 2 }, (_, i) => `${clubById(winners[2 * i]).short} x ${clubById(winners[2 * i + 1]).short}`).join(' • ')}.` : '', 'geral');
}

/** Avança os mata-matas das competições regionais (chamado todo dia por progressCompetitions). */
export function progressRegional(s: GameState) {
  for (const spec of SPECS) progressOne(s, spec);
}

// ---------- Resultados ----------

export const regChampion = (L: LeagueState, comp: RegComp): string | null => {
  const f = L.fixtures.filter((x) => x.comp === comp && x.stage === 'Final');
  if (!f.length || f.some((x) => !x.played)) return null;
  const dec = f.find((x) => x.leg === 2) ?? f[0];
  return f.some((x) => x.leg === 2) ? tieWinner(L, dec) : matchWinner(dec);
};

/** Clubes que chegaram à semifinal (sobem de divisão). */
export const regSemifinalists = (L: LeagueState, comp: RegComp): string[] =>
  Array.from(new Set(L.fixtures.filter((f) => f.comp === comp && f.stage === 'Semifinal').flatMap((f) => [f.home, f.away])));

/** Participantes da competição na temporada (para tabelas e filtros). */
export function regParticipants(L: LeagueState, comp: RegComp): string[] {
  return Array.from(new Set(L.fixtures.filter((f) => f.comp === comp && !f.stage).flatMap((f) => [f.home, f.away])));
}

/** Grupo de cada clube (Série D, Nordeste e Copinha). */
export function groupOfClub(L: LeagueState, comp: RegComp, clubId: string): string | undefined {
  return L.fixtures.find((f) => f.comp === comp && !f.stage && f.group && (f.home === clubId || f.away === clubId))?.group;
}

/** Elenco sub-20 da Copinha (gerado na hora, não vai para o save). */
const youthCache = new Map<string, SquadPlayer[]>();
export function youthSquad(clubId: string, season: number, strength: number): SquadPlayer[] {
  const key = `${clubId}-${season}`;
  const hit = youthCache.get(key);
  if (hit) return hit;
  const rng = createRng(hashSeed(clubId, 'sub20', season));
  void R;
  const out: SquadPlayer[] = [];
  const plan: [SquadPlayer['pos'], number][] = [['GOL', 2], ['ZAG', 3], ['LAT', 3], ['VOL', 3], ['MEI', 3], ['ATA', 4]];
  let n = 1;
  for (const [pos, q] of plan) {
    for (let i = 0; i < q; i++) {
      const overall = Math.max(40, Math.round(rng.normal(strength - 14, 4)));
      out.push({ id: `${key}-${n}`, name: `${rng.pick(['João', 'Pedro', 'Gabriel', 'Lucas', 'Matheus', 'Kauê', 'Enzo', 'Davi', 'Ryan', 'Guilherme', 'Arthur', 'Miguel'])} ${rng.pick(['Silva', 'Souza', 'Oliveira', 'Santos', 'Lima', 'Costa', 'Pereira', 'Almeida', 'Ferreira', 'Rocha', 'Ribeiro', 'Barros'])}`, pos, age: rng.int(16, 19), overall, value: 0.3, goals: 0, number: n++ });
    }
  }
  if (youthCache.size > 300) youthCache.clear();
  youthCache.set(key, out);
  return out;
}

export { REGIONAL_CLUBS, ALL_CLUBS };

/** Clubes de uma tabela regional (grupo `group` quando a competição tem grupos). */
export function regClubsOf(L: LeagueState, comp: RegComp, group?: string): string[] {
  const games = L.fixtures.filter((f) => f.comp === comp && !f.stage);
  if (comp === 'serie-c' || !group) return Array.from(new Set(games.flatMap((f) => [f.home, f.away])));
  if (comp === 'nordeste') {
    // cada jogo é de um grupo (o do mandante) contra o outro
    const out = new Set<string>();
    for (const f of games) { if (f.group === group) out.add(f.home); else out.add(f.away); }
    return [...out];
  }
  return Array.from(new Set(games.filter((f) => f.group === group).flatMap((f) => [f.home, f.away])));
}

/** Elenco para telas de qualquer jogo: o real do clube ou, na Copinha, o sub-20 gerado na hora. */
export function squadFor(L: LeagueState, clubId: string): import('./types').SquadPlayer[] {
  return L.squads[clubId] ?? youthSquad(clubId, L.season, L.strength[clubId] ?? Math.max(40, (L.strength[clubId.replace(/-(sub20|sub17)$/, '')] ?? clubById(clubId).strength) - 8));
}

/** Saves antigos: estaduais dos outros estados, Séries C e D, Nordeste, Verde e Copinha. */
export function ensureBrasil(s: GameState) {
  const L = s.league;
  if (!L.divisions) return;
  L.divisions.c ??= [...SERIE_C_INITIAL];
  L.divisions.d ??= serieDInitial();
  if (L.fixtures.some((f) => isRegional(f.comp))) return;
  const have = new Set(L.fixtures.filter((f) => f.comp === 'estadual').map((f) => f.group));
  const missing = ESTADUAIS.filter((e) => !have.has(e.uf)).map((e) => e.uf);
  if (missing.length) L.fixtures.push(...generateEstaduais(L.season, s.createdAt, missing));
  const add = brasilFixtures(L.season, s.createdAt, L.divisions, L.strength);
  for (const f of add.filter((x) => x.comp !== 'copinha').sort((a, b) => a.kickoff - b.kickoff)) fitFree([...L.fixtures, ...add], f);
  L.fixtures.push(...add);
  // o que já passou no calendário ganha resultado sem notificar
  for (let guard = 0; guard < 14; guard++) {
    const late = L.fixtures.filter((f) => !f.played && (isRegional(f.comp) || (f.comp === 'estadual' && missing.includes(f.group ?? ''))) && f.kickoff + 2 * HOUR < s.now);
    if (!late.length) break;
    for (const f of late.sort((a, b) => a.kickoff - b.kickoff)) applyOutcome(s, f, rollOutcome(s, f));
    progressEstaduais(s);
    progressRegional(s);
  }
}

/** Divisão nacional em que o clube joga agora (para a tabela e o rótulo da tela inicial). */
export function divisionInfo(L: LeagueState, clubId: string): { comp: 'brasileirao' | 'serie-b' | 'serie-c' | 'serie-d'; label: string; group?: string } {
  const d = L.divisions ?? { a: CLUBS.map((c) => c.id), b: SERIE_B_CLUBS.map((c) => c.id) } as { a: string[]; b: string[]; c?: string[]; d?: string[] };
  if (d.a.includes(clubId)) return { comp: 'brasileirao', label: 'Série A' };
  if (d.b.includes(clubId)) return { comp: 'serie-b', label: 'Série B' };
  if (d.c?.includes(clubId)) return { comp: 'serie-c', label: 'Série C' };
  if (d.d?.includes(clubId)) return { comp: 'serie-d', label: 'Série D', group: groupOfClub(L, 'serie-d', clubId) };
  return { comp: 'serie-b', label: 'Série B' };
}
