import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { DAY, mk, startOfDay } from '../time';
import { bookPlan, ensureTrips, estimatePlan, listPackages, mealDailyCost, newDraft, savePlan, topSpots, tripPlansDaily } from '../tripPlanner';
import { PACKAGE_TEMPLATES } from '../../data/tripPackages';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

function fresh() {
  const s = createGame(input);
  s.pendingEvents = [];
  s.finance.balance = 100_000;
  s.rng = 4242;
  return s;
}

describe('planejador de viagens', () => {
  it('estima custo de vários dias com todas as linhas', () => {
    const s = fresh();
    const d = newDraft(s, 'rio', startOfDay(s.now) + 20 * DAY, 4, { spots: topSpots('rio', 3).map((x) => x.id) });
    const e = estimatePlan(s, d);
    expect(e.blockers).toEqual([]);
    expect(e.days).toBe(5);
    expect(e.perDay).toHaveLength(5);
    const ids = e.lines.map((l) => l.id);
    for (const id of ['ida', 'volta', 'hospedagem', 'locomocao', 'comida', 'passeios', 'imprevistos']) expect(ids).toContain(id);
    expect(e.total).toBe(e.lines.reduce((a, l) => a + l.amount, 0));
    // mais dias = mais caro
    const e2 = estimatePlan(s, { ...d, nights: 6, local: Array(7).fill('metro') });
    expect(e2.total).toBeGreaterThan(e.total);
  });

  it('metrô é mais barato que app; a pé é de graça', () => {
    const s = fresh();
    const base = newDraft(s, 'sao-paulo', startOfDay(s.now) + 15 * DAY, 3, { go: 'onibus' });
    const cost = (m: 'metro' | 'app' | 'a-pe') => estimatePlan(s, { ...base, local: Array(4).fill(m) }).lines.find((l) => l.id === 'locomocao')!.amount;
    expect(cost('metro')).toBeLessThan(cost('app'));
    expect(cost('a-pe')).toBe(0);
  });

  it('comida varia com o estilo', () => {
    expect(mealDailyCost('rio', 'cozinhar', 1)).toBeLessThan(mealDailyCost('rio', 'turistao', 1));
    expect(mealDailyCost('rio', 'medio', 2)).toBe(2 * mealDailyCost('rio', 'medio', 1));
  });

  it('reserva o roteiro inteiro e cobra a locomoção dos dias', () => {
    const s = fresh();
    s.league.fixtures = [];
    const d = newDraft(s, 'curitiba', startOfDay(s.now) + 10 * DAY, 2, { go: 'onibus', stay: 'pousada', local: ['app', 'app', 'app'] });
    const r = bookPlan(s, d, { type: 'saldo' });
    expect(r.ok, r.msg).toBe(true);
    const p = ensureTrips(s)[0];
    expect(p.status).toBe('reservado');
    expect(p.bookingIds.length).toBe(2);
    expect(p.stayId).toBeTruthy();
    // simula estar na cidade no dia seguinte ao da ida
    s.location.cityId = 'curitiba';
    s.now = startOfDay(d.start) + DAY + 1000;
    const bal = s.finance.balance;
    tripPlansDaily(s);
    expect(s.finance.balance).toBeLessThan(bal);
    expect(p.localSpent).toBeGreaterThan(0);
    expect(p.status).toBe('em-viagem');
    s.now = startOfDay(d.start) + 5 * DAY;
    tripPlansDaily(s);
    expect(p.status).toBe('concluido');
    expect(p.spent).toBeGreaterThan(0);
  });

  it('pacotes têm desconto e não quebram o jogo rodando', () => {
    const s = fresh();
    const pk = listPackages(s);
    expect(pk.length).toBeGreaterThan(0);
    for (const p of pk) {
      expect(p.price).toBeLessThan(p.est.bookable + 1);
      expect(p.saving).toBeGreaterThanOrEqual(0);
    }
    const p = pk.find((x) => !x.fixture) ?? pk[0];
    const r = bookPlan(s, p.draft, { type: 'saldo' }, { pkg: p.tpl });
    expect(r.ok, r.msg).toBe(true);
    expect(s.finance.transactions.some((t) => t.desc.startsWith('Desconto do pacote'))).toBe(true);
    savePlan(s, newDraft(s, 'salvador', startOfDay(s.now) + 30 * DAY, 3));
    expect(ensureTrips(s).some((x) => x.status === 'rascunho')).toBe(true);
    advance(s, 2 * DAY);
    expect(PACKAGE_TEMPLATES.length).toBeGreaterThan(3);
  });
});
