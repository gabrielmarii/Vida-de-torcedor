// Organizar caravana: você escolhe o jogo fora, o veículo, o preço, a rota (cidades de
// embarque e paradas), chama a galera, recebe os Pix, fretam o veículo e vai junto.
// Reaproveita as viagens (TravelBooking modo 'caravana'), o mapa animado (tripMap),
// as paradas de estrada (roadStops) e a torcida organizada (torcida.ts).
// Sem violência: os imprevistos são pneu, atraso, brincadeira com rival e muita cantoria.

import { clubById } from '../data/clubs';
import { CITIES, cityById, haversineKm, roadKm } from '../data/cities';
import { FIRST_F, FIRST_M, LAST } from '../data/names';
import { isClassic, isFinal } from './league';
import { pushEvent } from './events';
import { charge, earn } from './finance';
import { unlock } from './achievements';
import { recordMemory, clubHue } from './memories';
import { citiesOnTheWay, roadStopLabel } from './roadStops';
import { addPresence, torcidaActive } from './torcida';
import { DAY, HOUR, MIN, fmtDate, fmtDateTime, fmtTime } from './time';
import { sectorsFor } from './actions';
import { venueOf } from './world';
import { isFamilyRole, shortName } from './people';
import type { Fixture, GameState, RoadStop, TransportOption, TravelBooking } from './types';
import { R, brl, clamp, notify, uid } from './util';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });
const r5 = (v: number) => Math.round(v / 5) * 5;

// ---------- Veículos ----------

export type VehicleId = 'van' | 'micro' | 'onibus';
export const VEHICLES: Record<VehicleId, { name: string; emoji: string; seats: number; base: number; perKm: number; kmh: number; hint: string }> = {
  van: { name: 'Van', emoji: '🚐', seats: 15, base: 350, perKm: 2.3, kmh: 74, hint: 'Pequena e animada. Fecha rápido, rende pouco.' },
  micro: { name: 'Micro-ônibus', emoji: '🚌', seats: 28, base: 600, perKm: 3.4, kmh: 70, hint: 'Meio-termo: boa lotação e custo médio.' },
  onibus: { name: 'Ônibus fretado', emoji: '🚍', seats: 46, base: 900, perKm: 4.6, kmh: 66, hint: 'Maior risco e maior retorno. Exige nome na praça.' },
};

/** Vagas para passageiros (o organizador ocupa uma). */
export const seatsFor = (v: VehicleId) => VEHICLES[v].seats - 1;
/** Custo do fretamento ida e volta (motorista, combustível, pedágio). */
export const charterCost = (v: VehicleId, km: number) => Math.round((VEHICLES[v].base + km * 2 * VEHICLES[v].perKm) / 10) * 10;

// ---------- Estado ----------

export type RiderKind = 'amigo' | 'familia' | 'torcida' | 'redes' | 'publico';
export interface Rider {
  id: string;
  name: string;
  kind: RiderKind;
  personId?: string;
  cityId: string;
  paid: boolean;
  joinedAt: number;
}

export type RestKind = 'posto' | 'restaurante' | 'descanso';
export type CaravanStatus = 'aberta' | 'fechada' | 'estrada' | 'concluida' | 'cancelada';
export type InviteTarget = 'amigos' | 'familia' | 'torcida' | 'redes';

export interface CaravanResult { revenue: number; costs: number; profit: number; riders: number; rep: number; clima: number; note: string }

export interface Caravan {
  id: string;
  name: string;
  fixtureId: string;
  vehicle: VehicleId;
  price: number;
  ticketBlock: boolean;
  ticketUnit: number;
  pickups: string[];
  rests: RestKind[];
  km: number;
  durationMin: number;
  depart: number;
  back: number;
  charter: number;
  deposit: number;
  status: CaravanStatus;
  riders: Rider[];
  invites: Partial<Record<InviteTarget, number>>;
  clima: number;
  createdAt: number;
  closeAt: number;
  log: string[];
  bookingIds: string[];
  /** prejuízo/lucro lançados nas finanças ao fechar */
  tickets?: number;
  result?: CaravanResult;
}

export interface CaravanOrg { rep: number; organized: number; riders: number; profit: number; cancelled: number }

export function ensureCaravans(s: GameState): Caravan[] {
  if (!s.caravans) s.caravans = [];
  return s.caravans;
}
export function ensureOrg(s: GameState): CaravanOrg {
  if (!s.caravanOrg) s.caravanOrg = { rep: 30, organized: 0, riders: 0, profit: 0, cancelled: 0 };
  return s.caravanOrg;
}

export const caravanById = (s: GameState, id: string) => ensureCaravans(s).find((c) => c.id === id);
export const paidRiders = (c: Caravan) => c.riders.filter((r) => r.paid);
export const activeCaravans = (s: GameState) => ensureCaravans(s).filter((c) => c.status === 'aberta' || c.status === 'fechada' || c.status === 'estrada');
export const caravanFixture = (s: GameState, c: Caravan) => s.league.fixtures.find((f) => f.id === c.fixtureId);

/** Nota do organizador (0-100) em palavras. */
export function orgTitle(rep: number) {
  return rep >= 85 ? 'Lenda das caravanas' : rep >= 65 ? 'Organizador respeitado' : rep >= 45 ? 'Organizador conhecido' : rep >= 25 ? 'Organizador iniciante' : 'Nome sujo na praça';
}

// ---------- Jogos e rota ----------

/** Jogos do seu time fora da sua cidade, de 4 a 45 dias, que dá para ir por estrada. */
export function caravanFixtures(s: GameState): Fixture[] {
  const my = s.character.clubId;
  const home = s.character.homeCityId;
  const homeCountry = cityById(home).country;
  return s.league.fixtures
    .filter((f) => {
      if (f.played || (f.home !== my && f.away !== my) || f.kickoff < s.now + 4 * DAY || f.kickoff > s.now + 45 * DAY) return false;
      const vc = venueOf(f).cityId;
      if (vc === home || cityById(vc).country !== homeCountry) return false;
      const km = roadKm(home, vc);
      return km >= 60 && km <= 2600;
    })
    .sort((a, b) => a.kickoff - b.kickoff);
}

export interface PickupOption { cityId: string; name: string; onWay: boolean; fromHomeKm: number }

/** Cidades onde dá para pegar gente: no caminho ou vizinhas de casa. */
export function pickupOptions(home: string, dest: string): PickupOption[] {
  const a = cityById(home);
  const b = cityById(dest);
  const way = new Map(citiesOnTheWay(home, dest).map((w) => [w.city.id, w.ratio]));
  const out: PickupOption[] = [];
  for (const c of CITIES) {
    if (c.id === home || c.id === dest || c.country !== a.country) continue;
    const dh = haversineKm(a, c);
    const onWay = way.has(c.id);
    if (!onWay && !(dh <= 80 && haversineKm(c, b) < haversineKm(a, b) + 30)) continue;
    out.push({ cityId: c.id, name: c.name, onWay, fromHomeKm: Math.round(dh) });
  }
  return out.sort((x, y) => x.fromHomeKm - y.fromHomeKm).slice(0, 10);
}

const REST_NAMES: Record<RestKind, string[]> = {
  posto: ['Posto Boa Viagem', 'Posto Rota Real', 'Posto Girassol', 'Posto Três Irmãos', 'Posto Cruzeiro do Sul'],
  restaurante: ['Restaurante Ponto de Apoio', 'Churrascaria Beira-Rio', 'Rancho do Caminhoneiro', 'Restaurante Fogão de Lenha'],
  descanso: ['Área de descanso', 'Mirante da rodovia', 'Parada de descanso'],
};
export const REST_INFO: Record<RestKind, { label: string; emoji: string; minutes: number }> = {
  posto: { label: 'Posto (banheiro e lanche)', emoji: '⛽', minutes: 20 },
  restaurante: { label: 'Restaurante (almoço/jantar)', emoji: '🍽️', minutes: 40 },
  descanso: { label: 'Área de descanso', emoji: '😴', minutes: 20 },
};
const BOARD_MIN = 15;

export interface BuiltRoute { km: number; driveMin: number; durationMin: number; chain: string[]; stops: RoadStop[] }

/** Monta a rota (ida, ou volta com `reverse`): embarques nas cidades escolhidas e paradas espalhadas no caminho. */
export function buildRoute(home: string, dest: string, pickups: string[], rests: RestKind[], vehicle: VehicleId, reverse = false): BuiltRoute {
  const a = cityById(home);
  const b = cityById(dest);
  const ps = [...new Set(pickups)].filter((id) => id !== home && id !== dest).sort((x, y) => haversineKm(a, cityById(x)) - haversineKm(a, cityById(y)));
  const chain = [home, ...ps, dest];
  const direct = Math.max(1, roadKm(home, dest));
  const factor = direct / Math.max(1, haversineKm(a, b));
  const legs: number[] = [];
  for (let i = 1; i < chain.length; i++) legs.push(haversineKm(cityById(chain[i - 1]), cityById(chain[i])) * factor);
  const total = Math.max(direct, Math.round(legs.reduce((x, y) => x + y, 0)));
  const scale = total / Math.max(1, legs.reduce((x, y) => x + y, 0));
  const cum: number[] = [0];
  for (const l of legs) cum.push(cum[cum.length - 1] + l * scale);
  const kmh = VEHICLES[vehicle].kmh;
  type Raw = { km: number; kind: RoadStop['kind']; name: string; minutes: number; cityId?: string; board?: boolean };
  const raw: Raw[] = [];
  ps.forEach((id, i) => raw.push({ km: Math.round(cum[i + 1]), kind: 'cidade', name: `${reverse ? 'Desembarque' : 'Embarque'}: ${cityById(id).name}`, minutes: BOARD_MIN, cityId: id, board: true }));
  rests.forEach((k, i) => {
    const km = Math.round((total * (i + 1)) / (rests.length + 1));
    const names = REST_NAMES[k];
    raw.push({ km, kind: k, name: `${names[(i + km) % names.length]}${k === 'descanso' ? ` (km ${km})` : ''}`, minutes: REST_INFO[k].minutes });
  });
  raw.sort((x, y) => x.km - y.km);
  const list = reverse ? raw.map((x) => ({ ...x, km: total - x.km })).reverse() : raw;
  const driveMin = r5((total / kmh) * 60);
  let parked = 0;
  const stops: RoadStop[] = list.map((x, i) => {
    const st: RoadStop = { id: `k${i + 1}`, kind: x.kind, name: x.name, km: x.km, atMin: r5((x.km / total) * driveMin) + parked, minutes: x.minutes, ...(x.cityId ? { cityId: x.cityId } : {}), ...(x.board ? { board: true } : {}) };
    parked += x.minutes;
    return st;
  });
  const via = reverse ? [...ps].reverse() : ps;
  return { km: total, driveMin, durationMin: driveMin + parked, chain: reverse ? [dest, ...via, home] : [home, ...via, dest], stops };
}

// ---------- Contas e preço ----------

/** Preço de uma caravana de torcida comum (referência de mercado, ida e volta). */
export const marketPrice = (km: number) => Math.round((30 + km * 0.16) * 2);

export interface CaravanQuote {
  km: number;
  durationMin: number;
  charter: number;
  deposit: number;
  ticketUnit: number;
  /** preço (por pessoa) que paga o fretamento com 75% de lotação, mais o ingresso se for em bloco */
  fairPrice: number;
  seats: number;
  route: BuiltRoute;
}

export function ticketUnitFor(s: GameState, f: Fixture) {
  const sec = sectorsFor(s, f).slice().sort((a, b) => a.price - b.price)[0];
  return sec ? { sector: sec.id, price: Math.round(sec.price * 0.92) } : null;
}

export function quoteCaravan(s: GameState, f: Fixture, o: { vehicle: VehicleId; pickups: string[]; rests: RestKind[]; ticketBlock: boolean }): CaravanQuote {
  const home = s.character.homeCityId;
  const dest = venueOf(f).cityId;
  const route = buildRoute(home, dest, o.pickups, o.rests, o.vehicle);
  const charter = charterCost(o.vehicle, route.km);
  const tk = o.ticketBlock ? ticketUnitFor(s, f)?.price ?? 0 : 0;
  const seats = seatsFor(o.vehicle);
  const fair = Math.ceil(charter / Math.max(1, seats * 0.75) / 5) * 5 + tk;
  return { km: route.km, durationMin: route.durationMin, charter, deposit: Math.round(charter * 0.25), ticketUnit: tk, fairPrice: fair, seats, route };
}

/** Quantos passageiros pagantes empatam as contas (fretamento + ingressos em bloco). */
export const breakEven = (c: Pick<Caravan, 'charter' | 'price' | 'ticketUnit'>) => {
  const net = c.price - c.ticketUnit;
  return net > 0 ? Math.ceil((c.charter - c.ticketUnit) / net) : 99;
};

export interface CreateOpts {
  fixtureId: string;
  vehicle: VehicleId;
  price: number;
  pickups: string[];
  rests: RestKind[];
  ticketBlock: boolean;
  /** horas entre a chegada ao estádio e o apito */
  arriveBefore: number;
  name?: string;
}

export function createCaravan(s: GameState, o: CreateOpts): Res {
  const f = s.league.fixtures.find((x) => x.id === o.fixtureId);
  if (!f || !caravanFixtures(s).some((x) => x.id === f.id)) return fail('Esse jogo não está disponível para caravana.');
  if (ensureCaravans(s).some((c) => c.fixtureId === f.id && (c.status === 'aberta' || c.status === 'fechada' || c.status === 'estrada'))) return fail('Você já organiza uma caravana para este jogo.');
  if (s.location.cityId !== s.character.homeCityId) return fail('Organize a caravana estando em casa.');
  if (!(o.price >= 20 && o.price <= 5000)) return fail('Preço por pessoa fora do limite (R$ 20 a R$ 5.000).');
  const q = quoteCaravan(s, f, o);
  const tk = o.ticketBlock ? ticketUnitFor(s, f) : null;
  if (o.ticketBlock && !tk) return fail('Sem ingresso disponível para este jogo.');
  if (o.price <= q.ticketUnit) return fail('O preço precisa cobrir ao menos o ingresso.');
  const depart = r5((f.kickoff - o.arriveBefore * HOUR - q.durationMin * MIN) / MIN) * MIN;
  if (depart < s.now + 2 * DAY) return fail('A saída ficaria em menos de 2 dias: escolha um jogo mais distante.');
  const res = charge(s, q.deposit, 'viagens', `Sinal do fretamento — ${VEHICLES[o.vehicle].name}`);
  if (!res.ok) return fail(res.error ?? 'Sem saldo para o sinal.');
  const club = clubById(s.character.clubId);
  const c: Caravan = {
    id: uid(s, 'car'),
    name: (o.name ?? '').trim() || `Caravana ${club.name} — ${cityById(s.character.homeCityId).name}`,
    fixtureId: f.id,
    vehicle: o.vehicle,
    price: Math.round(o.price),
    ticketBlock: o.ticketBlock,
    ticketUnit: q.ticketUnit,
    pickups: o.pickups.slice(),
    rests: o.rests.slice(),
    km: q.km,
    durationMin: q.durationMin,
    depart,
    back: f.kickoff + 3 * HOUR,
    charter: q.charter,
    deposit: q.deposit,
    status: 'aberta',
    riders: [],
    invites: {},
    clima: 60,
    createdAt: s.now,
    closeAt: depart - DAY,
    log: [`Lista aberta por ${brl(Math.round(o.price))} por pessoa (${VEHICLES[o.vehicle].name}, ${seatsFor(o.vehicle)} vagas).`],
    bookingIds: [],
  };
  s.caravans!.push(c);
  notify(s, `Caravana aberta ${VEHICLES[o.vehicle].emoji}`, `${c.name}: lista aberta até ${fmtDateTime(c.closeAt)}. Chame a galera e divulgue.`, 'viagem');
  return ok(`Caravana criada. Sinal de ${brl(q.deposit)} pago. Lista aberta até ${fmtDate(c.closeAt)}.`);
}

// ---------- Inscrições ----------

const strangerName = (s: GameState) => {
  const r = R(s);
  const f = r.chance(0.3);
  return `${r.pick(f ? FIRST_F : FIRST_M)} ${r.pick(LAST)}`;
};

/** Quão atraente é o preço (0.1 a 1.3): igual ao de mercado = 0,6. */
export function appeal(c: Pick<Caravan, 'price' | 'km' | 'ticketUnit'>) {
  return Math.min(1.3, Math.max(0.1, 1.6 - c.price / (marketPrice(c.km) + c.ticketUnit)));
}

function demandFactor(s: GameState, c: Caravan) {
  const f = caravanFixture(s, c);
  const org = ensureOrg(s);
  const repF = 0.6 + (org.rep / 100) * 0.8;
  const pick = 1 + 0.15 * c.pickups.length;
  const imp = f ? (isFinal(f) ? 1.6 : isClassic(f) ? 1.3 : 1) : 1;
  return appeal(c) * repF * pick * imp;
}

const free = (c: Caravan) => seatsFor(c.vehicle) - c.riders.length;

function addRider(s: GameState, c: Caravan, kind: RiderKind, name: string, opts: { personId?: string; cityId?: string; payNow?: boolean } = {}) {
  if (free(c) <= 0) return null;
  const r = R(s);
  const cities = [s.character.homeCityId, ...c.pickups];
  const paid = opts.payNow ?? r.chance(0.88);
  const rider: Rider = { id: uid(s, 'rd'), name, kind, personId: opts.personId, cityId: opts.cityId ?? r.pick(cities), paid, joinedAt: s.now };
  c.riders.push(rider);
  if (paid) earn(s, c.price, 'viagens', `Pix de ${name} — ${c.name}`);
  return rider;
}

export const INVITE_COOLDOWN = DAY;
export const INVITE_INFO: Record<InviteTarget, { label: string; emoji: string; hint: string }> = {
  amigos: { label: 'Chamar amigos', emoji: '🍻', hint: 'Quem tem afinidade e topa o preço' },
  familia: { label: 'Chamar família', emoji: '👨‍👩‍👧', hint: 'Mais difícil de convencer, mas vão juntos' },
  torcida: { label: 'Convidar a torcida organizada', emoji: '🥁', hint: 'Só para filiados; traz muita gente' },
  redes: { label: 'Divulgar nas redes', emoji: '📣', hint: 'Depende da sua reputação de organizador' },
};

export function inviteCaravan(s: GameState, id: string, target: InviteTarget): Res {
  const c = caravanById(s, id);
  if (!c || c.status !== 'aberta') return fail('A lista não está aberta.');
  if (free(c) <= 0) return fail('Lotado: não há mais vagas.');
  const last = c.invites[target];
  if (last !== undefined && s.now - last < INVITE_COOLDOWN) return fail('Você já fez esse convite hoje. Tente de novo amanhã.');
  const r = R(s);
  const ap = appeal(c);
  const joined: string[] = [];
  const decl: string[] = [];
  if (target === 'amigos' || target === 'familia') {
    const pool = s.people.filter((p) => (target === 'amigos' ? p.role === 'amigo' : isFamilyRole(p.role) && p.role !== 'filho') && p.affinity >= 25 && !c.riders.some((x) => x.personId === p.id));
    if (!pool.length) return fail(target === 'amigos' ? 'Você não tem amigos para chamar ainda.' : 'Sem familiares disponíveis para chamar.');
    for (const p of pool) {
      if (free(c) <= 0) break;
      const chance = clamp((target === 'amigos' ? 0.2 : 0.1) + p.affinity / 200 + (ap - 0.6) * 0.3, 0.03, 0.85);
      if (r.chance(chance)) {
        addRider(s, c, target === 'amigos' ? 'amigo' : 'familia', shortName(p), { personId: p.id, cityId: p.cityId ?? s.character.homeCityId, payNow: r.chance(0.9) });
        joined.push(shortName(p));
      } else decl.push(shortName(p));
    }
  } else if (target === 'torcida') {
    if (!torcidaActive(s)) return fail('Só filiados da torcida organizada (mensalidade em dia) podem convidar a galera da organizada.');
    const n = Math.min(free(c), Math.max(1, Math.round((2 + (s.torcida?.rank ?? 0) * 1.5) * (0.5 + ap) * (0.7 + ensureOrg(s).rep / 100))));
    for (let i = 0; i < n; i++) { const nm = strangerName(s); addRider(s, c, 'torcida', nm); joined.push(nm); }
  } else {
    const n = Math.min(free(c), Math.max(0, Math.round(r.int(1, 3) * (0.4 + ap) * (0.5 + ensureOrg(s).rep / 60))));
    for (let i = 0; i < n; i++) { const nm = strangerName(s); addRider(s, c, 'redes', nm); joined.push(nm); }
  }
  c.invites[target] = s.now;
  const msg = joined.length ? `${joined.length} entrou(aram): ${joined.slice(0, 6).join(', ')}${joined.length > 6 ? '…' : ''}.` : 'Ninguém topou desta vez.';
  c.log.push(`${INVITE_INFO[target].label}: ${msg}`);
  return ok(`${msg}${decl.length ? ` Recusaram: ${decl.slice(0, 4).join(', ')}${decl.length > 4 ? '…' : ''}.` : ''}`);
}

/** Cobra o Pix de quem prometeu e ainda não pagou. */
export function collectPix(s: GameState, id: string): Res {
  const c = caravanById(s, id);
  if (!c || c.status !== 'aberta') return fail('A lista não está aberta.');
  const pending = c.riders.filter((r) => !r.paid);
  if (!pending.length) return fail('Todo mundo já pagou.');
  const r = R(s);
  let got = 0;
  const gone: string[] = [];
  for (const p of pending) {
    if (r.chance(0.8)) { p.paid = true; got += c.price; earn(s, c.price, 'viagens', `Pix de ${p.name} — ${c.name}`); }
    else if (r.chance(0.35)) gone.push(p.name);
  }
  c.riders = c.riders.filter((x) => !gone.includes(x.name));
  if (gone.length) c.log.push(`Desistiram na cobrança: ${gone.join(', ')}.`);
  return ok(got ? `Pix recebidos: ${brl(got)}.${gone.length ? ` ${gone.length} desistiu.` : ''}` : 'Ninguém pagou ainda.');
}

export function removeRider(s: GameState, id: string, riderId: string): Res {
  const c = caravanById(s, id);
  if (!c || c.status !== 'aberta') return fail('A lista não está aberta.');
  const p = c.riders.find((x) => x.id === riderId);
  if (!p) return fail('Passageiro não encontrado.');
  if (p.paid) charge(s, c.price, 'viagens', `Reembolso do Pix — ${p.name}`);
  c.riders = c.riders.filter((x) => x.id !== riderId);
  c.log.push(`${p.name} saiu da lista${p.paid ? ' (Pix devolvido)' : ''}.`);
  return ok(`${p.name} saiu da lista.`);
}

// ---------- Fechamento ----------

export const minRiders = (c: Caravan) => Math.max(3, Math.ceil(seatsFor(c.vehicle) * 0.3));

function refundAll(s: GameState, c: Caravan) {
  for (const p of paidRiders(c)) charge(s, c.price, 'viagens', `Reembolso do Pix — ${p.name} (${c.name})`);
}

function bookLegs(s: GameState, c: Caravan, f: Fixture): TravelBooking[] {
  const home = s.character.homeCityId;
  const dest = venueOf(f).cityId;
  const go = buildRoute(home, dest, c.pickups, c.rests, c.vehicle);
  const back = buildRoute(home, dest, c.pickups, c.rests, c.vehicle, true);
  const seats = VEHICLES[c.vehicle].seats;
  const mk = (id: string, from: string, to: string, dep: number, rt: BuiltRoute, code: string, term: [string, string], via: string[]): TravelBooking => {
    const arrive = dep + rt.durationMin * MIN;
    const option: TransportOption = {
      id, mode: 'caravana', company: c.name, code, fromCity: from, toCity: to, fromTerminal: term[0], toTerminal: term[1],
      depart: dep, arrive, legs: [{ from: cityById(from).name, to: cityById(to).name, depart: dep, arrive }], price: 0,
      category: `${VEHICLES[c.vehicle].name} fretado por você`, stops: rt.stops.map(roadStopLabel), seatsTotal: seats, seatsTaken: [], transferMin: 0,
      distanceKm: rt.km, roadStops: rt.stops, viaCities: via, caravanId: c.id,
    };
    return {
      id: uid(s, 'bk'), option, passengers: 1, companions: [], seats: [1], category: option.category, baggage: '', price: 0, boughtAt: s.now,
      status: 'confirmada', checkedIn: false, delayMin: 0, incidents: [], actualDepart: dep, actualArrive: arrive, ...(id.endsWith('ida') ? { tripTag: f.id } : {}),
    };
  };
  const stadium = venueOf(f).stadium;
  const ida = mk(`${c.id}-ida`, home, dest, c.depart, go, `Ida • ${c.riders.length} passageiros`, ['Ponto de saída da caravana', stadium], go.chain.slice(1, -1));
  const volta = mk(`${c.id}-volta`, dest, home, c.back, back, `Volta • retorno ${fmtTime(c.back)}`, [stadium, 'Ponto de desembarque da caravana'], back.chain.slice(1, -1));
  return [ida, volta];
}

/** Fecha a lista: fretamento pago, ingressos em bloco emitidos e a viagem marcada. */
export function closeCaravan(s: GameState, id: string, auto = false): Res {
  const c = caravanById(s, id);
  if (!c || c.status !== 'aberta') return fail('A lista não está aberta.');
  const f = caravanFixture(s, c);
  if (!f) return fail('Jogo não encontrado.');
  // quem prometeu o Pix e não pagou fica de fora
  const rr = R(s);
  for (const p of c.riders) if (!p.paid && rr.chance(0.85)) { p.paid = true; earn(s, c.price, 'viagens', `Pix de ${p.name} — ${c.name}`); }
  const out = c.riders.filter((r) => !r.paid);
  if (out.length) { c.riders = paidRiders(c); c.log.push(`Sem Pix, ficaram de fora: ${out.map((x) => x.name).join(', ')}.`); }
  if (c.riders.length < minRiders(c)) {
    cancelInternal(s, c, `Poucos inscritos (${c.riders.length}; mínimo ${minRiders(c)}).`);
    return ok('Lista fechada com poucos inscritos: caravana cancelada e Pix devolvidos.');
  }
  const tk = c.ticketBlock ? ticketUnitFor(s, f) : null;
  const n = c.riders.length + 1;
  const tickets = tk ? tk.price * n : 0;
  const rest = c.charter - c.deposit + tickets;
  const res = charge(s, rest, 'viagens', `Fretamento e ingressos — ${c.name}`);
  if (!res.ok) {
    if (auto) { cancelInternal(s, c, 'Você ficou sem saldo para fretar o veículo.'); return fail('Sem saldo para fretar: caravana cancelada.'); }
    return fail(res.error ?? `Falta saldo: ${brl(rest)} para fretar e comprar os ingressos.`);
  }
  if (tk) {
    s.tickets.push({ id: uid(s, 'tk'), fixtureId: f.id, sector: tk.sector, qty: 1, companions: [], price: tk.price, boughtAt: s.now, urbanMode: 'onibus-urbano', status: 'valido' });
    c.tickets = tickets;
  }
  const [ida, volta] = bookLegs(s, c, f);
  s.bookings.push(ida, volta);
  c.bookingIds = [ida.id, volta.id];
  c.status = 'fechada';
  c.log.push(`Lista fechada com ${c.riders.length} passageiros. Fretamento pago (${brl(rest)}).`);
  notify(s, `Caravana confirmada ${VEHICLES[c.vehicle].emoji}`, `${c.name}: ${c.riders.length} passageiros. Saída ${fmtDateTime(c.depart)} de ${cityById(s.character.homeCityId).name}. Esteja em casa na hora.`, 'viagem');
  return ok(`Caravana confirmada com ${c.riders.length} passageiros. Saída ${fmtDateTime(c.depart)}.`);
}

function cancelInternal(s: GameState, c: Caravan, why: string) {
  refundAll(s, c);
  const org = ensureOrg(s);
  const lost = c.depart - s.now > 7 * DAY ? Math.round(c.deposit * 0.5) : c.deposit;
  if (c.depart - s.now > 7 * DAY) earn(s, c.deposit - lost, 'viagens', `Sinal devolvido — ${c.name}`);
  const withPeople = c.riders.length > 0;
  org.cancelled += 1;
  org.rep = clamp(org.rep - (withPeople ? 8 : 2));
  org.profit -= lost;
  c.status = 'cancelada';
  c.result = { revenue: 0, costs: lost, profit: -lost, riders: c.riders.length, rep: withPeople ? -8 : -2, clima: c.clima, note: why };
  c.log.push(`Cancelada: ${why} Sinal perdido: ${brl(lost)}.`);
  for (const b of c.bookingIds) { const bk = s.bookings.find((x) => x.id === b); if (bk && bk.status === 'confirmada') bk.status = 'cancelada'; }
  notify(s, 'Caravana cancelada', `${c.name}: ${why} Pix devolvidos${lost ? `; você perdeu ${brl(lost)} do sinal` : ''}.`, 'alerta');
}

export function cancelCaravan(s: GameState, id: string): Res {
  const c = caravanById(s, id);
  if (!c || (c.status !== 'aberta' && c.status !== 'fechada')) return fail('Não dá para cancelar agora.');
  if (c.status === 'fechada') return fail('Com a caravana confirmada e o fretamento pago, não há cancelamento.');
  cancelInternal(s, c, 'Cancelada por você.');
  return ok('Caravana cancelada. Os Pix foram devolvidos.');
}

// ---------- Rotina diária ----------

export function caravanDaily(s: GameState) {
  const list = ensureCaravans(s);
  if (!list.length) return;
  const r = R(s);
  for (const c of list) {
    if (c.status === 'aberta') {
      if (s.now >= c.closeAt) { closeCaravan(s, c.id, true); continue; }
      // gente de fora que vê a divulgação
      const days = (c.depart - s.now) / DAY;
      const dayF = days <= 3 ? 1.4 : days > 14 ? 0.7 : 1;
      const exp = 3.4 * demandFactor(s, c) * dayF * (VEHICLES[c.vehicle].seats / 28);
      let n = Math.floor(exp) + (r.chance(exp - Math.floor(exp)) ? 1 : 0);
      let joined = 0;
      while (n-- > 0 && free(c) > 0) { addRider(s, c, 'publico', strangerName(s)); joined++; }
      if (joined) c.log.push(`${joined} novo(s) na lista (${c.riders.length}/${seatsFor(c.vehicle)}).`);
      if (free(c) <= 0 && !c.log.includes('Lotou!')) { c.log.push('Lotou!'); notify(s, 'Caravana lotada! 🎉', `${c.name} está com todas as vagas preenchidas.`, 'sucesso'); }
    } else if (c.status === 'fechada') {
      const ida = s.bookings.find((b) => b.id === c.bookingIds[0]);
      const left = c.depart - s.now;
      if (ida?.status === 'confirmada' && left > 0 && left <= DAY && !c.log.includes('lembrete')) {
        c.log.push('lembrete');
        notify(s, 'Caravana sai amanhã 🚐', `${c.name} sai ${fmtDateTime(c.depart)} de ${cityById(s.character.homeCityId).name}. Você, o organizador, precisa estar em casa.`, 'viagem');
      }
      if (ida && (ida.status === 'perdida' || ida.status === 'cancelada')) failedDeparture(s, c);
    }
  }
}

function failedDeparture(s: GameState, c: Caravan) {
  const org = ensureOrg(s);
  refundAll(s, c);
  c.status = 'concluida';
  org.rep = clamp(org.rep - 15);
  org.profit -= c.charter;
  c.result = { revenue: 0, costs: c.charter, profit: -c.charter, riders: 0, rep: -15, clima: 0, note: 'Você não estava na saída: a caravana foi sem o organizador e o pessoal exigiu o dinheiro de volta.' };
  c.log.push(c.result.note);
  notify(s, 'Caravana furada 😬', c.result.note, 'perigo');
  for (const id of c.bookingIds) { const b = s.bookings.find((x) => x.id === id); if (b && b.status === 'confirmada') b.status = 'cancelada'; }
}

// ---------- Estrada ----------

export const caravanOfBooking = (s: GameState, b: TravelBooking) => (b.option.caravanId ? caravanById(s, b.option.caravanId) : undefined);
const isGo = (b: TravelBooking) => b.option.id.endsWith('-ida');

function climaTo(c: Caravan, d: number) { c.clima = clamp(c.clima + d); }

/** Chamado a cada parada da caravana (roadStopsTick). */
export function caravanStop(s: GameState, b: TravelBooking, st: RoadStop) {
  const c = caravanOfBooking(s, b);
  if (!c) return;
  const log = (t: string) => (b.stopLog ??= []).push(t);
  if (st.board) {
    const city = st.cityId ?? '';
    const here = c.riders.filter((r) => r.cityId === city);
    const n = here.length;
    if (isGo(b)) {
      log(`${st.name}: ${n ? `${n} passageiro(s) embarcaram` : 'ninguém para embarcar'}`);
      if (n) { climaTo(c, 3); notify(s, `🚐 ${st.name}`, `${n} passageiro(s) embarcaram em ${cityById(city).name}. Hora de levantar a bandeira!`, 'viagem'); }
      else notify(s, `🚐 ${st.name}`, `Ninguém embarcou em ${cityById(city).name} desta vez.`, 'viagem');
    } else {
      log(`${st.name}: ${n} desembarcaram`);
      notify(s, `🚐 ${st.name}`, `${n ? `${n} passageiro(s) desceram` : 'Ninguém desceu'} em ${cityById(city).name}.`, 'viagem');
    }
    return;
  }
  const r = R(s);
  const base = { bookingId: b.id, stopId: st.id, caravanId: c.id } as Record<string, string | number>;
  // imprevisto na estrada (só na ida e na volta, de vez em quando)
  if (r.chance(0.3)) {
    const kind = r.pick(['pneu', 'atrasado', 'som']);
    if (kind === 'pneu') {
      pushEvent(s, {
        title: 'Pneu furado na estrada 🛞', emoji: '🚐',
        body: `Um pneu furou perto de ${st.name}. A galera olha pra você, o organizador.`,
        options: [
          { label: `Chamar o borracheiro (${brl(150)})`, action: 'caravana:pneu-pago', hint: '+30 min, cada um fica tranquilo' },
          { label: 'Esperar o socorro da locadora', action: 'caravana:pneu-espera', hint: '+80 min, sem custo, galera irritada' },
        ],
        data: base,
      });
      return;
    }
    if (kind === 'atrasado') {
      pushEvent(s, {
        title: 'Falta um passageiro ⏳', emoji: '🚐',
        body: `Na parada em ${st.name}, um passageiro sumiu no banheiro/lanchonete. O motorista olha o relógio.`,
        options: [
          { label: 'Esperar 15 minutos', action: 'caravana:espera', hint: '+15 min, galera compreensiva' },
          { label: 'Seguir viagem', action: 'caravana:segue', hint: 'Sem atraso, mas vão te cobrar' },
        ],
        data: base,
      });
      return;
    }
    pushEvent(s, {
      title: 'Briga por causa do som 🎶', emoji: '🚐',
      body: 'Metade quer samba, metade quer cantar o hino do clube. O clima no corredor esquentou (só no volume).',
      options: [
        { label: 'Cantar o hino todo mundo junto', action: 'caravana:hino', hint: 'Clima da galera lá em cima' },
        { label: 'Fazer rodízio de música', action: 'caravana:rodizio', hint: 'Equilibra' },
        { label: 'Deixar cada um com seu fone', action: 'caravana:fone', hint: 'Silêncio… e clima morno' },
      ],
      data: base,
    });
    return;
  }
  const n = c.riders.length;
  pushEvent(s, {
    title: `Parada da caravana: ${st.name} 🛑`, emoji: '🚐',
    body: `${n + 1} a bordo, ${st.minutes} min parados no km ${st.km}. O clima na caravana está ${c.clima >= 75 ? 'ótimo' : c.clima >= 50 ? 'bom' : 'meio murcho'} (${Math.round(c.clima)}%). O que você faz?`,
    options: [
      { label: `Animar a galera (cantoria e rifa)`, action: 'caravana:animar', hint: 'Clima sobe; a rifa rende uns trocados' },
      { label: `Pagar um lanche para todos (${brl(Math.round(7 * (n + 1)))})`, action: 'caravana:lanche', hint: 'Gesto de organizador: reputação e clima' },
      { label: 'Só dar um tempo', action: 'caravana:nada', hint: 'Descansa e segue' },
    ],
    data: base,
  });
}

export function resolveCaravanEvent(s: GameState, action: string, data?: Record<string, string | number>): string | null {
  if (!action.startsWith('caravana:')) return null;
  const c = data ? caravanById(s, String(data.caravanId)) : undefined;
  const b = data ? s.bookings.find((x) => x.id === data.bookingId) : undefined;
  if (!c) return '';
  const r = R(s);
  const delay = (min: number) => { if (b) { b.actualArrive += min * MIN; b.delayMin += min; b.incidents.push(`Caravana: +${min} min`); } };
  const key = action.slice(9);
  const n = c.riders.length + 1;
  switch (key) {
    case 'animar': {
      climaTo(c, 8);
      const rifa = r.chance(0.6) ? r.int(40, 40 + n * 8) : 0;
      if (rifa) earn(s, rifa, 'viagens', `Rifa na caravana — ${c.name}`);
      c.log.push(`Cantoria e rifa${rifa ? ` (+${brl(rifa)})` : ''}.`);
      return rifa ? `Cantoria até o motorista bater palma. A rifa rendeu ${brl(rifa)}.` : 'A galera cantou até rouca. Clima lá em cima.';
    }
    case 'lanche': {
      const cost = 7 * n;
      const res = charge(s, cost, 'viagens', `Lanche para a caravana — ${c.name}`);
      if (!res.ok) return 'Sem saldo para o lanche. Você só ficou no ônibus.';
      climaTo(c, 12);
      c.log.push(`Lanche pago para todos (${brl(cost)}).`);
      return `Lanche para todos: ${brl(cost)}. A galera ficou agradecida.`;
    }
    case 'nada': climaTo(c, 1); return 'Pausa tranquila. Todo mundo descansou.';
    case 'pneu-pago': {
      const res = charge(s, 150, 'viagens', `Borracheiro — ${c.name}`);
      if (!res.ok) { delay(80); climaTo(c, -8); return 'Sem saldo para o borracheiro: esperou o socorro (+80 min).'; }
      delay(30); climaTo(c, -2); c.log.push('Pneu furado: borracheiro (+30 min).');
      return 'Pneu trocado em 30 minutos.';
    }
    case 'pneu-espera': delay(80); climaTo(c, -10); c.log.push('Pneu furado: esperou socorro (+80 min).'); return 'Socorro demorou 80 minutos. Galera impaciente, mas nada grave.';
    case 'espera': delay(15); climaTo(c, 2); c.log.push('Esperou um passageiro (+15 min).'); return 'O passageiro voltou correndo. Aplausos.';
    case 'segue': climaTo(c, -6); c.log.push('Seguiu sem esperar um passageiro.'); return 'Seguiu viagem. O passageiro pegou carona com o motorista da van de apoio… mas ficou chateado.';
    case 'hino': climaTo(c, 14); c.log.push('Hino cantado no corredor.'); return 'Hino cantado do começo ao fim. Arrepiou todo mundo.';
    case 'rodizio': climaTo(c, 6); return 'Rodízio de música: todo mundo teve a sua vez.';
    case 'fone': climaTo(c, -3); return 'Cada um com seu fone. O corredor ficou quietinho.';
    case 'estadio-bloco': climaTo(c, 8); ensureOrg(s).rep = clamp(ensureOrg(s).rep + 1); c.log.push('Entrada em bloco com a faixa.'); return 'Entraram juntos, cantando, com a faixa da caravana na frente. Sem confusão.';
    case 'estadio-solto': climaTo(c, 1); return 'Cada um entrou no seu ritmo. Todo mundo no setor visitante a tempo.';
    case 'estadio-seguranca': { climaTo(c, 3); ensureOrg(s).rep = clamp(ensureOrg(s).rep + 2); c.log.push('Combinou a entrada com a segurança.'); return 'Conversa com a segurança e a polícia: fluxo organizado, torcida adversária por outro portão.'; }
    default: return '';
  }
}

/** Chegada da caravana: no estádio (ida) ou em casa (volta, fecha as contas). */
export function caravanOnArrive(s: GameState, b: TravelBooking) {
  const c = caravanOfBooking(s, b);
  if (!c) return;
  const f = caravanFixture(s, c);
  if (isGo(b)) {
    c.status = 'estrada';
    c.log.push(`Chegada ao ${f ? venueOf(f).stadium : 'estádio'} às ${fmtTime(b.actualArrive)}.`);
    const r = R(s);
    if (f && (isClassic(f) || isFinal(f) || r.chance(0.25))) {
      pushEvent(s, {
        title: 'Chegada ao estádio 🏟️', emoji: '🚐',
        body: `O ${VEHICLES[c.vehicle].name.toLowerCase()} parou perto do setor visitante. ${f && isClassic(f) ? 'É clássico: torcida rival provocando de longe.' : 'Fila grande no portão do visitante.'} Como a caravana entra?`,
        options: [
          { label: 'Entrar em bloco, com a faixa', action: 'caravana:estadio-bloco', hint: 'Clima e reputação sobem' },
          { label: 'Cada um entra no seu ritmo', action: 'caravana:estadio-solto', hint: 'Sem alarde' },
          { label: 'Combinar o fluxo com a segurança', action: 'caravana:estadio-seguranca', hint: 'Reputação sobe, sem confusão' },
        ],
        data: { caravanId: c.id, bookingId: b.id },
      });
    }
    return;
  }
  settle(s, c);
}

function settle(s: GameState, c: Caravan) {
  const org = ensureOrg(s);
  const f = caravanFixture(s, c);
  const my = s.character.clubId;
  const paid = paidRiders(c).length;
  const revenue = paid * c.price;
  const costs = c.charter + (c.tickets ?? 0);
  const profit = revenue - costs;
  let repD = 3 + Math.round((c.clima - 55) / 10);
  if (f?.played) {
    const won = (f.home === my && f.hg > f.ag) || (f.away === my && f.ag > f.hg);
    const lost = (f.home === my && f.hg < f.ag) || (f.away === my && f.ag < f.hg);
    if (won) repD += 2; else if (lost) repD -= 1;
  }
  if (c.riders.length >= seatsFor(c.vehicle)) repD += 2;
  repD = Math.max(-8, Math.min(12, repD));
  org.rep = clamp(org.rep + repD);
  org.organized += 1;
  org.riders += c.riders.length;
  org.profit += profit;
  s.fan.reputation = clamp(s.fan.reputation + (repD >= 4 ? 2 : repD > 0 ? 1 : 0));
  s.fan.caravans += 0; // a contagem de caravanas já é feita em sim.arriveBooking
  for (const rd of c.riders) {
    const p = rd.personId ? s.people.find((x) => x.id === rd.personId) : undefined;
    if (p) p.affinity = clamp(p.affinity + 5);
  }
  if (torcidaActive(s)) addPresence(s, 20 + c.riders.length, 'bateria');
  c.status = 'concluida';
  const note = c.clima >= 75 ? 'A viagem foi uma festa.' : c.clima >= 50 ? 'Viagem boa, sem grandes problemas.' : 'Viagem pesada: a galera reclamou.';
  c.result = { revenue, costs, profit, riders: c.riders.length, rep: repD, clima: Math.round(c.clima), note };
  c.log.push(`Fim: ${note} Resultado ${profit >= 0 ? 'lucro' : 'prejuízo'} de ${brl(Math.abs(profit))}.`);
  notify(s, `Caravana concluída ${VEHICLES[c.vehicle].emoji}`, `${c.name}: ${c.riders.length} passageiros, ${profit >= 0 ? 'lucro' : 'prejuízo'} de ${brl(Math.abs(profit))}. Reputação de organizador ${repD >= 0 ? '+' : ''}${repD}.`, profit >= 0 ? 'sucesso' : 'alerta');
  unlock(s, 'organizador-caravana');
  if (org.organized >= 5) unlock(s, 'organizador-veterano');
  const home = clubById(f?.home ?? my);
  const away = clubById(f?.away ?? my);
  recordMemory(s, {
    key: `caravana-organizada:${c.id}`, category: 'viagem', art: VEHICLES[c.vehicle].emoji, hue: clubHue(s), place: f ? venueOf(f).stadium : '',
    title: `Caravana organizada: ${c.name}`,
    desc: `${c.riders.length} passageiros em ${VEHICLES[c.vehicle].name.toLowerCase()} até ${f ? cityById(venueOf(f).cityId).name : 'o jogo'}. ${note}`,
    details: [
      { label: 'Jogo', value: `${home.short} x ${away.short}` },
      { label: 'Passageiros', value: String(c.riders.length) },
      { label: 'Resultado financeiro', value: `${profit >= 0 ? '+' : '-'}${brl(Math.abs(profit))}` },
      { label: 'Clima da viagem', value: `${Math.round(c.clima)}%` },
    ],
    silent: false,
  });
}

/** Linha-resumo das contas de uma caravana aberta/fechada. */
export function caravanBalance(c: Caravan) {
  const revenue = paidRiders(c).length * c.price;
  const planned = c.charter + (c.status === 'aberta' ? c.ticketUnit * (c.riders.length + 1) : c.tickets ?? 0);
  return { revenue, costs: planned, profit: revenue - planned };
}
