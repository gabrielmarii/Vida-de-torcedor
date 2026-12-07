// Compras em grupo (passagem, hospedagem e ingresso) com a galera.
//
// Dois jeitos de pagar quando amigos vão junto:
//  - 'tudo':  você paga tudo agora e cada um te devolve a parte no Pix (racha, 48h).
//  - 'parte': você paga SÓ a sua parte e a reserva fica garantida por até 48h
//             (sempre antes do embarque/check-in/jogo). Cada amigo paga a parte
//             dele direto no link da reserva. Quem não pagar até o prazo vira uma
//             decisão sua: cobrir, tirar a pessoa ou cancelar a reserva.
//
// Tudo é simulado; nada de integração com bancos reais.

import { charge, earn, type PayMethod } from './finance';
import { chatForPerson, ensurePhone, pushMsg } from './phone';
import { ensureVoyage, addSplit } from './voyage';
import { bondOf, friendLevel, isFriendly } from './friends';
import { isFamilyRole, shortName } from './people';
import { DAY, HOUR, fmtDate, fmtTime } from './time';
import type { GameState, Person } from './types';
import { R, brl, clamp, notify, uid } from './util';

export type GroupPayMode = 'sozinho' | 'tudo' | 'parte';
/** Como a compra em grupo é paga. `with` = quem racha (sem você). */
export interface GroupPay { mode: GroupPayMode; with: string[]; planId?: string }
export type HoldKind = 'passagem' | 'hospedagem' | 'ingresso';

export interface HoldShare {
  personId: string;
  amount: number;
  status: 'pendente' | 'pago' | 'coberto' | 'removido';
  /** quando o amigo vai pagar (sorteado na criação; undefined = vai enrolar) */
  payAt?: number;
  paidAt?: number;
  /** já foi cobrado pelo Resenha */
  nudged?: boolean;
}

export interface GroupHold {
  id: string;
  kind: HoldKind;
  /** ids das reservas (caravana tem ida e volta) */
  refIds: string[];
  planId?: string;
  desc: string;
  total: number;
  /** quanto você pagou no ato */
  mine: number;
  shares: HoldShare[];
  createdAt: number;
  deadline: number;
  /** embarque, check-in ou apito inicial */
  eventAt: number;
  status: 'aguardando' | 'decidir' | 'confirmada' | 'cancelada';
  extended?: boolean;
  warned?: boolean;
  eventId?: string;
  /** pagamento usado no ato (para cobrir/cancelar no mesmo meio) */
  pay?: PayMethod;
}

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

/** Prazo padrão para todo mundo pagar. */
export const HOLD_WINDOW = 48 * HOUR;
/** A reserva precisa estar paga até X horas antes do embarque/check-in/jogo. */
export const HOLD_MARGIN = 12 * HOUR;

export function ensureHolds(s: GameState): GroupHold[] {
  const v = ensureVoyage(s);
  return (v.holds ??= []);
}

const money = (v: number) => Math.round(v * 100) / 100;

/** Divide `total` entre você e `n` amigos. A sua parte absorve os centavos. */
export function splitShares(total: number, n: number) {
  if (n <= 0) return { mine: money(total), each: 0 };
  const each = money(total / (n + 1));
  return { mine: money(total - each * n), each };
}

/** Prazo final de pagamento: 48h, nunca depois de 12h antes do evento. */
export function holdDeadline(now: number, eventAt: number) {
  return Math.min(now + HOLD_WINDOW, eventAt - HOLD_MARGIN);
}

/** O modo "só a minha parte" só vale se sobra prazo útil (mín. 6h) até o limite. */
export function canHold(now: number, eventAt: number) {
  return holdDeadline(now, eventAt) - now >= 6 * HOUR;
}

/** Valida o pagamento em grupo antes de cobrar. */
export function groupPayError(s: GameState, g: GroupPay | undefined, eventAt: number): string | null {
  if (!g || g.mode === 'sozinho') return null;
  const ids = cleanIds(s, g.with);
  if (!ids.length) return 'Escolha quem vai rachar com você.';
  if (g.mode === 'parte' && !canHold(s.now, eventAt)) return 'Muito em cima da hora para esperar o Pix da galera: pague tudo agora e racha depois.';
  return null;
}

const cleanIds = (s: GameState, ids: string[]) => [...new Set(ids)].filter((id) => s.people.some((p) => p.id === id));

/** Quanto sai do seu bolso agora. */
export function payNowFor(total: number, g: GroupPay | undefined, s?: GameState) {
  if (!g || g.mode !== 'parte') return total;
  const n = s ? cleanIds(s, g.with).length : g.with.length;
  return splitShares(total, n).mine;
}

/** Chance de um amigo pagar a parte dele sem precisar ser cobrado. */
export function payOdds(s: GameState, p: Person) {
  if (p.role === 'parceiro') return 0.97;
  if (isFamilyRole(p.role)) return clamp(0.7 + p.affinity / 400, 0.7, 0.95);
  let c = 0.4 + p.affinity / 260;
  if (isFriendly(p)) {
    const b = bondOf(s, p);
    c += (friendLevel(s, p) - 1) * 0.06 + (b.trust - 50) / 400 - b.grudge / 250;
    if (b.iOwe > 0) c += 0.04; // você deve para ele: ele cobra, mas também paga
    if (b.owesMe > 0) c -= 0.1; // já te deve de outra vez
  }
  if (p.role === 'rival') c -= 0.15;
  return clamp(c, 0.2, 0.96);
}

/**
 * Depois da compra feita: em 'tudo' manda o racha (Pix em até 48h);
 * em 'parte' cria a reserva aguardando o Pix de cada um.
 */
export function afterGroupBuy(s: GameState, g: GroupPay | undefined, o: { kind: HoldKind; refIds: string[]; total: number; desc: string; eventAt: number; pay?: PayMethod }): string {
  if (!g || g.mode === 'sozinho') return '';
  const ids = cleanIds(s, g.with);
  if (!ids.length) return '';
  const plan = g.planId ? ensureVoyage(s).plans.find((p) => p.id === g.planId) : undefined;
  if (plan) (plan.splitDone ??= []).push(...o.refIds);
  if (g.mode === 'tudo') {
    const out = addSplit(s, ids, o.total, o.desc);
    return out.length ? ` Racha de ${brl(out[0].amount, true)} por pessoa enviado (prazo de 48h).` : '';
  }
  const { mine, each } = splitShares(o.total, ids.length);
  const r = R(s);
  const deadline = holdDeadline(s.now, o.eventAt);
  const span = Math.max(HOUR, deadline - s.now);
  const shares: HoldShare[] = ids.map((personId) => {
    const p = s.people.find((x) => x.id === personId)!;
    const pays = r.chance(payOdds(s, p));
    // quem paga, paga ao longo do prazo (a maioria nas primeiras horas)
    const frac = Math.pow(r.next(), 1.6) * 0.92;
    return { personId, amount: each, status: 'pendente', ...(pays ? { payAt: s.now + Math.max(20 * 60_000, Math.round(span * frac)) } : {}) };
  });
  const hold: GroupHold = {
    id: uid(s, 'gh'), kind: o.kind, refIds: o.refIds.slice(), planId: g.planId, desc: o.desc, total: o.total, mine, shares,
    createdAt: s.now, deadline, eventAt: o.eventAt, status: 'aguardando', ...(o.pay ? { pay: o.pay } : {}),
  };
  ensureHolds(s).unshift(hold);
  ensurePhone(s);
  for (const sh of shares) {
    const p = s.people.find((x) => x.id === sh.personId)!;
    const chat = chatForPerson(s, p.id);
    pushMsg(s, chat, 'me', `Reservei ${o.desc}! Sua parte: ${brl(each, true)}. Manda o Pix até ${fmtDate(deadline)} ${fmtTime(deadline)} senão a reserva cai 🙏`);
    pushMsg(s, chat, p.id, sh.payAt ? r.pick(['Fechou! Já já eu mando 👍', 'Show! Vou pagar hoje ainda.', 'Pode deixar, mando certinho 🙌']) : r.pick(['Beleza, vou ver aqui e te falo.', 'Tá, depois eu mando.', 'Opa, deixa eu ver minha grana...']));
  }
  return ` Você pagou só a sua parte (${brl(mine, true)}). A galera tem até ${fmtDate(deadline)} ${fmtTime(deadline)} para pagar ${brl(each, true)} cada.`;
}

export const holdsFor = (s: GameState, refId: string) => ensureHolds(s).find((h) => h.refIds.includes(refId) && h.status !== 'cancelada');
export const activeHolds = (s: GameState) => ensureHolds(s).filter((h) => h.status === 'aguardando' || h.status === 'decidir');
export const pendingShares = (h: GroupHold) => h.shares.filter((x) => x.status === 'pendente');
export const paidSum = (h: GroupHold) => money(h.mine + h.shares.filter((x) => x.status === 'pago' || x.status === 'coberto').reduce((a, x) => a + x.amount, 0));

const person = (s: GameState, id: string) => s.people.find((p) => p.id === id);

function sharePaid(s: GameState, h: GroupHold, sh: HoldShare) {
  sh.status = 'pago';
  sh.paidAt = s.now;
  const p = person(s, sh.personId);
  if (!p) return;
  p.affinity = clamp(p.affinity + 1);
  ensurePhone(s);
  pushMsg(s, chatForPerson(s, p.id), p.id, R(s).pick([`Paguei minha parte (${brl(sh.amount, true)}) ✅`, `Pix feito! ${brl(sh.amount, true)} na reserva 🙌`, 'Pronto, tá pago! Agora é só curtir 🔥']));
  notify(s, `${shortName(p)} pagou a parte`, `${h.desc}: ${brl(sh.amount, true)} • faltam ${pendingShares(h).length}.`, 'dinheiro');
}

function confirmHold(s: GameState, h: GroupHold) {
  h.status = 'confirmada';
  if (h.eventId) s.pendingEvents = s.pendingEvents.filter((e) => e.id !== h.eventId);
  notify(s, 'Reserva confirmada ✅', `${h.desc}: todo mundo pagou a parte.`, 'sucesso');
}

/** Roda a cada passo do relógio (sim.step). */
export function processHolds(s: GameState) {
  const list = s.voyage?.holds;
  if (!list?.length) return;
  for (const h of list) {
    if (h.status !== 'aguardando' && h.status !== 'decidir') continue;
    if (!refsAlive(s, h)) { h.status = 'cancelada'; continue; }
    for (const sh of h.shares) if (sh.status === 'pendente' && sh.payAt && sh.payAt <= s.now && s.now <= h.deadline + HOUR) sharePaid(s, h, sh);
    if (!pendingShares(h).length) { confirmHold(s, h); continue; }
    if (h.status === 'aguardando' && !h.warned && h.deadline - s.now <= 12 * HOUR && h.deadline - h.createdAt > 18 * HOUR) {
      h.warned = true;
      const names = pendingShares(h).map((x) => shortName(person(s, x.personId))).slice(0, 4).join(', ');
      notify(s, 'Racha: faltam 12h ⏰', `${h.desc}: ainda não pagaram ${names}. Cobre pelo Resenha em Viagens › Em grupo.`, 'alerta');
    }
    if (h.status === 'aguardando' && s.now >= h.deadline) openDecision(s, h);
    // ninguém decidiu e o evento chegou: resolve sozinho
    if (h.status === 'decidir' && s.now >= h.eventAt - 3 * HOUR) autoResolve(s, h);
  }
  if (list.length > 40) s.voyage!.holds = list.filter((h) => h.status === 'aguardando' || h.status === 'decidir').concat(list.filter((h) => h.status === 'confirmada' || h.status === 'cancelada').slice(0, 20));
}

function refsAlive(s: GameState, h: GroupHold) {
  if (h.kind === 'passagem') return h.refIds.some((id) => s.bookings.some((b) => b.id === id && b.status !== 'cancelada'));
  if (h.kind === 'hospedagem') return s.stays.some((x) => x.id === h.refIds[0] && x.status !== 'cancelada');
  return s.tickets.some((t) => t.id === h.refIds[0] && t.status !== 'perdido');
}

const missing = (h: GroupHold) => money(pendingShares(h).reduce((a, x) => a + x.amount, 0));

function openDecision(s: GameState, h: GroupHold) {
  h.status = 'decidir';
  const pend = pendingShares(h);
  const names = pend.map((x) => shortName(person(s, x.personId))).join(', ');
  const canExtend = !h.extended && h.eventAt - HOLD_MARGIN - s.now >= 24 * HOUR;
  const options = [
    { label: `Cobrir o que falta (${brl(missing(h), true)})`, action: 'grp:cobrir', hint: 'Eles ficam te devendo' },
    ...(h.kind !== 'hospedagem' ? [{ label: `Tirar ${pend.length > 1 ? 'quem não pagou' : names}`, action: 'grp:remover', hint: h.kind === 'ingresso' ? 'Os lugares voltam para a venda' : 'As poltronas são liberadas' }] : []),
    ...(canExtend ? [{ label: 'Dar mais 24h', action: 'grp:prorrogar', hint: 'Só uma vez' }] : []),
    { label: 'Cancelar a reserva', action: 'grp:cancelar', hint: 'Sem multa' },
  ];
  const id = uid(s, 'ev');
  h.eventId = id;
  s.pendingEvents.push({
    id, t: s.now, emoji: '⏰', title: 'Prazo do racha acabou',
    body: `${h.desc}: ${names} não ${pend.length > 1 ? 'pagaram' : 'pagou'} a parte (${brl(missing(h), true)} no total). Sem o pagamento a reserva não é confirmada. O que você faz?`,
    options, data: { holdId: h.id },
  });
  notify(s, 'Racha atrasado ⏰', `${h.desc}: ${names} não pagou até o prazo. Decida o que fazer.`, 'alerta');
}

function autoResolve(s: GameState, h: GroupHold) {
  if (h.eventId) s.pendingEvents = s.pendingEvents.filter((e) => e.id !== h.eventId);
  const res = h.kind === 'hospedagem' ? (coverHold(s, h).ok ? 'coberta' : (cancelHold(s, h, true), 'cancelada')) : (removeUnpaid(s, h), 'sem quem não pagou');
  notify(s, 'Reserva resolvida sozinha', `${h.desc}: você não decidiu a tempo, então a reserva ficou ${res}.`, 'alerta');
}

/** Você cobre quem não pagou; eles passam a te dever (racha com mais prazo). */
export function coverHold(s: GameState, h: GroupHold, pay?: PayMethod): Res {
  const pend = pendingShares(h);
  if (!pend.length) return ok('Ninguém está devendo.');
  const v = missing(h);
  const res = charge(s, v, h.kind === 'hospedagem' ? 'hospedagem' : h.kind === 'ingresso' ? 'futebol' : 'viagens', `Parte da galera — ${h.desc}`, pay ?? h.pay ?? { type: 'saldo' });
  if (!res.ok) return fail(res.error ?? 'Sem saldo para cobrir.');
  const v2 = ensureVoyage(s);
  ensurePhone(s);
  for (const sh of pend) {
    sh.status = 'coberto';
    const p = person(s, sh.personId);
    if (!p) continue;
    v2.splits.push({ id: uid(s, 'sp'), personId: p.id, amount: sh.amount, desc: `${h.desc} (você cobriu)`, t: s.now, dueAt: s.now + 5 * DAY, status: 'pendente', tries: 0 });
    pushMsg(s, chatForPerson(s, p.id), 'me', `Cobri sua parte (${brl(sh.amount, true)}) pra reserva não cair. Me devolve quando der!`);
    pushMsg(s, chatForPerson(s, p.id), p.id, R(s).pick(['Valeu demais, salvou! Te pago essa semana 🙏', 'Foi mal, mano. Te devolvo logo!', 'Obrigado! Assim que cair o salário eu acerto.']));
    p.affinity = clamp(p.affinity + 2);
  }
  confirmHold(s, h);
  return ok(`Você cobriu ${brl(v, true)}. Reserva confirmada; a galera ficou te devendo.`);
}

/** Tira de passagem/ingresso quem não pagou (lugares e poltronas liberados). */
export function removeUnpaid(s: GameState, h: GroupHold): Res {
  if (h.kind === 'hospedagem') return fail('Na hospedagem o valor é fechado: cubra ou cancele.');
  const pend = pendingShares(h);
  if (!pend.length) return ok('Ninguém para tirar.');
  const out = new Set(pend.map((x) => x.personId));
  const n = pend.length;
  const cut = money(pend.reduce((a, x) => a + x.amount, 0));
  if (h.kind === 'ingresso') {
    const t = s.tickets.find((x) => x.id === h.refIds[0]);
    if (t) {
      t.qty = Math.max(1, t.qty - n);
      t.companions = t.companions.filter((id) => !out.has(id)).slice(0, t.qty - 1);
      if (t.seats) t.seats = t.seats.slice(0, t.qty);
      t.price = money(Math.max(0, t.price - cut));
    }
  } else {
    for (const id of h.refIds) {
      const b = s.bookings.find((x) => x.id === id);
      if (!b) continue;
      b.passengers = Math.max(1, b.passengers - n);
      b.companions = b.companions.filter((pid) => !out.has(pid)).slice(0, b.passengers - 1);
      b.seats = b.seats.slice(0, b.passengers);
      if (b.price > 0) b.price = money(Math.max(0, b.price - cut));
    }
  }
  ensurePhone(s);
  for (const sh of pend) {
    sh.status = 'removido';
    const p = person(s, sh.personId);
    if (!p) continue;
    p.affinity = clamp(p.affinity - 3);
    if (isFriendly(p)) bondOf(s, p).grudge = clamp(bondOf(s, p).grudge + 4);
    pushMsg(s, chatForPerson(s, p.id), 'me', `O prazo acabou e tive que tirar seu nome da reserva (${h.desc}). 😕`);
    pushMsg(s, chatForPerson(s, p.id), p.id, R(s).pick(['Poxa, foi mal... não deu mesmo.', 'Justo. Fica pra próxima.', 'Sério? Ia pagar hoje 😒']));
  }
  h.total = money(h.total - cut);
  confirmHold(s, h);
  return ok(`${n} pessoa(s) fora da reserva. ${h.kind === 'ingresso' ? 'Os lugares voltaram para a venda.' : 'As poltronas foram liberadas.'}`);
}

/** Mais 24h de prazo (uma vez). */
export function extendHold(s: GameState, h: GroupHold): Res {
  if (h.extended) return fail('Você já deu mais prazo uma vez.');
  const limit = h.eventAt - HOLD_MARGIN;
  if (limit - s.now < 6 * HOUR) return fail('Não dá mais para esperar: o embarque/jogo está perto.');
  h.extended = true;
  h.deadline = Math.min(s.now + 24 * HOUR, limit);
  h.status = 'aguardando';
  h.warned = true;
  if (h.eventId) { s.pendingEvents = s.pendingEvents.filter((e) => e.id !== h.eventId); h.eventId = undefined; }
  const r = R(s);
  ensurePhone(s);
  for (const sh of pendingShares(h)) {
    const p = person(s, sh.personId);
    if (!p) continue;
    // com mais prazo e um puxão de orelha, a chance melhora
    if (r.chance(clamp(payOdds(s, p) * 0.6 + 0.2, 0.15, 0.9))) sh.payAt = s.now + r.int(1, Math.max(2, Math.floor((h.deadline - s.now) / HOUR) - 1)) * HOUR;
    pushMsg(s, chatForPerson(s, p.id), 'me', `Te dei mais 24h pra pagar a parte (${brl(sh.amount, true)}). Até ${fmtDate(h.deadline)} ${fmtTime(h.deadline)}, combinado?`);
  }
  return ok(`Prazo estendido até ${fmtDate(h.deadline)} ${fmtTime(h.deadline)}.`);
}

/**
 * Cancela a pré-reserva. Antes de confirmar, a reserva cai sem multa: você e
 * quem já pagou recebem tudo de volta. `silent` = sem mensagem aos amigos.
 */
export function cancelHold(s: GameState, h: GroupHold, silent = false): Res {
  if (h.status === 'cancelada') return fail('Já cancelada.');
  const back = money(h.mine + h.shares.filter((x) => x.status === 'coberto').reduce((a, x) => a + x.amount, 0));
  markRefsCancelled(s, h);
  h.status = 'cancelada';
  if (h.eventId) s.pendingEvents = s.pendingEvents.filter((e) => e.id !== h.eventId);
  if (back > 0) earn(s, back, h.kind === 'hospedagem' ? 'hospedagem' : h.kind === 'ingresso' ? 'futebol' : 'viagens', `Estorno — ${h.desc} (reserva não confirmada)`);
  ensurePhone(s);
  for (const sh of h.shares) {
    const p = person(s, sh.personId);
    if (!p) continue;
    if (sh.status === 'pago') {
      p.affinity = clamp(p.affinity - 2);
      if (!silent) pushMsg(s, chatForPerson(s, p.id), 'me', `A reserva (${h.desc}) foi cancelada. Seu Pix de ${brl(sh.amount, true)} volta pra você.`);
    } else if (sh.status === 'pendente' && !silent) pushMsg(s, chatForPerson(s, p.id), 'me', `Cancelei a reserva (${h.desc}): não deu pra fechar com todo mundo.`);
  }
  return ok(`Reserva cancelada sem multa. ${brl(back, true)} voltaram para você.`);
}

function markRefsCancelled(s: GameState, h: GroupHold) {
  if (h.kind === 'passagem') for (const id of h.refIds) { const b = s.bookings.find((x) => x.id === id); if (b && b.status === 'confirmada') b.status = 'cancelada'; }
  else if (h.kind === 'hospedagem') { const st = s.stays.find((x) => x.id === h.refIds[0]); if (st && st.status === 'reservada') st.status = 'cancelada'; }
  else { const t = s.tickets.find((x) => x.id === h.refIds[0]); if (t && t.status === 'valido') { t.status = 'perdido'; t.lostReason = 'Prazo do pagamento em grupo acabou.'; } }
}

/** Cobra pelo Resenha quem ainda não pagou (uma vez por pessoa). */
export function nudgeHold(s: GameState, holdId: string): Res {
  const h = ensureHolds(s).find((x) => x.id === holdId);
  if (!h || (h.status !== 'aguardando' && h.status !== 'decidir')) return fail('Reserva indisponível.');
  const pend = pendingShares(h).filter((x) => !x.nudged);
  if (!pend.length) return fail('Você já cobrou todo mundo que falta.');
  const r = R(s);
  ensurePhone(s);
  let soon = 0;
  for (const sh of pend) {
    sh.nudged = true;
    const p = person(s, sh.personId);
    if (!p) continue;
    const chat = chatForPerson(s, p.id);
    pushMsg(s, chat, 'me', r.pick([`E o Pix da reserva, hein? Faltam ${brl(sh.amount, true)} 👀`, `Ô, não esquece da sua parte (${brl(sh.amount, true)})! Prazo até ${fmtTime(h.deadline)} de ${fmtDate(h.deadline)}.`]));
    const room = h.deadline - s.now;
    if (!sh.payAt && room > HOUR && r.chance(clamp(payOdds(s, p) * 0.7 + 0.15, 0.15, 0.9))) {
      sh.payAt = s.now + Math.max(15 * 60_000, Math.round(room * r.next() * 0.5));
      soon += 1;
      pushMsg(s, chat, p.id, r.pick(['Putz, esqueci! Já vou pagar 🙏', 'Verdade! Mando hoje.', 'Ixi, foi mal. Já resolvo.']));
    } else if (sh.payAt) pushMsg(s, chat, p.id, 'Calma, já tá programado aqui 😅');
    else pushMsg(s, chat, p.id, r.pick(['Tô apertado, vê se consegue segurar pra mim...', 'Vou ver se consigo, tá difícil esse mês.']));
  }
  return ok(soon ? `${soon} prometeram pagar logo.` : 'Cobrança enviada no Resenha.');
}

/** Ações do evento "Prazo do racha acabou". */
export function resolveHoldEvent(s: GameState, action: string, data?: Record<string, string | number>): string | null {
  if (!action.startsWith('grp:')) return null;
  const h = ensureHolds(s).find((x) => x.id === data?.holdId);
  if (!h || (h.status !== 'decidir' && h.status !== 'aguardando')) return 'Essa reserva já foi resolvida.';
  h.eventId = undefined;
  let res: Res;
  if (action === 'grp:cobrir') res = coverHold(s, h);
  else if (action === 'grp:remover') res = removeUnpaid(s, h);
  else if (action === 'grp:prorrogar') res = extendHold(s, h);
  else res = cancelHold(s, h);
  if (!res.ok && h.status === 'decidir') openDecision(s, h); // sem saldo: decide de novo
  return res.msg;
}

/** Botões na tela (mesmas regras do evento). */
export function holdAction(s: GameState, holdId: string, action: 'cobrir' | 'remover' | 'prorrogar' | 'cancelar'): Res {
  const h = ensureHolds(s).find((x) => x.id === holdId);
  if (!h || (h.status !== 'decidir' && h.status !== 'aguardando')) return fail('Reserva indisponível.');
  if (action === 'prorrogar' && h.status !== 'decidir') return fail('O prazo ainda não acabou.');
  if (action === 'remover' && h.status !== 'decidir') return fail('Espere o prazo acabar para tirar alguém.');
  if (h.eventId) { s.pendingEvents = s.pendingEvents.filter((e) => e.id !== h.eventId); h.eventId = undefined; }
  const res = action === 'cobrir' ? coverHold(s, h) : action === 'remover' ? removeUnpaid(s, h) : action === 'prorrogar' ? extendHold(s, h) : cancelHold(s, h);
  if (!res.ok && h.status === 'decidir') openDecision(s, h);
  return res;
}

/**
 * Quando você cancela por conta própria uma reserva em grupo: se ainda não foi
 * confirmada, cai sem multa (estorno total); se já foi, o reembolso da empresa
 * é dividido e cada amigo recebe a parte dele. Devolve quanto é seu.
 */
export function holdOnCancel(s: GameState, refId: string, refund: number): { handled: boolean; mine: number } {
  const h = holdsFor(s, refId);
  if (!h) return { handled: false, mine: refund };
  if (h.status === 'aguardando' || h.status === 'decidir') {
    cancelHold(s, h);
    return { handled: true, mine: 0 };
  }
  // confirmada: cada um recebe proporcional ao que pagou (quem você cobriu, volta para você)
  const yours = h.mine + h.shares.filter((x) => x.status === 'coberto').reduce((a, x) => a + x.amount, 0);
  const frac = h.total > 0 ? Math.min(1, yours / h.total) : 1;
  h.status = 'cancelada';
  ensurePhone(s);
  for (const sh of h.shares) if (sh.status === 'pago') { const p = person(s, sh.personId); if (p) pushMsg(s, chatForPerson(s, p.id), 'me', `Cancelei ${h.desc}. Sua parte do reembolso já volta pra você.`); }
  return { handled: false, mine: money(refund * frac) };
}

/** Resumo para a tela: quantos pagaram, quanto falta. */
export function holdSummary(s: GameState, h: GroupHold) {
  const paid = h.shares.filter((x) => x.status === 'pago' || x.status === 'coberto').length;
  return { paid, total: h.shares.length, missing: missing(h), paidSum: paidSum(h), left: Math.max(0, h.deadline - s.now) };
}
