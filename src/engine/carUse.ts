// Uso do carro próprio no dia a dia: combustível (gasolina/etanol/diesel/elétrico,
// preço por estado e semana), oficina e desgaste, ida ao trabalho, onde o carro
// está estacionado, viagens de estrada (abastece na saída e nos postos, pane seca,
// quebra, blitz, multas) e imprevistos (batida, roubo, defeito escondido, proposta de compra).

import {
  ETANOL_STATE, ETANOL_YIELD, FUEL_BASE, FUEL_STATE, HOME_KWH, INFRACTIONS, RODIZIO_DAY, SERVICES, TOLL_TAGS, type FuelKind,
} from '../data/cars';
import { cityById } from '../data/cities';
import { SPOT_RENT, acceptOffer, adDaily, forEachStored, carValue, deliverOrder, ensureGarage, fail, loanDaily, loanPayoff, log, modelOf, ok, plateFinal, clearCarLinks } from './car';
import { addFine, carCostsDaily, covers, driveBlock, impound, insuranceActive, licensingIrregular } from './carCosts';
import { pushEvent } from './events';
import { charge, earn } from './finance';
import { createRng, hashSeed } from './rng';
import { doTimedAction } from './sim';
import { DAY, MIN, dateParts, weekday } from './time';
import type { Car, GameState, RoadStop, TransportOption, TravelBooking } from './types';
import { R, brl, clamp, notify, uid } from './util';
import { isOffDay, isRemote, shiftOn } from './work';
import type { Rng } from './rng';

// ---------- Combustível ----------

export const fuelKindsOf = (c: Car | null | undefined): FuelKind[] => {
  const f = modelOf(c)?.fuel ?? 'flex';
  return f === 'flex' ? ['gasolina', 'etanol'] : f === 'diesel' ? ['diesel'] : ['eletrico'];
};

/** Preço do litro (ou kWh de eletroposto) numa cidade, variando por semana. */
export function fuelPrice(cityId: string, kind: FuelKind, t: number) {
  const st = cityById(cityId).state;
  const intl = cityById(cityId).country !== 'Brasil';
  const week = Math.floor(t / (7 * DAY));
  const wobble = 0.96 + createRng(hashSeed('combustivel', week, st, kind)).next() * 0.08;
  const stateF = kind === 'etanol' ? (ETANOL_STATE[st] ?? 1.08) : (FUEL_STATE[st] ?? 1);
  return Math.round(FUEL_BASE[kind] * stateF * wobble * (intl ? 1.1 : 1) * 100) / 100;
}

/** Qual combustível o posto vai pôr (preferência ou regra dos 70%). */
export function chosenFuel(s: GameState, cityId: string): FuelKind {
  const kinds = fuelKindsOf(s.car);
  if (kinds.length === 1) return kinds[0];
  const pref = s.garage?.fuelPref ?? 'auto';
  if (pref !== 'auto') return pref;
  return fuelPrice(cityId, 'etanol', s.now) <= fuelPrice(cityId, 'gasolina', s.now) * ETANOL_YIELD ? 'etanol' : 'gasolina';
}

const STYLE_FUEL = { calmo: 1.08, normal: 1, apressado: 0.88 };
const STYLE_SPEED = { calmo: 0.94, normal: 1, apressado: 1.08 };
const STYLE_FINE = { calmo: 0.35, normal: 1, apressado: 2.6 };
const STYLE_CRASH = { calmo: 0.6, normal: 1, apressado: 2.2 };
const STYLE_WEAR = { calmo: 0.85, normal: 1, apressado: 1.25 };

export const styleSpeed = (s: GameState) => STYLE_SPEED[s.garage?.style ?? 'normal'];

/** km por litro (ou kWh) de verdade agora: combustível, estilo, estrada/cidade e estado. */
export function kmPerUnit(s: GameState, where: 'cidade' | 'estrada', c: Car | null = s.car) {
  if (!c) return 12;
  const kind = s.garage?.lastFuel && fuelKindsOf(c).includes(s.garage.lastFuel) ? s.garage.lastFuel : fuelKindsOf(c)[0];
  const style = STYLE_FUEL[s.garage?.style ?? 'normal'];
  const road = where === 'estrada' ? 1.08 : 0.9;
  const cond = c.condition < 50 ? 0.94 : 1;
  const tires = (c.tires ?? 80) < 25 ? 0.97 : 1;
  return c.kmPerL * (kind === 'etanol' ? ETANOL_YIELD : 1) * style * road * cond * tires;
}

/** Autonomia com o tanque atual (km de estrada). */
export const rangeKm = (s: GameState) => (s.car ? Math.round(s.car.fuel * kmPerUnit(s, 'estrada')) : 0);

/** Combustível estimado de uma viagem com o carro próprio (preço de hoje na origem). */
export function tripFuelEstimate(s: GameState, km: number, fromCityId: string) {
  if (!s.car) return { liters: 0, cost: 0, kind: 'gasolina' as FuelKind, price: FUEL_BASE.gasolina };
  const kind = chosenFuel(s, fromCityId);
  const per = s.car.kmPerL * (kind === 'etanol' ? ETANOL_YIELD : 1) * STYLE_FUEL[s.garage?.style ?? 'normal'] * 1.08;
  const liters = km / per;
  const price = kind === 'eletrico' ? fuelPrice(fromCityId, 'eletrico', s.now) : fuelPrice(fromCityId, kind, s.now);
  return { liters, cost: Math.round(liters * price), kind, price };
}

export const unitOf = (c: Car | null | undefined) => (modelOf(c)?.fuel === 'eletrico' ? 'kWh' : 'L');

/** O carro está com você (mesma cidade, sem viajar)? */
export const carHere = (s: GameState) => !!s.car && !s.location.transit && ensureGarage(s).cityId === s.location.cityId;

/** Abastece no posto da cidade (litros; null = encher). Elétrico em casa usa a tomada. */
export function refuelCar(s: GameState, liters: number | null, kind?: FuelKind) {
  const c = s.car;
  if (!c) return fail('Sem carro.');
  if (!carHere(s)) return fail(`Seu carro está em ${cityById(ensureGarage(s).cityId).name}.`);
  if (c.impoundedAt) return fail('O carro está no pátio do Detran.');
  const g = ensureGarage(s);
  const k = kind ?? chosenFuel(s, s.location.cityId);
  if (!fuelKindsOf(c).includes(k)) return fail('Esse carro não usa esse combustível.');
  const space = c.tank - c.fuel;
  const want = Math.min(space, liters ?? space);
  if (want < 0.5) return fail('Tanque já está cheio.');
  const atHome = k === 'eletrico' && s.location.cityId === s.character.homeCityId;
  const price = atHome ? HOME_KWH : fuelPrice(s.location.cityId, k, s.now);
  const cost = Math.round(want * price * 100) / 100;
  const res = charge(s, cost, 'transporte', k === 'eletrico' ? `${atHome ? 'Recarga em casa' : 'Eletroposto'} (${want.toFixed(0)} kWh)` : `Posto: ${want.toFixed(0)} L de ${k} a ${brl(price, true)}`);
  if (!res.ok) return fail(res.error!);
  c.fuel += want;
  g.lastFuel = k;
  return ok(k === 'eletrico' ? `${atHome ? 'Carregou na tomada durante a noite' : 'Carregado no eletroposto'}: ${want.toFixed(0)} kWh por ${brl(cost, true)}.` : `Abasteceu ${want.toFixed(0)} L de ${k} por ${brl(cost, true)}.`);
}

/** Abastece sozinho (viagem/trajeto) — cobra no saldo ou cartão; retorna o gasto ou null. */
function autoFill(s: GameState, cityId: string, target: number, road: boolean): number | null {
  const c = s.car!;
  const want = Math.max(0, target - c.fuel);
  if (want < 0.5) return 0;
  const k = chosenFuel(s, cityId);
  const price = Math.round(fuelPrice(cityId, k, s.now) * (road ? 1.04 : 1) * 100) / 100;
  const cost = Math.round(want * price * 100) / 100;
  const desc = k === 'eletrico' ? `Eletroposto${road ? ' na estrada' : ''} (${want.toFixed(0)} kWh)` : `Posto${road ? ' na estrada' : ''}: ${want.toFixed(0)} L de ${k}`;
  let res = charge(s, cost, 'transporte', desc);
  if (!res.ok) res = charge(s, cost, 'transporte', desc, { type: 'credito', installments: 1 });
  if (!res.ok) return null;
  c.fuel += want;
  ensureGarage(s).lastFuel = k;
  return cost;
}

// ---------- Oficina ----------

export function revisionDue(c: Car, now: number) {
  return c.km - (c.serviceKm ?? 0) >= 10000 || now - (c.serviceAt ?? now) >= 365 * DAY;
}

export function warrantyOn(s: GameState) {
  const c = s.car;
  if (!c?.warrantyUntil || s.now > c.warrantyUntil) return false;
  if (c.zeroKm && s.garage?.warrantyVoid) return false;
  return !(c.zeroKm && (c.km - (c.serviceKm ?? 0) > 11000 || s.now - (c.serviceAt ?? s.now) > 395 * DAY));
}

export type ShopPlace = 'concessionaria' | 'oficina';

export function serviceQuote(s: GameState, id: string, place: ShopPlace): number {
  const c = s.car;
  const mdl = modelOf(c);
  if (!c || !mdl) return 0;
  const moto = mdl.segment === 'moto';
  const shop = place === 'oficina' ? 0.6 : 1;
  switch (id) {
    case 'revisao': return Math.round(mdl.service * shop * (revisionDue(c, s.now) ? 1.15 : 1) * (c.km > 80000 ? 1.3 : 1));
    case 'oleo': return Math.round((moto ? 95 : 230) * (place === 'oficina' ? 0.8 : 1));
    case 'pneus': return Math.round(mdl.tires * (place === 'oficina' ? 0.9 : 1));
    case 'alinhamento': return moto ? 60 : 140;
    case 'funilaria': return Math.round((100 - (c.body ?? 100)) * (moto ? 25 : 70) * (place === 'oficina' ? 0.75 : 1) + (moto ? 150 : 400));
    case 'lavagem': return moto ? 35 : 70;
    case 'defeito': return c.defect?.found ? c.defect.cost : 0;
    default: return 0;
  }
}

export function serviceCar(s: GameState, id: string, place: ShopPlace) {
  const c = s.car;
  const g = ensureGarage(s);
  if (!c) return fail('Sem carro.');
  if (!carHere(s)) return fail(`Seu carro está em ${cityById(g.cityId).name}.`);
  if (c.impoundedAt) return fail('O carro está no pátio do Detran.');
  if (id === 'funilaria' && (c.body ?? 100) >= 98) return fail('Lataria já está perfeita.');
  if (id === 'defeito' && !c.defect?.found) return fail('Nenhum defeito conhecido.');
  const def = SERVICES.find((x) => x.id === id) ?? { label: 'Conserto do defeito', minutes: 300, emoji: '🛠️' };
  const cost = serviceQuote(s, id, place);
  const covered = id === 'defeito' && warrantyOn(s);
  const res = charge(s, covered ? 0 : cost, 'transporte', `${def.label} (${place === 'oficina' ? 'oficina de bairro' : 'concessionária'}) — ${c.name}`);
  if (!res.ok) return fail(res.error!);
  let extra = '';
  if (id === 'revisao') {
    const age = Math.max(0, (s.now - (c.regAt ?? s.now)) / (365 * DAY));
    c.condition = Math.max(c.condition, clamp(100 - age * 2.2 - c.km / 25000, 60, 100));
    c.serviceKm = c.km;
    c.serviceAt = s.now;
    c.oilKm = c.km;
    if (place === 'oficina' && c.zeroKm && c.warrantyUntil && s.now < c.warrantyUntil && !g.warrantyVoid) {
      g.warrantyVoid = true;
      extra = ' ⚠️ Revisão fora da concessionária: a garantia de fábrica foi perdida.';
    }
    if (c.defect && !c.defect.found) {
      c.defect.found = true;
      extra += ` O mecânico achou: ${c.defect.label}${c.defect.cost ? ` (conserto ~${brl(c.defect.cost)})` : ''}.`;
    }
  } else if (id === 'oleo') { c.oilKm = c.km; c.condition = clamp(c.condition + 3); }
  else if (id === 'pneus') c.tires = 100;
  else if (id === 'alinhamento') { c.tires = clamp((c.tires ?? 80) + 6); c.condition = clamp(c.condition + 2); }
  else if (id === 'funilaria') c.body = 100;
  else if (id === 'lavagem') { s.needs.happiness = clamp(s.needs.happiness + 3); s.needs.stress = clamp(s.needs.stress - 2); }
  else if (id === 'defeito') { c.defect = undefined; c.condition = clamp(c.condition + 12); }
  doTimedAction(s, 'oficina', `${def.emoji} ${def.label}`, def.minutes);
  log(s, `${def.label} (${place === 'oficina' ? 'oficina' : 'concessionária'})`, covered ? 0 : cost);
  return ok(`${def.label} feita${covered ? ' pela garantia (sem custo)' : ` por ${brl(cost)}`}.${extra}`);
}

/** Desgaste por km rodado. */
export function wear(s: GameState, c: Car, km: number) {
  const st = STYLE_WEAR[s.garage?.style ?? 'normal'];
  const overdue = revisionDue(c, s.now) ? 1.5 : 1;
  const oil = c.km - (c.oilKm ?? c.km) > 10000 ? 1.4 : 1;
  c.km += km;
  c.condition = clamp(c.condition - (km / 450) * st * overdue * oil);
  c.tires = clamp((c.tires ?? 80) - (km / 500) * st);
}

/** Chance de quebrar a cada 100 km. */
export function breakChance(c: Car) {
  const cond = c.condition < 60 ? Math.pow((60 - c.condition) / 60, 2) * 0.08 : 0;
  const tires = (c.tires ?? 80) < 20 ? 0.03 : 0;
  const defect = c.defect && c.defect.cost > 0 ? 0.015 : 0;
  return cond + tires + defect;
}

function breakdown(s: GameState, road: boolean, r: Rng): { cost: number; text: string; delay: number } {
  const c = s.car!;
  const mdl = modelOf(c);
  const scale = (mdl?.price ?? 90000) / 100000;
  const flat = (c.tires ?? 80) < 20 && r.chance(0.6);
  const repair = flat ? 0 : Math.round(r.int(500, 2400) * Math.max(0.5, scale));
  const tow = covers(s, 'guincho') ? 0 : road ? 480 : 260;
  const warranty = warrantyOn(s);
  const cost = (warranty ? 0 : repair) + (flat ? 120 : tow);
  const text = flat ? 'Pneu careca estourou: troca pelo estepe e borracharia' : `${r.pick(['Superaqueceu o motor', 'Correia arrebentou', 'Bateria morreu', 'Bomba de combustível parou'])}: guincho${tow ? '' : ' do seguro'} e mecânico${warranty ? ' (garantia cobriu o conserto)' : ''}`;
  c.condition = clamp(c.condition + (flat ? 0 : 15));
  if (flat) c.tires = Math.max(c.tires ?? 0, 35);
  return { cost, text, delay: flat ? r.int(30, 70) : r.int(90, 240) };
}

function payAny(s: GameState, cost: number, desc: string) {
  if (cost <= 0) return true;
  if (charge(s, cost, 'transporte', desc).ok) return true;
  return charge(s, cost, 'transporte', desc, { type: 'credito', installments: 1 }).ok;
}

// ---------- Onde está o carro ----------

const ownTrip = (b: TravelBooking) => b.option.mode === 'carro' && !b.option.rentalId;

/** Cidade do carro num instante, contando as viagens de carro já marcadas. */
export function carCityAt(s: GameState, t: number) {
  let loc = ensureGarage(s).cityId;
  const list = s.bookings.filter((b) => ownTrip(b) && (b.status === 'confirmada' || b.status === 'em-andamento') && b.option.depart < t).sort((a, b) => a.option.depart - b.option.depart);
  for (const b of list) loc = b.option.toCity;
  return loc;
}

/** Bloqueios de uma viagem de carro (próprio ou alugado). */
export function carTripBlock(s: GameState, o: TransportOption, passengers: number): string | null {
  const block = driveBlock(s);
  if (block) return block;
  if (o.rentalId) return null;
  const c = s.car;
  if (!c) return 'Você não tem carro.';
  if (c.impoundedAt) return 'Seu carro está no pátio do Detran: retire antes (Garagem).';
  const mdl = modelOf(c);
  if (mdl && passengers > mdl.seats) return `Na ${mdl.name} cabem ${mdl.seats} pessoas.`;
  const where = carCityAt(s, o.depart);
  if (where !== o.fromCity) return `Seu carro vai estar em ${cityById(where).name}, não em ${cityById(o.fromCity).name}. Vá de outro jeito ou leve o carro antes.`;
  return null;
}

// ---------- Viagem de estrada ----------

/** Litros necessários até o próximo posto (ou o destino), a partir do km atual da viagem. */
function litersToNextFuel(s: GameState, b: TravelBooking, fromKm: number) {
  const next = (b.option.roadStops ?? []).find((x) => x.km > fromKm && x.kind !== 'descanso' && (x.kind === 'posto' || modelOf(s.car)?.fuel === 'eletrico'));
  const to = next ? next.km : b.option.distanceKm;
  return (to - fromKm) / kmPerUnit(s, 'estrada');
}

/** Gasta combustível até o km informado; acabou no caminho = pane seca. */
function burn(s: GameState, b: TravelBooking, toKm: number) {
  const c = s.car;
  if (!c) return;
  const from = b.fuelKm ?? 0;
  const km = Math.max(0, toKm - from);
  if (!km) return;
  b.fuelKm = toKm;
  wear(s, c, km);
  c.fuel -= km / kmPerUnit(s, 'estrada');
  if (c.fuel < 0) {
    const elec = modelOf(c)?.fuel === 'eletrico';
    const tow = covers(s, 'guincho') ? 0 : 280;
    const galao = elec ? 0 : Math.round(10 * fuelPrice(b.option.fromCity, chosenFuel(s, b.option.fromCity), s.now) * 1.5);
    c.fuel = elec ? 8 : 10;
    payAny(s, tow + galao, elec ? 'Guincho até o eletroposto (bateria zerou)' : 'Pane seca: socorro e galão de combustível');
    b.actualArrive += 60 * MIN;
    b.incidents.push(elec ? 'Bateria zerou na estrada: guincho até o eletroposto (+60 min)' : 'Pane seca! Acabou o combustível na estrada (+60 min)');
    s.needs.stress = clamp(s.needs.stress + 10);
    notify(s, elec ? 'Bateria acabou 🔋' : 'Pane seca ⛽', `${elec ? 'O carro parou' : 'Acabou a gasolina'} no km ${Math.round(toKm)}. ${tow ? `Socorro e galão: ${brl(tow + galao)}.` : 'O guincho do seguro ajudou.'} Planeje paradas em postos.`, 'perigo');
  }
}

/** Saída de uma viagem de carro: blitz, quebra e abastecer antes de pegar a estrada. */
export function carOnDepart(s: GameState, b: TravelBooking, r: Rng, inc: string[]): { delay: number; abort?: string } {
  if (!ownTrip(b)) {
    const block = driveBlock(s);
    return block ? { delay: 0, abort: block } : { delay: 0 };
  }
  const c = s.car;
  if (!c) return { delay: 0, abort: 'Você não tem mais o carro para essa viagem.' };
  if (c.impoundedAt) return { delay: 0, abort: 'Seu carro está no pátio do Detran.' };
  const block = driveBlock(s);
  if (block) return { delay: 0, abort: block };
  let delay = 0;
  if (licensingIrregular(s) && r.chance(0.06)) {
    addFine(s, 'licenciamento', b.option.fromCity);
    impound(s, 'Blitz na saída da cidade: carro sem licenciamento.');
    return { delay: 0, abort: 'Blitz! Carro sem licenciamento foi para o pátio.' };
  }
  if (r.chance(breakChance(c) * Math.max(1, b.option.distanceKm / 100) * 0.5)) {
    const bd = breakdown(s, true, r);
    payAny(s, bd.cost, `Socorro na estrada — ${bd.text}`);
    delay += bd.delay;
    inc.push(`${bd.text} (+${bd.delay} min${bd.cost ? `, ${brl(bd.cost)}` : ''})`);
  }
  if (b.fuelLive) {
    b.fuelKm = 0;
    const need = litersToNextFuel(s, b, 0) * 1.1;
    if (c.fuel < need) {
      const paid = autoFill(s, b.option.fromCity, c.tank, false);
      if (paid) inc.push(`Abasteceu na saída: ${brl(paid)}`);
    }
  }
  return { delay };
}

/** Numa parada planejada: gasta até ali e, se for posto (ou recarga), abastece. */
export function carAtStop(s: GameState, b: TravelBooking, st: RoadStop) {
  if (!ownTrip(b) || !b.fuelLive || !s.car) return;
  burn(s, b, st.km);
  const c = s.car;
  const elec = modelOf(c)?.fuel === 'eletrico';
  if (st.kind === 'descanso') return;
  if (!elec && st.kind !== 'posto') return;
  const city = st.cityId ?? (st.km / Math.max(1, b.option.distanceKm) < 0.5 ? b.option.fromCity : b.option.toCity);
  if (elec) {
    // carregador rápido: ~1 kWh por minuto parado, até 80%
    const target = Math.min(c.tank * 0.8, c.fuel + st.minutes);
    if (target <= c.fuel + 0.5) return;
    const paid = autoFill(s, city, target, true);
    if (paid) log(s, `Recarga em ${st.name}`, paid);
    return;
  }
  const need = litersToNextFuel(s, b, st.km) * 1.1;
  if (c.fuel < Math.max(need, c.tank * 0.6)) {
    const paid = autoFill(s, city, c.tank, true);
    if (paid) log(s, `Abasteceu em ${st.name}`, paid);
    else if (paid === null) notify(s, 'Sem dinheiro para abastecer 😬', `Em ${st.name} você não conseguiu pagar o combustível. Reze para chegar.`, 'perigo');
  }
}

/** Chegada: combustível restante, desgaste, multas de estrada e o carro muda de cidade. */
export function carOnArrive(s: GameState, b: TravelBooking) {
  if (!ownTrip(b) || !s.car) return;
  const g = ensureGarage(s);
  const c = s.car;
  if (b.fuelLive) burn(s, b, b.option.distanceKm);
  else wear(s, c, b.option.distanceKm); // reservas antigas: combustível já foi pago na compra
  g.cityId = b.option.toCity;
  const r = R(s);
  const fineP = 0.012 * (b.option.distanceKm / 100) * STYLE_FINE[g.style];
  if (r.chance(Math.min(0.5, fineP))) {
    const inf = pickInfraction(r, 'estrada');
    addFine(s, inf, b.option.fromCity);
    log(s, `Possível multa na estrada (${b.option.distanceKm} km) — a notificação chega em alguns dias`);
  }
  const sp = ['SP', 'RJ', 'RS'].includes(cityById(b.option.fromCity).state);
  if (!g.tag && sp && b.option.distanceKm > 80 && r.chance(0.06)) addFine(s, 'free-flow', b.option.fromCity);
  if (c.fuel < c.tank * 0.15) notify(s, 'Tanque na reserva', `Chegou em ${cityById(b.option.toCity).name} com ${c.fuel.toFixed(0)} ${unitOf(c)}. Abasteça na Garagem › Posto.`, 'alerta');
}

function pickInfraction(r: Rng, where: 'cidade' | 'estrada') {
  const list = INFRACTIONS.filter((x) => x.weight > 0 && x.where.includes(where));
  let roll = r.next() * list.reduce((a, x) => a + x.weight, 0);
  for (const x of list) { roll -= x.weight; if (roll <= 0) return x.id; }
  return list[0].id;
}

// ---------- Trajeto para o trabalho ----------

export const commuteKm = (s: GameState) => (cityById(s.character.homeCityId).metro ? 26 : 12);

/** Rodízio de São Paulo: dia da semana proibido para a sua placa (1 = segunda). */
export const rodizioDay = (s: GameState) => (s.character.homeCityId === 'sao-paulo' && s.car ? RODIZIO_DAY[plateFinal(s.car.plate)] : null);

function commute(s: GameState, yesterday: number) {
  const g = ensureGarage(s);
  const j = s.job;
  const c = s.car;
  if (!j || !c || !g.commute || c.impoundedAt || driveBlock(s)) return;
  if (isRemote(j)) return;
  if (!shiftOn(j, yesterday) || isOffDay(j, yesterday) || j.absences.includes(yesterday)) return;
  const home = s.character.homeCityId;
  if (g.cityId !== home || s.location.cityId !== home || s.location.transit) return;
  const r = R(s);
  const metro = cityById(home).metro;
  if (rodizioDay(s) === weekday(yesterday)) {
    if (g.style === 'apressado' && r.chance(0.4)) addFine(s, 'rodizio', home);
    else { charge(s, 10.8, 'transporte', 'Rodízio: metrô/ônibus para o trabalho'); g.lastCommute = 'rodizio'; return; }
  }
  const km = commuteKm(s);
  const liters = km / kmPerUnit(s, 'cidade');
  if (c.fuel < liters) {
    const paid = autoFill(s, home, c.tank, false);
    if (paid === null) { charge(s, 10.8, 'transporte', 'Sem combustível: ônibus para o trabalho'); g.lastCommute = 'sem-combustivel'; return; }
  }
  c.fuel = Math.max(0, c.fuel - liters);
  wear(s, c, km);
  if (metro) charge(s, 18, 'transporte', 'Estacionamento perto do trabalho');
  s.needs.stress = clamp(s.needs.stress + (metro ? 1.5 : -0.5));
  g.lastCommute = 'carro';
  if (r.chance(0.006 * STYLE_FINE[g.style] * (metro ? 1.4 : 1))) addFine(s, pickInfraction(r, 'cidade'), home);
  if (licensingIrregular(s) && r.chance(0.012)) {
    addFine(s, 'licenciamento', home);
    impound(s, 'Blitz no caminho do trabalho: carro sem licenciamento.');
    return;
  }
  if (r.chance(breakChance(c) * (km / 100))) {
    const bd = breakdown(s, false, r);
    payAny(s, bd.cost, bd.text);
    notify(s, 'Carro quebrou no caminho 🔧', `${bd.text}${bd.cost ? ` (${brl(bd.cost)})` : ''}. Faça as revisões em dia.`, 'perigo');
  }
  if (r.chance(0.0005 * STYLE_CRASH[g.style] * (metro ? 1.5 : 1))) crashEvent(s, r);
}

// ---------- Imprevistos ----------

function crashEvent(s: GameState, r: Rng) {
  const c = s.car!;
  const scale = Math.max(0.4, (modelOf(c)?.price ?? 90000) / 100000);
  const damage = Math.round(r.int(1500, 7000) * scale / 10) * 10;
  const third = r.chance(0.55) ? Math.round(r.int(1800, 8000) / 10) * 10 : 0;
  const p = s.garage?.policy;
  const opts = [];
  if (covers(s, 'colisao')) opts.push({ label: `🛡️ Acionar o seguro (franquia ${brl(Math.min(p!.franquia, damage))})`, action: 'carro:batida:seguro', hint: 'Perde bônus na renovação' });
  opts.push({ label: `💸 Consertar por conta (${brl(damage)})`, action: 'carro:batida:bolso', hint: 'Mantém a classe de bônus' });
  opts.push({ label: '🤷 Deixar amassado', action: 'carro:batida:deixar', hint: 'Carro desvaloriza' });
  pushEvent(s, {
    title: 'Batida no trânsito 💥', emoji: '🚗',
    body: `Uma batida ${third ? 'com outro carro (a culpa foi sua)' : 'leve num poste/muro'}. Estrago no seu: ${brl(damage)}.${third ? ` Conserto do outro carro: ${brl(third)}${covers(s, 'terceiros') ? ' (seu seguro cobre terceiros)' : ' (sem seguro de terceiros: sai do seu bolso)'}.` : ''}${insuranceActive(s) ? '' : ' Você está sem seguro.'}`,
    options: opts,
    data: { damage, third },
  });
  s.needs.stress = clamp(s.needs.stress + 12);
}

function theft(s: GameState) {
  const c = s.car!;
  const g = ensureGarage(s);
  const value = carValue(s);
  const name = c.name;
  if (covers(s, 'roubo')) {
    const payoff = loanPayoff(s);
    const net = Math.max(0, value - payoff);
    g.policy!.claims += 1;
    g.loan = null;
    if (net) earn(s, net, 'outros', `Indenização do seguro (roubo do ${name})${payoff ? ` — ${brl(payoff)} quitaram o financiamento` : ''}`);
    clearCarLinks(s, false);
    s.car = null;
    notify(s, 'Carro roubado 😱', `Levaram o ${name}. O seguro pagou a tabela (${brl(value)})${payoff ? `, quitou o financiamento e sobrou ${brl(net)}` : ''}. Hora de procurar outro.`, 'perigo');
  } else {
    const loan = g.loan;
    clearCarLinks(s, true);
    g.loan = loan;
    s.car = null;
    notify(s, 'Carro roubado 😱', `Levaram o ${name} e você estava sem seguro contra roubo. Prejuízo total${loan ? ` — e as parcelas do financiamento continuam (${loan.remaining}x de ${brl(loan.monthly, true)})` : ''}.`, 'perigo');
  }
  s.needs.happiness = clamp(s.needs.happiness - 25);
  s.needs.stress = clamp(s.needs.stress + 25);
  log(s, `${name} roubado${covers(s, 'roubo') ? ' (seguro indenizou)' : ' (sem seguro)'}`);
}

export function resolveCarEvent(s: GameState, action: string, data?: Record<string, string | number>): string | null {
  if (!action.startsWith('carro:')) return null;
  const c = s.car;
  const g = ensureGarage(s);
  const damage = Number(data?.damage ?? 0);
  const third = Number(data?.third ?? 0);
  const thirdBill = () => {
    if (!third || covers(s, 'terceiros')) return '';
    s.finance.bills.push({ id: uid(s, 'b'), kind: 'carro', name: 'Acordo: conserto do outro carro (batida)', amount: third, due: s.now + 15 * DAY, paid: false, overdueDays: 0, fine: 0 });
    return ` O conserto do outro carro (${brl(third)}) virou conta em Finanças (vence em 15 dias).`;
  };
  switch (action) {
    case 'carro:batida:seguro': {
      if (!c || !g.policy) return 'Sem seguro ativo.';
      const fr = Math.min(g.policy.franquia, damage);
      if (!payAny(s, fr, 'Franquia do seguro (batida)')) return 'Sem saldo nem limite para a franquia: o carro ficou amassado.';
      g.policy.claims += 1;
      c.body = clamp((c.body ?? 100) + 30);
      log(s, 'Batida: acionou o seguro', fr);
      return `Seguro acionado: você pagou a franquia de ${brl(fr)} e o carro voltou da oficina novo. A classe de bônus cai na renovação.`;
    }
    case 'carro:batida:bolso': {
      if (!c) return '';
      if (!payAny(s, damage, 'Conserto da batida (funilaria)')) return 'Sem dinheiro para o conserto: o carro ficou amassado.' + thirdBill();
      c.body = clamp((c.body ?? 100) + 30);
      log(s, 'Batida: consertou por conta', damage);
      return `Conserto pago (${brl(damage)}).` + thirdBill();
    }
    case 'carro:batida:deixar':
      if (c) { c.body = clamp((c.body ?? 100) - 25); c.condition = clamp(c.condition - 5); }
      log(s, 'Batida: deixou amassado');
      return 'Ficou amassado. Funilaria na Garagem › Oficina quando der.' + thirdBill();
    case 'carro:defeito:consertar': {
      if (!c?.defect) return '';
      const cost = c.defect.cost;
      if (!payAny(s, cost, `Conserto: ${c.defect.label}`)) return 'Sem dinheiro: o defeito continua.';
      c.defect = undefined;
      c.condition = clamp(c.condition + 12);
      return `Consertado por ${brl(cost)}.`;
    }
    case 'carro:defeito:depois':
      if (c) c.condition = clamp(c.condition - 10);
      return 'Ficou para depois. Enquanto isso, o carro piora e pode quebrar.';
    case 'carro:oferta:aceitar':
      return acceptOffer(s, Number(data?.offer ?? 0), String(data?.buyer ?? 'Comprador'));
    case 'carro:oferta:recusar':
      return 'Proposta recusada. O anúncio continua no ar.';
    default:
      return '';
  }
}

// ---------- Diário ----------

export function carDaily(s: GameState, yesterday = s.now - DAY) {
  if (!s.car && !s.garage) return;
  const g = ensureGarage(s);
  deliverOrder(s);
  loanDaily(s);
  carCostsDaily(s);
  // veículos parados na garagem: financiamento, IPVA, licenciamento, seguro
  forEachStored(s, () => { loanDaily(s); carCostsDaily(s); });
  { const { d } = dateParts(s.now);
  if (d === 5 && g.extraSpots) {
    if (!charge(s, SPOT_RENT * g.extraSpots, 'transporte', `Aluguel de ${g.extraSpots} vaga(s) de estacionamento`).ok) {
      g.extraSpots = 0;
      notify(s, 'Vagas alugadas devolvidas', 'Sem saldo para o aluguel das vagas.', 'alerta');
    }
  }
  }
  const c = s.car;
  if (!c) return;
  const r = R(s);
  const { d } = dateParts(s.now);
  if (d === 5 && g.extraSpots) {
    if (!charge(s, SPOT_RENT * g.extraSpots, 'transporte', `Aluguel de ${g.extraSpots} vaga(s) de estacionamento`).ok) {
      g.extraSpots = 0;
      notify(s, 'Vagas alugadas devolvidas', 'Sem saldo para o aluguel das vagas.', 'alerta');
    }
  }
  if (d === 1 && g.tag) {
    const tag = TOLL_TAGS.find((x) => x.id === g.tag);
    if (tag && tag.monthly > 0 && !charge(s, tag.monthly, 'transporte', `Mensalidade da tag ${tag.name}`).ok) {
      g.tag = null;
      notify(s, 'Tag de pedágio cancelada', 'Sem saldo para a mensalidade: a tag foi bloqueada.', 'alerta');
    }
  }
  if (d === 1 && g.tag) {
    const tag = TOLL_TAGS.find((x) => x.id === g.tag);
    if (tag && tag.monthly > 0 && !charge(s, tag.monthly, 'transporte', `Mensalidade da tag ${tag.name}`).ok) {
      g.tag = null;
      notify(s, 'Tag de pedágio cancelada', 'Sem saldo para a mensalidade: a tag foi bloqueada.', 'alerta');
    }
  }
  commute(s, yesterday);
  if (!s.car) return;
  // defeito escondido aparece com o uso
  if (c.defect && !c.defect.found && r.chance(0.02)) {
    c.defect.found = true;
    if (c.defect.cost > 0) {
      pushEvent(s, {
        title: 'Problema no carro 🛠️', emoji: '🔧',
        body: `Apareceu: ${c.defect.label}. O vendedor não contou. Conserto: ${brl(c.defect.cost)}.${warrantyOn(s) ? ' A garantia da loja cobre (Garagem › Oficina).' : ''}`,
        options: [{ label: `Consertar agora (${brl(c.defect.cost)})`, action: 'carro:defeito:consertar', hint: 'Resolve de vez' }, { label: 'Deixar para depois', action: 'carro:defeito:depois', hint: 'Carro piora' }],
      });
    } else notify(s, 'Descobriu um segredo do carro', `${c.defect.label}. Na revenda, ele vale menos.`, 'alerta');
  }
  // roubo (raro; maior em capital e em modelos visados)
  const mdl = modelOf(c);
  if (!c.impoundedAt && r.chance(0.00005 * (mdl?.theft ?? 1) * (cityById(g.cityId).metro ? 2 : 0.8))) theft(s);
  if (!s.car) return;
  adDaily(s, (title, body, data, offer) => pushEvent(s, {
    title, body, emoji: '💬',
    options: [{ label: `Aceitar ${brl(offer)}`, action: 'carro:oferta:aceitar', hint: 'Vende agora' }, { label: 'Recusar', action: 'carro:oferta:recusar', hint: 'Esperar outra' }],
    data,
  }));
  // lembretes de oficina
  if (revisionDue(c, s.now) && d === 15) notify(s, 'Revisão atrasada 🔧', `${c.name}: ${(c.km - (c.serviceKm ?? 0)).toLocaleString('pt-BR')} km desde a última revisão. Desgaste e risco de quebra aumentam.`, 'alerta');
  if ((c.tires ?? 80) < 25 && d === 20) notify(s, 'Pneus carecas 🛞', 'Risco de estourar na estrada e multa na blitz. Troque na Garagem › Oficina.', 'alerta');
}

export const fmtFuel = (s: GameState) => (s.car ? `${s.car.fuel.toFixed(0)}/${s.car.tank} ${unitOf(s.car)}` : '');
