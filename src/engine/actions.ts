// Ações do jogador. Todas mutam o estado e retornam { ok, msg }.
import { cookMeal, eatOut, orderDelivery } from './food';
import { venueOf } from './world';
import { CARS, FUEL_PRICE, HOUSING, MEALS, SHOP, housingById } from '../data/lifestyle';
import { BAGGAGE } from '../data/companies';
import { clubById, isRival } from '../data/clubs';
import { COURSES, EDU_NAMES } from '../data/jobs';
import { startTrying } from './life';
import { addXp, checkAchievements } from './achievements';
import { canPay, charge, earn, type PayMethod } from './finance';
import { isClassic, isFinal } from './league';
import { nightsOf } from './lodging';
import { blockAvailability, describeSeats, stadiumLayout, type StadiumBlock } from './stadium';
import { makePerson, meetPerson, MEET_PLACES } from './social';
import { applyHangout, hangoutById } from './hangouts';
import { addMoment, chatForPerson, ensurePhone, pushMsg } from './phone';
import { bookRental, checkRental, checkRentalTrip, depositSource, rentalPrice, rentalTrip, type RentalBookOpts, type RentalQuote } from './rental';
import { carTrip } from './travel';
import type { CarStopPick } from './roadStops';
import { docCheck, isIntlTrip, localPrice, tripCountry } from './abroad';
import { presaleDays, shopPrice, socioTicketDiscount, stayOff, travelOff } from './socio';
import { torcidaActive, torcidaTicketOff } from './torcida';
import { awardQuote, cardPoints, freeBagPerk, refundMiles, spendMiles, useBusVoucher } from './voyage';
import { memoryOnShirt } from './memories';
import { afterGroupBuy, groupPayError, holdOnCancel, payNowFor, type GroupPay } from './groupPay';
import { cityById } from '../data/cities';
import { isContinental } from '../data/competitions';
import { IOF_CARD } from '../data/international';
import { doTimedAction, minutesToNextMorning, statusAt } from './sim';
import { recordShared, taunt } from './friends';
import { DAY, HOUR, fmtDate } from './time';
import { carTripBlock, tripFuelEstimate } from './carUse';
import type { AccessMode, Fixture, GameState, HangoutKind, SeatSector, Stay, TransportOption, TravelBooking, UrbanMode } from './types';
import { R, brl, clamp, notify, uid } from './util';
import { CLOSE_FAMILY, isFamilyRole, personCity, shortName } from './people';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

// ---------- Ingressos ----------

export const SECTORS: { id: SeatSector; name: string; mult: number; desc: string }[] = [
  { id: 'arquibancada', name: 'Arquibancada', mult: 1, desc: 'Setor popular, onde a torcida canta o jogo todo.' },
  { id: 'cadeira', name: 'Cadeira', mult: 1.9, desc: 'Lugar marcado e boa visão.' },
  { id: 'cadeira-especial', name: 'Cadeira especial', mult: 3.2, desc: 'Setor central, próximo ao campo.' },
  { id: 'camarote', name: 'Camarote', mult: 9, desc: 'Buffet e open bar. Experiência premium.' },
  { id: 'visitante', name: 'Setor visitante', mult: 1.2, desc: 'Reservado à torcida adversária.' },
];

export function ticketPrice(s: GameState, f: Fixture, sector: SeatSector) {
  // torneios da FIFA: preço de evento internacional, sem setor de visitante
  const base = f.venue ? 140 + (s.league.strength[f.home] + s.league.strength[f.away] - 150) * 0.8 : 55 + (venueOf(f).capacity > 45000 ? 15 : 0) + (s.league.strength[f.home] - 60) * 0.8;
  const mult = (isClassic(f) ? 1.4 : 1) * (isFinal(f) ? 2.2 : f.venue ? 1.3 : f.comp === 'copa' || f.leg ? 1.3 : isContinental(f.comp) ? 1.45 : f.comp === 'estadual' && !f.stage ? 0.8 : 1);
  const sec = SECTORS.find((x) => x.id === sector)!;
  const discount = sector === 'arquibancada' ? 1 - torcidaTicketOff(s) : 1;
  return Math.round(base * mult * sec.mult * discount);
}

export function sectorsFor(s: GameState, f: Fixture) {
  const my = s.character.clubId;
  const away = f.away === my && !f.venue;
  return SECTORS.filter((x) => (away ? x.id === 'visitante' || x.id === 'cadeira' : x.id !== 'visitante')).map((x) => ({ ...x, price: ticketPrice(s, f, x.id) }));
}

/** Abertura das vendas: 20 dias antes, ou antes disso na pré-venda de sócio. */
export const salesOpenAt = (s: GameState, f: Fixture) => f.kickoff - ((f.venue ? 60 : 20) + presaleDays(s, f)) * DAY;
export const salesOpen = (s: GameState, f: Fixture) => !f.played && f.kickoff > s.now && s.now >= salesOpenAt(s, f);

/** Preço de um lugar num setor específico do mapa do estádio. */
export const blockPrice = (s: GameState, f: Fixture, b: StadiumBlock) => Math.round(ticketPrice(s, f, b.type) * b.priceMult);

/** Setor do mapa liberado para o torcedor nesta partida (mandante x visitante). */
export function blockAllowed(s: GameState, f: Fixture, b: StadiumBlock) {
  return sectorsFor(s, f).some((x) => x.id === b.type);
}

export function buyTicket(s: GameState, f: Fixture, sector: SeatSector, qty: number, companions: string[], urbanMode: UrbanMode, pay: PayMethod, place?: { blockId: string; seats: string[] }, group?: GroupPay): Res {
  if (!salesOpen(s, f)) return fail('Vendas indisponíveis para esta partida (abrem 20 dias antes).');
  if (s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido')) return fail('Você já tem ingresso para este jogo.');
  let block: StadiumBlock | undefined;
  let unit = ticketPrice(s, f, sector);
  if (place) {
    block = stadiumLayout(f.venue ?? f.home).blocks.find((b) => b.id === place.blockId);
    if (!block) return fail('Setor não encontrado.');
    if (!blockAllowed(s, f, block)) return fail('Este setor não está liberado para a sua torcida.');
    const seats = Array.from(new Set(place.seats));
    if (seats.length !== qty) return fail(`Escolha ${qty} lugar(es) no mapa.`);
    const { taken } = blockAvailability(s, f, block);
    if (seats.some((id) => !id.startsWith(`${block!.id}-`) || taken.has(id))) return fail('Algum lugar escolhido já foi vendido. Escolha outro.');
    sector = block.type;
    unit = blockPrice(s, f, block);
  }
  if (qty < 1 || qty > MAX_TICKETS) return fail(`Quantidade inválida (1 a ${MAX_TICKETS}).`);
  const gErr = groupPayError(s, group, f.kickoff);
  if (gErr) return fail(gErr);
  const socioOff = socioTicketDiscount(s, f, unit);
  const stadiumCity = venueOf(f).cityId;
  const abroad = cityById(stadiumCity).country !== cityById(s.character.homeCityId).country;
  const net = unit * qty - socioOff;
  // compra no site do clube estrangeiro: cartão internacional paga IOF
  const total = abroad ? Math.round(net * (1 + IOF_CARD)) : net;
  const where = block ? block.name : SECTORS.find((x) => x.id === sector)!.name;
  const payNow = payNowFor(total, group, s);
  const res = charge(s, payNow, 'futebol', `Ingresso ${clubById(f.home).short} x ${clubById(f.away).short} (${qty}x ${where})${abroad ? ` • ${localPrice(stadiumCity, net, s.now)} + IOF` : ''}${payNow < total ? ' • sua parte' : ''}`, pay);
  if (!res.ok) return fail(res.error!);
  const ticketId = uid(s, 'tk');
  s.tickets.push({
    id: ticketId, fixtureId: f.id, sector, qty, companions: companions.slice(0, qty - 1), price: total, boughtAt: s.now, urbanMode, status: 'valido',
    ...(block && place ? { block: block.id, blockName: block.name, seats: place.seats.slice() } : {}),
  });
  const extra = afterGroupBuy(s, group, { kind: 'ingresso', refIds: [ticketId], total, desc: `ingressos ${clubById(f.home).short} x ${clubById(f.away).short}`, eventAt: f.kickoff, pay });
  return ok(`Ingresso comprado! ${qty}x ${SECTORS.find((x) => x.id === sector)!.name}${block ? ` • ${block.name} (${describeSeats(place!.seats)})` : ''} por ${brl(total)}${socioOff ? ` (sócio: -${brl(socioOff)})` : ''}.${extra}`);
}

/** Máximo de ingressos por compra (grupo grande vai junto). */
export const MAX_TICKETS = 10;

// ---------- Transporte ----------

/** Países ligados ao Brasil por estrada (Mercosul + Chile). */
const ROAD_COUNTRIES = new Set(['Brasil', 'Argentina', 'Uruguai', 'Paraguai', 'Chile']);

export const CLASS_MULT: Record<string, number> = { Econômica: 1, 'Premium Economy': 1.6, Executiva: 2.8 };

export function transportTotal(o: TransportOption, passengers: number, travelClass: string, baggage: string, seats: number[]) {
  let unit = o.price;
  if (o.mode === 'aviao') unit *= CLASS_MULT[travelClass] ?? 1;
  const bag = o.mode === 'aviao' && travelClass !== 'Executiva' ? (BAGGAGE.find((b) => b.id === baggage)?.price ?? 0) : 0;
  const seatExtra = o.mode === 'aviao' ? seats.filter((x) => x <= 30).length * 59 : 0;
  return Math.round(unit * passengers + bag * passengers + seatExtra);
}

/** Quanto a categoria do programa de fidelidade abate da bagagem despachada. */
export function bagPerkDiscount(s: GameState, o: TransportOption, passengers: number, travelClass: string, baggage: string) {
  if (o.mode !== 'aviao' || travelClass === 'Executiva' || !freeBagPerk(s, o.company)) return 0;
  const first = BAGGAGE.find((b) => b.id === 'mala23')!.price;
  return (baggage === 'mala23' || baggage === 'mala2x23' ? first : 0) * passengers;
}

export interface TransportExtras { useMiles?: boolean; voucher?: boolean; accessFrom?: AccessMode; accessTo?: AccessMode }

export function bookTransport(s: GameState, o: TransportOption, opts: { passengers: number; companions: string[]; seats: number[]; travelClass: string; baggage: string; pay: PayMethod; tripTag?: string; group?: GroupPay } & TransportExtras): Res {
  if (o.depart <= s.now) return fail('Esse horário já passou.');
  const gErr = groupPayError(s, opts.group, o.depart);
  if (gErr) return fail(gErr);
  if (opts.group?.mode === 'parte' && opts.useMiles) return fail('Com milhas você emite tudo de uma vez: escolha "pago tudo e racho".');
  if (o.mode === 'carro' && !s.car && !o.rentalId) return fail('Você não tem carro. Compre um em Viagens › Garagem, ou alugue um.');
  if (o.mode === 'carro') {
    const block = carTripBlock(s, o, opts.passengers);
    if (block) return fail(block);
  }
  if (o.rentalId) {
    const err = checkRentalTrip(s, o);
    if (err) return fail(err);
  }
  if (isIntlTrip(o)) {
    const dc = docCheck(s, o.depart, tripCountry(o));
    if (!dc.ok) return fail(dc.msg);
    if (o.mode === 'carro' && !ROAD_COUNTRIES.has(cityById(o.fromCity).country) || o.mode === 'carro' && !ROAD_COUNTRIES.has(cityById(o.toCity).country)) return fail('Não há estrada ligando essas cidades: vá de avião.');
    if (s.car && o.mode === 'carro' && !o.rentalId && s.car.condition < 40) return fail('Carro em estado ruim para cruzar a fronteira: faça a revisão antes.');
  }
  if (o.mode === 'carro' && (!ROAD_COUNTRIES.has(cityById(o.fromCity).country) || !ROAD_COUNTRIES.has(cityById(o.toCity).country))) return fail('Seu carro não chega até aí: vá de avião (ou de trem/ônibus local).');
  if (o.orgId && (!torcidaActive(s) || s.torcida?.orgId !== o.orgId)) return fail('Esta caravana é exclusiva dos filiados da torcida organizada (com a mensalidade em dia).');
  if (o.mode !== 'carro' && opts.seats.length !== opts.passengers) return fail(`Escolha ${opts.passengers} assento(s).`);
  let total = o.mode === 'carro' ? o.price : transportTotal(o, opts.passengers, opts.travelClass, opts.baggage, opts.seats);
  // carro próprio: só os pedágios agora; o combustível é pago nos postos durante a viagem
  const ownCar = o.mode === 'carro' && !!s.car && !o.rentalId;
  if (ownCar) total = o.tolls ?? Math.max(0, Math.round(o.price - tripFuelEstimate(s, o.distanceKm, o.fromCity).cost));
  total = Math.max(0, total - bagPerkDiscount(s, o, opts.passengers, opts.travelClass, opts.baggage));
  const off = o.mode === 'carro' ? 0 : travelOff(s, opts.tripTag);
  if (off) total = Math.round(total * (1 - off));
  let milesUsed = 0;
  let milesProgram = '';
  if (opts.useMiles) {
    const fare = o.price * (CLASS_MULT[opts.travelClass] ?? 1) * opts.passengers;
    const q = awardQuote(s, o, opts.passengers, fare);
    if (!q) return fail('Essa companhia não tem programa de milhas no jogo.');
    if (!q.enough) return fail(`Saldo insuficiente: faltam ${(q.miles - q.balance).toLocaleString('pt-BR')} ${q.program.unit}.`);
    // pagamos em milhas só a tarifa; taxas, bagagem e assentos saem em dinheiro
    const extras = Math.max(0, total - Math.round(fare * (1 - off)));
    total = Math.round(q.tax + extras);
    milesUsed = q.miles;
    milesProgram = q.program.id;
  }
  let voucherUsed = 0;
  if (opts.voucher && o.mode === 'onibus') {
    voucherUsed = useBusVoucher(s, o.company, total);
    if (!voucherUsed) return fail('Você não tem voucher dessa empresa.');
    total -= voucherUsed;
  }
  const desc = `${o.mode === 'aviao' ? 'Passagem aérea' : o.mode === 'onibus' ? 'Passagem de ônibus' : o.mode === 'caravana' ? 'Caravana' : o.rentalId ? 'Combustível e pedágios (carro alugado)' : 'Pedágios'} — ${o.company} (${fmtDate(o.depart)})`;
  const payNow = payNowFor(total, opts.group, s);
  const res = charge(s, payNow, 'viagens', payNow < total ? `${desc} • sua parte` : desc, opts.pay);
  if (!res.ok) return fail(res.error!);
  if (milesUsed) spendMiles(s, milesProgram, milesUsed, `Passagem ${o.code}`);
  cardPoints(s, payNow, opts.pay, `${o.company}`);
  const before = s.bookings.length;
  const make = (opt: TransportOption): TravelBooking => ({
    id: uid(s, 'bk'),
    option: opt,
    passengers: opts.passengers,
    companions: opts.companions,
    seats: opts.seats,
    category: o.mode === 'aviao' ? opts.travelClass : o.category,
    baggage: opts.baggage,
    price: total,
    boughtAt: s.now,
    status: 'confirmada',
    checkedIn: false,
    gate: o.mode === 'aviao' ? `${R(s).pick(['A', 'B', 'C'])}${R(s).int(1, 30)}` : undefined,
    delayMin: 0,
    incidents: [],
    actualDepart: opt.depart,
    actualArrive: opt.arrive,
    tripTag: opts.tripTag,
    ...(milesUsed ? { paidMiles: milesUsed } : {}),
    ...(voucherUsed ? { voucher: true } : {}),
    ...(opts.accessFrom ? { accessFrom: opts.accessFrom } : {}),
    ...(opts.accessTo ? { accessTo: opts.accessTo } : {}),
  });
  if (o.mode === 'caravana' && o.legs.length === 2) {
    const [ida, volta] = o.legs;
    s.bookings.push(make({ ...o, id: o.id + '-ida', legs: [ida], depart: ida.depart, arrive: ida.arrive }));
    s.bookings.push(make({ ...o, id: o.id + '-volta', legs: [volta], fromCity: o.toCity, toCity: o.fromCity, fromTerminal: o.toTerminal, toTerminal: o.fromTerminal, depart: volta.depart, arrive: volta.arrive, price: 0 }));
  } else s.bookings.push(make(o));
  if (ownCar) Object.assign(s.bookings[s.bookings.length - 1], { fuelLive: true, fuelKm: 0 });
  for (const pid of opts.companions) {
    const p = s.people.find((x) => x.id === pid);
    if (p) p.affinity = clamp(p.affinity + 4);
  }
  const extra = afterGroupBuy(s, opts.group, { kind: 'passagem', refIds: s.bookings.slice(before).map((b) => b.id), total, desc: `passagens ${o.company} (${fmtDate(o.depart)})`, eventAt: o.depart, pay: opts.pay });
  return ok(`Reserva ${opts.group?.mode === 'parte' ? 'feita' : 'confirmada'}: ${o.company}, saída ${fmtDate(o.depart)}. Total ${brl(total)}${milesUsed ? ` + ${milesUsed.toLocaleString('pt-BR')} milhas/pontos` : ''}.${extra}`);
}

/**
 * Aluga o carro e já marca as viagens de estrada com ele (ida e, se houver, volta).
 * Confere tudo antes (caução, saldo/limite, janela do aluguel) para não deixar
 * meia reserva feita.
 */
export function bookRentalTrip(s: GameState, q: RentalQuote, o: RentalBookOpts, legs: { from: string; to: string; depart: number; picks?: (CarStopPick | undefined)[] }[], extra: { companions: string[]; tripTag?: string }): Res {
  const err = checkRental(s, q, o);
  if (err) return fail(err);
  const trips = legs.map((l) => carTrip(s, l.from, l.to, l.depart, { name: q.company, kmPerL: q.kmPerL }, l.picks).option);
  for (const t of trips) {
    if (t.depart <= s.now) return fail('O horário de saída já passou.');
    if (t.depart < o.pickupAt) return fail('A saída precisa ser depois da retirada do carro.');
    if (t.arrive > o.returnAt) return fail('A viagem termina depois da devolução do carro.');
  }
  const price = rentalPrice(q, o.pickup, o);
  const fuel = trips.reduce((a, t) => a + t.price, 0);
  const pay = canPay(s, price.total + fuel, o.pay);
  if (!pay.ok) return fail(pay.error!);
  if (!depositSource(s, q.deposit, price.total + fuel, o.pay)) return fail(`Sem limite no cartão nem saldo para a caução de ${brl(q.deposit)}.`);
  const r = bookRental(s, q, o);
  if (!r.ok || !r.rentalId) return r;
  const rental = s.rentals.find((x) => x.id === r.rentalId)!;
  for (const [i, l] of legs.entries()) {
    const t = rentalTrip(s, rental, l.from, l.to, l.depart, l.picks).option;
    const b = bookTransport(s, t, { passengers: 1 + extra.companions.length, companions: extra.companions, seats: [], travelClass: '', baggage: '', pay: o.pay, tripTag: i === 0 ? extra.tripTag : undefined });
    if (!b.ok) return fail(`Carro reservado, mas a viagem não foi marcada: ${b.msg}`);
  }
  return ok(`${r.msg} ${legs.length > 1 ? 'Ida e volta de carro marcadas' : 'Viagem de carro marcada'} (${brl(fuel)} de combustível e pedágios).`);
}

export function checkIn(s: GameState, bookingId: string): Res {
  const b = s.bookings.find((x) => x.id === bookingId);
  if (!b || b.option.mode !== 'aviao') return fail('Reserva inválida.');
  if (b.status !== 'confirmada') return fail('Check-in indisponível.');
  const diff = b.option.depart - s.now;
  if (diff > 48 * HOUR) return fail('O check-in abre 48h antes do voo.');
  b.checkedIn = true;
  return ok(`Check-in feito! Embarque às ${new Date(b.option.depart - 40 * 60000).toISOString().slice(11, 16).replace(':', 'h')}, portão ${b.gate}.`);
}

export function cancelBooking(s: GameState, bookingId: string): Res {
  const b = s.bookings.find((x) => x.id === bookingId);
  if (!b || b.status !== 'confirmada') return fail('Não é possível cancelar.');
  const full = Math.round(b.price * (b.option.depart - s.now > 7 * DAY ? 0.7 : 0.3));
  const g = holdOnCancel(s, b.id, full);
  if (g.handled) return ok('Reserva em grupo ainda não confirmada: cancelada sem multa e com estorno da sua parte.');
  const refund = g.mine;
  b.status = 'cancelada';
  refundMiles(s, b);
  if (refund > 0) earn(s, refund, 'viagens', `Reembolso parcial — ${b.option.company}`);
  return ok(`Reserva cancelada. Reembolso de ${brl(refund)}${refund < full ? ' (sua parte; a galera recebe a dela)' : ''}.`);
}

/** Remarcação: grátis se a empresa cancelou; taxa se o jogador perdeu. */
export function rebook(s: GameState, bookingId: string, o: TransportOption, pay: PayMethod): Res {
  const b = s.bookings.find((x) => x.id === bookingId);
  if (!b || (b.status !== 'remarcar' && b.status !== 'perdida')) return fail('Reserva não precisa de remarcação.');
  if (o.depart <= s.now) return fail('Horário já passou.');
  const fee = b.status === 'remarcar' ? 0 : o.mode === 'aviao' ? 250 + Math.max(0, o.price - b.option.price) * b.passengers : Math.round(o.price * 0.5) * b.passengers;
  if (fee > 0) {
    const res = charge(s, fee, 'viagens', `Remarcação — ${o.company}`, pay);
    if (!res.ok) return fail(res.error!);
  }
  b.status = 'cancelada';
  const seats: number[] = [];
  for (let n = 1; seats.length < b.passengers && n <= o.seatsTotal; n++) if (!o.seatsTaken.includes(n)) seats.push(n);
  s.bookings.push({ ...b, id: uid(s, 'bk'), option: o, status: 'confirmada', checkedIn: false, delayMin: 0, incidents: [], seats, actualDepart: o.depart, actualArrive: o.arrive, boughtAt: s.now });
  return ok(fee ? `Remarcado com taxa de ${brl(fee)}.` : 'Remarcado sem custo.');
}

// ---------- Hospedagem ----------

/** `split`: lista de quem racha (modo antigo = pago tudo e racho) ou o pagamento em grupo. */
export function bookStay(s: GameState, st: Omit<Stay, 'id' | 'status'>, pay: PayMethod, split: string[] | GroupPay = []): Res {
  const group: GroupPay | undefined = Array.isArray(split) ? (split.length ? { mode: 'tudo', with: split } : undefined) : split;
  const gErr = groupPayError(s, group, st.checkIn);
  if (gErr) return fail(gErr);
  const off = stayOff(s, st.cityId, st.checkIn, st.checkOut);
  const total = off ? Math.round(st.total * (1 - off)) : st.total;
  const payNow = payNowFor(total, group, s);
  const res = charge(s, payNow, 'hospedagem', `${st.name} (${nightsOf(st)} noite(s))${payNow < total ? ' • sua parte' : ''}`, pay);
  if (!res.ok) return fail(res.error!);
  const id = uid(s, 'st');
  s.stays.push({ ...st, total, id, status: 'reservada', ...(off ? { socioOff: off } : {}) });
  cardPoints(s, payNow, pay, st.name);
  const extra = afterGroupBuy(s, group, { kind: 'hospedagem', refIds: [id], total, desc: st.name.split(' — ')[0], eventAt: st.checkIn, pay });
  return ok(`Hospedagem reservada: ${st.name}${off ? ` (sócio -${Math.round(off * 100)}%)` : ''}.${extra}`);
}

export function cancelStay(s: GameState, id: string): Res {
  const st = s.stays.find((x) => x.id === id);
  if (!st || st.status !== 'reservada') return fail('Não é possível cancelar.');
  const full = st.checkIn - s.now > 2 * DAY ? st.total : Math.round(st.total * 0.5);
  const g = holdOnCancel(s, st.id, full);
  if (g.handled) return ok('Hospedagem em grupo ainda não confirmada: cancelada sem multa e com estorno da sua parte.');
  const refund = g.mine;
  st.status = 'cancelada';
  earn(s, refund, 'hospedagem', `Reembolso — ${st.name}`);
  return ok(`Reserva cancelada. Reembolso de ${brl(refund)}.`);
}

// ---------- Carro ----------

export function buyCar(s: GameState, modelId: string, pay: PayMethod): Res {
  const m = CARS.find((c) => c.id === modelId)!;
  const tradeIn = s.car ? Math.round(CARS.find((c) => c.id === s.car!.modelId)!.price * 0.6 * (s.car.condition / 100)) : 0;
  const price = m.price - tradeIn;
  const res = charge(s, price, 'transporte', `Compra de veículo: ${m.name}${tradeIn ? ` (entrada do usado: ${brl(tradeIn)})` : ''}`, pay);
  if (!res.ok) return fail(res.error!);
  s.car = { modelId: m.id, name: m.name, kmPerL: m.kmPerL, condition: m.condition, km: 0, fuel: m.tank / 2, tank: m.tank, boughtAt: s.now };
  s.needs.happiness = clamp(s.needs.happiness + 10);
  return ok(`Carro novo na garagem: ${m.name}!`);
}

export function refuel(s: GameState): Res {
  if (!s.car) return fail('Sem carro.');
  const liters = s.car.tank - s.car.fuel;
  if (liters < 1) return fail('Tanque já está cheio.');
  const res = charge(s, Math.round(liters * FUEL_PRICE), 'transporte', `Abastecimento (${liters.toFixed(0)} L)`);
  if (!res.ok) return fail(res.error!);
  s.car.fuel = s.car.tank;
  return ok(`Tanque cheio! ${liters.toFixed(0)} litros.`);
}

export function maintainCar(s: GameState): Res {
  if (!s.car) return fail('Sem carro.');
  const cost = Math.round(350 + (100 - s.car.condition) * 18);
  const res = charge(s, cost, 'transporte', 'Revisão e manutenção do carro');
  if (!res.ok) return fail(res.error!);
  s.car.condition = 100;
  doTimedAction(s, 'oficina', 'Na oficina', 120);
  return ok(`Revisão feita por ${brl(cost)}. Carro 100%.`);
}

export function sellCar(s: GameState): Res {
  if (!s.car) return fail('Sem carro.');
  const v = Math.round(CARS.find((c) => c.id === s.car!.modelId)!.price * 0.65 * (s.car.condition / 100));
  earn(s, v, 'transporte', `Venda do carro ${s.car.name}`);
  s.car = null;
  return ok(`Carro vendido por ${brl(v)}.`);
}

// ---------- Vida pessoal ----------

function workWarning(s: GameState, minutes: number) {
  for (let m = 0; m < minutes; m += 15) {
    const st = statusAt(s, s.now + m * 60000);
    if (st.absentFromWork || st.status === 'trabalho') return true;
  }
  return false;
}

export function conflictsWithWork(s: GameState, minutes: number) {
  return workWarning(s, minutes);
}

/** Atalhos antigos de refeição (agora ligados ao sistema de alimentação). */
export function eat(s: GameState, mealId: string): Res {
  if (mealId === 'casa') return cookMeal(s);
  if (mealId === 'delivery') return orderDelivery(s, 'marmitex');
  if (mealId === 'restaurante') return eatOut(s, 'executivo');
  if (mealId === 'lanche') return eatOut(s, 'lanchonete');
  const m = MEALS.find((x) => x.id === mealId);
  if (!m) return fail('Refeição desconhecida.');
  return fail(`${m.name} indisponível.`);
}

export function sleep(s: GameState, hours?: number): Res {
  const min = hours ? hours * 60 : minutesToNextMorning(s);
  doTimedAction(s, 'sono', 'Dormindo', min);
  return ok(hours ? `Cochilou ${hours}h.` : 'Bom dia! Você dormiu até as 7h.');
}

export const LEISURE = [
  { id: 'academia', name: 'Academia', emoji: '🏋️', cost: 15, minutes: 90, fx: { health: 6, energy: -12, stress: -10, happiness: 3 } },
  { id: 'corrida', name: 'Correr no parque', emoji: '🏃', cost: 0, minutes: 60, fx: { health: 4, energy: -10, stress: -8, happiness: 2 } },
  { id: 'cinema', name: 'Cinema', emoji: '🎬', cost: 45, minutes: 180, fx: { happiness: 8, stress: -10 } },
  { id: 'descansar', name: 'Descansar em casa', emoji: '🛋️', cost: 0, minutes: 120, fx: { energy: 12, stress: -8 } },
  { id: 'videogame', name: 'Jogar videogame', emoji: '🎮', cost: 0, minutes: 120, fx: { happiness: 6, stress: -10, energy: -2 }, requires: 'videogame' },
  { id: 'medico', name: 'Consulta médica', emoji: '🩺', cost: 180, minutes: 180, fx: { health: 30, stress: -3 } },
  { id: 'terapia', name: 'Sessão de terapia', emoji: '🧠', cost: 150, minutes: 60, fx: { stress: -22, happiness: 6 } },
] as const;

export function leisure(s: GameState, id: string): Res {
  const l = LEISURE.find((x) => x.id === id)!;
  if ('requires' in l && !s.inventory.some((i) => i.itemId === l.requires)) return fail('Você precisa comprar um videogame (aba Compras).');
  if (l.cost) {
    const res = charge(s, l.cost, id === 'medico' || id === 'terapia' ? 'saude' : 'lazer', l.name);
    if (!res.ok) return fail(res.error!);
  }
  for (const [k, v] of Object.entries(l.fx)) {
    const key = k as keyof GameState['needs'];
    s.needs[key] = clamp(s.needs[key] + (v as number));
  }
  doTimedAction(s, 'lazer', l.name, l.minutes);
  return ok(`${l.emoji} ${l.name} concluído.`);
}

export function moveHouse(s: GameState, housingId: string): Res {
  if (housingId === s.housingId) return fail('Você já mora aqui.');
  const h = housingById(housingId);
  const cost = h.rent + 800;
  if (h.rent > 0) {
    const res = charge(s, cost, 'moradia', `Mudança: caução + frete para ${h.name}`);
    if (!res.ok) return fail(res.error!);
  }
  s.housingId = housingId;
  s.needs.stress = clamp(s.needs.stress + 8);
  doTimedAction(s, 'mudanca', 'Fazendo mudança', 6 * 60);
  return ok(`Mudança concluída: ${h.name}.${h.rent ? ` Aluguel de ${brl(h.rent)}/mês a partir do próximo mês.` : ''}`);
}
export { HOUSING };

/** Custo do caminhão de mudança para outra cidade. */
export const MOVE_CITY_COST = 1500;

/** Muda a cidade onde você mora (ex.: voltar para Itapetininga). */
export function moveCity(s: GameState, cityId: string): Res {
  const old = s.character.homeCityId;
  if (cityId === old) return fail('Você já mora nessa cidade.');
  if (s.location.transit || s.location.cityId !== old) return fail('Volte para casa antes de fazer a mudança.');
  if (s.bookings.some((b) => b.status === 'confirmada' || b.status === 'em-andamento')) return fail('Cancele ou conclua suas viagens compradas antes de se mudar.');
  const res = charge(s, MOVE_CITY_COST, 'moradia', `Mudança para ${cityById(cityId).name}`);
  if (!res.ok) return fail(res.error!);
  s.character.homeCityId = cityId;
  s.location.cityId = cityId;
  for (const c of s.commitments) if (!c.done && c.cityId === old) c.cityId = cityId;
  s.needs.stress = clamp(s.needs.stress + 12);
  doTimedAction(s, 'mudanca', `Mudando para ${cityById(cityId).name}`, 8 * 60);
  const c = cityById(cityId);
  return ok(`Bem-vindo a ${c.name} – ${c.state}! Suas viagens agora saem de ${c.busStation}${s.job ? ' e seu emprego foi transferido junto' : ''}.`);
}

// ---------- Estudos ----------

export function enroll(s: GameState, courseId: string): Res {
  const c = COURSES.find((x) => x.id === courseId)!;
  if (s.education.courses.some((x) => x.courseId === courseId)) return fail('Você já está matriculado.');
  if (s.education.completed.includes(courseId)) return fail('Curso já concluído.');
  const order = ['fundamental', 'medio', 'tecnico', 'superior', 'pos'];
  if (order.indexOf(s.education.level) < order.indexOf(c.requires)) return fail(`Requer ${EDU_NAMES[c.requires]}.`);
  const res = charge(s, c.monthly, 'educacao', `Matrícula — ${c.name}`);
  if (!res.ok) return fail(res.error!);
  s.education.courses.push({ courseId, startedAt: s.now, hoursDone: 0 });
  return ok(`Matrícula feita em ${c.name}. Mensalidade de ${brl(c.monthly)} entra nas contas do mês.`);
}

export function study(s: GameState, courseId: string): Res {
  const e = s.education.courses.find((x) => x.courseId === courseId);
  if (!e) return fail('Não matriculado.');
  const c = COURSES.find((x) => x.id === courseId)!;
  if (s.needs.energy < 15) return fail('Muito cansado para estudar.');
  e.hoursDone += c.perSession;
  s.needs.energy = clamp(s.needs.energy - 8);
  s.needs.stress = clamp(s.needs.stress + 3);
  doTimedAction(s, 'estudo', `Estudando ${c.name}`, c.perSession * 60);
  if (e.hoursDone >= c.hours) {
    s.education.courses = s.education.courses.filter((x) => x.courseId !== courseId);
    s.education.completed.push(courseId);
    if (c.grants) s.education.level = c.grants;
    s.needs.happiness = clamp(s.needs.happiness + 20);
    notify(s, 'Formatura! 🎓', `Você concluiu ${c.name}.${c.grants ? ` Escolaridade: ${EDU_NAMES[c.grants]}.` : ''}`, 'sucesso');
    return ok(`Curso concluído: ${c.name}!`);
  }
  return ok(`Estudou ${c.perSession}h (${e.hoursDone}/${c.hours}h).`);
}

export function dropCourse(s: GameState, courseId: string): Res {
  s.education.courses = s.education.courses.filter((x) => x.courseId !== courseId);
  return ok('Matrícula trancada.');
}

export function workOnBusiness(s: GameState): Res {
  if (!s.business) return fail('Você não tem negócio.');
  s.business.management = clamp(s.business.management + 22);
  s.needs.energy = clamp(s.needs.energy - 10);
  s.needs.stress = clamp(s.needs.stress + 5);
  doTimedAction(s, 'negocio', `Cuidando do ${s.business.name}`, 240);
  return ok('4 horas dedicadas ao negócio. Gestão melhorou.');
}

// ---------- Social ----------

function person(s: GameState, id: string) {
  return s.people.find((p) => p.id === id)!;
}

export function talk(s: GameState, id: string): Res {
  const p = person(s, id);
  const today = s.counters['talk-' + id] === Math.floor(s.now / DAY);
  p.affinity = clamp(p.affinity + (today ? 0.5 : 3));
  p.lastContact = s.now;
  if (!today) recordShared(s, [id], 'papo', 0.7);
  s.counters['talk-' + id] = Math.floor(s.now / DAY);
  const rival = isRival(p.clubId, s.character.clubId);
  doTimedAction(s, 'social', `Conversando com ${p.name}`, 20);
  return ok(rival ? `Resenha com ${p.name}: muita zoeira sobre o clássico. 😂` : `Bom papo com ${p.name}.`);
}

export function goOut(s: GameState, id: string): Res {
  const p = person(s, id);
  const res = charge(s, 80, 'lazer', `Bar com ${p.name}`);
  if (!res.ok) return fail(res.error!);
  p.affinity = clamp(p.affinity + 9);
  p.lastContact = s.now;
  recordShared(s, [id], 'role', 4);
  s.needs.happiness = clamp(s.needs.happiness + 7);
  s.needs.stress = clamp(s.needs.stress - 9);
  s.needs.health = clamp(s.needs.health - 1);
  if (R(s).chance(0.25)) meetPerson(s, 'bar');
  doTimedAction(s, 'social', `No bar com ${p.name}`, 180);
  return ok(`Noite boa no bar com ${p.name}! Afinidade +9.`);
}

export function gift(s: GameState, id: string): Res {
  const p = person(s, id);
  const res = charge(s, 100, 'compras', `Presente para ${p.name}`);
  if (!res.ok) return fail(res.error!);
  p.affinity = clamp(p.affinity + 7);
  if (p.role === 'parceiro' || p.romance > 0) p.romance = clamp(p.romance + 6);
  return ok(`${p.name} adorou o presente.`);
}

export function date(s: GameState, id: string): Res {
  const p = person(s, id);
  const res = charge(s, 120, 'lazer', `Encontro com ${p.name}`);
  if (!res.ok) return fail(res.error!);
  const r = R(s);
  const gain = r.int(5, 15) + (s.inventory.some((i) => i.itemId === 'roupas') ? 3 : 0);
  p.romance = clamp(p.romance + gain);
  p.affinity = clamp(p.affinity + 4);
  p.lastContact = s.now;
  s.needs.happiness = clamp(s.needs.happiness + 8);
  doTimedAction(s, 'social', `Encontro com ${p.name}`, 180);
  return ok(`Encontro com ${p.name}: romance +${gain}.`);
}

export function advanceRelationship(s: GameState, id: string): Res {
  const p = person(s, id);
  const rel = s.relationship;
  const r = R(s);
  if (rel.status === 'solteiro') {
    if (p.romance < 45) return fail(`${p.name} ainda não está pronto(a) para namorar. Romance mínimo: 45.`);
    if (!r.chance(0.4 + p.romance / 150)) { p.romance = clamp(p.romance - 8); return fail(`${p.name} quer ir com calma.`); }
    s.relationship = { status: 'namorando', partnerId: id, since: s.now };
    p.role = 'parceiro';
    s.needs.happiness = clamp(s.needs.happiness + 20);
    return ok(`Vocês estão namorando! ❤️`);
  }
  if (rel.partnerId !== id) return fail('Você já está em um relacionamento.');
  if (rel.status === 'namorando') {
    if (s.now - rel.since < 90 * DAY || p.romance < 70) return fail('Ainda é cedo para noivar (90 dias de namoro e romance 70+).');
    const res = charge(s, 3500, 'compras', 'Aliança de noivado');
    if (!res.ok) return fail(res.error!);
    s.relationship = { ...rel, status: 'noivo', since: s.now };
    s.needs.happiness = clamp(s.needs.happiness + 20);
    return ok('Noivado! 💍');
  }
  // casamento e filhos agora têm planejamento completo (engine/life.ts)
  if (rel.status === 'noivo') return fail('Marquem a data, convidados e lua de mel em Perfil › Eventos da vida › Casamento.');
  if (rel.status === 'casado') return startTrying(s);
  return fail('Nada a fazer.');
}

export function breakUp(s: GameState): Res {
  const p = s.people.find((x) => x.id === s.relationship.partnerId);
  if (!p) return fail('Você está solteiro.');
  p.role = 'conhecido';
  p.romance = 0;
  p.affinity = clamp(p.affinity - 30);
  s.relationship = { status: 'solteiro', partnerId: null, since: s.now };
  s.needs.happiness = clamp(s.needs.happiness - 15);
  return ok('Relacionamento encerrado.');
}

export function goMeet(s: GameState, placeId: string): Res {
  const place = MEET_PLACES.find((p) => p.id === placeId)!;
  if (place.cost) {
    const res = charge(s, place.cost, 'lazer', place.name);
    if (!res.ok) return fail(res.error!);
  }
  const p = meetPerson(s, placeId);
  if (placeId === 'torcida') s.fan.reputation = clamp(s.fan.reputation + 2);
  s.needs.happiness = clamp(s.needs.happiness + 3);
  doTimedAction(s, 'social', place.name, place.minutes);
  return p ? ok(`Você conheceu ${p.name} (${clubById(p.clubId).name}).${p.romance ? ' Rolou um clima... 😉' : ''}`) : ok('Ninguém novo desta vez.');
}

export function createGroup(s: GameState, name: string, members: string[]): Res {
  if (!name.trim()) return fail('Dê um nome ao grupo.');
  if (members.length < 2) return fail('Escolha pelo menos 2 pessoas.');
  s.groups.push({ id: uid(s, 'g'), name: name.trim(), members, createdAt: s.now });
  return ok(`Grupo "${name}" criado.`);
}

export function bbq(s: GameState, groupId: string): Res {
  const g = s.groups.find((x) => x.id === groupId)!;
  const discount = s.inventory.some((i) => i.itemId === 'churrasqueira') || s.housingId === 'casa' ? 0.6 : 1;
  const cost = Math.round((80 + g.members.length * 35) * discount);
  const res = charge(s, cost, 'lazer', `Churrasco com ${g.name}`);
  if (!res.ok) return fail(res.error!);
  for (const id of g.members) {
    const p = s.people.find((x) => x.id === id);
    if (p) { p.affinity = clamp(p.affinity + 8); p.lastContact = s.now; }
  }
  recordShared(s, g.members, 'role', 5);
  s.needs.happiness = clamp(s.needs.happiness + 12);
  s.needs.stress = clamp(s.needs.stress - 12);
  s.needs.satiety = clamp(s.needs.satiety + 50);
  doTimedAction(s, 'social', `Churrasco: ${g.name}`, 300);
  return ok(`Churrasco com ${g.name} por ${brl(cost)}. Todos se divertiram!`);
}

export function watchAtBar(s: GameState, f: Fixture, friendIds: string[]): Res {
  if (f.kickoff - s.now > 3 * HOUR || f.kickoff < s.now - 30 * 60000) return fail('Combine o bar até 3h antes do jogo.');
  const res = charge(s, 70, 'futebol', `Jogo no bar: ${clubById(f.home).short} x ${clubById(f.away).short}`);
  if (!res.ok) return fail(res.error!);
  for (const id of friendIds) {
    const p = s.people.find((x) => x.id === id);
    if (p) { p.affinity = clamp(p.affinity + 7); p.lastContact = s.now; }
  }
  recordShared(s, friendIds, 'jogo', 5);
  s.activity = { kind: 'bar-jogo', label: 'Vendo o jogo no bar', start: s.now, until: f.kickoff + 125 * 60000 };
  return ok('Mesa reservada no bar! Avance o tempo até o jogo.');
}

export function familyVisit(s: GameState): Res {
  if (s.location.transit) return fail('Você está viajando.');
  const here = s.people.filter((x) => isFamilyRole(x.role) && personCity(x, s.character.homeCityId) === s.location.cityId);
  if (!here.length) return fail('Nenhum parente seu mora nesta cidade.');
  for (const p of here) {
    p.affinity = clamp(p.affinity + 8);
    p.lastContact = s.now;
  }
  s.needs.happiness = clamp(s.needs.happiness + 6);
  s.needs.satiety = clamp(s.needs.satiety + 40);
  doTimedAction(s, 'familia', 'Almoço em família', 180);
  return ok('Almoço de família com direito a discussão sobre futebol. 🍝');
}

// ---------- Mais vida social ----------

/** Fazer um programa agora, com quem você escolher. */
export function hangoutNow(s: GameState, kind: HangoutKind, personIds: string[]): Res {
  const h = hangoutById(kind);
  if (s.location.transit) return fail('Você está viajando.');
  if (kind === 'almoco-familia' && s.location.cityId !== s.character.homeCityId) return fail('Sua família está na sua cidade.');
  const present = personIds.filter((id) => {
    const p = s.people.find((x) => x.id === id);
    return p && (personCity(p, s.character.homeCityId) === s.location.cityId || p.role === 'parceiro');
  });
  if (personIds.length && !present.length) return fail('Ninguém que você chamou mora na cidade onde você está. Chame quando estiver lá.');
  if (kind === 'happy-hour') {
    if (!s.job) return fail('Happy hour da firma precisa de um emprego.');
    if (!s.people.some((p) => p.role === 'colega')) for (let i = 0; i < 2; i++) s.people.push(makePerson(s, 'colega'));
    if (!present.length) present.push(...s.people.filter((p) => p.role === 'colega').slice(0, 3).map((p) => p.id));
    s.job.performance = clamp(s.job.performance + 1);
  }
  const res = applyHangout(s, kind, present);
  if (!res.ok) return fail(res.msg);
  ensurePhone(s);
  if (h.moment) addMoment(s, h.moment, `${h.name}${present.length ? ' com a galera' : ''}`, cityById(s.location.cityId).name, h.art, h.hue, 0.8 + Math.min(0.6, present.length * 0.1));
  const warn = conflictsWithWork(s, h.minutes) ? ' ⚠️ Isso cai no seu horário de trabalho (falta!).' : '';
  doTimedAction(s, 'social', h.name, h.minutes);
  return ok(res.msg + warn);
}

/** Ligação rápida (sem sair de casa). */
export function call(s: GameState, id: string): Res {
  const p = person(s, id);
  const today = s.counters['call-' + id] === Math.floor(s.now / DAY);
  const family = isFamilyRole(p.role);
  p.affinity = clamp(p.affinity + (today ? 0.5 : family ? 5 : 3));
  if (p.role === 'parceiro') p.romance = clamp(p.romance + (today ? 0.5 : 3));
  p.lastContact = s.now;
  s.counters['call-' + id] = Math.floor(s.now / DAY);
  s.needs.happiness = clamp(s.needs.happiness + (family || p.role === 'parceiro' ? 3 : 1));
  s.needs.stress = clamp(s.needs.stress - 2);
  doTimedAction(s, 'social', `Ligação com ${shortName(p)}`, family ? 30 : 15);
  return ok(family ? `Ligou para ${shortName(p)}. Coração quentinho ❤️` : `Papo bom por telefone com ${shortName(p)}.`);
}

/** Zoar alguém de outro time por mensagem (versão leve; a aba Amizades tem mais estilos). */
export function provoke(s: GameState, id: string): Res {
  return taunt(s, id, 'leve');
}

/** Pedir dinheiro emprestado para a família. */
export function askFamilyMoney(s: GameState, id: string): Res {
  const p = person(s, id);
  if (!CLOSE_FAMILY.includes(p.role)) return fail('Só a família empresta assim.');
  const key = 'pedido-' + id;
  if (s.counters[key] && s.now - s.counters[key] < 30 * DAY) return fail('Você pediu há pouco tempo. Espere um mês.');
  s.counters[key] = s.now;
  const r = R(s);
  if (r.chance(0.3 + p.affinity / 200)) {
    const v = r.pick([200, 300, 500, 800]);
    earn(s, v, 'familia', `Ajuda de ${shortName(p)}`);
    p.affinity = clamp(p.affinity - 3);
    return ok(`${shortName(p)} te mandou ${brl(v)}. "Mas é a última vez, hein!"`);
  }
  p.affinity = clamp(p.affinity - 5);
  return fail(`${shortName(p)} disse que também está apertado(a). 😕`);
}

/** Pix de presente/ajuda para alguém. */
export function sendPix(s: GameState, id: string, amount: number): Res {
  const p = person(s, id);
  const res = charge(s, amount, isFamilyRole(p.role) ? 'familia' : 'outros', `Pix para ${p.name}`);
  if (!res.ok) return fail(res.error!);
  p.affinity = clamp(p.affinity + Math.min(10, amount / 25));
  ensurePhone(s);
  pushMsg(s, chatForPerson(s, id), id, R(s).pick(['Nossa, obrigado(a)!! ❤️', 'Você é demais! 🙏', 'Não precisava! Valeu demais 😍']));
  return ok(`Pix de ${brl(amount)} enviado para ${shortName(p)}.`);
}

/** Noite tranquila em casa com o(a) parceiro(a). */
export function movieNight(s: GameState): Res {
  const p = s.people.find((x) => x.id === s.relationship.partnerId);
  if (!p) return fail('Você não está em um relacionamento.');
  p.romance = clamp(p.romance + 5);
  p.affinity = clamp(p.affinity + 3);
  p.lastContact = s.now;
  s.needs.happiness = clamp(s.needs.happiness + 5);
  s.needs.stress = clamp(s.needs.stress - 8);
  doTimedAction(s, 'social', `Noite de filme com ${shortName(p)}`, 150);
  return ok('Pipoca, sofá e filme a dois. 🍿❤️');
}

// ---------- Compromissos ----------

export function addCommitment(s: GameState, title: string, kind: 'pessoal' | 'consulta' | 'familia' | 'social', start: number, minutes: number): Res {
  if (!title.trim()) return fail('Dê um título ao compromisso.');
  if (start <= s.now) return fail('Escolha um horário no futuro.');
  s.commitments.push({ id: uid(s, 'c'), kind, title: title.trim(), start, end: start + minutes * 60000, cityId: s.character.homeCityId, done: false, blocking: true });
  return ok(`Compromisso agendado para ${fmtDate(start)}.`);
}

export function removeCommitment(s: GameState, id: string): Res {
  s.commitments = s.commitments.filter((c) => c.id !== id);
  return ok('Compromisso removido.');
}

// ---------- Compras e coleção ----------

export function buyItem(s: GameState, itemId: string, pay: PayMethod): Res {
  const it = SHOP.find((x) => x.id === itemId)!;
  const club = clubById(s.character.clubId);
  const name = it.clubItem ? `${it.name} — ${club.name}` : it.name;
  const price = shopPrice(s, it.price, it.clubItem);
  const res = charge(s, price, it.clubItem ? 'futebol' : 'compras', name + (price < it.price ? ' (desconto de sócio)' : ''), pay);
  if (!res.ok) return fail(res.error!);
  for (const [k, v] of Object.entries(it.effect ?? {})) {
    if (k === 'passion') s.fan.passion = clamp(s.fan.passion + v!);
    else if (k === 'reputation') s.fan.reputation = clamp(s.fan.reputation + v!);
    else if (k !== 'tvBonus') {
      const key = k as keyof GameState['needs'];
      s.needs[key] = clamp(s.needs[key] + v!);
    }
  }
  const cat = it.category === 'servico' ? 'eletronico' : it.category;
  s.inventory.push({ id: uid(s, 'i'), itemId, name, category: cat, acquiredAt: s.now, note: it.desc, displayed: it.clubItem, value: it.price });
  if (cat === 'camisa') memoryOnShirt(s, name, price, 'Comprada na loja do clube. Agora é vestir e ir pro jogo.');
  if (it.clubItem) addXp(s, 5);
  checkAchievements(s);
  return ok(`Comprado: ${name}.`);
}

export function toggleDisplay(s: GameState, invId: string): Res {
  const it = s.inventory.find((x) => x.id === invId);
  if (!it) return fail('Item não encontrado.');
  const limit = roomCapacity(s);
  if (!it.displayed && s.inventory.filter((x) => x.displayed).length >= limit) return fail(`Seu quarto comporta ${limit} itens expostos. Compre uma estante para aumentar.`);
  it.displayed = !it.displayed;
  return ok(it.displayed ? 'Item exposto no quarto.' : 'Item guardado.');
}

export const roomCapacity = (s: GameState) => 8 + s.inventory.filter((i) => i.itemId === 'estante').length * 10 + (s.housingId === 'apto' || s.housingId === 'casa' ? 4 : 0);

export function roomScore(s: GameState) {
  const pts: Record<string, number> = { camisa: 8, cachecol: 4, bola: 4, autografo: 15, foto: 3, ingresso: 2, oficial: 3, historico: 12, lembranca: 3 };
  return s.inventory.filter((i) => i.displayed).reduce((a, i) => a + (pts[i.category] ?? 1), 0);
}

export { MEALS, SHOP, CARS, addXp };
