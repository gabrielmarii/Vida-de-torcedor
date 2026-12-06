import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { mk, DAY } from '../time';
import { cardAvailable, charge, earn, financeDaily, holderAvailable, mainBalance, payInvoice, requestLimit, totalCardLimit } from '../finance';
import { accountsOf, closeAccount, openAccount, openBlocker, setDefaultCard, setMainBank, transferMoney } from '../banks';
import { bankById } from '../../data/banks';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'superior',
};
function game() {
  const s = createGame(input);
  s.pendingEvents = [];
  s.activity = null;
  s.now = mk(2027, 2, 9, 10);
  s.finance.balance = 10000;
  s.finance.creditScore = 760;
  return s;
}

describe('vários bancos', () => {
  it('abre conta em outro banco com cartão e limite próprios', () => {
    const s = game();
    const before = totalCardLimit(s);
    expect(openAccount(s, 'nubank', 1000).ok).toBe(true);
    const acc = accountsOf(s)[0];
    expect(acc.bankId).toBe('nubank');
    expect(acc.cardLimit).toBeGreaterThan(0);
    expect(totalCardLimit(s)).toBe(before + acc.cardLimit);
    expect(s.finance.balance).toBe(10000); // o saldo total não muda
    expect(mainBalance(s)).toBe(9000);
    expect(openAccount(s, 'nubank').ok).toBe(false); // já tem
  });

  it('exige score, renda e patrimônio do banco', () => {
    const s = game();
    s.finance.creditScore = 300;
    expect(openBlocker(s, bankById('itau'))).toMatch(/Score/);
    s.finance.creditScore = 800;
    expect(openBlocker(s, bankById('xp'))).toMatch(/Renda|Patrim/);
    s.finance.balance = 200_000;
    s.job = { ...(s.job ?? ({} as never)), salary: 12000 } as never;
    expect(openBlocker(s, bankById('xp'))).toBeNull();
  });

  it('gasto sai primeiro da conta principal e depois das outras', () => {
    const s = game();
    openAccount(s, 'inter', 4000);
    expect(mainBalance(s)).toBe(6000);
    charge(s, 5000, 'compras', 'Teste');
    expect(mainBalance(s)).toBe(1000);
    expect(accountsOf(s)[0].balance).toBe(4000);
    charge(s, 3000, 'compras', 'Teste 2');
    expect(s.finance.balance).toBe(2000);
    expect(accountsOf(s)[0].balance).toBe(2000);
    expect(mainBalance(s)).toBe(0);
    earn(s, 500, 'salario', 'Salário');
    expect(mainBalance(s)).toBe(500); // o salário cai na principal
  });

  it('transfere entre contas e valida saldo', () => {
    const s = game();
    openAccount(s, 'c6', 0);
    const id = accountsOf(s)[0].id;
    expect(transferMoney(s, 'main', id, 2500).ok).toBe(true);
    expect(accountsOf(s)[0].balance).toBe(2500);
    expect(transferMoney(s, id, 'main', 9999).ok).toBe(false);
    expect(transferMoney(s, id, 'main', 1000).ok).toBe(true);
    expect(mainBalance(s)).toBe(8500);
  });

  it('crédito usa o cartão escolhido e completa com os outros', () => {
    const s = game();
    openAccount(s, 'inter');
    const acc = accountsOf(s)[0];
    acc.cardLimit = 1000;
    s.finance.cardLimit = 2000;
    const total = cardAvailable(s);
    expect(total).toBe(3000);
    // cartão do Inter preferido: usa até 1000 nele e o resto no principal
    setDefaultCard(s, acc.id);
    expect(charge(s, 1500, 'compras', 'TV', { type: 'credito', installments: 1 }).ok).toBe(true);
    expect(acc.cardOpen).toBe(1000);
    expect(s.finance.cardOpen).toBe(500);
    expect(holderAvailable(acc)).toBe(0);
    // escolhendo o principal
    expect(charge(s, 300, 'compras', 'Fone', { type: 'credito', installments: 1, bankId: 'main' }).ok).toBe(true);
    expect(s.finance.cardOpen).toBe(800);
    // acima do limite somado
    expect(charge(s, 5000, 'compras', 'Carro', { type: 'credito', installments: 1 }).ok).toBe(false);
    // parcelado em cartão de banco extra
    acc.cardLimit = 6000;
    expect(charge(s, 600, 'compras', 'Notebook', { type: 'credito', installments: 3, bankId: acc.id }).ok).toBe(true);
    expect(acc.installments[0].monthly).toBe(200);
  });

  it('fatura de cada banco fecha no dia 1 e é paga com a conta do próprio banco', () => {
    const s = game();
    openAccount(s, 'nubank', 800);
    const acc = accountsOf(s)[0];
    acc.cardLimit = 3000;
    charge(s, 700, 'lazer', 'Show', { type: 'credito', installments: 1, bankId: acc.id });
    s.finance.autopay = false;
    s.now = mk(2027, 3, 1, 0);
    financeDaily(s);
    expect(acc.invoices).toHaveLength(1);
    expect(acc.cardOpen).toBe(0);
    const inv = acc.invoices[0];
    expect(payInvoice(s, inv.id, inv.amount).ok).toBe(true);
    expect(inv.status).toBe('paga');
    expect(acc.balance).toBeLessThan(800); // pagou com o dinheiro do próprio banco
  });

  it('pedir aumento respeita 3 meses de conta, cooldown e teto do banco', () => {
    const s = game();
    openAccount(s, 'inter');
    const acc = accountsOf(s)[0];
    expect(requestLimit(s, acc.id).ok).toBe(false); // conta nova
    s.now += 100 * DAY;
    const before = acc.cardLimit;
    const r = requestLimit(s, acc.id);
    expect(r.ok, r.error).toBe(true);
    expect(acc.cardLimit).toBeGreaterThan(before);
    expect(requestLimit(s, acc.id).ok).toBe(false); // cooldown de 60 dias
  });

  it('encerrar conta exige cartão quitado; trocar o banco do salário troca os cartões', () => {
    const s = game();
    openAccount(s, 'inter', 500);
    const acc = accountsOf(s)[0];
    acc.cardLimit = 2000;
    s.finance.cardLimit = 4000;
    charge(s, 100, 'lazer', 'x', { type: 'credito', installments: 1, bankId: acc.id });
    expect(closeAccount(s, acc.id).ok).toBe(false);
    expect(setMainBank(s, acc.id).ok).toBe(true);
    expect(s.finance.mainBank).toBe('inter');
    expect(s.finance.cardLimit).toBe(2000);
    expect(s.finance.cardOpen).toBe(100);
    expect(accountsOf(s)[0].bankId).toBe('caixa');
    expect(accountsOf(s)[0].cardLimit).toBe(4000);
    expect(mainBalance(s) + accountsOf(s)[0].balance).toBe(s.finance.balance);
  });

  it('dia 1º: conta digital rende, banco tradicional cobra tarifa', () => {
    const s = game();
    openAccount(s, 'nubank', 2000);
    openAccount(s, 'itau', 0);
    s.now = mk(2027, 3, 1, 0);
    const before = s.finance.balance;
    financeDaily(s);
    const tarifa = s.finance.transactions.find((t) => t.desc.includes('Tarifa da conta Itaú'));
    expect(tarifa).toBeTruthy();
    expect(s.finance.transactions.some((t) => t.desc.includes('Rendimento da conta Nu'))).toBe(true);
    expect(s.finance.balance).not.toBe(before);
    expect(accountsOf(s)[0].balance).toBeGreaterThan(2000);
  });

  it('o jogo segue por meses com várias contas sem quebrar', () => {
    const s = game();
    openAccount(s, 'nubank', 1000);
    openAccount(s, 'bb', 500);
    const acc = accountsOf(s)[0];
    charge(s, 300, 'lazer', 'x', { type: 'credito', installments: 2, bankId: acc.id });
    advance(s, 60 * 24 * 90, false);
    const sum = accountsOf(s).reduce((a, b) => a + b.balance, 0);
    expect(sum).toBeLessThanOrEqual(Math.max(0, s.finance.balance) + 0.01);
    expect(Number.isFinite(s.finance.balance)).toBe(true);
  });
});
