import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { botecoLevel, ensureBoteco, itemPrice, payTab, reservableFixtures, reserveTable, cancelReservation, visitBoteco, quoteOrder, botecoDaily } from '../boteco';
import { DAY, HOUR, MIN, hourOf } from '../time';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const fresh = () => {
  const s = createGame(input);
  s.pendingEvents = [];
  s.finance.balance = 20000;
  return s;
};
/** avança até uma hora em que o boteco está aberto */
const toOpen = (s: GameState) => { while (hourOf(s.now) < 14 || hourOf(s.now) > 22) advance(s, 30, false); s.pendingEvents = []; };

describe('boteco: ir agora', () => {
  it('cobra, registra a refeição, sobe freguesia e conta a visita', () => {
    const s = fresh();
    toOpen(s);
    const before = s.finance.balance;
    const r = visitBoteco(s, { chopp: 2, fritas: 1 }, [], 'agora', false);
    expect(r.ok).toBe(true);
    const b = ensureBoteco(s);
    expect(b.visits).toBe(1);
    expect(b.rapport).toBeGreaterThan(0);
    expect(s.finance.balance).toBeLessThan(before);
    expect(s.food!.log[0].desc).toContain('Seu Valdir');
    expect(s.activity?.kind).toBe('social');
    expect(s.achievements['boteco-primeira']).toBeTruthy();
  });
  it('não funciona fora da cidade nem com pedido vazio', () => {
    const s = fresh();
    toOpen(s);
    expect(visitBoteco(s, {}, [], 'agora', false).ok).toBe(false);
    s.location.cityId = 'sao-paulo';
    expect(visitBoteco(s, { chopp: 1 }, [], 'agora', false).ok).toBe(false);
  });
  it('fiado: bloqueado para cliente novo, liberado com freguesia, respeita o limite e pode ser pago', () => {
    const s = fresh();
    toOpen(s);
    expect(visitBoteco(s, { chopp: 1 }, [], 'fiado', false).ok).toBe(false);
    const b = ensureBoteco(s);
    b.rapport = 40;
    expect(botecoLevel(s).id).toBe('fregues');
    expect(visitBoteco(s, { pf: 2 }, [], 'fiado', false).ok).toBe(true);
    expect(b.tab).toBeGreaterThan(0);
    s.activity = null;
    expect(visitBoteco(s, { pf: 20 }, [], 'fiado', false).ok).toBe(false);
    const bal = s.finance.balance;
    expect(payTab(s).ok).toBe(true);
    expect(b.tab).toBe(0);
    expect(s.finance.balance).toBeLessThan(bal);
  });
  it('fiado esquecido por 3 semanas suspende o crédito e derruba a freguesia', () => {
    const s = fresh();
    const b = ensureBoteco(s);
    b.rapport = 50; b.tab = 90; b.tabSince = s.now - 22 * DAY; b.lastVisit = s.now - 22 * DAY;
    botecoDaily(s);
    expect(b.tabBlocked).toBe(true);
    expect(b.rapport).toBeLessThan(50);
  });
  it('desconto de freguesia e promoção de dia de jogo baixam o preço', () => {
    const s = fresh();
    const base = itemPrice(s, 'chopp');
    ensureBoteco(s).rapport = 90;
    expect(itemPrice(s, 'chopp')).toBeLessThan(base);
    const q = quoteOrder(s, { chopp: 3 }, [], false);
    expect(q.saideira).toBeGreaterThan(0);
  });
});

describe('boteco: mesa para o jogo', () => {
  it('reserva, chega 45 min antes, cobra no apito final e registra o jogo', () => {
    const s = fresh();
    const f = reservableFixtures(s, 1)[0];
    expect(f).toBeTruthy();
    const friends = s.people.filter((p) => p.role === 'amigo').slice(0, 2).map((p) => p.id);
    expect(reserveTable(s, f.id, friends).ok).toBe(true);
    expect(reserveTable(s, f.id, friends).ok).toBe(false);
    advance(s, (f.kickoff - 100 * MIN - s.now) / MIN, false);
    s.pendingEvents = [];
    s.activity = null;
    advance(s, 60, false);
    expect((s as GameState).activity?.kind).toBe('bar-jogo');
    s.pendingEvents = [];
    const bal = s.finance.balance;
    advance(s, 4 * 60, false);
    const b = ensureBoteco(s);
    expect(b.reservations[0].status).toBe('cumprida');
    expect(b.gamesWatched).toBe(1);
    expect(s.finance.balance).toBeLessThan(bal);
    expect(s.matchLog.find((e) => e.fixtureId === f.id)?.how).toBe('bar');
    expect(s.memories?.some((m) => m.key === 'boteco-primeiro-jogo')).toBe(true);
  });
  it('furar a mesa (viajando) tira freguesia', () => {
    const s = fresh();
    const f = reservableFixtures(s, 1)[0];
    ensureBoteco(s).rapport = 30;
    expect(reserveTable(s, f.id, []).ok).toBe(true);
    advance(s, (f.kickoff - 3 * HOUR - s.now) / MIN, false);
    s.pendingEvents = [];
    s.location.cityId = 'sao-paulo';
    advance(s, 3 * 60, false);
    const b = ensureBoteco(s);
    expect(b.reservations[0].status).toBe('perdida');
    expect(b.rapport).toBeLessThan(30);
  });
  it('cancelar com antecedência não custa nada', () => {
    const s = fresh();
    const f = reservableFixtures(s, 1)[0];
    reserveTable(s, f.id, []);
    const b = ensureBoteco(s);
    b.rapport = 20;
    expect(cancelReservation(s, b.reservations[0].id).ok).toBe(true);
    expect(b.rapport).toBe(20);
  });
});
