import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { MAX_TICKETS, bookStay, bookTransport, buyTicket, cancelStay } from '../actions';
import { searchFlights } from '../travel';
import { searchHouses } from '../lodging';
import { DAY, HOUR, mk, startOfDay } from '../time';
import { resolveEvent } from '../events';
import { addSplit, ensureVoyage, processPlans } from '../voyage';
import { HOLD_WINDOW, activeHolds, canHold, ensureHolds, holdAction, holdDeadline, nudgeHold, processHolds, splitShares } from '../groupPay';
import { salesOpen, sectorsFor } from '../actions';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

function fresh() {
  const s = createGame(input);
  s.pendingEvents = [];
  s.finance.balance = 200_000;
  s.rng = 4242;
  return s;
}

const friendsOf = (s: GameState, n: number) => s.people.filter((p) => p.role !== 'rival' && p.role !== 'parceiro').slice(0, n);
const run = (s: GameState, hours: number) => { for (let i = 0; i < hours * 4; i++) { s.now += 15 * 60_000; processHolds(s); processPlans(s); } };

describe('pagamento em grupo', () => {
  it('divide e calcula prazo de 48h (nunca depois de 12h antes do evento)', () => {
    expect(splitShares(1000, 3)).toEqual({ mine: 250, each: 250 });
    expect(splitShares(100, 2).each * 2 + splitShares(100, 2).mine).toBeCloseTo(100, 2);
    const now = 0;
    expect(holdDeadline(now, 10 * DAY)).toBe(HOLD_WINDOW);
    expect(holdDeadline(now, 30 * HOUR)).toBe(18 * HOUR);
    expect(canHold(now, 10 * HOUR)).toBe(false);
  });

  it('hospedagem: paga só a minha parte e confirma quando todos pagam', () => {
    const s = fresh();
    const fr = friendsOf(s, 3);
    fr.forEach((f) => { f.affinity = 100; });
    const inn = startOfDay(s.now) + 6 * DAY;
    const house = searchHouses('rio', inn, inn + 2 * DAY, 4)[0];
    const bal = s.finance.balance;
    const r = bookStay(s, house, { type: 'saldo' }, { mode: 'parte', with: fr.map((f) => f.id) });
    expect(r.ok, r.msg).toBe(true);
    const st = s.stays[s.stays.length - 1];
    const { mine } = splitShares(st.total, 3);
    expect(bal - s.finance.balance).toBeCloseTo(mine, 2);
    const h = ensureHolds(s)[0];
    expect(h.status).toBe('aguardando');
    expect(h.shares).toHaveLength(3);
    // força todos a pagar e passa o tempo
    h.shares.forEach((x, i) => { x.payAt = s.now + (i + 1) * HOUR; });
    run(s, 5);
    expect(h.status).toBe('confirmada');
    expect(s.finance.balance).toBeCloseTo(bal - mine, 2); // os amigos pagam direto na reserva
  });

  it('prazo vencido vira decisão: cobrir deixa a galera devendo', () => {
    const s = fresh();
    const fr = friendsOf(s, 2);
    const inn = startOfDay(s.now) + 8 * DAY;
    const house = searchHouses('rio', inn, inn + 2 * DAY, 3)[0];
    expect(bookStay(s, house, { type: 'saldo' }, { mode: 'parte', with: fr.map((f) => f.id) }).ok).toBe(true);
    const h = ensureHolds(s)[0];
    h.shares.forEach((x) => { x.payAt = undefined; }); // ninguém paga
    run(s, 49);
    expect(h.status).toBe('decidir');
    const ev = s.pendingEvents.find((e) => e.data?.holdId === h.id)!;
    expect(ev).toBeTruthy();
    expect(ev.options.some((o) => o.action === 'grp:remover')).toBe(false); // hospedagem: só cobrir/prorrogar/cancelar
    const bal = s.finance.balance;
    const msg = resolveEvent(s, ev.id, 'grp:cobrir', () => {});
    expect(msg).toMatch(/cobriu/);
    expect(h.status).toBe('confirmada');
    expect(bal - s.finance.balance).toBeCloseTo(h.shares.reduce((a, x) => a + x.amount, 0), 2);
    expect(ensureVoyage(s).splits.filter((d) => d.desc.includes('você cobriu'))).toHaveLength(2);
  });

  it('passagem: tira quem não pagou e libera as poltronas', () => {
    const s = fresh();
    const fr = friendsOf(s, 3);
    const date = startOfDay(s.now) + 7 * DAY;
    const o = searchFlights('sao-paulo', 'rio', date, s.now)[0];
    const r = bookTransport(s, o, { passengers: 4, companions: fr.map((f) => f.id), seats: [10, 11, 12, 13], travelClass: 'Econômica', baggage: 'mochila', pay: { type: 'saldo' }, group: { mode: 'parte', with: fr.map((f) => f.id) } });
    expect(r.ok, r.msg).toBe(true);
    const b = s.bookings[s.bookings.length - 1];
    const h = ensureHolds(s)[0];
    h.shares[0].payAt = s.now + HOUR;
    h.shares[1].payAt = undefined;
    h.shares[2].payAt = undefined;
    run(s, 49);
    expect(h.status).toBe('decidir');
    expect(holdAction(s, h.id, 'remover').ok).toBe(true);
    expect(b.passengers).toBe(2);
    expect(b.seats).toHaveLength(2);
    expect(b.companions).toEqual([fr[0].id]);
    expect(h.status).toBe('confirmada');
    expect(s.pendingEvents.some((e) => e.data?.holdId === h.id)).toBe(false);
  });

  it('cancelar antes de confirmar devolve tudo, sem multa', () => {
    const s = fresh();
    const fr = friendsOf(s, 2);
    const inn = startOfDay(s.now) + 9 * DAY;
    const house = searchHouses('rio', inn, inn + 2 * DAY, 3)[0];
    const bal = s.finance.balance;
    expect(bookStay(s, house, { type: 'saldo' }, { mode: 'parte', with: fr.map((f) => f.id) }).ok).toBe(true);
    const st = s.stays[s.stays.length - 1];
    expect(cancelStay(s, st.id).ok).toBe(true);
    expect(st.status).toBe('cancelada');
    expect(s.finance.balance).toBeCloseTo(bal, 2);
    expect(activeHolds(s)).toHaveLength(0);
  });

  it('prorroga 24h uma vez e cobrar no Resenha pode destravar o Pix', () => {
    const s = fresh();
    const fr = friendsOf(s, 2);
    fr.forEach((f) => { f.affinity = 95; });
    const inn = startOfDay(s.now) + 10 * DAY;
    const house = searchHouses('rio', inn, inn + 2 * DAY, 3)[0];
    expect(bookStay(s, house, { type: 'saldo' }, { mode: 'parte', with: fr.map((f) => f.id) }).ok).toBe(true);
    const h = ensureHolds(s)[0];
    h.shares.forEach((x) => { x.payAt = undefined; });
    expect(nudgeHold(s, h.id).ok).toBe(true);
    expect(nudgeHold(s, h.id).ok).toBe(false); // já cobrou todo mundo
    h.shares.forEach((x) => { x.payAt = undefined; });
    run(s, 49);
    expect(h.status).toBe('decidir');
    expect(holdAction(s, h.id, 'prorrogar').ok).toBe(true);
    expect(h.status).toBe('aguardando');
    expect(h.extended).toBe(true);
    h.shares.forEach((x) => { x.payAt = s.now + 2 * HOUR; });
    run(s, 3);
    expect(h.status).toBe('confirmada');
  });

  it('modo "parte" recusado em cima da hora; "tudo" manda racha de 48h', () => {
    const s = fresh();
    const fr = friendsOf(s, 2);
    const inn = startOfDay(s.now) + 3 * DAY;
    const house = searchHouses('rio', inn, inn + 2 * DAY, 3)[0];
    const near = { ...house, checkIn: s.now + 10 * HOUR };
    expect(bookStay(s, near, { type: 'saldo' }, { mode: 'parte', with: fr.map((f) => f.id) }).ok).toBe(false);
    const bal = s.finance.balance;
    expect(bookStay(s, house, { type: 'saldo' }, { mode: 'tudo', with: fr.map((f) => f.id) }).ok).toBe(true);
    expect(bal - s.finance.balance).toBeCloseTo(s.stays[s.stays.length - 1].total, 2);
    const sp = ensureVoyage(s).splits;
    expect(sp).toHaveLength(2);
    expect(sp.every((d) => d.dueAt - s.now === 2 * DAY && d.payAt! <= d.dueAt)).toBe(true);
  });

  it('racha simples: paga antes do prazo de 48h quando chega a hora', () => {
    const s = fresh();
    const fr = friendsOf(s, 3);
    fr.forEach((f) => { f.affinity = 100; });
    addSplit(s, fr.map((f) => f.id), 400, 'teste');
    run(s, 41);
    const paid = ensureVoyage(s).splits.filter((d) => d.status === 'pago').length;
    expect(paid).toBeGreaterThan(0);
  });

  it('ingresso para a galera inteira (até 10) com a parte de cada um', () => {
    const s = fresh();
    const my = s.character.clubId;
    const f = s.league.fixtures.find((x) => !x.played && (x.home === my || x.away === my) && salesOpen(s, x) && x.kickoff - s.now > 3 * DAY)
      ?? s.league.fixtures.find((x) => !x.played && (x.home === my || x.away === my) && x.kickoff - s.now > 3 * DAY)!;
    s.now = Math.max(s.now, f.kickoff - 10 * DAY);
    const fr = s.people.filter((p) => p.role !== 'rival').slice(0, MAX_TICKETS - 1);
    const sec = sectorsFor(s, f)[0];
    const bal = s.finance.balance;
    const r = buyTicket(s, f, sec.id, fr.length + 1, fr.map((p) => p.id), 'uber', { type: 'saldo' }, undefined, { mode: 'parte', with: fr.map((p) => p.id) });
    expect(r.ok, r.msg).toBe(true);
    const t = s.tickets[s.tickets.length - 1];
    expect(t.qty).toBe(fr.length + 1);
    expect(bal - s.finance.balance).toBeCloseTo(splitShares(t.price, fr.length).mine, 2);
    expect(ensureHolds(s)[0].kind).toBe('ingresso');
  });
});
