// Viagens e turismo: milhas e fidelidade, bagagem, passaporte de cidades,
// ranking de estádios, rachas entre amigos e planos de viagem em grupo.
// Tudo é SIMULADO (nomes de programas e companhias são reais, regras não).

import { VENUES } from '../data/world';
import { venueOf } from './world';
import { AIRLINES, BUS_COMPANIES } from '../data/companies';
import { cityById } from '../data/cities';
import { clubById, ALL_CLUBS } from '../data/clubs';
import { AWARD_TAX_DOMESTIC, AWARD_TAX_INTL, BUS_TRIPS_PER_VOUCHER, BUS_VOUCHER_CAP, CARD_EARN, LOYALTY_PROGRAMS, programById, programForAirline, type LoyaltyProgram, type LoyaltyTier } from '../data/loyalty';
import { earn, charge, type PayMethod } from './finance';
import { chatForPerson, pushMsg } from './phone';
import { recordMemory } from './memories';
import { createRng, hashSeed } from './rng';
import { addXp } from './achievements';
import { isFamilyRole, shortName } from './people';
import { travelOff } from './socio';
import { DAY, HOUR, dateParts, dayKey, fmtDate, startOfDay } from './time';
import type { BagClaim, GameState, LoyaltyAccount, PendingEvent, SplitDebt, StadiumVisit, TransportOption, TravelBooking, TripPlan, VoyageState } from './types';
import { R, brl, clamp, notify, uid } from './util';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

const hueOf = (clubId: string) => { const c = clubById(clubId)?.colors[0] ?? '#8b1c3a'; return parseInt(c.slice(1, 3), 16) % 360; };

// ---------- Estado e migração ----------

export function ensureVoyage(s: GameState): VoyageState {
  if (s.voyage) return s.voyage;
  const v: VoyageState = { accounts: [], log: [], cardProgram: null, bus: {}, cities: {}, stadiums: {}, bags: [], splits: [], plans: [] };
  s.voyage = v;
  // saves antigos: reconstrói o passaporte de cidades e o ranking de estádios com o histórico
  const home = s.character.homeCityId;
  for (const b of s.bookings) {
    if (b.status !== 'concluida' || b.option.toCity === home) continue;
    const c = (v.cities[b.option.toCity] ??= { first: b.actualArrive, last: b.actualArrive, visits: 0, nights: 0 });
    c.visits += 1;
    c.first = Math.min(c.first, b.actualArrive);
    c.last = Math.max(c.last, b.actualArrive);
  }
  for (const st of s.stays) {
    if (st.status !== 'concluida' || st.cityId === home) continue;
    const c = (v.cities[st.cityId] ??= { first: st.checkIn, last: st.checkOut, visits: 1, nights: 0 });
    c.nights += Math.max(1, Math.round((startOfDay(st.checkOut) - startOfDay(st.checkIn)) / DAY));
  }
  for (const e of s.matchLog) {
    if (e.how !== 'estadio') continue;
    const f = s.league.fixtures.find((x) => x.id === e.fixtureId);
    if (f) addStadiumVisit(s, f, e.result ?? 'E', e.t);
  }
  for (const name of s.fan.stadiums) {
    if (v.stadiums[name]) continue;
    const club = ALL_CLUBS.find((c) => c.stadium === name);
    if (club) v.stadiums[name] = { stadium: name, clubId: club.id, cityId: club.cityId, visits: 1, w: 0, d: 0, l: 0, gf: 0, ga: 0, first: s.createdAt, last: s.createdAt };
  }
  return v;
}

// ---------- Fidelidade: milhas e pontos ----------

export const airlineIdOf = (company: string) => AIRLINES.find((a) => a.name === company)?.id;
export const programOfCompany = (company: string) => { const id = airlineIdOf(company); return id ? programForAirline(id) : undefined; };

const yearOf = (t: number) => dateParts(t).y;

export function accountOf(s: GameState, programId: string): LoyaltyAccount | undefined {
  return ensureVoyage(s).accounts.find((a) => a.programId === programId);
}

export function tierIndex(p: LoyaltyProgram, acc?: LoyaltyAccount) {
  if (!acc) return 0;
  let idx = acc.keptTier;
  p.tiers.forEach((t, i) => { if (acc.segments >= t.segments) idx = Math.max(idx, i); });
  return idx;
}

export interface Perks { program: LoyaltyProgram; acc?: LoyaltyAccount; idx: number; tier: LoyaltyTier }

export function perksFor(s: GameState, company: string): Perks | null {
  const program = programOfCompany(company);
  if (!program) return null;
  const acc = accountOf(s, program.id);
  const idx = tierIndex(program, acc);
  return { program, acc, idx, tier: program.tiers[idx] };
}

export function joinProgram(s: GameState, programId: string): Res {
  const p = programById(programId);
  if (!p) return fail('Programa inexistente.');
  const v = ensureVoyage(s);
  if (v.accounts.some((a) => a.programId === programId)) return fail('Você já participa desse programa.');
  const year = yearOf(s.now);
  v.accounts.push({ programId, number: String(R(s).int(10_000_000, 99_999_999)), miles: 500, segments: 0, year, keptTier: 0, joinedAt: s.now, totalEarned: 500 });
  v.log.unshift({ id: uid(s, 'ml'), t: s.now, programId, delta: 500, desc: 'Bônus de boas-vindas' });
  return ok(`Bem-vindo ao ${p.name}! 500 ${p.unit} de boas-vindas.`);
}

function addMiles(s: GameState, programId: string, delta: number, desc: string) {
  const v = ensureVoyage(s);
  const acc = v.accounts.find((a) => a.programId === programId);
  if (!acc) return;
  acc.miles = Math.max(0, acc.miles + delta);
  if (delta > 0) acc.totalEarned += delta;
  v.log.unshift({ id: uid(s, 'ml'), t: s.now, programId, delta, desc });
  if (v.log.length > 60) v.log.length = 60;
}

/** Pontos do cartão de crédito parceiro (1 ponto por real no crédito). */
export function cardPoints(s: GameState, amount: number, pay: PayMethod, what: string) {
  const v = ensureVoyage(s);
  if (pay.type !== 'credito' || !v.cardProgram || amount <= 0) return;
  const pts = Math.floor(amount * CARD_EARN);
  if (pts > 0) addMiles(s, v.cardProgram, pts, `Cartão: ${what}`);
}

export function setCardProgram(s: GameState, programId: string | null): Res {
  const v = ensureVoyage(s);
  if (programId) {
    const p = programById(programId);
    if (!p) return fail('Programa inexistente.');
    if (!accountOf(s, programId)) joinProgram(s, programId);
  }
  v.cardProgram = programId;
  return ok(programId ? `Cartão passa a pontuar no ${programById(programId)!.name}.` : 'Cartão sem programa de pontos.');
}

/** Acúmulo ao desembarcar de um voo: milhas pela tarifa + trecho para a categoria. */
export function loyaltyOnArrive(s: GameState, b: TravelBooking) {
  const o = b.option;
  if (o.mode === 'onibus') { busLoyaltyOnArrive(s, b); return; }
  if (o.mode !== 'aviao') return;
  const program = programOfCompany(o.company);
  if (!program) return;
  if (!accountOf(s, program.id)) {
    joinProgram(s, program.id);
    notify(s, `${program.name}: cadastro feito`, `Você foi cadastrado no ${program.name} ao voar de ${o.company}.`, 'viagem');
  }
  const acc = accountOf(s, program.id)!;
  const before = tierIndex(program, acc);
  acc.segments += o.legs.length;
  const tier = program.tiers[tierIndex(program, acc)];
  if (!b.paidMiles) {
    const socio = travelOff(s, b.tripTag) > 0 ? 1.2 : 1;
    const earned = Math.round(b.price * program.earnPerReal * (1 + tier.bonus) * socio);
    b.milesEarned = earned;
    addMiles(s, program.id, earned, `Voo ${o.code} (${cityById(o.fromCity).name} → ${cityById(o.toCity).name})`);
    notify(s, `+${earned.toLocaleString('pt-BR')} ${program.unit}`, `${program.name}${socio > 1 ? ' • bônus de sócio-torcedor +20%' : ''}${tier.bonus ? ` • categoria ${tier.name} (+${Math.round(tier.bonus * 100)}%)` : ''}.`, 'viagem');
  }
  const after = tierIndex(program, acc);
  if (after > before) notify(s, `Nova categoria: ${program.tiers[after].name}! ✨`, `Você subiu no ${program.name}. Novos benefícios em Viagens › Milhas.`, 'sucesso');
}

export interface AwardQuote { program: LoyaltyProgram; miles: number; tax: number; balance: number; enough: boolean }

/** Quanto custa emitir uma passagem com milhas (null se a companhia não tem programa). */
export function awardQuote(s: GameState, o: TransportOption, passengers: number, fare: number): AwardQuote | null {
  if (o.mode !== 'aviao') return null;
  const program = programOfCompany(o.company);
  if (!program) return null;
  const intl = cityById(o.fromCity).country !== cityById(o.toCity).country;
  const miles = Math.round(fare / program.value / 500) * 500;
  const tax = (intl ? AWARD_TAX_INTL : AWARD_TAX_DOMESTIC) * passengers;
  const balance = accountOf(s, program.id)?.miles ?? 0;
  return { program, miles, tax, balance, enough: balance >= miles };
}

/** Bônus de compra de milhas do dia (varia por programa e por dia). */
export function milesPromo(s: GameState, programId: string): number {
  const r = createRng(hashSeed('promo-milhas', programId, dayKey(s.now)));
  return r.chance(0.4) ? (r.chance(0.35) ? 1 : 0.5) : 0;
}
export const MILES_PRICE = 0.033;

export function buyMiles(s: GameState, programId: string, miles: number, pay: PayMethod): Res {
  const p = programById(programId);
  if (!p) return fail('Programa inexistente.');
  if (miles < 1000 || miles > 100_000) return fail('Compre entre 1.000 e 100.000 por vez.');
  if (!accountOf(s, programId)) joinProgram(s, programId);
  const cost = Math.round(miles * MILES_PRICE);
  const res = charge(s, cost, 'viagens', `Compra de ${miles.toLocaleString('pt-BR')} ${p.unit} — ${p.name}`, pay);
  if (!res.ok) return fail(res.error!);
  const bonus = Math.round(miles * milesPromo(s, programId));
  addMiles(s, programId, miles + bonus, `Compra de ${miles.toLocaleString('pt-BR')}${bonus ? ` + bônus ${bonus.toLocaleString('pt-BR')}` : ''}`);
  return ok(`${(miles + bonus).toLocaleString('pt-BR')} ${p.unit} creditados por ${brl(cost)}.`);
}

export function spendMiles(s: GameState, programId: string, miles: number, desc: string) {
  addMiles(s, programId, -miles, desc);
}

export function refundMiles(s: GameState, b: TravelBooking) {
  if (!b.paidMiles) return;
  const p = programOfCompany(b.option.company);
  if (p) addMiles(s, p.id, b.paidMiles, `Estorno: ${b.option.code}`);
}

// ---------- Fidelidade das viações ----------

export const busCompanyId = (company: string) => BUS_COMPANIES.find((c) => c.name === company)?.id;

function busLoyaltyOnArrive(s: GameState, b: TravelBooking) {
  const id = busCompanyId(b.option.company);
  if (!id) return;
  const v = ensureVoyage(s);
  const e = (v.bus[id] ??= { trips: 0, vouchers: 0 });
  e.trips += 1;
  if (e.trips % BUS_TRIPS_PER_VOUCHER === 0) {
    e.vouchers += 1;
    notify(s, `Passagem grátis: ${b.option.company} 🎟️`, `Você completou ${e.trips} viagens com a empresa. Voucher de até ${brl(BUS_VOUCHER_CAP)} disponível na próxima compra.`, 'sucesso');
  }
}

export const busVouchers = (s: GameState, company: string) => { const id = busCompanyId(company); return id ? ensureVoyage(s).bus[id]?.vouchers ?? 0 : 0; };

export function useBusVoucher(s: GameState, company: string, total: number): number {
  const id = busCompanyId(company);
  const e = id ? ensureVoyage(s).bus[id] : undefined;
  if (!e || e.vouchers < 1) return 0;
  e.vouchers -= 1;
  return Math.min(total, BUS_VOUCHER_CAP);
}

// ---------- Benefícios práticos em voo ----------

/** Embarque prioritário: quem tem não perde o voo por fila sem check-in. */
export const hasPriority = (s: GameState, company: string) => !!perksFor(s, company)?.tier.priority;
/** Mala despachada grátis pela categoria. */
export const freeBagPerk = (s: GameState, company: string) => !!perksFor(s, company)?.tier.freeBag;

// ---------- Conexões ----------

export interface ConnectionInfo { layoverMin: number; level: 'curta' | 'ok' | 'folgada'; airport: string; label: string; missChance: number }

export function connectionInfo(o: TransportOption): ConnectionInfo | null {
  if (o.mode !== 'aviao' || o.legs.length < 2) return null;
  const layoverMin = Math.round((o.legs[1].depart - o.legs[0].arrive) / 60000);
  const level = layoverMin < 60 ? 'curta' : layoverMin < 100 ? 'ok' : 'folgada';
  const missChance = layoverMin < 60 ? 0.2 : layoverMin < 80 ? 0.06 : 0.01;
  const label = level === 'curta' ? 'Conexão curta: corra entre os portões' : level === 'ok' ? 'Conexão justa, mas tranquila' : 'Conexão folgada: dá para um lanche';
  return { layoverMin, level, airport: o.legs[0].to, label, missChance };
}

// ---------- Bagagem ----------

const checkedBag = (b: TravelBooking) => b.category === 'Executiva' || b.baggage === 'mala23' || b.baggage === 'mala2x23';

/** Sorteia problemas com a mala na chegada de um voo (extravio ou dano). */
export function bagOnArrive(s: GameState, b: TravelBooking) {
  const o = b.option;
  if (o.mode !== 'aviao' || !checkedBag(b)) return;
  const r = R(s);
  const intl = cityById(o.fromCity).country !== cityById(o.toCity).country;
  const conn = o.legs.length > 1 ? 2 : 1;
  const lostConn = b.incidents.some((i) => i.startsWith('Perda de conexão')) ? 2 : 1;
  const perk = hasPriority(s, o.company) ? 0.5 : 1;
  const pLost = 0.02 * conn * (intl ? 1.3 : 1) * lostConn * perk;
  const pDamaged = 0.015 * (intl ? 1.2 : 1) * perk;
  const v = ensureVoyage(s);
  const place = cityById(o.toCity).name;
  let claim: BagClaim | null = null;
  let ev: Omit<PendingEvent, 'id' | 't'> | null = null;
  if (r.chance(pLost)) {
    claim = { id: uid(s, 'bg'), bookingId: b.id, company: o.company, cityId: o.toCity, kind: 'extraviada', t: s.now, readyAt: s.now + r.int(14, 60) * HOUR, status: 'aberta', spent: 0, compensation: 0 };
    ev = {
      title: 'Sua mala não apareceu na esteira 🧳', emoji: '🧳',
      body: `A mala do voo ${o.code} (${o.company}) não chegou em ${place}. A companhia abriu a reclamação (RIB) e promete entregar em até 2 dias. Você pode comprar o básico agora e pedir reembolso.`,
      options: [{ label: 'Comprar o básico (R$ 220)', action: 'mala:emergencia', hint: 'A companhia reembolsa com nota fiscal' }, { label: 'Aguardar a entrega', action: 'mala:aguardar' }],
      data: { claimId: claim.id },
    };
  } else if (r.chance(pDamaged)) {
    const comp = Math.round(r.int(140, 520) / 10) * 10;
    claim = { id: uid(s, 'bg'), bookingId: b.id, company: o.company, cityId: o.toCity, kind: 'danificada', t: s.now, readyAt: s.now + 5 * DAY, status: 'aberta', spent: 0, compensation: comp };
    ev = {
      title: 'Mala danificada 💥', emoji: '🧳',
      body: `A mala chegou em ${place} com a alça quebrada e uma roda solta. Abrir a reclamação leva uns 20 minutos no balcão e a indenização sai em até 5 dias (estimativa ${brl(comp)}).`,
      options: [{ label: 'Abrir reclamação no balcão', action: 'mala:reclamar' }, { label: 'Deixar para lá', action: 'mala:deixar' }],
      data: { claimId: claim.id },
    };
  }
  if (claim && ev) {
    v.bags.unshift(claim);
    const n = s.needs;
    n.stress = clamp(n.stress + (claim.kind === 'extraviada' ? 9 : 4));
    n.happiness = clamp(n.happiness - (claim.kind === 'extraviada' ? 6 : 3));
    notify(s, claim.kind === 'extraviada' ? 'Mala extraviada' : 'Mala danificada', `${o.company} • ${place}.`, 'perigo');
    s.pendingEvents.push({ ...ev, id: uid(s, 'ev'), t: s.now });
  }
}

/** Respostas do evento de mala. Devolve null se a ação não é de mala. */
export function resolveBagEvent(s: GameState, action: string, data?: Record<string, string | number>, startActivity?: (kind: string, label: string, minutes: number) => void): string | null {
  if (!action.startsWith('mala:')) return null;
  const claim = ensureVoyage(s).bags.find((c) => c.id === data?.claimId);
  if (!claim) return 'Reclamação não encontrada.';
  if (action === 'mala:emergencia') {
    const res = charge(s, 220, 'compras', 'Itens básicos (mala extraviada)');
    if (!res.ok) return res.error!;
    claim.spent += 220;
    s.needs.stress = clamp(s.needs.stress - 4);
    s.needs.happiness = clamp(s.needs.happiness + 3);
    return 'Você comprou roupa e itens de higiene. Guarde as notas: a companhia reembolsa quando fechar a reclamação.';
  }
  if (action === 'mala:aguardar') return 'Você vai seguindo com a roupa do corpo. A companhia avisa quando entregar na sua hospedagem.';
  if (action === 'mala:reclamar') {
    startActivity?.('balcao', 'No balcão da companhia', 20);
    return `Reclamação aberta. Indenização estimada de ${brl(claim.compensation)} em até 5 dias.`;
  }
  claim.status = 'entregue';
  claim.compensation = 0;
  return 'Sem reclamação: a mala segue danificada e ficou por isso mesmo.';
}

function processBags(s: GameState) {
  const v = ensureVoyage(s);
  for (const c of v.bags) {
    if (c.readyAt > s.now) continue;
    const r = R(s);
    if (c.kind === 'extraviada' && c.status === 'aberta') {
      if (r.chance(0.12)) {
        c.status = 'perdida';
        c.readyAt = s.now + 5 * DAY;
        c.compensation = r.int(900, 1900);
        notify(s, 'Mala declarada perdida', `${c.company} não encontrou a mala. A indenização de ${brl(c.compensation)} sai em até 5 dias.`, 'perigo');
      } else {
        c.status = 'entregue';
        s.needs.happiness = clamp(s.needs.happiness + 4);
        notify(s, 'Mala entregue! 🧳', `${c.company} entregou a mala${c.spent ? ` e reembolsou ${brl(Math.round(c.spent * 0.9))}` : ''}.`, 'sucesso');
        if (c.spent) earn(s, Math.round(c.spent * 0.9), 'viagens', `Reembolso de itens básicos — ${c.company}`);
      }
    } else if ((c.kind === 'danificada' && c.status === 'aberta' && c.compensation > 0) || c.status === 'perdida') {
      c.status = 'indenizada';
      const extra = c.spent ? Math.round(c.spent * 0.9) : 0;
      earn(s, c.compensation + extra, 'viagens', `Indenização de bagagem — ${c.company}`);
      notify(s, 'Indenização recebida 💸', `${c.company} pagou ${brl(c.compensation + extra)} pela mala.`, 'dinheiro');
    }
  }
  if (v.bags.length > 30) v.bags.length = 30;
}

// ---------- Passaporte de cidades ----------

export function voyageOnArrive(s: GameState, b: TravelBooking) {
  const v = ensureVoyage(s);
  const o = b.option;
  if (o.toCity !== s.character.homeCityId) {
    const c = (v.cities[o.toCity] ??= { first: s.now, last: s.now, visits: 0, nights: 0 });
    c.visits += 1;
    c.last = s.now;
  }
  loyaltyOnArrive(s, b);
  bagOnArrive(s, b);
}

export function voyageOnStayDone(s: GameState, cityId: string, nights: number) {
  const v = ensureVoyage(s);
  if (cityId === s.character.homeCityId) return;
  const c = (v.cities[cityId] ??= { first: s.now, last: s.now, visits: 1, nights: 0 });
  c.nights += nights;
}

export interface PassportStats { cities: number; countries: string[]; flights: number; buses: number; cars: number; km: number; flightKm: number; nights: number; airports: string[]; airlines: string[] }

export function passportStats(s: GameState): PassportStats {
  const v = ensureVoyage(s);
  const done = s.bookings.filter((b) => b.status === 'concluida' && b.option.mode !== 'caravana' || b.status === 'concluida' && b.option.mode === 'caravana' && b.price > 0);
  const flights = done.filter((b) => b.option.mode === 'aviao');
  return {
    cities: Object.keys(v.cities).length,
    countries: s.fan.countries ?? [],
    flights: flights.length,
    buses: done.filter((b) => b.option.mode === 'onibus').length,
    cars: done.filter((b) => b.option.mode === 'carro').length,
    km: done.reduce((a, b) => a + b.option.distanceKm, 0),
    flightKm: flights.reduce((a, b) => a + b.option.distanceKm, 0),
    nights: Object.values(v.cities).reduce((a, c) => a + c.nights, 0),
    airports: [...new Set(flights.flatMap((b) => b.option.legs.flatMap((l) => [l.from, l.to])))],
    airlines: [...new Set(flights.map((b) => b.option.company))],
  };
}

// ---------- Ranking de estádios ----------

/** Capacidade pelo id guardado na visita (clube mandante ou campo neutro da FIFA). */
const capacityOf = (id: string) => VENUES[id]?.capacity ?? clubById(id)?.capacity ?? 40000;

function addStadiumVisit(s: GameState, f: { home: string; venue?: string; hg: number | null; ag: number | null }, result: 'V' | 'E' | 'D', t: number) {
  const v = s.voyage!;
  const club = venueOf(f);
  const e = (v.stadiums[club.stadium] ??= { stadium: club.stadium, clubId: club.id, cityId: club.cityId, visits: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, first: t, last: t });
  e.visits += 1;
  e.last = t;
  if (result === 'V') e.w += 1; else if (result === 'D') e.l += 1; else e.d += 1;
  const my = s.character.clubId;
  const mine = f.home === my ? f.hg : f.ag;
  const other = f.home === my ? f.ag : f.hg;
  e.gf += mine ?? 0;
  e.ga += other ?? 0;
}

export function voyageOnStadium(s: GameState, f: { home: string; venue?: string; hg: number | null; ag: number | null }, result: 'V' | 'E' | 'D') {
  ensureVoyage(s);
  addStadiumVisit(s, f, result, s.now);
}

/** Nota automática (1 a 5) quando o jogador ainda não avaliou: clima, resultado e tamanho da casa. */
export function autoRating(e: StadiumVisit): number {
  const rec = e.visits ? (e.w - e.l) / e.visits : 0;
  const size = Math.min(1, capacityOf(e.clubId) / 60000);
  return Math.round(clamp(3 + rec * 1.1 + size * 0.7 + Math.min(e.visits - 1, 3) * 0.1, 1, 5) * 10) / 10;
}

export const effectiveRating = (e: StadiumVisit) => e.rating ?? autoRating(e);

export type StadiumSort = 'nota' | 'visitas' | 'aproveitamento' | 'capacidade';

export function stadiumRanking(s: GameState, sort: StadiumSort = 'nota'): (StadiumVisit & { rating5: number; pct: number; capacity: number; rated: boolean; crestId: string | null })[] {
  const list = Object.values(ensureVoyage(s).stadiums).map((e) => ({
    ...e,
    rating5: effectiveRating(e),
    pct: e.visits ? Math.round(((e.w * 3 + e.d) / (e.visits * 3)) * 100) : 0,
    capacity: capacityOf(e.clubId),
    rated: e.rating != null,
    // campo neutro (final única, Mundial) guarda o id do estádio, não de um clube: sem escudo
    crestId: clubById(e.clubId) ? e.clubId : null,
  }));
  const by: Record<StadiumSort, (a: (typeof list)[number], b: (typeof list)[number]) => number> = {
    nota: (a, b) => b.rating5 - a.rating5 || b.visits - a.visits,
    visitas: (a, b) => b.visits - a.visits || b.rating5 - a.rating5,
    aproveitamento: (a, b) => b.pct - a.pct || b.visits - a.visits,
    capacidade: (a, b) => b.capacity - a.capacity,
  };
  return list.sort(by[sort]);
}

export function rateStadium(s: GameState, stadium: string, rating: number, best?: string): Res {
  const e = ensureVoyage(s).stadiums[stadium];
  if (!e) return fail('Você ainda não foi a esse estádio.');
  e.rating = clamp(Math.round(rating * 2) / 2, 1, 5);
  if (best !== undefined) e.best = best.slice(0, 80);
  return ok(`${stadium}: nota ${e.rating}.`);
}

// ---------- Racha entre amigos ----------

export function addSplit(s: GameState, personIds: string[], total: number, desc: string): SplitDebt[] {
  const v = ensureVoyage(s);
  const ids = [...new Set(personIds)].filter((id) => s.people.some((p) => p.id === id));
  if (!ids.length || total <= 0) return [];
  const share = Math.round((total / (ids.length + 1)) * 100) / 100;
  const r = R(s);
  // racha de 48h: a maioria paga antes do prazo, ao longo do dia
  const out: SplitDebt[] = ids.map((personId) => ({ id: uid(s, 'sp'), personId, amount: share, desc, t: s.now, dueAt: s.now + 2 * DAY, status: 'pendente', tries: 0, payAt: s.now + r.int(1, 40) * HOUR }));
  v.splits.push(...out);
  for (const d of out) {
    const p = s.people.find((x) => x.id === d.personId)!;
    pushMsg(s, chatForPerson(s, p.id), p.id, `Fechou! Depois te passo minha parte (${brl(share, true)}) por Pix. 👍`);
  }
  return out;
}

function processSplits(s: GameState) {
  const v = ensureVoyage(s);
  const r = R(s);
  for (const d of v.splits) {
    if (d.status !== 'pendente') continue;
    const early = !!d.payAt && d.payAt <= s.now && d.dueAt > s.now;
    if (d.dueAt > s.now && !early) continue;
    const p = s.people.find((x) => x.id === d.personId);
    if (!p) { d.status = 'calote'; continue; }
    const pays = r.chance(clamp(0.5 + p.affinity / 200, 0.5, 0.97));
    if (early) {
      d.payAt = undefined;
      // quem não pagou adiantado ainda tem até o fim das 48h
      if (!pays) continue;
    }
    if (pays) {
      d.status = 'pago';
      earn(s, d.amount, 'familia', `Pix de ${shortName(p)}: ${d.desc}`);
      p.affinity = clamp(p.affinity + 1);
      pushMsg(s, chatForPerson(s, p.id), p.id, `Mandei o Pix de ${brl(d.amount, true)}! Valeu pela viagem 🙌`);
      notify(s, `Pix recebido: ${brl(d.amount, true)}`, `${shortName(p)} pagou a parte do racha (${d.desc}).`, 'dinheiro');
    } else {
      d.tries += 1;
      if (d.tries >= 3) {
        d.status = 'calote';
        p.affinity = clamp(p.affinity - 8);
        pushMsg(s, chatForPerson(s, p.id), p.id, 'Cara, tô apertado esse mês... depois a gente acerta, tá?');
        notify(s, 'Calote 😒', `${shortName(p)} não pagou ${brl(d.amount, true)} do racha (${d.desc}). A amizade esfriou.`, 'alerta');
      } else {
        d.dueAt = s.now + 3 * DAY;
        pushMsg(s, chatForPerson(s, p.id), p.id, r.pick(['Amanhã eu te passo, juro!', 'Esqueci do Pix, já já mando.', 'Cai o salário e eu acerto contigo 🙏']));
      }
    }
  }
  if (v.splits.length > 60) v.splits = v.splits.filter((d) => d.status === 'pendente').concat(v.splits.filter((d) => d.status !== 'pendente').slice(-30));
}

export const pendingSplits = (s: GameState) => ensureVoyage(s).splits.filter((d) => d.status === 'pendente');

// ---------- Planos de viagem em grupo ----------

export interface PlanProgress {
  transport: TravelBooking[];
  stay?: GameState['stays'][number];
  ticket: boolean;
  spent: number;
  confirmed: string[];
}

export function planProgress(s: GameState, plan: TripPlan): PlanProgress {
  const win = [plan.start - DAY, plan.end + DAY];
  const transport = s.bookings.filter((b) => ['confirmada', 'em-andamento', 'concluida'].includes(b.status) && (b.option.toCity === plan.cityId || b.option.fromCity === plan.cityId) && b.option.depart >= win[0] && b.option.depart <= win[1]);
  const stay = s.stays.find((x) => x.id === plan.stayId) ?? s.stays.find((x) => x.cityId === plan.cityId && x.status !== 'cancelada' && x.checkIn < plan.end + DAY && x.checkOut > plan.start - DAY);
  const ticket = !!plan.fixtureId && s.tickets.some((t) => t.fixtureId === plan.fixtureId && (t.status === 'valido' || t.status === 'usado'));
  const spent = transport.reduce((a, b) => a + b.price, 0) + (stay?.total ?? 0);
  return { transport, stay, ticket, spent, confirmed: plan.members.filter((m) => m.status === 'topou').map((m) => m.personId) };
}

export function createPlan(s: GameState, o: { title: string; cityId: string; fixtureId?: string; start: number; end: number; personIds: string[]; split: boolean }): Res & { id?: string } {
  const v = ensureVoyage(s);
  if (o.end <= o.start) return fail('A volta precisa ser depois da ida.');
  if (o.start <= s.now) return fail('Escolha uma data futura para a ida.');
  if (!o.personIds.length) return fail('Chame pelo menos uma pessoa.');
  if (v.plans.filter((p) => p.status === 'aberto').length >= 4) return fail('Você já tem 4 planos abertos.');
  const r = R(s);
  const plan: TripPlan = {
    id: uid(s, 'pl'), title: o.title.trim() || `Viagem para ${cityById(o.cityId).name}`, cityId: o.cityId, fixtureId: o.fixtureId, start: o.start, end: o.end, createdAt: s.now,
    members: o.personIds.map((personId) => ({ personId, status: 'convidado' as const, answerAt: s.now + r.int(1, 9) * HOUR })), split: o.split, status: 'aberto',
  };
  v.plans.unshift(plan);
  for (const m of plan.members) {
    const p = s.people.find((x) => x.id === m.personId);
    if (p) pushMsg(s, chatForPerson(s, p.id), 'me', `Bora pra ${cityById(o.cityId).name} (${fmtDate(o.start)} a ${fmtDate(o.end)})? ${o.fixtureId ? 'Tem jogo!' : ''} ✈️🚌`);
  }
  return { ...ok(`Plano criado: ${plan.title}. Os convites foram enviados pelo Resenha.`), id: plan.id };
}

export function cancelPlan(s: GameState, id: string): Res {
  const p = ensureVoyage(s).plans.find((x) => x.id === id);
  if (!p || p.status !== 'aberto') return fail('Plano indisponível.');
  p.status = 'cancelado';
  return ok('Plano cancelado. Reservas feitas continuam valendo (cancele em Viagens).');
}

function acceptPlan(s: GameState, personId: string, plan: TripPlan) {
  const p = s.people.find((x) => x.id === personId);
  if (!p) return { yes: false, reason: 'não está mais por aqui' };
  let c = 0.25 + p.affinity / 130;
  if (p.role === 'parceiro') c += 0.25;
  if (p.clubId === s.character.clubId) c += 0.1;
  if (isFamilyRole(p.role)) c -= 0.05;
  if (p.role === 'rival') c -= 0.2;
  if (p.cityId && p.cityId !== s.character.homeCityId) c -= 0.1;
  if (plan.end - plan.start > 3 * DAY) c -= 0.1;
  c = clamp(c, 0.05, 0.95);
  const r = R(s);
  if (r.chance(c)) return { yes: true, reason: '' };
  return { yes: false, reason: r.pick(['o trabalho não deixa', 'tá sem grana agora', 'já tem compromisso de família', 'não consegue folga', 'tá meio sem tempo']) };
}

export function processPlans(s: GameState) {
  const v = ensureVoyage(s);
  if (v.splits.some((d) => d.status === 'pendente' && d.payAt && d.payAt <= s.now)) processSplits(s);
  for (const plan of v.plans) {
    if (plan.status !== 'aberto') continue;
    for (const m of plan.members) {
      if (m.status !== 'convidado' || m.answerAt > s.now) continue;
      const p = s.people.find((x) => x.id === m.personId);
      const res = acceptPlan(s, m.personId, plan);
      m.status = res.yes ? 'topou' : 'recusou';
      m.reason = res.reason;
      if (p) {
        pushMsg(s, chatForPerson(s, p.id), p.id, res.yes ? 'Bora!! Já separei a data 🙌' : `Putz, não vai dar: ${res.reason}. Na próxima eu vou!`);
        notify(s, res.yes ? `${shortName(p)} topou a viagem` : `${shortName(p)} não vai`, `${plan.title}${res.yes ? '' : ` — ${res.reason}`}`, 'social');
        if (!res.yes) p.affinity = clamp(p.affinity - 1);
      }
    }
    if (plan.end <= s.now) {
      const c = v.cities[plan.cityId];
      const went = !!c && c.last >= plan.start - DAY;
      const crew = plan.members.filter((m) => m.status === 'topou');
      plan.status = went ? 'concluido' : 'cancelado';
      if (went && crew.length) {
        for (const m of crew) {
          const p = s.people.find((x) => x.id === m.personId);
          if (p) { p.affinity = clamp(p.affinity + 8); p.lastContact = s.now; }
        }
        s.needs.happiness = clamp(s.needs.happiness + 8);
        s.needs.stress = clamp(s.needs.stress - 8);
        s.counters['viagens-grupo'] = (s.counters['viagens-grupo'] ?? 0) + 1;
        addXp(s, 60);
        const names = crew.map((m) => shortName(s.people.find((x) => x.id === m.personId)!)).filter(Boolean).slice(0, 3).join(', ');
        recordMemory(s, { key: `grupo:${plan.id}`, category: 'viagem', art: '🚐', title: `Viagem com a galera: ${cityById(plan.cityId).name}`, desc: `${plan.title} com ${names}${crew.length > 3 ? ' e mais gente' : ''}.`, place: cityById(plan.cityId).name, hue: hueOf(s.character.clubId), details: [{ label: 'Plano', value: plan.title }, { label: 'Quem foi', value: names || '—' }, { label: 'Período', value: `${fmtDate(plan.start)} a ${fmtDate(plan.end)}` }] });
        notify(s, 'Viagem em grupo concluída! 🚐', `${plan.title}: a resenha rendeu e a amizade ficou mais forte.`, 'sucesso');
      } else if (!went) {
        for (const m of crew) { const p = s.people.find((x) => x.id === m.personId); if (p) p.affinity = clamp(p.affinity - 4); }
        if (crew.length) notify(s, 'A viagem não saiu 😕', `${plan.title}: você não foi, e a galera ficou chateada.`, 'alerta');
      }
    }
  }
}

/** Divide no Pix o que ainda não foi dividido: hospedagem e passagens do plano. */
export function settlePlan(s: GameState, id: string): Res {
  const v = ensureVoyage(s);
  const plan = v.plans.find((x) => x.id === id);
  if (!plan) return fail('Plano inexistente.');
  const crew = plan.members.filter((m) => m.status === 'topou').map((m) => m.personId);
  if (!crew.length) return fail('Ninguém confirmou ainda.');
  const pr = planProgress(s, plan);
  const done = (plan.splitDone ??= []);
  let total = 0;
  const parts: string[] = [];
  if (pr.stay && !done.includes(pr.stay.id)) { total += pr.stay.total; parts.push(pr.stay.name); done.push(pr.stay.id); }
  for (const b of pr.transport) {
    if (done.includes(b.id) || b.price <= 0 || b.passengers < 2) continue;
    total += b.price;
    parts.push(`${b.option.company}`);
    done.push(b.id);
  }
  if (total <= 0) return fail('Nada novo para dividir (só vale para reservas em que você pagou por mais de uma pessoa).');
  addSplit(s, crew, total, `${plan.title}: ${parts.join(', ')}`);
  return ok(`Racha enviado: ${brl(total)} dividido entre você e ${crew.length} amigo(s).`);
}

// ---------- Rotina diária / passo ----------

export function voyageDaily(s: GameState) {
  const v = ensureVoyage(s);
  const year = yearOf(s.now);
  for (const acc of v.accounts) {
    if (acc.year === year) continue;
    const p = programById(acc.programId)!;
    // a categoria do ano passado vale mais um ano; o contador de trechos zera
    acc.keptTier = p.tiers.reduce((best, t, i) => (acc.segments >= t.segments ? i : best), 0);
    acc.segments = 0;
    acc.year = year;
    notify(s, `${p.name}: novo ano`, `Sua categoria ${p.tiers[acc.keptTier].name} foi mantida. Voe para subir.`, 'info');
  }
  processBags(s);
  processSplits(s);
}

export { LOYALTY_PROGRAMS };
