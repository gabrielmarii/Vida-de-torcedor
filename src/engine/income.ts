// Renda extra: bicos (agora ou agendados), desapego (venda de itens e ingressos),
// aluguel de quarto e monetização das redes. Tudo passa por finance.ts (earn/charge).
import { BRANDS, BUYERS, GIGS, TENANTS, gigById, type GigDef } from '../data/gigs';
import { EDU_ORDER } from '../data/jobs';
import { agenda } from './calendar';
import { earn, charge } from './finance';
import { doTimedAction, startActivity, statusAt } from './sim';
import { venueOf } from './world';
import { clubById } from '../data/clubs';
import { DAY, HOUR, MIN, dateParts, fmtDate, fmtTime, startOfDay, weekday } from './time';
import type { Commitment, GameState, GigOffer, IncomeState, OwnedItem, SponsorDeal } from './types';
import { R, brl, clamp, notify, uid } from './util';
import { audience, audienceQuality, ensureBoost, monetBanned, sponsorBanned } from './followers';

type Res = { ok: boolean; msg: string };
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export function ensureIncome(s: GameState): IncomeState {
  if (!s.income) s.income = { stats: {}, offers: [], listings: [], monetized: false, deals: [], log: [] };
  return s.income;
}

function stat(s: GameState, id: string) {
  const inc = ensureIncome(s);
  return (inc.stats[id] ??= { hours: 0, rating: 4.5, earned: 0, jobs: 0 });
}

const logIncome = (s: GameState, source: string, desc: string, value: number) => {
  const inc = ensureIncome(s);
  inc.log.unshift({ t: s.now, source, desc, value: Math.round(value * 100) / 100 });
  inc.log.length = Math.min(inc.log.length, 60);
};

/** Multiplicador do ganho pela nota (4,5 estrelas = 1,0). */
export const ratingMult = (rating: number) => clamp(0.75 + (rating - 3.5) * 0.25, 0.7, 1.2);

export const eduAtLeast = (s: GameState, lvl: GigDef['edu']) => !lvl || EDU_ORDER.indexOf(s.education.level) >= EDU_ORDER.indexOf(lvl);

export function gigBlocked(s: GameState, def: GigDef): string | null {
  if (def.car && !s.car) return 'Você precisa de um carro (Compras ou Viagens › Carro).';
  if (!eduAtLeast(s, def.edu)) return `Exige escolaridade mínima (${def.edu}).`;
  return null;
}

/** Algo na agenda (trabalho, jogo com ingresso, viagem...) ocupa esse intervalo? */
export function busyBetween(s: GameState, from: number, to: number, ignoreId?: string): string | null {
  if (s.location.transit && from <= s.now) return 'Você está em trânsito.';
  for (let t = from; t < to; t += 15 * MIN) {
    const st = statusAt(s, t);
    if (st.status === 'trabalho' || st.absentFromWork) return 'Conflita com o seu expediente.';
  }
  const hit = agenda(s, from, to).find((i) => i.blocking && !i.allDay && i.kind !== 'atividade' && i.kind !== 'trabalho' && i.start < to && i.end > from && i.ref !== ignoreId);
  return hit ? `Conflita com: ${hit.title}.` : null;
}

function applyEffects(s: GameState, def: GigDef, hours: number) {
  const n = s.needs;
  n.energy = clamp(n.energy - def.energy * hours);
  n.stress = clamp(n.stress + def.stress * hours);
  n.satiety = clamp(n.satiety - 3 * hours);
  if (def.health) n.health = clamp(n.health + def.health * hours);
}

function rate(s: GameState, id: string, delta: number) {
  const st = stat(s, id);
  st.rating = clamp(Math.round((st.rating + delta) * 100) / 100, 1, 5);
}

// ---------- Bicos na hora ----------

export function gigEstimate(s: GameState, def: GigDef, hours: number) {
  const m = ratingMult(s.income?.stats[def.id]?.rating ?? 4.5);
  const lo = def.hourly[0] * hours * m * (1 - def.fee);
  const hi = def.hourly[1] * hours * m * (1 - def.fee);
  return [Math.round(lo), Math.round(hi)] as const;
}

export function doGigNow(s: GameState, gigId: string, hours: number): Res {
  const def = gigById(gigId);
  if (!def || def.mode !== 'agora') return fail('Bico indisponível.');
  const block = gigBlocked(s, def);
  if (block) return fail(block);
  if (s.needs.energy < 25) return fail('Você está sem energia para trabalhar. Descanse primeiro.');
  const busy = busyBetween(s, s.now, s.now + hours * HOUR);
  if (busy) return fail(busy);
  const r = R(s);
  const st = stat(s, def.id);
  let gross = r.int(def.hourly[0] * 100, def.hourly[1] * 100) / 100 * hours * ratingMult(st.rating);
  let extra = '';
  // combustível e desgaste do carro
  if (def.id === 'corrida' && s.car) {
    const km = hours * 24;
    const liters = km / s.car.kmPerL;
    if (s.car.fuel < liters) return fail(`Combustível insuficiente: faltam ${(liters - s.car.fuel).toFixed(0)} L para ${hours}h de corridas.`);
    s.car.fuel -= liters;
    s.car.km += km;
    s.car.condition = clamp(s.car.condition - hours * 0.6);
    extra = ` Gastou ${liters.toFixed(1)} L.`;
    if (r.chance(0.035 * hours)) {
      const fine = r.pick([130.16, 195.23]);
      if (charge(s, fine, 'transporte', 'Multa de trânsito durante corridas').ok) extra += ` Multa de ${brl(fine, true)}.`;
      rate(s, def.id, -0.1);
    }
    if (r.chance(0.03 * hours)) {
      if (charge(s, 180, 'transporte', 'Pneu furado durante corridas').ok) extra += ' Pneu furado: R$ 180.';
    }
  }
  if (def.id === 'entrega') {
    if (r.chance(0.03 * hours)) {
      s.needs.health = clamp(s.needs.health - 8);
      charge(s, 120, 'saude', 'Reparo/curativo após queda na entrega');
      extra += ' Você caiu da moto: -8 saúde e R$ 120.';
    } else if (r.chance(0.015 * hours)) {
      gross *= 0.5;
      extra += ' Mochila roubada no meio do turno: perdeu metade do ganho.';
    }
  }
  const bad = r.chance(0.12);
  if (bad) gross *= 0.85;
  const net = Math.round(gross * (1 - def.fee) * 100) / 100;
  earn(s, net, 'renda_extra', `Bico: ${def.name} (${hours}h)`);
  applyEffects(s, def, hours);
  st.hours += hours;
  st.jobs += 1;
  st.earned += net;
  rate(s, def.id, bad ? -0.12 : r.normal(0.03, 0.08));
  logIncome(s, def.id, `${def.name} (${hours}h)`, net);
  doTimedAction(s, 'bico', `${def.emoji} ${def.name}`, hours * 60);
  return ok(`${def.emoji} ${hours}h de ${def.name}: +${brl(net, true)} (após taxa).${extra}`);
}

// ---------- Ofertas agendadas ----------

function offerSlot(s: GameState, r: ReturnType<typeof R>, def: GigDef) {
  // dia 1..7, horário conforme o tipo
  const day = startOfDay(s.now) + r.int(1, 7) * DAY;
  if (def.id === 'evento') {
    let d = day;
    while (weekday(d) !== 5 && weekday(d) !== 6) d += DAY;
    return d + 19 * HOUR;
  }
  if (def.id === 'aulas') return day + r.pick([17, 18, 19]) * HOUR;
  return day + r.pick([9, 10, 14, 15, 19]) * HOUR;
}

function pushOffer(s: GameState, o: Omit<GigOffer, 'id' | 'status' | 'expires'>) {
  const inc = ensureIncome(s);
  inc.offers.push({ ...o, id: uid(s, 'bo'), status: 'aberta', expires: o.start - 2 * HOUR });
}

export function refreshGigOffers(s: GameState) {
  const inc = ensureIncome(s);
  const r = R(s);
  inc.offers = inc.offers.filter((o) => !(o.status === 'aberta' && o.expires < s.now) && !(o.status !== 'aceita' && o.status !== 'aberta' && s.now - o.end > 3 * DAY) && !(o.status === 'aceita' && s.now > o.end + DAY));
  const home = s.character.homeCityId;
  // jogos em casa do seu time (vendedor no estádio)
  const my = s.character.clubId;
  for (const f of s.league.fixtures) {
    if (f.played || f.home !== my || f.kickoff < s.now + 6 * HOUR || f.kickoff > s.now + 8 * DAY) continue;
    const v = venueOf(f);
    if (v.cityId !== s.location.cityId && v.cityId !== home) continue;
    if (inc.offers.some((o) => o.fixtureId === f.id)) continue;
    const cost = r.int(9, 18) * 10;
    pushOffer(s, { gigId: 'estadio', title: `Vender no ${v.stadium}: ${clubById(f.home).short} x ${clubById(f.away).short}`, start: f.kickoff - 3 * HOUR, end: f.kickoff, pay: Math.round(cost * 1.85), tips: 0, cityId: v.cityId, fixtureId: f.id, cost });
  }
  let guard = 0;
  while (inc.offers.filter((o) => o.status === 'aberta').length < 4 && guard++ < 14) {
    const defs = GIGS.filter((g) => g.mode === 'agenda' && g.id !== 'estadio' && eduAtLeast(s, g.edu));
    if (!defs.length) break;
    const def = r.pick(defs);
    const start = offerSlot(s, r, def);
    const hours = r.pick(def.hours);
    const end = start + hours * HOUR;
    if (busyBetween(s, start, end) || inc.offers.some((o) => o.status !== 'recusada' && o.status !== 'perdida' && o.start < end && o.end > start)) continue;
    const eduBonus = EDU_ORDER.indexOf(s.education.level) >= 3 ? 1.35 : 1;
    const base = r.int(def.hourly[0] * 100, def.hourly[1] * 100) / 100 * hours * (def.id === 'freela' ? eduBonus : 1);
    const tips = def.id === 'evento' ? r.int(40, 120) : 0;
    const titles: Record<string, string[]> = {
      freela: ['Logo para a padaria do bairro', 'Texto para site de uma loja', 'Ajuste num site em WordPress', 'Edição de vídeo de aniversário', 'Planilha de controle para uma oficina'],
      aulas: ['Reforço de matemática (ensino médio)', 'Aula de inglês para adultos', 'Reforço de redação para o vestibular'],
      evento: ['Extra no casamento do salão Villa Verde', 'Garçom na festa de formatura', 'Segurança no show do bar Esquina 21'],
    };
    pushOffer(s, { gigId: def.id, title: r.pick(titles[def.id] ?? [def.name]), start, end, pay: Math.round(base * (1 - def.fee)), tips, cityId: home });
  }
}

export function acceptOffer(s: GameState, offerId: string): Res {
  const inc = ensureIncome(s);
  const o = inc.offers.find((x) => x.id === offerId);
  if (!o || o.status !== 'aberta') return fail('Oferta indisponível.');
  if (o.start < s.now + 30 * MIN) return fail('Já está em cima da hora.');
  const busy = busyBetween(s, o.start, o.end);
  if (busy) return fail(busy);
  if (o.cost && s.finance.balance < o.cost) return fail(`Você precisa de ${brl(o.cost)} para comprar o estoque.`);
  const c: Commitment = { id: uid(s, 'c'), kind: 'bico', title: `${gigById(o.gigId).emoji} ${o.title}`, start: o.start, end: o.end, cityId: o.cityId, payload: { offerId: o.id }, done: false, blocking: true };
  s.commitments.push(c);
  o.status = 'aceita';
  return ok(`Aceito! ${fmtDate(o.start)} às ${fmtTime(o.start)} entrou na sua agenda.`);
}

export function declineOffer(s: GameState, offerId: string): Res {
  const o = ensureIncome(s).offers.find((x) => x.id === offerId);
  if (!o) return fail('Oferta não encontrada.');
  if (o.status === 'aceita') {
    s.commitments = s.commitments.filter((c) => c.payload?.offerId !== o.id);
    if (o.start - s.now < 24 * HOUR) rate(s, o.gigId, -0.3);
    o.status = 'recusada';
    return ok(o.start - s.now < 24 * HOUR ? 'Cancelado em cima da hora: sua nota caiu um pouco.' : 'Bico cancelado.');
  }
  o.status = 'recusada';
  return ok('Oferta recusada.');
}

/** Chamado pelo relógio quando começa um bico agendado. */
export function runGigCommitment(s: GameState, c: Commitment) {
  const inc = ensureIncome(s);
  const o = inc.offers.find((x) => x.id === c.payload?.offerId);
  if (!o || o.status !== 'aceita') return;
  const def = gigById(o.gigId);
  const remote = o.gigId === 'freela';
  if (!remote && (s.location.transit || s.location.cityId !== o.cityId)) {
    o.status = 'perdida';
    rate(s, def.id, -0.5);
    notify(s, 'Você faltou ao bico', `"${o.title}" aconteceu sem você. A nota de ${def.name} caiu.`, 'alerta');
    return;
  }
  const r = R(s);
  const hours = (o.end - o.start) / HOUR;
  const st = stat(s, def.id);
  let gain: number;
  let msg = '';
  if (o.cost) {
    if (!charge(s, o.cost, 'compras', `Estoque para vender no estádio`).ok) {
      o.status = 'perdida';
      notify(s, 'Sem dinheiro para o estoque', 'Você perdeu a vaga de vendedor no estádio.', 'alerta');
      return;
    }
    const f = s.league.fixtures.find((x) => x.id === o.fixtureId);
    const crowd = clamp((f?.attendance ?? 20000) / 35000, 0.5, 1.5);
    const revenue = Math.max(0, Math.round(o.cost * r.normal(1.85 * crowd, 0.4) * ratingMult(st.rating)));
    gain = revenue;
    msg = `Vendeu ${brl(revenue)} (estoque ${brl(o.cost)}): ${revenue >= o.cost ? 'lucro' : 'prejuízo'} de ${brl(Math.abs(revenue - o.cost))}.`;
    s.fan.passion = clamp(s.fan.passion + 1);
  } else {
    gain = Math.round((o.pay * r.normal(1, 0.06) * ratingMult(st.rating) + o.tips * r.next()) * 100) / 100;
    msg = `Recebeu ${brl(gain, true)}${o.tips ? ' (com gorjeta)' : ''}.`;
  }
  if (r.chance(0.08) && !o.cost) {
    gain *= 0.8;
    msg += ' O cliente atrasou parte do pagamento (-20%).';
    rate(s, def.id, -0.1);
  } else rate(s, def.id, r.normal(0.04, 0.06));
  earn(s, gain, 'renda_extra', `Bico: ${o.title}`);
  applyEffects(s, def, hours);
  st.hours += hours;
  st.jobs += 1;
  st.earned += gain - (o.cost ?? 0);
  logIncome(s, def.id, o.title, gain - (o.cost ?? 0));
  o.status = 'feita';
  startActivity(s, 'bico', `${def.emoji} ${o.title}`, hours * 60);
  notify(s, 'Bico em andamento', `${o.title}. ${msg}`, 'dinheiro');
}

// ---------- Desapego: itens e ingressos ----------

export const marketValue = (it: OwnedItem) => Math.max(5, Math.round(it.value * 0.6));

export function sellableItems(s: GameState) {
  const inc = ensureIncome(s);
  return s.inventory.filter((i) => i.value > 0 && i.category !== 'ingresso' && !inc.listings.some((l) => l.ownedId === i.id));
}

const COLLECTIBLE = ['camisa', 'cachecol', 'bola', 'autografo', 'historico', 'oficial', 'foto'];

function removeItem(s: GameState, ownedId: string) {
  const it = s.inventory.find((i) => i.id === ownedId);
  s.inventory = s.inventory.filter((i) => i.id !== ownedId);
  if (it && COLLECTIBLE.includes(it.category)) s.fan.passion = clamp(s.fan.passion - 1);
}

export function listItem(s: GameState, ownedId: string, ask: number): Res {
  const inc = ensureIncome(s);
  const it = s.inventory.find((i) => i.id === ownedId);
  if (!it) return fail('Item não encontrado.');
  if (inc.listings.length >= 6) return fail('Máximo de 6 anúncios ativos.');
  if (!(ask > 0)) return fail('Informe um preço.');
  inc.listings.push({ id: uid(s, 'ln'), ownedId, name: it.name, emoji: it.category === 'eletronico' ? '📱' : it.category === 'camisa' ? '👕' : '📦', ask: Math.round(ask), market: marketValue(it), listedAt: s.now, views: 0 });
  return ok('Anúncio publicado. Ofertas chegam nos próximos dias.');
}

export function quickSell(s: GameState, ownedId: string): Res {
  const it = s.inventory.find((i) => i.id === ownedId);
  if (!it) return fail('Item não encontrado.');
  const v = Math.round(it.value * 0.4);
  earn(s, v, 'outros', `Venda rápida (brechó): ${it.name}`);
  ensureIncome(s).listings = ensureIncome(s).listings.filter((l) => l.ownedId !== ownedId);
  removeItem(s, ownedId);
  logIncome(s, 'desapego', `Brechó: ${it.name}`, v);
  return ok(`Vendido ao brechó por ${brl(v)}.`);
}

export function cancelListing(s: GameState, id: string): Res {
  const inc = ensureIncome(s);
  inc.listings = inc.listings.filter((l) => l.id !== id);
  return ok('Anúncio removido.');
}

export function takeOffer(s: GameState, id: string, accept: boolean): Res {
  const inc = ensureIncome(s);
  const l = inc.listings.find((x) => x.id === id);
  if (!l?.offer) return fail('Sem oferta.');
  if (!accept) {
    l.offer = undefined;
    return ok('Oferta recusada.');
  }
  const { value, who } = l.offer;
  earn(s, value, 'outros', `Venda: ${l.name} (${who})`);
  removeItem(s, l.ownedId);
  inc.listings = inc.listings.filter((x) => x.id !== id);
  logIncome(s, 'desapego', l.name, value);
  return ok(`Vendido para ${who} por ${brl(value)}.`);
}

export function ticketResaleOffer(s: GameState, ticketId: string) {
  const t = s.tickets.find((x) => x.id === ticketId);
  const f = t && s.league.fixtures.find((x) => x.id === t.fixtureId);
  if (!t || !f || t.status !== 'valido' || f.kickoff < s.now + 3 * HOUR) return null;
  const att = f.attendance ?? 0;
  const demand = f.comp === 'brasileirao' ? 0.95 : 1.05;
  return Math.round(t.price * clamp(demand + att / 400000, 0.8, 1.3) * 0.92);
}

export function resellTicket(s: GameState, ticketId: string): Res {
  const v = ticketResaleOffer(s, ticketId);
  const t = s.tickets.find((x) => x.id === ticketId);
  if (!v || !t) return fail('Este ingresso não pode ser repassado (jogo muito próximo ou ingresso inválido).');
  earn(s, Math.min(v, t.price), 'outros', 'Repasse oficial de ingresso');
  if (v > t.price) earn(s, v - t.price, 'renda_extra', 'Lucro no repasse de ingresso');
  s.tickets = s.tickets.filter((x) => x.id !== ticketId);
  logIncome(s, 'ingresso', 'Repasse de ingresso', v);
  return ok(`Ingresso repassado por ${brl(v)} (taxa de 8% já descontada).`);
}

// ---------- Aluguel de quarto ----------

export const ROOM_RENT: Record<string, number> = { apto: 900, casa: 1300 };
export const canRentRoom = (s: GameState) => !!ROOM_RENT[s.housingId];

export function rentRoom(s: GameState): Res {
  const inc = ensureIncome(s);
  if (inc.room) return fail('Você já tem um inquilino.');
  if (!canRentRoom(s)) return fail('Só dá para alugar quarto vago em apartamento ou casa.');
  const r = R(s);
  inc.room = { since: s.now, rent: ROOM_RENT[s.housingId] + r.int(-5, 5) * 20, tenant: r.pick(TENANTS), late: 0 };
  s.needs.happiness = clamp(s.needs.happiness - 3);
  return ok(`${inc.room.tenant} é o novo inquilino: ${brl(inc.room.rent)}/mês.`);
}

export function endRoom(s: GameState): Res {
  const inc = ensureIncome(s);
  if (!inc.room) return fail('Sem inquilino.');
  inc.room = undefined;
  s.needs.happiness = clamp(s.needs.happiness + 2);
  return ok('Contrato encerrado. A casa é toda sua de novo.');
}

// ---------- Redes sociais ----------

export const MONETIZE_AT = 1000;
export const DEAL_AT = 400;

export function monetizeNow(s: GameState): Res {
  const inc = ensureIncome(s);
  if (s.phone.followers < MONETIZE_AT) return fail(`Precisa de ${MONETIZE_AT} seguidores (você tem ${s.phone.followers}).`);
  if (monetBanned(s)) return fail(`Monetização bloqueada pela Fotorcida até ${fmtDate(ensureBoost(s).monetBanUntil!)}.`);
  inc.monetized = true;
  return ok('Monetização ativada! Os anúncios pagam todo dia 3.');
}

export function adEstimate(s: GameState) {
  const posts30 = s.phone.posts.filter((p) => s.now - p.t < 30 * DAY).length;
  // anúncios pagam por quem vê: seguidores comprados quase não contam
  return Math.round(audience(s) * 0.015 * clamp(posts30 / 4, 0.2, 1.5));
}

export function doSponsor(s: GameState, dealId: string): Res {
  const inc = ensureIncome(s);
  const d = inc.deals.find((x) => x.id === dealId);
  if (!d || d.status !== 'oferta') return fail('Proposta indisponível.');
  if (d.expires < s.now) return fail('Proposta expirada.');
  const r = R(s);
  d.status = 'paga';
  // a marca confere o engajamento: audiência inflada paga metade
  const q = audienceQuality(s);
  if (q < 0.6 && r.chance(0.65 - q)) {
    const pay = Math.round(d.pay * 0.5);
    earn(s, pay, 'renda_extra', `Publi: ${d.brand} (renegociada)`);
    logIncome(s, 'redes', `Publi ${d.brand}`, pay);
    const b = ensureBoost(s);
    b.heat = clamp(b.heat + 8);
    s.fan.reputation = clamp(s.fan.reputation - 2);
    s.needs.stress = clamp(s.needs.stress + 6);
    doTimedAction(s, 'bico', `📸 Publi para ${d.brand}`, 45);
    return ok(`${d.brand} viu que quase ninguém curte seus posts e pagou só metade: +${brl(pay)}.`);
  }
  earn(s, d.pay, 'renda_extra', `Publi: ${d.brand}`);
  logIncome(s, 'redes', `Publi ${d.brand}`, d.pay);
  s.needs.stress = clamp(s.needs.stress + 3);
  doTimedAction(s, 'bico', `📸 Publi para ${d.brand}`, 45);
  if (r.chance(0.15)) {
    s.phone.followers = Math.round(s.phone.followers * 0.97);
    s.fan.reputation = clamp(s.fan.reputation - 3);
    return ok(`Publi feita (+${brl(d.pay)}), mas a torcida achou forçado: perdeu seguidores e reputação.`);
  }
  s.fan.reputation = clamp(s.fan.reputation - 0.5);
  return ok(`Publi para ${d.brand}: +${brl(d.pay)}.`);
}

export function declineSponsor(s: GameState, dealId: string) {
  const d = ensureIncome(s).deals.find((x) => x.id === dealId);
  if (d) d.status = 'perdida';
}

// ---------- Ciclo diário ----------

export function incomeDaily(s: GameState) {
  const inc = ensureIncome(s);
  const r = R(s);
  const { d } = dateParts(s.now);
  if (weekday(s.now) === 1 || inc.offers.filter((o) => o.status === 'aberta').length < 2) refreshGigOffers(s);
  // anúncios do desapego
  for (const l of inc.listings) {
    if (l.offer && l.offer.expires < s.now) l.offer = undefined;
    if (s.now - l.listedAt > 30 * DAY) {
      notify(s, 'Anúncio expirou', `"${l.name}" ficou 30 dias sem vender e saiu do ar.`, 'info');
      l.ask = -1;
      continue;
    }
    l.views += r.int(2, 14);
    if (l.offer) continue;
    const ratio = l.ask / l.market;
    const p = ratio <= 0.8 ? 0.6 : ratio <= 1 ? 0.35 : ratio <= 1.3 ? 0.12 : 0.03;
    if (r.chance(p)) {
      const who = r.pick(BUYERS);
      const value = Math.round(l.ask * r.pick([0.82, 0.9, 0.95, 1]));
      l.offer = { value, who, expires: s.now + 3 * DAY };
      notify(s, 'Oferta no seu anúncio 🏷️', `${who} oferece ${brl(value)} por "${l.name}".`, 'dinheiro');
    }
  }
  inc.listings = inc.listings.filter((l) => l.ask > 0);
  inc.deals = inc.deals.filter((x) => !(x.status !== 'oferta' && s.now - x.expires > 20 * DAY) && !(x.status === 'oferta' && x.expires < s.now));
  // aluguel do quarto (dia 5)
  if (inc.room && !canRentRoom(s)) inc.room = undefined;
  if (inc.room && d === 5) {
    const room = inc.room;
    if (r.chance(0.04)) {
      inc.room = undefined;
      notify(s, 'Inquilino saiu', `${room.tenant} desocupou o quarto. Anuncie de novo quando quiser.`, 'alerta');
    } else if (r.chance(0.08)) {
      room.late += 1;
      notify(s, 'Inquilino atrasou', `${room.tenant} pediu uns dias para pagar o aluguel.`, 'alerta');
    } else {
      const v = room.rent * (1 + room.late);
      room.late = 0;
      earn(s, v, 'renda_extra', `Aluguel do quarto — ${room.tenant}`);
      logIncome(s, 'imovel', `Aluguel — ${room.tenant}`, v);
      s.needs.stress = clamp(s.needs.stress + 1.5);
    }
  }
  // redes: anúncios (dia 3) e propostas de publi (dias 8 e 22)
  if (inc.monetized && d === 3) {
    const v = adEstimate(s);
    if (v > 0) {
      earn(s, v, 'renda_extra', 'Anúncios do canal/perfil');
      logIncome(s, 'redes', 'Anúncios do perfil', v);
      notify(s, 'Anúncios pagaram 📱', `${brl(v)} pelo alcance dos seus posts.`, 'dinheiro');
    }
  }
  if ((d === 8 || d === 22) && s.phone.followers >= DEAL_AT && !sponsorBanned(s) && r.chance(0.6)) {
    // marcas olham o número do perfil, mas descontam quando o engajamento é baixo
    const base = s.phone.followers * (0.45 + 0.55 * audienceQuality(s));
    const pay = clamp(Math.round((base * 0.9 * (0.7 + r.next() * 0.6)) / 10) * 10, 80, 6000);
    const deal: SponsorDeal = { id: uid(s, 'sp'), brand: r.pick(BRANDS), pay, expires: s.now + 7 * DAY, status: 'oferta' };
    inc.deals.push(deal);
    notify(s, 'Proposta de publi ✨', `${deal.brand} quer divulgar com você: ${brl(pay)}. Veja em Trabalho › Renda extra.`, 'dinheiro');
  }
}

/** Resumo para as telas: ganhos extras dos últimos 30 dias por fonte. */
export function incomeBySource(s: GameState) {
  const inc = ensureIncome(s);
  const out: Record<string, number> = {};
  for (const e of inc.log) if (s.now - e.t <= 30 * DAY) out[e.source] = (out[e.source] ?? 0) + e.value;
  return out;
}

