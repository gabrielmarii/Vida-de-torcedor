// Alimentação: geladeira (despensa com validade), compras em mercados,
// comer em casa x fora, delivery, rotina automática de refeições e dieta.

import { cityById } from '../data/cities';
import { countryOf } from '../data/international';
import {
  AT_HOME, COOK, MARMITA, PLACES, PRODUCTS, SLOT_LABEL, STORES,
  placeById, productById, storeById,
  type FoodGroup, type FoodPlace, type FoodProduct, type FoodStore, type MealSlot,
} from '../data/food';
import { abroadCost } from './abroad';
import { fridgeFactor } from './housing';
import { chargeAny, doTimedAction, stayAt } from './sim';
import { DAY, HOUR, MIN, dayKey, hourOf, weekday } from './time';
import type { FoodState, GameState, Needs, PantryLot } from './types';
import { brl, clamp, notify, uid } from './util';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export type MealStyle = 'cozinhar' | 'economico' | 'medio' | 'turistao';

// ---------- Estado ----------

export function ensureFood(s: GameState): FoodState {
  if (s.food) return s.food;
  const f: FoodState = { pantry: [], workLunch: 'pf', homeMeal: 'cozinhar', fallbackOut: true, travelStyle: 'economico', autoShop: true, diet: 55, lastMeal: 0, log: [] };
  s.food = f;
  // despensa inicial: uma semana básica (saves antigos e jogos novos)
  for (const id of ['arroz', 'feijao', 'ovos', 'macarrao', 'pao-forma', 'leite', 'cafe-po', 'frutas', 'salada']) addLot(s, productById(id), 1);
  return f;
}

function addLot(s: GameState, p: FoodProduct, qty: number, arrives?: number) {
  const f = s.food!;
  const from = arrives ?? s.now;
  f.pantry.push({ id: uid(s, 'f'), productId: p.id, portions: p.portions * qty, expires: from + p.shelfDays * DAY * fridgeFactor(s), ...(arrives ? { arrives } : {}) });
}

export const livesWithParents = (s: GameState) => s.housingId === 'pais';
export const familySize = (s: GameState) => 1 + (s.relationship.status === 'casado' ? 1 : 0) + s.people.filter((p) => p.role === 'filho').length;
const atHome = (s: GameState) => !s.location.transit && s.location.cityId === s.character.homeCityId;

// ---------- Preços ----------

/** Custo de vida da comida na cidade (capitais/metrópoles um pouco mais caras). */
export function cityFoodFactor(cityId: string) {
  const c = cityById(cityId);
  const lvl = countryOf(c.country).costLevel;
  return lvl * (c.country === 'Brasil' ? (c.metro ? 1.08 : 0.95) : 1);
}

const r2 = (v: number) => Math.round(v * 100) / 100;
export const placePrice = (cityId: string, p: FoodPlace) => r2(p.price * cityFoodFactor(cityId));
export function productPrice(cityId: string, st: FoodStore, p: FoodProduct) {
  const fresh = p.fresh || p.group === 'verdura' ? st.freshMult ?? 1 : 1;
  return r2(p.price * st.mult * fresh * cityFoodFactor(cityId));
}

export const isOpenAt = (x: { open: number; close: number; days?: number[] }, t: number) => {
  const h = hourOf(t);
  if (x.days && !x.days.includes(weekday(t))) return false;
  return x.close > x.open ? h >= x.open && h < x.close : h >= x.open || h < x.close;
};

export const storeProducts = (st: FoodStore) => (st.only ? PRODUCTS.filter((p) => st.only!.includes(p.id)) : PRODUCTS);

/**
 * Custo estimado de comida por dia, em reais (café, almoço, jantar e um lanche),
 * já com o custo de vida da cidade. Usado no planejamento de viagens.
 */
export function mealDailyCost(cityId: string, style: MealStyle, travelers = 1) {
  const P = (id: string) => placeById(id).price;
  const base = {
    cozinhar: 26,
    economico: P('padaria-cafe') + 2 * P('pf') + 6,
    medio: P('padaria-cafe') + P('executivo') + P('lanchonete') + P('acai') / 2,
    turistao: 32 + P('executivo') + P('japones') + P('acai'),
  }[style];
  return Math.round(base * cityFoodFactor(cityId) * Math.max(1, travelers));
}

// ---------- Despensa ----------

const available = (l: PantryLot, t: number) => !l.arrives || l.arrives <= t;

export function pantryPortions(s: GameState, group: FoodGroup, t = s.now) {
  return ensureFood(s).pantry.filter((l) => available(l, t) && productById(l.productId).group === group).reduce((a, l) => a + l.portions, 0);
}

/** Tira porções do grupo (o que vence antes sai primeiro). Devolve a saúde média ou null se faltar. */
function take(s: GameState, group: FoodGroup, n: number): { health: number; names: string[] } | null {
  const f = ensureFood(s);
  if (pantryPortions(s, group) < n - 1e-9) return null;
  const lots = f.pantry.filter((l) => available(l, s.now) && productById(l.productId).group === group).sort((a, b) => a.expires - b.expires);
  let need = n;
  let h = 0;
  const names: string[] = [];
  for (const l of lots) {
    if (need <= 0) break;
    const use = Math.min(l.portions, need);
    l.portions = r2(l.portions - use);
    need -= use;
    const p = productById(l.productId);
    h += p.health * use;
    if (!names.includes(p.name)) names.push(p.name);
  }
  f.pantry = f.pantry.filter((l) => l.portions > 0.001);
  return { health: h / n, names };
}

/** Quantas refeições completas dá para cozinhar com o que tem em casa (1 pessoa). */
export const cookableMeals = (s: GameState) => Math.floor(Math.min(pantryPortions(s, 'base'), pantryPortions(s, 'proteina')));

// ---------- Refeição (efeitos) ----------

export function recordMeal(s: GameState, slot: MealSlot, desc: string, emoji: string, cost: number, satiety: number, health: number, happiness = 0, t = s.now) {
  const f = ensureFood(s);
  const n = s.needs;
  // comer cheio rende menos
  const gain = n.satiety > 75 ? satiety * 0.5 : satiety;
  n.satiety = clamp(n.satiety + gain);
  n.happiness = clamp(n.happiness + happiness);
  if (health < 0 && n.satiety > 95) n.health = clamp(n.health - 0.5);
  f.diet = clamp(f.diet + (clamp(50 + health * 20) - f.diet) * 0.08);
  f.lastMeal = t;
  f.log.unshift({ t, slot, desc, cost, emoji });
  if (f.log.length > 40) f.log.length = 40;
}

export function slotNow(t: number): MealSlot {
  const h = hourOf(t);
  if (h >= 5 && h < 10) return 'cafe';
  if (h >= 10 && h < 15) return 'almoco';
  if (h >= 18 && h < 23) return 'jantar';
  return 'lanche';
}

export function payFood(s: GameState, cityId: string, brlValue: number, desc: string) {
  const c = abroadCost(cityId, brlValue, s.now);
  return chargeAny(s, c.total, 'alimentacao', desc + c.note) ? c.total : null;
}

const full = (s: GameState) => s.needs.satiety >= 92;

// ---------- Ações do jogador ----------

/** Cozinha em casa para a família; cada marmita extra vai para a geladeira (vale 3 dias). */
export function cookMeal(s: GameState, marmitas = 0): Res {
  if (!atHome(s)) return fail('Só dá para cozinhar em casa.');
  if (full(s)) return fail('Você está cheio. Espere a fome voltar.');
  const fam = familySize(s);
  if (livesWithParents(s)) {
    recordMeal(s, slotNow(s.now), 'Comida de casa com a família', '🏠', 0, COOK.satiety, 1, 1);
    doTimedAction(s, 'refeicao', 'Almoçando com a família', 40);
    return ok('Comida de casa: saciedade +' + COOK.satiety + '.');
  }
  const need = fam + marmitas;
  if (cookableMeals(s) < need) return fail(`Faltam ingredientes: precisa de ${need} porção(ões) de arroz/macarrão/batata e ${need} de proteína. Vá ao mercado.`);
  const b = take(s, 'base', need)!;
  const p = take(s, 'proteina', need)!;
  const v = take(s, 'verdura', Math.min(need, pantryPortions(s, 'verdura')) || 1);
  const health = (b.health + p.health) / 2 + (v ? 1 : -0.5);
  for (let i = 0; i < marmitas; i++) addLot(s, MARMITA, 1);
  const what = [...b.names, ...p.names, ...(v?.names ?? [])].slice(0, 4).join(', ').toLowerCase();
  recordMeal(s, slotNow(s.now), `Cozinhou em casa (${what})`, '🍳', 0, COOK.satiety, health, 2);
  s.needs.stress = clamp(s.needs.stress - 2);
  doTimedAction(s, 'refeicao', marmitas ? `Cozinhando (+${marmitas} marmita${marmitas > 1 ? 's' : ''})` : 'Cozinhando e comendo', COOK.minutes + marmitas * COOK.perMarmita);
  return ok(`Comida caseira pronta${fam > 1 ? ` para ${fam}` : ''}${marmitas ? ` e ${marmitas} marmita(s) na geladeira` : ''}. ${v ? '' : 'Sem salada hoje.'}`.trim());
}

/** Come algo pronto da geladeira: café da manhã, lanche, congelado ou marmita. */
export function eatFromPantry(s: GameState, group: 'cafe' | 'lanche' | 'pronto' | 'marmita'): Res {
  if (!atHome(s)) return fail('A geladeira ficou em casa.');
  if (full(s)) return fail('Você está cheio.');
  const fam = group === 'cafe' && !livesWithParents(s) ? familySize(s) : 1;
  const got = livesWithParents(s) && group === 'cafe' ? { health: 0.5, names: ['Café da casa'] } : take(s, group, fam);
  if (!got) return fail(group === 'marmita' ? 'Nenhuma marmita pronta. Cozinhe a mais para guardar.' : 'Acabou. Compre no mercado.');
  const fx = AT_HOME[group];
  const slot: MealSlot = group === 'cafe' ? 'cafe' : group === 'lanche' ? 'lanche' : slotNow(s.now);
  recordMeal(s, slot, got.names.join(' + '), productById(group === 'marmita' ? 'marmita' : PRODUCTS.find((p) => p.group === group)!.id).emoji, 0, fx.satiety, got.health);
  doTimedAction(s, 'refeicao', group === 'cafe' ? 'Tomando café' : group === 'lanche' ? 'Beliscando algo' : 'Esquentando e comendo', fx.minutes);
  return ok(`${got.names.join(' + ')}: saciedade +${fx.satiety}.`);
}

export function placesOpen(s: GameState, delivery = false, t = s.now) {
  return PLACES.filter((p) => (delivery ? !!p.delivery : !!p.dineIn) && isOpenAt(p, t));
}

/** Come fora na cidade onde está (deslocamento a pé/app de 15 min incluso). */
export function eatOut(s: GameState, placeId: string): Res {
  if (s.location.transit) return fail('Você está em viagem.');
  const p = placeById(placeId);
  if (!p.dineIn) return fail('Esse só entrega.');
  if (!isOpenAt(p, s.now)) return fail(`${p.kind} fechado agora (abre ${p.open}h–${p.close % 24}h${p.days ? ', só quarta e domingo' : ''}).`);
  if (full(s)) return fail('Você está cheio.');
  const city = s.location.cityId;
  const paid = payFood(s, city, placePrice(city, p), `${p.name} — ${p.kind}`);
  if (paid === null) return fail('Sem saldo nem limite no cartão.');
  recordMeal(s, slotNow(s.now), `${p.name} (${p.kind})`, p.emoji, paid, p.satiety, p.health, p.happiness);
  doTimedAction(s, 'refeicao', `${p.emoji} ${p.name}`, p.minutes + 15);
  return ok(`${p.name}: ${brl(paid)}. Saciedade +${p.satiety}.`);
}

/** Pede pelo Rango: paga comida + taxa e espera a entrega. */
export function orderDelivery(s: GameState, placeId: string): Res {
  if (s.location.transit) return fail('Não dá para receber entrega em viagem.');
  const p = placeById(placeId);
  if (!p.delivery) return fail('Esse lugar não entrega.');
  if (!isOpenAt(p, s.now)) return fail(`Fechado agora (abre ${p.open}h).`);
  if (full(s)) return fail('Você está cheio.');
  const city = s.location.cityId;
  const fam = atHome(s) && !livesWithParents(s) && p.id !== 'pizza' ? familySize(s) : 1;
  const value = placePrice(city, p) * fam + p.delivery.fee;
  const paid = payFood(s, city, value, `Rango: ${p.name}${fam > 1 ? ` x${fam}` : ''} + entrega`);
  if (paid === null) return fail('Sem saldo nem limite no cartão.');
  recordMeal(s, slotNow(s.now), `${p.name} pelo Rango`, p.emoji, paid, p.satiety, p.health - 0.5, p.happiness);
  doTimedAction(s, 'refeicao', `Esperando o motoboy (${p.name})`, p.delivery.eta + 20);
  return ok(`Pedido feito: ${brl(paid)}. Chega em ~${p.delivery.eta} min.`);
}

export type Cart = Record<string, number>;

export function cartTotal(s: GameState, st: FoodStore, cart: Cart) {
  const city = s.character.homeCityId;
  return r2(Object.entries(cart).reduce((a, [id, q]) => a + productPrice(city, st, productById(id)) * q, 0));
}

/** Compra no mercado: leva o tempo da ida e volta (ou chega pelo app). */
export function buyGroceries(s: GameState, storeId: string, cart: Cart, opts: { silentTime?: boolean } = {}): Res {
  const st = storeById(storeId);
  const items = Object.entries(cart).filter(([, q]) => q > 0);
  if (!items.length) return fail('Carrinho vazio.');
  if (!st.online && !atHome(s)) return fail('Esse mercado fica na sua cidade.');
  if (!isOpenAt(st, s.now)) return fail(`${st.name} fechado agora (${st.open}h–${st.close}h${st.days ? ', quarta e domingo' : ''}).`);
  if (st.only && items.some(([id]) => !st.only!.includes(id))) return fail(`${st.name} não vende tudo isso.`);
  ensureFood(s);
  const goods = cartTotal(s, st, cart);
  if (st.online && goods < st.online.minOrder) return fail(`Pedido mínimo de ${brl(st.online.minOrder)}.`);
  const ride = st.far && !s.car ? 24 : 0;
  const total = r2(goods + (st.online?.fee ?? 0) + ride);
  if (!chargeAny(s, total, 'alimentacao', `${st.name}: compras${st.online ? ' + entrega' : ''}${ride ? ' + app ida e volta' : ''}`)) return fail('Sem saldo nem limite no cartão.');
  const arrives = st.online ? s.now + st.online.etaMin * MIN : undefined;
  for (const [id, q] of items) addLot(s, productById(id), q, arrives);
  if (!st.online && !opts.silentTime) doTimedAction(s, 'compras', `Compras no ${st.name.toLowerCase()}`, st.minutes);
  const n = items.reduce((a, [, q]) => a + q, 0);
  return ok(`${n} item(ns) por ${brl(total)}${st.online ? ` • entrega até ${new Date(arrives!).getUTCHours()}h` : ''}.`);
}

/** Carrinho para ~7 dias da família com o que falta em casa. */
export function weeklyCart(s: GameState, storeId = 'supermercado'): Cart {
  const st = storeById(storeId);
  const fam = familySize(s);
  const target: [FoodGroup, number, string[]][] = [
    ['base', 14 * fam, ['arroz', 'macarrao', 'batata']],
    ['proteina', 14 * fam, ['feijao', 'ovos', 'frango', 'carne']],
    ['verdura', 7 * fam, ['salada', 'legumes']],
    ['cafe', 7 * fam, ['pao-forma', 'leite', 'cafe-po', 'pao-frances']],
    ['lanche', 5 * fam, ['frutas', 'iogurte']],
  ];
  const cart: Cart = {};
  for (const [g, want, ids] of target) {
    const sell = ids.filter((id) => !st.only || st.only.includes(id));
    if (!sell.length) continue;
    let have = pantryPortions(s, g, s.now + 3 * HOUR);
    for (let i = 0; have < want && i < 12; i++) {
      const id = sell[i % sell.length];
      cart[id] = (cart[id] ?? 0) + 1;
      have += productById(id).portions;
    }
  }
  return cart;
}

export function setFoodPrefs(s: GameState, patch: Partial<Pick<FoodState, 'workLunch' | 'homeMeal' | 'fallbackOut' | 'travelStyle' | 'autoShop'>>): Res {
  Object.assign(ensureFood(s), patch);
  return ok('Rotina de alimentação atualizada.');
}

export function discardLot(s: GameState, lotId: string): Res {
  const f = ensureFood(s);
  f.pantry = f.pantry.filter((l) => l.id !== lotId);
  return ok('Jogado fora.');
}

// ---------- Rotina automática (chamada pelo relógio) ----------

const WORK_PLACE = { pf: 'pf', quilo: 'quilo', executivo: 'executivo' } as const;

/** Refeição automática no horário (7h30, 12h30, 19h30). */
export function autoMeal(s: GameState, slot: MealSlot, mt: number, working: boolean) {
  const f = ensureFood(s);
  if (mt - f.lastMeal < 150 * MIN) return; // já comeu há pouco
  if (s.needs.satiety >= 88) return;
  const city = s.location.cityId;
  const rec = (desc: string, emoji: string, cost: number, sat: number, health: number, happy = 0) => recordMeal(s, slot, desc, emoji, cost, sat, health, happy, mt);
  const eatPlace = (id: string, note = '') => {
    const p = placeById(id);
    const paid = payFood(s, city, placePrice(city, p), `${SLOT_LABEL[slot]}: ${p.name}${note}`);
    if (paid === null) return false;
    rec(`${p.name}${note}`, p.emoji, paid, p.satiety, p.health, p.happiness / 2);
    return true;
  };
  if (s.location.transit) {
    if (chargeAny(s, 26, 'alimentacao', 'Lanche na viagem')) rec('Lanche na viagem', '🥪', 26, 25, -1);
    return;
  }
  if (city !== s.character.homeCityId) {
    if (slot === 'cafe') {
      const st = stayAt(s, city, mt);
      if (st && (st.kind === 'hotel' || st.kind === 'pousada')) return rec(`Café da manhã do ${st.kind}`, '🥐', 0, 32, 1, 1);
      eatPlace('padaria-cafe');
      return;
    }
    const pick = f.travelStyle === 'economico' ? 'pf' : f.travelStyle === 'medio' ? (slot === 'almoco' ? 'quilo' : 'lanchonete') : slot === 'almoco' ? 'executivo' : 'japones';
    eatPlace(pick, ` em ${cityById(city).name}`);
    return;
  }
  if (livesWithParents(s)) {
    rec(slot === 'cafe' ? 'Café da manhã em casa' : working ? 'Marmita que a família preparou' : 'Comida de casa com a família', '🏠', 0, slot === 'cafe' ? 28 : 40, 1);
    return;
  }
  const fam = familySize(s);
  if (slot === 'cafe') {
    const got = take(s, 'cafe', fam);
    if (got) return rec(`Café em casa (${got.names.join(', ').toLowerCase()})`, '☕', 0, AT_HOME.cafe.satiety, got.health);
    if (f.fallbackOut && eatPlace('padaria-cafe')) return;
    return skipped(s, slot);
  }
  if (working) {
    if (f.workLunch === 'marmita') {
      const got = take(s, 'marmita', 1);
      if (got) return rec('Marmita levada de casa', '🍱', 0, AT_HOME.marmita.satiety, 1);
      if (eatPlace('pf', ' (esqueceu a marmita)')) return;
      return skipped(s, slot);
    }
    if (eatPlace(WORK_PLACE[f.workLunch], ' perto do trabalho')) return;
    return skipped(s, slot);
  }
  if (f.homeMeal === 'cozinhar') {
    if (cookableMeals(s) >= fam) {
      const b = take(s, 'base', fam)!;
      const p = take(s, 'proteina', fam)!;
      const v = take(s, 'verdura', Math.min(fam, pantryPortions(s, 'verdura')) || 1);
      return rec(`Comida caseira (${[...b.names, ...p.names].join(', ').toLowerCase()})`, '🍳', 0, COOK.satiety, (b.health + p.health) / 2 + (v ? 1 : -0.5), 1);
    }
    const ready = take(s, 'marmita', 1) ?? take(s, 'pronto', 1);
    if (ready) return rec(ready.names.join(' + '), '🍱', 0, AT_HOME.pronto.satiety, ready.health);
    if (f.fallbackOut && eatPlace(slot === 'almoco' ? 'pf' : 'lanchonete', ' (geladeira vazia)')) return;
    return skipped(s, slot);
  }
  if (f.homeMeal === 'delivery') {
    const p = placeById('marmitex');
    const paid = payFood(s, city, placePrice(city, p) * fam + p.delivery!.fee, `Rango: ${p.name}${fam > 1 ? ` x${fam}` : ''} + entrega`);
    if (paid !== null) return rec(`${p.name} pelo Rango`, p.emoji, paid, p.satiety, p.health - 0.5, 1);
    return skipped(s, slot);
  }
  if (eatPlace(slot === 'almoco' ? 'quilo' : 'pf')) return;
  skipped(s, slot);
}

function skipped(s: GameState, slot: MealSlot) {
  const k = 'fome-' + dayKey(s.now);
  if (s.counters[k]) return;
  s.counters[k] = 1;
  notify(s, 'Ficou sem comer 😣', `${SLOT_LABEL[slot]} pulado: sem comida em casa${ensureFood(s).fallbackOut ? ' e sem dinheiro para comer fora' : ''}. Vá ao mercado (Perfil › Alimentação).`, 'alerta');
}

/** Efeitos contínuos: dieta boa melhora a saúde; fome pesa no humor e na energia. */
export function foodNeeds(s: GameState, n: Needs, dtH: number) {
  const f = s.food;
  if (f) n.health += ((f.diet - 55) / 45) * 0.06 * dtH;
  if (n.satiety < 30) { n.energy -= 0.6 * dtH; n.stress += 0.4 * dtH; }
}

/** Aviso de fome (no máximo a cada 6h). */
export function hungerCheck(s: GameState) {
  if (s.needs.satiety >= 25) return;
  const last = s.counters['fome-aviso'] ?? 0;
  if (s.now - last < 6 * HOUR) return;
  s.counters['fome-aviso'] = s.now;
  notify(s, 'Barriga roncando 🍽️', 'Você está com fome. Coma algo: geladeira, restaurante ou Rango.', 'alerta');
}

/** Virada do dia: estraga o que venceu e repõe a despensa pelo app (se ligado). */
export function foodDaily(s: GameState) {
  const f = ensureFood(s);
  const spoiled = f.pantry.filter((l) => l.expires <= s.now);
  if (spoiled.length) {
    f.pantry = f.pantry.filter((l) => l.expires > s.now);
    const names = [...new Set(spoiled.map((l) => productById(l.productId).name.toLowerCase()))];
    notify(s, 'Estragou na geladeira 🤢', `Venceu e foi para o lixo: ${names.join(', ')}. Compre perto de usar.`, 'alerta');
  }
  for (const k of Object.keys(s.counters)) if (k.startsWith('fome-') && k !== 'fome-aviso' && k.slice(-10) < dayKey(s.now - 3 * DAY)) delete s.counters[k];
  if (!f.autoShop || livesWithParents(s)) return;
  const fam = familySize(s);
  const low = cookableMeals(s) < 3 * fam || pantryPortions(s, 'cafe') < 2 * fam;
  if (!low || !atHome(s)) return;
  const cart = weeklyCart(s, 'online');
  if (!Object.keys(cart).length) return;
  const t = s.now;
  // pedido feito de manhã cedo pelo app
  const r = buyGroceries(s, 'online', cart, { silentTime: true });
  if (r.ok) notify(s, 'Compra da semana 🛒', `Reposição automática pelo app: ${r.msg} Dá para economizar comprando no supermercado ou atacarejo (desligue em Perfil › Alimentação).`, 'info');
  else if (!s.counters['compra-falhou-' + dayKey(t)]) {
    s.counters['compra-falhou-' + dayKey(t)] = 1;
    notify(s, 'Compra do mercado recusada', `Não deu para repor a geladeira: ${r.msg}`, 'alerta');
  }
}

// ---------- Painel ----------

export function hungerLabel(sat: number) {
  if (sat >= 85) return { label: 'Cheio', emoji: '😌' };
  if (sat >= 55) return { label: 'Satisfeito', emoji: '🙂' };
  if (sat >= 30) return { label: 'Com fome', emoji: '😋' };
  if (sat >= 15) return { label: 'Faminto', emoji: '😣' };
  return { label: 'Fraco de fome', emoji: '🥴' };
}

export function dietLabel(d: number) {
  return d >= 70 ? 'Equilibrada' : d >= 50 ? 'Razoável' : d >= 35 ? 'Pesada' : 'Só besteira';
}

/** Gasto estimado por mês com o jeito de comer (dias úteis x folgas). */
export function monthlyFoodEstimate(s: GameState, plan: { workLunch: FoodState['workLunch']; homeMeal: FoodState['homeMeal'] }) {
  const city = s.character.homeCityId;
  const fam = familySize(s);
  if (livesWithParents(s)) return 0;
  const grocery = 8.5 * cityFoodFactor(city); // porção caseira média (arroz, feijão, proteína, salada)
  const cafe = 3.2 * cityFoodFactor(city);
  const price = (id: string) => placePrice(city, placeById(id));
  const work = s.job ? 22 : 0;
  const off = 30 - work;
  const lunchWork = plan.workLunch === 'marmita' ? grocery : price(WORK_PLACE[plan.workLunch]);
  const home = plan.homeMeal === 'cozinhar' ? grocery * fam : plan.homeMeal === 'delivery' ? price('marmitex') * fam + 6.99 : price('pf') * fam;
  return Math.round(30 * cafe * fam + work * (lunchWork + home) + off * 2 * home);
}

export { STORES, PLACES, PRODUCTS };
