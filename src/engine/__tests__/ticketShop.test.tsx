// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createGame } from '../newGame';
import { buyTicket, salesOpen } from '../actions';
import { clubFixtures } from '../league';
import { bestSeats, blockAvailability, stadiumLayout } from '../stadium';
import { eTicketOf, gameDemand, gateFor, qrMatrix, rankBlocks, sectorProfile, ticketQuote, virtualQueue } from '../ticketShop';
import { DAY, mk } from '../time';

const input = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
} as Parameters<typeof createGame>[0];

function setup() {
  const s = createGame(input);
  s.finance.balance = 1e7;
  const f = clubFixtures(s.league, 'corinthians').find((x) => !x.played && x.home === 'corinthians')!;
  s.now = f.kickoff - 5 * DAY;
  expect(salesOpen(s, f)).toBe(true);
  return { s, f, layout: stadiumLayout(f.venue ?? f.home) };
}

describe('loja de ingressos', () => {
  it('a cotação bate com o valor cobrado na compra', () => {
    const { s, f, layout } = setup();
    const block = rankBlocks(s, f, layout, 'preco')[0];
    const q = ticketQuote(s, f, block, 2);
    const before = s.finance.balance;
    const seats = bestSeats(block, blockAvailability(s, f, block).taken, 2);
    expect(seats.length).toBe(2);
    const r = buyTicket(s, f, block.type, 2, [], 'uber', { type: 'saldo' }, { blockId: block.id, seats });
    expect(r.ok).toBe(true);
    expect(before - s.finance.balance).toBe(q.total);
  });

  it('procura e ranking de setores', () => {
    const { s, f, layout } = setup();
    const d = gameDemand(s, f, layout);
    expect(d.total).toBeGreaterThan(0);
    expect(d.free).toBeLessThanOrEqual(d.total);
    expect(['good', 'warn', 'bad']).toContain(d.tone);
    const cheap = rankBlocks(s, f, layout, 'preco');
    expect(cheap.length).toBeGreaterThan(0);
    const view = rankBlocks(s, f, layout, 'visao');
    expect(sectorProfile(layout, view[0]).view).toBeGreaterThanOrEqual(sectorProfile(layout, view[view.length - 1]).view);
    for (const b of layout.blocks) { const p = sectorProfile(layout, b); expect(p.view).toBeGreaterThanOrEqual(1); expect(p.view).toBeLessThanOrEqual(5); }
  });

  it('fila virtual só na abertura de jogo disputado', () => {
    const { s, f } = setup();
    s.now = f.kickoff - 5 * DAY;
    expect(virtualQueue(s, f).active).toBe(false);
  });

  it('QR e portão são estáveis', () => {
    const a = qrMatrix('0123456789'), b = qrMatrix('0123456789');
    expect(a).toEqual(b);
    expect(a.length).toBe(25);
    expect(a[0][0]).toBe(true);
    expect(gateFor({ side: 'N' }, 'x')).toMatch(/^Portão [A-O]$/);
  });
});

describe('e-Ticket', () => {
  it('monta os campos do ingresso oficial, por lugar', () => {
    const { s, f, layout } = setup();
    const block = rankBlocks(s, f, layout, 'preco')[0];
    const seats = bestSeats(block, blockAvailability(s, f, block).taken, 2);
    expect(buyTicket(s, f, block.type, 2, [], 'uber', { type: 'saldo' }, { blockId: block.id, seats }).ok).toBe(true);
    const t = s.tickets[s.tickets.length - 1];
    const a = eTicketOf(s, f, t, 0), b = eTicketOf(s, f, t, 1);
    expect(a.event).toMatch(/^[A-Z .]+ X [A-Z .]+ \([A-Z]{2,3}\d\d\)$/);
    expect(a.subsetor).toBe(String(block.num));
    expect(a.gate).toMatch(/^[A-Z]$/);
    expect(a.seat).toMatch(/^[A-Z] - \d+$/);
    expect(a.document).toMatch(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/);
    expect(a.ticketNo).not.toBe(b.ticketNo);
    expect(a.reservation).toBe(b.reservation);
    expect(a.price * 2).toBeCloseTo(t.price, 1);
  });
});
