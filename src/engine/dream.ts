// Estádio dos sonhos: lista de estádios reais para conhecer, desejos com
// prioridade, selos no Passaporte, coleções e conquistas.
// Um estádio vale quando você assiste a um jogo nele OU faz o tour do estádio.

import { DREAM_SETS, DREAM_STADIUMS, dreamById, type DreamStadium } from '../data/dreamStadiums';
import { spotById, type Spot } from '../data/attractions';
import { cityById, roadKm } from '../data/cities';
import { countryOf } from '../data/international';
import { docCheck } from './abroad';
import { addXp, unlock } from './achievements';
import { DAY_TRIP_MAX_KM, DAY_TRIP_MIN_KM } from './dayTrip';
import { addMoment, ensurePhone } from './phone';
import { newDraft, estimatePlan } from './tripPlanner';
import { fitsHours } from './tourism';
import { DAY, startOfDay } from './time';
import { venueOf } from './world';
import type { DreamState, Fixture, GameState } from './types';
import { clamp, notify, uid } from './util';

export interface Res { ok: boolean; msg: string }

export function ensureDream(s: GameState): DreamState {
  if (!s.dream) s.dream = { wishes: [], stamps: {}, sets: [] };
  s.dream.wishes ??= [];
  s.dream.stamps ??= {};
  s.dream.sets ??= [];
  return s.dream;
}

export const TIER_XP: Record<1 | 2 | 3, number> = { 1: 40, 2: 80, 3: 150 };
export const TIER_LABEL: Record<1 | 2 | 3, string> = { 1: 'Joia local', 2: 'Sonho de muita gente', 3: 'Templo' };

/** Primeira visita registrada ao estádio (jogo assistido ou tour), se houver. */
function firstVisit(s: GameState, d: DreamStadium): { t: number; how: 'jogo' | 'passeio' } | null {
  const st = s.voyage?.stadiums ?? {};
  const games = d.venues.map((v) => st[v]).filter((x) => !!x && x.visits > 0);
  if (games.length) return { t: Math.min(...games.map((g) => g.first)), how: 'jogo' };
  const tours = (s.tourism?.visits ?? []).filter((v) => v.spotId === d.spotId);
  if (tours.length) return { t: Math.min(...tours.map((v) => v.t)), how: 'passeio' };
  return null;
}

export const isStamped = (s: GameState, id: string) => !!s.dream?.stamps[id];

export function dreamCounts(s: GameState) {
  const d = ensureDream(s);
  const done = DREAM_STADIUMS.filter((x) => d.stamps[x.id]);
  return {
    done: done.length,
    total: DREAM_STADIUMS.length,
    brasil: { done: done.filter((x) => x.scope === 'brasil').length, total: DREAM_STADIUMS.filter((x) => x.scope === 'brasil').length },
    mundo: { done: done.filter((x) => x.scope === 'mundo').length, total: DREAM_STADIUMS.filter((x) => x.scope === 'mundo').length },
    games: done.filter((x) => d.stamps[x.id].how === 'jogo').length,
  };
}

export function setProgress(s: GameState, setId: string) {
  const d = ensureDream(s);
  const list = DREAM_STADIUMS.filter((x) => x.sets.includes(setId));
  return { done: list.filter((x) => d.stamps[x.id]).length, total: list.length, list };
}

/** Pontos de colecionador: soma dos níveis dos estádios carimbados. */
export function dreamPoints(s: GameState) {
  const d = ensureDream(s);
  return DREAM_STADIUMS.filter((x) => d.stamps[x.id]).reduce((a, x) => a + x.tier * 10, 0);
}

export const DREAM_RANKS = [
  { min: 0, name: 'Sonhador de arquibancada' },
  { min: 30, name: 'Visitante de estádios' },
  { min: 100, name: 'Colecionador de selos' },
  { min: 220, name: 'Peregrino do futebol' },
  { min: 400, name: 'Embaixador dos estádios' },
];
export const dreamRank = (pts: number) => [...DREAM_RANKS].reverse().find((r) => pts >= r.min)!;

/** Carimba novos estádios a partir do histórico. Chame depois de jogos e passeios. */
export function dreamSync(s: GameState): number {
  const d = ensureDream(s);
  const quiet = !d.seeded;
  d.seeded = true;
  let news = 0;
  for (const st of DREAM_STADIUMS) {
    if (d.stamps[st.id]) continue;
    const v = firstVisit(s, st);
    if (!v) continue;
    d.stamps[st.id] = v;
    d.wishes = d.wishes.filter((x) => x !== st.id);
    news += 1;
    if (quiet) continue;
    const city = cityById(st.cityId).name;
    addXp(s, TIER_XP[st.tier]);
    s.fan.reputation = clamp(s.fan.reputation + st.tier);
    ensurePhone(s);
    addMoment(s, 'estadio', `Selo no passaporte: ${st.name}`, `${st.name}, ${city}`, st.emoji, (st.name.length * 37) % 360, 1 + st.tier * 0.3);
    notify(s, `Estádio dos sonhos: ${st.name} ${st.emoji}`, `Selo carimbado no Passaporte (${v.how === 'jogo' ? 'vendo jogo' : 'no tour'}). +${TIER_XP[st.tier]} XP e foto na galeria.`, 'sucesso');
  }
  checkDreamAchievements(s, !quiet);
  return news;
}

export function checkDreamAchievements(s: GameState, announce = true) {
  const d = ensureDream(s);
  const c = dreamCounts(s);
  if (c.done >= 1) unlock(s, 'sonho-1');
  if (c.done >= 5) unlock(s, 'sonho-5');
  if (c.done >= 10) unlock(s, 'sonho-10');
  if (c.done >= 20) unlock(s, 'sonho-20');
  if (c.brasil.done >= c.brasil.total) unlock(s, 'sonho-brasil');
  if (c.mundo.done >= 5) unlock(s, 'sonho-mundo-5');
  if (c.done >= c.total) unlock(s, 'sonho-tudo');
  for (const set of DREAM_SETS) {
    const p = setProgress(s, set.id);
    if (p.total && p.done >= p.total && !d.sets.includes(set.id)) {
      d.sets.push(set.id);
      unlock(s, `sonho-set-${set.id}`);
      if (announce) {
        s.inventory.push({ id: uid(s, 'i'), itemId: `sonho:${set.id}`, name: `Quadro: ${set.name}`, category: 'lembranca', acquiredAt: s.now, note: `Coleção completa (${p.total} estádios)`, displayed: false, value: 150 });
        notify(s, `Coleção completa: ${set.name} ${set.emoji}`, `Você carimbou os ${p.total} estádios. Ganhou um quadro para a estante.`, 'sucesso');
      }
    }
  }
}

// ---------- Desejos ----------

export function toggleWish(s: GameState, id: string): Res {
  const st = dreamById(id);
  if (!st) return { ok: false, msg: 'Estádio não encontrado.' };
  const d = ensureDream(s);
  if (d.stamps[id]) return { ok: false, msg: `Você já conhece o ${st.name}.` };
  if (d.wishes.includes(id)) { d.wishes = d.wishes.filter((x) => x !== id); return { ok: true, msg: `${st.name} saiu dos desejos.` }; }
  d.wishes.push(id);
  return { ok: true, msg: `⭐ ${st.name} entrou nos desejos (#${d.wishes.length}).` };
}

/** Sobe o estádio para o topo da fila de desejos (próximo sonho). */
export function prioritizeWish(s: GameState, id: string): Res {
  const d = ensureDream(s);
  if (!d.wishes.includes(id)) return { ok: false, msg: 'Marque o desejo primeiro.' };
  d.wishes = [id, ...d.wishes.filter((x) => x !== id)];
  return { ok: true, msg: `${dreamById(id)!.name} é o próximo sonho.` };
}

// ---------- Situação de cada estádio ----------

export interface DreamStatus {
  d: DreamStadium;
  stamp: { t: number; how: 'jogo' | 'passeio' } | null;
  wish: number; // posição na fila (0 = não desejado)
  km: number;
  dayTrip: boolean;
  doc: { ok: boolean; msg: string } | null;
  next: Fixture | null;
  inCity: boolean;
  open: boolean;
  spot: Spot | undefined;
}

export function nextGameAt(s: GameState, d: DreamStadium): Fixture | null {
  const my = s.character.clubId;
  return s.league.fixtures
    .filter((f) => !f.played && f.kickoff > s.now && (f.home === my || f.away === my) && d.venues.includes(venueOf(f).stadium))
    .sort((a, b) => a.kickoff - b.kickoff)[0] ?? null;
}

export function dreamStatus(s: GameState, d: DreamStadium): DreamStatus {
  const dr = ensureDream(s);
  const home = s.character.homeCityId;
  const country = cityById(d.cityId).country;
  const km = roadKm(home, d.cityId);
  const spot = spotById(d.spotId);
  const inCity = !s.location.transit && s.location.cityId === d.cityId;
  return {
    d,
    stamp: dr.stamps[d.id] ?? null,
    wish: dr.wishes.indexOf(d.id) + 1,
    km,
    dayTrip: country === cityById(home).country && km <= DAY_TRIP_MAX_KM && km >= DAY_TRIP_MIN_KM,
    doc: country === 'Brasil' ? null : docCheck(s, s.now + 30 * DAY, country),
    next: nextGameAt(s, d),
    inCity,
    open: !!spot && fitsHours(spot, s.now),
    spot,
  };
}

/** Próximo sonho: o primeiro desejo; senão o estádio mais perto que falta conhecer. */
export function nextDream(s: GameState): DreamStadium | null {
  const d = ensureDream(s);
  const first = d.wishes.map((id) => dreamById(id)).find((x): x is DreamStadium => !!x && !d.stamps[x.id]);
  if (first) return first;
  const home = s.character.homeCityId;
  return DREAM_STADIUMS.filter((x) => !d.stamps[x.id]).sort((a, b) => roadKm(home, a.cityId) - roadKm(home, b.cityId))[0] ?? null;
}

/** Quanto custa conhecer (estimativa do Planejar viagem, ida em ~30 dias). */
export function dreamEstimate(s: GameState, d: DreamStadium) {
  const start = startOfDay(s.now) + 30 * DAY;
  const draft = newDraft(s, d.cityId, start, d.nights, { spots: [d.spotId] });
  const est = estimatePlan(s, draft);
  return { total: est.total, go: draft.go, nights: d.nights, currency: countryOf(cityById(d.cityId).country) };
}
