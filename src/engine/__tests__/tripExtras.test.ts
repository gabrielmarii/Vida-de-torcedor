import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { planAllRoutes } from '../allRoutes';
import { bookTransport } from '../actions';
import { searchFlights, searchBuses } from '../travel';
import {
  addPriceAlert, buyInsurance, checkInOnline, compareRoutes, downloadOffline, ensureExtras, fareSnapshot, freeSeats, giveTicket, insuranceOf, insurancePrice,
  itineraryItems, cityGuide, nextTripChecklist, quickBuyPlan, resaleOffer, resellTicket, rollMishaps, shareItinerary, stayProfile, toggleCheck, travelAlertsDaily,
} from '../tripExtras';
import { buyTicket } from '../actions';
import { DAY, HOUR, mk, startOfDay } from '../time';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const newG = () => { const s = createGame(input); s.rng = 11; s.finance.balance = 500000; return s; };
const book = (s: GameState, from: string, to: string, days: number, mode: 'aviao' | 'onibus' = 'onibus') => {
  const d = startOfDay(s.now) + days * DAY;
  const o = (mode === 'aviao' ? searchFlights : searchBuses)(from, to, d, s.now).filter((x) => x.depart > s.now)[0];
  const r = bookTransport(s, o, { passengers: 1, companions: [], seats: [o.seatsTaken.includes(100) ? 101 : 100], travelClass: mode === 'aviao' ? 'Econômica' : '', baggage: mode === 'aviao' ? 'mala23' : '', pay: { type: 'saldo' } });
  expect(r.msg).toBeTruthy(); if (!r.ok) throw new Error(r.msg);
  return s.bookings[s.bookings.length - 1];
};

describe('comparar roteiros', () => {
  it('monta linhas e marca o melhor', () => {
    const s = newG();
    const go = startOfDay(s.now) + 3 * DAY;
    const r = planAllRoutes(s, 'itapetininga', 'rio', go, go + 2 * DAY, null, 2);
    const rows = compareRoutes(r.slice(0, 3), 2);
    expect(rows.length).toBeGreaterThan(5);
    const price = rows.find((x) => x.label === 'Por pessoa')!;
    expect(price.cells).toHaveLength(Math.min(3, r.length));
    expect(compareRoutes(r.slice(0, 1), 2)).toEqual([]);
  });
});

describe('alertas de preço', () => {
  it('cria, avisa quando o preço cai e não repete', () => {
    const s = newG();
    const date = startOfDay(s.now) + 20 * DAY;
    const snap = fareSnapshot(s, 'aviao', 'sao-paulo', 'rio', date);
    expect(snap.min).toBeGreaterThan(0);
    const r = addPriceAlert(s, { mode: 'aviao', from: 'sao-paulo', to: 'rio', date, target: snap.min! + 50 });
    expect(r.msg).toBeTruthy(); if (!r.ok) throw new Error(r.msg);
    expect(addPriceAlert(s, { mode: 'aviao', from: 'sao-paulo', to: 'rio', date }).ok).toBe(false);
    const n0 = s.notifications.length;
    travelAlertsDaily(s);
    expect(s.notifications.length).toBeGreaterThan(n0);
    const n1 = s.notifications.length;
    travelAlertsDaily(s);
    expect(s.notifications.length).toBe(n1);
  });
});

describe('check-in com assento', () => {
  it('troca de assento dentro das 48h', () => {
    const s = newG();
    const b = book(s, 'sao-paulo', 'rio', 5, 'aviao');
    expect(checkInOnline(s, b.id).ok).toBe(false);
    s.now = b.option.depart - 10 * HOUR;
    const seat = freeSeats(b).find((x) => x.extra === 0)!;
    const r = checkInOnline(s, b.id, seat.n);
    expect(r.msg).toBeTruthy(); if (!r.ok) throw new Error(r.msg);
    expect(b.checkedIn).toBe(true);
    expect(b.seats).toEqual([seat.n]);
  });
});

describe('hospedagem', () => {
  it('perfil é estável e tem fotos e avaliações', () => {
    const a = stayProfile('Hotel X — Rio', 'hotel', 4.2);
    expect(stayProfile('Hotel X — Rio', 'hotel', 4.2)).toEqual(a);
    expect(a.photos.length).toBeGreaterThanOrEqual(4);
    expect(a.reviews.length).toBeGreaterThanOrEqual(3);
    expect(stayProfile('Casa Y', 'casa', 4).photos.some((p) => p.scene === 'churrasqueira')).toBe(true);
  });
});

describe('mapa offline', () => {
  it('guia da cidade e download', () => {
    const s = newG();
    const g = cityGuide(s, 'rio');
    expect(g.pins.some((p) => p.kind === 'aeroporto')).toBe(true);
    expect(g.downloaded).toBe(false);
    expect(downloadOffline(s, 'rio').ok).toBe(true);
    expect(downloadOffline(s, 'rio').ok).toBe(false);
    expect(cityGuide(s, 'rio').downloaded).toBe(true);
  });
});

describe('ingressos', () => {
  const upcoming = (s: GameState) => s.league.fixtures.filter((f) => !f.played && f.kickoff > s.now + 3 * DAY && (f.home === s.character.clubId));
  it('compra rápida sugere um lugar que dá para comprar', () => {
    const s = newG();
    const f = upcoming(s)[0];
    s.now = f.kickoff - 10 * DAY;
    const p = quickBuyPlan(s, f, 2);
    expect(p).not.toBeNull();
    expect(p!.seats).toHaveLength(2);
  });
  it('revende e passa o ingresso', () => {
    const s = newG();
    const f = upcoming(s)[0];
    s.now = f.kickoff - 10 * DAY;
    const p = quickBuyPlan(s, f, 1)!;
    const r = buyTicket(s, f, 'arquibancada', 1, [], p.urban, { type: 'saldo' }, { blockId: p.blockId, seats: p.seats });
    expect(r.msg).toBeTruthy(); if (!r.ok) throw new Error(r.msg);
    const t = s.tickets[s.tickets.length - 1];
    const offer = resaleOffer(s, t)!;
    expect(offer.payout).toBeLessThan(offer.gross);
    const before = s.finance.balance;
    expect(resellTicket(s, t.id).ok).toBe(true);
    expect(s.finance.balance).toBe(before + offer.payout);
    expect(t.status).toBe('revendido');
    expect(resellTicket(s, t.id).ok).toBe(false);
    // passar para amigo
    const s2 = newG(); const f2 = upcoming(s2)[0]; s2.now = f2.kickoff - 10 * DAY;
    const p2 = quickBuyPlan(s2, f2, 1)!;
    buyTicket(s2, f2, 'arquibancada', 1, [], p2.urban, { type: 'saldo' }, { blockId: p2.blockId, seats: p2.seats });
    const who = s2.people[0];
    expect(giveTicket(s2, s2.tickets[s2.tickets.length - 1].id, who.id).ok).toBe(true);
  });
});

describe('seguro viagem', () => {
  it('contrata uma vez e reembolsa mala extraviada / atraso', () => {
    const s = newG();
    const b = book(s, 'sao-paulo', 'rio', 5, 'aviao');
    const before = s.finance.balance;
    expect(buyInsurance(s, b.id, 'completo').ok).toBe(true);
    expect(s.finance.balance).toBeLessThan(before);
    expect(buyInsurance(s, b.id, 'basico').ok).toBe(false);
    expect(insuranceOf(s, b.id)!.paid).toBe(insurancePrice(b, 'completo'));
    const w = s.finance.balance;
    rollMishaps(s, b, 240);
    expect(s.finance.balance).toBeGreaterThan(w - 1);
    expect(insuranceOf(s, b.id)!.claims.length).toBeGreaterThan(0);
  });
  it('sem seguro, o atraso não paga nada', () => {
    const s = newG();
    const b = book(s, 'sao-paulo', 'rio', 5, 'aviao');
    const w = s.finance.balance;
    rollMishaps(s, b, 300);
    expect(s.finance.balance).toBeLessThanOrEqual(w);
  });
});

describe('roteiro compartilhado e checklist', () => {
  it('lista o que está marcado, envia e registra respostas', () => {
    const s = newG();
    book(s, 'itapetininga', 'sao-paulo', 4);
    expect(itineraryItems(s).length).toBe(1);
    const ids = s.people.slice(0, 2).map((p) => p.id);
    const r = shareItinerary(s, ids);
    expect(r.msg).toBeTruthy(); if (!r.ok) throw new Error(r.msg);
    expect(ensureExtras(s).shared[0].people).toHaveLength(2);
    expect(shareItinerary(s, []).ok).toBe(false);
  });
  it('checklist acusa volta e marca itens manuais', () => {
    const s = newG();
    const b = book(s, 'itapetininga', 'sao-paulo', 4);
    let c = nextTripChecklist(s)!;
    expect(c.key).toBe(b.id);
    expect(c.items.find((i) => i.id === 'volta')!.done).toBe(false);
    const pend = c.pending;
    toggleCheck(s, b.id, 'mala');
    c = nextTripChecklist(s)!;
    expect(c.pending).toBe(pend - 1);
    toggleCheck(s, b.id, 'mala');
    expect(nextTripChecklist(s)!.pending).toBe(pend);
  });
});
