// Viagens em lote: planeja e reserva de uma vez as viagens para vários jogos fora de casa.
import { cityById, roadKm } from '../data/cities';
import { clubById } from '../data/clubs';
import type { PayMethod } from './finance';
import { venueOf } from './world';
import { DAY, startOfDay, fmtDate } from './time';
import { bookPlan, ensureTrips, estimatePlan, newDraft, tripEnd, type FoodStyle, type GoMode, type PlanEstimate, type StayChoice, type TripDraft } from './tripPlanner';
import { workFit } from './travel';
import type { Fixture, GameState } from './types';

export interface BatchOpts { go?: GoMode; stay: StayChoice; food: FoodStyle; companions: string[] }

export interface BatchRow {
  f: Fixture;
  city: string;
  draft: TripDraft;
  est: PlanEstimate;
  /** aviso de trabalho/9h */
  work: string | null;
  booked: boolean;
}

const myGames = (s: GameState) => {
  const my = s.character.clubId;
  const home = s.character.homeCityId;
  return s.league.fixtures
    .filter((f) => !f.played && f.kickoff > s.now + DAY && (f.home === my || f.away === my) && venueOf(f).cityId !== home)
    .sort((a, b) => a.kickoff - b.kickoff);
};

/** Jogos fora de casa (ou em campo neutro) que ainda não têm viagem reservada. */
export function batchGames(s: GameState): Fixture[] {
  const booked = new Set((s.tripPlans ?? []).filter((p) => p.status === 'reservado' || p.status === 'em-viagem').flatMap((p) => p.draft.fixtureIds));
  return myGames(s).filter((f) => !booked.has(f.id));
}

/** Ponto de partida: casa (a viagem em lote parte sempre de casa). */
export function batchDraft(s: GameState, f: Fixture, o: BatchOpts): TripDraft {
  const city = venueOf(f).cityId;
  const home = s.character.homeCityId;
  const km = roadKm(home, city);
  const nights = km <= 380 && cityById(city).country === cityById(home).country ? 0 : 1;
  const start = startOfDay(f.kickoff) - (nights && km > 900 ? DAY : 0);
  const draft = newDraft(s, city, start, nights + (nights && km > 900 ? 1 : 0), {
    fromCityId: home, companions: o.companions.slice(), stay: o.stay, food: o.food, fixtureIds: [f.id], ...(o.go ? { go: o.go } : {}),
  });
  return draft;
}

export function batchRow(s: GameState, f: Fixture, o: BatchOpts): BatchRow {
  const draft = batchDraft(s, f, o);
  const est = estimatePlan(s, draft);
  let work: string | null = null;
  if (est.back) {
    const fit = workFit(s, est.back);
    if (fit && fit.level !== 'ideal') work = `${fit.label}: ${fit.detail}`;
  } else if (!est.blockers.length) work = 'Sem volta disponível.';
  return { f, city: draft.cityId, draft, est, work, booked: false };
}

/** Pares de viagens que se sobrepõem no calendário. */
export function batchConflicts(rows: BatchRow[]): [BatchRow, BatchRow][] {
  const sorted = rows.slice().sort((a, b) => a.draft.start - b.draft.start);
  const out: [BatchRow, BatchRow][] = [];
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted.slice(0, i).find((p) => tripEnd(p.draft) + DAY > sorted[i].draft.start);
    if (prev) out.push([prev, sorted[i]]);
  }
  return out;
}

export const rowLabel = (r: BatchRow) => `${clubById(r.f.home).short} x ${clubById(r.f.away).short} • ${cityById(r.city).name} • ${fmtDate(r.f.kickoff)}`;

export function batchTotal(rows: BatchRow[]) {
  return rows.reduce((a, r) => a + r.est.total, 0);
}

/** Reserva uma viagem por jogo, na ordem do calendário; pula as que dão conflito ou falham. */
export function bookBatch(s: GameState, ids: string[], o: BatchOpts, pay: PayMethod): { ok: boolean; msg: string; done: number; skipped: string[] } {
  const rows = ids.map((id) => s.league.fixtures.find((f) => f.id === id)).filter((f): f is Fixture => !!f).map((f) => batchRow(s, f, o)).sort((a, b) => a.draft.start - b.draft.start);
  const skipped: string[] = [];
  let done = 0;
  let lastEnd = 0;
  for (const r of rows) {
    if (r.est.blockers.length) { skipped.push(`${rowLabel(r)}: ${r.est.blockers[0]}`); continue; }
    if (r.draft.start < lastEnd) { skipped.push(`${rowLabel(r)}: conflita com a viagem anterior.`); continue; }
    const res = bookPlan(s, r.draft, pay, { name: `${cityById(r.city).name} • ${clubById(r.f.home).short} x ${clubById(r.f.away).short}` });
    if (res.ok) { done++; lastEnd = tripEnd(r.draft) + DAY; ensureTrips(s); } else skipped.push(`${rowLabel(r)}: ${res.msg}`);
  }
  return { ok: done > 0, done, skipped, msg: `${done} viagem(ns) reservada(s)${skipped.length ? `, ${skipped.length} pulada(s): ${skipped.join(' • ')}` : '.'}` };
}
