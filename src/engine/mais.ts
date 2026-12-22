// Mais campeonatos: Brasileirão Feminino, Libertadores Feminina, Brasileiro Sub-20, Liga Argentina
// (Apertura e Clausura) e Campeonato Uruguaio (Apertura, Clausura e final). Participantes reais,
// tabelas, datas e resultados SIMULADOS. Mesmo molde de engine/brasil.ts; o peso no calendário é
// pequeno (jogos enxutos: só gols no placar) para não pesar na virada do dia nem no save.

import { CLUBS, SUB20_SUFFIX, baseClubId, clubById, isRival } from '../data/clubs';
import { cityById } from '../data/cities';
import { LIGAS_DEFS } from '../data/ligasMundo';
import { ARG_IDS, FEM_A1, FEM_A2, FEM_LIB_BR_INITIAL, FEM_LIB_FOREIGN, FEM_LIB_HOSTS, FEM_SUFFIX, LIB_SUB20_FOREIGN, SUB17_SUFFIX, URU_IDS } from '../data/mais';
import { DAY, HOUR, MIN, mk, startOfDay, weekday } from './time';
import { createRng, hashSeed, type Rng } from './rng';
import { addNews, applyOutcome, koFixture, matchWinner, rollOutcome, roundRobin, standings, tieWinner } from './league';
import { bracketOrder, fitFree } from './brasil';
import { scanFilter } from './scan';
import type { Fixture, GameState, LeagueState, SquadPlayer } from './types';

/** Ligas do mundo (data/ligasMundo.ts): turno único, líder é o campeão. */
export const LIGA_IDS = ['colombia', 'chile', 'paraguai', 'mexico', 'mls', 'arabia', 'holanda', 'turquia', 'japao'] as const;
export type LigaComp = (typeof LIGA_IDS)[number];
export const isLiga = (c: string): c is LigaComp => (LIGA_IDS as readonly string[]).includes(c);

export const MAIS_IDS = ['fem-a1', 'fem-a2', 'fem-lib', 'sub20', 'copa-sub20', 'argentina', 'copa-arg', 'uruguai', 'copa-uru', 'sub17', 'lib-sub20', 'copa-fem', ...LIGA_IDS] as const;
export type MaisComp = (typeof MAIS_IDS)[number];
export const isMais = (c: string): c is MaisComp => (MAIS_IDS as readonly string[]).includes(c);

export interface MaisDef {
  id: MaisComp;
  name: string;
  short: string;
  full: string;
  emoji: string;
  code: string;
  rules: string;
  when: string;
  /** Torneios da competição (um por edição: Apertura e Clausura). */
  tags: string[];
}

/** Calendário simulado de cada liga: [mês, dia, dia da semana do 1º jogo, rodadas por semana]. */
const LIGA_CAL: Record<LigaComp, { start: [number, number, number]; when: string; tv: string[][]; slots: number[][] }> = {
  colombia: { start: [1, 31, 6], when: 'fevereiro a junho', tv: [['ESPN', 'Disney+'], ['ESPN']], slots: [[0, 20, 0], [1, 18, 0], [1, 20, 30], [2, 19, 30]] },
  chile: { start: [2, 7, 6], when: 'fevereiro a junho', tv: [['ESPN'], ['Disney+']], slots: [[0, 20, 0], [1, 16, 0], [1, 18, 30], [2, 21, 0]] },
  paraguai: { start: [2, 14, 6], when: 'fevereiro a junho', tv: [['ESPN'], ['Disney+']], slots: [[0, 18, 0], [1, 15, 30], [1, 20, 0], [2, 19, 0]] },
  mexico: { start: [1, 10, 5], when: 'janeiro a maio', tv: [['ESPN', 'Disney+'], ['ESPN']], slots: [[0, 21, 0], [1, 17, 0], [1, 19, 0], [2, 21, 0]] },
  mls: { start: [2, 21, 6], when: 'fevereiro a julho', tv: [['Disney+', 'ESPN'], ['Disney+']], slots: [[0, 21, 0], [1, 17, 0], [1, 22, 30], [0, 18, 30]] },
  arabia: { start: [8, 14, 5], when: 'agosto a dezembro', tv: [['CazéTV', 'YouTube'], ['YouTube']], slots: [[0, 15, 0], [0, 17, 45], [1, 15, 0], [1, 17, 45]] },
  holanda: { start: [8, 8, 6], when: 'agosto a dezembro', tv: [['ESPN', 'Disney+'], ['ESPN']], slots: [[0, 14, 30], [0, 16, 45], [1, 12, 15], [1, 14, 30]] },
  turquia: { start: [8, 8, 6], when: 'agosto a dezembro', tv: [['ESPN'], ['Disney+']], slots: [[0, 14, 0], [0, 17, 0], [1, 17, 0], [1, 20, 0]] },
  japao: { start: [2, 21, 6], when: 'fevereiro a junho', tv: [['DAZN'], ['DAZN', 'YouTube']], slots: [[0, 3, 0], [0, 5, 0], [1, 3, 0], [1, 6, 30]] },
};
const LIGA_MAIS_DEFS = Object.fromEntries(LIGAS_DEFS.map((l) => {
  const n = l.clubs.length;
  return [l.id, { id: l.id as LigaComp, name: l.name, short: l.short, full: l.name, emoji: l.flag, code: l.code, tags: [''],
    rules: `${n} clubes de ${l.country}, pontos corridos em turno único (${n - 1} rodadas). O líder ao fim das rodadas é o campeão. Clubes reais, tabela e resultados simulados.`, when: LIGA_CAL[l.id as LigaComp].when } satisfies MaisDef];
})) as Record<LigaComp, MaisDef>;

export const MAIS_DEFS: Record<MaisComp, MaisDef> = {
  ...LIGA_MAIS_DEFS,
  'fem-a1': { id: 'fem-a1', name: 'Brasileirão Feminino', short: 'Fem. A1', full: 'Campeonato Brasileiro de Futebol Feminino (A1)', emoji: '👩‍🦰', code: 'FA1', tags: [''],
    rules: '16 clubes, pontos corridos em turno único (15 rodadas). Os 8 primeiros fazem quartas, semifinal e final em ida e volta. Os 4 melhores vão à Libertadores Feminina do ano seguinte.', when: 'março a agosto' },
  'fem-lib': { id: 'fem-lib', name: 'Libertadores Feminina', short: 'Lib. Fem.', full: 'Copa Libertadores Feminina', emoji: '🏆', code: 'FLB', tags: [''],
    rules: '16 clubes em 4 grupos de 4 (turno único); os 2 primeiros de cada grupo vão às quartas. Quartas, semifinais e final em jogo único, tudo numa sede só que muda a cada ano.', when: 'outubro' },
  'fem-a2': { id: 'fem-a2', name: 'Brasileirão Feminino A2', short: 'Fem. A2', full: 'Campeonato Brasileiro de Futebol Feminino (A2)', emoji: '🥈', code: 'FA2', tags: [''],
    rules: '16 clubes, pontos corridos em turno único (15 rodadas), sem mata-mata. Os 2 primeiros sobem para a A1 e os 2 últimos da A1 descem para cá.', when: 'março a julho' },
  'copa-sub20': { id: 'copa-sub20', name: 'Copa do Brasil Sub-20', short: 'Copa Sub-20', full: 'Copa do Brasil Sub-20', emoji: '🧒', code: 'CS2', tags: [''],
    rules: '32 clubes das Séries A e B (equipes sub-20), mata-mata em jogo único: fase de 32, oitavas, quartas, semifinal e final.', when: 'junho a novembro' },
  'copa-arg': { id: 'copa-arg', name: 'Copa Argentina', short: 'Copa Arg.', full: 'Copa Argentina', emoji: '🏆', code: 'CAR', tags: [''],
    rules: 'Os 28 clubes da Liga em mata-mata de jogo único. Os 4 mais fortes entram direto nas oitavas; os outros 24 jogam a primeira fase. Semifinais e final em campo neutro.', when: 'março a dezembro' },
  'copa-uru': { id: 'copa-uru', name: 'Copa do Uruguai', short: 'Copa Uru.', full: 'Copa AUF Uruguay', emoji: '🏆', code: 'CUR', tags: [''],
    rules: '16 clubes em mata-mata de jogo único: oitavas, quartas, semifinal e final no Estádio Centenário.', when: 'março a outubro' },
  sub17: { id: 'sub17', name: 'Brasileiro Sub-17', short: 'Sub-17', full: 'Campeonato Brasileiro Sub-17', emoji: '👦', code: 'S17', tags: [''],
    rules: 'Os 20 clubes da Série A com equipes sub-17, pontos corridos em turno único (19 rodadas). Os 8 primeiros fazem quartas e semifinal em ida e volta e a final em jogo único. Aqui nascem os garotos de 15 e 16 anos.', when: 'maio a setembro' },
  'lib-sub20': { id: 'lib-sub20', name: 'Libertadores Sub-20', short: 'Lib. Sub-20', full: 'Copa Libertadores Sub-20', emoji: '🌱', code: 'LS2', tags: [''],
    rules: '16 clubes sub-20 em 4 grupos de 4 (turno único); os 2 primeiros de cada grupo vão às quartas. Quartas, semifinais e final em jogo único numa sede só. Os 4 brasileiros são os 4 primeiros do Brasileiro Sub-20 do ano anterior.', when: 'setembro' },
  'copa-fem': { id: 'copa-fem', name: 'Copa do Brasil Feminina', short: 'Copa Fem.', full: 'Copa do Brasil de Futebol Feminino', emoji: '🏆', code: 'CBF', tags: [''],
    rules: '32 clubes (as 16 da A1 e as 16 da A2) em mata-mata de jogo único: fase de 32, oitavas, quartas, semifinal e final. Empate no tempo normal vai aos pênaltis.', when: 'agosto a novembro' },
  sub20: { id: 'sub20', name: 'Brasileiro Sub-20', short: 'Sub-20', full: 'Campeonato Brasileiro de Aspirantes (Sub-20)', emoji: '🧒', code: 'S20', tags: [''],
    rules: 'Os 20 clubes da Série A com equipes sub-20, pontos corridos em turno único (19 rodadas). Os 8 primeiros fazem quartas, semifinal e final em ida e volta. Veja a joia da base antes de subir!', when: 'abril a outubro' },
  argentina: { id: 'argentina', name: 'Liga Argentina', short: 'Argentina', full: 'Liga Profesional de Fútbol (Argentina)', emoji: '🇦🇷', code: 'ARG', tags: ['Apertura', 'Clausura'],
    rules: '28 clubes em 2 zonas de 14 (turno único, clássicos na mesma zona). Os 8 primeiros de cada zona vão ao mata-mata em jogo único (oitavas a final, semifinais e final em campo neutro). Dois torneios por ano: Apertura e Clausura.', when: 'fevereiro a maio e agosto a novembro' },
  uruguai: { id: 'uruguai', name: 'Campeonato Uruguaio', short: 'Uruguai', full: 'Campeonato Uruguayo', emoji: '🇺🇾', code: 'URU', tags: ['Apertura', 'Clausura'],
    rules: '16 clubes, Apertura e Clausura em turno único (15 rodadas cada). Os campeões dos dois turnos decidem o título no Estádio Centenário (se for o mesmo clube, ele já é o campeão). Peñarol x Nacional sempre no Centenário.', when: 'fevereiro a dezembro' },
};

const LIGA_TV = Object.fromEntries(LIGA_IDS.map((l) => [l, LIGA_CAL[l].tv])) as Record<LigaComp, string[][]>;
const LIGA_SLOTS = Object.fromEntries(LIGA_IDS.map((l) => [l, LIGA_CAL[l].slots])) as Record<LigaComp, number[][]>;
const BROADCAST: Record<MaisComp, string[][]> = {
  ...LIGA_TV,
  'fem-a1': [['CazéTV'], ['SporTV'], ['CazéTV', 'SporTV']],
  'fem-lib': [['ESPN', 'Disney+'], ['CazéTV']],
  sub20: [['CazéTV'], ['SporTV']],
  'fem-a2': [['CazéTV'], ['YouTube']],
  'copa-sub20': [['CazéTV'], ['SporTV']],
  sub17: [['CazéTV'], ['YouTube']],
  'lib-sub20': [['ESPN', 'Disney+'], ['CazéTV']],
  'copa-fem': [['CazéTV'], ['SporTV'], ['YouTube']],
  'copa-arg': [['ESPN', 'Disney+'], ['ESPN']],
  'copa-uru': [['ESPN'], ['Disney+']],
  argentina: [['ESPN', 'Disney+'], ['ESPN']],
  uruguai: [['ESPN'], ['Disney+']],
};

// ---------- Utilidades ----------

const firstOn = (y: number, m: number, d: number, wd: number) => { let t = mk(y, m, d); while (weekday(t) !== wd) t += DAY; return t; };
const nextDow = (after: number, gapDays: number, dow: number) => { let t = startOfDay(after) + gapDays * DAY; while (weekday(t) !== dow) t += DAY; return t; };

const SLOTS: Record<MaisComp, number[][]> = {
  ...LIGA_SLOTS,
  'fem-a1': [[0, 16, 0], [1, 10, 0], [1, 15, 30], [0, 19, 0], [1, 18, 0], [0, 14, 0], [1, 12, 0], [2, 19, 30]],
  'fem-lib': [[0, 16, 0], [0, 19, 0]],
  sub20: [[0, 10, 0], [0, 15, 0], [1, 10, 0], [1, 15, 0]],
  'fem-a2': [[0, 15, 0], [1, 10, 0], [1, 15, 30], [0, 19, 0]],
  'copa-sub20': [[0, 15, 0]],
  sub17: [[0, 10, 0], [0, 15, 0], [1, 10, 0], [1, 14, 0]],
  'lib-sub20': [[0, 15, 0], [0, 18, 0]],
  'copa-fem': [[0, 19, 30]],
  'copa-arg': [[0, 20, 0]],
  'copa-uru': [[0, 20, 0]],
  argentina: [[0, 21, 0], [1, 16, 30], [1, 19, 0], [1, 21, 30], [2, 15, 30], [2, 18, 0], [2, 20, 30], [3, 20, 0], [0, 19, 0], [1, 14, 0]],
  uruguai: [[0, 16, 0], [0, 18, 30], [1, 15, 0], [1, 17, 30], [2, 20, 0], [1, 19, 30]],
};

const mkFix = (comp: MaisComp, id: string, round: number, home: string, away: string, kickoff: number, bc: string[], extra: Partial<Fixture> = {}): Fixture =>
  ({ id, comp, round, home, away, kickoff, played: false, hg: 0, ag: 0, events: [], broadcast: bc, ...extra }) as Fixture;

const pickBc = (comp: MaisComp, i: number) => BROADCAST[comp][i % BROADCAST[comp].length];

function leagueRounds(comp: MaisComp, season: number, seed: number, tag: string, zone: string | undefined, clubs: string[], start: number, group: string | undefined): Fixture[] {
  const def = MAIS_DEFS[comp];
  const rng = createRng(hashSeed(comp, tag, zone ?? 'u', season, seed));
  const out: Fixture[] = [];
  roundRobin(rng, clubs).forEach((pairs, ri) => {
    const base = start + ri * 7 * DAY;
    pairs.forEach(([home, away], i) => {
      const [d, h, m] = SLOTS[comp][(i + ri) % SLOTS[comp].length];
      out.push(mkFix(comp, `${def.code}${season}${tag.slice(0, 2)}${zone ?? ''}-${ri + 1}-${home}`, ri + 1, home, away, base + d * DAY + h * HOUR + m * MIN, pickBc(comp, i + ri), group ? { group } : {}));
    });
  });
  return out;
}

/** Participantes por competição e temporada. */
export interface MaisInput { a: string[]; b?: string[]; femQual?: string[]; femA1?: string[]; femA2?: string[]; subQual?: string[]; strength?: Record<string, number> }

const strOf = (st: Record<string, number> | undefined, id: string) => st?.[id] ?? clubById(id).strength;

/** Zonas da Liga Argentina: clássicos na mesma zona, zonas equilibradas por força. */
export function argZones(clubs: string[], seed: number, season: number, tag: string, st?: Record<string, number>): [string[], string[]] {
  const rng = createRng(hashSeed('arg-zonas', tag, season, seed));
  const parent = new Map(clubs.map((c) => [c, c]));
  const find = (x: string): string => { while (parent.get(x) !== x) x = parent.get(x)!; return x; };
  for (const a of clubs) for (const b of clubs) if (a < b && isRival(a, b)) parent.set(find(a), find(b));
  const groups = new Map<string, string[]>();
  for (const c of clubs) { const k = find(c); groups.set(k, [...(groups.get(k) ?? []), c]); }
  const list = [...groups.values()].sort((x, y) => y.reduce((s, c) => s + strOf(st, c), 0) / y.length - x.reduce((s, c) => s + strOf(st, c), 0) / x.length + (rng.next() - 0.5) * 4);
  const cap = Math.ceil(clubs.length / 2);
  const zones: [string[], string[]] = [[], []];
  for (const g of list) {
    const fits = [0, 1].filter((z) => zones[z].length + g.length <= cap);
    const z = fits.length ? (fits.length === 2 ? (zones[0].length <= zones[1].length ? 0 : 1) : fits[0]) : (zones[0].length <= zones[1].length ? 0 : 1);
    zones[z].push(...g);
  }
  return zones;
}

/** Sorteio dos 4 grupos da Libertadores Feminina: potes por força, brasileiras em grupos diferentes. */
function femLibGroups(clubs: string[], seed: number, season: number, salt = 'flib-grupos'): Record<string, string[]> {
  const rng = createRng(hashSeed(salt, season, seed));
  const sorted = [...clubs].sort((a, b) => clubById(b).strength - clubById(a).strength);
  const out: Record<string, string[]> = { A: [], B: [], C: [], D: [] };
  const letters = ['A', 'B', 'C', 'D'];
  for (let pot = 0; pot < 4; pot++) {
    const slice = sorted.slice(pot * 4, pot * 4 + 4);
    for (let i = slice.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [slice[i], slice[j]] = [slice[j], slice[i]]; }
    slice.forEach((c, i) => out[letters[i]].push(c));
  }
  return out;
}

export const femId = (id: string) => id + FEM_SUFFIX;
export const sub20Id = (id: string) => id + SUB20_SUFFIX;
export const sub17Id = (id: string) => id + SUB17_SUFFIX;
export const isFemId = (id: string) => id.endsWith(FEM_SUFFIX);

/** Clubes da Libertadores Feminina da temporada. */
export const femLibClubs = (qual?: string[]) => [...(qual?.length === 4 ? qual : FEM_LIB_BR_INITIAL), ...FEM_LIB_FOREIGN].map(femId);

/** Sede da Libertadores Feminina na temporada (rotativa). */
export const femLibHost = (season: number) => FEM_LIB_HOSTS[season % FEM_LIB_HOSTS.length];
/** Sede da Libertadores Sub-20 (rotativa, desencontrada da feminina). */
export const libSub20Host = (season: number) => FEM_LIB_HOSTS[(season + 2) % FEM_LIB_HOSTS.length];
/** Os 4 brasileiros da Libertadores Sub-20: 4 primeiros do Sub-20 do ano anterior (ou os 4 mais fortes). */
export function libSub20Clubs(inp: Pick<MaisInput, 'a' | 'subQual' | 'strength'>) {
  const br = inp.subQual?.length === 4 ? inp.subQual : [...inp.a].sort((x, y) => strOf(inp.strength, y) - strOf(inp.strength, x)).slice(0, 4);
  return [...br, ...LIB_SUB20_FOREIGN].map(sub20Id);
}

/** Calendário inicial da temporada das competições deste módulo (chamado por seasonFixtures). */
export function maisFixtures(season: number, seed: number, inp: MaisInput): Fixture[] {
  const out: Fixture[] = [];
  const st = inp.strength;
  // Brasileirão Feminino
  out.push(...leagueRounds('fem-a1', season, seed, '', undefined, (inp.femA1 ?? FEM_A1).map(femId), firstOn(season, 3, 7, 6), undefined));
  out.push(...leagueRounds('fem-a2', season, seed, '', undefined, (inp.femA2 ?? FEM_A2).map(femId), firstOn(season, 3, 14, 6), undefined));
  // Brasileiro Sub-20 (clubes da Série A)
  out.push(...leagueRounds('sub20', season, seed, '', undefined, inp.a.map(sub20Id), firstOn(season, 4, 11, 6), undefined));
  // Brasileiro Sub-17 (clubes da Série A)
  out.push(...leagueRounds('sub17', season, seed, '', undefined, inp.a.map(sub17Id), firstOn(season, 5, 2, 6), undefined));
  // Libertadores Sub-20: 4 grupos, sede única, em setembro
  {
    const lg = femLibGroups(libSub20Clubs({ a: inp.a, subQual: inp.subQual, strength: st }), seed, season, 'lsub-grupos');
    const lh = libSub20Host(season);
    const lr = createRng(hashSeed('lsub-jogos', season, seed));
    const ls = mk(season, 9, 5);
    let j = 0;
    const rr = Object.fromEntries(Object.entries(lg).map(([g, cl]) => [g, roundRobin(lr, cl)]));
    for (let md = 0; md < 3; md++) {
      for (const g of Object.keys(lg)) {
        (rr[g][md] ?? []).forEach(([home, away]) => {
          const day = ls + Math.floor(j / 2) * DAY;
          out.push(mkFix('lib-sub20', `LS2${season}${g}-${md + 1}-${home}`, md + 1, home, away, day + (j % 2 ? 18 * HOUR : 15 * HOUR), pickBc('lib-sub20', j), { group: g, venue: lh }));
          j++;
        });
      }
    }
  }
  // Libertadores Feminina: 4 grupos, sede única
  const groups = femLibGroups(femLibClubs(inp.femQual), seed, season);
  const host = femLibHost(season);
  const rng = createRng(hashSeed('flib-jogos', season, seed));
  const start = mk(season, 10, 4);
  let k = 0;
  const libRounds = Object.fromEntries(Object.entries(groups).map(([g, cl]) => [g, roundRobin(rng, cl)]));
  for (let md = 0; md < 3; md++) {
    for (const g of Object.keys(groups)) {
      const pairs = libRounds[g][md] ?? [];
      pairs.forEach(([home, away]) => {
        const day = start + Math.floor(k / 2) * DAY;
        out.push(mkFix('fem-lib', `FLB${season}${g}-${md + 1}-${home}`, md + 1, home, away, day + (k % 2 ? 19 * HOUR : 16 * HOUR), pickBc('fem-lib', k), { group: g, venue: host }));
        k++;
      });
    }
  }
  // Liga Argentina: Apertura e Clausura
  const arg = ARG_IDS;
  for (const [tag, y, m, d] of [['Apertura', season, 2, 6], ['Clausura', season, 7, 24]] as [string, number, number, number][]) {
    const zones = argZones(arg, seed, season, tag, st);
    zones.forEach((cl, zi) => out.push(...leagueRounds('argentina', season, seed, tag, 'AB'[zi], cl, firstOn(y, m, d, 5), `${tag} ${'AB'[zi]}`)));
  }
  // Campeonato Uruguaio: Apertura e Clausura
  for (const [tag, y, m, d] of [['Apertura', season, 2, 14], ['Clausura', season, 7, 25]] as [string, number, number, number][]) {
    const fx = leagueRounds('uruguai', season, seed, tag, undefined, URU_IDS, firstOn(y, m, d, 6), tag);
    // o clássico é sempre no Centenário
    for (const f of fx) if ((f.home === 'penarol' && f.away === 'nacional-uru') || (f.home === 'nacional-uru' && f.away === 'penarol')) f.venue = 'centenario';
    out.push(...fx);
  }
  // ligas do mundo
  for (const l of LIGAS_DEFS) {
    const [m, d, wd] = LIGA_CAL[l.id as LigaComp].start;
    out.push(...leagueRounds(l.id as LigaComp, season, seed, '', undefined, l.clubs, firstOn(season, m, d, wd), undefined));
  }
  out.push(...cupFirstStages(season, seed, inp));
  return out;
}

// ---------- Copas de jogo único (sem fase de pontos) ----------

const WED = 3;
/** Primeira quarta-feira a partir de y/m/d. */
const wedFrom = (y: number, m: number, d: number) => firstOn(y, m, d, WED);

/** Participantes das copas, em ordem de força (os melhores primeiro). */
function cupClubs(comp: MaisComp, inp: MaisInput): string[] {
  const st = inp.strength;
  const byStr = (ids: string[]) => [...ids].sort((x, y) => strOf(st, y) - strOf(st, x));
  if (comp === 'copa-arg') return byStr(ARG_IDS);
  if (comp === 'copa-uru') return byStr(URU_IDS);
  if (comp === 'copa-fem') return byStr([...(inp.femA1 ?? FEM_A1), ...(inp.femA2 ?? FEM_A2)].map(femId)).slice(0, 32);
  const br = [...inp.a, ...(inp.b ?? [])].map(sub20Id).filter((id) => !!clubById(id));
  return byStr(br).slice(0, 32);
}

/** Primeira fase das copas de jogo único (as fases seguintes nascem em progressMais). */
function cupFirstStages(season: number, seed: number, inp: MaisInput): Fixture[] {
  const out: Fixture[] = [];
  const spec: [MaisComp, string, number, number, number][] = [
    ['copa-arg', 'Primeira fase', 3, 18, 12], ['copa-uru', 'Oitavas de final', 3, 4, 8], ['copa-sub20', 'Fase de 32', 6, 10, 16], ['copa-fem', 'Fase de 32', 8, 5, 16],
  ];
  for (const [comp, stage, m, d, n] of spec) {
    const seeds = cupClubs(comp, inp);
    const play = comp === 'copa-arg' ? seeds.slice(4) : seeds;
    const rng = createRng(hashSeed(comp, 'copa', season, seed));
    const pow2 = (play.length & (play.length - 1)) === 0;
    const order = pow2 ? bracketOrder(play.length) : play.flatMap((_, i) => (i < play.length / 2 ? [i, play.length - 1 - i] : []));
    const day = wedFrom(season, m, d);
    for (let i = 0; i < n && i < play.length / 2; i++) {
      const a = play[order[2 * i]];
      const b = play[order[2 * i + 1]];
      const [home, away] = rng.next() < 0.5 ? [a, b] : [b, a];
      const slot = [[0, 20, 0], [0, 21, 30], [1, 19, 0], [1, 21, 30]][i % 4];
      out.push(mkFix(comp, `${MAIS_DEFS[comp].code}${season}-ko0-${i}-1`, 100, home, away, day + slot[0] * DAY + slot[1] * HOUR + slot[2] * MIN, pickBc(comp, i), { stage }));
    }
  }
  return out;
}

/** Primeira fase das copas: respeita o intervalo de 40h dos clubes nos jogos que já existem. */
export function fitCupStarts(existing: Fixture[], add: Fixture[]) {
  const pool = [...existing, ...add];
  for (const f of add.filter((x) => x.stage && (x.comp === 'copa-arg' || x.comp === 'copa-uru' || x.comp === 'copa-sub20' || x.comp === 'copa-fem')).sort((a, b) => a.kickoff - b.kickoff)) fitFree(pool, f, 12);
}

// ---------- Mata-mata ----------

interface Stage { name: string; legs: 1 | 2; key: string }
interface Tour {
  comp: MaisComp;
  tag: string;
  stages: Stage[];
  /** posições iniciais do mata-mata, na ordem de cabeças de chave; null = aguardando */
  seeds: (L: LeagueState) => string[] | null;
  /** primeiro dia de cada fase */
  next: (L: LeagueState, stageIdx: number, after: number) => number;
  venue?: (L: LeagueState, stage: string) => string | undefined;
  /** Copa de jogo único: a primeira fase já nasce com o calendário; não há tabela. */
  cup?: boolean;
  /** Quem entra direto na segunda fase (sem jogar a primeira). */
  byes?: (L: LeagueState) => string[];
}

const S = (name: string, legs: 1 | 2, key: string): Stage => ({ name, legs, key });
const topOf = (L: LeagueState, comp: MaisComp, group: string | undefined, n: number) => standings(L, comp, group).slice(0, n).map((r) => r.clubId);

/** Jogos do módulo: o calendário tem ~6 mil jogos, então os passos diários varrem só estes ~1 mil. */
const tourGames = (fx: Fixture[], comp: MaisComp, tag: string) => fx.filter((f) => f.comp === comp && (tag ? (f.group ?? '') === tag || (f.group ?? '').startsWith(`${tag} `) : true));

export function toursOf(L: LeagueState): Tour[] {
  const out: Tour[] = [];
  out.push({
    comp: 'fem-a1', tag: '', stages: [S('Quartas de final', 2, 'qf'), S('Semifinal', 2, 'sf'), S('Final', 2, 'fin')],
    seeds: (l) => topOf(l, 'fem-a1', undefined, 8),
    next: (_l, i, after) => nextDow(after, i === 0 ? 14 : i === 1 ? 21 : 14, 6),
  });
  out.push({
    comp: 'sub20', tag: '', stages: [S('Quartas de final', 2, 'qf'), S('Semifinal', 2, 'sf'), S('Final', 2, 'fin')],
    seeds: (l) => topOf(l, 'sub20', undefined, 8),
    next: (_l, i, after) => nextDow(after, i === 0 ? 7 : 7, 6),
  });
  out.push({
    comp: 'sub17', tag: '', stages: [S('Quartas de final', 2, 'qf'), S('Semifinal', 2, 'sf'), S('Final', 1, 'fin')],
    seeds: (l) => topOf(l, 'sub17', undefined, 8),
    next: (_l, _i, after) => nextDow(after, 7, 6),
  });
  out.push({
    comp: 'lib-sub20', tag: '', stages: [S('Quartas de final', 1, 'qf'), S('Semifinal', 1, 'sf'), S('Final', 1, 'fin')],
    seeds: (l) => {
      const g = (x: string, n: number) => topOf(l, 'lib-sub20', x, 2)[n];
      return [g('A', 0), g('B', 0), g('C', 0), g('D', 0), g('C', 1), g('D', 1), g('A', 1), g('B', 1)];
    },
    next: (_l, i, after) => startOfDay(after) + (i === 0 ? 2 : i === 1 ? 3 : 4) * DAY,
    venue: (l) => libSub20Host(l.season),
  });
  out.push({
    comp: 'fem-lib', tag: '', stages: [S('Quartas de final', 1, 'qf'), S('Semifinal', 1, 'sf'), S('Final', 1, 'fin')],
    seeds: (l) => {
      const g = (x: string, n: number) => topOf(l, 'fem-lib', x, 2)[n];
      return [g('A', 0), g('B', 0), g('C', 0), g('D', 0), g('C', 1), g('D', 1), g('A', 1), g('B', 1)];
    },
    next: (_l, i, after) => startOfDay(after) + (i === 0 ? 2 : i === 1 ? 3 : 4) * DAY,
    venue: (l) => femLibHost(l.season),
  });
  for (const tag of ['Apertura', 'Clausura']) {
    out.push({
      comp: 'argentina', tag, stages: [S('Oitavas de final', 1, 'oit'), S('Quartas de final', 1, 'qf'), S('Semifinal', 1, 'sf'), S('Final', 1, 'fin')],
      seeds: (l) => {
        const a = topOf(l, 'argentina', `${tag} A`, 8);
        const b = topOf(l, 'argentina', `${tag} B`, 8);
        return a.flatMap((x, i) => [x, b[i]]);
      },
      next: (_l, i, after) => nextDow(after, i === 0 ? 7 : 6, 5),
      venue: (_l, stage) => (stage === 'Semifinal' || stage === 'Final' ? 'madre-de-ciudades' : undefined),
    });
  }
  const cupStages = (names: string[]) => names.map((n, i) => S(n, 1, `s${i}`));
  out.push({
    comp: 'copa-arg', tag: '', cup: true, stages: cupStages(['Primeira fase', 'Oitavas de final', 'Quartas de final', 'Semifinal', 'Final']),
    seeds: () => null,
    byes: (l) => {
      const used = new Set(l.fixtures.filter((f) => f.comp === 'copa-arg' && f.stage === 'Primeira fase').flatMap((f) => [f.home, f.away]));
      return ARG_IDS.filter((id) => !used.has(id)).sort((x, y) => (l.strength[y] ?? clubById(y).strength) - (l.strength[x] ?? clubById(x).strength));
    },
    next: (_l, _i, after) => nextDow(after, 21, WED),
    venue: (_l, stage) => (stage === 'Semifinal' || stage === 'Final' ? 'madre-de-ciudades' : undefined),
  });
  out.push({
    comp: 'copa-uru', tag: '', cup: true, stages: cupStages(['Oitavas de final', 'Quartas de final', 'Semifinal', 'Final']),
    seeds: () => null, next: (_l, _i, after) => nextDow(after, 21, WED),
    venue: (_l, stage) => (stage === 'Final' ? 'centenario' : undefined),
  });
  out.push({
    comp: 'copa-sub20', tag: '', cup: true, stages: cupStages(['Fase de 32', 'Oitavas de final', 'Quartas de final', 'Semifinal', 'Final']),
    seeds: () => null, next: (_l, _i, after) => nextDow(after, 28, WED),
  });
  out.push({
    comp: 'copa-fem', tag: '', cup: true, stages: cupStages(['Fase de 32', 'Oitavas de final', 'Quartas de final', 'Semifinal', 'Final']),
    seeds: () => null, next: (_l, _i, after) => nextDow(after, 21, WED),
  });
  void L;
  return out;
}

const camp = (L: LeagueState, comp: MaisComp, club: string) => {
  let pts = 0; let gd = 0;
  for (const f of L.fixtures) {
    if (f.comp !== comp || f.stage || !f.played || (f.home !== club && f.away !== club)) continue;
    const mine = f.home === club ? f.hg : f.ag;
    const theirs = f.home === club ? f.ag : f.hg;
    pts += mine > theirs ? 3 : mine === theirs ? 1 : 0;
    gd += mine - theirs;
  }
  return pts * 1000 + gd;
};

const tieIndex = (id: string) => Number(id.split('-').slice(-2, -1)[0]) || 0;
const kos = (fx: Fixture[], t: Tour) => fx.filter((f) => f.comp === t.comp && f.stage && (t.tag ? f.group === t.tag : true));

function tieWinners(L: LeagueState, fx: Fixture[], t: Tour, stage: string): string[] | null {
  const games = kos(fx, t).filter((f) => f.stage === stage);
  if (!games.length || games.some((f) => !f.played)) return null;
  const two = games.some((f) => f.leg === 2);
  return games.filter((f) => (two ? f.leg === 2 : true)).sort((a, b) => tieIndex(a.id) - tieIndex(b.id)).map((f) => (two ? tieWinner(L, f) : matchWinner(f)) ?? f.home);
}

function addTie(s: GameState, t: Tour, st: Stage, i: number, a: string, b: string, day: number, round: number) {
  const L = s.league;
  const def = MAIS_DEFS[t.comp];
  const [best, worst] = camp(L, t.comp, a) >= camp(L, t.comp, b) ? [a, b] : [b, a];
  const venue = t.venue?.(L, st.name);
  const id = `${def.code}${L.season}${t.tag.slice(0, 2)}-${st.key}-${i}`;
  const bc = pickBc(t.comp, i);
  const extra: Partial<Fixture> = { broadcast: bc, ...(t.tag ? { group: t.tag } : {}), ...(venue ? { venue } : {}) };
  if (t.comp === 'fem-lib' || t.comp === 'lib-sub20') {
    // jogos na mesma sede: dois por dia (tarde e noite)
    koFixture(s, t.comp, `${id}-1`, st.name, round, best, worst, startOfDay(day) + Math.floor(i / 2) * DAY + (i % 2 ? 19 * HOUR : 16 * HOUR), extra);
    return;
  }
  const slot = [[0, 16, 0], [0, 18, 30], [1, 16, 0], [1, 11, 0]][i % 4];
  const t0 = startOfDay(day) + slot[0] * DAY + slot[1] * HOUR + slot[2] * MIN;
  if (st.legs === 1) {
    const f = koFixture(s, t.comp, `${id}-1`, st.name, round, best, worst, t0, extra);
    if (t.comp === 'argentina' || t.cup || t.comp === 'sub17') fitFree(L.fixtures, f, 6);
    return;
  }
  const l1 = koFixture(s, t.comp, `${id}-1`, st.name, round, worst, best, t0, { ...extra, leg: 1 });
  koFixture(s, t.comp, `${id}-2`, st.name, round + 1, best, worst, startOfDay(l1.kickoff) + 7 * DAY + slot[1] * HOUR + slot[2] * MIN, { ...extra, leg: 2 });
}

function progressTour(s: GameState, t: Tour, fx: Fixture[]) {
  const L = s.league;
  const games = t.cup ? [] : tourGames(fx, t.comp, t.tag).filter((f) => !f.stage);
  if (!t.cup && (!games.length || games.some((f) => !f.played))) return;
  const ko = kos(fx, t);
  if (t.cup && !ko.length) return;
  const def = MAIS_DEFS[t.comp];
  const label = `${def.name}${t.tag ? ` (${t.tag})` : ''}`;
  if (!ko.length) {
    const seeds = t.seeds(L);
    if (!seeds || seeds.length < 2) return;
    const order = bracketOrder(seeds.length);
    const day = t.next(L, 0, Math.max(...games.map((f) => f.kickoff)));
    for (let i = 0; i < seeds.length / 2; i++) addTie(s, t, t.stages[0], i, seeds[order[2 * i]], seeds[order[2 * i + 1]], day, 100);
    addNews(s, null, `${label}: definido o mata-mata`, `${t.stages[0].name}: ${Array.from({ length: seeds.length / 2 }, (_, i) => `${clubById(seeds[order[2 * i]]).short} x ${clubById(seeds[order[2 * i + 1]]).short}`).join(' • ')}.`, 'geral');
    return;
  }
  const last = [...t.stages].reverse().find((st) => ko.some((f) => f.stage === st.name));
  if (!last) return;
  const idx = t.stages.indexOf(last);
  if (idx === t.stages.length - 1) return;
  let winners = tieWinners(L, fx, t, last.name);
  if (!winners) return;
  if (idx === 0 && t.byes) {
    const b = t.byes(L);
    const mix: string[] = [];
    b.forEach((id, i) => mix.push(id, ...(winners![i] ? [winners![i]] : [])));
    winners = [...mix, ...winners.slice(b.length)];
  }
  const nextSt = t.stages[idx + 1];
  if (ko.some((f) => f.stage === nextSt.name)) return;
  const day = t.next(L, idx + 1, Math.max(...ko.map((f) => f.kickoff)));
  for (let i = 0; i < winners.length / 2; i++) addTie(s, t, nextSt, i, winners[2 * i], winners[2 * i + 1], day, 100 + 2 * (idx + 1));
  addNews(s, null, `${label}: ${nextSt.name}`, `Confrontos: ${Array.from({ length: winners.length / 2 }, (_, i) => `${clubById(winners[2 * i]).short} x ${clubById(winners[2 * i + 1]).short}`).join(' • ')}.`, 'geral');
}

// ---------- Final do Uruguaio ----------

/** Campeão de um torneio (Apertura/Clausura): primeiro colocado, quando todos os jogos já foram. */
export function uruTurnWinner(L: LeagueState, tag: string, fx: Fixture[] = L.fixtures): string | null {
  const g = fx.filter((f) => f.comp === 'uruguai' && !f.stage && f.group === tag);
  if (!g.length || g.some((f) => !f.played)) return null;
  return standings(L, 'uruguai', tag)[0]?.clubId ?? null;
}

function progressUru(s: GameState, fx: Fixture[]) {
  const L = s.league;
  if (fx.some((f) => f.comp === 'uruguai' && f.stage === 'Final')) return;
  const a = uruTurnWinner(L, 'Apertura', fx);
  const c = uruTurnWinner(L, 'Clausura', fx);
  if (!a || !c || a === c) return;
  const last = Math.max(...fx.filter((f) => f.comp === 'uruguai').map((f) => f.kickoff));
  const day = nextDow(last, 8, 0);
  const fin = koFixture(s, 'uruguai', `URU${L.season}-fin-0-1`, 'Final', 100, a, c, day + 16 * HOUR, { venue: 'centenario', group: 'Final', broadcast: pickBc('uruguai', 0) });
  fitFree(L.fixtures, fin, 8);
  addNews(s, null, `Campeonato Uruguaio: final entre ${clubById(a).name} e ${clubById(c).name}`, `${clubById(a).name} ganhou o Apertura e ${clubById(c).name} o Clausura. Decisão em jogo único no Centenário.`, 'geral');
}

/** Avança os mata-matas deste módulo (chamado todo dia por progressCompetitions). */
export function progressMais(s: GameState) {
  const L = s.league;
  // sem criar um proxy do immer por jogo do calendário (comp nunca muda)
  const fx = scanFilter(L.fixtures, (f) => isMais(f.comp), () => true);
  if (!fx.length) return;
  for (const t of toursOf(L)) progressTour(s, t, fx);
  progressUru(s, fx);
}

// ---------- Resultados ----------

/** Classificação final de uma liga do mundo (só quando todas as rodadas já foram jogadas). */
function ligaTable(L: LeagueState, comp: LigaComp): string[] | null {
  const g = L.fixtures.filter((f) => f.comp === comp);
  if (!g.length || g.some((f) => !f.played)) return null;
  return standings(L, comp).map((r) => r.clubId);
}

/** Campeão da edição (tag '' para as competições sem edições). */
export function maisChampion(L: LeagueState, comp: MaisComp, tag = ''): string | null {
  if (comp === 'uruguai') {
    const fin = L.fixtures.find((f) => f.comp === 'uruguai' && f.stage === 'Final');
    if (fin) return fin.played ? matchWinner(fin) : null;
    const a = uruTurnWinner(L, 'Apertura');
    const c = uruTurnWinner(L, 'Clausura');
    return a && c && a === c ? a : null;
  }
  if (isLiga(comp)) return ligaTable(L, comp)?.[0] ?? null;
  const f = L.fixtures.filter((x) => x.comp === comp && x.stage === 'Final' && (tag ? x.group === tag : true));
  if (!f.length || f.some((x) => !x.played)) return null;
  const dec = f.find((x) => x.leg === 2) ?? f[0];
  return f.some((x) => x.leg === 2) ? tieWinner(L, dec) : matchWinner(dec);
}

/** Vice-campeão da edição, se já houver final. */
export function maisRunnerUp(L: LeagueState, comp: MaisComp, tag = ''): string | null {
  if (isLiga(comp)) return ligaTable(L, comp)?.[1] ?? null;
  const champ = maisChampion(L, comp, tag);
  const f = L.fixtures.find((x) => x.comp === comp && x.stage === 'Final' && (tag ? x.group === tag : true));
  if (!champ || !f) return null;
  return f.home === champ ? f.away : f.home;
}

export interface MaisHist { season: number; comp: MaisComp; tag: string; champion: string; runnerUp?: string }

/** Fim da temporada: registra campeões e define os brasileiros da próxima Libertadores Feminina. */
export function closeMais(s: GameState) {
  const L = s.league;
  L.mais ??= { history: [] };
  for (const comp of MAIS_IDS) {
    for (const tag of MAIS_DEFS[comp].tags) {
      const champ = maisChampion(L, comp, tag);
      if (!champ) continue;
      const runnerUp = maisRunnerUp(L, comp, tag) ?? undefined;
      L.mais.history.unshift({ season: L.season, comp, tag, champion: champ, runnerUp });
      const label = `${MAIS_DEFS[comp].name}${tag ? ` (${tag})` : ''}`;
      addNews(s, baseClubId(champ), `${clubById(champ).name} é campeão: ${label}`, `Título da temporada ${L.season}.`, 'geral');
    }
  }
  if (L.mais.history.length > 80) L.mais.history.length = 80;
  const star = baseStars(L, s.character.clubId, 1)[0];
  if (star && star.goals >= 4) addNews(s, s.character.clubId, `Joia da base: ${star.name}`, `${star.name} marcou ${star.goals} gols pela equipe sub-20 do ${clubById(s.character.clubId).name} na temporada ${L.season}. A torcida já pede o garoto no profissional.`, 'geral');
  const table = L.fixtures.some((f) => f.comp === 'fem-a1' && f.played) ? standings(L, 'fem-a1') : [];
  const sub = L.fixtures.some((f) => f.comp === 'sub20' && f.played) ? standings(L, 'sub20') : [];
  if (sub.length >= 4) L.mais.subQual = sub.slice(0, 4).map((r) => baseClubId(r.clubId));
  if (table.length >= 4) L.mais.femQual = table.slice(0, 4).map((r) => baseClubId(r.clubId));
  // acesso e rebaixamento do futebol feminino: 2 sobem da A2, 2 caem da A1
  const t2 = L.fixtures.some((f) => f.comp === 'fem-a2' && f.played) ? standings(L, 'fem-a2') : [];
  const doneA1 = L.fixtures.filter((f) => f.comp === 'fem-a1' && !f.stage);
  const doneA2 = L.fixtures.filter((f) => f.comp === 'fem-a2');
  if (table.length >= 16 && t2.length >= 16 && doneA1.every((f) => f.played) && doneA2.every((f) => f.played)) {
    const down = table.slice(-2).map((r) => baseClubId(r.clubId));
    const up = t2.slice(0, 2).map((r) => baseClubId(r.clubId));
    const a1 = (L.mais.femA1 ?? FEM_A1).filter((c) => !down.includes(c)).concat(up);
    const a2 = (L.mais.femA2 ?? FEM_A2).filter((c) => !up.includes(c)).concat(down);
    L.mais.femA1 = a1;
    L.mais.femA2 = a2;
    addNews(s, up[0] ?? null, 'Feminino: acesso e rebaixamento', `Sobem para a A1: ${up.map((c) => clubById(c).name).join(' e ')}. Caem para a A2: ${down.map((c) => clubById(c).name).join(' e ')}.`, 'geral');
  }
}

export interface BaseStar { name: string; goals: number; games: number }

/** Revelações da base: artilheiros da equipe sub-20 do clube na temporada (Brasileiro, Copa Sub-20 e Copinha). */
export function baseStars(L: LeagueState, clubId: string, limit = 5): BaseStar[] {
  const id = sub20Id(clubId);
  const by: Record<string, BaseStar> = {};
  for (const f of L.fixtures) {
    if (!f.played || (f.comp !== 'sub20' && f.comp !== 'copa-sub20' && f.comp !== 'copinha' && f.comp !== 'sub17' && f.comp !== 'lib-sub20') || (f.home !== id && f.away !== id)) continue;
    const side = f.home === id ? 'home' : 'away';
    for (const e of f.events) {
      if (e.side !== side || (e.type !== 'gol' && e.type !== 'penalti')) continue;
      (by[e.player] ??= { name: e.player, goals: 0, games: 0 }).goals++;
    }
  }
  return Object.values(by).sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name)).slice(0, limit);
}

/** Competições deste módulo em que o clube (principal, feminino ou sub-20) joga. */
export function maisOfClub(L: LeagueState, clubId: string): MaisComp[] {
  const ids = new Set([clubId, femId(clubId), sub20Id(clubId), sub17Id(clubId)]);
  return MAIS_IDS.filter((c) => L.fixtures.some((f) => f.comp === c && (ids.has(f.home) || ids.has(f.away))));
}

/** Clubes de uma tabela deste módulo (grupo `group` quando há zonas/grupos/edições). */
export function maisClubsOf(L: LeagueState, comp: MaisComp, group?: string): string[] {
  const games = L.fixtures.filter((f) => f.comp === comp && !f.stage && (group ? f.group === group : true));
  return Array.from(new Set(games.flatMap((f) => [f.home, f.away])));
}

/** Grupos/zonas de uma competição deste módulo, na ordem da tela. */
export function maisGroups(L: LeagueState, comp: MaisComp): string[] {
  const set = new Set(L.fixtures.filter((f) => f.comp === comp && !f.stage && f.group).map((f) => f.group!));
  return [...set].sort();
}

// ---------- Elencos ----------

const FEM_FIRST_BR = ['Ana', 'Maria', 'Julia', 'Beatriz', 'Letícia', 'Bruna', 'Camila', 'Gabi', 'Fernanda', 'Larissa', 'Mariana', 'Rafaela', 'Tamires', 'Vitória', 'Yasmin', 'Isabela', 'Carol', 'Dani', 'Thaís', 'Paula', 'Duda', 'Luana', 'Kethlen', 'Jheniffer'];
const FEM_FIRST_ES = ['Valentina', 'Camila', 'Sofía', 'Antonella', 'Florencia', 'Agustina', 'Lucía', 'Martina', 'Daniela', 'Catalina', 'Josefa', 'Fernanda', 'Constanza', 'Paula', 'Natalia', 'Rocío'];
const LAST_BR = ['Silva', 'Souza', 'Oliveira', 'Santos', 'Lima', 'Costa', 'Pereira', 'Almeida', 'Ferreira', 'Rocha', 'Ribeiro', 'Barros', 'Martins', 'Gomes'];
const LAST_ES = ['González', 'Rodríguez', 'Fernández', 'López', 'Martínez', 'Pérez', 'Sánchez', 'Romero', 'Díaz', 'Torres', 'Álvarez', 'Ramírez'];

const femCache = new Map<string, SquadPlayer[]>();
/** Elenco feminino gerado na hora (não vai para o save). */
export function femSquad(clubId: string, season: number, strength: number): SquadPlayer[] {
  const key = `${clubId}-${season}`;
  const hit = femCache.get(key);
  if (hit) return hit;
  const rng: Rng = createRng(hashSeed(clubId, 'fem', season));
  const es = cityById(clubById(clubId).cityId).country !== 'Brasil';
  const out: SquadPlayer[] = [];
  const plan: [SquadPlayer['pos'], number][] = [['GOL', 3], ['ZAG', 4], ['LAT', 4], ['VOL', 4], ['MEI', 4], ['ATA', 5]];
  let n = 1;
  for (const [pos, q] of plan) {
    for (let i = 0; i < q; i++) {
      const overall = Math.max(40, Math.round(rng.normal(strength - 4, 5)));
      out.push({ id: `${key}-${n}`, name: `${rng.pick(es ? FEM_FIRST_ES : FEM_FIRST_BR)} ${rng.pick(es ? LAST_ES : LAST_BR)}`, pos, age: rng.int(18, 34), overall, value: 0.2, goals: 0, number: n++ });
    }
  }
  if (femCache.size > 200) femCache.clear();
  femCache.set(key, out);
  return out;
}

// ---------- Saves ----------

/** Força das equipes femininas e sub-20 (ficam em L.strength; os elencos são gerados na hora). */
export function seedMaisStrength(L: LeagueState, seed: number) {
  const rng = createRng(hashSeed('mais-forca', seed));
  const ids = [...FEM_A1, ...FEM_A2, ...FEM_LIB_FOREIGN].map(femId).concat(CLUBS.map((c) => sub20Id(c.id)), CLUBS.map((c) => sub17Id(c.id)), LIB_SUB20_FOREIGN.map(sub20Id));
  for (const id of ids) {
    if (L.strength[id] == null && clubById(id)) L.strength[id] = clubById(id).strength + rng.int(-2, 2);
  }
}

const NOT_PLAYED_SLACK = 2 * HOUR;

/** Saves antigos: cria o calendário deste módulo e resolve o que já passou sem notificar. */
export function ensureMais(s: GameState) {
  const L = s.league;
  if (!L.divisions) return;
  seedMaisStrength(L, s.createdAt);
  const have = new Set<string>();
  for (const f of L.fixtures) if (isMais(f.comp)) have.add(f.comp);
  const missing = MAIS_IDS.filter((c) => !have.has(c));
  if (!missing.length) return;
  const all = maisFixtures(L.season, s.createdAt, { a: L.divisions.a, b: L.divisions.b, femQual: L.mais?.femQual, femA1: L.mais?.femA1, femA2: L.mais?.femA2, subQual: L.mais?.subQual, strength: L.strength });
  const add = all.filter((f) => missing.includes(f.comp as MaisComp));
  fitCupStarts(L.fixtures, add);
  L.fixtures.push(...add);
  L.mais ??= { history: [] };
  for (let guard = 0; guard < 10; guard++) {
    const late = L.fixtures.filter((f) => !f.played && isMais(f.comp) && f.kickoff + NOT_PLAYED_SLACK < s.now);
    if (!late.length) break;
    for (const f of late.sort((x, y) => x.kickoff - y.kickoff)) applyOutcome(s, f, rollOutcome(s, f));
    progressMais(s);
  }
}

/** Rótulo curto de uma partida deste módulo (ex.: "Liga Argentina • Apertura A, rodada 3"). */
export function maisLabel(f: Fixture, short = false): string {
  const def = MAIS_DEFS[f.comp as MaisComp];
  const name = short ? def.short : def.name;
  if (f.stage) {
    const ed = f.group && f.group !== 'Final' ? `${f.group} ` : '';
    return `${name} • ${ed}${f.stage}${f.leg ? ` (${f.leg === 1 ? 'ida' : 'volta'})` : ''}`;
  }
  const grp = f.group ? (f.comp === 'fem-lib' || f.comp === 'lib-sub20' ? `${short ? 'Gr. ' : 'Grupo '}${f.group}, ` : `${f.group}, `) : '';
  return `${name} • ${grp}${short ? 'R' : grp ? 'rodada ' : 'Rodada '}${f.round}`;
}
