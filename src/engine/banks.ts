// Várias contas em bancos diferentes: cada uma com cartão e limite próprios.
// finance.balance continua sendo o TOTAL em conta; finance.banks guarda quanto
// está em cada banco extra (a conta principal é o resto). Assim tudo que já
// debita finance.balance segue valendo, e o gasto sai primeiro da principal.
import { bankById, type BankDef } from '../data/banks';
import type { BankAccount, GameState } from './types';
import { R, brl, clamp, notify, uid } from './util';
import { cardHolders, earn, ensureMoney, holderUsed, investTotal, limitCap, mainBalance, normalizeAccounts, type PayResult } from './finance';

export const MAX_BANKS = 5;
const ok = (): PayResult => ({ ok: true });
const no = (error: string): PayResult => ({ ok: false, error });

export const accountsOf = (s: GameState) => ensureMoney(s).banks!;
export const hasBank = (s: GameState, bankId: string) => (s.finance.mainBank ?? 'caixa') === bankId || accountsOf(s).some((a) => a.bankId === bankId);
export const wealthOf = (s: GameState) => s.finance.balance + s.finance.savings + investTotal(s);

/** Motivo pelo qual o banco não abre conta agora (ou null). */
export function openBlocker(s: GameState, bank: BankDef): string | null {
  const f = ensureMoney(s);
  if (hasBank(s, bank.id)) return `Você já tem conta no ${bank.short}.`;
  if (f.banks!.length >= MAX_BANKS) return `Máximo de ${MAX_BANKS + 1} bancos (feche uma conta antes).`;
  if (f.creditScore < bank.minScore) return `Score mínimo ${bank.minScore} (o seu: ${Math.round(f.creditScore)}).`;
  const income = s.job?.salary ?? 0;
  if (income < bank.minIncome) return `Renda mínima ${brl(bank.minIncome)} por mês.`;
  if (bank.minWealth && wealthOf(s) < bank.minWealth) return `Patrimônio mínimo ${brl(bank.minWealth)}.`;
  return null;
}

/** Abre conta em outro banco: cartão com limite inicial pequeno (cresce com o uso). */
export function openAccount(s: GameState, bankId: string, deposit = 0): PayResult {
  const f = ensureMoney(s);
  const bank = bankById(bankId);
  const why = openBlocker(s, bank);
  if (why) return no(`${bank.name}: ${why}`);
  if (deposit < 0 || deposit > mainBalance(s)) return no('Depósito inicial maior que o saldo da conta principal.');
  const income = s.job?.salary ?? 0;
  const limit = f.creditScore < 500 ? 0 : Math.min(limitCap(s, bank.id), Math.max(300, Math.round((Math.max(income, 1200) * 0.5 * bank.firstLimit) / 100) * 100));
  const acc: BankAccount = { id: uid(s, 'bk'), bankId, balance: deposit, openedAt: s.now, goodMonths: 0, cardLimit: limit, cardOpen: 0, invoices: [], installments: [] };
  f.banks!.push(acc);
  f.creditScore = clamp(f.creditScore - 6, 0, 1000); // consulta ao crédito
  notify(s, `Conta aberta no ${bank.short} 🏦`, limit > 0 ? `Cartão aprovado com limite de ${brl(limit)}.` : 'Cartão negado por score baixo; peça depois de 3 meses.', 'dinheiro');
  return ok();
}

export function closeAccount(s: GameState, id: string): PayResult {
  const f = ensureMoney(s);
  const acc = f.banks!.find((a) => a.id === id);
  if (!acc) return no('Conta não encontrada.');
  if (holderUsed(acc) > 0.01) return no(`Quite a fatura e as parcelas do cartão antes de encerrar (${brl(holderUsed(acc))}).`);
  f.banks = f.banks!.filter((a) => a.id !== id);
  if (f.defaultCard === id) delete f.defaultCard;
  notify(s, 'Conta encerrada', `${bankById(acc.bankId).short}: ${brl(acc.balance)} voltaram para a conta principal.`, 'info');
  return ok();
}

/** Pix entre as suas contas ('main' ou id da conta). */
export function transferMoney(s: GameState, from: string, to: string, amount: number): PayResult {
  const f = ensureMoney(s);
  amount = Math.round(amount * 100) / 100;
  if (amount <= 0) return no('Informe um valor.');
  if (from === to) return no('Escolha contas diferentes.');
  const src = from === 'main' ? null : f.banks!.find((a) => a.id === from);
  const dst = to === 'main' ? null : f.banks!.find((a) => a.id === to);
  if ((from !== 'main' && !src) || (to !== 'main' && !dst)) return no('Conta não encontrada.');
  const have = src ? src.balance : mainBalance(s);
  if (have + 0.004 < amount) return no(`Saldo insuficiente nessa conta (${brl(have)}).`);
  if (src) src.balance = Math.round((src.balance - amount) * 100) / 100;
  if (dst) dst.balance = Math.round((dst.balance + amount) * 100) / 100;
  return ok();
}

export function setDefaultCard(s: GameState, id: string): PayResult {
  const f = ensureMoney(s);
  if (id !== 'main' && !f.banks!.some((a) => a.id === id)) return no('Conta não encontrada.');
  f.defaultCard = id;
  return ok();
}

/** Troca o banco do salário: a conta escolhida vira a principal (e a antiga fica como conta extra). */
export function setMainBank(s: GameState, id: string): PayResult {
  const f = ensureMoney(s);
  const acc = f.banks!.find((a) => a.id === id);
  if (!acc) return no('Conta não encontrada.');
  const old = f.mainBank ?? 'caixa';
  const keep = { cardLimit: f.cardLimit, cardOpen: f.cardOpen, invoices: f.invoices, installments: f.installments, lastLimitAsk: f.lastLimitAsk };
  const mainPart = mainBalance(s);
  f.cardLimit = acc.cardLimit; f.cardOpen = acc.cardOpen; f.invoices = acc.invoices; f.installments = acc.installments; f.lastLimitAsk = acc.lastLimitAsk;
  f.mainBank = acc.bankId;
  Object.assign(acc, keep, { bankId: old, balance: mainPart });
  if (f.defaultCard === id) f.defaultCard = 'main';
  else if (f.defaultCard === 'main') f.defaultCard = id;
  normalizeAccounts(s);
  notify(s, 'Salário portado 🏦', `Seu salário agora cai no ${bankById(f.mainBank!).short}.`, 'info');
  return ok();
}

/** Nome de uma conta ('main' ou id). */
export function accountLabel(s: GameState, id: string) {
  const f = ensureMoney(s);
  if (id === 'main') return bankById(f.mainBank ?? 'caixa').short;
  const a = f.banks!.find((x) => x.id === id);
  return a ? bankById(a.bankId).short : '—';
}

/** Dia 1º: rendimento das contas, tarifas, histórico em dia e aumentos pré-aprovados. */
export function banksMonthly(s: GameState) {
  const f = ensureMoney(s);
  const mainDef = bankById(f.mainBank ?? 'caixa');
  const totalAcc = [{ id: 'main', def: mainDef, bal: mainBalance(s) }, ...f.banks!.map((a) => ({ id: a.id, def: bankById(a.bankId), bal: a.balance }))];
  let yieldSum = 0;
  for (const a of totalAcc) {
    if (a.def.yieldPct > 0 && a.bal > 1) {
      const y = Math.round(a.bal * a.def.yieldPct * 100) / 100;
      earn(s, y, 'rendimentos', `Rendimento da conta ${a.def.short}`);
      const acc = a.id === 'main' ? undefined : f.banks!.find((x) => x.id === a.id);
      if (acc) acc.balance = Math.round((acc.balance + y) * 100) / 100;
      yieldSum += y;
    }
  }
  if (yieldSum > 0) notify(s, 'Contas rendendo 💹', `Suas contas renderam ${brl(yieldSum, true)} no mês.`, 'dinheiro');
  // tarifas: saem da própria conta e, se faltar, da principal
  for (const a of totalAcc) {
    if (a.def.fee <= 0) continue;
    if (s.finance.balance < a.def.fee) { notify(s, `Tarifa do ${a.def.short} atrasada`, `Faltou saldo para a tarifa de ${brl(a.def.fee, true)}.`, 'alerta'); continue; }
    const acc = a.id === 'main' ? undefined : f.banks!.find((x) => x.id === a.id);
    const own = acc ? Math.min(acc.balance, a.def.fee) : 0;
    if (acc && own > 0) acc.balance = Math.round((acc.balance - own) * 100) / 100;
    s.finance.balance -= a.def.fee;
    s.finance.transactions.unshift({ id: uid(s, 't'), t: s.now, amount: -a.def.fee, category: 'contas', desc: `Tarifa da conta ${a.def.short}`, method: 'saldo' });
  }
  normalizeAccounts(s);
  // aumentos pré-aprovados: conta em dia, cartão usado e limite abaixo do teto
  for (const h of cardHolders(s)) {
    const acc = h as BankAccount;
    const bankId = 'bankId' in h ? acc.bankId : f.mainBank ?? 'caixa';
    if ('goodMonths' in h) acc.goodMonths += 1;
    const months = 'goodMonths' in h ? acc.goodMonths : 12;
    if (h.cardLimit <= 0 || months < 3 || f.creditScore < 600) continue;
    const used = holderUsed(h) / h.cardLimit;
    const cap = limitCap(s, bankId);
    if (used < 0.25 || h.cardLimit >= cap) continue;
    if (!R(s).chance(0.35)) continue;
    const next = Math.min(cap, Math.round((h.cardLimit * 1.25) / 100) * 100);
    if (next <= h.cardLimit) continue;
    h.cardLimit = next;
    notify(s, `Aumento de limite no ${bankById(bankId).short} 📈`, `Pelo seu histórico em dia, o limite subiu para ${brl(next)}.`, 'dinheiro');
  }
}

