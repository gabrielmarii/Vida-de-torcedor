import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { mk } from '../time';
import { monthlyBills } from '../finance';
import {
  buyGroceries, cookMeal, cookableMeals, eatOut, ensureFood, mealDailyCost, orderDelivery, pantryPortions, setFoodPrefs, weeklyCart,
} from '../food';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};

function game() {
  const s = createGame(input);
  s.housingId = 'kitnet';
  s.pendingEvents = [];
  s.activity = null;
  s.now = mk(2027, 1, 9, 10); // sábado
  s.needs.satiety = 40;
  s.finance.balance = 5000;
  return s;
}

describe('alimentação', () => {
  it('começa com a geladeira abastecida e cozinha gastando ingredientes', () => {
    const s = game();
    const before = cookableMeals(s);
    expect(before).toBeGreaterThan(5);
    const r = cookMeal(s, 2);
    expect(r.ok).toBe(true);
    expect(cookableMeals(s)).toBe(before - 3);
    expect(pantryPortions(s, 'marmita')).toBe(2);
    expect(s.needs.satiety).toBeGreaterThan(40);
  });

  it('compra no mercado cobra e enche a despensa; feira só abre quarta e domingo', () => {
    const s = game();
    const bal = s.finance.balance;
    const cart = weeklyCart(s, 'supermercado');
    const r = buyGroceries(s, 'supermercado', cart);
    expect(r.ok).toBe(true);
    expect(s.finance.balance).toBeLessThan(bal);
    expect(buyGroceries(s, 'feira', { salada: 1 }).ok).toBe(false); // sábado
  });

  it('atacarejo sai mais barato que mercadinho', () => {
    const a = game();
    const b = game();
    const cart = { arroz: 1, feijao: 2, frango: 2 };
    buyGroceries(a, 'atacarejo', cart);
    buyGroceries(b, 'mercadinho', cart);
    // sem carro, o atacarejo cobra R$ 24 de app ida e volta
    expect(5000 - a.finance.balance - 24).toBeLessThan(5000 - b.finance.balance);
  });

  it('comer fora e delivery cobram; restaurante fechado recusa', () => {
    const s = game();
    s.now = mk(2027, 1, 9, 12, 30);
    const bal = s.finance.balance;
    expect(eatOut(s, 'quilo').ok).toBe(true);
    expect(s.finance.balance).toBeLessThan(bal);
    s.activity = null;
    s.needs.satiety = 30;
    s.now = mk(2027, 1, 9, 9);
    expect(eatOut(s, 'churrascaria').ok).toBe(false);
    s.now = mk(2027, 1, 9, 20);
    expect(orderDelivery(s, 'pizza').ok).toBe(true);
  });

  it('sem comida e sem comer fora, a fome aperta; com rotina, come sozinho', () => {
    const s = game();
    const f = ensureFood(s);
    f.pantry = [];
    setFoodPrefs(s, { fallbackOut: false, autoShop: false });
    advance(s, 36 * 60, false);
    expect(s.needs.satiety).toBeLessThan(20);
    const t = game();
    advance(t, 36 * 60, false);
    expect(t.needs.satiety).toBeGreaterThan(20);
    expect(ensureFood(t).log.length).toBeGreaterThan(2);
  });

  it('dieta e conta do mercado: morando sozinho não paga mais o "supermercado do mês"', () => {
    const s = game();
    expect(monthlyBills(s).some((b) => b.kind === 'alimentacao')).toBe(false);
    s.housingId = 'pais';
    expect(monthlyBills(s).some((b) => b.kind === 'alimentacao')).toBe(true);
  });

  it('custo diário para viagens: cozinhar < econômico < médio < turistão, capital mais cara', () => {
    const c = mealDailyCost('itapetininga', 'cozinhar');
    const e = mealDailyCost('itapetininga', 'economico');
    const m = mealDailyCost('itapetininga', 'medio');
    const t = mealDailyCost('itapetininga', 'turistao');
    expect(c).toBeLessThan(e);
    expect(e).toBeLessThan(m);
    expect(m).toBeLessThan(t);
    expect(mealDailyCost('sao-paulo', 'medio')).toBeGreaterThan(m);
    expect(mealDailyCost('sao-paulo', 'medio', 3)).toBe(mealDailyCost('sao-paulo', 'medio') * 3);
  });
});
