// Boteco do Seu Valdir: o ponto fixo do torcedor na sua cidade.
// Cardápio e preços simulados, dono que aprende quem você é (freguesia), fiado com limite,
// mesa reservada para ver o jogo com a galera, eventos de resenha e rival na mesa.
// Integra: Alimentação (refeição registrada), Amizades (afinidade/vínculo), Dia de jogo
// (encontro "boteco"), Memórias, conquistas e a conta bancária.

import { scanFilter, scanFind } from './scan';
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { BOTECO, LEVELS, MENU, levelFor, menuById, nextLevel, type BotecoLevel } from '../data/boteco';
import { isClassic, isFinal } from './league';
import { pushEvent } from './events';
import { cityFoodFactor, recordMeal, slotNow } from './food';
import { earn } from './finance';
import { recordShared } from './friends';
import { unlock } from './achievements';
import { recordMemory, clubHue } from './memories';
import { addMoment, ensurePhone } from './phone';
import { personCity } from './people';
import { chargeAny, doTimedAction, statusAt } from './sim';
import { DAY, HOUR, MIN, dayKey, fmtDate, fmtDateTime, fmtTime, hourOf } from './time';
import type { Fixture, GameState } from './types';
import { R, brl, clamp, notify, uid } from './util';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });
const r2 = (v: number) => Math.round(v * 100) / 100;

// ---------- Estado ----------

export type ResStatus = 'ativa' | 'presente' | 'cumprida' | 'perdida' | 'cancelada';
export interface BotecoReservation {
  id: string;
  fixtureId: string;
  friendIds: string[];
  status: ResStatus;
  createdAt: number;
  /** consumo mínimo por pessoa (some com a freguesia) */
  minPerHead: number;
  reminded?: boolean;
  note?: string;
}

export interface BotecoLog { t: number; emoji: string; text: string }

export interface BotecoState {
  /** quanto Seu Valdir te conhece (0-100) */
  rapport: number;
  visits: number;
  gamesWatched: number;
  spent: number;
  /** fiado em aberto */
  tab: number;
  tabSince: number;
  /** fiado suspenso por atraso */
  tabBlocked: boolean;
  lastVisit: number;
  firstVisit: number;
  reservations: BotecoReservation[];
  /** jogos em que a promoção de dia de jogo já foi avisada */
  promoNoticed: string[];
  log: BotecoLog[];
  /** rodadas pagas / ganhas (história do balcão) */
  roundsPaid: number;
  roundsWon: number;
}

export function ensureBoteco(s: GameState): BotecoState {
  if (!s.boteco) {
    s.boteco = { rapport: 0, visits: 0, gamesWatched: 0, spent: 0, tab: 0, tabSince: 0, tabBlocked: false, lastVisit: 0, firstVisit: 0, reservations: [], promoNoticed: [], log: [], roundsPaid: 0, roundsWon: 0 };
  }
  return s.boteco;
}

const blog = (b: BotecoState, t: number, emoji: string, text: string) => {
  b.log.unshift({ t, emoji, text });
  if (b.log.length > 30) b.log.length = 30;
};

export const botecoLevel = (s: GameState): BotecoLevel => levelFor(ensureBoteco(s).rapport);
const homeCity = (s: GameState) => s.character.homeCityId;
const myFixture = (s: GameState, f: Fixture) => f.home === s.character.clubId || f.away === s.character.clubId;
const fixtureOf = (s: GameState, id: string) => s.league.fixtures.find((f) => f.id === id);

// ---------- Horário, promoção e preços ----------

export const botecoOpenAt = (t: number) => { const h = hourOf(t); return h >= BOTECO.open || h < BOTECO.closeNext; };

/** Jogo do seu time hoje: do meio-dia (6h antes) até 4h depois do apito. */
export function matchPromo(s: GameState, t = s.now): Fixture | null {
  const win = (f: Fixture) => t >= f.kickoff - 6 * HOUR && t <= f.kickoff + 4 * HOUR;
  return scanFind(s.league.fixtures, win, (f) => myFixture(s, f) && dayKey(f.kickoff) === dayKey(t) && win(f)) ?? null;
}

export function itemPrice(s: GameState, itemId: string, t = s.now): number {
  const it = menuById(itemId);
  const lvl = botecoLevel(s);
  const promo = it.kind === 'bebida' && it.units > 0 && matchPromo(s, t) ? 0.8 : 1;
  return r2(it.price * cityFoodFactor(homeCity(s)) * (1 - lvl.discount) * promo);
}

export const tabLimit = (s: GameState) => botecoLevel(s).tabLimit;

// ---------- Ir ao boteco agora ----------

export type Order = Record<string, number>;
export interface Quote { total: number; mine: number; heads: number; units: number; food: number; drink: number; qty: number; saideira: number }

export function friendsHere(s: GameState, ids: string[]) {
  return ids.map((id) => s.people.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p && (p.role === 'parceiro' || personCity(p, homeCity(s)) === homeCity(s)));
}

export function quoteOrder(s: GameState, order: Order, friendIds: string[], split: boolean): Quote {
  let food = 0, drink = 0, qty = 0, units = 0;
  for (const [id, q] of Object.entries(order)) {
    if (!q || q < 0) continue;
    const it = menuById(id);
    const v = itemPrice(s, id) * q;
    if (it.kind === 'bebida') drink += v; else food += v;
    qty += q;
    units += it.units * q;
  }
  const heads = 1 + friendsHere(s, friendIds).length;
  // Lenda do balcão: uma saideira por conta da casa
  const saideira = botecoLevel(s).id === 'lenda' && units > 0 ? Math.min(drink, itemPrice(s, 'chopp')) : 0;
  const total = Math.max(0, r2(food + drink - saideira));
  return { total, mine: split ? r2(total / heads) : total, heads, units: units / heads, food: r2(food), drink: r2(drink), qty, saideira };
}

export function whyNotNow(s: GameState): string | null {
  if (s.location.transit) return 'Você está viajando.';
  if (s.location.cityId !== homeCity(s)) return `O boteco fica na sua cidade (${cityNameOf(s)}). Volte para casa.`;
  if (!botecoOpenAt(s.now)) return `Fechado. O boteco abre às ${BOTECO.open}h e fecha às ${BOTECO.closeNext}h.`;
  if (s.activity && s.activity.until > s.now) return `Você está ocupado: ${s.activity.label}.`;
  return null;
}
const cityNameOf = (s: GameState) => cityById(homeCity(s)).name;

export function visitBoteco(s: GameState, order: Order, friendIds: string[], how: 'agora' | 'fiado', split: boolean): Res {
  const why = whyNotNow(s);
  if (why) return fail(why);
  const b = ensureBoteco(s);
  const q = quoteOrder(s, order, friendIds, split);
  if (q.qty <= 0) return fail('Escolha alguma coisa do cardápio.');
  const lvl = botecoLevel(s);
  if (how === 'fiado') {
    if (lvl.tabLimit <= 0) return fail('Seu Valdir ainda não te conhece o bastante para anotar na conta.');
    if (b.tabBlocked) return fail('Fiado suspenso: acerte a conta antiga primeiro.');
    if (b.tab + q.mine > lvl.tabLimit) return fail(`Passa do limite do fiado (${brl(lvl.tabLimit)}). Já tem ${brl(b.tab)} anotado.`);
  }
  const friends = friendsHere(s, friendIds);
  const names = Object.entries(order).filter(([, n]) => n > 0).map(([id, n]) => `${n}x ${menuById(id).name.toLowerCase()}`).join(', ');
  const drinkHeavy = q.drink >= q.food;
  if (how === 'agora') {
    if (!chargeAny(s, q.mine, drinkHeavy ? 'lazer' : 'alimentacao', `${BOTECO.name}: ${names}`)) return fail('Saldo insuficiente. Dá para pedir menos ou anotar no fiado.');
  } else {
    if (!b.tab) b.tabSince = s.now;
    b.tab = r2(b.tab + q.mine);
  }
  const t = s.now;
  b.spent = r2(b.spent + q.mine);
  b.visits += 1;
  b.lastVisit = t;
  const first = b.firstVisit === 0;
  if (first) b.firstVisit = t;
  // efeitos: refeição, humor e bebida
  let sat = 0, hp = 0, hap = 0, drinks = 0;
  for (const [id, n] of Object.entries(order)) {
    if (!n) continue;
    const it = menuById(id);
    sat += it.satiety * n; hp += it.health * n; hap += it.happiness * n; drinks += it.units * n;
  }
  recordMeal(s, slotNow(t), `Boteco do Seu Valdir: ${names}`, '🍻', q.mine, Math.min(70, sat / q.heads * 1.2), clamp(hp / q.heads, -3, 1), Math.min(12, hap * 0.7 + friends.length * 2), t);
  const n = s.needs;
  n.stress = clamp(n.stress - 4 - Math.min(6, friends.length * 1.5));
  const mine = drinks / q.heads;
  let extra = '';
  if (mine >= 5) { n.energy = clamp(n.energy - 10); n.health = clamp(n.health - 2); extra = ' Passou da conta: amanhã o corpo cobra.'; }
  else if (mine >= 3) n.energy = clamp(n.energy - 4);
  for (const p of friends) { p.affinity = clamp(p.affinity + 4); p.lastContact = t; }
  recordShared(s, friends.map((p) => p.id), 'role', 3);
  const gain = 1.5 + Math.min(4, q.total / 40) + Math.min(3, friends.length * 0.8) + (first ? 2 : 0);
  gainRapport(s, gain);
  blog(b, t, '🍻', `${friends.length ? `Com ${friends.length} ${friends.length === 1 ? 'pessoa' : 'pessoas'}: ` : ''}${names} (${brl(q.mine)}${how === 'fiado' ? ', fiado' : ''})`);
  ensurePhone(s);
  addMoment(s, 'social', friends.length ? 'Resenha no boteco com a galera' : 'Mesa no boteco do Seu Valdir', cityNameOf(s), '🍻', clubHue(s), 0.8 + Math.min(0.6, friends.length * 0.1));
  const minutes = Math.round(clamp(35 + q.qty * 8 + friends.length * 10, 40, 180));
  doTimedAction(s, 'social', drinks > 0 ? `${BOTECO.name}: resenha` : `Comendo no ${BOTECO.short}`, minutes);
  if (first) {
    recordMemory(s, { key: 'boteco-primeira', category: 'vida', title: 'A primeira mesa no boteco', desc: `Seu Valdir te serviu a primeira e perguntou para qual time você torce. Nascia ali um ponto fixo.`, place: BOTECO.name, art: '🍻', hue: clubHue(s), details: [{ label: 'Boteco', value: BOTECO.name }, { label: 'Dia', value: fmtDate(t) }] });
    unlock(s, 'boteco-primeira');
  }
  const saideira = q.saideira > 0 ? ` Saideira por conta da casa (−${brl(q.saideira)}).` : '';
  maybeVisitEvent(s, friends.length);
  return ok(`${BOTECO.owner} anotou: ${names}. ${brl(q.mine)}${how === 'fiado' ? ' no fiado' : ''}.${saideira}${extra}`);
}

function gainRapport(s: GameState, v: number) {
  const b = ensureBoteco(s);
  const before = levelFor(b.rapport);
  b.rapport = clamp(r2(b.rapport + v));
  const after = levelFor(b.rapport);
  if (after.min > before.min) {
    notify(s, `${after.emoji} Seu Valdir te promoveu`, `Agora você é "${after.name}" no ${BOTECO.name}. ${after.perk}`, 'sucesso');
    blog(b, s.now, after.emoji, `Subiu para ${after.name}`);
    if (after.id === 'fregues') { unlock(s, 'boteco-fregues'); recordMemory(s, { key: 'boteco-fregues', category: 'vida', title: 'Virei freguês do Seu Valdir', desc: 'Ele já te serve sem perguntar o pedido. Sua cerveja chega antes de você sentar.', place: BOTECO.name, art: '🤝', hue: clubHue(s), details: [{ label: 'Visitas', value: String(b.visits) }] }); }
    if (after.id === 'casa') { recordMemory(s, { key: 'boteco-casa', category: 'vida', title: 'Mesa cativa no boteco', desc: 'Uma plaquinha com seu nome na mesa do canto. Ninguém mais senta ali em dia de jogo.', place: BOTECO.name, art: '🏠', hue: clubHue(s), details: [{ label: 'Gasto total', value: brl(b.spent) }] }); }
    if (after.id === 'lenda') { unlock(s, 'boteco-lenda'); recordMemory(s, { key: 'boteco-lenda', category: 'vida', title: 'Lenda do balcão', desc: 'Seu Valdir pendurou sua foto na parede, ao lado do pôster do time. A saideira é sempre por conta da casa.', place: BOTECO.name, art: '🏆', hue: clubHue(s), details: [{ label: 'Jogos vistos aqui', value: String(b.gamesWatched) }] }); }
  }
}

// ---------- Fiado ----------

export function payTab(s: GameState, amount?: number): Res {
  const b = ensureBoteco(s);
  if (b.tab <= 0) return fail('Nada anotado no seu nome.');
  const v = Math.min(b.tab, r2(amount ?? b.tab));
  if (v <= 0) return fail('Valor inválido.');
  if (!chargeAny(s, v, 'alimentacao', `Fiado no ${BOTECO.name}`)) return fail('Saldo insuficiente para acertar a conta.');
  b.tab = r2(b.tab - v);
  if (b.tab <= 0.009) {
    b.tab = 0; b.tabSince = 0;
    const wasLate = b.tabBlocked;
    b.tabBlocked = false;
    gainRapport(s, wasLate ? 1 : 2.5);
    blog(b, s.now, '🧾', `Acertou o fiado (${brl(v)})`);
    unlock(s, 'boteco-conta-em-dia');
    return ok(`Conta zerada. ${BOTECO.owner} risca o caderno: "Cliente de palavra!"`);
  }
  blog(b, s.now, '🧾', `Pagou parte do fiado (${brl(v)})`);
  return ok(`Pagou ${brl(v)}. Ainda devem ${brl(b.tab)} no caderno.`);
}

// ---------- Reserva de mesa para o jogo ----------

export const activeReservations = (s: GameState) => ensureBoteco(s).reservations.filter((r) => r.status === 'ativa' || r.status === 'presente');
export const reservationFor = (s: GameState, fixtureId: string) => activeReservations(s).find((r) => r.fixtureId === fixtureId);

export function reservableFixtures(s: GameState, limit = 6): Fixture[] {
  const now = s.now;
  const near = (f: Fixture) => !f.played && f.kickoff > now && f.kickoff - now <= 40 * DAY;
  return scanFilter(s.league.fixtures, near, (f) => near(f) && myFixture(s, f))
    .sort((a, b) => a.kickoff - b.kickoff)
    .slice(0, limit);
}

export const minPerHead = (s: GameState) => (botecoLevel(s).min >= LEVELS[2].min ? 0 : 25);

/** Por que você não consegue chegar no boteco agora (ou null). */
function arriveBlock(s: GameState, t: number): string | null {
  if (s.location.transit) return 'em viagem';
  if (s.location.cityId !== homeCity(s)) return `fora de ${cityNameOf(s)}`;
  if (s.activity && s.activity.until > t && s.activity.kind !== 'bar-jogo') return s.activity.label.toLowerCase();
  const st = statusAt(s, t);
  if (st.status === 'trabalho') return 'no trabalho';
  return null;
}

export function reserveTable(s: GameState, fixtureId: string, friendIds: string[]): Res {
  const f = fixtureOf(s, fixtureId);
  if (!f || !myFixture(s, f)) return fail('Só dá para reservar mesa para jogos do seu time.');
  if (f.played || f.kickoff <= s.now) return fail('Esse jogo já começou.');
  if (reservationFor(s, fixtureId)) return fail('Você já reservou mesa para esse jogo.');
  if (s.tickets.some((tk) => tk.fixtureId === fixtureId && tk.status === 'valido')) return fail('Você tem ingresso para esse jogo: vai ver no estádio.');
  const b = ensureBoteco(s);
  const ids = friendsHere(s, friendIds).map((p) => p.id);
  const r: BotecoReservation = { id: uid(s, 'bt'), fixtureId, friendIds: ids, status: 'ativa', createdAt: s.now, minPerHead: minPerHead(s) };
  if (f.kickoff - s.now <= 45 * MIN) {
    const block = arriveBlock(s, s.now);
    if (block) return fail(`Dá tempo só se chegar já, mas você está ${block}.`);
    b.reservations.unshift(r);
    arrive(s, b, r, f, s.now);
    return ok(`${BOTECO.owner} guardou o melhor lugar na frente da TV. Bom jogo!`);
  }
  b.reservations.unshift(r);
  if (b.reservations.length > 24) b.reservations.length = 24;
  blog(b, s.now, '📅', `Reservou mesa: ${clubById(f.home).short} x ${clubById(f.away).short}`);
  const lvl = botecoLevel(s);
  const table = lvl.id === 'casa' || lvl.id === 'lenda' ? ' A mesa cativa já vem com a plaquinha.' : r.minPerHead ? ` Consumo mínimo de ${brl(r.minPerHead)} por pessoa.` : '';
  return ok(`Mesa reservada para ${fmtDateTime(f.kickoff)}.${table} Esteja em casa 45 min antes do apito.`);
}

export function cancelReservation(s: GameState, id: string): Res {
  const b = ensureBoteco(s);
  const r = b.reservations.find((x) => x.id === id && x.status === 'ativa');
  if (!r) return fail('Reserva não encontrada.');
  const f = fixtureOf(s, r.fixtureId);
  r.status = 'cancelada';
  const late = f ? f.kickoff - s.now < 3 * HOUR : false;
  if (late) { b.rapport = clamp(b.rapport - 2); blog(b, s.now, '😬', 'Desmarcou em cima da hora'); return ok('Reserva cancelada. Seu Valdir torceu o nariz: avisar em cima da hora custa 2 pontos de freguesia.'); }
  blog(b, s.now, '❎', 'Cancelou a reserva com antecedência');
  return ok('Reserva cancelada com antecedência. Sem problema.');
}

function arrive(s: GameState, b: BotecoState, r: BotecoReservation, f: Fixture, t: number) {
  const guests = friendsHere(s, r.friendIds);
  r.status = 'presente';
  s.activity = { kind: 'bar-jogo', label: `Vendo o jogo no ${BOTECO.name}`, start: t, until: f.kickoff + 125 * MIN };
  for (const p of guests) { p.affinity = clamp(p.affinity + 3); p.lastContact = t; }
  recordShared(s, guests.map((p) => p.id), 'jogo', 4);
  blog(b, t, '📺', `Chegou para ${clubById(f.home).short} x ${clubById(f.away).short}${guests.length ? ` com ${guests.length} ${guests.length === 1 ? 'pessoa' : 'pessoas'}` : ''}`);
  const lvl = botecoLevel(s);
  notify(s, `${BOTECO.emoji} Mesa pronta`, `${BOTECO.owner} ligou a TV em ${f.broadcast[0] ?? 'o jogo'}. ${lvl.id === 'casa' || lvl.id === 'lenda' ? 'A mesa cativa te espera.' : 'Sua mesa está na frente da TV.'}`, 'jogo');
}

function lose(s: GameState, b: BotecoState, r: BotecoReservation, f: Fixture | undefined, why: string) {
  r.status = 'perdida';
  r.note = why;
  b.rapport = clamp(b.rapport - 3);
  blog(b, s.now, '😕', `Furou a reserva (${why})`);
  notify(s, 'Furou a mesa do boteco 😕', `Você não apareceu (${why}). ${BOTECO.owner} guardou a mesa à toa: −3 de freguesia.${f ? ` O jogo ${clubById(f.home).short} x ${clubById(f.away).short} passou na TV de casa.` : ''}`, 'alerta');
}

/** A cada passo do relógio: chegada, lembretes e reservas furadas. */
export function botecoStep(s: GameState, _t0: number, t1: number) {
  const b = s.boteco;
  if (!b?.reservations.length) return;
  for (const r of b.reservations) {
    if (r.status !== 'ativa') continue;
    const f = fixtureOf(s, r.fixtureId);
    if (!f) { r.status = 'cancelada'; continue; }
    if (!r.reminded && f.kickoff - t1 <= 3 * HOUR && f.kickoff - t1 > 45 * MIN) {
      r.reminded = true;
      notify(s, `${BOTECO.emoji} Mesa reservada hoje`, `${clubById(f.home).short} x ${clubById(f.away).short} às ${fmtTime(f.kickoff)}. Esteja em casa às ${fmtTime(f.kickoff - 45 * MIN)}.`, 'jogo');
    }
    if (t1 < f.kickoff - 45 * MIN) continue;
    const block = arriveBlock(s, t1);
    if (!block) { arrive(s, b, r, f, t1); continue; }
    if (t1 > f.kickoff - 5 * MIN) lose(s, b, r, f, block);
  }
}

// ---------- Encontro antes do jogo (Dia de jogo) ----------

/** Esquenta no boteco da sua cidade em dia de jogo em casa: preço com desconto e freguesia. */
export function botecoMeetup(s: GameState, beers: number, guestIds: string[], t: number): { petisco: number; beer: number; note: string } {
  const b = ensureBoteco(s);
  const lvl = botecoLevel(s);
  const petisco = itemPrice(s, 'fritas', t);
  const beer = itemPrice(s, 'chopp', t);
  b.visits += 1;
  b.lastVisit = t;
  if (!b.firstVisit) b.firstVisit = t;
  gainRapport(s, 1.5 + Math.min(2, guestIds.length * 0.5));
  blog(b, t, '🍻', `Esquenta antes do jogo${beers ? ` (${beers} chopps)` : ''}`);
  return { petisco, beer, note: `${BOTECO.owner} te recebeu${lvl.min >= LEVELS[1].min ? ` (${lvl.name})` : ''}` };
}

// ---------- Fim de jogo no boteco ----------

export function botecoOnFullTime(s: GameState, f: Fixture, result: 'V' | 'E' | 'D', how: string) {
  const b = s.boteco;
  if (!b) return;
  const r = b.reservations.find((x) => x.fixtureId === f.id && x.status === 'presente');
  if (!r || how !== 'bar') return;
  r.status = 'cumprida';
  const guests = friendsHere(s, r.friendIds);
  const heads = 1 + guests.length;
  const lvl = botecoLevel(s);
  const classic = isClassic(f), final = isFinal(f);
  const rng = R(s);
  const perHead = Math.round((30 + rng.int(0, 18) + (classic ? 8 : 0) + (final ? 12 : 0)) * cityFoodFactor(homeCity(s)) * (1 - lvl.discount) * (matchPromo(s, f.kickoff) ? 0.88 : 1));
  const bill = Math.max(perHead, r.minPerHead) * heads;
  let rodada = 0;
  if (result === 'V' && lvl.min >= LEVELS[1].min) rodada = Math.min(bill, Math.round(10 * heads));
  const due = Math.max(0, bill - rodada);
  const paid = chargeAny(s, due, 'lazer', `Consumo no ${BOTECO.name}: ${clubById(f.home).short} x ${clubById(f.away).short}`);
  let tabNote = '';
  if (!paid) {
    if (!b.tab) b.tabSince = s.now;
    b.tab = r2(b.tab + due);
    tabNote = ` Sem saldo: ${BOTECO.owner} anotou ${brl(due)} no caderno.`;
    if (b.tab > lvl.tabLimit) { b.rapport = clamp(b.rapport - 4); tabNote += ' Passou do limite do fiado: −4 de freguesia.'; }
  }
  b.spent = r2(b.spent + (paid ? due : 0));
  b.gamesWatched += 1;
  b.lastVisit = s.now;
  if (b.firstVisit === 0) b.firstVisit = s.now;
  b.visits += 1;
  gainRapport(s, 3 + Math.min(3, guests.length * 0.7) + (result === 'V' ? 1.5 : 0));
  const n = s.needs;
  n.happiness = clamp(n.happiness + (result === 'V' ? 5 : result === 'D' ? 2 : 2));
  if (result === 'D') n.stress = clamp(n.stress - 3);
  for (const p of guests) { p.affinity = clamp(p.affinity + (result === 'V' ? 4 : 2)); p.lastContact = s.now; }
  recordShared(s, guests.map((p) => p.id), 'jogo', 4 + (classic ? 2 : 0));
  const score = `${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short}`;
  blog(b, s.now, result === 'V' ? '🎉' : result === 'D' ? '😞' : '😐', `${score}: conta ${brl(bill)}${rodada ? ` (rodada da casa −${brl(rodada)})` : ''}`);
  notify(s, `${BOTECO.emoji} Conta do boteco`, `${score}. Consumo ${brl(bill)} para ${heads} ${heads === 1 ? 'pessoa' : 'pessoas'}${rodada ? `, com rodada da casa de ${brl(rodada)} pela vitória` : ''}.${tabNote}`, 'dinheiro');
  ensurePhone(s);
  addMoment(s, 'resenha', `${result === 'V' ? 'Vitória' : result === 'D' ? 'Derrota' : 'Jogo'} no boteco: ${score}`, cityNameOf(s), result === 'V' ? '🎉' : '📺', clubHue(s), result === 'V' ? 1.4 : 0.9);
  if (b.gamesWatched === 1) recordMemory(s, { key: 'boteco-primeiro-jogo', category: 'vida', title: 'Primeiro jogo no boteco', desc: `${score} na TV do Seu Valdir, com ${guests.length ? 'a galera na mesa' : 'o balcão inteiro como torcida'}.`, place: BOTECO.name, art: '📺', hue: clubHue(s), details: [{ label: 'Placar', value: score }, { label: 'Companhia', value: guests.length ? guests.map((p) => p.name).join(', ') : 'balcão' }] });
  if (b.gamesWatched >= 5) unlock(s, 'boteco-mesa-cheia');
  if (result === 'V' && (classic || final)) recordMemory(s, { key: `boteco-vit-${f.id}`, category: 'vida', title: `${final ? 'Final' : 'Clássico'} vencido no boteco`, desc: `${score}. O boteco inteiro gritou o gol. ${BOTECO.owner} soltou foguete na calçada.`, place: BOTECO.name, art: '🎆', hue: clubHue(s), details: [{ label: 'Placar', value: score }, { label: 'Data', value: fmtDate(f.kickoff) }] });
  // rival na mesa ao lado depois de clássico/final
  if (classic || final || rng.chance(0.18)) rivalEvent(s, f, result, bill);
}

// ---------- Eventos ----------

function rivalEvent(s: GameState, f: Fixture, result: 'V' | 'E' | 'D', bill: number) {
  if (result === 'E') return;
  const opp = clubById(f.home === s.character.clubId ? f.away : f.home);
  const w = result === 'V';
  pushEvent(s, {
    title: w ? `Rival na mesa ao lado 😏` : `Rival zoando no balcão 😤`,
    emoji: '🍻',
    body: w ? `Um torcedor do ${opp.short} está de cabeça baixa na mesa ao lado. Seu Valdir olha para você, esperando o que vem.` : `Um torcedor do ${opp.short} comemora alto perto do caixa. Metade do boteco olha para você.`,
    options: w
      ? [
        { label: 'Zoar com respeito', action: 'boteco:vit-zoar', hint: 'Humor lá em cima, 35% de ele pagar uma rodada' },
        { label: 'Pagar uma gelada pro rival', action: 'boteco:vit-gelada', hint: 'Custa R$ 12, freguesia sobe' },
        { label: 'Só sorrir e pagar a conta', action: 'boteco:vit-quieto', hint: 'Sem confusão' },
      ]
      : [
        { label: 'Engolir e brindar mesmo assim', action: 'boteco:der-engolir', hint: 'Estresse cai, freguesia sobe' },
        { label: 'Revidar na brincadeira', action: 'boteco:der-revidar', hint: '45% de sobrar para você pagar uma rodada' },
        { label: 'Ir embora cedo', action: 'boteco:der-embora', hint: 'Sem treta, mas a galera estranha' },
      ],
    data: { fixtureId: f.id },
  });
  void bill;
}

function maybeVisitEvent(s: GameState, guests: number) {
  const r = R(s);
  if (!r.chance(0.28)) return;
  const lvl = botecoLevel(s);
  const pool: string[] = ['prosa', 'prosa'];
  if (lvl.min >= LEVELS[2].min) pool.push('saideira', 'saideira');
  if (guests > 0) pool.push('aposta');
  const kind = r.pick(pool);
  if (kind === 'prosa') {
    const club = clubById(s.character.clubId);
    pushEvent(s, {
      title: `${BOTECO.owner} puxa conversa 🗣️`, emoji: '🍻',
      body: `Limpando o balcão, ele solta: "Eu vi o ${club.short} de 2012 ao vivo, sabia? Quer ouvir a história?"`,
      options: [
        { label: 'Ouvir a história inteira', action: 'boteco:prosa-ouvir', hint: 'Humor e paixão pelo clube sobem' },
        { label: 'Acenar e voltar pra cerveja', action: 'boteco:prosa-acenar', hint: 'Sem compromisso' },
      ],
    });
  } else if (kind === 'saideira') {
    s.needs.happiness = clamp(s.needs.happiness + 3);
    gainRapport(s, 0.5);
    notify(s, `${BOTECO.emoji} Por conta da casa`, `${BOTECO.owner} colocou uma saideira na sua mesa: "Essa é do Valdir!"`, 'sucesso');
  } else {
    pushEvent(s, {
      title: 'Aposta no balcão 🎲', emoji: '🍻',
      body: 'Alguém lança: "Quem erra o placar do próximo jogo paga o chopp da mesa." A galera olha para você.',
      options: [
        { label: 'Aceitar a aposta', action: 'boteco:aposta-sim', hint: '50%: ganha ou paga uma rodada (R$ 36)' },
        { label: 'Recusar educadamente', action: 'boteco:aposta-nao', hint: 'Sem risco' },
      ],
    });
  }
}

export function resolveBotecoEvent(s: GameState, action: string, data?: Record<string, string | number>): string | null {
  if (!action.startsWith('boteco:')) return null;
  const b = ensureBoteco(s);
  const r = R(s);
  const n = s.needs;
  const key = action.slice(7);
  switch (key) {
    case 'prosa-ouvir': n.happiness = clamp(n.happiness + 6); s.fan.passion = clamp(s.fan.passion + 1); gainRapport(s, 2); blog(b, s.now, '🗣️', 'Ouviu as histórias do Seu Valdir'); return 'Meia hora de história, três "dessa vez eu não tava lá" e uma lição: torcedor de verdade escuta. +freguesia.';
    case 'prosa-acenar': return 'Você acenou. Seu Valdir deu de ombros e voltou a secar copo.';
    case 'aposta-sim': {
      if (r.chance(0.5)) { n.happiness = clamp(n.happiness + 5); gainRapport(s, 1); b.roundsWon += 1; blog(b, s.now, '🎲', 'Ganhou a aposta do chopp'); return 'Você acertou! A mesa inteira te pagou um chopp e o placar virou lenda do balcão.'; }
      if (!chargeAny(s, 36, 'lazer', `Rodada da aposta no ${BOTECO.name}`)) { b.tab = r2(b.tab + 36); if (!b.tabSince) b.tabSince = s.now; }
      b.roundsPaid += 1; n.happiness = clamp(n.happiness + 2); blog(b, s.now, '🎲', 'Perdeu a aposta e pagou a rodada'); return 'Errou o placar e pagou a rodada (R$ 36). Faz parte do jogo.';
    }
    case 'aposta-nao': return 'Você recusou. Ninguém te chamou de medroso (muito).';
    case 'vit-zoar': {
      n.happiness = clamp(n.happiness + 5); gainRapport(s, 2);
      if (r.chance(0.35)) { earn(s, 40, 'outros', 'Rival pagou a rodada no boteco'); b.roundsWon += 1; return 'Zoeira com respeito: o rival riu, ficou vermelho e pagou uma rodada (R$ 40 no seu bolso).'; }
      return 'Zoeira com respeito. Seu Valdir bateu no balcão: "Esse sabe perder e sabe ganhar!"';
    }
    case 'vit-gelada': { chargeAny(s, 12, 'lazer', 'Gelada para o rival'); gainRapport(s, 3); n.happiness = clamp(n.happiness + 4); b.roundsPaid += 1; return 'Pagou uma gelada pro rival. O boteco aplaudiu e a fama de gentleman corre a rua.'; }
    case 'vit-quieto': gainRapport(s, 1); return 'Só sorriso e a conta. Vitória silenciosa também é vitória.';
    case 'der-engolir': n.stress = clamp(n.stress - 4); gainRapport(s, 2); return 'Você brindou mesmo assim. Seu Valdir: "Futebol é isso, chora hoje, canta amanhã."';
    case 'der-revidar': {
      if (r.chance(0.45)) { if (!chargeAny(s, 40, 'lazer', 'Rodada da zoeira')) { b.tab = r2(b.tab + 40); if (!b.tabSince) b.tabSince = s.now; } b.roundsPaid += 1; n.happiness = clamp(n.happiness + 2); return 'A brincadeira voltou contra você e sobrou uma rodada (R$ 40) para a mesa do rival.'; }
      n.happiness = clamp(n.happiness + 4); return 'Você revidou na brincadeira e até o rival riu. Clima salvo.';
    }
    case 'der-embora': n.stress = clamp(n.stress - 1); return 'Você saiu cedo. A galera estranhou, mas respeitou.';
  }
  void data;
  return '';
}

// ---------- Diário ----------

export function botecoDaily(s: GameState) {
  const b = s.boteco;
  const t = s.now;
  // promoção de dia de jogo: Seu Valdir avisa quem já é conhecido
  const f = matchPromo(s, t) ?? s.league.fixtures.find((x) => myFixture(s, x) && !x.played && dayKey(x.kickoff) === dayKey(t));
  if (f && b && b.visits > 0 && !b.promoNoticed.includes(f.id) && botecoLevel(s).min >= LEVELS[1].min) {
    b.promoNoticed.push(f.id);
    if (b.promoNoticed.length > 20) b.promoNoticed.shift();
    notify(s, `${BOTECO.emoji} Promoção de dia de jogo`, `${BOTECO.owner}: "Hoje tem ${clubById(f.home).short} x ${clubById(f.away).short}! Chopp e caipirinha com 20% de desconto a partir do meio-dia."`, 'jogo');
  }
  if (!b) return;
  // freguesia esfria sem visita
  if (b.lastVisit && t - b.lastVisit > 14 * DAY && b.rapport > 0) b.rapport = clamp(r2(b.rapport - 0.3));
  // cobrança do fiado
  if (b.tab > 0 && b.tabSince) {
    const days = (t - b.tabSince) / DAY;
    if (days >= 7 && days < 7 + 1) notify(s, '🧾 Seu Valdir lembrou do caderno', `Tem ${brl(b.tab)} no seu nome há uma semana. Passe lá para acertar.`, 'alerta');
    if (days >= 21 && !b.tabBlocked) { b.tabBlocked = true; b.rapport = clamp(b.rapport - 8); notify(s, '🧾 Fiado suspenso', `Faz 3 semanas que ${brl(b.tab)} está pendurado. Seu Valdir suspendeu o fiado e a freguesia caiu (−8).`, 'perigo'); blog(b, t, '🚫', 'Fiado suspenso por atraso'); }
  }
}

export { nextLevel };
export { MENU, BOTECO, LEVELS };
