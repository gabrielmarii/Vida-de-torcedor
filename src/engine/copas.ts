// Copas nacionais da Europa (FA Cup, Copa do Rei, Coppa Italia, DFB-Pokal, Copa da França, Taça de Portugal) e Supercopa
// da Espanha. Formato, fases, datas e sedes das finais: data/copas.ts. Em 2026/27 os cruzamentos já sorteados na vida real
// (e os resultados já jogados) vêm de data/copasSeason.ts; as fases seguintes são sorteadas pelo jogo no dia em que a
// anterior termina. Nas temporadas seguintes o calendário oficial se repete deslocado em semanas inteiras.

import { clubById } from '../data/clubs';
import { CUP_SPECS, SUPERCOPA_ESP_2027, TACA_NEUTRAL, type CupSpec, type CupStage } from '../data/copas';
import { CUP_GUESTS } from '../data/copasClubs';
import { COPA_REAL } from '../data/copasSeason';
import { EURO_CUPS, EURO_DEFS, type EuroCupId } from '../data/euro';
import { EU_SEASON } from '../data/euroSeason';
import { addNews, tieWinner } from './league';
import { cetToGame, euDst, mkFix, shiftMs } from './euro';
import { createRng, hashSeed, type Rng } from './rng';
import { HOUR, MIN, mk, startOfDay } from './time';
import type { Fixture, GameState, LeagueState } from './types';

type Day = [number, number, number];
type Real = [string, string, string, string, number, number, number, number];

/** Hora local do país -> relógio do jogo (Brasília, UTC-3). */
const toGame = (tz: CupSpec['tz'], dayTs: number, h: number, m: number) =>
  tz === 'cet' ? cetToGame(dayTs, h, m) : startOfDay(dayTs) + (h - (euDst(dayTs) ? 4 : 3)) * HOUR + m * MIN;

const yy = (season: number) => String(season).slice(2);
export const cupFixtureId = (cup: EuroCupId, season: number, size: number, i: number, leg?: 1 | 2) =>
  `${EURO_DEFS[cup].code}${yy(season)}-${size}-${String(i).padStart(2, '0')}${leg ? `-${leg}` : ''}`;
/** Índice do confronto dentro da fase (pelo id da partida). */
const tieIndex = (f: Fixture) => Number(/-(\d+)(?:-[12])?$/.exec(f.id)?.[1] ?? 0);

function shuffle<T>(rng: Rng, arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = rng.int(0, i); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Sorteio de `n` clubes: os mais fortes têm mais chance (a força vem do jogo). */
function sampleByStrength(L: LeagueState, rng: Rng, pool: string[], n: number): string[] {
  const left = [...pool];
  const out: string[] = [];
  while (out.length < n && left.length) {
    const w = left.map((c) => Math.exp(((L.strength[c] ?? clubById(c).strength) - 70) / 6));
    let r = rng.next() * w.reduce((a, b) => a + b, 0);
    let k = 0;
    while (k < left.length - 1 && r > w[k]) { r -= w[k]; k++; }
    out.push(left.splice(k, 1)[0]);
  }
  return out;
}

/** Clubes da primeira fase de uma copa (engine/focus.ts garante o seu) numa temporada sem calendário real (2027/28 em diante). */
function cupField(s: GameState, cup: EuroCupId, season: number): string[] {
  const L = s.league;
  const E = L.euro!;
  const spec = CUP_SPECS[cup];
  const size = spec.stages[0].size;
  const rng = createRng(hashSeed('cup-field', cup, season, s.createdAt));
  const main = [...(E.clubs[spec.league] ?? []), ...(E.pool[spec.league] ?? [])];
  if (main.length >= size) return shuffle(rng, sampleByStrength(L, rng, main, size));
  const guests = (CUP_GUESTS[cup] ?? []).filter((g) => !main.includes(g));
  return shuffle(rng, [...main, ...shuffle(rng, guests).slice(0, size - main.length)]);
}

function stageDay(season: number, d: Day) { return mk(d[0], d[1], d[2]) + shiftMs(season); }

/** Cria as partidas de uma fase a partir dos pares (já na ordem do chaveamento). */
function makeStage(s: GameState, cup: EuroCupId, season: number, stage: CupStage, stageNo: number, pairs: [string, string][], real: Real[] = []): Fixture[] {
  const spec = CUP_SPECS[cup];
  const def = EURO_DEFS[cup];
  const rng = createRng(hashSeed('cup-venue', cup, season, stage.size, s.createdAt));
  const out: Fixture[] = [];
  const isFinal = stage.size === 2;
  pairs.forEach(([home, away], i) => {
    const venueId = stage.venue === 'neutro-pt' ? TACA_NEUTRAL[rng.int(0, TACA_NEUTRAL.length - 1)] : stage.venue;
    const rt = real.find((r) => (r[0] === home && r[1] === away));
    const legs: (1 | 2 | undefined)[] = stage.legs ? [1, 2] : [undefined];
    legs.forEach((leg) => {
      const h = leg === 2 ? away : home;
      const a = leg === 2 ? home : away;
      let ko: number;
      if (rt) {
        const [y, m, d] = rt[2].split('-').map(Number);
        const [hh, mm] = rt[3].split(':').map(Number);
        ko = toGame(spec.tz, mk(y, m, d), hh, mm);
      } else {
        const day = leg === 2 ? stage.days[1] : stage.legs ? stage.days[0] : stage.days[i % stage.days.length];
        const slot = stage.slots[Math.floor(i / (stage.legs ? 1 : stage.days.length)) % stage.slots.length];
        ko = toGame(spec.tz, stageDay(season, day), slot[0], slot[1]);
      }
      const f = mkFix(cup, cupFixtureId(cup, season, stage.size, i, leg), stageNo * 2 + (leg ?? 1), h, a, ko, {
        stage: stage.name, ...(leg ? { leg } : {}), ...(venueId ? { venue: venueId } : {}),
        broadcast: isFinal ? def.broadcastFinal ?? def.broadcast : def.broadcast,
      });
      // no save de uma copa só, os cruzamentos são os reais e os placares são do jogo
      if (rt && rt[4] >= 0 && season === EU_SEASON && !s.focus) {
        f.hg = rt[4]; f.ag = rt[5]; f.attendance = 0;
        const x = f as Fixture & { real?: true; realPens?: [number, number] };
        x.real = true;
        if (rt[6] >= 0) x.realPens = [rt[6], rt[7]];
      }
      out.push(f);
    });
  });
  return out;
}

/** Cruzamentos reais de uma fase (se o dado oficial existir), na ordem em que o gerador os gravou. */
const realStage = (cup: EuroCupId, size: number): Real[] => (COPA_REAL[cup]?.find((x) => x.size === size)?.ties ?? []) as Real[];

/** Monta a primeira fase de cada copa na temporada `season` (2026 = calendário real). */
export function cupSetup(s: GameState, only?: EuroCupId, must?: string) {
  const L = s.league;
  const E = L.euro!;
  const season = E.season;
  L.fixtures = L.fixtures.filter((f) => !isCupComp(f.comp) && f.comp !== 'super-esp');
  for (const cup of only ? [only] : EURO_CUPS) {
    const spec = CUP_SPECS[cup];
    const first = spec.stages[0];
    const real = season === EU_SEASON ? realStage(cup, first.size) : [];
    const pairs: [string, string][] = real.length
      ? real.map((r) => [r[0], r[1]] as [string, string])
      : (() => { const f = cupField(s, cup, season); if (must && !f.includes(must)) f[f.length - 1] = must; return Array.from({ length: f.length / 2 }, (_, i) => [f[2 * i], f[2 * i + 1]] as [string, string]); })();
    E.clubs[cup] = pairs.flat();
    L.fixtures.push(...makeStage(s, cup, season, first, 0, pairs, real));
  }
  if (season === EU_SEASON && !only) superEspSetup(s, SUPERCOPA_ESP_2027.semis.map((x) => [x.home, x.away] as [string, string]), true);
  E.cups = season;
  E.cupNews ??= [];
}

const isCupComp = (c: string): c is EuroCupId => (EURO_CUPS as string[]).includes(c);

// ---------- Supercopa da Espanha ----------

/** Semifinais (e depois a final) da Supercopa da Espanha. `real`: edição de 2027 em Istambul. */
export function superEspSetup(s: GameState, semis: [string, string][], real: boolean) {
  const L = s.league;
  const season = L.euro!.season;
  const def = EURO_DEFS['super-esp'];
  semis.forEach(([home, away], i) => {
    const day = real ? SUPERCOPA_ESP_2027.semis[i].day : ([2027, 1, 13 + i] as Day);
    const venue = real ? SUPERCOPA_ESP_2027.semis[i].venue : 'king-abdullah';
    const [h, m] = real ? SUPERCOPA_ESP_2027.hm : [20, 0];
    L.fixtures.push(mkFix('super-esp', `SCE${yy(season)}-SF${i + 1}`, 1, home, away, cetToGame(stageDay(season, day), h, m), { stage: 'Semifinal', venue, broadcast: def.broadcast }));
  });
}

function superEspProgress(s: GameState) {
  const L = s.league;
  const E = L.euro!;
  const sf = L.fixtures.filter((f) => f.comp === 'super-esp' && f.stage === 'Semifinal' && f.id.startsWith(`SCE${yy(E.season)}-`));
  const has = L.fixtures.some((f) => f.comp === 'super-esp' && f.stage === 'Final' && f.id.startsWith(`SCE${yy(E.season)}-`));
  if (sf.length !== 2 || has || sf.some((f) => !f.played)) return;
  const [a, b] = sf.sort((x, y) => x.kickoff - y.kickoff).map((f) => tieWinner(L, f)!);
  const real = E.season === EU_SEASON;
  const day = real ? SUPERCOPA_ESP_2027.final.day : ([2027, 1, 16] as Day);
  const [h, m] = real ? SUPERCOPA_ESP_2027.hm : [20, 0];
  const def = EURO_DEFS['super-esp'];
  L.fixtures.push(mkFix('super-esp', `SCE${yy(E.season)}-F`, 2, a, b, cetToGame(stageDay(E.season, day), h, m), { stage: 'Final', venue: real ? SUPERCOPA_ESP_2027.final.venue : 'king-abdullah', broadcast: def.broadcastFinal ?? def.broadcast }));
  addNews(s, null, `Supercopa da Espanha: final ${clubById(a).name} x ${clubById(b).name}`, `Sábado, ${real ? 'em Istambul (RAMS Park)' : 'em jogo único'}.`, 'geral');
}

/** Supercopa da Espanha da temporada seguinte: campeão e vice da liga, campeão e vice da copa (sem repetir). */
export function superEspNext(s: GameState, league: string[], cupFinal: Fixture | undefined) {
  const order: string[] = [league[0], league[1]];
  if (cupFinal?.played) {
    const w = cupFinal.hg === cupFinal.ag ? (cupFinal.pens && cupFinal.pens[0] > cupFinal.pens[1] ? cupFinal.home : cupFinal.away) : cupFinal.hg > cupFinal.ag ? cupFinal.home : cupFinal.away;
    for (const c of [w, w === cupFinal.home ? cupFinal.away : cupFinal.home]) if (!order.includes(c)) order.push(c);
  }
  for (const c of league) if (order.length < 4 && !order.includes(c)) order.push(c);
  superEspSetup(s, [[order[0], order[3]], [order[1], order[2]]], false);
}

// ---------- Fases seguintes ----------

const stageGames = (L: LeagueState, cup: EuroCupId, size: number) => L.fixtures.filter((f) => f.comp === cup && f.id.startsWith(`${EURO_DEFS[cup].code}${yy(L.euro!.season)}-${size}-`));

/** Vencedores de uma fase na ordem do chaveamento. */
function winnersOf(L: LeagueState, cup: EuroCupId, size: number): string[] {
  const games = stageGames(L, cup, size);
  const last = games.filter((f) => !f.leg || f.leg === 2).sort((a, b) => tieIndex(a) - tieIndex(b));
  return last.map((f) => tieWinner(L, f)!);
}

function progressCup(s: GameState, cup: EuroCupId) {
  const L = s.league;
  const E = L.euro!;
  const spec = CUP_SPECS[cup];
  const def = EURO_DEFS[cup];
  // fase mais adiantada já criada
  let at = -1;
  for (let i = spec.stages.length - 1; i >= 0; i--) if (stageGames(L, cup, spec.stages[i].size).length) { at = i; break; }
  if (at < 0) return;
  const games = stageGames(L, cup, spec.stages[at].size);
  if (games.some((f) => !f.played)) return;
  const done = spec.stages[at];
  if (done.size === 2) {
    const fin = games[0];
    const id = fin.id;
    if (!(E.cupNews ??= []).includes(id)) {
      E.cupNews.push(id);
      const w = tieWinner(L, fin)!;
      addNews(s, w, `${clubById(w).name} é campeão da ${def.name}`, `${def.trophy} fica com o ${clubById(w).name}: vaga na Europa League garantida.`, 'titulo');
    }
    return;
  }
  const w = winnersOf(L, cup, done.size);
  const next = spec.stages[at + 1];
  const rng = createRng(hashSeed('cup-draw', cup, E.season, next.size, s.createdAt));
  const real = E.season === EU_SEASON ? realStage(cup, next.size) : [];
  let pairs: [string, string][] = [];
  const left = new Set(w);
  for (const r of real) if (left.has(r[0]) && left.has(r[1])) { pairs.push([r[0], r[1]]); left.delete(r[0]); left.delete(r[1]); }
  let rest = w.filter((c) => left.has(c));
  if (!spec.fixed) rest = shuffle(rng, rest);
  for (let i = 0; i < rest.length; i += 2) pairs.push([rest[i], rest[i + 1]]);
  L.fixtures.push(...makeStage(s, cup, E.season, next, at + 1, pairs, real));
  const short = (c: string) => clubById(c).short;
  addNews(s, null, `${def.name}: ${next.name.toLowerCase()} definida${next.size === 2 ? '' : 's'}`, pairs.map(([a, b]) => `${short(a)} x ${short(b)}`).join(' • '), 'geral');
}

/** Rotina diária: sorteia a próxima fase das copas quando a anterior termina. */
export function progressCups(s: GameState) {
  const L = s.league;
  if (!L.euro) return;
  for (const cup of EURO_CUPS) progressCup(s, cup);
  superEspProgress(s);
}

/** Saves que ainda não têm as copas: monta (os jogos passados são resolvidos pelo catchUp do motor europeu). */
export const needsCups = (L: LeagueState) => !!L.euro && L.euro.cups !== L.euro.season;

/** Sede e dia (início do dia) da final da copa na temporada em andamento (a sede é oficial na edição 2026/27). */
export function cupFinalInfo(L: LeagueState, cup: EuroCupId): { venue: string; day: number; real: boolean } {
  const E = L.euro!;
  const st = CUP_SPECS[cup].stages[CUP_SPECS[cup].stages.length - 1];
  const fx = L.fixtures.find((f) => f.comp === cup && f.stage === 'Final');
  return { venue: fx?.venue ?? st.venue!, day: stageDay(E.season, st.days[0]), real: E.season === EU_SEASON };
}
