// Aluguel de carro. Locadoras reais (Localiza, Movida, Unidas), mas
// diárias, lojas, disponibilidade, taxas e incidentes são SIMULADOS.
//
// Como funciona no jogo:
// - Você reserva retirada e devolução (cidade, local, data e hora).
// - Na hora da retirada, precisa estar na cidade (um voo atrasado só
//   atrasa a retirada; depois de 12h sem aparecer a reserva cai).
// - As viagens de carro feitas com o carro alugado pagam combustível e
//   pedágio, como o carro próprio, e precisam caber no período alugado.
// - Na devolução: atraso de mais de 1h cobra horas extras; devolver em
//   outra cidade sem ter combinado faz a locadora buscar o carro (caro).

import { CITIES, cityById, crossesBorder, roadKm } from '../data/cities';
import { AIRPORT_FEE, EXTRA_DRIVER_DAY, FULL_PROTECTION_DAY, RENTAL_COMPANIES, RENTAL_GROUPS, RENTAL_MIN_AGE, rentalCompanyById, type RentalCompany } from '../data/rentals';
import { FUEL_PRICE } from '../data/lifestyle';
import { cardAvailable, charge, earn, type PayMethod } from './finance';
import { createRng, hashSeed } from './rng';
import { DAY, HOUR, MIN, ageAt, daysBetween, fmtDateTime, fmtTime, fmtWeekdayDate, startOfDay, weekday } from './time';
import { carTrip } from './travel';
import type { CarStopPick } from './roadStops';
import type { CarRental, GameState, RentalPlace, TransportOption } from './types';
import { brl, notify, uid } from './util';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

/** Tempo no balcão para retirar o carro (vistoria, contrato). */
export const PICKUP_MIN = 30;
/** Tempo para devolver (vistoria rápida). */
export const RETURN_MIN = 20;
/** Tolerância de atraso na devolução sem cobrança. */
export const RETURN_GRACE_MIN = 60;
/** Depois disso sem aparecer para retirar, a reserva é cancelada (no-show). */
export const NO_SHOW_HOURS = 12;

export function ensureRentals(s: GameState): CarRental[] {
  if (!s.rentals) s.rentals = [];
  return s.rentals;
}

// ---------- Lojas ----------

/** Cidade "dona" de cada aeroporto: a que fica mais perto dele. */
const AIRPORT_OWNER: Record<string, string> = (() => {
  const best: Record<string, { city: string; min: number }> = {};
  for (const c of CITIES) for (const a of c.airports) {
    if (!best[a.code] || a.transferMin < best[a.code].min) best[a.code] = { city: c.id, min: a.transferMin };
  }
  return Object.fromEntries(Object.entries(best).map(([k, v]) => [k, v.city]));
})();

export const placeKey = (p: RentalPlace) => `${p.cityId}:${p.kind}:${p.code ?? ''}`;

const serves = (co: RentalCompany, p: RentalPlace) =>
  (co.cities === 'all' || co.cities.includes(p.cityId)) && (p.kind === 'loja' || (p.kind === 'aeroporto' ? co.airports : co.busStations));

/** Locadoras que atendem num local. */
export const companiesAt = (p: RentalPlace) => RENTAL_COMPANIES.filter((co) => serves(co, p));

/** Lojas de locadora numa cidade (centro, aeroporto próprio e rodoviária). */
export function rentalPlaces(cityId: string): RentalPlace[] {
  const c = cityById(cityId);
  const out: RentalPlace[] = [];
  // as locadoras do jogo só operam no Brasil
  if (c.country !== 'Brasil') return out;
  for (const a of c.airports) {
    if (AIRPORT_OWNER[a.code] === cityId) out.push({ cityId, kind: 'aeroporto', code: a.code, name: `Aeroporto ${a.code} — ${a.name}`, transferMin: a.transferMin });
  }
  out.push({ cityId, kind: 'loja', name: `Loja ${c.name} (centro)`, transferMin: 15 });
  out.push({ cityId, kind: 'rodoviaria', name: c.busStation, transferMin: 20 });
  return out.filter((p) => companiesAt(p).length > 0);
}

export const placeLabel = (p: RentalPlace) => (p.kind === 'aeroporto' ? `✈️ ${p.name}` : p.kind === 'rodoviaria' ? `🚌 ${p.name}` : `🏙️ ${p.name}`);

/** Local de retirada que combina com a chegada (aeroporto, rodoviária ou centro). */
export function placeForArrival(cityId: string, o?: TransportOption): RentalPlace | undefined {
  const places = rentalPlaces(cityId);
  if (o?.mode === 'aviao') {
    const code = o.toCity === cityId ? o.toTerminal.slice(0, 3) : o.fromTerminal.slice(0, 3);
    const ap = places.find((p) => p.kind === 'aeroporto' && p.code === code);
    if (ap) return ap;
  }
  if (o?.mode === 'onibus') {
    const bus = places.find((p) => p.kind === 'rodoviaria');
    if (bus) return bus;
  }
  return places.find((p) => p.kind === 'loja') ?? places[0];
}

// ---------- Cotação ----------

/** Diárias cobradas: cada 24h, com 1h de tolerância. */
export const rentalDays = (pickupAt: number, returnAt: number) => Math.max(1, Math.ceil((returnAt - pickupAt - RETURN_GRACE_MIN * MIN) / DAY));

export interface RentalQuote {
  companyId: string;
  company: string;
  groupId: string;
  group: string;
  car: string;
  kmPerL: number;
  seats: number;
  bags: number;
  auto: boolean;
  daily: number;
  days: number;
  oneWayFee: number;
  deposit: number;
  available: boolean;
}

export function searchRentals(pickup: RentalPlace, dropoff: RentalPlace, pickupAt: number, returnAt: number, now: number): RentalQuote[] {
  if (returnAt <= pickupAt) return [];
  const days = rentalDays(pickupAt, returnAt);
  const oneWay = pickup.cityId !== dropoff.cityId;
  const km = roadKm(pickup.cityId, dropoff.cityId);
  // devolução em outra cidade: precisa existir estrada (Manaus, Boa Vista…)
  if (oneWay && km > 3200) return [];
  const lead = daysBetween(now, pickupAt);
  const advance = lead < 2 ? 1.3 : lead < 7 ? 1.12 : 1;
  const wd = weekday(pickupAt);
  const weekend = wd === 5 || wd === 6 ? 1.12 : 1;
  const out: RentalQuote[] = [];
  for (const co of companiesAt(pickup)) {
    if (!serves(co, { ...dropoff, kind: 'loja' })) continue; // precisa ter loja na cidade de devolução
    for (const g of RENTAL_GROUPS) {
      const rng = createRng(hashSeed('aluguel', co.id, placeKey(pickup), g.id, startOfDay(pickupAt)));
      const daily = Math.round(g.base * co.priceMult * advance * weekend * (0.9 + rng.next() * 0.22));
      out.push({
        companyId: co.id, company: co.name, groupId: g.id, group: g.name, car: g.car, kmPerL: g.kmPerL, seats: g.seats, bags: g.bags, auto: g.auto,
        daily, days,
        oneWayFee: oneWay ? Math.round(90 + km * 1.1) : 0,
        deposit: g.deposit,
        available: !rng.chance(lead < 2 ? 0.2 : 0.07),
      });
    }
  }
  return out;
}

export interface RentalExtras { protection: 'basica' | 'completa'; extraDriver: boolean; /** carros alugados (grupo grande) */ cars?: number }

export function rentalPrice(q: RentalQuote, pickup: RentalPlace, x: RentalExtras) {
  const n = Math.max(1, x.cars ?? 1);
  const base = q.daily * q.days * n;
  const protection = x.protection === 'completa' ? FULL_PROTECTION_DAY * q.days * n : 0;
  const driver = x.extraDriver ? EXTRA_DRIVER_DAY * q.days * n : 0;
  const airportFee = pickup.kind === 'aeroporto' ? Math.round((base + protection + driver) * AIRPORT_FEE) : 0;
  return { base, protection, driver, airportFee, oneWayFee: q.oneWayFee, total: base + protection + driver + airportFee + q.oneWayFee };
}

// ---------- Reserva ----------

export interface RentalBookOpts extends RentalExtras {
  pickup: RentalPlace;
  dropoff: RentalPlace;
  pickupAt: number;
  returnAt: number;
  pay: PayMethod;
}

/** Caução: bloqueada no limite do cartão; sem limite, sai do saldo e volta na devolução. */
export function depositSource(s: GameState, deposit: number, total: number, pay: PayMethod): 'cartao' | 'saldo' | null {
  const cardFree = s.finance.cardLimit > 0 ? cardAvailable(s) - (pay.type === 'credito' ? total : 0) : 0;
  if (cardFree >= deposit) return 'cartao';
  if (s.finance.balance - (pay.type === 'saldo' ? total : 0) >= deposit) return 'saldo';
  return null;
}

export function checkRental(s: GameState, q: RentalQuote, o: RentalBookOpts): string | null {
  if (!q.available) return 'Categoria esgotada nessa data. Escolha outra.';
  if (o.pickupAt <= s.now) return 'O horário de retirada já passou.';
  if (o.returnAt - o.pickupAt < 2 * HOUR) return 'A devolução precisa ser pelo menos 2h depois da retirada.';
  const age = ageAt(s.character.birth, o.pickupAt);
  if (age < RENTAL_MIN_AGE) return `As locadoras exigem ${RENTAL_MIN_AGE} anos e CNH há pelo menos 2 anos (você tem ${age}).`;
  const clash = ensureRentals(s).find((r) => (r.status === 'reservada' || r.status === 'ativa') && o.pickupAt < r.returnAt && r.pickupAt < o.returnAt);
  if (clash) return `Você já tem um carro alugado nesse período (${clash.company}, ${fmtWeekdayDate(clash.pickupAt)} → ${fmtWeekdayDate(clash.returnAt)}).`;
  return null;
}

export function bookRental(s: GameState, q: RentalQuote, o: RentalBookOpts): Res & { rentalId?: string } {
  const err = checkRental(s, q, o);
  if (err) return fail(err);
  const nCars = Math.max(1, o.cars ?? 1);
  q = { ...q, deposit: q.deposit * nCars, seats: q.seats * nCars };
  const price = rentalPrice(q, o.pickup, { ...o, cars: nCars });
  const dep = depositSource(s, q.deposit, price.total, o.pay);
  if (!dep) return fail(`Sem limite no cartão nem saldo para a caução de ${brl(q.deposit)}.`);
  const res = charge(s, price.total, 'viagens', `Aluguel de carro — ${q.company} ${q.group}${nCars > 1 ? ` x${nCars}` : ''} (${q.days} diária${q.days > 1 ? 's' : ''})`, o.pay);
  if (!res.ok) return fail(res.error!);
  if (dep === 'saldo') charge(s, q.deposit, 'viagens', `Caução do aluguel — ${q.company} (devolvida no fim)`);
  const r: CarRental = {
    id: uid(s, 'rc'),
    companyId: q.companyId, company: q.company, groupId: q.groupId, group: q.group, carName: q.car, kmPerL: q.kmPerL, seats: q.seats,
    pickup: o.pickup, dropoff: o.dropoff, pickupAt: o.pickupAt, returnAt: o.returnAt, days: q.days, daily: q.daily,
    protection: o.protection, extraDriver: o.extraDriver, total: price.total, oneWayFee: price.oneWayFee, airportFee: price.airportFee,
    deposit: q.deposit, depositFrom: dep, boughtAt: s.now, status: 'reservada', kmDriven: 0, extraCharges: [],
  };
  ensureRentals(s).push(r);
  return { ...ok(`Carro reservado na ${q.company}: retirada ${fmtWeekdayDate(o.pickupAt)} ${fmtTime(o.pickupAt)}. Total ${brl(price.total)}${dep === 'cartao' ? ` + caução de ${brl(q.deposit)} bloqueada no cartão` : ` + caução de ${brl(q.deposit)} (volta na devolução)`}.`), rentalId: r.id };
}

function releaseDeposit(s: GameState, r: CarRental) {
  if (r.depositFrom === 'saldo') earn(s, r.deposit, 'viagens', `Caução devolvida — ${r.company}`);
}

export function cancelRental(s: GameState, id: string): Res {
  const r = ensureRentals(s).find((x) => x.id === id);
  if (!r || r.status !== 'reservada') return fail('Essa reserva não pode ser cancelada.');
  const free = r.pickupAt - s.now > 24 * HOUR;
  const refund = free ? r.total : Math.max(0, r.total - r.daily);
  r.status = 'cancelada';
  if (refund > 0) earn(s, refund, 'viagens', `Reembolso do aluguel — ${r.company}`);
  releaseDeposit(s, r);
  // viagens de carro marcadas com esse carro também caem
  for (const b of s.bookings) {
    if (b.option.rentalId === r.id && b.status === 'confirmada') {
      b.status = 'cancelada';
      if (b.price > 0) earn(s, b.price, 'viagens', 'Combustível e pedágio estornados (aluguel cancelado)');
    }
  }
  return ok(free ? `Reserva cancelada sem custo. ${brl(refund)} estornados.` : `Cancelada a menos de 24h: a locadora ficou com 1 diária (${brl(r.daily)}).`);
}

/** Soma das cauções bloqueadas no cartão (reduzem o limite disponível). */
export const rentalHolds = (s: GameState) =>
  (s.rentals ?? []).filter((r) => r.depositFrom === 'cartao' && (r.status === 'reservada' || r.status === 'ativa')).reduce((a, r) => a + r.deposit, 0);

// ---------- Viagens com o carro alugado ----------

export const isLive = (r: CarRental) => r.status === 'reservada' || r.status === 'ativa';

/** Em que cidade o carro alugado estará num instante (pelas viagens marcadas com ele). */
export function rentalCityAt(s: GameState, r: CarRental, t: number) {
  let city = r.pickup.cityId;
  const trips = s.bookings
    .filter((b) => b.option.rentalId === r.id && b.status !== 'cancelada' && b.status !== 'perdida')
    .sort((a, b) => a.option.depart - b.option.depart);
  for (const b of trips) {
    const arr = b.status === 'concluida' || b.status === 'em-andamento' ? b.actualArrive : b.option.arrive;
    if (arr <= t) city = b.option.toCity;
  }
  return city;
}

/** Carros alugados que podem fazer a viagem from → saída em `depart`. */
export function rentalsFor(s: GameState, fromCityId: string, depart: number) {
  return ensureRentals(s).filter((r) => isLive(r) && depart >= r.pickupAt + PICKUP_MIN * MIN && depart < r.returnAt && rentalCityAt(s, r, depart) === fromCityId);
}

/** Viagem de carro com um carro alugado. */
export function rentalTrip(s: GameState, r: CarRental, fromCityId: string, toCityId: string, depart: number, picks?: (CarStopPick | undefined)[]) {
  return carTrip(s, fromCityId, toCityId, depart, { name: `${r.company} • ${r.group}`, kmPerL: r.kmPerL, rentalId: r.id }, picks);
}

/** Valida uma viagem com carro alugado antes de comprar. */
export function checkRentalTrip(s: GameState, o: TransportOption): string | null {
  const r = ensureRentals(s).find((x) => x.id === o.rentalId);
  if (!r || !isLive(r)) return 'Esse aluguel não está mais ativo.';
  if (crossesBorder(o.fromCity, o.toCity)) return 'Carro alugado não pode cruzar a fronteira: as locadoras não liberam viagem internacional.';
  if (o.depart < r.pickupAt + PICKUP_MIN * MIN) return `Saída antes da retirada do carro (${fmtTime(r.pickupAt)} + ~${PICKUP_MIN} min no balcão).`;
  if (o.arrive > r.returnAt) return `A viagem termina depois da devolução (${fmtWeekdayDate(r.returnAt)} ${fmtTime(r.returnAt)}). Reserve mais dias ou saia mais cedo.`;
  if (rentalCityAt(s, r, o.depart) !== o.fromCity) return `O carro alugado não estará em ${cityById(o.fromCity).name} nesse horário.`;
  return null;
}

/** Combustível estimado de uma viagem (para mostrar antes de alugar). */
export const fuelFor = (km: number, kmPerL: number) => Math.round((km / kmPerL) * FUEL_PRICE);

/** Pode usar o carro alugado para ir ao estádio (transporte urbano "carro"). */
export const rentalAvailableIn = (s: GameState, cityId: string, t: number) =>
  ensureRentals(s).some((r) => isLive(r) && t >= r.pickupAt && t <= r.returnAt && rentalCityAt(s, r, t) === cityId);

/** Multa por devolver atrasado: 1/5 da diária por hora (máx. 1 diária por dia). */
export function lateFee(r: CarRental, at: number) {
  const late = at - r.returnAt - RETURN_GRACE_MIN * MIN;
  if (late <= 0) return 0;
  const days = Math.floor(late / DAY);
  const hours = Math.ceil((late % DAY) / HOUR);
  return Math.round(days * r.daily + Math.min(r.daily, (hours * r.daily) / 5));
}

// ---------- Simulação ----------

function chargeAny(s: GameState, amount: number, desc: string) {
  if (charge(s, amount, 'viagens', desc).ok) return;
  if (charge(s, amount, 'viagens', desc, { type: 'credito', installments: 1 }).ok) return;
  s.finance.balance -= amount; // a locadora cobra de qualquer jeito
}

function closeRental(s: GameState, r: CarRental, how: 'normal' | 'recolhido') {
  r.status = 'devolvida';
  r.returnedAt = s.now;
  const late = lateFee(r, s.now);
  if (late > 0) r.extraCharges.push({ desc: `Devolução atrasada (${fmtTime(s.now)})`, amount: late });
  if (how === 'recolhido') {
    const km = roadKm(s.location.cityId, r.dropoff.cityId);
    r.extraCharges.push({ desc: `Carro deixado em ${cityById(s.location.cityId).name}: a locadora buscou`, amount: Math.round(350 + km * 1.6) });
  }
  for (const c of r.extraCharges) chargeAny(s, c.amount, `${c.desc} — ${r.company}`);
  releaseDeposit(s, r);
  const extra = r.extraCharges.reduce((a, c) => a + c.amount, 0);
  notify(s, how === 'recolhido' ? 'Carro recolhido pela locadora 🚨' : 'Carro devolvido 🔑',
    `${r.company} • ${r.group} • ${r.kmDriven.toLocaleString('pt-BR')} km rodados.${extra ? ` Cobranças extras: ${brl(extra)}.` : ' Sem cobranças extras.'}${r.depositFrom === 'saldo' ? ` Caução de ${brl(r.deposit)} devolvida.` : ' Caução liberada no cartão.'}`,
    how === 'recolhido' || extra ? 'alerta' : 'viagem');
}

export function processRentals(s: GameState, t0: number, t1: number) {
  for (const r of ensureRentals(s)) {
    if (r.status === 'reservada' && r.pickupAt <= t1) {
      const here = s.location.cityId === r.pickup.cityId && !s.location.transit;
      if (here) {
        r.status = 'ativa';
        r.pickedAt = Math.max(r.pickupAt, t0);
        if (!s.activity || s.activity.until <= t0) s.activity = { kind: 'locadora', label: `Retirando o carro na ${r.company}`, start: r.pickedAt, until: r.pickedAt + PICKUP_MIN * MIN };
        const late = r.pickedAt - r.pickupAt > HOUR ? ` (com ${Math.round((r.pickedAt - r.pickupAt) / HOUR)}h de atraso)` : '';
        notify(s, 'Carro retirado 🔑', `${r.company} • ${r.carName} em ${r.pickup.name}${late}. Devolução: ${fmtWeekdayDate(r.returnAt)} ${fmtTime(r.returnAt)} em ${r.dropoff.name}.`, 'viagem');
      } else if (t1 - r.pickupAt >= NO_SHOW_HOURS * HOUR) {
        r.status = 'nao-retirada';
        const refund = Math.max(0, r.total - r.daily);
        if (refund > 0) earn(s, refund, 'viagens', `Reembolso parcial — ${r.company} (carro não retirado)`);
        releaseDeposit(s, r);
        notify(s, 'Reserva de carro perdida 🚗', `Você não apareceu em ${r.pickup.name} até ${NO_SHOW_HOURS}h depois do horário. A ${r.company} cobrou 1 diária (${brl(r.daily)}).`, 'perigo');
      }
    }
    if (r.status === 'ativa') {
      const remind = r.returnAt - 3 * HOUR;
      if (remind > t0 && remind <= t1) notify(s, 'Devolução do carro', `Devolva o carro da ${r.company} até ${fmtTime(r.returnAt)} em ${r.dropoff.name}.`, 'viagem');
      if (r.returnAt <= t1) {
        const where = rentalCityAt(s, r, t1);
        const driving = !!s.location.transit && s.bookings.some((b) => b.id === s.location.transit && b.option.rentalId === r.id);
        if (driving || s.location.transit) {
          if (t1 - r.returnAt > 3 * DAY) closeRental(s, r, 'recolhido');
          continue; // ainda na estrada / viajando: devolve quando chegar
        }
        if (s.location.cityId === r.dropoff.cityId && where === r.dropoff.cityId) {
          if (!s.activity || s.activity.until <= t0) { const st = Math.max(r.returnAt, t0); s.activity = { kind: 'locadora', label: `Devolvendo o carro na ${r.company}`, start: st, until: st + RETURN_MIN * MIN }; }
          closeRental(s, r, 'normal');
        } else closeRental(s, r, 'recolhido');
      }
    }
  }
}

/** Resumo para a interface. */
export function rentalSummary(r: CarRental) {
  const same = r.pickup.cityId === r.dropoff.cityId;
  return `${fmtDateTime(r.pickupAt)} → ${fmtDateTime(r.returnAt)} • ${same ? cityById(r.pickup.cityId).name : `${cityById(r.pickup.cityId).name} → ${cityById(r.dropoff.cityId).name}`}`;
}

export const companyOf = (r: { companyId: string }) => rentalCompanyById(r.companyId);
