// Passe de temporada: ingressos de todos os jogos do seu time (e dos possíveis jogos de mata-mata).
import { clubById } from '../data/clubs';
import { charge, type PayMethod } from './finance';
import { ticketPrice, sectorsFor, salesOpen, SECTORS, MAX_TICKETS, type Res } from './actions';
import { DAY, fmtDate } from './time';
import { notify, uid } from './util';
import type { Fixture, GameState, SeatSector } from './types';

export type PassScope = 'casa' | 'todos';

export interface PassItem {
  fixtureId: string;
  paid: number;
  /** jogo que não existia na compra (mata-mata) e saiu da reserva */
  possible?: boolean;
  ticketId?: string;
}

export interface SeasonPass {
  id: string;
  season: number;
  sector: SeatSector;
  qty: number;
  scope: PassScope;
  boughtAt: number;
  paid: number;
  reserveLeft: number;
  status: 'ativo' | 'encerrado' | 'cancelado';
  items: PassItem[];
  refunded: number;
}

/** Desconto do passe sobre o ingresso avulso. */
export const PASS_OFF = 0.18;
export const RESERVE_OPTIONS = [0, 1500, 4000, 10000];

const fail = (msg: string): Res => ({ ok: false, msg });

export function ensurePasses(s: GameState): SeasonPass[] {
  if (!s.seasonPasses) s.seasonPasses = [];
  return s.seasonPasses;
}

export const activePass = (s: GameState) => (s.seasonPasses ?? []).find((p) => p.status === 'ativo');
export const passCovers = (s: GameState, fixtureId: string) => !!activePass(s)?.items.some((i) => i.fixtureId === fixtureId);

/** Jogos do seu time que o passe cobre (ainda não jogados). */
export function passFixtures(s: GameState, scope: PassScope): Fixture[] {
  const my = s.character.clubId;
  return s.league.fixtures
    .filter((f) => !f.played && f.kickoff > s.now && (f.home === my || f.away === my) && (scope === 'todos' || (f.home === my && !f.venue)))
    .sort((a, b) => a.kickoff - b.kickoff);
}

/** Setor e preço (com desconto) de um jogo para o passe; null se o setor escolhido não vale. */
export function passUnit(s: GameState, f: Fixture, sector: SeatSector): { sector: SeatSector; unit: number } | null {
  const allowed = sectorsFor(s, f);
  if (!allowed.length) return null;
  const sec = allowed.find((x) => x.id === sector) ?? allowed.slice().sort((a, b) => a.price - b.price)[0];
  return { sector: sec.id, unit: Math.round(ticketPrice(s, f, sec.id) * (1 - PASS_OFF)) };
}

export interface PassQuote { fixtures: { f: Fixture; sector: SeatSector; price: number }[]; games: number; total: number; avoided: number }

export function quotePass(s: GameState, sector: SeatSector, qty: number, scope: PassScope): PassQuote {
  const fixtures: PassQuote['fixtures'] = [];
  for (const f of passFixtures(s, scope)) {
    if (s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido')) continue;
    const u = passUnit(s, f, sector);
    if (u) fixtures.push({ f, sector: u.sector, price: u.unit * qty });
  }
  const total = fixtures.reduce((a, x) => a + x.price, 0);
  const avoided = fixtures.reduce((a, x) => a + ticketPrice(s, x.f, x.sector) * qty, 0) - total;
  return { fixtures, games: fixtures.length, total, avoided };
}

export function buyPass(s: GameState, sector: SeatSector, qty: number, scope: PassScope, reserve: number, pay: PayMethod): Res {
  if (activePass(s)) return fail('Você já tem um passe de temporada ativo.');
  if (!SECTORS.some((x) => x.id === sector && x.id !== 'visitante')) return fail('Escolha um setor.');
  if (qty < 1 || qty > MAX_TICKETS) return fail(`Quantidade inválida (1 a ${MAX_TICKETS}).`);
  const q = quotePass(s, sector, qty, scope);
  if (!q.games && !reserve) return fail('Não há jogos para cobrir agora.');
  const total = q.total + reserve;
  const club = clubById(s.character.clubId);
  const r = charge(s, total, 'futebol', `Passe de temporada ${club.short} ${s.league.season} (${q.games} jogos${reserve ? ` + reserva ${reserve}` : ''})`, pay);
  if (!r.ok) return fail(r.error!);
  const pass: SeasonPass = {
    id: uid(s, 'sp'), season: s.league.season, sector, qty, scope, boughtAt: s.now, paid: total, reserveLeft: reserve, status: 'ativo', refunded: 0,
    items: q.fixtures.map((x) => ({ fixtureId: x.f.id, paid: x.price })),
  };
  ensurePasses(s).unshift(pass);
  const n = issuePassTickets(s);
  return { ok: true, msg: `Passe ativo: ${q.games} jogo(s) por R$ ${total.toLocaleString('pt-BR')} (economia de R$ ${q.avoided.toLocaleString('pt-BR')}).${n ? ` ${n} ingresso(s) já emitido(s).` : ''}` };
}

/** Emite o ingresso quando a venda do jogo abre (pré-venda de sócio vale). */
export function issuePassTickets(s: GameState): number {
  const p = activePass(s);
  if (!p) return 0;
  let n = 0;
  for (const it of p.items) {
    if (it.ticketId) continue;
    const f = s.league.fixtures.find((x) => x.id === it.fixtureId);
    if (!f || f.played) continue;
    if (!salesOpen(s, f)) continue;
    if (s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido')) { it.ticketId = 'externo'; continue; }
    const u = passUnit(s, f, p.sector);
    if (!u) continue;
    const id = uid(s, 'tk');
    s.tickets.push({ id, fixtureId: f.id, sector: u.sector, qty: p.qty, companions: [], price: it.paid, boughtAt: s.now, urbanMode: 'metro', status: 'valido' });
    it.ticketId = id;
    n++;
  }
  if (n) notify(s, 'Passe de temporada 🎟️', `${n} ingresso(s) emitido(s) no seu passe. Veja em Meu Time › Ingressos.`, 'jogo');
  return n;
}

/** Jogos novos (mata-mata) que entram no passe usando a reserva. */
function coverPossible(s: GameState, p: SeasonPass) {
  for (const f of passFixtures(s, p.scope)) {
    if (p.items.some((i) => i.fixtureId === f.id)) continue;
    if (s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido')) continue;
    const u = passUnit(s, f, p.sector);
    if (!u) continue;
    const price = u.unit * p.qty;
    if (price > p.reserveLeft) {
      if (!p.items.some((i) => i.fixtureId === `x:${f.id}`)) {
        p.items.push({ fixtureId: `x:${f.id}`, paid: 0, possible: true });
        notify(s, 'Passe: reserva insuficiente', `${clubById(f.home).short} x ${clubById(f.away).short} (${fmtDate(f.kickoff)}) não cabe na reserva (R$ ${p.reserveLeft.toLocaleString('pt-BR')}). Compre o ingresso avulso.`, 'jogo');
      }
      continue;
    }
    p.reserveLeft -= price;
    p.items.push({ fixtureId: f.id, paid: price, possible: true });
    notify(s, 'Passe: jogo novo confirmado ✅', `${clubById(f.home).short} x ${clubById(f.away).short} (${fmtDate(f.kickoff)}) entrou no passe. -R$ ${price.toLocaleString('pt-BR')} da reserva.`, 'jogo');
  }
}

function refund(s: GameState, amount: number, desc: string) {
  if (amount <= 0) return;
  s.finance.balance += amount;
  s.finance.transactions.unshift({ id: uid(s, 'tx'), t: s.now, amount, category: 'futebol', desc, method: 'saldo' });
}

export function cancelPass(s: GameState): Res {
  const p = activePass(s);
  if (!p) return fail('Sem passe ativo.');
  const back = p.items.filter((i) => !i.ticketId && !i.fixtureId.startsWith('x:')).reduce((a, i) => a + i.paid, 0) + p.reserveLeft;
  refund(s, back, 'Reembolso do passe de temporada (jogos sem ingresso + reserva)');
  p.refunded += back;
  p.reserveLeft = 0;
  p.status = 'cancelado';
  return { ok: true, msg: `Passe cancelado. Reembolso: R$ ${back.toLocaleString('pt-BR')}. Ingressos já emitidos continuam valendo.` };
}

/** Rotina diária: cobre jogos novos, emite ingressos e devolve a reserva ao fim da temporada. */
export function seasonPassDaily(s: GameState) {
  const p = activePass(s);
  if (!p) return;
  if (s.league.season !== p.season || s.league.seasonClosed) {
    refund(s, p.reserveLeft, 'Reserva do passe devolvida (mata-matas que não aconteceram)');
    if (p.reserveLeft) notify(s, 'Passe encerrado', `Reserva devolvida: R$ ${p.reserveLeft.toLocaleString('pt-BR')}.`, 'jogo');
    p.refunded += p.reserveLeft;
    p.reserveLeft = 0;
    p.status = 'encerrado';
    return;
  }
  coverPossible(s, p);
  issuePassTickets(s);
}

export const passDays = (s: GameState, f: Fixture) => Math.ceil((f.kickoff - s.now) / DAY);
