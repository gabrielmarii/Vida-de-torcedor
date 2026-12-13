// Moradia: alugar, comprar (financiamento), contas fixas, manutenção, mobília e conforto.
// Os sistemas antigos continuam lendo s.housingId (mantido em sincronia com o imóvel atual).

import { cityById } from '../data/cities';
import { COUNTRIES } from '../data/international';
import { housingById } from '../data/lifestyle';
import {
  HOME_ITEMS, DWELLINGS, FURNITURE, HOODS, ISSUES, dwellingDef, furnSlot, hoodById, issueDef,
  type DwellingType, type FurnSlot,
} from '../data/housing';
import { MOVE_CITY_COST, moveCity } from './actions';
import { charge, earn } from './finance';
import { isFamilyRole } from './people';
import { propertiesDaily } from './properties';
import { createRng } from './rng';
import { doTimedAction } from './sim';
import { DAY, dateParts, mk, startOfDay, weekday } from './time';
import type { Bill, GameState } from './types';
import { R, brl, clamp, notify, uid } from './util';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export type DepositMode = 'caucao' | 'fiador' | 'seguro';

export interface Listing {
  id: string;
  mode: 'aluguel' | 'venda';
  type: DwellingType;
  cityId: string;
  hood: string;
  area: number;
  rooms: number;
  /** valor de mercado (venda) */
  price: number;
  rent: number;
  condo: number;
  iptu: number;
  furnished: boolean;
  garage: boolean;
  condition: number;
  age: number;
  commute: number;
  stadium: number;
  safety: number;
  util: number;
}

export interface Dwelling {
  type: DwellingType;
  cityId: string;
  hood: string;
  area: number;
  rooms: number;
  furnished: boolean;
  garage: boolean;
  owned: boolean;
  rent: number;
  condo: number;
  iptu: number;
  util: number;
  price: number;
  condition: number;
  condition0: number;
  indexAtBuy: number;
  commute: number;
  stadium: number;
  safety: number;
  since: number;
  lastAdjust: number;
  contractEnd: number;
  deposit: { mode: DepositMode; amount: number } | null;
}

export interface Mortgage {
  bank: string;
  principal: number;
  balance: number;
  monthly: number;
  /** taxa mensal */
  rate: number;
  rateYear: number;
  remaining: number;
  term: number;
  down: number;
  since: number;
}

export interface HomeIssue {
  id: string;
  kind: string;
  cost: number;
  since: number;
  payer: 'dono' | 'voce';
  /** proprietário já foi chamado: resolve neste dia */
  fixAt?: number;
  grown?: boolean;
}

export interface HomeState {
  dwelling: Dwelling | null;
  mortgage: Mortgage | null;
  furniture: Record<FurnSlot, number>;
  issues: HomeIssue[];
  insured: boolean;
  /** itens comprados para a casa (data/housing HOME_ITEMS) */
  items?: string[];
  /** outros imóveis (engine/properties.ts) */
  extras?: import('./properties').Property[];
  /** índice de preços dos imóveis (1 = início) */
  index: number;
  log: string[];
}

const BANKS = ['Banco Central do Povo', 'Caixa Habitar', 'Banco Lar Doce Lar'];
export const MIN_DOWN = 0.2;
export const CLOSING = 0.035;
export const SELL_FEE = 0.06;
const CONTRACT_MONTHS = 30;
const mkMonths = (t: number, n: number) => { const { y, m, d } = dateParts(t); return mk(y, m + n, Math.min(d, 28), 12); };

// ---------- Estado ----------

const LEGACY_TYPE: Record<string, DwellingType> = { quarto: 'quarto', kitnet: 'kitnet', apto: 'apto2', casa: 'casa' };

export function ensureHome(s: GameState): HomeState {
  if (s.home) return s.home;
  const h: HomeState = { dwelling: null, mortgage: null, furniture: { cama: 0, sala: 0, cozinha: 0, clima: 0, escritorio: 0 }, issues: [], insured: false, index: 1, log: [] };
  s.home = h;
  if (s.housingId !== 'pais') {
    const leg = housingById(s.housingId);
    const type = LEGACY_TYPE[s.housingId] ?? 'kitnet';
    const def = dwellingDef(type);
    const hood = hoodById('residencial');
    h.dwelling = {
      type, cityId: s.character.homeCityId, hood: hood.id, area: Math.round((def.area[0] + def.area[1]) / 2), rooms: def.rooms[0], furnished: false, garage: isHouseType(type),
      owned: false, rent: leg.rent, condo: 0, iptu: 0, util: leg.utilities, price: 0, condition: 78, condition0: 78, indexAtBuy: 1,
      commute: hood.commute, stadium: hood.stadium, safety: hood.safety, since: s.now, lastAdjust: s.now, contractEnd: mkMonths(s.now, 6), deposit: { mode: 'seguro', amount: 0 },
    };
    for (const k of ['cama', 'sala', 'cozinha'] as FurnSlot[]) h.furniture[k] = 1;
  }
  return h;
}

export const hasDwelling = (s: GameState) => !!ensureHome(s).dwelling;
export const livesOwned = (s: GameState) => !!ensureHome(s).dwelling?.owned;
export const hasGarage = (s: GameState) => !!ensureHome(s).dwelling?.garage;

function syncLegacy(s: GameState) {
  const d = ensureHome(s).dwelling;
  s.housingId = d ? dwellingDef(d.type).legacy : 'pais';
}

const monthKey = (t: number) => { const { y, m } = dateParts(t); return `${y}-${m}`; };

function incomeOf(s: GameState): number {
  if (s.job) return s.job.salary;
  const h = s.finance.monthlyIncomeHistory.slice(-3);
  return h.length ? h.reduce((a, x) => a + x.income, 0) / h.length : 0;
}
export const homeIncome = incomeOf;

// ---------- Anúncios ----------

function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

const RENT_TYPES: DwellingType[] = ['quarto', 'republica', 'kitnet', 'kitnet', 'loft', 'apto1', 'apto1', 'apto2', 'apto2', 'cobertura', 'casa', 'casa', 'casacond', 'sobrado', 'chacara'];
const SALE_TYPES: DwellingType[] = ['kitnet', 'loft', 'apto1', 'apto1', 'apto2', 'apto2', 'cobertura', 'casa', 'casa', 'casacond', 'sobrado', 'sobrado', 'chacara'];
const HOUSE_TYPES: DwellingType[] = ['casa', 'casacond', 'sobrado', 'chacara'];
export const isHouseType = (t: DwellingType) => HOUSE_TYPES.includes(t);

/** Cidades onde dá para morar (Brasil). */
export const housingCity = (cityId: string) => cityById(cityId).country === 'Brasil';

/** Anúncios do mês na cidade (determinísticos: não gastam o RNG do jogo). */
export function listingsFor(s: GameState, cityId: string): Listing[] {
  if (!housingCity(cityId)) return [];
  const city = cityById(cityId);
  const key = monthKey(s.now);
  const r = createRng(hash(`${cityId}|${key}|${s.createdAt}`));
  const base = (city.metro ? 7800 : 4300) * COUNTRIES[city.country].costLevel * ensureHome(s).index;
  const big = city.metro ? 1.4 : 1;
  const out: Listing[] = [];
  const mk1 = (mode: 'aluguel' | 'venda', type: DwellingType, i: number) => {
    const def = dwellingDef(type);
    const hood = HOODS[Math.floor(r.next() * HOODS.length)];
    const area = r.int(def.area[0], def.area[1]);
    const condition = r.int(55, 98);
    const m2 = base * (0.92 + r.next() * 0.2);
    const value = Math.round((area * m2 * def.priceFactor * hood.priceFactor * (0.85 + 0.15 * condition / 100)) / 1000) * 1000;
    const furnished = mode === 'aluguel' && def.furnishable && r.chance(0.45);
    const garage = isHouseType(type) ? true : (type === 'apto1' || type === 'apto2' || type === 'loft' || type === 'cobertura') && r.chance(type === 'cobertura' ? 0.95 : 0.45);
    const gated = type === 'casacond' || ((type === 'casa' || type === 'sobrado') && hood.id === 'nobre');
    const condo = type === 'quarto' || type === 'republica' || type === 'chacara' ? 0 : isHouseType(type) ? (gated ? 380 : 0) : Math.round((area * 8 + 60 + (garage ? 60 : 0)) * (city.metro ? 1.35 : 1));
    const iptu = type === 'quarto' || type === 'republica' ? 0 : Math.round((value * 0.005) / 12);
    const rent = Math.round(((value * 0.0075 + (type === 'quarto' || type === 'republica' ? 150 : 0)) * (furnished ? 1.18 : 1)) / 10) * 10;
    out.push({
      id: `${key}|${cityId}|${mode}${i}`, mode, type, cityId, hood: hood.id, area, rooms: r.int(def.rooms[0], def.rooms[1]),
      price: value, rent, condo, iptu, furnished, garage, condition, age: r.int(1, 40),
      commute: Math.round((hood.commute + r.int(-5, 8)) * big), stadium: Math.round((hood.stadium + r.int(-4, 8)) * big),
      safety: clamp(hood.safety + r.int(-8, 8)), util: clamp(area / 55, 0.5, 1.8),
    });
  };
  RENT_TYPES.forEach((t, i) => mk1('aluguel', t, i));
  SALE_TYPES.forEach((t, i) => mk1('venda', t, i));
  return out;
}

export function findListing(s: GameState, id: string): Listing | undefined {
  const [, cityId] = id.split('|');
  return listingsFor(s, cityId).find((l) => l.id === id);
}

// ---------- Valor, conforto e efeitos ----------

export function homeValue(s: GameState): number {
  const h = ensureHome(s);
  const d = h.dwelling;
  if (!d || !d.owned) return 0;
  const f = (c: number) => 0.85 + 0.15 * c / 100;
  return Math.round((d.price * (h.index / d.indexAtBuy) * f(d.condition) / f(d.condition0)) / 100) * 100;
}

export function effFurn(s: GameState, slot: FurnSlot): number {
  const h = ensureHome(s);
  const base = h.furniture[slot];
  const provided = h.dwelling?.furnished && (slot === 'cama' || slot === 'sala' || slot === 'cozinha') ? 1 : 0;
  return Math.max(base, provided);
}

/** Soma de um efeito dos itens da casa, limitada. */
export function itemSum(s: GameState, key: 'comfort' | 'happy' | 'calm' | 'safety', cap: number): number {
  const own = ensureHome(s).items ?? [];
  let n = 0;
  for (const id of own) { const it = HOME_ITEMS.find((x) => x.id === id); if (it) n += (it[key] as number | undefined) ?? 0; }
  return Math.min(cap, n);
}
export const hasItem = (s: GameState, id: string) => (ensureHome(s).items ?? []).includes(id);
export const itemEnergy = (s: GameState) => Math.max(0.3, 1 + (ensureHome(s).items ?? []).reduce((a, id) => a + (HOME_ITEMS.find((x) => x.id === id)?.energy ?? 0), 0));

export function comfort(s: GameState): number {
  const h = ensureHome(s);
  const d = h.dwelling;
  if (!d) return 60; // casa dos pais
  const typeScore = (dwellingDef(d.type).rest / 8) * 100;
  const maxSum = FURNITURE.reduce((a, f) => a + f.levels.length - 1, 0);
  const sum = FURNITURE.reduce((a, f) => a + effFurn(s, f.id), 0);
  const issues = Math.min(30, h.issues.reduce((a, i) => a + issueDef(i.kind).comfort, 0));
  return Math.round(clamp(0.3 * typeScore + 0.4 * (sum / maxSum) * 100 + 0.3 * d.condition - issues + itemSum(s, 'comfort', 25)));
}

export const comfortLabel = (c: number) => (c >= 80 ? 'Aconchego total' : c >= 60 ? 'Confortável' : c >= 40 ? 'Dá para viver' : 'Casa precisando de carinho');

/** Substitui housingById().rest no sono. */
export function homeRest(s: GameState): number {
  const d = ensureHome(s).dwelling;
  if (!d) return housingById('pais').rest;
  const c = comfort(s);
  return clamp((c / 100) * 8 + (effFurn(s, 'cama') - 1) * 0.8 + (effFurn(s, 'clima') === 2 ? 0.8 : 0), 0, 10);
}

/** Substitui housingById().happiness no humor-base. */
export function homeHappy(s: GameState): number {
  const d = ensureHome(s).dwelling;
  if (!d) return housingById('pais').happiness;
  return dwellingDef(d.type).happiness + (comfort(s) - 60) / 10 + (Math.min(100, d.safety + itemSum(s, 'safety', 28)) - 60) / 20 + itemSum(s, 'happy', 6) + (effFurn(s, 'sala') >= 2 ? 1 : 0);
}

/** Geladeira melhor = comida dura mais. */
export function fridgeFactor(s: GameState): number {
  return [1, 1.25, 1.4][effFurn(s, 'cozinha')] ?? 1;
}

// ---------- Contas ----------

export function housingBills(s: GameState): Omit<Bill, 'id' | 'due' | 'paid' | 'overdueDays' | 'fine'>[] | null {
  const h = ensureHome(s);
  const d = h.dwelling;
  if (!d) return null;
  const def = dwellingDef(d.type);
  const r = R(s);
  const family = 1 + (s.relationship.status === 'casado' ? 1 : 0) + s.people.filter((p) => p.role === 'filho').length;
  const list: Omit<Bill, 'id' | 'due' | 'paid' | 'overdueDays' | 'fine'>[] = [];
  if (!d.owned && d.rent > 0) list.push({ kind: 'aluguel', name: `Aluguel — ${def.name}`, amount: d.rent });
  if (h.mortgage) list.push({ kind: 'financiamento', name: `Financiamento — ${def.name} (${h.mortgage.term - h.mortgage.remaining + 1}/${h.mortgage.term})`, amount: h.mortgage.monthly });
  if (d.condo > 0) list.push({ kind: 'condominio', name: 'Condomínio', amount: d.condo });
  if (d.iptu > 0) list.push({ kind: 'iptu', name: 'IPTU (rateio mensal)', amount: d.iptu });
  const clima = effFurn(s, 'clima');
  list.push({ kind: 'agua', name: 'Água e esgoto', amount: Math.round((45 + 20 * family) * d.util) });
  list.push({ kind: 'energia', name: 'Energia elétrica', amount: Math.round((110 + 35 * family) * d.util * itemEnergy(s) * (clima === 2 ? 1.3 : clima === 1 ? 1.05 : 1) * (0.85 + r.next() * 0.35)) });
  list.push({ kind: 'internet', name: 'Internet fibra', amount: 109.9 });
  if (h.insured) list.push({ kind: 'seguro', name: 'Seguro residencial', amount: d.owned ? 89 : 39 });
  return list;
}

/** Estimativa do que a moradia atual custa por mês (sem sorteio). */
export function monthlyHousingCost(s: GameState): number {
  const h = ensureHome(s);
  const d = h.dwelling;
  if (!d) return Math.round(520 * 0.4 + 30);
  const family = 1 + (s.relationship.status === 'casado' ? 1 : 0) + s.people.filter((p) => p.role === 'filho').length;
  return Math.round((d.owned ? 0 : d.rent) + (h.mortgage?.monthly ?? 0) + d.condo + d.iptu + (45 + 20 * family) * d.util + (110 + 35 * family) * d.util + 110 + (h.insured ? (d.owned ? 89 : 39) : 0));
}

export function estimateListingCost(s: GameState, l: Listing, monthly: number): number {
  const family = 1 + (s.relationship.status === 'casado' ? 1 : 0) + s.people.filter((p) => p.role === 'filho').length;
  return Math.round(monthly + l.condo + l.iptu + (45 + 20 * family) * l.util + (110 + 35 * family) * l.util + 110);
}

// ---------- Financiamento ----------

export function mortgageRateYear(s: GameState): number {
  const sc = s.finance.creditScore;
  return sc >= 750 ? 9.7 : sc >= 650 ? 10.5 : sc >= 550 ? 11.4 : 12.5;
}
export const monthlyRate = (yearPct: number) => Math.pow(1 + yearPct / 100, 1 / 12) - 1;
export function pmt(principal: number, rate: number, months: number) {
  if (principal <= 0) return 0;
  return Math.round(((principal * rate) / (1 - Math.pow(1 + rate, -months))) * 100) / 100;
}

export interface BuyQuote { down: number; financed: number; monthly: number; closing: number; rateYear: number; months: number; incomeOk: boolean; minDown: number; total: number }

export function buyQuote(s: GameState, l: Listing, down: number, months: number): BuyQuote {
  const minDown = Math.ceil(l.price * MIN_DOWN);
  const d = clamp(down, minDown, l.price);
  const financed = l.price - d;
  const rateYear = mortgageRateYear(s);
  const monthly = financed > 0 ? pmt(financed, monthlyRate(rateYear), months) : 0;
  const closing = Math.round(l.price * CLOSING);
  const inc = incomeOf(s);
  const load = monthly + (s.finance.loans.reduce((a, x) => a + x.monthly, 0));
  return { down: d, financed, monthly, closing, rateYear, months, incomeOk: financed <= 0 || load <= inc * 0.35, minDown, total: d + closing };
}

/** Chamado quando a parcela do financiamento é paga. */
export function mortgagePaid(s: GameState) {
  const m = ensureHome(s).mortgage;
  if (!m) return;
  const interest = m.balance * m.rate;
  m.balance = Math.max(0, m.balance - (m.monthly - interest));
  m.remaining -= 1;
  if (m.remaining <= 0 || m.balance < 1) clearMortgage(s, 'quitado');
}

function clearMortgage(s: GameState, why: 'quitado') {
  const h = ensureHome(s);
  if (!h.mortgage) return;
  h.mortgage = null;
  h.log.unshift(`${why === 'quitado' ? 'Financiamento quitado' : ''}`);
  notify(s, 'Casa quitada! 🔑🎉', 'Você terminou de pagar o financiamento. O imóvel é 100% seu.', 'dinheiro');
}

export function payMortgageExtra(s: GameState, amount: number | 'all'): Res {
  const h = ensureHome(s);
  const m = h.mortgage;
  if (!m) return fail('Você não tem financiamento.');
  const pay = amount === 'all' ? Math.round(m.balance * 100) / 100 : Math.min(Math.round(amount * 100) / 100, m.balance);
  if (pay <= 0) return fail('Informe um valor.');
  const res = charge(s, pay, 'moradia', amount === 'all' ? 'Quitação do financiamento' : 'Amortização do financiamento');
  if (!res.ok) return fail(res.error!);
  m.balance = Math.round((m.balance - pay) * 100) / 100;
  s.finance.creditScore = clamp(s.finance.creditScore + 8, 0, 1000);
  if (m.balance < 1) { clearMortgage(s, 'quitado'); return ok(`Financiamento quitado com ${brl(pay)}.`); }
  const x = (m.balance * m.rate) / m.monthly;
  m.remaining = Math.max(1, Math.ceil(-Math.log(1 - Math.min(x, 0.99)) / Math.log(1 + m.rate)));
  return ok(`Amortizou ${brl(pay)}. Faltam ${m.remaining} parcelas.`);
}

// ---------- Entrada e saída de imóveis ----------

interface LeaveInfo { fine: number; refund: number; proceeds: number; debt: number; note: string[] }

function leaveInfo(s: GameState): LeaveInfo {
  const h = ensureHome(s);
  const d = h.dwelling;
  const info: LeaveInfo = { fine: 0, refund: 0, proceeds: 0, debt: 0, note: [] };
  if (!d) return info;
  if (d.owned) {
    const gross = homeValue(s);
    const fees = Math.round(gross * SELL_FEE);
    info.proceeds = gross - fees;
    info.debt = h.mortgage?.balance ?? 0;
    info.note.push(`Venda do imóvel: ${brl(gross)} − comissão/taxas ${brl(fees)}${info.debt ? ` − saldo devedor ${brl(info.debt)}` : ''}.`);
  } else {
    if (s.now < d.contractEnd && d.rent > 0) {
      const left = Math.max(0, (d.contractEnd - s.now) / (CONTRACT_MONTHS * 30 * DAY));
      info.fine = Math.round(d.rent * 3 * left);
      if (info.fine > 0) info.note.push(`Multa por quebra de contrato: ${brl(info.fine)} (proporcional ao tempo que falta).`);
    }
    if (d.deposit && d.deposit.mode === 'caucao' && d.deposit.amount > 0) {
      const cut = d.condition < 70 ? Math.min(0.6, (70 - d.condition) / 100) : 0;
      info.refund = Math.round(d.deposit.amount * (1 - cut));
      info.note.push(`Caução devolvida: ${brl(info.refund)}${cut ? ` (descontado ${Math.round(cut * 100)}% pelo estado do imóvel)` : ''}.`);
    }
  }
  return info;
}

export const moveOutPreview = (s: GameState) => leaveInfo(s);

function applyLeave(s: GameState, info: LeaveInfo) {
  const h = ensureHome(s);
  if (info.fine > 0) charge(s, info.fine, 'moradia', 'Multa de rescisão do aluguel');
  if (info.refund > 0) earn(s, info.refund, 'moradia', 'Caução devolvida');
  if (h.dwelling?.owned) {
    const net = info.proceeds - info.debt;
    if (net >= 0) earn(s, net, 'moradia', 'Venda do imóvel');
    else charge(s, -net, 'moradia', 'Venda do imóvel (saldo devedor)');
    h.mortgage = null;
  }
  h.dwelling = null;
  h.issues = [];
}

/** Dinheiro líquido necessário na hora para sair da casa atual. */
const netLeave = (i: LeaveInfo) => i.fine - i.refund - (i.proceeds - i.debt);

export function movePrecheck(s: GameState, cityId: string): string | null {
  if (!housingCity(cityId)) return 'Só dá para morar em cidades do Brasil.';
  if (s.location.transit) return 'Termine a viagem antes de fazer a mudança.';
  if (s.location.cityId !== s.character.homeCityId) return 'Volte para casa antes de fazer a mudança.';
  if (cityId !== s.character.homeCityId && s.bookings.some((b) => b.status === 'confirmada' || b.status === 'em-andamento')) return 'Cancele ou conclua suas viagens compradas antes de se mudar de cidade.';
  return null;
}

function relocate(s: GameState, cityId: string): Res | null {
  if (cityId !== s.character.homeCityId) return moveCity(s, cityId);
  return null;
}

export const moveCost = (s: GameState, cityId: string) => (cityId === s.character.homeCityId ? 800 : MOVE_CITY_COST);

function settle(s: GameState, d: Dwelling, cityId: string) {
  const h = ensureHome(s);
  h.dwelling = d;
  h.issues = [];
  syncLegacy(s);
  s.needs.stress = clamp(s.needs.stress + 8);
  void cityId;
}

export function guarantorAvailable(s: GameState) {
  return s.finance.creditScore >= 500 && s.people.some((p) => isFamilyRole(p.role) && p.affinity >= 40);
}

export interface RentQuote { deposit: number; fee: number; move: number; leave: LeaveInfo; total: number; incomeNeeded: number; incomeOk: boolean; reason?: string }

export function rentQuote(s: GameState, l: Listing, mode: DepositMode): RentQuote {
  const deposit = mode === 'caucao' ? l.rent * 3 : mode === 'seguro' ? l.rent : 0;
  const fee = 150;
  const move = moveCost(s, l.cityId);
  const leave = leaveInfo(s);
  const incomeNeeded = l.rent * (mode === 'fiador' ? 2 : 3);
  const incomeOk = incomeOf(s) >= incomeNeeded;
  let reason: string | undefined;
  if (!incomeOk) reason = `Renda comprovada de ${brl(incomeOf(s))}: a imobiliária exige ${brl(incomeNeeded)}${mode === 'fiador' ? '' : ' (ou use um fiador)'}.`;
  else if (mode === 'fiador' && !guarantorAvailable(s)) reason = 'Fiador precisa de um parente próximo (afinidade ≥ 40) e score ≥ 500.';
  else if (s.finance.creditScore < 400) reason = 'Score baixo: o nome está sujo na praça.';
  return { deposit, fee, move, leave, total: deposit + fee + move + Math.max(0, netLeave(leave)), incomeNeeded, incomeOk, reason };
}

export function rentHome(s: GameState, listingId: string, mode: DepositMode): Res {
  const l = findListing(s, listingId);
  if (!l || l.mode !== 'aluguel') return fail('Esse anúncio saiu do ar.');
  const pre = movePrecheck(s, l.cityId);
  if (pre) return fail(pre);
  const q = rentQuote(s, l, mode);
  if (q.reason) return fail(q.reason);
  if (s.finance.balance < q.total) return fail(`Saldo insuficiente: o contrato exige ${brl(q.total)} agora (caução/seguro, vistoria, mudança${q.leave.fine ? ' e multa' : ''}).`);
  applyLeave(s, q.leave);
  const mv = relocate(s, l.cityId);
  if (mv && !mv.ok) return fail(mv.msg);
  if (mv) { /* moveCity já cobrou e ocupou a agenda */ } else charge(s, q.move, 'moradia', `Mudança para ${dwellingDef(l.type).name}`);
  if (q.deposit > 0) charge(s, q.deposit, 'moradia', mode === 'caucao' ? 'Caução do aluguel (3 meses)' : 'Seguro-fiança (taxa)');
  charge(s, q.fee, 'moradia', 'Vistoria e taxa de contrato');
  const h = ensureHome(s);
  settle(s, {
    type: l.type, cityId: l.cityId, hood: l.hood, area: l.area, rooms: l.rooms, furnished: l.furnished, garage: l.garage, owned: false,
    rent: l.rent, condo: l.condo, iptu: l.iptu, util: l.util, price: 0, condition: l.condition, condition0: l.condition, indexAtBuy: h.index,
    commute: l.commute, stadium: l.stadium, safety: l.safety, since: s.now, lastAdjust: s.now, contractEnd: mkMonths(s.now, CONTRACT_MONTHS),
    deposit: { mode, amount: mode === 'caucao' ? q.deposit : 0 },
  }, l.cityId);
  if (!mv) doTimedAction(s, 'mudanca', 'Fazendo mudança', 6 * 60);
  s.counters['moradia-mudancas'] = (s.counters['moradia-mudancas'] ?? 0) + 1;
  return ok(`Contrato assinado: ${dwellingDef(l.type).name} em ${cityById(l.cityId).name}. Aluguel de ${brl(l.rent)}/mês a partir da próxima fatura.`);
}

export function rentPreviewForBuy(s: GameState) { return leaveInfo(s); }

export function buyHome(s: GameState, listingId: string, down: number, months: number): Res {
  const l = findListing(s, listingId);
  if (!l || l.mode !== 'venda') return fail('Esse anúncio saiu do ar.');
  const pre = movePrecheck(s, l.cityId);
  if (pre) return fail(pre);
  if (![120, 180, 240, 300, 360, 420].includes(months)) months = 240;
  const q = buyQuote(s, l, down, months);
  if (q.financed > 0) {
    if (s.finance.creditScore < 500) return fail('Banco recusou: score abaixo de 500. Limpe o nome e tente de novo.');
    if (!q.incomeOk) return fail(`Banco recusou: a parcela de ${brl(q.monthly)} (com outras dívidas) passa de 35% da renda de ${brl(incomeOf(s))}. Aumente a entrada ou o prazo.`);
  }
  const leave = leaveInfo(s);
  const move = moveCost(s, l.cityId);
  const need = q.total + move + Math.max(0, netLeave(leave));
  if (s.finance.balance < need) return fail(`Saldo insuficiente: entrada ${brl(q.down)} + ITBI/cartório ${brl(q.closing)} + mudança ${brl(move)}${leave.fine ? ` + multa ${brl(leave.fine)}` : ''} = ${brl(need)}.`);
  applyLeave(s, leave);
  const mv = relocate(s, l.cityId);
  if (mv && !mv.ok) return fail(mv.msg);
  if (!mv) charge(s, move, 'moradia', `Mudança para ${dwellingDef(l.type).name}`);
  charge(s, q.down, 'moradia', `Entrada — ${dwellingDef(l.type).name}`);
  charge(s, q.closing, 'moradia', 'ITBI, escritura e cartório');
  const h = ensureHome(s);
  if (q.financed > 0) {
    const rate = monthlyRate(q.rateYear);
    h.mortgage = { bank: BANKS[hash(l.id) % BANKS.length], principal: q.financed, balance: q.financed, monthly: q.monthly, rate, rateYear: q.rateYear, remaining: months, term: months, down: q.down, since: s.now };
  } else h.mortgage = null;
  settle(s, {
    type: l.type, cityId: l.cityId, hood: l.hood, area: l.area, rooms: l.rooms, furnished: false, garage: l.garage, owned: true,
    rent: 0, condo: l.condo, iptu: l.iptu, util: l.util, price: l.price, condition: l.condition, condition0: l.condition, indexAtBuy: h.index,
    commute: l.commute, stadium: l.stadium, safety: l.safety, since: s.now, lastAdjust: s.now, contractEnd: s.now, deposit: null,
  }, l.cityId);
  if (!mv) doTimedAction(s, 'mudanca', 'Fazendo mudança', 6 * 60);
  s.counters['moradia-mudancas'] = (s.counters['moradia-mudancas'] ?? 0) + 1;
  s.needs.happiness = clamp(s.needs.happiness + 15);
  notify(s, 'Casa própria! 🏠🔑', `Você comprou ${dwellingDef(l.type).name} em ${cityById(l.cityId).name}${q.financed > 0 ? `, financiado em ${months}x de ${brl(q.monthly)}` : ' à vista'}.`, 'sucesso');
  return ok(`Imóvel comprado${q.financed > 0 ? `: parcelas de ${brl(q.monthly)} (${q.rateYear}% a.a.)` : ' à vista'}.`);
}

export function sellHome(s: GameState): Res {
  const h = ensureHome(s);
  if (!h.dwelling?.owned) return fail('Você não tem imóvel próprio.');
  const info = leaveInfo(s);
  const net = info.proceeds - info.debt;
  if (net < 0 && s.finance.balance < -net) return fail(`Saldo devedor maior que a venda: faltam ${brl(-net - s.finance.balance)}.`);
  applyLeave(s, info);
  s.housingId = 'pais';
  s.needs.stress = clamp(s.needs.stress + 6);
  return ok(`Imóvel vendido: ${net >= 0 ? `sobraram ${brl(net)}` : `você cobriu ${brl(-net)} do saldo devedor`}. Você voltou para a casa dos pais até achar outro lugar.`);
}

export function leaveRented(s: GameState): Res {
  const h = ensureHome(s);
  const d = h.dwelling;
  if (!d) return fail('Você já mora com os pais.');
  if (d.owned) return fail('Para sair do imóvel próprio, venda.');
  return backToParents(s);
}

/** Volta a morar com os pais (Itapetininga é a casa padrão). */
export function backToParents(s: GameState, cityId = 'itapetininga'): Res {
  const h = ensureHome(s);
  const pre = movePrecheck(s, cityId);
  if (pre) return fail(pre);
  const leave = leaveInfo(s);
  const move = moveCost(s, cityId);
  if (h.dwelling?.owned) return fail('Venda o imóvel antes de voltar para a casa dos pais.');
  const need = move + Math.max(0, netLeave(leave));
  if (s.finance.balance < need) return fail(`Saldo insuficiente: mudança${leave.fine ? ' e multa' : ''} somam ${brl(need)}.`);
  applyLeave(s, leave);
  const mv = relocate(s, cityId);
  if (mv && !mv.ok) return fail(mv.msg);
  if (!mv) { charge(s, move, 'moradia', 'Mudança para a casa dos pais'); doTimedAction(s, 'mudanca', 'Fazendo mudança', 6 * 60); }
  s.housingId = 'pais';
  s.needs.stress = clamp(s.needs.stress + 4);
  return ok('Você voltou para a casa dos pais. Sem aluguel, mas com menos privacidade.');
}

/** Despejo por falta de pagamento (chamado por finance.dailyBills). */
export function housingEvicted(s: GameState) {
  const h = ensureHome(s);
  h.dwelling = null;
  h.mortgage = null;
  h.issues = [];
  s.housingId = 'pais';
}

/** Banco retoma o imóvel financiado em atraso (120 dias). */
export function housingRepossessed(s: GameState) {
  const h = ensureHome(s);
  if (!h.mortgage) return;
  notify(s, 'Imóvel retomado pelo banco 😣', `O financiamento ficou 120 dias em atraso. O banco retomou o imóvel (e a entrada de ${brl(h.mortgage.down)} foi perdida). Você voltou a morar com os pais.`, 'perigo');
  s.finance.creditScore = clamp(s.finance.creditScore - 220, 0, 1000);
  s.needs.happiness = clamp(s.needs.happiness - 30);
  housingEvicted(s);
}

// ---------- Mobília e seguro ----------

export function furnCost(s: GameState, slot: FurnSlot, level: number) {
  const def = furnSlot(slot);
  const cur = ensureHome(s).furniture[slot];
  return Math.max(0, def.levels[level].price - Math.round(def.levels[cur].price * 0.35));
}

export function buyFurniture(s: GameState, slot: FurnSlot, level: number, installments = 1): Res {
  const h = ensureHome(s);
  const def = furnSlot(slot);
  if (!def.levels[level]) return fail('Item inválido.');
  if (!h.dwelling) return fail('Na casa dos pais a mobília já é da família. Alugue ou compre um lugar para montar o seu.');
  if (level <= h.furniture[slot]) return fail('Você já tem esse nível ou melhor.');
  const cost = furnCost(s, slot, level);
  const res = charge(s, cost, 'compras', `${def.name}: ${def.levels[level].name}`, installments > 1 ? { type: 'credito', installments } : { type: 'saldo' });
  if (!res.ok) return fail(res.error!);
  h.furniture[slot] = level;
  s.needs.happiness = clamp(s.needs.happiness + 3);
  return ok(`${def.emoji} ${def.levels[level].name} instalado${installments > 1 ? ` (${installments}x no cartão)` : ''}. Conforto agora ${comfort(s)}.`);
}

export function toggleInsurance(s: GameState): Res {
  const h = ensureHome(s);
  if (!h.dwelling) return fail('Sem imóvel próprio ou alugado não há o que segurar.');
  h.insured = !h.insured;
  return ok(h.insured ? `Seguro residencial contratado: ${brl(h.dwelling.owned ? 89 : 39)}/mês, cobre 70% de sinistros (elétrica, telhado, alagamento, furto).` : 'Seguro cancelado.');
}

// ---------- Manutenção ----------

export function issueCost(s: GameState, i: HomeIssue) {
  const ins = ensureHome(s).insured && issueDef(i.kind).claim;
  return Math.round(i.cost * (ins ? 0.3 : 1));
}

export function fixIssue(s: GameState, id: string): Res {
  const h = ensureHome(s);
  const i = h.issues.find((x) => x.id === id);
  if (!i) return fail('Problema não encontrado.');
  if (i.payer === 'dono') return fail('Esse conserto é do proprietário: chame-o.');
  const cost = issueCost(s, i);
  const res = charge(s, cost, 'moradia', `Conserto: ${issueDef(i.kind).title}`);
  if (!res.ok) return fail(res.error!);
  h.issues = h.issues.filter((x) => x.id !== id);
  if (h.dwelling) h.dwelling.condition = clamp(h.dwelling.condition + 2);
  s.needs.stress = clamp(s.needs.stress - 3);
  return ok(`${issueDef(i.kind).emoji} Resolvido por ${brl(cost)}${cost < i.cost ? ' (seguro cobriu o resto)' : ''}.`);
}

export function callLandlord(s: GameState, id: string): Res {
  const h = ensureHome(s);
  const i = h.issues.find((x) => x.id === id);
  if (!i || i.payer !== 'dono') return fail('Esse conserto não é do proprietário.');
  if (i.fixAt) return fail('O proprietário já foi avisado.');
  i.fixAt = s.now + R(s).int(2, 9) * DAY;
  return ok('Proprietário avisado. Ele promete mandar alguém nos próximos dias.');
}

export function renovateCost(s: GameState) {
  const d = ensureHome(s).dwelling;
  return d ? Math.round(d.area * 650) : 0;
}

export function renovate(s: GameState): Res {
  const h = ensureHome(s);
  const d = h.dwelling;
  if (!d?.owned) return fail('Reforma só no imóvel próprio.');
  if (d.condition >= 92) return fail('A casa já está ótima.');
  const cost = renovateCost(s);
  const res = charge(s, cost, 'moradia', 'Reforma e pintura');
  if (!res.ok) return fail(res.error!);
  d.condition = clamp(d.condition + 25, 0, 100);
  h.issues = h.issues.filter((i) => i.payer === 'dono');
  s.needs.happiness = clamp(s.needs.happiness + 6);
  s.needs.stress = clamp(s.needs.stress + 4);
  return ok(`Reforma feita (${brl(cost)}). Estado do imóvel: ${Math.round(d.condition)}/100; o valor de venda sobe.`);
}

// ---------- Ciclo diário ----------

function spawnIssue(s: GameState) {
  const h = ensureHome(s);
  const d = h.dwelling!;
  const r = R(s);
  const owned = new Set(h.items ?? []);
  const pool = ISSUES.filter((i) => !(HOME_ITEMS.some((it) => owned.has(it.id) && it.prevents === i.id)) && (i.id === 'furto' ? d.safety < 75 : true) && (i.id === 'alagamento' ? isHouseType(d.type) : true) && (i.id === 'telhado' ? isHouseType(d.type) : true));
  const def = r.pick(pool);
  if (h.issues.some((i) => i.kind === def.id)) return;
  const cost = Math.round(r.int(def.cost[0], def.cost[1]) / 10) * 10;
  const payer: HomeIssue['payer'] = !d.owned && def.structural ? 'dono' : 'voce';
  h.issues.push({ id: uid(s, 'hi'), kind: def.id, cost, since: s.now, payer });
  notify(s, `${def.emoji} ${def.title}`, payer === 'dono' ? 'Esse reparo é do proprietário: avise na aba Moradia.' : `Conserto estimado em ${brl(issueCost(s, h.issues[h.issues.length - 1]))}. Veja na aba Moradia.`, 'alerta');
}

export function housingDaily(s: GameState) {
  const h = ensureHome(s);
  const { d: dom } = dateParts(s.now);
  const d = h.dwelling;
  if (dom === 1) {
    const drift = R(s).normal(0.004, 0.006);
    h.index = Math.max(0.6, Math.round(h.index * (1 + drift) * 10000) / 10000);
  }
  propertiesDaily(s);
  if (!d) return;
  // reajuste anual do aluguel e dos encargos
  if (!d.owned && s.now - d.lastAdjust >= 365 * DAY) {
    const pct = 0.04 + R(s).next() * 0.04;
    d.rent = Math.round(d.rent * (1 + pct));
    d.condo = Math.round(d.condo * 1.04);
    d.iptu = Math.round(d.iptu * 1.04);
    d.lastAdjust = s.now;
    notify(s, 'Reajuste do aluguel 📈', `Seu aluguel subiu ${(pct * 100).toFixed(1)}% e agora é ${brl(d.rent)}/mês.`, 'alerta');
  } else if (d.owned && s.now - d.lastAdjust >= 365 * DAY) {
    d.condo = Math.round(d.condo * 1.04);
    d.iptu = Math.round(d.iptu * 1.04);
    d.lastAdjust = s.now;
  }
  // desgaste e problemas
  d.condition = clamp(d.condition - (d.owned ? 0.04 : 0.02), 0, 100);
  if (R(s).chance(0.01 + ((100 - d.condition) / 100) * 0.025)) spawnIssue(s);
  for (const i of [...h.issues]) {
    if (i.fixAt && s.now >= i.fixAt) {
      h.issues = h.issues.filter((x) => x.id !== i.id);
      d.condition = clamp(d.condition + 2);
      notify(s, 'Proprietário resolveu ✅', `${issueDef(i.kind).title}: reparo feito sem custo para você.`, 'info');
      continue;
    }
    const age = (s.now - i.since) / DAY;
    if (age >= 20 && !i.grown) { i.grown = true; i.cost = Math.round(i.cost * 1.4); notify(s, 'Problema piorou 😬', `${issueDef(i.kind).title} ficou sem conserto e o orçamento subiu.`, 'alerta'); }
    if (age > 10) d.condition = clamp(d.condition - 0.15, 0, 100);
  }
  // deslocamento até o trabalho e cantinho de trabalho
  const yesterday = startOfDay(s.now) - DAY;
  if (s.job && s.job.days.includes(weekday(yesterday)) && s.location.cityId === s.character.homeCityId) {
    const k = s.car ? 0.7 : 1;
    s.needs.energy = clamp(s.needs.energy - ((d.commute * 2) / 15) * k);
    s.needs.stress = clamp(s.needs.stress + (d.commute / 20) * k - effFurn(s, 'escritorio') * 0.6);
  }
  if (itemSum(s, 'calm', 1.2) > 0) s.needs.stress = clamp(s.needs.stress - itemSum(s, 'calm', 1.2));
}

// ---------- Texto auxiliar ----------

export const hoodName = (id: string) => hoodById(id).name;
export const DWELLING_TYPES = DWELLINGS;
