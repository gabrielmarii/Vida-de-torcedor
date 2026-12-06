import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { DAY, mk } from '../time';
import { monthlyBills, payBill } from '../finance';
import {
  backToParents, buyFurniture, buyHome, buyQuote, comfort, ensureHome, fixIssue, callLandlord, homeValue, listingsFor, payMortgageExtra,
  rentHome, rentQuote, sellHome, toggleInsurance, housingDaily, effFurn,
} from '../housing';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'apertado', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'superior',
};

function game(fin: 'apertado' | 'medio' | 'confortavel' = 'apertado') {
  const s = createGame({ ...input, financial: fin });
  s.pendingEvents = [];
  s.activity = null;
  s.now = mk(2027, 2, 9, 10);
  s.needs.energy = 90;
  s.finance.creditScore = 700;
  s.finance.balance = 400000;
  if (!s.job) s.job = { defId: 'x', company: 'Y', title: 'T', salary: 12000, days: [1, 2, 3, 4, 5], start: 8, end: 17, hiredAt: s.now - 400 * DAY, performance: 70, absences: [], lastRaiseAsk: 0, dayOffs: [], overtime: [], workedToday: 0, absentToday: 0 };
  s.job.salary = 12000;
  return s;
}

describe('moradia', () => {
  it('jogo novo tem estado de moradia coerente com o housingId', () => {
    const a = game('apertado');
    expect(ensureHome(a).dwelling).toBeNull();
    const b = game('medio');
    expect(ensureHome(b).dwelling?.type).toBe('kitnet');
    expect(b.housingId).toBe('kitnet');
  });

  it('anúncios são estáveis no mês e existem aluguel e venda', () => {
    const s = game();
    const a = listingsFor(s, 'itapetininga');
    const b = listingsFor(s, 'itapetininga');
    expect(a).toEqual(b);
    expect(a.some((l) => l.mode === 'aluguel')).toBe(true);
    expect(a.some((l) => l.mode === 'venda')).toBe(true);
    expect(listingsFor(s, 'buenos-aires')).toEqual([]);
  });

  it('aluga com caução, gera contas de aluguel/condomínio e sincroniza housingId', () => {
    const s = game();
    const l = listingsFor(s, 'itapetininga').find((x) => x.mode === 'aluguel' && x.type === 'apto2')!;
    const before = s.finance.balance;
    const r = rentHome(s, l.id, 'caucao');
    expect(r.ok).toBe(true);
    expect(s.housingId).toBe('apto');
    expect(before - s.finance.balance).toBeGreaterThan(l.rent * 3);
    const bills = monthlyBills(s);
    expect(bills.find((b) => b.kind === 'aluguel')?.amount).toBe(l.rent);
    expect(bills.some((b) => b.kind === 'energia')).toBe(true);
    if (l.condo) expect(bills.some((b) => b.kind === 'condominio')).toBe(true);
  });

  it('recusa aluguel com renda insuficiente', () => {
    const s = game();
    s.job!.salary = 1000;
    const l = listingsFor(s, 'itapetininga').find((x) => x.mode === 'aluguel' && x.type === 'apto2')!;
    expect(rentHome(s, l.id, 'caucao').ok).toBe(false);
    expect(rentQuote(s, l, 'caucao').incomeOk).toBe(false);
  });

  it('muda de cidade ao alugar em outra (transfere casa)', () => {
    const s = game();
    const l = listingsFor(s, 'sorocaba').find((x) => x.mode === 'aluguel')!;
    expect(rentHome(s, l.id, 'seguro').ok).toBe(true);
    expect(s.character.homeCityId).toBe('sorocaba');
    expect(ensureHome(s).dwelling?.cityId).toBe('sorocaba');
  });

  it('compra financiada: parcela vira conta, amortiza ao pagar e quita', () => {
    const s = game();
    const l = listingsFor(s, 'itapetininga').find((x) => x.mode === 'venda' && x.type === 'kitnet')!;
    const q = buyQuote(s, l, 0, 120);
    expect(q.down).toBe(Math.ceil(l.price * 0.2));
    const r = buyHome(s, l.id, 0, 120);
    expect(r.ok).toBe(true);
    const h = ensureHome(s);
    expect(h.mortgage?.balance).toBe(q.financed);
    expect(homeValue(s)).toBeGreaterThan(0);
    s.finance.bills = [];
    const bill = { ...monthlyBills(s).find((b) => b.kind === 'financiamento')!, id: 'b1', due: s.now, paid: false, overdueDays: 0, fine: 0 };
    s.finance.bills.push(bill);
    expect(payBill(s, 'b1').ok).toBe(true);
    expect(h.mortgage!.balance).toBeLessThan(q.financed);
    expect(h.mortgage!.remaining).toBe(119);
    expect(payMortgageExtra(s, 'all').ok).toBe(true);
    expect(h.mortgage).toBeNull();
  });

  it('banco recusa score baixo ou parcela acima da renda', () => {
    const s = game();
    const l = listingsFor(s, 'itapetininga').find((x) => x.mode === 'venda' && x.type === 'sobrado')!;
    s.job!.salary = 2000;
    expect(buyHome(s, l.id, 0, 120).ok).toBe(false);
    s.job!.salary = 50000;
    s.finance.creditScore = 300;
    expect(buyHome(s, l.id, 0, 360).ok).toBe(false);
  });

  it('venda quita o saldo devedor e volta para os pais', () => {
    const s = game();
    const l = listingsFor(s, 'itapetininga').find((x) => x.mode === 'venda' && x.type === 'kitnet')!;
    buyHome(s, l.id, 0, 240);
    expect(sellHome(s).ok).toBe(true);
    expect(ensureHome(s).dwelling).toBeNull();
    expect(ensureHome(s).mortgage).toBeNull();
    expect(s.housingId).toBe('pais');
  });

  it('mobília eleva o conforto e a geladeira estende a validade', () => {
    const s = game();
    const l = listingsFor(s, 'itapetininga').find((x) => x.mode === 'aluguel' && x.type === 'kitnet' && !x.furnished)!;
    rentHome(s, l.id, 'seguro');
    const c0 = comfort(s);
    expect(buyFurniture(s, 'cama', 2).ok).toBe(true);
    expect(buyFurniture(s, 'cozinha', 2).ok).toBe(true);
    expect(comfort(s)).toBeGreaterThan(c0);
    expect(effFurn(s, 'cozinha')).toBe(2);
    expect(buyFurniture(s, 'cama', 1).ok).toBe(false);
  });

  it('problema estrutural no aluguel é do proprietário e se resolve sozinho', () => {
    const s = game();
    const l = listingsFor(s, 'itapetininga').find((x) => x.mode === 'aluguel' && x.type === 'apto2')!;
    rentHome(s, l.id, 'caucao');
    const h = ensureHome(s);
    h.issues.push({ id: 'i1', kind: 'vazamento', cost: 500, since: s.now, payer: 'dono' });
    expect(fixIssue(s, 'i1').ok).toBe(false);
    expect(callLandlord(s, 'i1').ok).toBe(true);
    s.now = h.issues[0].fixAt! + DAY;
    housingDaily(s);
    expect(h.issues.length).toBe(0);
  });

  it('seguro reduz o custo de sinistro', () => {
    const s = game();
    const l = listingsFor(s, 'itapetininga').find((x) => x.mode === 'aluguel' && x.type === 'apto2')!;
    rentHome(s, l.id, 'caucao');
    const h = ensureHome(s);
    h.issues.push({ id: 'i2', kind: 'eletrica', cost: 1000, since: s.now, payer: 'voce' });
    const b0 = s.finance.balance;
    toggleInsurance(s);
    expect(fixIssue(s, 'i2').ok).toBe(true);
    expect(b0 - s.finance.balance).toBe(300);
  });

  it('voltar para os pais devolve a caução e some o aluguel', () => {
    const s = game();
    const l = listingsFor(s, 'itapetininga').find((x) => x.mode === 'aluguel' && x.type === 'kitnet')!;
    rentHome(s, l.id, 'caucao');
    expect(backToParents(s).ok).toBe(true);
    expect(s.housingId).toBe('pais');
    expect(monthlyBills(s).some((b) => b.kind === 'aluguel')).toBe(false);
  });

  it('simula 2 meses sem quebrar e cobra contas', () => {
    const s = game();
    const l = listingsFor(s, 'itapetininga').find((x) => x.mode === 'aluguel' && x.type === 'apto1')!;
    rentHome(s, l.id, 'caucao');
    s.activity = null;
    advance(s, 60 * 24 * 60, false);
    expect(s.finance.bills.some((b) => b.kind === 'aluguel')).toBe(true);
    expect(Number.isFinite(s.finance.balance)).toBe(true);
    expect(ensureHome(s).index).toBeGreaterThan(0.6);
  });
});
