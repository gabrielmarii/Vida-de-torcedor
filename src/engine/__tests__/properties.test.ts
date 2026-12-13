import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { DAY, mk } from '../time';
import { ensureHome, listingsFor, rentHome, comfort, housingDaily } from '../housing';
import { buyItem, buyProperty, makePrimary, propertiesOf, rentProperty, sellItem, sellProperty, setLeasing, rentalIncome } from '../properties';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'superior',
};
function game() {
  const s = createGame(input);
  s.pendingEvents = []; s.activity = null; s.now = mk(2027, 2, 9, 10);
  s.needs.energy = 90; s.finance.creditScore = 700; s.finance.balance = 3000000;
  if (s.job) s.job.salary = 20000;
  return s;
}

describe('vários imóveis e itens', () => {
  it('compra extra, aluga para inquilino e recebe aluguel; vende', () => {
    const s = game();
    const l = listingsFor(s, 'sorocaba').find((x) => x.mode === 'venda' && x.type === 'apto1')!;
    const r = buyProperty(s, l.id, l.price, 240);
    expect(r.ok).toBe(true);
    expect(buyProperty(s, l.id, l.price, 240).ok).toBe(false);
    const p = propertiesOf(s)[0];
    expect(setLeasing(s, p.id, true).ok).toBe(true);
    s.rng = 1;
    for (let i = 0; i < 80 && !p.tenant; i++) { s.now += DAY; housingDaily(s); }
    expect(p.tenant).not.toBeNull();
    expect(rentalIncome(s)).toBeGreaterThan(0);
    expect(sellProperty(s, p.id).ok).toBe(true);
    expect(propertiesOf(s)).toHaveLength(0);
  });

  it('troca a moradia principal e a antiga vira extra', () => {
    const s = game();
    const l = listingsFor(s, 'itapetininga').find((x) => x.mode === 'aluguel' && x.type === 'apto1')!;
    expect(rentProperty(s, l.id).ok).toBe(true);
    const id = propertiesOf(s)[0].id;
    const before = ensureHome(s).dwelling;
    expect(makePrimary(s, id).ok).toBe(true);
    expect(ensureHome(s).dwelling?.type).toBe('apto1');
    expect(propertiesOf(s).length).toBe(before ? 1 : 0);
    void rentHome;
  });

  it('itens aumentam conforto e podem ser vendidos', () => {
    const s = game();
    const c0 = comfort(s);
    expect(buyItem(s, 'maqlavar').ok).toBe(true);
    expect(buyItem(s, 'maqlavar').ok).toBe(false);
    expect(comfort(s)).toBeGreaterThan(c0);
    expect(buyItem(s, 'piscina').ok).toBe(false);
    expect(sellItem(s, 'maqlavar').ok).toBe(true);
  });
});
