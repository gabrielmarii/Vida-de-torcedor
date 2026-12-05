import { clubById } from '../data/clubs';
import { planById, planPrice } from './socio';
import { housingById } from '../data/lifestyle';
import { COURSES } from '../data/jobs';
import { DAY, dateParts, fmtDate, mk } from './time';
import type { Bill, GameState, TxCategory } from './types';
import { R, brl, clamp, notify, uid } from './util';

export type PayMethod = { type: 'saldo' } | { type: 'credito'; installments: number };

export interface PayResult {
  ok: boolean;
  error?: string;
}

function tx(s: GameState, amount: number, category: TxCategory, desc: string, method: 'saldo' | 'credito' | 'poupanca') {
  s.finance.transactions.unshift({ id: uid(s, 't'), t: s.now, amount, category, desc, method });
  if (s.finance.transactions.length > 400) s.finance.transactions.length = 400;
}

export function cardUsed(s: GameState) {
  const f = s.finance;
  const inst = f.installments.reduce((a, i) => a + i.monthly * i.remaining, 0);
  const unpaid = f.invoices.filter((i) => i.status !== 'paga').reduce((a, i) => a + (i.amount - i.paid), 0);
  // cauções de aluguel de carro ficam bloqueadas no limite
  const holds = (s.rentals ?? []).filter((r) => r.depositFrom === 'cartao' && (r.status === 'reservada' || r.status === 'ativa')).reduce((a, r) => a + r.deposit, 0);
  return f.cardOpen + inst + unpaid + holds;
}

export const cardAvailable = (s: GameState) => Math.max(0, s.finance.cardLimit - cardUsed(s));

export function canPay(s: GameState, amount: number, method: PayMethod): PayResult {
  if (amount <= 0) return { ok: true };
  if (method.type === 'saldo') {
    if (s.finance.balance < amount) return { ok: false, error: `Saldo insuficiente. Você tem ${brl(s.finance.balance)} e precisa de ${brl(amount)}.` };
    return { ok: true };
  }
  if (s.finance.cardLimit <= 0) return { ok: false, error: 'Você não possui cartão de crédito.' };
  if (cardAvailable(s) < amount) return { ok: false, error: `Limite insuficiente no cartão. Disponível: ${brl(cardAvailable(s))}.` };
  return { ok: true };
}

/** Debita uma compra. Nunca permite gastar sem saldo ou crédito disponível. */
export function charge(s: GameState, amount: number, category: TxCategory, desc: string, method: PayMethod = { type: 'saldo' }): PayResult {
  amount = Math.round(amount * 100) / 100;
  const check = canPay(s, amount, method);
  if (!check.ok) return check;
  if (amount <= 0) return { ok: true };
  if (method.type === 'saldo') {
    s.finance.balance -= amount;
    tx(s, -amount, category, desc, 'saldo');
  } else if (method.installments > 1) {
    const n = method.installments;
    s.finance.installments.push({ id: uid(s, 'p'), desc, total: amount, monthly: Math.round((amount / n) * 100) / 100, remaining: n, category });
    tx(s, -amount, category, `${desc} (${n}x no cartão)`, 'credito');
  } else {
    s.finance.cardOpen += amount;
    tx(s, -amount, category, `${desc} (cartão)`, 'credito');
  }
  return { ok: true };
}

export function earn(s: GameState, amount: number, category: TxCategory, desc: string) {
  s.finance.balance += amount;
  tx(s, amount, category, desc, 'saldo');
}

// ---------- Contas mensais ----------

export function monthlyBills(s: GameState): Omit<Bill, 'id' | 'due' | 'paid' | 'overdueDays' | 'fine'>[] {
  const h = housingById(s.housingId);
  const r = R(s);
  const family = 1 + (s.relationship.status === 'casado' ? 1 : 0) + s.people.filter((p) => p.role === 'filho').length;
  const list: Omit<Bill, 'id' | 'due' | 'paid' | 'overdueDays' | 'fine'>[] = [];
  if (h.rent > 0) list.push({ kind: 'aluguel', name: `Aluguel — ${h.name}`, amount: h.rent });
  if (h.utilities > 0) {
    list.push({ kind: 'agua', name: 'Água e esgoto', amount: Math.round((45 + 20 * family) * h.utilities) });
    list.push({ kind: 'energia', name: 'Energia elétrica', amount: Math.round((110 + 35 * family) * h.utilities * (0.85 + r.next() * 0.35)) });
    list.push({ kind: 'internet', name: 'Internet fibra', amount: 109.9 });
  }
  // morando sozinho, a comida sai das compras no mercado (Perfil › Alimentação)
  if (s.housingId === 'pais') list.push({ kind: 'alimentacao', name: 'Ajuda nas compras de casa', amount: Math.round(520 * family * 0.4) });
  list.push({ kind: 'transporte', name: s.car ? 'Seguro e IPVA (rateio mensal)' : 'Transporte público (bilhete mensal)', amount: s.car ? 320 : 198 });
  list.push({ kind: 'celular', name: 'Plano de celular', amount: 59.9 });
  for (const c of s.education.courses) {
    const def = COURSES.find((x) => x.id === c.courseId);
    if (def) list.push({ kind: 'curso', name: `Mensalidade — ${def.name}`, amount: def.monthly });
  }
  const kids = s.people.filter((p) => p.role === 'filho').length;
  if (kids) list.push({ kind: 'filhos', name: `Despesas com filhos (${kids})`, amount: 850 * kids });
  if (s.fan.torcidaMember) list.push({ kind: 'torcida', name: 'Mensalidade da torcida organizada', amount: 45 });
  if (s.socio) list.push({ kind: 'socio', name: `Sócio-torcedor ${clubById(s.socio.clubId).short} — plano ${planById(s.socio.plan).name}`, amount: planPrice(s, s.socio.plan, s.socio.clubId) });
  return list;
}

export function generateMonthBills(s: GameState) {
  const { y, m } = dateParts(s.now);
  const due = mk(y, m, 10, 12);
  for (const b of monthlyBills(s)) {
    s.finance.bills.push({ ...b, id: uid(s, 'b'), due, paid: false, overdueDays: 0, fine: 0 });
  }
  // mantém apenas o histórico recente
  s.finance.bills = s.finance.bills.filter((b) => !b.paid || s.now - b.due < 70 * DAY);
}

export function payBill(s: GameState, billId: string, method: PayMethod = { type: 'saldo' }): PayResult {
  const b = s.finance.bills.find((x) => x.id === billId);
  if (!b || b.paid) return { ok: false, error: 'Conta não encontrada.' };
  const total = b.amount + b.fine;
  const res = charge(s, total, b.kind === 'aluguel' ? 'moradia' : b.kind === 'curso' ? 'educacao' : b.kind === 'alimentacao' ? 'alimentacao' : b.kind === 'filhos' ? 'familia' : b.kind === 'socio' ? 'futebol' : 'contas', b.name, method);
  if (res.ok) {
    b.paid = true;
    if (b.overdueDays === 0) s.finance.creditScore = clamp(s.finance.creditScore + 2, 0, 1000);
  }
  return res;
}

function dailyBills(s: GameState) {
  for (const b of s.finance.bills) {
    if (b.paid || s.now < b.due) continue;
    if (b.overdueDays === 0 && s.finance.autopay) {
      if (payBill(s, b.id).ok) continue;
    }
    b.overdueDays += 1;
    if (b.overdueDays === 1) {
      b.fine = Math.round(b.amount * 0.02 * 100) / 100;
      s.finance.creditScore = clamp(s.finance.creditScore - 25, 0, 1000);
      notify(s, 'Conta atrasada', `${b.name} venceu em ${fmtDate(b.due)} e não foi paga. Multa de 2% aplicada.`, 'perigo');
    } else {
      b.fine += Math.round(b.amount * 0.00033 * 100) / 100; // juros ~1% ao mês
    }
    if (b.kind === 'energia' && b.overdueDays === 25) {
      s.needs.happiness = clamp(s.needs.happiness - 15);
      notify(s, 'Energia cortada!', 'A concessionária cortou sua energia por falta de pagamento. Sem TV para ver os jogos até quitar.', 'perigo');
    }
    if (b.kind === 'aluguel' && b.overdueDays === 45 && s.housingId !== 'pais') {
      notify(s, 'Despejo', 'Com o aluguel atrasado há 45 dias, você foi despejado e voltou a morar com seus pais.', 'perigo');
      b.paid = true; // dívida vai para o score
      s.finance.creditScore = clamp(s.finance.creditScore - 150, 0, 1000);
      s.housingId = 'pais';
      s.needs.happiness = clamp(s.needs.happiness - 25);
    }
  }
}

export const energyCut = (s: GameState) => s.finance.bills.some((b) => b.kind === 'energia' && !b.paid && b.overdueDays >= 25);

// ---------- Cartão de crédito ----------

function closeInvoice(s: GameState) {
  const f = s.finance;
  let amount = f.cardOpen;
  for (const i of f.installments) {
    if (i.remaining > 0) {
      amount += i.monthly;
      i.remaining -= 1;
    }
  }
  f.installments = f.installments.filter((i) => i.remaining > 0);
  f.cardOpen = 0;
  if (amount <= 0) return;
  const { y, m } = dateParts(s.now);
  f.invoices.unshift({ id: uid(s, 'f'), closedAt: s.now, due: mk(y, m, 8, 12), amount: Math.round(amount * 100) / 100, paid: 0, status: 'fechada' });
  f.invoices = f.invoices.slice(0, 14);
  notify(s, 'Fatura do cartão fechada', `Valor: ${brl(amount, true)}. Vencimento dia 08.`, 'dinheiro');
}

export function payInvoice(s: GameState, invoiceId: string, value: number): PayResult {
  const inv = s.finance.invoices.find((i) => i.id === invoiceId);
  if (!inv || inv.status === 'paga') return { ok: false, error: 'Fatura inválida.' };
  const remaining = inv.amount - inv.paid;
  value = Math.min(value, remaining);
  if (value <= 0) return { ok: false, error: 'Valor inválido.' };
  if (s.finance.balance < value) return { ok: false, error: 'Saldo insuficiente para pagar a fatura.' };
  s.finance.balance -= value;
  tx(s, -value, 'cartao', 'Pagamento de fatura do cartão', 'saldo');
  inv.paid += value;
  if (inv.paid >= inv.amount - 0.01) inv.status = 'paga';
  return { ok: true };
}

function invoiceDue(s: GameState) {
  for (const inv of s.finance.invoices) {
    if (inv.status !== 'fechada' || s.now < inv.due) continue;
    if (s.finance.autopay && s.finance.balance >= inv.amount - inv.paid) {
      payInvoice(s, inv.id, inv.amount - inv.paid);
      continue;
    }
    const remaining = inv.amount - inv.paid;
    inv.status = 'atrasada';
    // rotativo: saldo devedor + juros vão para a próxima fatura
    const interest = Math.round(remaining * 0.14 * 100) / 100;
    s.finance.cardOpen += remaining + interest;
    inv.paid = inv.amount;
    s.finance.creditScore = clamp(s.finance.creditScore - 60, 0, 1000);
    notify(s, 'Fatura não paga', `O saldo de ${brl(remaining, true)} entrou no rotativo com juros de ${brl(interest, true)} (14% a.m.).`, 'perigo');
  }
}

// ---------- Empréstimos ----------

export function loanRate(s: GameState) {
  const sc = s.finance.creditScore;
  return sc > 800 ? 0.019 : sc > 650 ? 0.029 : sc > 500 ? 0.045 : 0.075;
}

export function maxLoan(s: GameState) {
  const income = s.job?.salary ?? 0;
  if (s.finance.creditScore < 300) return 0;
  return Math.round((income * 8 + s.finance.creditScore * 10) / 100) * 100;
}

export function takeLoan(s: GameState, amount: number, months: number): PayResult {
  const open = s.finance.loans.reduce((a, l) => a + l.monthly * l.remaining, 0);
  if (amount <= 0) return { ok: false, error: 'Valor inválido.' };
  if (amount + open > maxLoan(s)) return { ok: false, error: `Crédito negado. Valor máximo disponível: ${brl(Math.max(0, maxLoan(s) - open))}.` };
  const rate = loanRate(s);
  const monthly = Math.round(((amount * rate) / (1 - Math.pow(1 + rate, -months))) * 100) / 100;
  const { y, m } = dateParts(s.now);
  s.finance.loans.push({ id: uid(s, 'l'), principal: amount, monthly, remaining: months, rate, nextDue: mk(y, m + 1, 15, 12) });
  earn(s, amount, 'emprestimo', `Empréstimo pessoal (${months}x de ${brl(monthly, true)})`);
  return { ok: true };
}

function loanDue(s: GameState) {
  for (const l of s.finance.loans) {
    if (s.now < l.nextDue || l.remaining <= 0) continue;
    if (s.finance.balance >= l.monthly) {
      s.finance.balance -= l.monthly;
      tx(s, -l.monthly, 'emprestimo', 'Parcela de empréstimo', 'saldo');
      l.remaining -= 1;
    } else {
      l.monthly = Math.round(l.monthly * 1.05 * 100) / 100;
      s.finance.creditScore = clamp(s.finance.creditScore - 50, 0, 1000);
      notify(s, 'Parcela de empréstimo atrasada', 'Sem saldo para a parcela. Multa de 5% incorporada às próximas parcelas.', 'perigo');
    }
    const { y, m } = dateParts(l.nextDue);
    l.nextDue = mk(y, m + 1, 15, 12);
  }
  s.finance.loans = s.finance.loans.filter((l) => l.remaining > 0);
}

// ---------- Poupança e investimentos ----------

export function moveSavings(s: GameState, amount: number): PayResult {
  // amount > 0 deposita, < 0 resgata
  if (amount > 0 && s.finance.balance < amount) return { ok: false, error: 'Saldo insuficiente.' };
  if (amount < 0 && s.finance.savings < -amount) return { ok: false, error: 'Poupança insuficiente.' };
  s.finance.balance -= amount;
  s.finance.savings += amount;
  tx(s, -amount, 'investimento', amount > 0 ? 'Depósito na poupança' : 'Resgate da poupança', 'poupanca');
  return { ok: true };
}

export function invest(s: GameState, kind: 'cdb' | 'acoes' | 'cripto', amount: number): PayResult {
  if (amount > 0 && s.finance.balance < amount) return { ok: false, error: 'Saldo insuficiente.' };
  if (amount < 0 && s.finance.investments[kind] < -amount) return { ok: false, error: 'Valor investido insuficiente.' };
  s.finance.balance -= amount;
  s.finance.investments[kind] += amount;
  const names = { cdb: 'CDB', acoes: 'Fundo de ações', cripto: 'Criptomoedas' };
  tx(s, -amount, 'investimento', `${amount > 0 ? 'Aplicação' : 'Resgate'} — ${names[kind]}`, 'saldo');
  return { ok: true };
}

function monthlyYield(s: GameState) {
  const r = R(s);
  const f = s.finance;
  f.savings = Math.round(f.savings * 1.0055 * 100) / 100;
  f.investments.cdb = Math.round(f.investments.cdb * 1.0092 * 100) / 100;
  f.investments.acoes = Math.round(f.investments.acoes * (1 + r.normal(0.008, 0.05)) * 100) / 100;
  f.investments.cripto = Math.round(f.investments.cripto * (1 + r.normal(0.012, 0.16)) * 100) / 100;
}

// ---------- Ciclo diário/mensal ----------

export function financeDaily(s: GameState) {
  const { d } = dateParts(s.now);
  if (d === 1) {
    recordMonth(s);
    monthlyYield(s);
    closeInvoice(s);
    generateMonthBills(s);
  }
  if (d === 5 && s.finance.pendingSalary > 0) {
    const v = Math.round(s.finance.pendingSalary * 100) / 100;
    earn(s, v, 'salario', `Salário — ${s.job?.company ?? 'último emprego'}`);
    s.finance.pendingSalary = 0;
    notify(s, 'Salário recebido! 💰', `${brl(v, true)} caiu na sua conta.`, 'dinheiro');
  }
  dailyBills(s);
  invoiceDue(s);
  loanDue(s);
}

function recordMonth(s: GameState) {
  const prev = new Date(s.now - DAY).toISOString().slice(0, 7);
  const since = s.now - 31 * DAY;
  let income = 0;
  let expense = 0;
  for (const t of s.finance.transactions) {
    if (t.t < since) break;
    if (t.category === 'investimento' || t.category === 'cartao') continue;
    if (t.amount > 0) income += t.amount;
    else expense -= t.amount;
  }
  s.finance.monthlyIncomeHistory.push({ month: prev, income: Math.round(income), expense: Math.round(expense) });
  s.finance.monthlyIncomeHistory = s.finance.monthlyIncomeHistory.slice(-12);
}

export function netWorth(s: GameState) {
  const f = s.finance;
  const debt = cardUsed(s) + f.loans.reduce((a, l) => a + l.monthly * l.remaining, 0) + f.bills.filter((b) => !b.paid).reduce((a, b) => a + b.amount + b.fine, 0);
  return f.balance + f.savings + f.investments.cdb + f.investments.acoes + f.investments.cripto - debt;
}
