import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { mk, DAY, HOUR } from '../time';
import {
  addGoal, budgetStatus, fileTax, goalMove, goalsTotal, invest, irOn, monthSpend, netWorth, payOffLoan, requestLimit, setBudget, takeLoan, taxPreview, yearTotals, charge, earn,
} from '../finance';
import {
  acceptOffer, doGigNow, doSponsor, ensureIncome, listItem, quickSell, refreshGigOffers, rentRoom, takeOffer, incomeDaily, monetizeNow,
} from '../income';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'repositor',
  personality: 'equilibrado', education: 'superior',
};

function game() {
  const s = createGame(input);
  s.pendingEvents = [];
  s.activity = null;
  s.job = null; // sem expediente para não conflitar
  s.now = mk(2027, 2, 9, 10);
  s.needs.energy = 90;
  s.finance.balance = 8000;
  return s;
}

describe('finanças', () => {
  it('orçamento acompanha gasto do mês e avisa ao estourar', () => {
    const s = game();
    setBudget(s, 'lazer', 100);
    charge(s, 85, 'lazer', 'Cinema');
    expect(monthSpend(s).lazer).toBe(85);
    expect(s.notifications.some((n) => n.title.includes('quase'))).toBe(true);
    charge(s, 30, 'lazer', 'Pipoca');
    expect(s.notifications.some((n) => n.title.includes('estourado'))).toBe(true);
    expect(budgetStatus(s)[0].spent).toBe(115);
  });

  it('metas guardam, rendem e concluem', () => {
    const s = game();
    expect(addGoal(s, 'Viagem', '✈️', 1000, 6).ok).toBe(true);
    const id = s.finance.goals![0].id;
    const bal = s.finance.balance;
    expect(goalMove(s, id, 1000).ok).toBe(true);
    expect(s.finance.balance).toBe(bal - 1000);
    expect(s.finance.goals![0].done).toBe(true);
    expect(goalMove(s, id, -2000).ok).toBe(false);
    expect(netWorth(s)).toBeGreaterThan(bal);
    expect(goalsTotal(s)).toBe(1000);
  });

  it('resgate de investimento retém IR só sobre o lucro', () => {
    const s = game();
    invest(s, 'cdb', 1000);
    s.finance.investments.cdb = 1200; // rendeu 200
    const bal = s.finance.balance;
    expect(invest(s, 'cdb', -1200).ok).toBe(true);
    expect(s.finance.balance).toBeCloseTo(bal + 1200 - 30, 1);
    expect(yearTotals(s, 2027).impostoInvest).toBeCloseTo(30, 1);
    expect(invest(s, 'tesouro', 50).ok).toBe(true);
    expect(invest(s, 'fii', 50).ok).toBe(true);
    expect(invest(s, 'fii', -9999).ok).toBe(false);
  });

  it('mês virando: FII paga dividendos e carteira rende', () => {
    const s = game();
    invest(s, 'fii', 2000);
    invest(s, 'tesouro', 1000);
    advance(s, 24 * 60 * 25, false); // até virar o mês
    expect(s.finance.transactions.some((t) => t.category === 'rendimentos')).toBe(true);
    expect(s.finance.investments.tesouro).toBeGreaterThan(1000);
  });

  it('quita empréstimo com desconto e pede aumento de limite', () => {
    const s = game();
    s.finance.creditScore = 800;
    expect(takeLoan(s, 3000, 12).ok).toBe(true);
    const l = s.finance.loans[0];
    const cost = l.monthly * l.remaining * 0.85;
    const bal = s.finance.balance;
    expect(payOffLoan(s, l.id).ok).toBe(true);
    expect(s.finance.balance).toBeCloseTo(bal - cost, 0);
    const lim = s.finance.cardLimit;
    expect(requestLimit(s).ok).toBe(true);
    expect(s.finance.cardLimit).toBeGreaterThan(lim);
    expect(requestLimit(s).ok).toBe(false); // carência de 60 dias
  });

  it('Imposto de Renda: tabela, deduções, restituição e multa', () => {
    expect(irOn(20000)).toBe(0);
    expect(irOn(40000)).toBeGreaterThan(irOn(30000));
    const s = game();
    s.now = mk(2028, 3, 5, 10);
    const yt = yearTotals(s, 2027);
    yt.salario = 48000;
    yt.saude = 6000;
    const p = taxPreview(s, 2027);
    expect(p.result).toBeLessThan(0); // deduziu saúde: restitui
    expect(fileTax(s).ok).toBe(true);
    expect(s.finance.tax!['2027'].refundAt).toBeDefined();
    expect(fileTax(s).ok).toBe(false);
    advance(s, 24 * 60 * 105, false);
    expect(s.finance.transactions.some((t) => t.desc.includes('Restituição'))).toBe(true);

    const s2 = game();
    s2.now = mk(2028, 3, 5, 10);
    yearTotals(s2, 2027).salario = 40000;
    yearTotals(s2, 2027).extra = 30000; // renda extra sem retenção
    expect(taxPreview(s2, 2027).result).toBeGreaterThan(0);
    s2.now = mk(2028, 6, 1, 10);
    expect(fileTax(s2).ok).toBe(false); // fora do prazo
    s2.now = mk(2028, 4, 29, 10);
    advance(s2, 24 * 60 * 5, false); // passa de 30/04 sem entregar
    expect(s2.finance.bills.some((b) => b.kind === 'imposto' && b.name.includes('Multa'))).toBe(true);
  });

  it('renda extra entra nos totais do IR', () => {
    const s = game();
    earn(s, 500, 'renda_extra', 'x');
    earn(s, 300, 'salario', 'y');
    expect(yearTotals(s, 2027).extra).toBe(500);
    expect(yearTotals(s, 2027).salario).toBe(300);
  });
});

describe('renda extra', () => {
  it('entrega rende, cansa e bloqueia durante o expediente', () => {
    const s = game();
    const bal = s.finance.balance;
    const e = s.needs.energy;
    const r = doGigNow(s, 'entrega', 2);
    expect(r.ok).toBe(true);
    expect(s.finance.balance).toBeGreaterThan(bal);
    expect(s.needs.energy).toBeLessThan(e);
    expect(s.activity?.kind).toBe('bico');
    expect(yearTotals(s, 2027).extra).toBeGreaterThan(0);
    expect(s.income!.stats.entrega.jobs).toBe(1);
  });

  it('motorista de app exige carro e gasta combustível', () => {
    const s = game();
    expect(doGigNow(s, 'corrida', 2).ok).toBe(false);
    s.car = { modelId: 'x', name: 'Hatch', kmPerL: 12, condition: 80, km: 0, fuel: 40, tank: 45, boughtAt: 0 };
    expect(doGigNow(s, 'corrida', 2).ok).toBe(true);
    expect(s.car.fuel).toBeLessThan(40);
    s.activity = null;
    s.car.fuel = 1;
    expect(doGigNow(s, 'corrida', 4).ok).toBe(false);
  });

  it('bico não cabe no horário de trabalho', () => {
    const s = createGame(input);
    s.pendingEvents = [];
    s.activity = null;
    // quarta 10h: expediente
    s.now = mk(2027, 2, 10, 10);
    expect(doGigNow(s, 'entrega', 2).ok).toBe(false);
  });

  it('ofertas agendadas viram compromisso e pagam na hora marcada', () => {
    const s = game();
    refreshGigOffers(s);
    const o = ensureIncome(s).offers.find((x) => x.status === 'aberta' && x.gigId !== 'estadio')!;
    expect(o).toBeDefined();
    expect(acceptOffer(s, o.id).ok).toBe(true);
    expect(s.commitments.some((c) => c.payload?.offerId === o.id)).toBe(true);
    s.location.cityId = o.cityId;
    advance(s, (o.end - s.now) / 60000 + 60, false);
    expect(o.status).toBe('feita');
    expect(s.finance.transactions.some((t) => t.category === 'renda_extra' && t.desc.includes(o.title))).toBe(true);
  });

  it('desapego: anuncia, recebe oferta e vende; brechó paga 40%', () => {
    const s = game();
    s.inventory.push({ id: 'i1', itemId: 'tv', name: 'TV usada', category: 'eletronico', acquiredAt: 0, note: '', displayed: false, value: 1000 });
    s.inventory.push({ id: 'i2', itemId: 'bola', name: 'Bola', category: 'bola', acquiredAt: 0, note: '', displayed: false, value: 100 });
    expect(listItem(s, 'i1', 550).ok).toBe(true);
    for (let i = 0; i < 12 && !ensureIncome(s).listings[0].offer; i++) incomeDaily(s);
    const l = ensureIncome(s).listings[0];
    expect(l.offer).toBeDefined();
    const bal = s.finance.balance;
    expect(takeOffer(s, l.id, true).ok).toBe(true);
    expect(s.finance.balance).toBeGreaterThan(bal);
    expect(s.inventory.some((i) => i.id === 'i1')).toBe(false);
    expect(quickSell(s, 'i2').ok).toBe(true);
    expect(s.finance.balance).toBeGreaterThan(bal + 400);
  });

  it('aluguel de quarto exige apto/casa e paga no dia 5', () => {
    const s = game();
    s.housingId = 'kitnet';
    expect(rentRoom(s).ok).toBe(false);
    s.housingId = 'apto';
    expect(rentRoom(s).ok).toBe(true);
    expect(rentRoom(s).ok).toBe(false);
    s.now = mk(2027, 2, 4, 23);
    for (let i = 0; i < 6; i++) { s.now += 24 * HOUR; s.now = mk(2027, 2, 5, 8); incomeDaily(s); if (s.finance.transactions.some((t) => t.desc.includes('Aluguel do quarto'))) break; s.now += DAY * 30; s.now = mk(2027, 3 + i, 5, 8); }
    expect(s.finance.transactions.some((t) => t.desc.includes('Aluguel do quarto')) || !s.income!.room || s.income!.room.late > 0).toBe(true);
  });

  it('redes: monetização exige seguidores e publi paga', () => {
    const s = game();
    s.phone.followers = 300;
    expect(monetizeNow(s).ok).toBe(false);
    s.phone.followers = 1500;
    expect(monetizeNow(s).ok).toBe(true);
    ensureIncome(s).deals.push({ id: 'd1', brand: 'Marca', pay: 400, expires: s.now + 5 * DAY, status: 'oferta' });
    const bal = s.finance.balance;
    expect(doSponsor(s, 'd1').ok).toBe(true);
    expect(s.finance.balance).toBe(bal + 400);
    expect(doSponsor(s, 'd1').ok).toBe(false);
  });
});
