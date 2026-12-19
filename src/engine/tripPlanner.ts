// Planejador de viagens de vários dias: estima quanto custa ficar X dias numa
// cidade (passagem, hospedagem, locomoção diária, comida, passeios e jogo),
// monta pacotes prontos com desconto e, quando reservado, cobra a locomoção
// de cada dia da viagem conforme o meio escolhido (metrô, app, ônibus...).
// Preços são SIMULADOS; companhias e lugares são os já usados no jogo.
import { cityById, roadKm } from '../data/cities';
import { countryOf } from '../data/international';
import { spotById, spotsIn, isFood, type Spot } from '../data/attractions';
import { FUEL_PRICE } from '../data/lifestyle';
import { PACKAGE_TEMPLATES, type PackageTemplate } from '../data/tripPackages';
import { docCheck } from './abroad';
import { cityFoodFactor, mealDailyCost as foodDailyCost } from './food';
import { carStopKind } from './roadStops';
import { BUS_STOP_MENU } from './roadStopsRun';
import { IOF_CARD } from '../data/international';
import { passCovers } from './seasonPass';
import { bookStay, bookTransport, buyTicket, salesOpen, sectorsFor, transportTotal, type Res, MAX_TICKETS } from './actions';
import { canPay, charge, cardAvailable, type PayMethod } from './finance';
import { searchStays } from './lodging';
import { searchRentals, rentalPlaces } from './rental';
import { stayOff, travelOff } from './socio';
import { DAY, HOUR, dayKey, fmtDate, startOfDay, weekday } from './time';
import { scheduleVisit, slotsFor } from './tourism';
import { carTrip, searchBuses, searchFlights, urbanCost, MIN_FLIGHT_KM } from './travel';
import type { Fixture, GameState, Stay, TransportOption } from './types';
import { clamp, notify, uid } from './util';
import { hashSeed } from './rng';
import { isFamily, shortName } from './people';
import { friendLevel } from './friends';
import { venueOf } from './world';
import { shiftOn, vacationLeft } from './work';

export type GoMode = 'aviao' | 'onibus' | 'carro';
export type StayChoice = 'hostel' | 'pousada' | 'hotel' | 'apartamento' | 'casa' | 'amigos';
export type FoodStyle = 'cozinhar' | 'economico' | 'medio' | 'turistao';
export type LocalMode = 'metro' | 'onibus' | 'app' | 'taxi' | 'a-pe' | 'aluguel' | 'proprio';

export interface TripDraft {
  cityId: string;
  fromCityId: string;
  /** início do dia de ida */
  start: number;
  /** noites no destino (0 = bate-volta) */
  nights: number;
  companions: string[];
  go: GoMode;
  stay: StayChoice;
  food: FoodStyle;
  /** meio de locomoção em cada dia (nights + 1 posições) */
  local: LocalMode[];
  /** deslocamentos por dia dentro da cidade (ida e volta contam 2) */
  rides: number;
  spots: string[];
  fixtureIds: string[];
  /** trecho só de ida: o torcedor segue para outra cidade (sem passagem de volta) */
  oneWay?: boolean;
  /** já está na cidade (continua do trecho anterior): sem passagem de ida */
  skipOut?: boolean;
  /** para onde volta no fim (padrão: cidade de saída) */
  returnTo?: string;
  /** por terra: só trem ou só ônibus (Eurotrip); padrão = o mais barato */
  via?: 'trem' | 'bus';
  /** meio da volta, se diferente da ida (Eurotrip: chega de trem, volta de avião) */
  backGo?: GoMode;
  backVia?: 'trem' | 'bus';
}

export interface TripPlan {
  id: string;
  name: string;
  draft: TripDraft;
  status: 'rascunho' | 'reservado' | 'em-viagem' | 'concluido' | 'cancelado';
  createdAt: number;
  estimate: number;
  packageId?: string;
  discount?: number;
  /** viagens do mesmo pacote (ex.: Mundial de Clubes) */
  groupId?: string;
  bookingIds: string[];
  stayId?: string;
  /** locomoção cobrada dia a dia durante a viagem */
  localSpent: number;
  chargedDays: string[];
  /** resumo no fim: gasto real */
  spent?: number;
}

export interface PlanLine { id: 'ida' | 'volta' | 'translado' | 'paradas' | 'hospedagem' | 'locomocao' | 'aluguel' | 'comida' | 'passeios' | 'jogos' | 'imprevistos'; label: string; detail: string; amount: number }
export interface PlanDay { t: number; label: string; mode: LocalMode; local: number; food: number; spots: Spot[]; fixtures: Fixture[]; total: number }

export interface PlanEstimate {
  draft: TripDraft;
  travelers: number;
  days: number;
  end: number;
  out: TransportOption | null;
  back: TransportOption | null;
  stay: Omit<Stay, 'id' | 'status'> | null;
  lines: PlanLine[];
  perDay: PlanDay[];
  total: number;
  /** passagem + hospedagem + passeios + jogos (o que entra num pacote) */
  bookable: number;
  perPerson: number;
  fixtures: Fixture[];
  workDays: number[];
  warnings: string[];
  blockers: string[];
  money: { balance: number; card: number; ok: boolean };
}

// ---------- Tabelas ----------

export const STAY_CHOICES: { id: StayChoice; label: string; emoji: string; desc: string }[] = [
  { id: 'hostel', label: 'Hostel', emoji: '🛏️', desc: 'Quarto compartilhado, o mais barato.' },
  { id: 'pousada', label: 'Pousada', emoji: '🏡', desc: 'Simples e aconchegante.' },
  { id: 'hotel', label: 'Hotel', emoji: '🏨', desc: 'Café da manhã e conforto.' },
  { id: 'apartamento', label: 'Apartamento', emoji: '🏢', desc: 'Tem cozinha: dá para fazer mercado.' },
  { id: 'casa', label: 'Casa inteira', emoji: '🏠', desc: 'Para grupos; tem cozinha.' },
  { id: 'amigos', label: 'Casa de amigo/parente', emoji: '🫂', desc: 'De graça, se tiver alguém na cidade.' },
];

export const FOOD_STYLES: { id: FoodStyle; label: string; emoji: string; perDay: number; desc: string }[] = [
  { id: 'cozinhar', label: 'Mercado e cozinha', emoji: '🛒', perDay: 42, desc: 'Compra no mercado e cozinha onde fica (precisa de cozinha).' },
  { id: 'economico', label: 'Econômico', emoji: '🥪', perDay: 70, desc: 'PF, lanchonete e padaria.' },
  { id: 'medio', label: 'Restaurantes', emoji: '🍽️', perDay: 125, desc: 'Almoço e jantar em restaurantes comuns.' },
  { id: 'turistao', label: 'Gastronômico', emoji: '🦞', perDay: 220, desc: 'Comidas típicas, frutos do mar, bares.' },
];

export const LOCAL_MODES: { id: LocalMode; label: string; emoji: string; desc: string }[] = [
  { id: 'metro', label: 'Metrô/trem', emoji: '🚇', desc: 'Barato e sem trânsito (só onde tem metrô).' },
  { id: 'onibus', label: 'Ônibus urbano', emoji: '🚌', desc: 'O mais barato, porém lento.' },
  { id: 'app', label: 'App de carro', emoji: '🚗', desc: 'Porta a porta; racha com até 4 pessoas.' },
  { id: 'taxi', label: 'Táxi', emoji: '🚕', desc: 'Mais caro que o app.' },
  { id: 'a-pe', label: 'A pé', emoji: '🚶', desc: 'De graça, mas cansa.' },
  { id: 'aluguel', label: 'Carro alugado', emoji: '🔑', desc: 'Diária + combustível + estacionamento.' },
  { id: 'proprio', label: 'Seu carro', emoji: '🚙', desc: 'Se for de carro: combustível e estacionamento.' },
];

/** Minutos de uma corrida típica dentro da cidade. */
const RIDE_MIN = 22;
const PARKING_DAY = 35;
const KM_PER_DAY_CAR = 30;
/** efeito de um dia inteiro se locomovendo assim */
const MODE_EFFECT: Record<LocalMode, { energy: number; stress: number; health: number }> = {
  metro: { energy: -2, stress: 1, health: 0 },
  onibus: { energy: -3, stress: 3, health: 0 },
  app: { energy: 0, stress: 0, health: 0 },
  taxi: { energy: 0, stress: 0, health: 0 },
  'a-pe': { energy: -7, stress: -1, health: 2 },
  aluguel: { energy: -1, stress: 2, health: 0 },
  proprio: { energy: -1, stress: 2, health: 0 },
};

const BIG = ['sao-paulo', 'rio', 'brasilia', 'belo-horizonte', 'salvador', 'porto-alegre', 'recife', 'fortaleza', 'curitiba'];
const costLevel = (cityId: string) => countryOf(cityById(cityId).country).costLevel * (BIG.includes(cityId) ? 1.15 : 1);
const abroad = (cityId: string) => cityById(cityId).country !== 'Brasil';
/** gastos no exterior vão no cartão com IOF */
const withIof = (cityId: string, v: number) => (abroad(cityId) ? v * (1 + IOF_CARD) : v);

export const travelersOf = (d: Pick<TripDraft, 'companions'>) => 1 + d.companions.length;
export const tripEnd = (d: Pick<TripDraft, 'start' | 'nights'>) => startOfDay(d.start) + d.nights * DAY;
export const hasKitchen = (st: StayChoice) => st === 'apartamento' || st === 'casa' || st === 'amigos';

/**
 * Custo estimado de comida por dia (todas as pessoas). Ponto de integração com o
 * sistema de fome/mercados: quando houver preços próprios por cidade, troque aqui.
 */
export function mealDailyCost(cityId: string, style: FoodStyle, travelers: number) {
  // mesmos preços de padaria/PF/restaurante da aba Alimentação
  return foodDailyCost(cityId, style, travelers);
}

/** O meio escolhido funciona nessa cidade? Se não, qual vale no lugar. */
export function localAvailable(s: GameState, d: TripDraft, m: LocalMode): string | null {
  const c = cityById(d.cityId);
  if (m === 'metro' && !c.metro) return `${c.name} não tem metrô`;
  if (m === 'proprio' && (d.go !== 'carro' || !s.car)) return 'Só indo com o seu carro';
  if (m === 'aluguel' && !rentalPlaces(d.cityId).length) return 'Sem locadora na cidade';
  return null;
}

/** Custo de um dia de locomoção (todas as pessoas). */
export function localDayCost(s: GameState, d: TripDraft, m: LocalMode, rentalDaily = 0) {
  const n = travelersOf(d);
  const lvl = costLevel(d.cityId);
  const cars = Math.ceil(n / 4);
  const mode = localAvailable(s, d, m) ? (cityById(d.cityId).metro ? 'metro' : 'onibus') : m;
  let v = 0;
  if (mode === 'metro') v = 5.4 * n * d.rides;
  else if (mode === 'onibus') v = 5 * n * d.rides;
  else if (mode === 'app') v = urbanCost('uber', RIDE_MIN).price * cars * d.rides;
  else if (mode === 'taxi') v = urbanCost('taxi', RIDE_MIN).price * cars * d.rides;
  else if (mode === 'aluguel') v = rentalDaily + PARKING_DAY + (KM_PER_DAY_CAR / 11) * FUEL_PRICE;
  else if (mode === 'proprio') v = PARKING_DAY + (KM_PER_DAY_CAR / (s.car?.kmPerL ?? 11)) * FUEL_PRICE;
  return Math.round(withIof(d.cityId, v * (mode === 'aluguel' || mode === 'proprio' ? 1 : lvl)));
}

function cheapest(list: TransportOption[], n: number, filter: (o: TransportOption) => boolean) {
  return list
    .filter((o) => filter(o) && o.seatsTotal - o.seatsTaken.length >= n)
    .sort((a, b) => a.price - b.price)[0] ?? null;
}

function pickTransport(s: GameState, d: TripDraft, end: number) {
  const n = travelersOf(d);
  const from = d.fromCityId;
  const home = d.returnTo ?? d.fromCityId;
  const to = d.cityId;
  const games = draftFixtures(s, d);
  const afterGame = Math.max(0, ...games.map((f) => f.kickoff + 3 * HOUR));
  if (d.go === 'carro') {
    const out = carTrip(s, from, to, startOfDay(d.start) + 7 * HOUR).option;
    const backAt = Math.max(d.nights === 0 ? out.arrive + 8 * HOUR : end + 12 * HOUR, afterGame);
    return { out, back: carTrip(s, to, from, backAt).option };
  }
  const land = (via?: 'trem' | 'bus') => (a: string, b: string, t: number, now: number) => searchBuses(a, b, t, now).filter((o) => (via === 'trem' ? o.category.startsWith('Trem') : via === 'bus' ? !o.category.startsWith('Trem') : true));
  const search = d.go === 'aviao' ? searchFlights : land(d.via);
  const searchBack = (d.backGo ?? d.go) === 'aviao' ? searchFlights : land(d.backGo ? d.backVia : d.via);
  const outList = d.skipOut ? [] : search(from, to, startOfDay(d.start), s.now);
  // ida: chegar até 16h (para dar tempo do check-in e de curtir o dia)
  const okDep = (o: TransportOption) => o.depart > s.now + HOUR && o.depart >= startOfDay(d.start) + 5 * HOUR;
  const out = cheapest(outList, n, (o) => okDep(o) && o.arrive <= startOfDay(d.start) + (d.nights === 0 ? 13 : 21) * HOUR)
    ?? cheapest(outList, n, (o) => o.depart > s.now + HOUR);
  if (d.oneWay) return { out, back: null };
  const backList = searchBack(to, home, end, s.now);
  // volta: depois do check-out (11h) ou, no bate-volta, 6h depois de chegar; nunca antes do fim do jogo
  const minBack = Math.max(d.nights === 0 ? (out ? out.arrive + 6 * HOUR : end + 17 * HOUR) : end + 11 * HOUR, afterGame);
  const back = cheapest(backList, n, (o) => o.depart >= minBack) ?? cheapest(searchBack(to, home, end + DAY, s.now), n, (o) => o.depart >= minBack && o.depart < end + DAY + 9 * HOUR);
  return { out, back };
}

/** Jogos do seu time na cidade durante a viagem. */
export function fixturesDuring(s: GameState, cityId: string, start: number, end: number) {
  const my = s.character.clubId;
  return s.league.fixtures
    .filter((f) => !f.played && (f.home === my || f.away === my) && venueOf(f).cityId === cityId && f.kickoff >= startOfDay(start) && f.kickoff < end + DAY)
    .sort((a, b) => a.kickoff - b.kickoff);
}

/** Jogos incluídos no roteiro (do seu time ou, no pacote de torcedor, de qualquer time) que ainda vão rolar na cidade. */
export function draftFixtures(s: GameState, d: TripDraft) {
  const start = startOfDay(d.start);
  const end = tripEnd(d);
  return d.fixtureIds
    .map((id) => s.league.fixtures.find((f) => f.id === id))
    .filter((f): f is Fixture => !!f && !f.played && venueOf(f).cityId === d.cityId && f.kickoff >= start && f.kickoff < end + DAY)
    .sort((a, b) => a.kickoff - b.kickoff);
}

export function ticketUnit(s: GameState, f: Fixture) {
  if (passCovers(s, f.id)) return 0;
  const sec = sectorsFor(s, f);
  return sec.length ? Math.min(...sec.map((x) => x.price)) : 0;
}

export function estimatePlan(s: GameState, d: TripDraft): PlanEstimate {
  const n = travelersOf(d);
  const city = cityById(d.cityId);
  const start = startOfDay(d.start);
  const end = tripEnd(d);
  const days = d.nights + 1;
  const warnings: string[] = [];
  const blockers: string[] = [];
  const lines: PlanLine[] = [];

  if (d.cityId === d.fromCityId && !d.skipOut) blockers.push('Escolha um destino diferente da sua cidade.');
  if (start + 23 * HOUR < s.now) blockers.push('A data de ida já passou.');
  if (d.go === 'aviao' && !d.skipOut && roadKm(d.fromCityId, d.cityId) < MIN_FLIGHT_KM) blockers.push('Distância curta demais para avião: vá de ônibus ou carro.');
  if (d.go === 'carro' && !s.car) warnings.push('Você não tem carro: alugue um em Viagens › Aluguel de carro ou escolha outro meio.');

  // transporte
  const { out, back } = blockers.length ? { out: null, back: null } : pickTransport(s, d, end);
  const tag = d.fixtureIds[0];
  const off = travelOff(s, tag);
  const fare = (o: TransportOption | null) => {
    if (!o) return 0;
    const v = o.mode === 'carro' ? o.price : transportTotal(o, n, 'Econômica', 'mochila', []);
    return Math.round(o.mode === 'carro' ? v : v * (1 - off));
  };
  if (!out && !d.skipOut) blockers.push(`Sem ${d.go === 'aviao' ? 'voo' : d.go === 'onibus' ? 'ônibus' : 'rota'} de ida disponível nessa data.`);
  if (!back && !d.oneWay) blockers.push(`Sem ${d.go === 'aviao' ? 'voo' : d.go === 'onibus' ? 'ônibus' : 'rota'} de volta disponível na data de volta.`);
  const labelOf = (go: GoMode, via?: 'trem' | 'bus') => (go === 'carro' ? 'Combustível e pedágios' : go === 'aviao' ? 'Voo' : via === 'trem' ? 'Trem' : 'Ônibus');
  const goLabel = labelOf(d.go, d.via);
  const backLabel = d.backGo ? labelOf(d.backGo, d.backVia) : goLabel;
  if (out) lines.push({ id: 'ida', label: `Ida — ${goLabel}`, detail: `${out.company} • ${fmtDate(out.depart)}${d.go !== 'carro' ? ` • ${n} passageiro(s)` : ''}${off ? ` • sócio -${Math.round(off * 100)}%` : ''}`, amount: fare(out) });
  if (back) lines.push({ id: 'volta', label: `Volta — ${backLabel}`, detail: `${back.company} • ${fmtDate(back.depart)}`, amount: fare(back) });
  // paradas de estrada (ônibus: lanche nos postos; carro: as paradas sugeridas, que você pode trocar ao reservar o carro)
  const stopList = [out, back].flatMap((o) => (o && (o.mode === 'onibus' || o.mode === 'carro') ? o.roadStops ?? [] : []));
  if (stopList.length) {
    const per = stopList.reduce((a, x) => a + (d.go === 'carro' ? carStopKind(x.kind).cost : BUS_STOP_MENU.lanche.cost), 0);
    lines.push({ id: 'paradas', label: 'Paradas na estrada', detail: `${stopList.length} parada(s) • ${d.go === 'carro' ? 'posto/descanso a cada ~2h30' : 'postos de estrada (lanche)'}`, amount: Math.round(per * cityFoodFactor(d.cityId) * n) });
  }
  if (d.go !== 'carro' && ((out && back) || (d.oneWay && out))) {
    const cars = Math.ceil(n / 4);
    const outTr = urbanCost('uber', out!.transferMin).price + urbanCost('uber', Math.min(90, out!.fromTransferMin ?? out!.transferMin)).price;
    const tr = back
      ? outTr + urbanCost('uber', back.fromTransferMin ?? back.transferMin).price + urbanCost('uber', Math.min(90, back.transferMin)).price
      : outTr;
    lines.push({ id: 'translado', label: 'Translados', detail: 'Casa ↔ terminal e terminal ↔ hospedagem (app)', amount: Math.round(tr * cars) });
  }

  // hospedagem
  let stay: Omit<Stay, 'id' | 'status'> | null = null;
  if (d.nights > 0) {
    if (d.stay === 'amigos') {
      const hosts = s.people.filter((p) => p.cityId === d.cityId && p.affinity >= 40 && (isFamily(p) || p.role === 'parceiro' || friendLevel(s, p) >= 3));
      const host = hosts.sort((a, b) => b.affinity - a.affinity)[0];
      const pending = s.people.find((p) => p.cityId === d.cityId && p.affinity >= 40 && !hosts.includes(p));
      if (!host) blockers.push(pending ? `${shortName(pending)} mora em ${city.name}, mas a amizade ainda não tem intimidade para hospedar (precisa ser nível 3: Amigo).` : `Você não tem amigo ou parente próximo morando em ${city.name}.`);
      else lines.push({ id: 'hospedagem', label: `Casa de ${host.nickname ?? host.name.split(' ')[0]}`, detail: `${d.nights} noite(s) • leve um presente`, amount: 0 });
    } else {
      const list = searchStays(d.cityId, start, end, n, d.stay === 'casa' ? 'casa' : d.stay);
      stay = list.find((x) => x.rating >= 4) ?? list[0] ?? null;
      if (!stay && d.stay !== 'casa' && n > 4) stay = searchStays(d.cityId, start, end, n, 'casa')[0] ?? null;
      if (!stay) blockers.push('Sem hospedagem desse tipo disponível. Tente outro tipo.');
      else {
        const so = stayOff(s, stay.cityId, stay.checkIn, stay.checkOut);
        const total = Math.round(stay.total * (1 - so));
        stay = { ...stay };
        lines.push({ id: 'hospedagem', label: `Hospedagem — ${STAY_CHOICES.find((x) => x.id === (stay!.kind === 'casa' ? 'casa' : d.stay))!.label}`, detail: `${stay.name.split(' — ')[0]} • ${stay.neighborhood} • ⭐ ${stay.rating.toFixed(1)}${so ? ` • sócio -${Math.round(so * 100)}%` : ''}`, amount: total });
      }
    }
  }

  // aluguel de carro (se algum dia usar)
  const rentDays = d.local.slice(0, days).filter((m) => m === 'aluguel' && !localAvailable(s, d, m)).length;
  let rentalDaily = 0;
  if (rentDays) {
    const pl = rentalPlaces(d.cityId).find((p) => p.kind === 'loja') ?? rentalPlaces(d.cityId)[0];
    const q = pl ? searchRentals(pl, pl, start + 10 * HOUR, start + 10 * HOUR + Math.max(1, rentDays) * DAY, s.now)[0] : undefined;
    rentalDaily = q ? Math.round(q.daily) : 160;
  }

  // dias
  const perDay: PlanDay[] = [];
  const fixtures = draftFixtures(s, d);
  const spots = d.spots.map(spotById).filter((x): x is Spot => !!x && x.cityId === d.cityId);
  const foodDay = mealDailyCost(d.cityId, d.food, n);
  for (let i = 0; i < days; i++) {
    const t = start + i * DAY;
    const mode = d.local[i] ?? d.local[0] ?? 'app';
    // primeiro e último dia: metade do dia em trânsito
    const partial = days > 1 && (i === 0 || i === days - 1) ? 0.5 : 1;
    const local = Math.round(localDayCost(s, d, mode, rentalDaily) * (mode === 'aluguel' ? 1 : partial));
    const food = Math.round(foodDay * partial);
    const daySpots = spots.filter((_, k) => Math.min(days - 1, Math.floor((k * days) / Math.max(1, spots.length))) === i);
    const dayFix = fixtures.filter((f) => startOfDay(f.kickoff) === t);
    const spotCost = daySpots.reduce((a, sp) => a + sp.price * n, 0);
    const ticketCost = dayFix.reduce((a, f) => a + ticketUnit(s, f) * n, 0);
    perDay.push({ t, label: i === 0 ? 'Ida' : i === days - 1 ? 'Volta' : `Dia ${i + 1}`, mode, local, food, spots: daySpots, fixtures: dayFix, total: local + food + spotCost + ticketCost });
  }
  const localTotal = perDay.reduce((a, x) => a + x.local, 0);
  const foodTotal = perDay.reduce((a, x) => a + x.food, 0);
  const modesUsed = Array.from(new Set(perDay.map((x) => x.mode))).map((m) => LOCAL_MODES.find((l) => l.id === m)!.label).join(', ');
  lines.push({ id: 'locomocao', label: 'Locomoção na cidade', detail: `${modesUsed} • ${d.rides} trajeto(s)/dia${rentDays ? ` • ${rentDays} diária(s) de carro` : ''}`, amount: localTotal });
  if (d.food === 'cozinhar' && !hasKitchen(d.stay) && d.nights > 0) warnings.push('Hostel, pousada e hotel não têm cozinha: conte com refeições fora.');
  const foodLabel = FOOD_STYLES.find((f) => f.id === d.food)!;
  lines.push({ id: 'comida', label: 'Alimentação', detail: `${foodLabel.emoji} ${foodLabel.label} • ~R$ ${Math.round(foodDay / n)} por pessoa/dia`, amount: foodTotal });
  const spotsTotal = spots.reduce((a, sp) => a + sp.price * n, 0);
  if (spots.length) lines.push({ id: 'passeios', label: 'Passeios', detail: `${spots.length} passeio(s): ${spots.slice(0, 3).map((x) => x.name).join(', ')}${spots.length > 3 ? '…' : ''}`, amount: Math.round(withIof(d.cityId, spotsTotal)) });
  const ticketsTotal = fixtures.reduce((a, f) => a + ticketUnit(s, f) * n, 0);
  if (fixtures.length) lines.push({ id: 'jogos', label: 'Ingressos', detail: `${fixtures.length} jogo(s) • setor mais barato`, amount: Math.round(withIof(d.cityId, ticketsTotal)) });
  const sub = lines.reduce((a, l) => a + l.amount, 0);
  lines.push({ id: 'imprevistos', label: 'Reserva para imprevistos', detail: '10% (atraso, chuva, lembrancinhas)', amount: Math.round(sub * 0.1) });
  const total = lines.reduce((a, l) => a + l.amount, 0);
  const bookable = lines.filter((l) => ['ida', 'volta', 'hospedagem', 'passeios', 'jogos'].includes(l.id)).reduce((a, l) => a + l.amount, 0);

  // trabalho
  const workDays: number[] = [];
  if (s.job) for (let i = 0; i < days; i++) if (shiftOn(s.job, start + i * DAY)) workDays.push(start + i * DAY);
  if (workDays.length) warnings.push(`${workDays.length} dia(s) de expediente na viagem: peça folga ou férias (restam ${vacationLeft(s)} dias de férias).`);

  // documentos
  if (abroad(d.cityId)) {
    const dc = docCheck(s, start, city.country);
    if (!dc.ok) blockers.push(dc.msg);
    else warnings.push(`Gastos no exterior em ${countryOf(city.country).currency}, com IOF de ${(IOF_CARD * 100).toFixed(1).replace('.', ',')}% no cartão.`);
  }
  if (d.local.some((m, i) => i < days && localAvailable(s, d, m))) warnings.push(`Algum meio escolhido não funciona em ${city.name}: estimado com ${city.metro ? 'metrô' : 'ônibus urbano'}.`);
  const notIn = fixturesDuring(s, d.cityId, start, end).filter((f) => !d.fixtureIds.includes(f.id));
  if (notIn.length) warnings.push(`Seu time joga em ${city.name} durante a viagem: inclua o jogo!`);

  const card = cardAvailable(s);
  return {
    draft: d, travelers: n, days, end, out, back, stay, lines, perDay, total, bookable, perPerson: Math.round(total / n), fixtures, workDays, warnings, blockers,
    money: { balance: s.finance.balance, card, ok: s.finance.balance + card >= total },
  };
}

// ---------- Rascunho padrão ----------

export function defaultLocal(s: GameState, cityId: string, go: GoMode): LocalMode {
  if (go === 'carro' && s.car) return 'proprio';
  return cityById(cityId).metro ? 'metro' : 'app';
}

export function newDraft(s: GameState, cityId: string, start: number, nights: number, over: Partial<TripDraft> = {}): TripDraft {
  const from = s.location.transit ? s.character.homeCityId : s.location.cityId;
  const km = roadKm(from, cityId);
  const go: GoMode = over.go ?? (km >= 700 || abroad(cityId) && km > 1200 ? 'aviao' : 'onibus');
  const d: TripDraft = {
    cityId, fromCityId: from, start: startOfDay(start), nights, companions: [], go,
    stay: 'hotel', food: 'medio', local: [], rides: 3, spots: [], fixtureIds: fixturesDuring(s, cityId, start, startOfDay(start) + nights * DAY).map((f) => f.id), ...over,
  };
  if (!d.local.length) d.local = Array.from({ length: nights + 1 }, () => defaultLocal(s, cityId, d.go));
  return d;
}

/** Ajusta o vetor de locomoção quando muda o número de noites. */
export function resizeLocal(d: TripDraft): LocalMode[] {
  const days = d.nights + 1;
  const fill = d.local[d.local.length - 1] ?? 'app';
  return Array.from({ length: days }, (_, i) => d.local[i] ?? fill);
}

/** Passeios sugeridos: os mais famosos (sem contar comida). */
export function topSpots(cityId: string, n: number) {
  return spotsIn(cityId).filter((x) => !isFood(x)).sort((a, b) => b.star - a.star || a.price - b.price).slice(0, n);
}

// ---------- Pacotes ----------

export interface TripPackage {
  key: string;
  tpl: PackageTemplate;
  draft: TripDraft;
  est: PlanEstimate;
  /** preço do pacote (passagem + hospedagem + passeios + jogo) já com desconto */
  price: number;
  saving: number;
  fixture?: Fixture;
}

function packageDraft(s: GameState, tpl: PackageTemplate, cityId: string, start: number, fixture?: Fixture): TripDraft | null {
  const from = s.location.transit ? s.character.homeCityId : s.location.cityId;
  if (from === cityId) return null;
  const km = roadKm(from, cityId);
  if (tpl.maxKm && km > tpl.maxKm) return null;
  if (abroad(cityId) && tpl.go === 'onibus' && km > 1500) return null;
  let go: GoMode = tpl.go === 'auto' ? (km >= 650 ? 'aviao' : 'onibus') : tpl.go;
  if (go === 'aviao' && km < MIN_FLIGHT_KM) go = 'onibus';
  const local: LocalMode = tpl.local === 'auto' ? (cityById(cityId).metro ? 'metro' : 'app') : tpl.local === 'metro' && !cityById(cityId).metro ? 'onibus' : tpl.local;
  const stay: StayChoice = tpl.stay;
  return {
    cityId, fromCityId: from, start: startOfDay(start), nights: tpl.nights, companions: [], go, stay, food: tpl.food,
    local: Array.from({ length: tpl.nights + 1 }, () => local), rides: tpl.rides, spots: topSpots(cityId, tpl.spots).map((x) => x.id),
    fixtureIds: fixture ? [fixture.id] : [],
  };
}

function build(s: GameState, tpl: PackageTemplate, d: TripDraft | null, fixture?: Fixture): TripPackage | null {
  if (!d) return null;
  const est = estimatePlan(s, d);
  if (est.blockers.length) return null;
  // desconto sobre passagem e hospedagem (o mesmo que bookPlan devolve)
  const saving = Math.round(est.lines.filter((l) => l.id === 'ida' || l.id === 'volta' || l.id === 'hospedagem').reduce((a, l) => a + l.amount, 0) * tpl.discount);
  return { key: `${tpl.id}:${d.cityId}:${d.start}`, tpl, draft: d, est, price: est.bookable - saving, saving, fixture };
}

/** Pacotes da semana: jogos fora do seu time + destinos turísticos que mudam toda semana. */
export function listPackages(s: GameState, max = 8): TripPackage[] {
  const out: TripPackage[] = [];
  const my = s.character.clubId;
  const from = s.location.transit ? s.character.homeCityId : s.location.cityId;
  const games = s.league.fixtures
    .filter((f) => !f.played && (f.home === my || f.away === my) && venueOf(f).cityId !== from && f.kickoff > s.now + 3 * DAY && f.kickoff < s.now + 50 * DAY)
    .sort((a, b) => a.kickoff - b.kickoff)
    .slice(0, 3);
  for (const f of games) {
    const city = venueOf(f).cityId;
    for (const tpl of PACKAGE_TEMPLATES.filter((t) => t.game)) {
      const start = startOfDay(f.kickoff) - (tpl.nights >= 2 ? DAY : 0);
      const p = build(s, tpl, packageDraft(s, tpl, city, start, f), f);
      if (p) out.push(p);
    }
  }
  // destinos turísticos: rodízio semanal
  const week = Math.floor(s.now / (7 * DAY));
  const cities = allTouristCities().filter((c) => c !== from);
  const pick = cities.map((c) => ({ c, r: hashSeed('pkg', week, c) })).sort((a, b) => a.r - b.r).slice(0, 4).map((x) => x.c);
  // próxima sexta com pelo menos 12 dias de antecedência
  let fri = startOfDay(s.now) + 12 * DAY;
  while (weekday(fri) !== 5) fri += DAY;
  const tour = PACKAGE_TEMPLATES.filter((t) => !t.game);
  pick.forEach((c, i) => {
    for (let k = 0; k < 2; k++) {
      const tpl = tour[(i * 2 + k + week) % tour.length];
      const p = build(s, tpl, packageDraft(s, tpl, c, fri + (k ? 7 * DAY : 0)));
      if (p) out.push(p);
    }
  });
  return out.slice(0, max + games.length * 2);
}

let touristCache: string[] | null = null;
function allTouristCities() {
  if (touristCache) return touristCache;
  const count = new Map<string, number>();
  for (const id of new Set(PACKAGE_CITY_POOL)) count.set(id, spotsIn(id).filter((x) => !isFood(x)).length);
  touristCache = Array.from(count.entries()).filter(([, n]) => n >= 3).map(([id]) => id);
  return touristCache;
}
const PACKAGE_CITY_POOL = ['rio', 'salvador', 'recife', 'fortaleza', 'florianopolis', 'natal', 'maceio', 'joao-pessoa', 'belo-horizonte', 'porto-alegre', 'curitiba', 'manaus', 'belem', 'sao-luis', 'brasilia', 'sao-paulo', 'buenos-aires', 'montevideu', 'santiago'];

// ---------- Estado e ações ----------

export function ensureTrips(s: GameState): TripPlan[] {
  if (!s.tripPlans) s.tripPlans = [];
  return s.tripPlans;
}

const fail = (msg: string): Res => ({ ok: false, msg });

export function savePlan(s: GameState, d: TripDraft, name?: string): Res & { id?: string } {
  const est = estimatePlan(s, d);
  const id = uid(s, 'tp');
  ensureTrips(s).unshift({
    id, name: name ?? `${cityById(d.cityId).name} • ${d.nights + 1} dia(s)`, draft: structuredClone(d), status: 'rascunho', createdAt: s.now,
    estimate: est.total, bookingIds: [], localSpent: 0, chargedDays: [],
  });
  return { ok: true, msg: `Roteiro salvo: custo estimado de R$ ${est.total.toLocaleString('pt-BR')}.`, id };
}

export function removePlan(s: GameState, id: string): Res {
  const list = ensureTrips(s);
  const p = list.find((x) => x.id === id);
  if (!p) return fail('Roteiro não encontrado.');
  if (p.status === 'reservado' || p.status === 'em-viagem') {
    p.status = 'cancelado';
    return { ok: true, msg: 'Roteiro arquivado. Passagens e hospedagem continuam em Minhas viagens (cancele lá, se quiser).' };
  }
  s.tripPlans = list.filter((x) => x.id !== id);
  return { ok: true, msg: 'Roteiro removido.' };
}

function freeSeats(o: TransportOption, n: number) {
  const seats: number[] = [];
  for (let k = 1; seats.length < n && k <= o.seatsTotal; k++) if (!o.seatsTaken.includes(k)) seats.push(k);
  return seats;
}

/**
 * Reserva tudo de uma vez: ida, volta, hospedagem, ingressos (se a venda já abriu)
 * e agenda os passeios. Com pacote, o desconto volta como crédito na conta.
 */
export function bookPlan(s: GameState, d: TripDraft, pay: PayMethod, opts: { planId?: string; pkg?: Pick<PackageTemplate, 'id' | 'name' | 'agency' | 'discount'>; groupId?: string; name?: string } = {}): Res {
  const est = estimatePlan(s, d);
  if (est.blockers.length) return fail(est.blockers[0]);
  if ((!est.out && !d.skipOut) || (!est.back && !d.oneWay)) return fail('Transporte indisponível.');
  if (d.go === 'carro' && !s.car) return fail('Você não tem carro. Alugue um em Aluguel de carro ou escolha ônibus/avião.');
  const upfront = est.lines.filter((l) => ['ida', 'volta', 'hospedagem'].includes(l.id)).reduce((a, l) => a + l.amount, 0);
  const check = canPay(s, upfront, pay);
  if (!check.ok) return fail(check.error ?? 'Saldo/limite insuficiente.');
  const n = est.travelers;
  const bookingIds: string[] = [];
  const msgs: string[] = [];
  const before = s.bookings.length;
  const tag = d.fixtureIds[0];
  for (const o of [est.out, est.back]) {
    if (!o) continue;
    const r = bookTransport(s, o, { passengers: n, companions: d.companions, seats: o.mode === 'carro' ? [] : freeSeats(o, n), travelClass: 'Econômica', baggage: 'mochila', pay, tripTag: tag });
    if (!r.ok) return fail(bookingIds.length ? `Ida reservada, mas a volta falhou: ${r.msg}` : r.msg);
    bookingIds.push(...s.bookings.slice(before + bookingIds.length).map((b) => b.id));
  }
  let stayId: string | undefined;
  if (est.stay) {
    const r = bookStay(s, est.stay, pay);
    if (r.ok) stayId = s.stays[s.stays.length - 1].id;
    else msgs.push(`Hospedagem não reservada: ${r.msg}`);
  }
  // ingressos
  for (const f of est.fixtures) {
    if (s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido')) continue;
    if (passCovers(s, f.id)) { msgs.push(`Ingresso de ${fmtDate(f.kickoff)}: coberto pelo passe de temporada.`); continue; }
    if (!salesOpen(s, f)) { msgs.push(`Ingresso de ${fmtDate(f.kickoff)}: vendas ainda fechadas (compre em Meu Time quando abrir).`); continue; }
    const sec = sectorsFor(s, f).sort((a, b) => a.price - b.price)[0];
    const r = sec ? buyTicket(s, f, sec.id, Math.min(MAX_TICKETS, n), d.companions, d.local[0] === 'metro' ? 'metro' : 'uber', pay) : fail('Sem setor disponível.');
    if (!r.ok) msgs.push(`Ingresso: ${r.msg}`);
  }
  // passeios: agenda no primeiro horário livre de cada dia sugerido
  let scheduled = 0;
  const est2 = estimatePlan(s, d);
  for (const day of est2.perDay) {
    for (const sp of day.spots) {
      const days = [day.t, ...est2.perDay.map((x) => x.t).filter((t) => t !== day.t)];
      let done = false;
      for (const t of days) {
        for (const slot of slotsFor(s, sp, t)) {
          if (slot.clashes.length) continue;
          if (scheduleVisit(s, sp.id, slot.t).ok) { done = true; scheduled++; break; }
        }
        if (done) break;
      }
    }
  }
  if (d.spots.length && scheduled < d.spots.length) msgs.push(`${d.spots.length - scheduled} passeio(s) sem horário livre: agende em Passeios.`);
  let discount = 0;
  if (opts.pkg) {
    const paid = est.lines.filter((l) => ['ida', 'volta', 'hospedagem'].includes(l.id)).reduce((a, l) => a + l.amount, 0);
    discount = Math.round(paid * opts.pkg.discount);
    if (discount > 0) {
      s.finance.balance += discount;
      s.finance.transactions.unshift({ id: uid(s, 'tx'), t: s.now, amount: discount, category: 'viagens', desc: `Desconto do pacote ${opts.pkg.name} — ${opts.pkg.agency}`, method: 'saldo' });
    }
  }
  const list = ensureTrips(s);
  let plan = opts.planId ? list.find((x) => x.id === opts.planId) : undefined;
  if (!plan) {
    plan = { id: uid(s, 'tp'), name: opts.name ?? (opts.pkg ? `${opts.pkg.name} — ${cityById(d.cityId).name}` : `${cityById(d.cityId).name} • ${d.nights + 1} dia(s)`), draft: structuredClone(d), status: 'rascunho', createdAt: s.now, estimate: est.total, bookingIds: [], localSpent: 0, chargedDays: [] };
    list.unshift(plan);
  }
  Object.assign(plan, { status: 'reservado', draft: structuredClone(d), estimate: est.total - discount, bookingIds, stayId, ...(opts.pkg ? { packageId: opts.pkg.id, discount } : {}), ...(opts.groupId ? { groupId: opts.groupId } : {}) });
  notify(s, 'Viagem planejada ✈️', `${plan.name}: ${fmtDate(d.start)} a ${fmtDate(est.end)}.`, 'viagem');
  return { ok: true, msg: `Viagem reservada para ${cityById(d.cityId).name}!${discount ? ` Desconto do pacote: R$ ${discount.toLocaleString('pt-BR')}.` : ''}${scheduled ? ` ${scheduled} passeio(s) agendado(s).` : ''}${msgs.length ? ' ' + msgs.join(' ') : ''}` };
}

/** Rodado à meia-noite: cobra a locomoção do dia que passou e fecha roteiros terminados. */
export function tripPlansDaily(s: GameState) {
  const list = s.tripPlans;
  if (!list?.length) return;
  const today = startOfDay(s.now);
  const y = today - DAY;
  for (const p of list) {
    if (p.status !== 'reservado' && p.status !== 'em-viagem') continue;
    const d = p.draft;
    const start = startOfDay(d.start);
    const end = tripEnd(d);
    if (y >= start && y <= end && !p.chargedDays.includes(dayKey(y))) {
      const mine = s.bookings.filter((b) => p.bookingIds.includes(b.id));
      const touched = s.location.cityId === d.cityId || mine.some((b) => b.status !== 'cancelada' && b.status !== 'perdida' && (startOfDay(b.actualArrive) === y && b.option.toCity === d.cityId || startOfDay(b.actualDepart) === y && b.option.fromCity === d.cityId));
      if (touched) {
        p.status = 'em-viagem';
        p.chargedDays.push(dayKey(y));
        const i = Math.round((y - start) / DAY);
        const mode = d.local[i] ?? d.local[0] ?? 'app';
        const ok = !localAvailable(s, d, mode);
        const real = ok ? mode : cityById(d.cityId).metro ? 'metro' : 'onibus';
        const partial = d.nights > 0 && (i === 0 || i === d.nights) ? 0.5 : 1;
        // aluguel: a diária já foi paga na locadora; aqui só combustível e estacionamento
        const v = real === 'aluguel' ? Math.round(withIof(d.cityId, PARKING_DAY + (KM_PER_DAY_CAR / 11) * FUEL_PRICE)) : Math.round(localDayCost(s, d, real) * partial);
        if (v > 0) {
          const r = charge(s, v, 'transporte', `Locomoção em ${cityById(d.cityId).name} — ${LOCAL_MODES.find((m) => m.id === real)!.label} (${fmtDate(y)})`);
          if (r.ok) p.localSpent += v;
        }
        const e = MODE_EFFECT[real];
        s.needs.energy = clamp(s.needs.energy + e.energy * (partial < 1 ? 0.5 : 1));
        s.needs.stress = clamp(s.needs.stress + e.stress);
        s.needs.health = clamp(s.needs.health + e.health);
      }
    }
    if (today > end + DAY) {
      p.status = 'concluido';
      const from = p.createdAt;
      const spentTx = s.finance.transactions
        .filter((t) => t.t >= from && t.t < end + 2 * DAY && t.amount < 0 && ['viagens', 'hospedagem', 'transporte', 'alimentacao', 'lazer', 'futebol', 'compras'].includes(t.category))
        .reduce((a, t) => a - t.amount, 0);
      p.spent = Math.round(spentTx);
      const diff = p.spent - p.estimate;
      notify(s, `Fim da viagem a ${cityById(d.cityId).name}`, `Estimado R$ ${p.estimate.toLocaleString('pt-BR')} • gasto R$ ${p.spent.toLocaleString('pt-BR')} (${diff > 0 ? `${Math.round(diff).toLocaleString('pt-BR')} acima` : `${Math.round(-diff).toLocaleString('pt-BR')} de economia`}).`, 'viagem');
      if (diff <= 0) s.needs.happiness = clamp(s.needs.happiness + 3);
    }
  }
}


/** Pacotes de viagem (estilo torcedor) para um jogo qualquer, de qualquer time: ida e volta, hospedagem e ingresso. */
export function packagesForFixture(s: GameState, f: Fixture): TripPackage[] {
  const city = venueOf(f).cityId;
  const from = s.location.transit ? s.character.homeCityId : s.location.cityId;
  if (from === city || f.played || f.kickoff < s.now + 2 * DAY) return [];
  const out: TripPackage[] = [];
  for (const tpl of PACKAGE_TEMPLATES.filter((x) => x.game)) {
    const start = startOfDay(f.kickoff) - (tpl.nights >= 2 ? DAY : 0);
    const p = build(s, tpl, packageDraft(s, tpl, city, start, f), f);
    if (p) out.push(p);
  }
  return out;
}
