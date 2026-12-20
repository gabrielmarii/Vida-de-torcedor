// Planejador automático: dado origem, destino, datas (e jogo), já monta TODOS os
// roteiros possíveis (avião, ônibus, carro, caravana), com ida e volta, e marca os
// que chegam em casa 9h antes do trabalho e os mais apertados (com o risco).

import { carTrip, caravansFor, checkArrival, returnSuggestions, searchBuses, searchFlights, workFit, type ArrivalCheck, type WorkFit } from './travel';
import { rentalPlaces, rentalPrice, searchRentals } from './rental';
import { HOUR, MIN, startOfDay } from './time';
import type { Fixture, GameState, TransportOption } from './types';

export type RouteMode = 'aviao' | 'onibus' | 'carro' | 'caravana';

export interface PlannedRoute {
  id: string;
  mode: RouteMode;
  title: string;
  go: TransportOption;
  back: TransportOption | null;
  /** custo por pessoa (carro: dividido entre os passageiros; alugado inclui a diária) */
  perPerson: number;
  /** tempo total em viagem (ida + volta), em minutos */
  travelMin: number;
  /** folga/risco da volta contra o trabalho (ou perda de expediente na ida) */
  fit: WorkFit | null;
  /** chegada ao estádio, quando há jogo */
  arrival: ArrivalCheck | null;
  rented: boolean;
  tags: string[];
}

const dur = (o: TransportOption) => Math.round((o.arrive - o.depart) / MIN);
const uniq = <T extends { id: string }>(l: (T | undefined)[]) => l.filter((x, i): x is T => !!x && l.findIndex((y) => y?.id === x.id) === i);
const MODE_NAME: Record<RouteMode, string> = { aviao: '✈️ Avião', onibus: '🚌 Ônibus', carro: '🚗 Carro', caravana: '🚐 Caravana' };

function worst(a: WorkFit | null, b: WorkFit | null) {
  const order = ['ideal', 'ok', 'apertado', 'risco', 'perde'];
  if (!a) return b;
  if (!b) return a;
  return order.indexOf(b.level) > order.indexOf(a.level) ? b : a;
}

/** Candidatas de ida: mais barata, mais rápida e a que chega ao jogo com folga (mais tarde possível). */
function goCandidates(s: GameState, list: TransportOption[], f: Fixture | null) {
  const avail = list.filter((o) => o.depart > s.now);
  if (!avail.length) return [];
  const by = (cmp: (a: TransportOption, b: TransportOption) => number) => avail.slice().sort(cmp)[0];
  const arrOk = f ? avail.filter((o) => checkArrival(o.arrive, o.transferMin, f).level === 'ok') : [];
  const pool = f ? (arrOk.length ? arrOk : avail.filter((o) => checkArrival(o.arrive, o.transferMin, f).ok)) : avail;
  if (!pool.length) return [];
  const pby = (cmp: (a: TransportOption, b: TransportOption) => number) => pool.slice().sort(cmp)[0];
  return uniq([
    pby((a, b) => a.price - b.price),
    pby((a, b) => dur(a) - dur(b)),
    f ? pby((a, b) => b.depart - a.depart) : by((a, b) => a.depart - b.depart),
  ]);
}

/** Candidatas de volta: ideal mais tarde, ideal mais barata e a mais apertada (com risco). */
function backCandidates(s: GameState, list: TransportOption[]) {
  const avail = list.filter((o) => o.depart > s.now);
  if (!avail.length) return [];
  if (!s.job) return uniq([avail.slice().sort((a, b) => a.price - b.price)[0], avail.slice().sort((a, b) => b.depart - a.depart)[0]]);
  const sug = returnSuggestions(s, avail);
  const tight = sug.tight;
  return uniq([sug.latestIdeal?.o, sug.cheapestIdeal?.o, tight[0]?.o, tight[tight.length - 1]?.o]).slice(0, 3);
}

/** Carro: sai a tempo do jogo e volta no horário mais tarde que ainda chega 9h antes do trabalho. */
function carCandidates(s: GameState, from: string, to: string, goTs: number, backTs: number | null, f: Fixture | null, vehicle?: { name: string; kmPerL: number }) {
  const day = startOfDay(goTs);
  let hour = 8;
  if (f) {
    hour = 5;
    for (let h = 5; h <= 22; h++) {
      const o = carTrip(s, from, to, day + h * HOUR, vehicle).option;
      if (o.depart > s.now && checkArrival(o.arrive, o.transferMin, f).level === 'ok') hour = h;
    }
  }
  const go = carTrip(s, from, to, Math.max(day + hour * HOUR, s.now + HOUR), vehicle).option;
  if (!backTs) return [{ go, back: null as TransportOption | null }];
  const bd = startOfDay(backTs);
  let ideal: TransportOption | null = null;
  let tight: TransportOption | null = null;
  for (let h = 0; h < 24; h++) {
    const o = carTrip(s, to, from, bd + h * HOUR, vehicle).option;
    if (o.depart <= s.now || o.depart < go.arrive) continue;
    const fit = s.job ? workFit(s, o) : null;
    if (!fit || fit.level === 'ideal') ideal = o;
    else if (fit.level !== 'perde') tight = o;
  }
  const backs = uniq([ideal ?? undefined, tight ?? undefined]);
  if (!backs.length) backs.push(carTrip(s, to, from, Math.max(bd + 10 * HOUR, go.arrive + HOUR), vehicle).option);
  return backs.map((back) => ({ go, back }));
}

export function planAllRoutes(s: GameState, from: string, to: string, goTs: number, backTs: number | null, fixture: Fixture | null, pax: number): PlannedRoute[] {
  if (from === to) return [];
  const routes: PlannedRoute[] = [];
  const add = (mode: RouteMode, go: TransportOption, back: TransportOption | null, perPerson: number, rented = false) => {
    const goFit = workFit(s, go);
    const backFit = back ? workFit(s, back) : null;
    const fit = worst(goFit?.level === 'perde' ? goFit : null, backFit);
    routes.push({
      id: `${mode}|${go.id}|${back?.id ?? '-'}`, mode, title: MODE_NAME[mode], go, back, perPerson, rented,
      travelMin: dur(go) + (back ? dur(back) : 0), fit,
      arrival: fixture ? checkArrival(go.arrive, go.transferMin, fixture) : null, tags: [],
    });
  };

  for (const mode of ['aviao', 'onibus'] as const) {
    const search = mode === 'aviao' ? searchFlights : searchBuses;
    const gos = goCandidates(s, search(from, to, goTs, s.now), fixture);
    const backs = backTs ? backCandidates(s, search(to, from, backTs, s.now)) : [];
    for (const go of gos) {
      if (!backTs) add(mode, go, null, go.price);
      else for (const b of backs) add(mode, go, b, go.price + b.price);
    }
  }

  // carro: o próprio, ou um alugado (estimativa) quando não há carro
  const trips = carCandidates(s, from, to, goTs, backTs, fixture, s.car ? undefined : { name: 'Carro alugado', kmPerL: 14 });
  let rentFee = 0;
  if (!s.car) {
    const place = rentalPlaces(from).find((p) => p.kind === 'loja') ?? rentalPlaces(from)[0];
    const drop = backTs ? place : rentalPlaces(to).find((p) => p.kind === 'loja');
    const t0 = trips[0];
    const end = (t0.back ?? t0.go).arrive + HOUR;
    const q = place && drop ? searchRentals(place, drop, t0.go.depart - HOUR, end, s.now).filter((x) => x.available) : [];
    rentFee = q.length ? Math.min(...q.map((x) => rentalPrice(x, place, { protection: 'basica', extraDriver: false }).total)) : -1;
  }
  if (s.car || rentFee >= 0) {
    for (const t of trips) add('carro', t.go, t.back, Math.round((t.go.price + (t.back?.price ?? 0) + rentFee) / Math.max(1, pax)), !s.car);
  }

  if (fixture) {
    for (const c of caravansFor(s, fixture).slice(0, 2)) add('caravana', c, null, c.price);
  }

  // etiquetas
  const best = (cmp: (a: PlannedRoute, b: PlannedRoute) => number) => routes.slice().filter((r) => r.fit?.level !== 'perde').sort(cmp)[0];
  const cheap = best((a, b) => a.perPerson - b.perPerson);
  const fast = best((a, b) => a.travelMin - b.travelMin);
  const ideals = routes.filter((r) => r.fit?.level === 'ideal').sort((a, b) => a.perPerson - b.perPerson);
  cheap?.tags.push('💰 Mais barato');
  if (fast && fast !== cheap) fast.tags.push('⚡ Mais rápido');
  if (ideals[0]) ideals[0].tags.push('🏠 Melhor p/ o trabalho');
  const rank = (r: PlannedRoute) => (r.fit?.level === 'perde' ? 3 : r.fit?.level === 'risco' ? 2 : r.fit?.level === 'apertado' ? 1 : 0);
  return routes.sort((a, b) => rank(a) - rank(b) || a.perPerson - b.perPerson).slice(0, 14);
}
