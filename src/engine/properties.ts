// Vários imóveis: comprar/alugar além da moradia principal, alugar para inquilinos, trocar a principal.
// Também a compra de itens para a casa (eletro, móveis, decoração, torcedor, segurança).

import { cityById } from '../data/cities';
import { HOME_ITEMS, dwellingDef, itemById } from '../data/housing';
import { moveCity } from './actions';
import { charge, earn } from './finance';
import {
  CLOSING, MIN_DOWN, SELL_FEE, ensureHome, findListing, homeIncome, isHouseType, monthlyRate, mortgageRateYear, movePrecheck, pmt,
  type Dwelling, type Listing, type Mortgage, type Res,
} from './housing';
import { doTimedAction } from './sim';
import { DAY, dateParts } from './time';
import type { GameState } from './types';
import { R, brl, clamp, notify, uid } from './util';

const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export const MAX_PROPERTIES = 8;

export interface Tenant { name: string; rent: number; since: number }

export interface Property extends Dwelling {
  id: string;
  /** anúncio de origem (evita comprar o mesmo duas vezes) */
  src: string;
  mortgage: Mortgage | null;
  /** anunciado para locação (owned) */
  listed: boolean;
  tenant: Tenant | null;
  /** meses seguidos sem conseguir pagar */
  late: number;
  /** total já recebido de aluguel */
  earned: number;
}

export const propertiesOf = (s: GameState): Property[] => ensureHome(s).extras ?? [];

function valueOf(s: GameState, d: Dwelling): number {
  if (!d.owned) return 0;
  const f = (c: number) => 0.85 + 0.15 * c / 100;
  return Math.round((d.price * (ensureHome(s).index / d.indexAtBuy) * f(d.condition) / f(d.condition0)) / 100) * 100;
}
export const propertyValue = (s: GameState, p: Property) => valueOf(s, p);
export const marketRent = (s: GameState, p: Property) => Math.round((valueOf(s, p) * 0.0075 * (0.85 + 0.15 * p.condition / 100)) / 10) * 10;

/** Patrimônio líquido em imóveis adicionais. */
export function propertiesEquity(s: GameState): number {
  return propertiesOf(s).reduce((a, p) => a + valueOf(s, p) - (p.mortgage?.balance ?? 0), 0);
}
/** Renda mensal de aluguéis recebidos. */
export const rentalIncome = (s: GameState) => propertiesOf(s).reduce((a, p) => a + (p.tenant?.rent ?? 0), 0);
export const propertyMonthlyCost = (p: Property) => Math.round((p.owned ? 0 : p.rent) + (p.mortgage?.monthly ?? 0) + p.condo + p.iptu + (p.tenant ? 0 : 45));

const finDw = (p: Property): Dwelling => ({
  type: p.type, cityId: p.cityId, hood: p.hood, area: p.area, rooms: p.rooms, furnished: p.furnished, garage: p.garage, owned: p.owned, rent: p.rent, condo: p.condo,
  iptu: p.iptu, util: p.util, price: p.price, condition: p.condition, condition0: p.condition0, indexAtBuy: p.indexAtBuy, commute: p.commute, stadium: p.stadium,
  safety: p.safety, since: p.since, lastAdjust: p.lastAdjust, contractEnd: p.contractEnd, deposit: p.deposit,
});

function fromListing(s: GameState, l: Listing, owned: boolean, deposit: Dwelling['deposit']): Property {
  const h = ensureHome(s);
  return {
    id: uid(s, 'pr'), src: l.id, mortgage: null, listed: false, tenant: null, late: 0, earned: 0,
    type: l.type, cityId: l.cityId, hood: l.hood, area: l.area, rooms: l.rooms, furnished: l.furnished, garage: l.garage, owned,
    rent: owned ? 0 : l.rent, condo: l.condo, iptu: l.iptu, util: l.util, price: owned ? l.price : 0, condition: l.condition, condition0: l.condition, indexAtBuy: h.index,
    commute: l.commute, stadium: l.stadium, safety: l.safety, since: s.now, lastAdjust: s.now, contractEnd: s.now + 30 * 30 * DAY, deposit,
  };
}

// ---------- Comprar e alugar outro imóvel ----------

export function loadWith(s: GameState, extraMonthly: number): { load: number; income: number } {
  const h = ensureHome(s);
  const load = (h.mortgage?.monthly ?? 0) + propertiesOf(s).reduce((a, p) => a + (p.mortgage?.monthly ?? 0), 0) + s.finance.loans.reduce((a, x) => a + x.monthly, 0) + extraMonthly;
  return { load, income: homeIncome(s) + rentalIncome(s) * 0.7 };
}

export function buyProperty(s: GameState, listingId: string, down: number, months: number): Res {
  const h = ensureHome(s);
  const l = findListing(s, listingId);
  if (!l || l.mode !== 'venda') return fail('Esse anúncio saiu do ar.');
  const list = (h.extras ??= []);
  if (list.length >= MAX_PROPERTIES) return fail(`Limite de ${MAX_PROPERTIES} imóveis extras.`);
  if (list.some((p) => p.src === l.id)) return fail('Você já comprou esse imóvel.');
  if (![120, 180, 240, 300, 360, 420].includes(months)) months = 240;
  const minDown = Math.ceil(l.price * MIN_DOWN);
  const dn = clamp(down, minDown, l.price);
  const financed = l.price - dn;
  const rateYear = mortgageRateYear(s);
  const monthly = financed > 0 ? pmt(financed, monthlyRate(rateYear), months) : 0;
  const closing = Math.round(l.price * CLOSING);
  if (financed > 0) {
    if (s.finance.creditScore < 500) return fail('Banco recusou: score abaixo de 500.');
    const { load, income } = loadWith(s, monthly);
    if (load > income * 0.4) return fail(`Banco recusou: parcelas somadas (${brl(load)}) passam de 40% da renda (${brl(income)}).`);
  }
  if (s.finance.balance < dn + closing) return fail(`Saldo insuficiente: entrada ${brl(dn)} + cartório ${brl(closing)} = ${brl(dn + closing)}.`);
  charge(s, dn, 'moradia', `Entrada — ${dwellingDef(l.type).name} em ${cityById(l.cityId).name}`);
  charge(s, closing, 'moradia', 'ITBI, escritura e cartório');
  const p = fromListing(s, l, true, null);
  if (financed > 0) p.mortgage = { bank: 'Caixa Habitar', principal: financed, balance: financed, monthly, rate: monthlyRate(rateYear), rateYear, remaining: months, term: months, down: dn, since: s.now };
  list.push(p);
  s.counters['imoveis-comprados'] = (s.counters['imoveis-comprados'] ?? 0) + 1;
  notify(s, 'Novo imóvel! 🏘️', `${dwellingDef(l.type).name} em ${cityById(l.cityId).name} agora é seu${financed > 0 ? `, financiado em ${months}x de ${brl(monthly)}` : ' à vista'}.`, 'sucesso');
  return ok(`Imóvel comprado em ${cityById(l.cityId).name}. Você pode morar, deixar vazio ou alugar para inquilino.`);
}

export function rentProperty(s: GameState, listingId: string): Res {
  const h = ensureHome(s);
  const l = findListing(s, listingId);
  if (!l || l.mode !== 'aluguel') return fail('Esse anúncio saiu do ar.');
  const list = (h.extras ??= []);
  if (list.length >= MAX_PROPERTIES) return fail(`Limite de ${MAX_PROPERTIES} imóveis extras.`);
  if (list.some((p) => p.src === l.id)) return fail('Você já alugou esse imóvel.');
  const { load, income } = loadWith(s, l.rent);
  if (income < l.rent * 3 || load > income * 0.5) return fail(`A imobiliária exige renda de ${brl(l.rent * 3)} e contas que caibam na renda (${brl(income)}).`);
  if (s.finance.creditScore < 400) return fail('Score baixo: o nome está sujo na praça.');
  const deposit = l.rent * 3;
  const total = deposit + 150;
  if (s.finance.balance < total) return fail(`Saldo insuficiente: caução ${brl(deposit)} + taxa ${brl(150)}.`);
  charge(s, deposit, 'moradia', 'Caução do aluguel (3 meses)');
  charge(s, 150, 'moradia', 'Vistoria e taxa de contrato');
  list.push(fromListing(s, l, false, { mode: 'caucao', amount: deposit }));
  return ok(`Aluguel fechado: ${dwellingDef(l.type).name} em ${cityById(l.cityId).name}. Pago todo dia 5 (${brl(l.rent)}).`);
}

// ---------- Vender, devolver, alugar para terceiros ----------

const byId = (s: GameState, id: string) => propertiesOf(s).find((p) => p.id === id);
const drop = (s: GameState, id: string) => { const h = ensureHome(s); h.extras = (h.extras ?? []).filter((p) => p.id !== id); };

export function sellQuote(s: GameState, p: Property) {
  const gross = valueOf(s, p);
  const fees = Math.round(gross * SELL_FEE);
  const debt = p.mortgage?.balance ?? 0;
  return { gross, fees, debt, net: gross - fees - debt };
}

export function sellProperty(s: GameState, id: string): Res {
  const p = byId(s, id);
  if (!p?.owned) return fail('Imóvel não encontrado.');
  const q = sellQuote(s, p);
  if (q.net < 0 && s.finance.balance < -q.net) return fail(`Saldo devedor maior que a venda: faltam ${brl(-q.net - s.finance.balance)}.`);
  if (q.net >= 0) earn(s, q.net, 'moradia', `Venda — ${dwellingDef(p.type).name} em ${cityById(p.cityId).name}`);
  else charge(s, -q.net, 'moradia', 'Venda do imóvel (saldo devedor)');
  drop(s, id);
  return ok(`Vendido: ${q.net >= 0 ? `entrou ${brl(q.net)}` : `você cobriu ${brl(-q.net)} do saldo devedor`}.`);
}

export function returnProperty(s: GameState, id: string): Res {
  const p = byId(s, id);
  if (!p || p.owned) return fail('Só dá para devolver imóvel alugado.');
  const left = Math.max(0, (p.contractEnd - s.now) / (900 * DAY));
  const fine = Math.round(p.rent * 3 * left);
  const refund = Math.round((p.deposit?.amount ?? 0) * (p.condition < 70 ? 1 - Math.min(0.6, (70 - p.condition) / 100) : 1));
  const net = refund - fine;
  if (net < 0 && s.finance.balance < -net) return fail(`Multa de ${brl(fine)} maior que a caução.`);
  if (net >= 0) earn(s, net, 'moradia', 'Caução devolvida'); else charge(s, -net, 'moradia', 'Multa de rescisão');
  drop(s, id);
  return ok(`Imóvel devolvido${fine ? ` (multa ${brl(fine)})` : ''}. Caução devolvida: ${brl(refund)}.`);
}

export function setLeasing(s: GameState, id: string, on: boolean): Res {
  const p = byId(s, id);
  if (!p?.owned) return fail('Só imóvel próprio pode ser alugado para outros.');
  if (on) { p.listed = true; return ok(`Anúncio publicado. Mercado: ~${brl(marketRent(s, p))}/mês. Inquilino aparece em alguns dias.`); }
  p.listed = false;
  const had = p.tenant;
  p.tenant = null;
  return ok(had ? `Contrato com ${had.name} encerrado.` : 'Anúncio retirado.');
}

// ---------- Trocar a moradia principal ----------

export function makePrimary(s: GameState, id: string): Res {
  const h = ensureHome(s);
  const p = byId(s, id);
  if (!p) return fail('Imóvel não encontrado.');
  if (p.tenant) return fail('Tem inquilino morando aí: encerre o contrato antes.');
  const pre = movePrecheck(s, p.cityId);
  if (pre) return fail(pre);
  const cost = p.cityId === s.character.homeCityId ? 800 : 1500;
  if (s.finance.balance < cost) return fail(`Saldo insuficiente para a mudança (${brl(cost)}).`);
  const old = h.dwelling;
  const oldMort = h.mortgage;
  if (p.cityId !== s.character.homeCityId) { const mv = moveCity(s, p.cityId); if (!mv.ok) return mv; }
  else { charge(s, cost, 'moradia', `Mudança para ${dwellingDef(p.type).name}`); doTimedAction(s, 'mudanca', 'Fazendo mudança', 6 * 60); }
  drop(s, id);
  if (old) {
    const back: Property = { ...old, id: uid(s, 'pr'), src: `antiga|${old.since}`, mortgage: oldMort, listed: false, tenant: null, late: 0, earned: 0 };
    h.extras = [...(h.extras ?? []), back];
  }
  h.dwelling = finDw(p);
  h.dwelling.lastAdjust = s.now;
  h.mortgage = p.mortgage;
  h.issues = [];
  s.housingId = dwellingDef(p.type).legacy;
  s.needs.stress = clamp(s.needs.stress + 6);
  return ok(`Mudança feita: sua moradia principal agora é ${dwellingDef(p.type).name} em ${cityById(p.cityId).name}.${old ? ' O imóvel antigo virou extra: alugue, venda ou deixe vazio.' : ''}`);
}

// ---------- Ciclo diário ----------

const TENANTS = ['Marcos e Paula', 'Dona Neide', 'Rafaela', 'Seu Jorge', 'Thiago', 'Camila e Lucas', 'Bianca', 'Wellington', 'Família Souza', 'Priscila'];

export function propertiesDaily(s: GameState) {
  const h = ensureHome(s);
  const list = h.extras;
  if (!list?.length) return;
  const { d: dom } = dateParts(s.now);
  const r = R(s);
  for (const p of [...list]) {
    const where = `${dwellingDef(p.type).name} em ${cityById(p.cityId).name}`;
    if (p.listed && !p.tenant && r.chance(0.05)) {
      p.tenant = { name: r.pick(TENANTS), rent: Math.round(marketRent(s, p) * (0.92 + r.next() * 0.12) / 10) * 10, since: s.now };
      notify(s, 'Inquilino novo 🔑', `${p.tenant.name} alugou ${where} por ${brl(p.tenant.rent)}/mês.`, 'sucesso');
    }
    if (dom === 1) {
      p.condition = clamp(p.condition - (p.tenant ? 1.4 : 0.7), 0, 100);
      if (r.chance(0.1)) {
        const cost = Math.round(r.int(150, 1400) / 10) * 10;
        if (p.owned) {
          const res = charge(s, cost, 'moradia', `Reparo — ${where}`);
          if (res.ok) notify(s, 'Reparo em imóvel 🛠️', `${where}: ${brl(cost)} em reparo${p.tenant ? ' (inquilino reclamou)' : ''}.`, 'alerta');
          else p.condition = clamp(p.condition - 5);
        }
      }
      if (!p.owned && s.now - p.lastAdjust >= 365 * DAY) { p.rent = Math.round(p.rent * 1.06); p.lastAdjust = s.now; }
    }
    if (dom !== 5) continue;
    // contas do mês
    const cost = propertyMonthlyCost(p);
    if (cost > 0) {
      const res = charge(s, cost, 'moradia', `Contas — ${where}`);
      if (res.ok) {
        p.late = 0;
        if (p.mortgage) {
          const m = p.mortgage;
          m.balance = Math.max(0, m.balance - (m.monthly - m.balance * m.rate));
          m.remaining -= 1;
          if (m.remaining <= 0 || m.balance < 1) { p.mortgage = null; notify(s, 'Imóvel quitado 🔑', `${where} está 100% pago.`, 'sucesso'); }
        }
      } else {
        p.late += 1;
        notify(s, 'Conta de imóvel atrasada ⚠️', `Sem saldo para ${where} (${brl(cost)}). ${3 - p.late} mês(es) até perder o imóvel.`, 'perigo');
        if (p.late >= 3) {
          drop(s, p.id);
          s.finance.creditScore = clamp(s.finance.creditScore - 150, 0, 1000);
          notify(s, p.owned ? 'Banco retomou o imóvel 😣' : 'Despejo 😣', `Você perdeu ${where} por falta de pagamento.`, 'perigo');
          continue;
        }
      }
    }
    // aluguel recebido
    if (p.tenant) {
      if (r.chance(0.05)) notify(s, 'Inquilino não pagou 😕', `${p.tenant.name} atrasou o aluguel de ${where} neste mês.`, 'alerta');
      else { earn(s, p.tenant.rent, 'renda_extra', `Aluguel recebido — ${where}`); p.earned += p.tenant.rent; }
      if (r.chance(0.03)) { notify(s, 'Inquilino saiu 📦', `${p.tenant.name} deixou ${where}. O anúncio continua no ar.`, 'info'); p.tenant = null; }
    }
  }
}

// ---------- Itens da casa ----------

export function itemReason(s: GameState, id: string): string | null {
  const h = ensureHome(s);
  const it = itemById(id);
  if (!it) return 'Item inválido.';
  if (!h.dwelling) return 'Na casa dos pais a decoração é da família. Alugue ou compre um lugar.';
  if ((h.items ?? []).includes(id)) return 'Você já tem.';
  if (it.need === 'casa' && !isHouseType(h.dwelling.type)) return 'Só cabe em casa, sobrado ou chácara.';
  if (it.need === 'proprio' && !h.dwelling.owned) return 'Só vale a pena em imóvel próprio.';
  return null;
}

export function buyItem(s: GameState, id: string, installments = 1): Res {
  const why = itemReason(s, id);
  if (why) return fail(why);
  const it = itemById(id);
  const res = charge(s, it.price, 'compras', it.name, installments > 1 ? { type: 'credito', installments } : { type: 'saldo' });
  if (!res.ok) return fail(res.error!);
  (ensureHome(s).items ??= []).push(id);
  s.needs.happiness = clamp(s.needs.happiness + 2 + Math.min(4, it.happy * 2));
  return ok(`${it.emoji} ${it.name} instalado${installments > 1 ? ` (${installments}x)` : ''}.`);
}

export const itemSellValue = (id: string) => Math.round(itemById(id).price * 0.4);

export function sellItem(s: GameState, id: string): Res {
  const h = ensureHome(s);
  if (!(h.items ?? []).includes(id)) return fail('Você não tem esse item.');
  const v = itemSellValue(id);
  h.items = (h.items ?? []).filter((x) => x !== id);
  earn(s, v, 'outros', `Venda de ${itemById(id).name}`);
  return ok(`${itemById(id).emoji} Vendido por ${brl(v)}.`);
}

export const ITEM_COUNT = HOME_ITEMS.length;
