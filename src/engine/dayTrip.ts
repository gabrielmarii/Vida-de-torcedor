// Bate e volta: ir e voltar no mesmo dia para uma cidade próxima.
// Junta passagem de ônibus ou carro próprio (com as paradas e o mapa da
// viagem de sempre), passeios agendados, comida, cansaço e o encaixe com o
// trabalho (a regra de chegar em casa 9h antes do expediente).
// Também traz os "Imperdíveis": pontos turísticos famosos do Brasil e do mundo.

import { BR_CITIES, cityById, roadKm } from '../data/cities';
import { spotById, spotsIn, isFood, type Spot } from '../data/attractions';
import { HIGHLIGHTS, type Highlight } from '../data/highlights';
import { countryOf } from '../data/international';
import { bookTransport, cancelBooking } from './actions';
import { docCheck } from './abroad';
import { unlock } from './achievements';
import { carTripBlock } from './carUse';
import { canPay, type PayMethod } from './finance';
import { mealDailyCost } from './food';
import { CAR_KMH } from './roadStops';
import { energyCost, fitsHours, scheduleVisit, tourMinutes, visitsOf } from './tourism';
import { carTrip, returnSuggestions, searchBuses, workFit, type WorkFit } from './travel';
import { venueOf } from './world';
import { shiftOn } from './work';
import { newDraft, estimatePlan } from './tripPlanner';
import { DAY, HOUR, MIN, dateParts, fmtTime, fmtWeekdayDate, holidayOn, startOfDay } from './time';
import { brl, notify, uid } from './util';
import type { Fixture, GameState, TransportOption } from './types';

type Res = { ok: boolean; msg: string };
const fail = (msg: string): Res => ({ ok: false, msg });

/** Até onde vale a pena ir e voltar no mesmo dia (estrada). */
export const DAY_TRIP_MAX_KM = 380;
export const DAY_TRIP_MIN_KM = 20;
/** Horas mínimas no destino para valer a viagem. */
export const DAY_TRIP_MIN_HOURS = 3;

export type DayTripMode = 'onibus' | 'carro';

export interface DayTrip {
  id: string;
  cityId: string;
  fromCityId: string;
  date: number;
  mode: DayTripMode;
  goBookingId: string;
  backBookingId: string;
  spots: string[];
  companions: string[];
  estimate: number;
  status: 'marcado' | 'concluido' | 'cancelado';
  createdAt: number;
}

export function ensureDayTrips(s: GameState): DayTrip[] {
  if (!s.dayTrips) s.dayTrips = [];
  return s.dayTrips;
}

/** De onde sai o bate e volta: a cidade em que você está (ou a de casa, se em trânsito). */
export const dayTripOrigin = (s: GameState) => (s.location.transit ? s.character.homeCityId : s.location.cityId);

// ---------- Destinos próximos ----------

export interface DayTripDest {
  cityId: string;
  km: number;
  /** tempo de estrada (carro), em minutos, só ida */
  roadMin: number;
  top: Spot[];
  highlight?: Highlight;
  /** próximo jogo do seu time nessa cidade (30 dias) */
  fixture?: Fixture;
}

export function dayTripDestinations(s: GameState, fromCityId = dayTripOrigin(s)): DayTripDest[] {
  const from = cityById(fromCityId);
  if (from.country !== 'Brasil') return [];
  const my = s.character.clubId;
  return BR_CITIES
    .filter((c) => c.id !== fromCityId && spotsIn(c.id).length > 0)
    .map((c) => ({ c, km: roadKm(fromCityId, c.id) }))
    .filter(({ km }) => km >= DAY_TRIP_MIN_KM && km <= DAY_TRIP_MAX_KM)
    .map(({ c, km }) => ({
      cityId: c.id,
      km,
      roadMin: Math.round((km / CAR_KMH) * 60),
      top: spotsIn(c.id).filter((x) => !isFood(x)).sort((a, b) => b.star - a.star).slice(0, 3),
      highlight: HIGHLIGHTS.find((h) => h.cityId === c.id),
      fixture: s.league.fixtures.find((f) => !f.played && (f.home === my || f.away === my) && f.kickoff > s.now && f.kickoff < s.now + 30 * DAY && venueOf(f).cityId === c.id),
    }))
    .sort((a, b) => a.km - b.km);
}

// ---------- Calendário: folga, trabalho, jogo ----------

export interface DayInfo { day: number; work: [number, number] | null; holiday: string | null; fixture?: Fixture; label: string; tone: 'good' | 'warn' | 'gold' }

export function dayInfo(s: GameState, day: number, cityId?: string): DayInfo {
  const d0 = startOfDay(day);
  const work = s.job ? shiftOn(s.job, d0) : null;
  const holiday = holidayOn(d0);
  const my = s.character.clubId;
  const fixture = cityId ? s.league.fixtures.find((f) => !f.played && (f.home === my || f.away === my) && startOfDay(f.kickoff) === d0 && venueOf(f).cityId === cityId) : undefined;
  if (fixture) return { day: d0, work, holiday, fixture, label: '⚽ Jogo lá', tone: 'gold' };
  if (work) return { day: d0, work, holiday, label: `💼 ${fmtTime(work[0])}–${fmtTime(work[1])}`, tone: 'warn' };
  return { day: d0, work, holiday, label: holiday ? `🎉 ${holiday}` : '🟢 Folga', tone: 'good' };
}

/** Próximos dias (a partir de hoje) com a situação de cada um. */
export function nextDays(s: GameState, n = 10, cityId?: string): DayInfo[] {
  const out: DayInfo[] = [];
  for (let i = 0; i < n; i++) out.push(dayInfo(s, startOfDay(s.now) + i * DAY, cityId));
  return out;
}

// ---------- Cotação ----------

export interface DayTripInput {
  cityId: string;
  /** início do dia */
  date: number;
  mode: DayTripMode;
  /** id da opção de ida/volta escolhida (sem escolha: a recomendada) */
  goId?: string;
  backId?: string;
  spots: string[];
  companions: string[];
}

export interface PlannedSpot { spot: Spot; start: number | null }

export interface DayTripQuote {
  input: DayTripInput;
  fromCityId: string;
  km: number;
  travelers: number;
  goOptions: TransportOption[];
  backOptions: TransportOption[];
  go: TransportOption | null;
  back: TransportOption | null;
  /** quando você chega no centro do destino e quando precisa sair de lá */
  arriveAt: number | null;
  leaveAt: number | null;
  minutesThere: number;
  plan: PlannedSpot[];
  cost: { transport: number; upfront: number; spots: number; food: number; total: number; perPerson: number };
  energy: number;
  fatigue: { label: string; tone: 'good' | 'warn' | 'bad'; detail: string };
  goFit: WorkFit | null;
  backFit: WorkFit | null;
  homeAt: number | null;
  suggest: ReturnType<typeof returnSuggestions>;
  fixture?: Fixture;
  warnings: string[];
  blockers: string[];
}

/** Antecedência para estar no terminal (ônibus) ou no carro (estacionado perto). */
const leadMin = (o: TransportOption) => (o.mode === 'carro' ? 10 : 30) + (o.fromTransferMin ?? o.transferMin);

function freeSeats(o: TransportOption, n: number) {
  const seats: number[] = [];
  for (let k = 1; seats.length < n && k <= o.seatsTotal; k++) if (!o.seatsTaken.includes(k)) seats.push(k);
  return seats;
}

/** Opções de ida (de manhã) e de volta (à tarde/noite, mesmo dia ou madrugada). */
export function dayTripOptions(s: GameState, fromCityId: string, cityId: string, day: number, mode: DayTripMode, n = 1) {
  const d0 = startOfDay(day);
  const soon = s.now + 30 * MIN;
  if (mode === 'onibus') {
    const go = searchBuses(fromCityId, cityId, d0, s.now)
      .filter((o) => o.depart > soon && o.depart >= d0 + 4 * HOUR && o.depart <= d0 + 13 * HOUR && o.arrive <= d0 + 17 * HOUR && o.seatsTotal - o.seatsTaken.length >= n);
    const back = [...searchBuses(cityId, fromCityId, d0, s.now), ...searchBuses(cityId, fromCityId, d0 + DAY, s.now).filter((o) => o.depart < d0 + DAY + 1 * HOUR)]
      .filter((o) => o.depart > soon && o.depart >= d0 + 11 * HOUR && o.seatsTotal - o.seatsTaken.length >= n);
    return { go, back };
  }
  const go: TransportOption[] = [];
  for (let h = 5; h <= 11; h++) {
    const t = d0 + h * HOUR;
    if (t > soon) go.push(carTrip(s, fromCityId, cityId, t).option);
  }
  const back: TransportOption[] = [];
  for (let h = 12; h <= 24; h++) {
    const t = d0 + h * HOUR;
    if (t > soon) back.push(carTrip(s, cityId, fromCityId, t).option);
  }
  return { go, back };
}

/** Escolhe a volta recomendada: a última que respeita as 9h antes do trabalho (ou a última até 22h, sem trabalho). */
function pickBack(s: GameState, list: TransportOption[]) {
  const sug = returnSuggestions(s, list);
  if (sug.latestIdeal) return { pick: sug.latestIdeal.o, sug };
  const okLevel = list.map((o) => ({ o, f: workFit(s, o) })).filter((x) => x.f && x.f.level === 'ok').sort((a, b) => b.o.depart - a.o.depart)[0];
  if (okLevel) return { pick: okLevel.o, sug };
  const plain = list.filter((o) => o.depart <= startOfDay(o.depart) + 22 * HOUR && minuteOfDayH(o.depart) >= 13).sort((a, b) => b.depart - a.depart)[0];
  return { pick: plain ?? list[list.length - 1] ?? null, sug };
}
const minuteOfDayH = (t: number) => ((t % DAY) / HOUR);

export function fatigueOf(energy: number): DayTripQuote['fatigue'] {
  if (energy < 25) return { label: 'Leve', tone: 'good', detail: 'Dá para voltar e ainda ter disposição.' };
  if (energy < 45) return { label: 'Cansativo', tone: 'warn', detail: 'Você chega em casa cansado: durma cedo.' };
  if (energy < 65) return { label: 'Puxado', tone: 'warn', detail: 'Dia longo: no dia seguinte você rende menos.' };
  return { label: 'Exaustivo', tone: 'bad', detail: 'Muito tempo de estrada e de pé: pense em dormir lá (Planejar viagem).' };
}

export function quoteDayTrip(s: GameState, input: DayTripInput): DayTripQuote {
  const fromCityId = dayTripOrigin(s);
  const km = roadKm(fromCityId, input.cityId);
  const n = 1 + input.companions.length;
  const { go: goOptions, back: allBack } = dayTripOptions(s, fromCityId, input.cityId, input.date, input.mode, n);
  const warnings: string[] = [];
  const blockers: string[] = [];
  let go = goOptions.find((o) => o.id === input.goId) ?? null;
  if (!go) go = goOptions.find((o) => o.depart >= startOfDay(input.date) + (input.mode === 'carro' ? 7 : 6) * HOUR) ?? goOptions[0] ?? null;
  const arriveAt = go ? go.arrive + go.transferMin * MIN : null;
  // volta: precisa sair pelo menos 2h depois de chegar
  const backOptions = allBack.filter((o) => !arriveAt || o.depart - leadMin(o) * MIN >= arriveAt + 2 * HOUR);
  const chosen = backOptions.find((o) => o.id === input.backId) ?? null;
  const { pick, sug } = pickBack(s, backOptions);
  const back = chosen ?? pick;
  const leaveAt = back ? back.depart - leadMin(back) * MIN : null;
  const minutesThere = arriveAt && leaveAt ? Math.max(0, Math.round((leaveAt - arriveAt) / MIN)) : 0;

  // passeios em sequência, do primeiro horário possível
  const plan: PlannedSpot[] = [];
  let cursor = arriveAt ?? 0;
  for (const id of input.spots) {
    const sp = spotById(id);
    if (!sp || sp.cityId !== input.cityId) continue;
    let start: number | null = null;
    if (arriveAt && leaveAt) {
      for (let t = Math.ceil(cursor / (15 * MIN)) * 15 * MIN; t + tourMinutes(sp) * MIN <= leaveAt; t += 15 * MIN) {
        if (fitsHours(sp, t)) { start = t; break; }
      }
    }
    plan.push({ spot: sp, start });
    if (start) cursor = start + tourMinutes(sp) * MIN + 15 * MIN;
  }

  // custos
  const unitTransport = (o: TransportOption | null) => (o ? (o.mode === 'carro' ? o.price : o.price * n) : 0);
  const transport = unitTransport(go) + unitTransport(back);
  const ownCar = input.mode === 'carro' && !!s.car;
  // carro próprio: só o pedágio sai na hora; o combustível é pago no posto
  const upfront = ownCar ? (go?.tolls ?? 0) + (back?.tolls ?? 0) : transport;
  const spotsCost = plan.filter((p) => p.start).reduce((a, p) => a + p.spot.price * n + (p.spot.travelMin > 10 ? Math.round(p.spot.travelMin * 1.6 + 8) * 2 : 0), 0);
  const food = Math.round(mealDailyCost(input.cityId, 'medio', n) * 0.6);
  const total = transport + spotsCost + food;

  // cansaço: estrada (dirigir cansa mais) + passeios
  const roadH = ((go ? go.arrive - go.depart : 0) + (back ? back.arrive - back.depart : 0)) / HOUR;
  const energy = Math.round(roadH * (input.mode === 'carro' ? 6 : 3.5) + plan.filter((p) => p.start).reduce((a, p) => a + energyCost(p.spot), 0) + 4);
  const fatigue = fatigueOf(energy);

  const goFit = go ? workFit(s, go) : null;
  const backFit = back ? workFit(s, back) : null;
  const homeAt = back ? back.arrive + (back.transferMin + 15) * MIN : null;
  const fixture = dayInfo(s, input.date, input.cityId).fixture;

  if (km > DAY_TRIP_MAX_KM) blockers.push(`${cityById(input.cityId).name} fica a ${km} km: longe demais para ir e voltar no mesmo dia. Use Planejar viagem.`);
  if (input.mode === 'carro' && !s.car) blockers.push('Você não tem carro. Vá de ônibus, compre um em Garagem ou alugue em Aluguel de carro.');
  if (input.mode === 'carro' && s.car && n > 5) blockers.push('Só cabem 5 pessoas no carro.');
  if (input.mode === 'carro' && s.car && go) {
    const b = carTripBlock(s, go, n);
    if (b) blockers.push(b);
  }
  if (!goOptions.length) blockers.push(input.mode === 'onibus' ? 'Sem ônibus de manhã para lá nesse dia. Tente outra data ou vá de carro.' : 'Esse dia já passou.');
  else if (!backOptions.length) blockers.push('Sem volta no mesmo dia depois da chegada. Tente outra ida ou outra data.');
  if (go && back && minutesThere < DAY_TRIP_MIN_HOURS * 60) warnings.push(`Só ${Math.floor(minutesThere / 60)}h${String(minutesThere % 60).padStart(2, '0')} no destino: quase não vale a viagem.`);
  if (goFit?.level === 'perde') warnings.push(`Ida: ${goFit.detail}`);
  if (backFit && backFit.level !== 'ideal') warnings.push(`Volta: ${backFit.detail}`);
  if (sug.lost > 0 && backFit?.level !== 'perde' && s.job) warnings.push(`${sug.lost} volta(s) do dia batem no seu expediente.`);
  const missed = plan.filter((p) => !p.start);
  if (missed.length) warnings.push(`Não cabe(m) no dia: ${missed.map((p) => p.spot.name).join(', ')}.`);
  if (input.mode === 'carro' && go && (go.arrive - go.depart) / HOUR > 3.5) warnings.push('Mais de 3h30 ao volante em cada sentido: dirigir cansado na volta é perigoso.');
  if (startOfDay(input.date) === startOfDay(s.now) && s.needs.energy - energy < 10) warnings.push(`Sua energia agora (${Math.round(s.needs.energy)}%) não aguenta o dia todo. Descanse antes ou faça menos passeios.`);
  const money = canPay(s, upfront, { type: 'saldo' });
  if (!money.ok && s.finance.balance < upfront) warnings.push(`Saldo baixo para pagar ${brl(upfront)} agora: use o cartão.`);

  return {
    input, fromCityId, km, travelers: n, goOptions, backOptions, go, back, arriveAt, leaveAt, minutesThere, plan,
    cost: { transport, upfront, spots: spotsCost, food, total, perPerson: Math.round(total / n) },
    energy, fatigue, goFit, backFit, homeAt, suggest: sug, fixture, warnings, blockers,
  };
}

/** Passeios sugeridos para o dia: os mais famosos que cabem no tempo. */
export function suggestDaySpots(cityId: string, max = 2) {
  return spotsIn(cityId).filter((x) => !isFood(x) && x.minutes <= 240).sort((a, b) => b.star - a.star || a.price - b.price).slice(0, max).map((x) => x.id);
}

// ---------- Reservar / cancelar ----------

export function bookDayTrip(s: GameState, input: DayTripInput, pay: PayMethod): Res {
  const q = quoteDayTrip(s, input);
  if (q.blockers.length) return fail(q.blockers[0]);
  if (!q.go || !q.back) return fail('Escolha a ida e a volta.');
  const check = canPay(s, q.cost.upfront, pay);
  if (!check.ok) return fail(check.error ?? 'Saldo/limite insuficiente.');
  const n = q.travelers;
  const ids: string[] = [];
  for (const o of [q.go, q.back]) {
    const before = s.bookings.length;
    const r = bookTransport(s, o, { passengers: n, companions: input.companions, seats: o.mode === 'carro' ? [] : freeSeats(o, n), travelClass: 'Econômica', baggage: 'mochila', pay, tripTag: q.fixture?.id });
    if (!r.ok) {
      // desfaz a ida (com reembolso parcial padrão) para não deixar meia viagem
      if (ids.length) cancelBooking(s, ids[0]);
      return fail(ids.length ? `A volta falhou (${r.msg}); a ida foi cancelada.` : r.msg);
    }
    ids.push(s.bookings[before].id);
  }
  let scheduled = 0;
  for (const p of q.plan) if (p.start && scheduleVisit(s, p.spot.id, p.start).ok) scheduled++;
  const list = ensureDayTrips(s);
  list.unshift({
    id: uid(s, 'bv'), cityId: input.cityId, fromCityId: q.fromCityId, date: startOfDay(input.date), mode: input.mode,
    goBookingId: ids[0], backBookingId: ids[1], spots: q.plan.filter((p) => p.start).map((p) => p.spot.id),
    companions: input.companions, estimate: q.cost.total, status: 'marcado', createdAt: s.now,
  });
  if (list.length > 40) list.length = 40;
  const city = cityById(input.cityId).name;
  notify(s, 'Bate e volta marcado 🚌', `${city} • ${fmtWeekdayDate(input.date)}: sai ${fmtTime(q.go.depart)}, volta ${fmtTime(q.back.depart)}.`, 'viagem');
  return { ok: true, msg: `Bate e volta para ${city} marcado! Ida ${fmtTime(q.go.depart)}, volta ${fmtTime(q.back.depart)}${q.homeAt ? `, em casa ~${fmtTime(q.homeAt)}` : ''}.${scheduled ? ` ${scheduled} passeio(s) na agenda.` : ''} Estimado: ${brl(q.cost.total)}.` };
}

export function cancelDayTrip(s: GameState, id: string): Res {
  const t = ensureDayTrips(s).find((x) => x.id === id);
  if (!t || t.status !== 'marcado') return fail('Não dá para cancelar.');
  const go = s.bookings.find((b) => b.id === t.goBookingId);
  if (go && go.status !== 'confirmada') return fail('A viagem já começou.');
  for (const bid of [t.goBookingId, t.backBookingId]) {
    const b = s.bookings.find((x) => x.id === bid);
    if (b?.status === 'confirmada') cancelBooking(s, bid);
  }
  s.commitments = s.commitments.filter((c) => !(c.kind === 'passeio' && c.cityId === t.cityId && !c.done && startOfDay(c.start) === t.date));
  t.status = 'cancelado';
  return { ok: true, msg: `Bate e volta para ${cityById(t.cityId).name} cancelado (passagens com a multa de sempre).` };
}

/** Rodado à meia-noite: fecha os bate e voltas que terminaram. */
export function dayTripsDaily(s: GameState) {
  for (const t of s.dayTrips ?? []) {
    if (t.status !== 'marcado') continue;
    const back = s.bookings.find((b) => b.id === t.backBookingId);
    if (!back || back.status === 'cancelada') { t.status = 'cancelado'; continue; }
    if (back.status !== 'concluida') continue;
    t.status = 'concluido';
    const done = t.spots.filter((id) => (s.tourism?.visits ?? []).some((v) => v.spotId === id && v.t >= t.date)).length;
    notify(s, 'Bate e volta concluído 🏠', `${cityById(t.cityId).name}: ${done ? `${done} passeio(s)` : 'sem passeios'}${t.companions.length ? ` com ${t.companions.length} pessoa(s)` : ''}. Volta para casa feita.`, 'viagem');
  }
  checkDestinationAchievements(s);
}

// ---------- Imperdíveis ----------

export interface HighlightStatus {
  h: Highlight;
  visited: boolean;
  km: number;
  inSeason: boolean;
  dayTrip: boolean;
  /** documento: null no Brasil */
  doc: { ok: boolean; msg: string } | null;
}

export function highlightStatus(s: GameState, h: Highlight): HighlightStatus {
  const home = s.character.homeCityId;
  const country = cityById(h.cityId).country;
  const month = dateParts(s.now).m;
  const km = roadKm(home, h.cityId);
  return {
    h,
    visited: visitsOf(s, h.spotId) > 0,
    km,
    inSeason: h.best.includes(month),
    dayTrip: country === cityById(home).country && km <= DAY_TRIP_MAX_KM && km >= DAY_TRIP_MIN_KM,
    doc: country === 'Brasil' ? null : docCheck(s, s.now + 30 * DAY, country),
  };
}

/** Quanto custa conhecer (estimativa do Planejar viagem, ida em ~30 dias). */
export function highlightEstimate(s: GameState, h: Highlight) {
  const start = startOfDay(s.now) + 30 * DAY;
  const d = newDraft(s, h.cityId, start, h.nights, { spots: [h.spotId] });
  const est = estimatePlan(s, d);
  return { total: est.total, go: d.go, nights: h.nights, currency: countryOf(cityById(h.cityId).country) };
}

export function highlightsProgress(s: GameState) {
  const count = (scope: Highlight['scope']) => {
    const list = HIGHLIGHTS.filter((h) => h.scope === scope);
    return { done: list.filter((h) => visitsOf(s, h.spotId) > 0).length, total: list.length };
  };
  return { brasil: count('brasil'), mundo: count('mundo') };
}

export function checkDestinationAchievements(s: GameState) {
  const p = highlightsProgress(s);
  if (p.brasil.done >= 1) unlock(s, 'imperdivel-1');
  if (p.brasil.done >= 5) unlock(s, 'imperdiveis-5');
  if (p.mundo.done >= 1) unlock(s, 'imperdivel-mundo');
  if (p.brasil.done + p.mundo.done >= 12) unlock(s, 'imperdiveis-12');
  const trips = (s.dayTrips ?? []).filter((t) => t.status === 'concluido').length;
  if (trips >= 1) unlock(s, 'bate-volta-1');
  if (trips >= 5) unlock(s, 'bate-volta-5');
}
