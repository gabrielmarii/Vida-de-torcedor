import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { blockAllowed, blockPrice, buyTicket, salesOpen } from '../actions';
import { bestSeats, blockAvailability, stadiumLayout, ticketPlace } from '../stadium';
import { CLUBS } from '../../data/clubs';
import { STADIUMS } from '../../data/stadiums';
import { mk } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};

describe('mapa do estádio', () => {
  it('todo estádio tem setores de todos os tipos e ids únicos', () => {
    for (const c of CLUBS) {
      const l = stadiumLayout(c.id);
      const types = new Set(l.blocks.map((b) => b.type));
      for (const t of ['arquibancada', 'cadeira', 'cadeira-especial', 'camarote', 'visitante']) expect(types.has(t as never), `${c.stadium} sem ${t}`).toBe(true);
      expect(new Set(l.blocks.map((b) => b.id)).size).toBe(l.blocks.length);
    }
  });

  it('compra lugares escolhidos no mapa, debita o saldo e bloqueia os lugares', () => {
    const s = createGame(input);
    s.finance.balance = 50000;
    const f = s.league.fixtures.find((x) => x.home === 'palmeiras' && salesOpen(s, x)) ?? s.league.fixtures.find((x) => x.home === 'palmeiras')!;
    s.now = f.kickoff - 5 * 86400_000;
    const layout = stadiumLayout(f.home);
    const b = layout.blocks.find((x) => blockAllowed(s, f, x) && !blockAvailability(s, f, x).soldOut && blockAvailability(s, f, x).free >= 3)!;
    const seats = bestSeats(b, blockAvailability(s, f, b).taken, 3);
    expect(seats).toHaveLength(3);
    const before = s.finance.balance;
    const r = buyTicket(s, f, b.type, 3, [], 'metro', { type: 'saldo' }, { blockId: b.id, seats });
    expect(r.ok, r.msg).toBe(true);
    expect(before - s.finance.balance).toBe(blockPrice(s, f, b) * 3);
    const t = s.tickets.at(-1)!;
    expect(t.seats).toEqual(seats);
    expect(ticketPlace(t)).toContain(b.name);
    for (const id of seats) expect(blockAvailability(s, f, b).taken.has(id)).toBe(true);
  });

  it('recusa lugar vendido e setor da torcida adversária', () => {
    const s = createGame(input);
    s.finance.balance = 50000;
    const f = s.league.fixtures.find((x) => x.home === 'palmeiras')!;
    s.now = f.kickoff - 5 * 86400_000;
    const layout = stadiumLayout(f.home);
    const vis = layout.blocks.find((x) => x.type === 'visitante')!;
    expect(buyTicket(s, f, vis.type, 1, [], 'metro', { type: 'saldo' }, { blockId: vis.id, seats: [`${vis.id}-A1`] }).ok).toBe(false);
    const b = layout.blocks.find((x) => blockAllowed(s, f, x) && blockAvailability(s, f, x).taken.size > 0)!;
    const sold = [...blockAvailability(s, f, b).taken][0];
    expect(buyTicket(s, f, b.type, 1, [], 'metro', { type: 'saldo' }, { blockId: b.id, seats: [sold] }).ok).toBe(false);
  });
});

describe('estádio próprio de cada clube', () => {
  it('todo clube tem ficha própria, com setor visitante e torcida da casa', () => {
    for (const c of CLUBS) {
      expect(STADIUMS[c.id], `${c.name} sem ficha de estádio`).toBeTruthy();
      const l = stadiumLayout(c.id);
      expect(l.blocks.some((b) => b.type === 'visitante')).toBe(true);
      expect(l.blocks.every((b) => b.points.every(([x, y]) => x >= 0 && y >= 0 && x <= l.view.w && y <= l.view.h))).toBe(true);
    }
  });

  it('usa os nomes reais dos setores e muda o visitante no Maracanã conforme o mandante', () => {
    expect(stadiumLayout('santos').blocks.some((b) => b.sector === 'Arquibancada Visitante')).toBe(true);
    expect(stadiumLayout('cruzeiro').blocks.find((b) => b.type === 'visitante')!.sector).toContain('Roxo Superior');
    expect(stadiumLayout('flamengo').blocks.find((b) => b.type === 'visitante')!.side).toBe('S');
    expect(stadiumLayout('fluminense').blocks.find((b) => b.type === 'visitante')!.side).toBe('N');
  });
});
