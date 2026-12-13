// Garagem: carro próprio de verdade. Modelos reais com preços simulados,
// tabela (FIPE do jogo) que desvaloriza com idade, km e estado, compra à vista
// ou financiada (0 km com espera de entrega, usado de loja ou de particular),
// troca do usado, venda para loja ou por anúncio.
// Impostos, seguro e multas ficam em carCosts.ts; uso, combustível e oficina em carUse.ts.

import { CAR_COLORS, CAR_MODELS, LEGACY_CAR, carModel, type CarModel } from '../data/cars';
import { cityById } from '../data/cities';
import { newCarTaxes, usedCarTaxes } from './carCosts';
import { canPay, charge, earn } from './finance';
import { createRng, hashSeed } from './rng';
import { DAY, dateParts, fmtDate, mk } from './time';
import type { Car, GameState } from './types';
import type { PayMethod } from './finance';
import { R, brl, clamp, notify, uid } from './util';

const YEAR = 365 * DAY;

export type DriveStyle = 'calmo' | 'normal' | 'apressado';
export type FuelPref = 'auto' | 'gasolina' | 'etanol';

export interface CarFine {
  id: string;
  infractionId: string;
  desc: string;
  level: string;
  value: number;
  points: number;
  suspends?: boolean;
  /** quando a infração aconteceu */
  at: number;
  cityId: string;
  plate: string;
  /** a notificação só chega alguns dias depois */
  notifiedAt: number;
  due: number;
  status: 'a-caminho' | 'aberta' | 'recurso' | 'paga' | 'cancelada';
  appealUntil?: number;
  /** recurso negado: perde o desconto de 40% (fica 20%) */
  appealDenied?: boolean;
  paidValue?: number;
  /** pontos já zerados por uma suspensão */
  cleared?: boolean;
}

export interface CarLoan {
  id: string;
  plate: string;
  bank: string;
  principal: number;
  monthly: number;
  months: number;
  remaining: number;
  rate: number;
  nextDue: number;
  /** parcelas em atraso seguidas */
  late: number;
}

export interface CarPolicy {
  insurerId: string;
  coverage: import('../data/cars').Coverage;
  premium: number;
  franquia: number;
  start: number;
  end: number;
  plate: string;
  payMode: 'mensal' | 'avista';
  /** contas mensais do seguro (ids em finance.bills) */
  billIds: string[];
  claims: number;
  autoRenew: boolean;
}

export interface CarOrder {
  modelId: string;
  color: string;
  price: number;
  orderedAt: number;
  deliveryAt: number;
  dealer: string;
  /** carro atual que entra na troca na hora da entrega */
  tradeIn: number;
  loan?: Omit<CarLoan, 'id' | 'plate' | 'nextDue' | 'late' | 'remaining'>;
}

export interface SaleAd { price: number; since: number; views: number; offers: number }

export interface GarageLog { t: number; text: string; cost?: number }

export interface GarageState {
  /** cidade onde o carro está estacionado */
  cityId: string;
  fines: CarFine[];
  /** CNH suspensa até (e precisa do curso de reciclagem para voltar) */
  suspendedUntil?: number;
  needsCourse?: boolean;
  loan: CarLoan | null;
  policy: CarPolicy | null;
  /** classe de bônus do seguro (0-10): cada ano sem sinistro dá desconto */
  bonus: number;
  style: DriveStyle;
  /** ir ao trabalho de carro (senão, bilhete de transporte) */
  commute: boolean;
  fuelPref: FuelPref;
  /** tag de pedágio contratada */
  tag: string | null;
  ipvaMode: 'cota-unica' | 'parcelado';
  /** contas do IPVA e do licenciamento por ano (ids em finance.bills) */
  docs: Record<string, { ipva?: string[]; licAt?: number }>;
  /** garantia de fábrica perdida (revisão fora da concessionária) */
  warrantyVoid?: boolean;
  /** último combustível abastecido (flex) */
  lastFuel?: import('../data/cars').FuelKind;
  order: CarOrder | null;
  ad: SaleAd | null;
  /** anúncios de usados já comprados por alguém / vistorias feitas */
  sold: string[];
  inspected: string[];
  log: GarageLog[];
  /** dias de pátio pagos ao retirar */
  lastCommute?: string;
  /** outros veículos guardados (o ativo fica em s.car) */
  stash?: StoredVehicle[];
  /** vagas de estacionamento alugadas (R$ por mês cada) */
  extraSpots?: number;
}

/** Veículo parado na garagem: leva junto financiamento, seguro e anúncio. */
export interface StoredVehicle {
  car: Car;
  loan: CarLoan | null;
  policy: CarPolicy | null;
  ad: SaleAd | null;
  warrantyVoid?: boolean;
  lastFuel?: import('../data/cars').FuelKind;
  cityId: string;
}

export const SPOT_RENT = 250;
export const MAX_EXTRA_SPOTS = 6;

/** Vagas de acordo com a moradia (carro = 1, moto = 0,5, van grande = 2). */
export function spotCapacity(s: GameState) {
  const d = s.home?.dwelling;
  const base = !d ? 2 : d.type === 'sobrado' ? 4 : d.type === 'casa' ? 3 : d.garage ? 2 : 1;
  return base + (s.garage?.extraSpots ?? 0);
}

export function spotsOf(modelId: string) {
  const m = carModel(modelId);
  if (!m) return 1;
  return m.segment === 'moto' ? 0.5 : m.seats >= 9 ? 2 : 1;
}

export function spotsUsed(s: GameState, includeOrder = true) {
  const g = s.garage;
  let n = s.car ? spotsOf(s.car.modelId) : 0;
  for (const v of g?.stash ?? []) n += spotsOf(v.car.modelId);
  if (includeOrder && g?.order) n += spotsOf(g.order.modelId);
  return n;
}

export const fleetSize = (s: GameState) => (s.car ? 1 : 0) + (s.garage?.stash?.length ?? 0);

/** Guarda o veículo ativo na garagem (s.car fica livre para o novo). */
export function stashActive(s: GameState) {
  const g = ensureGarage(s);
  if (!s.car) return;
  (g.stash ??= []).push({ car: s.car, loan: g.loan, policy: g.policy, ad: g.ad, warrantyVoid: g.warrantyVoid, lastFuel: g.lastFuel, cityId: g.cityId });
  s.car = null;
  g.loan = null; g.policy = null; g.ad = null; g.warrantyVoid = undefined; g.lastFuel = undefined;
}

function pack(s: GameState): StoredVehicle | null {
  const g = ensureGarage(s);
  return s.car ? { car: s.car, loan: g.loan, policy: g.policy, ad: g.ad, warrantyVoid: g.warrantyVoid, lastFuel: g.lastFuel, cityId: g.cityId } : null;
}

function load(s: GameState, v: StoredVehicle | null) {
  const g = ensureGarage(s);
  s.car = v?.car ?? null;
  g.loan = v?.loan ?? null; g.policy = v?.policy ?? null; g.ad = v?.ad ?? null;
  g.warrantyVoid = v?.warrantyVoid; g.lastFuel = v?.lastFuel;
  if (v) g.cityId = v.cityId;
}

function swapWith(s: GameState, idx: number) {
  const g = ensureGarage(s);
  const cur = pack(s);
  const st = g.stash!.splice(idx, 1)[0];
  load(s, st);
  if (cur) g.stash!.splice(idx, 0, cur);
}

/** Passa a usar outro veículo da garagem (precisa estar onde ele está estacionado). */
export function switchVehicle(s: GameState, idx: number) {
  const g = ensureGarage(s);
  const st = g.stash?.[idx];
  if (!st) return fail('Veículo não encontrado.');
  if (s.location.transit) return fail('Você está em viagem.');
  if (st.cityId !== s.location.cityId) return fail(`${st.car.name} está em ${cityById(st.cityId).name}: vá até lá para pegar.`);
  if (s.car?.impoundedAt) return fail('O veículo atual está no pátio do Detran.');
  const name = st.car.name;
  swapWith(s, idx);
  log(s, `Passou a usar ${name}`);
  return ok(`Agora você usa ${name}.`);
}

/** Roda uma tarefa diária sobre cada veículo guardado (contas, financiamento, seguro). */
export function forEachStored(s: GameState, fn: () => void) {
  const g = s.garage;
  if (!g?.stash?.length) return;
  for (let i = g.stash.length - 1; i >= 0; i--) {
    const saved = pack(s);
    const cityKeep = g.cityId;
    const entry = g.stash.splice(i, 1)[0];
    load(s, entry);
    fn();
    const after = pack(s);
    load(s, saved);
    g.cityId = cityKeep;
    if (after) g.stash.splice(i, 0, after);
  }
}

/** Aluga mais uma vaga de estacionamento. */
export function rentSpot(s: GameState) {
  const g = ensureGarage(s);
  if ((g.extraSpots ?? 0) >= MAX_EXTRA_SPOTS) return fail('Limite de vagas alugadas atingido.');
  g.extraSpots = (g.extraSpots ?? 0) + 1;
  log(s, `Alugou uma vaga de estacionamento (${brl(SPOT_RENT)}/mês)`);
  return ok(`Vaga alugada: ${brl(SPOT_RENT)} por mês. Capacidade: ${spotCapacity(s)} vagas.`);
}

export function releaseSpot(s: GameState) {
  const g = ensureGarage(s);
  if (!g.extraSpots) return fail('Sem vaga alugada.');
  if (spotsUsed(s) > spotCapacity(s) - 1) return fail('Todas as vagas estão ocupadas: venda ou troque um veículo antes.');
  g.extraSpots -= 1;
  return ok('Vaga devolvida.');
}

export function spotsCheck(s: GameState, modelId: string, replacing: boolean) {
  const used = spotsUsed(s) - (replacing && s.car ? spotsOf(s.car.modelId) : 0);
  if (used + spotsOf(modelId) > spotCapacity(s) + 1e-9) {
    return `Sem vaga: a garagem tem ${spotCapacity(s)} vaga(s) e ${used.toLocaleString('pt-BR')} em uso (carro = 1, moto = 0,5). Alugue uma vaga (Garagem › Vagas) ou venda um veículo.`;
  }
  return null;
}

// ---------- Estado ----------

export function ensureGarage(s: GameState): GarageState {
  if (!s.garage) {
    s.garage = {
      cityId: s.location.transit ? s.character.homeCityId : s.location.cityId,
      fines: [], loan: null, policy: null, bonus: 0, style: 'normal', commute: true, fuelPref: 'auto', tag: null,
      ipvaMode: 'parcelado', docs: {}, order: null, ad: null, sold: [], inspected: [], log: [],
    };
  }
  if (s.car) upgradeCar(s, s.car);
  return s.garage;
}

/** Completa carros de saves antigos (modelos genéricos) com modelo real, placa e ano. */
function upgradeCar(s: GameState, c: Car) {
  if (c.plate && c.year) return;
  const legacy = LEGACY_CAR[c.modelId];
  const { y } = dateParts(s.now);
  if (legacy) {
    const mdl = carModel(legacy.id)!;
    c.modelId = mdl.id;
    c.name = carName(mdl);
    c.year = legacy.year || y;
    c.zeroKm = !legacy.year;
    c.kmPerL = mdl.kmPerL;
    c.tank = mdl.tank;
    c.fuel = Math.min(c.fuel, mdl.tank);
  }
  const mdl = carModel(c.modelId);
  c.year ??= y - 3;
  c.regAt ??= c.zeroKm ? c.boughtAt : mk(c.year - 1, 9, 1);
  c.plate ??= makePlate(hashSeed('placa', s.character.firstName, c.boughtAt));
  c.color ??= CAR_COLORS[hashSeed('cor', c.boughtAt) % CAR_COLORS.length];
  c.tires ??= 70;
  c.body ??= 95;
  c.serviceKm ??= c.km;
  c.serviceAt ??= s.now;
  c.oilKm ??= c.km;
  if (c.km < 1000 && !c.zeroKm) c.km = Math.round(Math.max(0, (s.now - (c.regAt ?? s.now)) / YEAR) * 12000);
  c.paid ??= mdl ? Math.round(carValue(s, c)) : 0;
}

export const carName = (mdl: CarModel) => `${mdl.brand} ${mdl.name} ${mdl.version}`;

export function makePlate(seed: number) {
  const r = createRng(seed);
  const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const l = () => L[r.int(0, 25)];
  return `${l()}${l()}${l()}${r.int(0, 9)}${l()}${r.int(0, 9)}${r.int(0, 9)}`; // padrão Mercosul
}

export const plateFinal = (plate?: string) => (plate ? plate[plate.length - 1] : '0');

export const modelOf = (c: Car | null | undefined) => (c ? carModel(c.modelId) : undefined);

export function log(s: GameState, text: string, cost?: number) {
  const g = ensureGarage(s);
  g.log.unshift({ t: s.now, text, ...(cost ? { cost: Math.round(cost) } : {}) });
  g.log = g.log.slice(0, 60);
}

/** Carro na mão e liberado? (não apreendido) */
export const carUsable = (s: GameState) => !!s.car && !s.car.impoundedAt;

// ---------- Tabela (FIPE do jogo) ----------

/** Preço de tabela de um modelo/ano/km/estado num instante. */
export function tableValue(mdl: CarModel, regAt: number, km: number, condition: number, body = 100, t: number) {
  const age = Math.max(0, (t - regAt) / YEAR);
  // saiu da concessionária: perde ~12% no primeiro ano, depois a taxa do modelo
  const dep = age < 1 / 365 ? 1 : age < 1 ? 1 - 0.12 * Math.sqrt(age) : 0.88 * Math.pow(mdl.keep, age - 1);
  const expected = 12000 * Math.max(0.3, age);
  const kmF = clamp(1 - ((km - expected) / 10000) * 0.015, 0.78, 1.06);
  const condF = 0.72 + clamp(condition) / 100 * 0.28;
  const bodyF = 0.9 + clamp(body) / 1000;
  // modelos que saíram de linha seguem a tabela do último preço corrigido
  return Math.min(mdl.price, Math.max(mdl.price * 0.12, mdl.price * Math.max(0.15, dep) * kmF * condF * bodyF));
}

export function carValue(s: GameState, c: Car | null = s.car, t = s.now) {
  if (!c) return 0;
  const mdl = carModel(c.modelId);
  if (!mdl) return 30000;
  return Math.round(tableValue(mdl, c.regAt ?? c.boughtAt, c.km, c.condition, c.body ?? 100, t) / 10) * 10;
}

/** Quanto falta para quitar o financiamento (com desconto dos juros futuros). */
export function loanPayoff(s: GameState) {
  return payoffOf(s.garage?.loan);
}

function payoffOf(l: CarLoan | null | undefined) {
  if (!l) return 0;
  const pv = l.monthly * (1 - Math.pow(1 + l.rate, -l.remaining)) / l.rate;
  return Math.round(pv * 100) / 100;
}

/** Patrimônio no carro: tabela menos o financiamento. */
export const carEquity = (s: GameState) =>
  (s.car ? carValue(s) - loanPayoff(s) : 0) + (s.garage?.stash ?? []).reduce((a, v) => a + carValue(s, v.car) - payoffOf(v.loan), 0);

// ---------- Mercado ----------

export interface CarListing {
  id: string;
  modelId: string;
  year: number;
  km: number;
  condition: number;
  body: number;
  color: string;
  seller: 'loja' | 'particular';
  sellerName: string;
  cityId: string;
  price: number;
  fipe: number;
  regAt: number;
  /** problema que o vendedor não contou (só particular) */
  defect?: { label: string; cost: number };
}

const STORES = ['Auto Shopping Center', 'Multimarcas Avenida', 'Garagem Seminovos', 'Feirão do Seminovo', 'Prime Veículos', 'Center Car'];
const PEOPLE = ['Seu Antônio', 'Dona Cida', 'Marcelo (aplicativo)', 'Juliana', 'Ricardo', 'Pastor Edson', 'Fernanda', 'Carlos Alberto', 'Tiago', 'Rose'];
const DEFECTS = [
  { label: 'Junta do cabeçote vazando', cost: 2400 },
  { label: 'Embreagem no fim', cost: 1700 },
  { label: 'Câmbio com folga', cost: 3800 },
  { label: 'Suspensão batendo', cost: 1400 },
  { label: 'Ar-condicionado sem gás e compressor fraco', cost: 1900 },
  { label: 'Carro de leilão (desvaloriza 20%)', cost: 0 },
];

/** Classificados da semana (mudam toda segunda). */
export function usedListings(s: GameState): CarListing[] {
  const g = ensureGarage(s);
  const week = Math.floor((s.now - mk(2020, 1, 6)) / (7 * DAY));
  const home = s.character.homeCityId;
  const r = createRng(hashSeed('usados', week, home));
  const { y } = dateParts(s.now);
  const out: CarListing[] = [];
  for (let i = 0; i < 14; i++) {
    const mdl = CAR_MODELS[r.int(0, CAR_MODELS.length - 1)];
    const last = Math.max(mdl.years[0], Math.min(mdl.years[1], y - 1));
    const year = r.int(mdl.years[0], last);
    const regAt = mk(year - 1, r.int(7, 12), r.int(1, 28));
    const age = Math.max(0.2, (s.now - regAt) / YEAR);
    const perYear = mdl.segment === 'moto' ? 9000 : mdl.segment === 'classico' ? 2500 : 13000;
    const km = Math.round(clamp(r.normal(age * perYear, age * 3000), 3000, age * perYear * 1.5) / 100) * 100;
    const condition = Math.round(clamp(100 - age * 4.5 - km / 12000 + r.int(-8, 8), 35, 98));
    const body = Math.round(clamp(100 - age * 2 + r.int(-12, 4), 55, 100));
    const seller = r.chance(0.55) ? 'loja' : 'particular';
    const fipe = Math.round(tableValue(mdl, regAt, km, condition, body, s.now) / 10) * 10;
    const markup = seller === 'loja' ? 1.06 + r.next() * 0.08 : 0.9 + r.next() * 0.1;
    const defect = seller === 'particular' && r.chance(0.28) ? DEFECTS[r.int(0, DEFECTS.length - 1)] : undefined;
    const id = `u${week}-${i}`;
    if (g.sold.includes(id)) continue;
    out.push({
      id, modelId: mdl.id, year, km, condition, body, color: CAR_COLORS[r.int(0, CAR_COLORS.length - 1)], seller,
      sellerName: seller === 'loja' ? STORES[r.int(0, STORES.length - 1)] : PEOPLE[r.int(0, PEOPLE.length - 1)],
      cityId: home, price: Math.round((fipe * markup) / 100) * 100 - 10, fipe, regAt, ...(defect ? { defect } : {}),
    });
  }
  return out.sort((a, b) => a.price - b.price);
}

export const listingById = (s: GameState, id: string) => usedListings(s).find((x) => x.id === id);

/** Vistoria cautelar: revela defeito escondido antes de fechar negócio. */
export const INSPECTION_PRICE = 290;
export function inspectListing(s: GameState, id: string) {
  const g = ensureGarage(s);
  const l = listingById(s, id);
  if (!l) return fail('Anúncio não encontrado.');
  if (g.inspected.includes(id)) return fail('Esse carro já foi vistoriado.');
  const res = charge(s, INSPECTION_PRICE, 'transporte', `Vistoria cautelar — ${carModel(l.modelId)!.name} ${l.year}`);
  if (!res.ok) return fail(res.error!);
  g.inspected.push(id);
  g.inspected = g.inspected.slice(-40);
  return ok(l.defect ? `Vistoria achou: ${l.defect.label}${l.defect.cost ? ` (conserto ~${brl(l.defect.cost)})` : ''}. Negocie ou desista.` : 'Vistoria aprovada: nada de errado com o carro.');
}

// ---------- Financiamento ----------

export interface FinanceQuote {
  ok: boolean;
  reason?: string;
  rate: number;
  monthly: number;
  financed: number;
  total: number;
  /** IOF + cadastro */
  fees: number;
  minDown: number;
  bank: string;
}

export function carLoanRate(s: GameState, used: boolean) {
  const sc = s.finance.creditScore;
  const base = sc > 800 ? 0.0139 : sc > 650 ? 0.0179 : sc > 500 ? 0.0229 : 0.0289;
  return base + (used ? 0.0035 : 0);
}

/** Renda mensal considerada pelo banco. */
export function provenIncome(s: GameState) {
  const hist = s.finance.monthlyIncomeHistory.slice(-3);
  const avg = hist.length ? hist.reduce((a, h) => a + h.income, 0) / hist.length : 0;
  return Math.max(s.job?.salary ?? 0, Math.round(avg * 0.8));
}

export function financeQuote(s: GameState, price: number, down: number, months: number, used: boolean, brand = ''): FinanceQuote {
  const sc = s.finance.creditScore;
  const minDown = Math.round(price * (sc > 750 ? 0.1 : 0.2));
  const rate = carLoanRate(s, used);
  const financedBase = Math.max(0, price - down);
  const fees = Math.round(financedBase * 0.025 + 890); // IOF + tarifa de cadastro (simulados)
  const financed = financedBase + fees;
  const monthly = Math.round(((financed * rate) / (1 - Math.pow(1 + rate, -months))) * 100) / 100;
  const bank = used ? 'Financeira Seminovos' : `Banco ${brand || 'da montadora'}`;
  const q: FinanceQuote = { ok: true, rate, monthly, financed, total: Math.round(monthly * months + down), fees, minDown, bank };
  const income = provenIncome(s);
  if (sc < 400) return { ...q, ok: false, reason: 'Crédito negado: score abaixo de 400. Pague as contas em dia e tente de novo.' };
  if (down < minDown) return { ...q, ok: false, reason: `Entrada mínima de ${brl(minDown)} (${sc > 750 ? 10 : 20}%).` };
  if (financedBase <= 0) return { ...q, ok: false, reason: 'Com essa entrada, compre à vista.' };
  if (!income) return { ...q, ok: false, reason: 'Sem renda comprovada o banco não aprova. Arrume um emprego ou compre à vista.' };
  if (monthly > income * 0.3) return { ...q, ok: false, reason: `Parcela de ${brl(monthly)} passa de 30% da sua renda (${brl(income)}). Dê mais entrada ou aumente o prazo.` };
  return q;
}

// ---------- Compra ----------

export interface BuyPlan { kind: 'avista' | 'financiado'; down: number; months: number; pay: PayMethod; tradeIn: boolean }

/** Quanto a loja dá no seu carro (na troca ou venda direta). */
export function storeOffer(s: GameState) {
  if (!s.car) return 0;
  const v = carValue(s);
  return Math.round((v * (0.82 + (s.car.condition / 100) * 0.05)) / 100) * 100;
}

/** Valor líquido do carro atual na troca (oferta da loja menos a quitação). */
export const tradeInNet = (s: GameState) => storeOffer(s) - loanPayoff(s);

export const DOCS_USED = 400; // transferência + vistoria do Detran (simulado)
export const DOCS_NEW = 320; // emplacamento (simulado)

function payDown(s: GameState, amount: number, desc: string, pay: PayMethod) {
  if (amount <= 0) return { ok: true } as const;
  // carro não se paga no cartão de crédito: a entrada/valor vai do saldo
  return charge(s, amount, 'transporte', desc, pay.type === 'saldo' ? pay : { type: 'saldo' });
}

/** Compra 0 km na concessionária: paga agora, recebe em alguns dias. */
export function orderNewCar(s: GameState, modelId: string, color: string, plan: BuyPlan) {
  const g = ensureGarage(s);
  const mdl = carModel(modelId);
  if (!mdl || !mdl.onSale) return fail('Modelo indisponível 0 km.');
  if (g.order) return fail('Você já tem um 0 km a caminho.');
  const noSpot = spotsCheck(s, modelId, !!(plan.tradeIn && s.car));
  if (noSpot) return fail(noSpot);
  if (plan.tradeIn && g.loan && tradeInNet(s) < 0) return fail('O financiamento atual vale mais que o carro: quite a diferença antes da troca.');
  const trade = plan.tradeIn && s.car ? tradeInNet(s) : 0;
  const price = mdl.price;
  const r = R(s);
  let loan: CarOrder['loan'];
  if (plan.kind === 'financiado') {
    const q = financeQuote(s, price, plan.down + trade, plan.months, false, mdl.brand);
    if (!q.ok) return fail(q.reason!);
    const cash = Math.max(0, plan.down) + DOCS_NEW;
    if (!canPay(s, cash, { type: 'saldo' }).ok) return fail(`Saldo insuficiente para a entrada e o emplacamento (${brl(cash)}).`);
    payDown(s, plan.down, `Entrada do ${carName(mdl)} 0 km`, plan.pay);
    payDown(s, DOCS_NEW, 'Emplacamento e documentação (0 km)', plan.pay);
    loan = { bank: q.bank, principal: q.financed, monthly: q.monthly, months: plan.months, rate: q.rate };
  } else {
    const cash = Math.max(0, price - trade) + DOCS_NEW;
    if (!canPay(s, cash, { type: 'saldo' }).ok) return fail(`Saldo insuficiente: precisa de ${brl(cash)}${trade ? ` (já descontando ${brl(trade)} do seu carro)` : ''}.`);
    payDown(s, Math.max(0, price - trade), `Compra do ${carName(mdl)} 0 km${trade ? ` (troca: ${brl(trade)})` : ''}`, plan.pay);
    if (trade > price) earn(s, trade - price, 'outros', `Diferença da troca paga pela concessionária`);
    payDown(s, DOCS_NEW, 'Emplacamento e documentação (0 km)', plan.pay);
  }
  const days = r.int(3, 9);
  g.order = { modelId, color, price, orderedAt: s.now, deliveryAt: s.now + days * DAY, dealer: `Concessionária ${mdl.brand}`, tradeIn: plan.tradeIn && s.car ? storeOffer(s) : 0, ...(loan ? { loan } : {}) };
  log(s, `Pedido do ${carName(mdl)} 0 km (${color}) — entrega em ${days} dias`, plan.kind === 'avista' ? price - trade : plan.down);
  return ok(`Pedido feito! ${carName(mdl)} ${color} chega em ${fmtDate(g.order.deliveryAt)}.${loan ? ` Financiado em ${plan.months}x de ${brl(loan.monthly, true)}.` : ''}`);
}

/** Entrega do 0 km (chamada no dia). */
export function deliverOrder(s: GameState) {
  const g = ensureGarage(s);
  const o = g.order;
  if (!o || s.now < o.deliveryAt) return;
  const mdl = carModel(o.modelId)!;
  if (o.tradeIn && s.car) {
    // o usado sai: a loja quita o financiamento dele com o valor da troca
    g.loan = null;
    log(s, `${s.car.name} entregue na troca (${brl(o.tradeIn)})`);
    clearCarLinks(s, false);
  } else if (s.car) stashActive(s);
  const { y } = dateParts(s.now);
  const plate = makePlate(hashSeed('placa', s.idSeq, s.now));
  s.car = newCarFrom(mdl, { year: y, plate, color: o.color, regAt: s.now, km: 0, condition: 100, body: 100, paid: o.price, zeroKm: true, now: s.now });
  s.car.warrantyUntil = s.now + 3 * YEAR;
  g.cityId = s.character.homeCityId;
  if (o.loan) g.loan = { ...o.loan, id: uid(s, 'cf'), plate, remaining: o.loan.months, nextDue: nextMonthDay(s.now, 10), late: 0 };
  g.order = null;
  s.needs.happiness = clamp(s.needs.happiness + 18);
  newCarTaxes(s);
  notify(s, 'Seu 0 km chegou! 🚗✨', `${carName(mdl)} ${o.color}, placa ${plate}. Garantia de 3 anos com as revisões em dia. Não esqueça do seguro.`, 'sucesso');
  log(s, `Retirou o ${carName(mdl)} 0 km na concessionária (placa ${plate})`);
}

/** Compra um usado dos classificados (transferência na hora). */
export function buyUsedCar(s: GameState, listingId: string, plan: BuyPlan) {
  const g = ensureGarage(s);
  const l = listingById(s, listingId);
  if (!l) return fail('Esse carro já foi vendido.');
  const mdl = carModel(l.modelId)!;
  if (g.order) return fail('Espere o 0 km chegar antes de comprar outro carro.');
  if (plan.tradeIn && l.seller === 'particular') return fail('Particular não aceita carro na troca: venda o seu antes.');
  if (plan.tradeIn && g.loan && tradeInNet(s) < 0) return fail('O financiamento atual vale mais que o carro: quite a diferença antes da troca.');
  const trade = plan.tradeIn && s.car ? tradeInNet(s) : 0;
  const noSpot = spotsCheck(s, l.modelId, !!(plan.tradeIn && s.car));
  if (noSpot) return fail(noSpot);
  let loan: CarLoan | null = null;
  if (plan.kind === 'financiado') {
    if (l.seller === 'particular') return fail('Financiamento só para carros de loja.');
    const q = financeQuote(s, l.price, plan.down + trade, plan.months, true);
    if (!q.ok) return fail(q.reason!);
    const cash = plan.down + DOCS_USED;
    if (!canPay(s, cash, { type: 'saldo' }).ok) return fail(`Saldo insuficiente para a entrada e a transferência (${brl(cash)}).`);
    payDown(s, plan.down, `Entrada — ${carName(mdl)} ${l.year}`, plan.pay);
    loan = { id: uid(s, 'cf'), plate: '', bank: q.bank, principal: q.financed, monthly: q.monthly, months: plan.months, remaining: plan.months, rate: q.rate, nextDue: nextMonthDay(s.now, 10), late: 0 };
  } else {
    const cash = Math.max(0, l.price - trade) + DOCS_USED;
    if (!canPay(s, cash, { type: 'saldo' }).ok) return fail(`Saldo insuficiente: precisa de ${brl(cash)} (carro + transferência).`);
    payDown(s, Math.max(0, l.price - trade), `Compra — ${carName(mdl)} ${l.year} (${l.sellerName})${trade ? ` com troca de ${brl(trade)}` : ''}`, plan.pay);
    if (trade > l.price) earn(s, trade - l.price, 'outros', `Diferença da troca paga por ${l.sellerName}`);
  }
  payDown(s, DOCS_USED, 'Transferência e vistoria do Detran', plan.pay);
  if (s.car && plan.tradeIn) {
    log(s, `${s.car.name} entregue na troca`);
    clearCarLinks(s, false);
    g.loan = null;
  } else if (s.car) stashActive(s);
  const plate = makePlate(hashSeed('placa-u', l.id, l.km));
  s.car = newCarFrom(mdl, { year: l.year, plate, color: l.color, regAt: l.regAt, km: l.km, condition: l.condition, body: l.body, paid: l.price, zeroKm: false, now: s.now });
  if (l.seller === 'loja') s.car.warrantyUntil = s.now + 90 * DAY;
  if (l.defect) s.car.defect = { ...l.defect, found: g.inspected.includes(l.id) };
  if (l.defect && /leilão/.test(l.defect.label)) s.car.body = Math.max(40, (s.car.body ?? 90) - 25);
  if (loan) { loan.plate = plate; g.loan = loan; }
  usedCarTaxes(s);
  g.cityId = s.location.transit ? s.character.homeCityId : s.location.cityId;
  g.sold.push(l.id);
  g.sold = g.sold.slice(-60);
  s.needs.happiness = clamp(s.needs.happiness + 10);
  log(s, `Comprou ${carName(mdl)} ${l.year} com ${l.km.toLocaleString('pt-BR')} km de ${l.sellerName}`, l.price);
  return ok(`Carro na garagem: ${carName(mdl)} ${l.year}, placa ${plate}.${l.seller === 'loja' ? ' Garantia da loja de 90 dias (motor e câmbio).' : ' Compra de particular: sem garantia.'}`);
}

function newCarFrom(mdl: CarModel, o: { year: number; plate: string; color: string; regAt: number; km: number; condition: number; body: number; paid: number; zeroKm: boolean; now: number }): Car {
  return {
    modelId: mdl.id, name: carName(mdl), kmPerL: mdl.kmPerL, condition: o.condition, km: o.km, fuel: mdl.tank * (o.zeroKm ? 0.25 : 0.3), tank: mdl.tank, boughtAt: o.now,
    year: o.year, plate: o.plate, color: o.color, regAt: o.regAt, paid: o.paid, zeroKm: o.zeroKm, tires: o.zeroKm ? 100 : clamp(o.condition - 10, 30, 95),
    serviceKm: o.km, serviceAt: o.now - (o.zeroKm ? 0 : 200 * DAY), oilKm: o.zeroKm ? 0 : Math.max(0, o.km - 6000), body: o.body,
  };
}

/** Na troca/venda/perda: seguro cancelado (com devolução proporcional) e anúncio removido. */
export function clearCarLinks(s: GameState, keepLoan: boolean) {
  const g = ensureGarage(s);
  const p = g.policy;
  if (p) {
    // contas futuras do seguro somem; à vista devolve o proporcional
    s.finance.bills = s.finance.bills.filter((b) => !(p.billIds.includes(b.id) && !b.paid && b.due > s.now));
    if (p.payMode === 'avista' && p.end > s.now) {
      const back = Math.round(p.premium * ((p.end - s.now) / (p.end - p.start)) * 0.85);
      if (back > 0) earn(s, back, 'transporte', `Devolução proporcional do seguro (${p.plate})`);
    }
    g.policy = null;
  }
  g.ad = null;
  if (!keepLoan) g.loan = null;
}

// ---------- Venda ----------

export function sellToStore(s: GameState) {
  ensureGarage(s);
  if (!s.car) return fail('Sem carro.');
  if (s.car.impoundedAt) return fail('Carro no pátio do Detran: regularize antes de vender.');
  const offer = storeOffer(s);
  const payoff = loanPayoff(s);
  const net = offer - payoff;
  if (net < 0 && s.finance.balance < -net) return fail(`O financiamento (${brl(payoff)}) é maior que a oferta (${brl(offer)}): precisa de ${brl(-net)} de saldo para quitar.`);
  const name = s.car.name;
  if (net >= 0) earn(s, net, 'outros', `Venda do ${name} para a loja${payoff ? ` (quitou ${brl(payoff)} do financiamento)` : ''}`);
  else charge(s, -net, 'emprestimo', `Quitação do financiamento na venda do ${name}`);
  if (payoff) s.finance.creditScore = clamp(s.finance.creditScore + 10, 0, 1000);
  clearCarLinks(s, false);
  s.car = null;
  log(s, `Vendeu o ${name} para a loja por ${brl(offer)}`);
  return ok(`Vendido por ${brl(offer)}${payoff ? `; ${brl(payoff)} quitaram o financiamento` : ''}.`);
}

/** Anuncia nos classificados: compradores aparecem com o tempo (preço alto = demora). */
export function advertiseCar(s: GameState, price: number) {
  const g = ensureGarage(s);
  if (!s.car) return fail('Sem carro.');
  if (price < 1000) return fail('Preço inválido.');
  const res = charge(s, 39.9, 'transporte', 'Anúncio de carro nos classificados (30 dias)');
  if (!res.ok) return fail(res.error!);
  g.ad = { price: Math.round(price), since: s.now, views: 0, offers: 0 };
  return ok(`Anúncio no ar por ${brl(price)}. Tabela: ${brl(carValue(s))}. Propostas chegam pelas notificações.`);
}

export function cancelAd(s: GameState) {
  ensureGarage(s).ad = null;
  return ok('Anúncio retirado.');
}

/** Sorteio diário de compradores para o anúncio. */
export function adDaily(s: GameState, push: (title: string, body: string, data: Record<string, string | number>, offer: number) => void) {
  const g = ensureGarage(s);
  const ad = g.ad;
  if (!ad || !s.car) return;
  if (s.now - ad.since > 30 * DAY) { g.ad = null; notify(s, 'Anúncio expirou', 'Ninguém fechou negócio em 30 dias. Baixe o preço e anuncie de novo.', 'alerta'); return; }
  const fipe = carValue(s);
  const ratio = ad.price / Math.max(1, fipe);
  const r = R(s);
  ad.views += r.int(5, 40);
  const p = ratio <= 0.95 ? 0.45 : ratio <= 1.02 ? 0.22 : ratio <= 1.1 ? 0.09 : ratio <= 1.2 ? 0.03 : 0.005;
  if (!r.chance(p)) return;
  ad.offers += 1;
  const offer = Math.round((ad.price * (ratio > 1.05 ? 0.88 + r.next() * 0.08 : 0.94 + r.next() * 0.06)) / 100) * 100;
  const buyer = PEOPLE[r.int(0, PEOPLE.length - 1)];
  push(`Proposta pelo seu carro 💬`, `${buyer} viu o anúncio do ${s.car.name} (${brl(ad.price)}) e ofereceu ${brl(offer)} à vista.${g.loan ? ` O financiamento (${brl(loanPayoff(s))}) é quitado com o dinheiro.` : ''}`, { offer, buyer }, offer);
}

export function acceptOffer(s: GameState, offer: number, buyer: string) {
  if (!s.car) return 'O carro já não está com você.';
  const payoff = loanPayoff(s);
  const net = offer - payoff;
  if (net < 0 && s.finance.balance < -net) return `Faltam ${brl(-net)} para quitar o financiamento: negócio desfeito.`;
  const name = s.car.name;
  if (net >= 0) earn(s, net, 'outros', `Venda do ${name} para ${buyer}${payoff ? ` (quitou ${brl(payoff)} do financiamento)` : ''}`);
  else charge(s, -net, 'emprestimo', `Quitação do financiamento na venda do ${name}`);
  clearCarLinks(s, false);
  s.car = null;
  s.needs.happiness = clamp(s.needs.happiness + 4);
  log(s, `Vendeu o ${name} para ${buyer} por ${brl(offer)}`);
  return `Negócio fechado: ${brl(offer)}${payoff ? ` (${brl(payoff)} quitaram o financiamento)` : ''}. Transferência feita no cartório.`;
}

// ---------- Financiamento em andamento ----------

export function nextMonthDay(t: number, day: number) {
  const { y, m } = dateParts(t);
  return mk(y, m + 1, day, 9);
}

export function payOffCarLoan(s: GameState) {
  const g = ensureGarage(s);
  if (!g.loan) return fail('Sem financiamento.');
  const v = loanPayoff(s);
  const res = charge(s, v, 'emprestimo', `Quitação antecipada do financiamento (${g.loan.bank})`);
  if (!res.ok) return fail(res.error!);
  g.loan = null;
  s.finance.creditScore = clamp(s.finance.creditScore + 15, 0, 1000);
  log(s, 'Quitou o financiamento: carro livre do banco', v);
  return ok(`Financiamento quitado por ${brl(v)} (juros futuros descontados). O carro é todo seu!`);
}

/** Parcelas (débito automático); 3 atrasos seguidos = busca e apreensão. */
export function loanDaily(s: GameState) {
  const g = ensureGarage(s);
  const l = g.loan;
  if (!l || s.now < l.nextDue) return;
  const due = Math.round(l.monthly * (l.late ? 1.02 : 1) * 100) / 100;
  if (s.finance.balance >= due) {
    charge(s, due, 'emprestimo', `Parcela ${l.months - l.remaining + 1}/${l.months} do financiamento — ${l.bank}`);
    l.remaining -= 1;
    l.late = 0;
    if (l.remaining <= 0) {
      g.loan = null;
      s.finance.creditScore = clamp(s.finance.creditScore + 20, 0, 1000);
      notify(s, 'Financiamento quitado! 🎉', 'Última parcela paga: o banco tirou a alienação do documento. O carro é todo seu.', 'sucesso');
      log(s, 'Última parcela do financiamento paga');
      return;
    }
  } else {
    l.late += 1;
    s.finance.creditScore = clamp(s.finance.creditScore - 35, 0, 1000);
    if (l.late >= 3 && s.car) {
      const name = s.car.name;
      const auction = Math.round(carValue(s) * 0.7);
      const debt = loanPayoff(s);
      clearCarLinks(s, false);
      s.car = null;
      s.finance.creditScore = clamp(s.finance.creditScore - 150, 0, 1000);
      s.needs.happiness = clamp(s.needs.happiness - 25);
      s.needs.stress = clamp(s.needs.stress + 20);
      notify(s, 'Busca e apreensão 🚨', `Três parcelas atrasadas: o banco tomou o ${name}. Leilão por ${brl(auction)} contra uma dívida de ${brl(debt)}${auction < debt ? '; o resto foi para o seu nome no Serasa' : ''}.`, 'perigo');
      log(s, `Carro tomado pelo banco (3 parcelas atrasadas)`);
      return;
    }
    notify(s, 'Parcela do carro atrasada', `Sem saldo para a parcela de ${brl(due, true)} (${l.bank}). ${l.late === 2 ? 'Mais um atraso e o banco toma o carro!' : 'Multa de 2% e score caindo.'}`, 'perigo');
  }
  l.nextDue = nextMonthDay(l.nextDue, 10);
}

// ---------- util ----------

export interface Res { ok: boolean; msg: string }
export const ok = (msg: string): Res => ({ ok: true, msg });
export const fail = (msg: string): Res => ({ ok: false, msg });

export const homeState = (s: GameState) => cityById(s.character.homeCityId).state;
