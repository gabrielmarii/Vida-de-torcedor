import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { buyItem, buyTicket, salesOpen, ticketPrice } from '../actions';
import { monthlyBills } from '../finance';
import { activePlan, cancelSocio, joinSocio, planPrice, redeemReward, socioTicketDiscount, travelOff } from '../socio';
import { ensureMemories, hasMemory, recordMemory } from '../memories';
import { DAY, MIN } from '../time';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

const fresh = () => {
  const s = createGame(input);
  s.pendingEvents = [];
  s.finance.balance = 50000;
  return s;
};
const nextHome = (s: GameState) => s.league.fixtures.filter((f) => !f.played && f.home === 'palmeiras' && f.kickoff > s.now + 3 * DAY).sort((a, b) => a.kickoff - b.kickoff)[0];

describe('sócio-torcedor', () => {
  it('adesão cobra a 1ª mensalidade, cria carteirinha, memória e conta mensal', () => {
    const s = fresh();
    const before = s.finance.balance;
    expect(joinSocio(s, 'paixao').ok).toBe(true);
    expect(s.finance.balance).toBeCloseTo(before - planPrice(s, 'paixao'), 2);
    expect(s.socio?.number).toMatch(/^PAL-\d{6}$/);
    expect(hasMemory(s, 'socio')).toBe(true);
    expect(s.phone.gallery[0].title).toContain('sócio');
    expect(monthlyBills(s).some((b) => b.kind === 'socio' && b.amount === planPrice(s, 'paixao'))).toBe(true);
    expect(joinSocio(s, 'elite').ok).toBe(false);
  });

  it('dá desconto no ingresso do titular em casa e abre a pré-venda antes', () => {
    const s = fresh();
    const f = nextHome(s);
    s.now = f.kickoff - 21 * DAY;
    expect(salesOpen(s, f)).toBe(false);
    joinSocio(s, 'raiz');
    expect(salesOpen(s, f)).toBe(true);
    const unit = ticketPrice(s, f, 'arquibancada');
    expect(socioTicketDiscount(s, f, unit)).toBe(Math.round(unit * 0.3));
    const res = buyTicket(s, f, 'arquibancada', 2, [], 'metro', { type: 'saldo' });
    expect(res.ok).toBe(true);
    expect(s.tickets[0].price).toBe(unit * 2 - Math.round(unit * 0.3));
    const away = s.league.fixtures.find((x) => x.away === 'palmeiras')!;
    expect(socioTicketDiscount(s, away, 100)).toBe(0);
  });

  it('desconto na loja, nas viagens de jogo e suspensão por atraso', () => {
    const s = fresh();
    joinSocio(s, 'elite');
    const before = s.finance.balance;
    buyItem(s, 'camisa-1', { type: 'saldo' });
    const paid = before - s.finance.balance;
    expect(paid).toBeLessThan(400);
    expect(hasMemory(s, 'primeira-camisa')).toBe(true);
    const f = s.league.fixtures.find((x) => x.away === 'palmeiras')!;
    expect(travelOff(s, f.id)).toBe(0.1);
    expect(travelOff(s, undefined)).toBe(0);
    s.finance.bills.push({ id: 'b1', kind: 'socio', name: 'Sócio', amount: 149.9, due: s.now - 20 * DAY, paid: false, overdueDays: 20, fine: 0 });
    expect(activePlan(s)).toBeNull();
    expect(cancelSocio(s).ok).toBe(true);
    expect(s.socio).toBeNull();
  });

  it('resgata experiência com pontos na cidade do clube', () => {
    const s = fresh();
    joinSocio(s, 'elite');
    s.socio!.points = 2000;
    const n = s.inventory.length;
    const r = redeemReward(s, 'jogador');
    expect(r.ok).toBe(true);
    expect(s.socio!.points).toBe(800);
    expect(s.inventory.length).toBe(n + 1);
    expect(s.memories.some((m) => m.title.startsWith('Encontro com'))).toBe(true);
  });

  it('faz check-in e registra o primeiro jogo como memória com detalhes', () => {
    const s = fresh();
    joinSocio(s, 'paixao');
    const f = nextHome(s);
    s.now = f.kickoff - 10 * DAY;
    expect(buyTicket(s, f, 'arquibancada', 1, [], 'metro', { type: 'saldo' }).ok).toBe(true);
    const pts = s.socio!.points;
    for (let t = s.now; t < f.kickoff + 3 * 60 * MIN; t += 6 * 60 * MIN) { advance(s, 6 * 60, false); s.pendingEvents = []; }
    expect(f.played).toBe(true);
    expect(s.fan.gamesAttended).toBe(1);
    expect(s.socio!.checkins).toBe(1);
    expect(s.socio!.points).toBeGreaterThanOrEqual(pts + 50);
    const m = s.memories.find((x) => x.key === 'primeiro-jogo')!;
    expect(m).toBeTruthy();
    expect(m.details.some((d) => d.label === 'Placar')).toBe(true);
    expect(m.momentId).toBeTruthy();
    // a conquista não cria uma memória duplicada
    expect(s.memories.filter((x) => x.key === 'primeiro-jogo')).toHaveLength(1);
  });
});

describe('memórias de arquibancada', () => {
  it('não repete a mesma chave', () => {
    const s = fresh();
    const base = { key: 'x', category: 'estadio' as const, title: 'X', desc: '', place: '', art: '⚽', hue: 0, details: [] };
    expect(recordMemory(s, base)).toBeTruthy();
    expect(recordMemory(s, base)).toBeNull();
  });

  it('save antigo recupera a trajetória a partir das conquistas', () => {
    const s = fresh();
    const old = s as unknown as Record<string, unknown>;
    delete old.memories;
    delete old.socio;
    s.achievements = { 'primeiro-jogo': s.now - DAY, 'primeiro-emprego': s.now - 2 * DAY, 'primeira-viagem': s.now };
    const list = ensureMemories(s);
    expect(list.map((m) => m.key)).toEqual(['primeiro-jogo', 'primeira-viagem']);
  });
});
