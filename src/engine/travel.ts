// Motor de viagens. As COMPANHIAS são reais, mas horários, preços, rotas,
// assentos e incidentes são GERADOS PELO SIMULADOR de forma determinística.

import { styleSpeed, tripFuelEstimate } from './carUse';
import { venueOf } from './world';
import { AIRLINES, BUS_CATEGORIES, BUS_COMPANIES, URBAN_MODES } from '../data/companies';
import { cityById, crossesBorder, roadKm, haversineKm, TRAIN_STATIONS } from '../data/cities';
import { schengenPair } from '../data/international';
import { clubById } from '../data/clubs';
import { torcidaById } from '../data/torcidas';
import { torcidaActive, torcidaCaravanOff } from './torcida';
import { FUEL_PRICE } from '../data/lifestyle';
import { createRng, hashSeed } from './rng';
import { BUS_KMH, CAR_KMH, busRoadStops, carRoadStops, carStopKind, roadStopLabel, stopsMinutes, type CarStopPick } from './roadStops';
import { DAY, HOUR, MIN, WEEKDAYS_SHORT, daysBetween, fmtDateTime, fmtTime, startOfDay, weekday } from './time';
import { isRemote, shiftsBetween } from './work';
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

/** Abaixo disso (linha reta) não existe voo comercial entre as cidades. */
export const MIN_FLIGHT_KM = 200;

/** Cidades sem aeroporto próprio: avisa quanto tempo de estrada até o aeroporto. */
const roadNote = (min: number, city: string) => (min >= 90 ? ` • a ~${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')} de estrada de ${city}` : '');

/** Fila de imigração/aduana na chegada de um voo internacional. */
export const IMMIGRATION_MIN = 40;
/** Parada na fronteira (aduana) numa viagem por terra. */
export const BORDER_MIN = 90;

export function searchFlights(fromCityId: string, toCityId: string, date: number, now: number): TransportOption[] {
  const from = cityById(fromCityId);
  const to = cityById(toCityId);
  if (fromCityId === toCityId) return [];
  const dist = haversineKm(from, to);
  // Trechos curtos (ex.: Itapetininga → São Paulo) não têm voo: vá de ônibus ou carro.
  if (dist < MIN_FLIGHT_KM) return [];
  const day = startOfDay(date);
  const out: TransportOption[] = [];
  const intl = from.country !== to.country;
  for (const al of AIRLINES) {
    const domestic = (code: string) => al.serves === 'all' || al.serves.includes(code);
    // internacional: no Brasil, sai de um portão internacional (direto) ou de
    // um aeroporto doméstico da mesma companhia (com conexão); fora, só destinos da rota
    const serves = (code: string, c: typeof from) => intl
      ? (c.country === 'Brasil' ? domestic(code) || !!al.intl?.gateways.includes(code) : !!al.intl?.dest.includes(code))
      : c.country === 'Brasil' ? domestic(code) : !!al.local?.includes(code);
    const origins = from.airports.filter((a) => serves(a.code, from));
    const dests = to.airports.filter((a) => serves(a.code, to) && !origins.every((o) => o.code === a.code));
    if (!origins.length || !dests.length) continue;
    const rng = createRng(hashSeed(al.id, fromCityId, toCityId, day));
    const count = rng.int(2, 4);
    for (let i = 0; i < count; i++) {
      const o = rng.pick(origins);
      const d = rng.pick(dests.filter((x) => x.code !== o.code).length ? dests.filter((x) => x.code !== o.code) : dests);
      const smallAirport = (c: string) => ['SJP', 'XAP', 'IZA', 'RAO', 'LDB', 'UDI', 'PLU', 'CXJ', 'JJG', 'BYO', 'JJD', 'CUZ'].includes(c);
      const brSide = intl ? (from.country === 'Brasil' ? o.code : to.country === 'Brasil' ? d.code : null) : null;
      // destinos que a companhia só atende passando pelo hub dela no exterior (ex.: TAP via Lisboa)
      const foreignSide = intl && brSide ? (brSide === o.code ? d.code : o.code) : null;
      const via = foreignSide ? al.intl?.via?.[foreignSide] : undefined;
      const direct = intl ? (!brSide || !!al.intl?.gateways.includes(brSide)) && !via : false;
      const needsConnection = via ? true : intl ? !direct || rng.chance(0.15) : dist > 1700 || smallAirport(o.code) || smallAirport(d.code) || rng.chance(0.2);
      const hub = via ?? (intl && brSide
        ? (al.intl!.gateways.find((h) => h !== o.code && h !== d.code) ?? al.hubs.find((h) => h !== o.code && h !== d.code) ?? null)
        : al.hubs.find((h) => h !== o.code && h !== d.code) ?? null);
      if (intl && !direct && !hub) continue;
      const depMin = r5(rng.int(5 * 60 + 30, 22 * 60));
      const depart = day + depMin * MIN;
      const legs: Leg[] = [];
      // longa distância: o preço por km cai depois de 4.000 km
      let price = (170 + Math.min(dist, 4000) * 0.42 + Math.max(0, dist - 4000) * 0.16) * al.priceMult * (0.85 + rng.next() * 0.4);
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
      // internacional: tarifa maior, taxa de embarque internacional e fila da imigração na chegada
      if (al.lowcost) price = (75 + Math.min(dist, 2600) * 0.26) * al.priceMult * (0.85 + rng.next() * 0.4);
      else if (intl) price = price * 1.3 + 95;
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
        fromTerminal: `${o.code} — ${o.name}${roadNote(o.transferMin, from.name)}`,
        toTerminal: `${d.code} — ${d.name}${roadNote(d.transferMin, to.name)}`,
        depart: legs[0].depart,
        arrive: legs[legs.length - 1].arrive,
        legs,
        price: Math.round(price * advanceMult(now, depart)),
        category: 'Econômica',
        stops: legs.length > 1 ? [`Conexão em ${legs[0].to}`] : [],
        seatsTotal: 174,
        seatsTaken: Array.from(new Set(taken)),
        transferMin: d.transferMin + (intl ? IMMIGRATION_MIN : 0),
        fromTransferMin: o.transferMin,
        distanceKm: Math.round(dist),
      });
    }
  }
  return out.sort((a, b) => a.depart - b.depart);
}

// ---------- Ônibus ----------

/** Fronteira com fila e aduana (dentro do Schengen não tem). */
const hasBorder = (a: string, b: string) => crossesBorder(a, b) && !schengenPair(cityById(a).country, cityById(b).country);

export function busCompaniesFor(fromCityId: string, toCityId: string) {
  const a = cityById(fromCityId).state;
  const b = cityById(toCityId).state;
  if (crossesBorder(fromCityId, toCityId)) return BUS_COMPANIES.filter((c) => c.intl && c.states.includes(a) && c.states.includes(b));
  const list = BUS_COMPANIES.filter((c) => !c.intl && c.states.includes(a) && c.states.includes(b) && (!c.cities || (c.cities.includes(fromCityId) && c.cities.includes(toCityId))));
  if (list.length) return list;
  // fora do Brasil não há linha das viações brasileiras
  if (cityById(fromCityId).country !== 'Brasil' || cityById(toCityId).country !== 'Brasil') return [];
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
    // trem: só até ~1.300 km e entre cidades com estação
    const rail = !!co.rail;
    if (rail && (km > 1300 || !TRAIN_STATIONS[fromCityId] || !TRAIN_STATIONS[toCityId])) continue;
    const rng = createRng(hashSeed(co.id, fromCityId, toCityId, day));
    const count = rail ? rng.int(3, 7) : km < 500 ? rng.int(3, 6) : rng.int(1, 3);
    for (let i = 0; i < count; i++) {
      const catId = rng.pick(co.categories);
      const cat = BUS_CATEGORIES.find((c) => c.id === catId)!;
      const depMin = r5(rng.int(5 * 60, 23 * 60 + 30));
      const depart = day + depMin * MIN;
      const border = hasBorder(fromCityId, toCityId);
      // viagens longas param em postos de estrada (1, 2 ou 3 conforme a distância); curtas vão direto
      const roadStops = rail ? [] : busRoadStops(`${co.id}-${fromCityId}-${toCityId}-${day}-${i}`, km, (km / BUS_KMH) * 60);
      const dur = rail ? r5((km / 165) * 60 + 25 + (border ? 30 : 0)) : r5((km / BUS_KMH) * 60 + stopsMinutes(roadStops) + (border ? BORDER_MIN : 0));
      const stops = roadStops.map(roadStopLabel);
      if (border) stops.splice(Math.floor(stops.length / 2), 0, 'Aduana na fronteira (documentos de todos)');
      const taken = Array.from({ length: rng.int(5, cat.seats - 3) }, () => rng.int(1, cat.seats));
      const eur = !!TRAIN_STATIONS[fromCityId] && !!TRAIN_STATIONS[toCityId];
      const base = rail ? 40 + km * 0.62 : eur ? 12 + km * 0.14 : 22 + km * 0.21;
      const price = base * (border && !eur ? 1.25 : 1) * cat.mult * (0.9 + rng.next() * 0.25) * (advanceMult(now, depart) > 2 ? 1.15 : 1);
      const fromTerm = rail ? TRAIN_STATIONS[fromCityId] : from.busStation;
      const toTerm = rail ? TRAIN_STATIONS[toCityId] : to.busStation;
      out.push({
        id: `B-${co.id}-${day}-${i}`,
        mode: 'onibus',
        company: co.name,
        code: `${co.id.toUpperCase().slice(0, 3)}-${rng.int(100, 999)}`,
        fromCity: fromCityId,
        toCity: toCityId,
        fromTerminal: fromTerm,
        toTerminal: toTerm,
        depart,
        arrive: depart + dur * MIN,
        legs: [{ from: fromTerm, to: toTerm, depart, arrive: depart + dur * MIN }],
        price: Math.round(price),
        category: cat.name,
        stops,
        seatsTotal: cat.seats,
        seatsTaken: Array.from(new Set(taken)),
        transferMin: rail ? 20 : 25,
        fromTransferMin: rail ? 20 : 25,
        distanceKm: km,
        roadStops,
      });
    }
  }
  return out.sort((a, b) => a.depart - b.depart);
}

// ---------- Carro ----------

/** Carta Verde: seguro obrigatório para entrar de carro nos países do Mercosul. */
export const CARTA_VERDE = 120;

/** Carro usado na viagem: o próprio (padrão) ou um alugado. */
export interface TripVehicle { name: string; kmPerL: number; rentalId?: string }

export function carTrip(s: GameState, fromCityId: string, toCityId: string, depart: number, vehicle?: TripVehicle, picks?: (CarStopPick | undefined)[]) {
  const km = roadKm(fromCityId, toCityId);
  const car = s.car;
  const kmPerL = vehicle?.kmPerL ?? car?.kmPerL ?? 12;
  // carro próprio: consumo real (combustível, estilo de direção) e preço do posto na origem
  const own = !vehicle && car ? tripFuelEstimate(s, km, fromCityId) : null;
  const liters = own ? own.liters : km / kmPerL;
  const fuel = own ? own.cost : Math.round(liters * FUEL_PRICE);
  const states = [cityById(fromCityId).state, cityById(toCityId).state];
  const tollRate = states.some((x) => ['SP', 'RJ', 'PR', 'RS'].includes(x)) ? 0.11 : 0.05;
  const border = crossesBorder(fromCityId, toCityId);
  // fora do Brasil: Carta Verde (seguro obrigatório no Mercosul) e parada na aduana
  const tag = s.garage?.tag ? 0.95 : 1;
  const tolls = Math.round(km * tollRate * tag) + (border ? CARTA_VERDE : 0);
  // paradas escolhidas por você (sem escolha, o jogo sugere um posto a cada ~2h30 de estrada)
  const roadStops = carRoadStops(fromCityId, toCityId, km, picks);
  const dur = r5((km / (CAR_KMH * styleSpeed(s))) * 60 + stopsMinutes(roadStops) + (border ? BORDER_MIN : 0));
  const option: TransportOption = {
    id: `C-${fromCityId}-${toCityId}-${depart}${vehicle?.rentalId ? `-${vehicle.rentalId}` : ''}`,
    mode: 'carro',
    company: vehicle ? vehicle.name : car ? car.name : 'Carro próprio',
    code: 'Rodovia',
    fromCity: fromCityId,
    toCity: toCityId,
    fromTerminal: cityById(fromCityId).name,
    toTerminal: cityById(toCityId).name,
    depart,
    arrive: depart + dur * MIN,
    legs: [{ from: cityById(fromCityId).name, to: cityById(toCityId).name, depart, arrive: depart + dur * MIN }],
    price: fuel + tolls,
    category: vehicle?.rentalId ? 'Carro alugado' : 'Carro',
    stops: [...roadStops.map((x) => `${carStopKind(x.kind).emoji} ${roadStopLabel(x)}`), ...(border ? ['Aduana na fronteira + Carta Verde'] : [])],
    seatsTotal: 5,
    seatsTaken: [],
    transferMin: 15,
    distanceKm: km,
    roadStops,
    tolls,
    ...(vehicle?.rentalId ? { rentalId: vehicle.rentalId } : {}),
  };
  return { option, km, fuel, tolls, liters, durationMin: dur };
}

// ---------- Caravanas ----------

export function caravansFor(s: GameState, f: Fixture): TransportOption[] {
  const myClub = s.character.clubId;
  const home = s.character.homeCityId;
  const stadiumCity = venueOf(f).cityId;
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
  const org = torcidaActive(s) && s.torcida?.clubId === myClub ? torcidaById(s.torcida.orgId) : undefined;
  const groups = [org ? `Caravana oficial ${org.name}` : `Caravana da Torcida ${club.name} — ${cityById(home).name}`, `Excursão Amigos do ${club.short}`];
  return groups.slice(0, km > 1200 ? 1 : 2).map((g, i) => ({
    id: `K-${f.id}-${i}`,
    mode: 'caravana' as const,
    company: g,
    code: `Ida e volta • retorno ${fmtTime(back)}`,
    fromCity: home,
    toCity: stadiumCity,
    fromTerminal: i === 0 ? (org ? `Ponto de encontro: sede da ${org.short}` : 'Ponto de encontro: sede da torcida') : 'Ponto de encontro: praça central',
    toTerminal: `${club.stadium === venueOf(f).stadium ? club.stadium : venueOf(f).stadium}`,
    depart: depart - i * HOUR,
    arrive: depart - i * HOUR + dur * MIN,
    legs: [
      { from: cityById(home).name, to: cityById(stadiumCity).name, depart: depart - i * HOUR, arrive: depart - i * HOUR + dur * MIN },
      { from: cityById(stadiumCity).name, to: cityById(home).name, depart: back, arrive: back + dur * MIN },
    ],
    price: Math.round((30 + km * 0.16) * (i === 0 ? 1 : 1.15) * 2 * (i === 0 && org ? 1 - torcidaCaravanOff(s) : 1)),
    category: i === 0 && org ? 'Ônibus fretado da organizada (ida e volta)' : 'Ônibus fretado (ida e volta)',
    stops: i === 0 && org ? ['Parada para lanche', 'Bateria e cantoria no corredor'] : ['Parada para lanche'],
    seatsTotal: 46,
    seatsTaken: Array.from(new Set(Array.from({ length: rng.int(10, 38) }, () => rng.int(1, 46)))),
    transferMin: 0,
    distanceKm: km,
    ...(i === 0 && org ? { orgId: org.id } : {}),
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
    if (venueOf(f).cityId !== opt.toCity) continue;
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

// ---------- Volta x trabalho ----------

/** Horas entre chegar em casa e o início do próximo expediente que o jogo recomenda. */
export const IDEAL_REST_HOURS = 9;
/** Do terminal até a porta de casa, além do deslocamento terminal → centro. */
export const HOME_EXTRA_MIN = 30;
/** Atraso que acontece com alguma frequência em cada meio de transporte. */
export const TYPICAL_DELAY_MIN: Record<TransportOption['mode'], number> = { aviao: 120, onibus: 100, carro: 60, caravana: 90 };

export type WorkFitLevel = 'ideal' | 'ok' | 'apertado' | 'risco' | 'perde';

export interface WorkFit {
  level: WorkFitLevel;
  arriveHome: number;
  shiftStart: number | null;
  /** minutos entre chegar em casa e o início do expediente */
  marginMin: number | null;
  label: string;
  detail: string;
}

export const WORKFIT_TONE: Record<WorkFitLevel, 'good' | 'warn' | 'bad'> = { ideal: 'good', ok: 'good', apertado: 'warn', risco: 'bad', perde: 'bad' };

const hfmt = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
};

/**
 * Compara uma viagem com a escala de trabalho.
 * - Se o trajeto cruza um expediente, você perde (parte d)o trabalho.
 * - Se a viagem termina em casa, mede a folga até o próximo expediente
 *   (ideal: chegar 9h antes, para dormir e descansar).
 */
export function workFit(s: GameState, o: TransportOption): WorkFit | null {
  const job = s.job;
  if (!job) return null;
  const home = s.character.homeCityId;
  const remote = isRemote(job);
  const toHome = o.toCity === home;
  const leaveHome = o.fromCity === home ? o.depart - ((o.fromTransferMin ?? o.transferMin) + HOME_EXTRA_MIN) * MIN : o.depart;
  const arriveHome = toHome ? o.arrive + (o.transferMin + HOME_EXTRA_MIN) * MIN : o.arrive;
  const clash = shiftsBetween(job, leaveHome, arriveHome).find((w) => w[1] > s.now);
  if (clash && !remote) {
    const lateMin = Math.round((arriveHome - clash[0]) / MIN);
    const day = `${WEEKDAYS_SHORT[weekday(clash[0])]} ${fmtTime(clash[0])}–${fmtTime(clash[1])}`;
    return {
      level: 'perde', arriveHome, shiftStart: clash[0], marginMin: -lateMin, label: '✕ Perde o trabalho',
      detail: leaveHome > clash[0]
        ? `Você precisa sair durante o expediente (${day}) e leva falta.`
        : toHome && arriveHome < clash[1]
          ? `Chega em casa ~${fmtTime(arriveHome)}, ${hfmt(lateMin)} depois do início do expediente (${day}): conta como falta.`
          : `Você ainda estará viajando no expediente (${day}) e leva falta.`,
    };
  }
  if (!toHome) return null;
  const next = shiftsBetween(job, arriveHome, arriveHome + 8 * DAY).find((w) => w[0] >= arriveHome);
  if (!next) return { level: 'ideal', arriveHome, shiftStart: null, marginMin: null, label: '✓ Sem trabalho na volta', detail: `Chega em casa ${fmtTime(arriveHome)} e não há expediente nos próximos dias.` };
  const margin = Math.round((next[0] - arriveHome) / MIN);
  const shift = `${WEEKDAYS_SHORT[weekday(next[0])]} ${fmtTime(next[0])}`;
  const delay = TYPICAL_DELAY_MIN[o.mode];
  const base = `Chega em casa ~${fmtTime(arriveHome)} (${WEEKDAYS_SHORT[weekday(arriveHome)]}), ${hfmt(margin)} antes do trabalho (${shift}).`;
  if (margin >= IDEAL_REST_HOURS * 60) return { level: 'ideal', arriveHome, shiftStart: next[0], marginMin: margin, label: `✓ ${hfmt(margin)} antes do trabalho`, detail: `${base} Dá para dormir bem.` };
  if (margin >= 6 * 60) return { level: 'ok', arriveHome, shiftStart: next[0], marginMin: margin, label: `${hfmt(margin)} antes • pouco sono`, detail: `${base} Menos que as ${IDEAL_REST_HOURS}h ideais: você dorme pouco.` };
  if (margin > delay) return { level: 'apertado', arriveHome, shiftStart: next[0], marginMin: margin, label: `⚠ Apertado: ${hfmt(margin)}`, detail: `${base} Vai trabalhar cansado e sem dormir direito.` };
  return { level: 'risco', arriveHome, shiftStart: next[0], marginMin: margin, label: `⚠ Risco de atraso: ${hfmt(margin)}`, detail: `${base} Um atraso comum (até ${delay} min) faz você chegar atrasado ou faltar.` };
}

/** Escolhe as melhores voltas: as que respeitam as 9h e as mais apertadas. */
export function returnSuggestions(s: GameState, list: TransportOption[]) {
  const avail = list.filter((o) => o.depart > s.now);
  const fits = avail.map((o) => ({ o, fit: workFit(s, o) })).filter((x): x is { o: TransportOption; fit: WorkFit } => !!x.fit);
  const ideal = fits.filter((x) => x.fit.level === 'ideal');
  // a que deixa mais tempo no destino (sai mais tarde) e a mais barata
  const latestIdeal = ideal.slice().sort((a, b) => b.o.depart - a.o.depart)[0];
  const cheapestIdeal = ideal.slice().sort((a, b) => a.o.price - b.o.price)[0];
  const tight = fits.filter((x) => x.fit.level === 'ok' || x.fit.level === 'apertado' || x.fit.level === 'risco').sort((a, b) => (b.fit.marginMin ?? 0) - (a.fit.marginMin ?? 0));
  const lost = fits.filter((x) => x.fit.level === 'perde').length;
  return { latestIdeal, cheapestIdeal: cheapestIdeal && cheapestIdeal.o.id !== latestIdeal?.o.id ? cheapestIdeal : undefined, tight: tight.slice(0, 3), lost, any: fits.length > 0 };
}
