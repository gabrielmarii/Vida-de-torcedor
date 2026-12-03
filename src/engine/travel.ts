// Motor de viagens. As COMPANHIAS são reais, mas horários, preços, rotas,
// assentos e incidentes são GERADOS PELO SIMULADOR de forma determinística.

import { AIRLINES, BUS_CATEGORIES, BUS_COMPANIES, URBAN_MODES } from '../data/companies';
import { cityById, roadKm, haversineKm } from '../data/cities';
import { clubById } from '../data/clubs';
import { FUEL_PRICE } from '../data/lifestyle';
import { createRng, hashSeed } from './rng';
import { DAY, HOUR, MIN, daysBetween, fmtDateTime, fmtTime, startOfDay } from './time';
import type { Fixture, GameState, Leg, TransportOption, TravelBooking, UrbanMode } from './types';

const r5 = (m: number) => Math.round(m / 5) * 5;

function advanceMult(now: number, depart: number) {
  const d = daysBetween(now, depart);
  if (d < 2) return 2.3;
  if (d < 7) return 1.65;
  if (d < 14) return 1.3;
  if (d < 30) return 1.0;
  return 0.85;
}

// ---------- Avião ----------

export function searchFlights(fromCityId: string, toCityId: string, date: number, now: number): TransportOption[] {
  const from = cityById(fromCityId);
  const to = cityById(toCityId);
  if (fromCityId === toCityId) return [];
  const dist = haversineKm(from, to);
  const day = startOfDay(date);
  const out: TransportOption[] = [];
  for (const al of AIRLINES) {
    const serves = (code: string) => al.serves === 'all' || al.serves.includes(code);
    const origins = from.airports.filter((a) => serves(a.code));
    const dests = to.airports.filter((a) => serves(a.code));
    if (!origins.length || !dests.length) continue;
    const rng = createRng(hashSeed(al.id, fromCityId, toCityId, day));
    const count = rng.int(2, 4);
    for (let i = 0; i < count; i++) {
      const o = rng.pick(origins);
      const d = rng.pick(dests);
      const smallAirport = (c: string) => ['SJP', 'XAP', 'IZA', 'RAO', 'LDB', 'UDI', 'PLU'].includes(c);
      const needsConnection = dist > 1700 || smallAirport(o.code) || smallAirport(d.code) || rng.chance(0.2);
      const hub = al.hubs.find((h) => h !== o.code && h !== d.code) ?? null;
      const depMin = r5(rng.int(5 * 60 + 30, 22 * 60));
      const depart = day + depMin * MIN;
      const legs: Leg[] = [];
      let price = (170 + dist * 0.42) * al.priceMult * (0.85 + rng.next() * 0.4);
      if (needsConnection && hub) {
        const hubCity = hub;
        const leg1 = r5(dist * 0.55 / 12.5 + 45);
        const layover = r5(rng.int(50, 180));
        const leg2 = r5(dist * 0.6 / 12.5 + 45);
        const a1 = depart + leg1 * MIN;
        const d2 = a1 + layover * MIN;
        legs.push({ from: o.code, to: hubCity, depart, arrive: a1, flight: `${al.code} ${rng.int(1000, 9999)}` });
        legs.push({ from: hubCity, to: d.code, depart: d2, arrive: d2 + leg2 * MIN, flight: `${al.code} ${rng.int(1000, 9999)}` });
        price *= 0.9;
      } else {
        const dur = r5(dist / 12.5 + 40);
        legs.push({ from: o.code, to: d.code, depart, arrive: depart + dur * MIN, flight: `${al.code} ${rng.int(1000, 9999)}` });
      }
      if (depMin < 7 * 60 || depMin > 20 * 60) price *= 0.88;
      else if (depMin > 16 * 60 && depMin < 19 * 60) price *= 1.15;
      const taken = Array.from({ length: rng.int(40, 150) }, () => rng.int(1, 174));
      out.push({
        id: `F-${al.id}-${day}-${i}-${o.code}${d.code}`,
        mode: 'aviao',
        company: al.name,
        code: legs.map((l) => l.flight).join(' + '),
        fromCity: fromCityId,
        toCity: toCityId,
        fromTerminal: `${o.code} — ${o.name}`,
        toTerminal: `${d.code} — ${d.name}`,
        depart: legs[0].depart,
        arrive: legs[legs.length - 1].arrive,
        legs,
        price: Math.round(price * advanceMult(now, depart)),
        category: 'Econômica',
        stops: legs.length > 1 ? [`Conexão em ${legs[0].to}`] : [],
        seatsTotal: 174,
        seatsTaken: Array.from(new Set(taken)),
        transferMin: d.transferMin,
        distanceKm: Math.round(dist),
      });
    }
  }
  return out.sort((a, b) => a.depart - b.depart);
}

// ---------- Ônibus ----------

export function busCompaniesFor(fromCityId: string, toCityId: string) {
  const a = cityById(fromCityId).state;
  const b = cityById(toCityId).state;
  const list = BUS_COMPANIES.filter((c) => c.states.includes(a) && c.states.includes(b));
  if (list.length) return list;
  return roadKm(fromCityId, toCityId) <= 3200 ? [BUS_COMPANIES.find((c) => c.id === 'gontijo')!] : [];
}

export function searchBuses(fromCityId: string, toCityId: string, date: number, now: number): TransportOption[] {
  if (fromCityId === toCityId) return [];
  const km = roadKm(fromCityId, toCityId);
  if (km > 3200) return [];
  const from = cityById(fromCityId);
  const to = cityById(toCityId);
  const day = startOfDay(date);
  const out: TransportOption[] = [];
  for (const co of busCompaniesFor(fromCityId, toCityId)) {
    const rng = createRng(hashSeed(co.id, fromCityId, toCityId, day));
    const count = km < 500 ? rng.int(3, 6) : rng.int(1, 3);
    for (let i = 0; i < count; i++) {
      const catId = rng.pick(co.categories);
      const cat = BUS_CATEGORIES.find((c) => c.id === catId)!;
      const depMin = r5(rng.int(5 * 60, 23 * 60 + 30));
      const depart = day + depMin * MIN;
      const nStops = Math.floor(km / 280);
      const dur = r5((km / 68) * 60 + nStops * 25);
      const stops = Array.from({ length: Math.min(nStops, 6) }, (_, k) => `Parada de apoio (km ${Math.round(((k + 1) * km) / (nStops + 1))})`);
      const taken = Array.from({ length: rng.int(5, cat.seats - 3) }, () => rng.int(1, cat.seats));
      const price = (22 + km * 0.21) * cat.mult * (0.9 + rng.next() * 0.25) * (advanceMult(now, depart) > 2 ? 1.15 : 1);
      out.push({
        id: `B-${co.id}-${day}-${i}`,
        mode: 'onibus',
        company: co.name,
        code: `${co.id.toUpperCase().slice(0, 3)}-${rng.int(100, 999)}`,
        fromCity: fromCityId,
        toCity: toCityId,
        fromTerminal: from.busStation,
        toTerminal: to.busStation,
        depart,
        arrive: depart + dur * MIN,
        legs: [{ from: from.busStation, to: to.busStation, depart, arrive: depart + dur * MIN }],
        price: Math.round(price),
        category: cat.name,
        stops,
        seatsTotal: cat.seats,
        seatsTaken: Array.from(new Set(taken)),
        transferMin: 25,
        distanceKm: km,
      });
    }
  }
  return out.sort((a, b) => a.depart - b.depart);
}

// ---------- Carro ----------

export function carTrip(s: GameState, fromCityId: string, toCityId: string, depart: number) {
  const km = roadKm(fromCityId, toCityId);
  const car = s.car;
  const kmPerL = car?.kmPerL ?? 12;
  const liters = km / kmPerL;
  const fuel = Math.round(liters * FUEL_PRICE);
  const states = [cityById(fromCityId).state, cityById(toCityId).state];
  const tollRate = states.some((x) => ['SP', 'RJ', 'PR', 'RS'].includes(x)) ? 0.11 : 0.05;
  const tolls = Math.round(km * tollRate);
  const stops = Math.floor(km / 250);
  const dur = r5((km / 82) * 60 + stops * 30);
  const option: TransportOption = {
    id: `C-${fromCityId}-${toCityId}-${depart}`,
    mode: 'carro',
    company: car ? car.name : 'Carro próprio',
    code: 'Rodovia',
    fromCity: fromCityId,
    toCity: toCityId,
    fromTerminal: cityById(fromCityId).name,
    toTerminal: cityById(toCityId).name,
    depart,
    arrive: depart + dur * MIN,
    legs: [{ from: cityById(fromCityId).name, to: cityById(toCityId).name, depart, arrive: depart + dur * MIN }],
    price: fuel + tolls,
    category: 'Carro',
    stops: Array.from({ length: Math.min(stops, 5) }, (_, k) => `Parada para descanso ${k + 1}`),
    seatsTotal: 5,
    seatsTaken: [],
    transferMin: 15,
    distanceKm: km,
  };
  return { option, km, fuel, tolls, liters, durationMin: dur };
}

// ---------- Caravanas ----------

export function caravansFor(s: GameState, f: Fixture): TransportOption[] {
  const myClub = s.character.clubId;
  const home = s.character.homeCityId;
  const stadiumCity = clubById(f.home).cityId;
  if (f.home === myClub && stadiumCity === home) return [];
  if (f.home !== myClub && f.away !== myClub) return [];
  const km = roadKm(home, stadiumCity);
  if (km < 80 || km > 2600) return [];
  const rng = createRng(hashSeed('caravana', f.id, home));
  const dur = r5((km / 65) * 60 + Math.floor(km / 280) * 25);
  const arriveTarget = f.kickoff - rng.int(3, 6) * HOUR;
  const depart = r5((arriveTarget - dur * MIN) / MIN) * MIN;
  const back = f.kickoff + 3 * HOUR;
  const club = clubById(myClub);
  const groups = [`Caravana da Torcida ${club.name} — ${cityById(home).name}`, `Excursão Amigos do ${club.short}`];
  return groups.slice(0, km > 1200 ? 1 : 2).map((g, i) => ({
    id: `K-${f.id}-${i}`,
    mode: 'caravana' as const,
    company: g,
    code: `Ida e volta • retorno ${fmtTime(back)}`,
    fromCity: home,
    toCity: stadiumCity,
    fromTerminal: i === 0 ? 'Ponto de encontro: sede da torcida' : 'Ponto de encontro: praça central',
    toTerminal: `${club.stadium === clubById(f.home).stadium ? club.stadium : clubById(f.home).stadium}`,
    depart: depart - i * HOUR,
    arrive: depart - i * HOUR + dur * MIN,
    legs: [
      { from: cityById(home).name, to: cityById(stadiumCity).name, depart: depart - i * HOUR, arrive: depart - i * HOUR + dur * MIN },
      { from: cityById(stadiumCity).name, to: cityById(home).name, depart: back, arrive: back + dur * MIN },
    ],
    price: Math.round((30 + km * 0.16) * (i === 0 ? 1 : 1.15) * 2),
    category: 'Ônibus fretado (ida e volta)',
    stops: ['Parada para lanche'],
    seatsTotal: 46,
    seatsTaken: Array.from(new Set(Array.from({ length: rng.int(10, 38) }, () => rng.int(1, 46)))),
    transferMin: 0,
    distanceKm: km,
  }));
}

// ---------- Inteligência: recomendação e chegada ----------

export function recommendModes(fromCityId: string, toCityId: string) {
  const km = roadKm(fromCityId, toCityId);
  if (km === 0) return { km, primary: 'urbano', text: 'Mesma cidade: use aplicativo, táxi ou transporte urbano.' };
  if (km < 300) return { km, primary: 'carro', text: `Viagem curta (${km} km): carro ou ônibus são as melhores opções.` };
  if (km < 900) return { km, primary: 'onibus', text: `Viagem média (${km} km): ônibus (especialmente leito à noite) ou avião.` };
  return { km, primary: 'aviao', text: `Viagem longa (${km} km): avião é o mais indicado; ônibus é mais barato, porém muito demorado.` };
}

export function urbanCost(mode: UrbanMode, baseMin: number) {
  const m = URBAN_MODES.find((u) => u.id === mode)!;
  return { price: Math.round(m.base + m.perMin * baseMin), minutes: Math.round(baseMin * m.timeMult) };
}

/** Tempo base (sem modal) do centro/terminal até o estádio. */
export const STADIUM_BASE_MIN = 30;

export interface ArrivalCheck {
  ok: boolean;
  level: 'ok' | 'apertado' | 'atrasado';
  arriveStadium: number;
  marginMin: number;
  message: string;
}

/** Cruza chegada do transporte + deslocamento até o estádio com o horário do jogo. */
export function checkArrival(arrive: number, transferMin: number, f: Fixture, urbanMode: UrbanMode = 'uber'): ArrivalCheck {
  const urban = urbanCost(urbanMode, STADIUM_BASE_MIN);
  const arriveStadium = arrive + (transferMin + urban.minutes) * MIN;
  const margin = Math.round((f.kickoff - arriveStadium) / MIN);
  if (margin < 0) {
    return { ok: false, level: 'atrasado', arriveStadium, marginMin: margin, message: `⚠️ Você chegará ao estádio por volta de ${fmtDateTime(arriveStadium)}, ${Math.abs(margin)} min DEPOIS do início da partida.` };
  }
  if (margin < 60) {
    return { ok: true, level: 'apertado', arriveStadium, marginMin: margin, message: `Chegada apertada: só ${margin} min de folga antes do apito inicial.` };
  }
  return { ok: true, level: 'ok', arriveStadium, marginMin: margin, message: `Chegada ao estádio prevista para ${fmtDateTime(arriveStadium)} (${Math.round(margin / 60)}h de folga).` };
}

/** Partidas com ingresso que podem ser afetadas por uma opção de transporte. */
export function matchesAffectedBy(s: GameState, opt: TransportOption) {
  const res: { fixture: Fixture; check: ArrivalCheck }[] = [];
  for (const t of s.tickets) {
    if (t.status !== 'valido') continue;
    const f = s.league.fixtures.find((x) => x.id === t.fixtureId);
    if (!f) continue;
    if (clubById(f.home).cityId !== opt.toCity) continue;
    if (opt.depart > f.kickoff || f.kickoff - opt.arrive > 3 * DAY) continue;
    res.push({ fixture: f, check: checkArrival(opt.arrive, opt.transferMin, f, t.urbanMode) });
  }
  return res;
}

/** Onde o jogador estará num instante, segundo as viagens compradas. */
export function plannedCityAt(s: GameState, t: number): { cityId: string; transit: boolean; arrive?: number; transferMin?: number } {
  let city = s.location.cityId;
  let lastArrive: number | undefined;
  let transfer: number | undefined;
  const active = s.bookings
    .filter((b) => ['confirmada', 'em-andamento', 'concluida'].includes(b.status))
    .flatMap((b) => b.option.legs.map((l, i) => ({ b, l, last: i === b.option.legs.length - 1 || b.option.mode === 'caravana' })))
    .sort((a, b) => a.l.depart - b.l.depart);
  for (const { b, l } of active) {
    const dep = l.depart + (b.delayMin ?? 0) * MIN;
    const arr = l.arrive + (b.delayMin ?? 0) * MIN;
    if (arr <= s.now) continue; // já refletido em s.location
    if (dep > t) break;
    if (arr > t) return { cityId: city, transit: true };
    // caravana: perna de volta retorna para casa
    const isReturn = b.option.mode === 'caravana' && l === b.option.legs[1];
    city = isReturn ? b.option.fromCity : b.option.toCity;
    lastArrive = arr;
    transfer = b.option.transferMin;
  }
  return { cityId: city, transit: false, arrive: lastArrive, transferMin: transfer };
}

export function bookingLabel(b: TravelBooking) {
  const o = b.option;
  const modes = { aviao: '✈️', onibus: '🚌', carro: '🚗', caravana: '🚐' };
  return `${modes[o.mode]} ${cityById(o.fromCity).name} → ${cityById(o.toCity).name}`;
}
