import { spendHooks } from './spendHooks';
import { bankById } from '../data/banks';
import { clubById } from '../data/clubs';
import { banksMonthly } from './banks';
import { carEquity } from './car';
import { myShare as clubEquity } from './ownership';
import { luxEquity } from './luxury';
import { planById, planPrice } from './socio';
import { torcidaById } from '../data/torcidas';
import { housingById } from '../data/lifestyle';
import { housingBills, housingEvicted, housingRepossessed, mortgagePaid } from './housing';
import { COURSES, mealAid } from '../data/jobs';
import { lifeBills } from './life';
import { difficultyOf } from './difficulty';
import { DAY, dateParts, fmtDate, mk } from './time';
import type { BankAccount, Bill, CardHolder, GameState, InvestKind, SavingsGoal, TaxReturn, TxCategory, YearTotals } from './types';
import { R, brl, clamp, notify, uid } from './util';

/** credito: bankId escolhe o cartão ('main' ou id da conta); sem bankId usa o cartão preferido e completa com os outros. */
export type PayMethod = { type: 'saldo' } | { type: 'credito'; installments: number; bankId?: string };

export interface PayResult {
  ok: boolean;
  error?: string;
}

const DEDUCTIBLE_EDU_CAP = 3561.5;
const NO_BUDGET: TxCategory[] = ['investimento', 'cartao', 'emprestimo', 'salario', 'renda_extra', 'rendimentos', 'negocio', 'loteria'];

/** Migra saves antigos: novos investimentos, orçamento, metas e totais do IR. */
export function ensureMoney(s: GameState) {
  const f = s.finance;
  f.investments.tesouro ??= 0;
  f.investments.fii ??= 0;
  f.basis ??= { cdb: f.investments.cdb, acoes: f.investments.acoes, cripto: f.investments.cripto, tesouro: 0, fii: 0 };
  f.budget ??= {};
  f.budgetAlerts ??= [];
  f.goals ??= [];
  f.yearTotals ??= {};
  f.tax ??= {};
  f.mainBank ??= 'caixa';
  f.banks ??= [];
  return f;
}

export function yearTotals(s: GameState, year: number): YearTotals {
  const f = ensureMoney(s);
  const k = String(year);
  return (f.yearTotals![k] ??= { salario: 0, extra: 0, saude: 0, educacao: 0, impostoInvest: 0 });
}

/** Gasto por categoria desde o dia 1º do mês atual (cartão conta na compra). */
export function monthSpend(s: GameState): Record<string, number> {
  const { y, m } = dateParts(s.now);
  const from = mk(y, m, 1, 0);
  const out: Record<string, number> = {};
  for (const t of s.finance.transactions) {
    if (t.t < from) break;
    if (t.amount < 0 && !NO_BUDGET.includes(t.category)) out[t.category] = (out[t.category] ?? 0) - t.amount;
  }
  return out;
}

export function budgetStatus(s: GameState) {
  const spent = monthSpend(s);
  const budget = s.finance.budget ?? {};
  return (Object.entries(budget) as [TxCategory, number][]).filter(([, v]) => v > 0).map(([cat, limit]) => ({ cat, limit, spent: Math.round((spent[cat] ?? 0) * 100) / 100 }));
}

export function setBudget(s: GameState, cat: TxCategory, value: number) {
  const f = ensureMoney(s);
  if (value > 0) f.budget![cat] = Math.round(value);
  else delete f.budget![cat];
}

function budgetCheck(s: GameState, cat: TxCategory) {
  const limit = s.finance.budget?.[cat];
  if (!limit || NO_BUDGET.includes(cat)) return;
  const spent = monthSpend(s)[cat] ?? 0;
  const { y, m } = dateParts(s.now);
  const prefix = `${y}-${m}:`;
  const alerts = (s.finance.budgetAlerts = (s.finance.budgetAlerts ?? []).filter((a) => a.startsWith(prefix)));
  const name = CAT_LABEL[cat] ?? cat;
  for (const [pct, key] of [[1, '100'], [0.8, '80']] as const) {
    const id = `${prefix}${cat}:${key}`;
    if (spent >= limit * pct && !alerts.includes(id)) {
      alerts.push(id);
      if (pct === 0.8 && spent >= limit) alerts.push(`${prefix}${cat}:80`);
      notify(s, pct === 1 ? 'Orçamento estourado' : 'Orçamento quase no fim', `${name}: ${brl(spent)} de ${brl(limit)} no mês.`, pct === 1 ? 'perigo' : 'alerta');
      break;
    }
  }
}

export const CAT_LABEL: Partial<Record<TxCategory, string>> = {
  salario: 'Salário', moradia: 'Moradia', contas: 'Contas', alimentacao: 'Alimentação', transporte: 'Transporte', futebol: 'Futebol', viagens: 'Viagens',
  hospedagem: 'Hospedagem', compras: 'Compras', saude: 'Saúde', educacao: 'Educação', lazer: 'Lazer', cartao: 'Cartão', emprestimo: 'Empréstimo',
  investimento: 'Investimento', negocio: 'Negócio', outros: 'Outros', familia: 'Família', renda_extra: 'Renda extra', rendimentos: 'Rendimentos', impostos: 'Impostos', loteria: 'Loteria', presentes: 'Presentes e Pix',
};

function tx(s: GameState, amount: number, category: TxCategory, desc: string, method: 'saldo' | 'credito' | 'poupanca') {
  s.finance.transactions.unshift({ id: uid(s, 't'), t: s.now, amount, category, desc, method });
  if (s.finance.transactions.length > 1200) s.finance.transactions.length = 1200;
  normalizeAccounts(s);
  // totais do ano para o Imposto de Renda e alertas de orçamento
  const yt = yearTotals(s, dateParts(s.now).y);
  if (amount > 0) {
    if (category === 'salario') yt.salario += amount;
    else if (category === 'renda_extra' || category === 'negocio') yt.extra += amount;
  } else if (method !== 'poupanca') {
    if (category === 'saude') yt.saude -= amount;
    else if (category === 'educacao') yt.educacao -= amount;
    if (s.finance.budget?.[category]) budgetCheck(s, category);
    for (const h of spendHooks) h(s, category, -amount);
  }
}

/** Cartões: o da conta principal (o próprio finance) e o de cada conta em outro banco. */
export const cardHolders = (s: GameState): CardHolder[] => [s.finance as CardHolder, ...(s.finance.banks ?? [])];

/** Mantém a soma das contas extras dentro do saldo total: gasto sai primeiro da principal e depois das outras. */
export function normalizeAccounts(s: GameState) {
  const banks = s.finance.banks;
  if (!banks?.length) return;
  let over = banks.reduce((a, b) => a + b.balance, 0) - Math.max(0, s.finance.balance);
  for (let i = banks.length - 1; i >= 0 && over > 0.004; i--) {
    const cut = Math.min(banks[i].balance, over);
    banks[i].balance = Math.round((banks[i].balance - cut) * 100) / 100;
    over -= cut;
  }
}

/** Saldo da conta principal (o total menos o que está nas outras contas). */
export const mainBalance = (s: GameState) => Math.max(0, Math.round((s.finance.balance - (s.finance.banks ?? []).reduce((a, b) => a + b.balance, 0)) * 100) / 100);

/** Dívida de um cartão: fatura aberta + parcelas a vencer + faturas fechadas não pagas. */
export function holderUsed(h: CardHolder) {
  const inst = h.installments.reduce((a, i) => a + i.monthly * i.remaining, 0);
  const unpaid = h.invoices.filter((i) => i.status !== 'paga').reduce((a, i) => a + (i.amount - i.paid), 0);
  return h.cardOpen + inst + unpaid;
}

export function cardUsed(s: GameState) {
  // cauções de aluguel de carro ficam bloqueadas no limite
  const holds = (s.rentals ?? []).filter((r) => r.depositFrom === 'cartao' && (r.status === 'reservada' || r.status === 'ativa')).reduce((a, r) => a + r.deposit, 0);
  return cardHolders(s).reduce((a, h) => a + holderUsed(h), 0) + holds;
}

/** Limite somado de todos os cartões. */
export const totalCardLimit = (s: GameState) => cardHolders(s).reduce((a, h) => a + Math.max(0, h.cardLimit), 0);

export const cardAvailable = (s: GameState) => Math.max(0, totalCardLimit(s) - cardUsed(s));

/** Quanto ainda cabe em um cartão (a caução do aluguel é abatida do total, não de cada cartão). */
export const holderAvailable = (h: CardHolder) => Math.max(0, h.cardLimit - holderUsed(h));

export function canPay(s: GameState, amount: number, method: PayMethod): PayResult {
  if (amount <= 0) return { ok: true };
  if (method.type === 'saldo') {
    if (s.finance.balance < amount) return { ok: false, error: `Saldo insuficiente. Você tem ${brl(s.finance.balance)} e precisa de ${brl(amount)}.` };
    return { ok: true };
  }
  if (totalCardLimit(s) <= 0) return { ok: false, error: 'Você não possui cartão de crédito.' };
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
  } else {
    const n = Math.max(1, method.installments);
    const parts = allocateCard(s, amount, method.bankId);
    for (const [h, part] of parts) {
      if (n > 1) h.installments.push({ id: uid(s, 'p'), desc, total: part, monthly: Math.round((part / n) * 100) / 100, remaining: n, category });
      else h.cardOpen += part;
    }
    const where = parts.length === 1 && parts[0][0] !== (s.finance as CardHolder) ? ` ${cardName(s, parts[0][0])}` : '';
    tx(s, -amount, category, n > 1 ? `${desc} (${n}x no cartão${where})` : `${desc} (cartão${where})`, 'credito');
  }
  return { ok: true };
}

/** Nome curto do cartão (banco). */
export function cardName(s: GameState, h: CardHolder) {
  const id = h === (s.finance as CardHolder) ? s.finance.mainBank ?? 'caixa' : (h as BankAccount).bankId;
  return bankById(id).short;
}

/** Divide uma compra no crédito entre os cartões: o escolhido (ou preferido) primeiro, depois os de maior limite livre. */
function allocateCard(s: GameState, amount: number, pref?: string): [CardHolder, number][] {
  const f = s.finance;
  const holds = cardUsed(s) - cardHolders(s).reduce((a, h) => a + holderUsed(h), 0);
  const pick = (id?: string): CardHolder | undefined => (!id ? undefined : id === 'main' ? (f as CardHolder) : f.banks?.find((b) => b.id === id));
  const first = pick(pref) ?? pick(f.defaultCard);
  const order = [first, ...cardHolders(s).filter((h) => h !== first).sort((a, b) => holderAvailable(b) - holderAvailable(a))].filter((h): h is CardHolder => !!h && h.cardLimit > 0);
  const out: [CardHolder, number][] = [];
  let left = amount;
  let holdLeft = holds;
  for (const h of order) {
    // a caução do aluguel sai do cartão com mais limite livre (o último da fila)
    const room = holderAvailable(h) - (h === order[order.length - 1] ? holdLeft : 0);
    if (h === order[order.length - 1]) holdLeft = 0;
    const part = Math.min(left, Math.max(0, room));
    if (part <= 0.004) continue;
    out.push([h, Math.round(part * 100) / 100]);
    left = Math.round((left - part) * 100) / 100;
    if (left <= 0.004) break;
  }
  if (left > 0.004) {
    // arredondamentos: o resto vai para o cartão principal
    if (out.length) out[0][1] = Math.round((out[0][1] + left) * 100) / 100;
    else out.push([f as CardHolder, amount]);
  }
  return out;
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
  const hb = housingBills(s);
  if (hb) list.push(...hb);
  else if (h.utilities > 0) {
    list.push({ kind: 'agua', name: 'Água e esgoto', amount: Math.round((45 + 20 * family) * h.utilities) });
    list.push({ kind: 'energia', name: 'Energia elétrica', amount: Math.round((110 + 35 * family) * h.utilities * (0.85 + r.next() * 0.35)) });
    list.push({ kind: 'internet', name: 'Internet fibra', amount: 109.9 });
  }
  // morando sozinho, a comida sai das compras no mercado (Perfil › Alimentação)
  if (s.housingId === 'pais') list.push({ kind: 'alimentacao', name: 'Ajuda nas compras de casa', amount: Math.round(520 * family * 0.4) });
  // com carro, IPVA/seguro/parcelas vêm da Garagem (engine/carCosts.ts)
  if (!s.car || s.garage?.commute === false) list.push({ kind: 'transporte', name: 'Transporte público (bilhete mensal)', amount: 198 });
  list.push({ kind: 'celular', name: 'Plano de celular', amount: 59.9 });
  for (const c of s.education.courses) {
    const def = COURSES.find((x) => x.id === c.courseId);
    if (def) list.push({ kind: 'curso', name: `Mensalidade — ${def.name}`, amount: def.monthly });
  }
  list.push(...lifeBills(s));
  const org = s.torcida ? torcidaById(s.torcida.orgId) : undefined;
  if (org) list.push({ kind: 'torcida', name: `Mensalidade — ${org.name}`, amount: org.monthly });
  else if (s.fan.torcidaMember) list.push({ kind: 'torcida', name: 'Mensalidade da torcida organizada', amount: 45 });
  if (s.socio) list.push({ kind: 'socio', name: `Sócio-torcedor ${clubById(s.socio.clubId).short} — plano ${planById(s.socio.plan).name}`, amount: planPrice(s, s.socio.plan, s.socio.clubId) });
  return list;
}

/** Contas de contrato (aluguel, financiamento, seguro, carro) não mudam com o modo de dificuldade. */
const CONTRACT_BILLS: Bill['kind'][] = ['aluguel', 'financiamento', 'seguro', 'carro', 'condominio', 'iptu', 'imposto'];

export function generateMonthBills(s: GameState) {
  const { y, m } = dateParts(s.now);
  const due = mk(y, m, 10, 12);
  const bk = difficultyOf(s).bills;
  for (const b of monthlyBills(s)) {
    s.finance.bills.push({ ...b, amount: bk === 1 || CONTRACT_BILLS.includes(b.kind) ? b.amount : Math.round(b.amount * bk * 100) / 100, id: uid(s, 'b'), due, paid: false, overdueDays: 0, fine: 0 });
  }
  // mantém apenas o histórico recente
  s.finance.bills = s.finance.bills.filter((b) => !b.paid || s.now - b.due < 70 * DAY);
}

export function payBill(s: GameState, billId: string, method: PayMethod = { type: 'saldo' }): PayResult {
  const b = s.finance.bills.find((x) => x.id === billId);
  if (!b || b.paid) return { ok: false, error: 'Conta não encontrada.' };
  const total = b.amount + b.fine;
  const res = charge(s, total, b.kind === 'aluguel' || b.kind === 'condominio' || b.kind === 'iptu' || b.kind === 'financiamento' || b.kind === 'seguro' ? 'moradia' : b.kind === 'curso' ? 'educacao' : b.kind === 'alimentacao' ? 'alimentacao' : b.kind === 'filhos' ? 'familia' : b.kind === 'socio' || b.kind === 'torcida' ? 'futebol' : b.kind === 'imposto' ? 'impostos' : b.kind === 'carro' ? 'transporte' : 'contas', b.name, method);
  if (res.ok) {
    b.paid = true;
    if (b.kind === 'financiamento') mortgagePaid(s);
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
      housingEvicted(s);
      s.needs.happiness = clamp(s.needs.happiness - 25);
    }
    if (b.kind === 'financiamento' && b.overdueDays === 60) notify(s, 'Banco cobrando ⚠️', 'Parcela do financiamento atrasada há 60 dias. Com 120 dias o banco retoma o imóvel.', 'perigo');
    if (b.kind === 'financiamento' && b.overdueDays === 120) { b.paid = true; housingRepossessed(s); }
  }
}

export const energyCut = (s: GameState) => s.finance.bills.some((b) => b.kind === 'energia' && !b.paid && b.overdueDays >= 25);

// ---------- Cartão de crédito ----------

function closeInvoice(s: GameState, f: CardHolder = s.finance as CardHolder) {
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
  notify(s, 'Fatura do cartão fechada', `${cardName(s, f)}: ${brl(amount, true)}. Vencimento dia 08.`, 'dinheiro');
}

export function payInvoice(s: GameState, invoiceId: string, value: number): PayResult {
  const h = cardHolders(s).find((x) => x.invoices.some((i) => i.id === invoiceId));
  const inv = h?.invoices.find((i) => i.id === invoiceId);
  if (!h || !inv || inv.status === 'paga') return { ok: false, error: 'Fatura inválida.' };
  const remaining = inv.amount - inv.paid;
  value = Math.min(value, remaining);
  if (value <= 0) return { ok: false, error: 'Valor inválido.' };
  if (s.finance.balance < value) return { ok: false, error: 'Saldo insuficiente para pagar a fatura.' };
  // a conta do próprio banco paga primeiro
  const own = Math.min((h as BankAccount).balance ?? 0, value);
  if (own > 0) (h as BankAccount).balance = Math.round(((h as BankAccount).balance - own) * 100) / 100;
  s.finance.balance -= value;
  tx(s, -value, 'cartao', `Pagamento de fatura do cartão ${cardName(s, h)}`, 'saldo');
  inv.paid += value;
  if (inv.paid >= inv.amount - 0.01) inv.status = 'paga';
  return { ok: true };
}

function invoiceDue(s: GameState, h: CardHolder = s.finance as CardHolder) {
  for (const inv of h.invoices) {
    if (inv.status !== 'fechada' || s.now < inv.due) continue;
    if (s.finance.autopay && s.finance.balance >= inv.amount - inv.paid) {
      payInvoice(s, inv.id, inv.amount - inv.paid);
      continue;
    }
    const remaining = inv.amount - inv.paid;
    inv.status = 'atrasada';
    // rotativo: saldo devedor + juros vão para a próxima fatura
    const interest = Math.round(remaining * 0.14 * 100) / 100;
    h.cardOpen += remaining + interest;
    inv.paid = inv.amount;
    s.finance.creditScore = clamp(s.finance.creditScore - 60, 0, 1000);
    if ('goodMonths' in h) (h as BankAccount).goodMonths = 0;
    notify(s, 'Fatura não paga', `${cardName(s, h)}: o saldo de ${brl(remaining, true)} entrou no rotativo com juros de ${brl(interest, true)} (14% a.m.).`, 'perigo');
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

export function payOffLoan(s: GameState, loanId: string): PayResult {
  const l = s.finance.loans.find((x) => x.id === loanId);
  if (!l) return { ok: false, error: 'Empréstimo não encontrado.' };
  const cost = Math.round(l.monthly * l.remaining * 0.85 * 100) / 100; // desconto dos juros futuros
  if (s.finance.balance < cost) return { ok: false, error: `Saldo insuficiente. Quitação com desconto: ${brl(cost, true)}.` };
  s.finance.balance -= cost;
  tx(s, -cost, 'emprestimo', 'Quitação antecipada de empréstimo (desconto de 15%)', 'saldo');
  s.finance.loans = s.finance.loans.filter((x) => x.id !== loanId);
  s.finance.creditScore = clamp(s.finance.creditScore + 12, 0, 1000);
  return { ok: true };
}

export function payOffInstallment(s: GameState, id: string): PayResult {
  const h = cardHolders(s).find((x) => x.installments.some((i) => i.id === id));
  const i = h?.installments.find((x) => x.id === id);
  if (!h || !i) return { ok: false, error: 'Parcelamento não encontrado.' };
  const cost = Math.round(i.monthly * i.remaining * 0.93 * 100) / 100;
  if (s.finance.balance < cost) return { ok: false, error: `Saldo insuficiente. Antecipação com 7% de desconto: ${brl(cost, true)}.` };
  s.finance.balance -= cost;
  tx(s, -cost, 'cartao', `Antecipação de parcelas — ${i.desc}`, 'saldo');
  h.installments = h.installments.filter((x) => x.id !== id);
  return { ok: true };
}

/** Teto de limite que um banco libera: renda, score e patrimônio, vezes o perfil do banco. */
export function limitCap(s: GameState, bankId: string) {
  const f = s.finance;
  const income = s.job?.salary ?? 0;
  const wealth = f.balance + f.savings + investTotal(s);
  const base = Math.max(1500, income * 4 + (f.creditScore - 500) * 20 + Math.max(0, wealth) * 0.1);
  return Math.round((base * bankById(bankId).limitMult) / 100) * 100;
}

/** Pede cartão (limite 0) ou aumento de limite; análise de renda, score e uso. Sem accountId, é a conta principal. */
export function requestLimit(s: GameState, accountId?: string): PayResult {
  const f = ensureMoney(s);
  const acc = accountId && accountId !== 'main' ? f.banks!.find((b) => b.id === accountId) : undefined;
  if (accountId && accountId !== 'main' && !acc) return { ok: false, error: 'Conta não encontrada.' };
  const h: CardHolder = acc ?? (f as CardHolder);
  const bankId = acc ? acc.bankId : f.mainBank ?? 'caixa';
  const bank = bankById(bankId);
  if (h.lastLimitAsk && s.now - h.lastLimitAsk < 60 * DAY) return { ok: false, error: `Novo pedido liberado em ${fmtDate(h.lastLimitAsk + 60 * DAY)}.` };
  const income = s.job?.salary ?? 0;
  if (f.creditScore < Math.max(500, bank.minScore)) return { ok: false, error: `Pedido negado: o ${bank.short} exige score de ${Math.max(500, bank.minScore)}.` };
  if (acc && s.now - acc.openedAt < 90 * DAY) return { ok: false, error: `O ${bank.short} só analisa aumento com 3 meses de conta (liberado em ${fmtDate(acc.openedAt + 90 * DAY)}).` };
  h.lastLimitAsk = s.now;
  if (h.cardLimit <= 0) {
    h.cardLimit = Math.max(800, Math.round((income * 1.2 * bank.firstLimit) / 100) * 100);
    notify(s, 'Cartão aprovado 💳', `Seu cartão ${bank.short} chegou com limite de ${brl(h.cardLimit)}.`, 'dinheiro');
    return { ok: true };
  }
  const cap = limitCap(s, bankId);
  if (h.cardLimit >= cap) return { ok: false, error: `Pedido negado: o limite no ${bank.short} já é compatível com sua renda e patrimônio (máx. ~${brl(cap)}).` };
  const next = Math.min(cap, Math.round((h.cardLimit * (1.2 + (f.creditScore - 500) / 2000)) / 100) * 100);
  h.cardLimit = Math.max(next, h.cardLimit + 200);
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

export const INVEST_INFO: Record<InvestKind, { name: string; desc: string; ir: number }> = {
  cdb: { name: 'CDB (renda fixa)', desc: '~0,9% ao mês, baixo risco. IR de 15% sobre o lucro no resgate.', ir: 0.15 },
  tesouro: { name: 'Tesouro Selic', desc: '~0,88% ao mês, risco mínimo. IR de 15% sobre o lucro no resgate.', ir: 0.15 },
  fii: { name: 'Fundos imobiliários', desc: 'paga ~0,75% ao mês em dividendos (isentos) e a cota oscila pouco. IR de 20% sobre o lucro de venda.', ir: 0.2 },
  acoes: { name: 'Fundo de ações', desc: 'oscila bastante; média ~0,8% a.m. IR de 15% sobre o lucro.', ir: 0.15 },
  cripto: { name: 'Criptomoedas', desc: 'altíssimo risco. IR de 15% sobre o lucro.', ir: 0.15 },
};

export function invest(s: GameState, kind: InvestKind, amount: number): PayResult {
  const f = ensureMoney(s);
  const info = INVEST_INFO[kind];
  if (amount === 0) return { ok: false, error: 'Valor inválido.' };
  if (amount > 0) {
    if (f.balance < amount) return { ok: false, error: 'Saldo insuficiente.' };
    f.balance -= amount;
    f.investments[kind] += amount;
    f.basis![kind] = (f.basis![kind] ?? 0) + amount;
    tx(s, -amount, 'investimento', `Aplicação — ${info.name}`, 'saldo');
    return { ok: true };
  }
  const v = Math.min(-amount, f.investments[kind]);
  if (v <= 0.005 || f.investments[kind] < -amount - 0.005) return { ok: false, error: 'Valor investido insuficiente.' };
  const held = f.investments[kind];
  const cost = (f.basis![kind] ?? held) * (v / held);
  const gain = v - cost;
  const ir = gain > 0 ? Math.round(gain * info.ir * 100) / 100 : 0;
  f.investments[kind] = Math.round((held - v) * 100) / 100;
  f.basis![kind] = Math.max(0, (f.basis![kind] ?? held) - cost);
  f.balance += v - ir;
  if (ir > 0) yearTotals(s, dateParts(s.now).y).impostoInvest += ir;
  tx(s, v - ir, 'investimento', `Resgate — ${info.name}${ir > 0 ? ` (IR de ${brl(ir, true)} retido)` : ''}`, 'saldo');
  return { ok: true };
}

export const investTotal = (s: GameState) => Object.values(s.finance.investments).reduce((a, v) => a + v, 0);

function monthlyYield(s: GameState) {
  const r = R(s);
  const f = ensureMoney(s);
  const before = f.savings + investTotal(s) + goalsTotal(s);
  f.savings = Math.round(f.savings * 1.0055 * 100) / 100;
  f.investments.cdb = Math.round(f.investments.cdb * 1.0092 * 100) / 100;
  f.investments.tesouro = Math.round(f.investments.tesouro * 1.0088 * 100) / 100;
  f.investments.acoes = Math.round(f.investments.acoes * (1 + r.normal(0.008, 0.05)) * 100) / 100;
  f.investments.cripto = Math.round(f.investments.cripto * (1 + r.normal(0.012, 0.16)) * 100) / 100;
  f.investments.fii = Math.round(f.investments.fii * (1 + r.normal(0.001, 0.02)) * 100) / 100;
  for (const g of f.goals!) if (!g.done || g.saved > 0) g.saved = Math.round(g.saved * 1.0055 * 100) / 100;
  const div = Math.round(f.investments.fii * 0.0075 * 100) / 100;
  if (div > 0) earn(s, div, 'rendimentos', 'Dividendos de fundos imobiliários');
  const gain = f.savings + investTotal(s) + goalsTotal(s) - before + div;
  if (before > 0) notify(s, gain >= 0 ? 'Rendimentos do mês 📈' : 'Mês ruim nos investimentos 📉', `Sua carteira rendeu ${brl(gain, true)} (dividendos: ${brl(div, true)}).`, gain >= 0 ? 'dinheiro' : 'alerta');
}

// ---------- Metas de economia (caixinhas) ----------

export const goalsTotal = (s: GameState) => (s.finance.goals ?? []).reduce((a, g) => a + g.saved, 0);

export function addGoal(s: GameState, name: string, emoji: string, target: number, months: number, auto = 0): PayResult {
  const f = ensureMoney(s);
  if (!name.trim() || target <= 0) return { ok: false, error: 'Informe nome e valor da meta.' };
  if (f.goals!.filter((g) => !g.done).length >= 8) return { ok: false, error: 'Limite de 8 metas ativas.' };
  const g: SavingsGoal = { id: uid(s, 'g'), name: name.trim().slice(0, 40), emoji, target: Math.round(target), saved: 0, createdAt: s.now, ...(months > 0 ? { deadline: s.now + months * 30 * DAY } : {}), ...(auto > 0 ? { auto: Math.round(auto) } : {}) };
  f.goals!.push(g);
  return { ok: true };
}

export function goalMove(s: GameState, id: string, amount: number): PayResult {
  const f = ensureMoney(s);
  const g = f.goals!.find((x) => x.id === id);
  if (!g) return { ok: false, error: 'Meta não encontrada.' };
  if (amount > 0 && f.balance < amount) return { ok: false, error: 'Saldo insuficiente.' };
  if (amount < 0 && g.saved < -amount - 0.005) return { ok: false, error: 'Valor guardado insuficiente.' };
  f.balance -= amount;
  g.saved = Math.round((g.saved + amount) * 100) / 100;
  tx(s, -amount, 'investimento', `${amount > 0 ? 'Guardado na meta' : 'Resgate da meta'}: ${g.name}`, 'poupanca');
  if (!g.done && g.saved >= g.target) {
    g.done = true;
    s.needs.happiness = clamp(s.needs.happiness + 6);
    notify(s, 'Meta alcançada! 🎯', `Você juntou ${brl(g.saved)} para "${g.name}". Resgate e realize!`, 'sucesso');
  }
  if (g.done && g.saved < g.target) g.done = false;
  return { ok: true };
}

export function removeGoal(s: GameState, id: string): PayResult {
  const f = ensureMoney(s);
  const g = f.goals!.find((x) => x.id === id);
  if (!g) return { ok: false, error: 'Meta não encontrada.' };
  if (g.saved > 0) goalMove(s, id, -g.saved);
  f.goals = f.goals!.filter((x) => x.id !== id);
  return { ok: true };
}

function goalsAuto(s: GameState) {
  for (const g of ensureMoney(s).goals!) {
    if (!g.auto || g.done) continue;
    const need = Math.min(g.auto, g.target - g.saved);
    if (need > 0 && s.finance.balance >= need + 400) goalMove(s, g.id, need);
    else if (need > 0) notify(s, 'Aporte da meta pulado', `Saldo curto para guardar ${brl(need)} em "${g.name}".`, 'alerta');
  }
}

// ---------- Imposto de Renda (simplificado) ----------

const IR_TABLE: [number, number][] = [[27110.4, 0], [33919.8, 0.075], [45012.6, 0.15], [55976.16, 0.225], [Infinity, 0.275]];

export function irOn(base: number) {
  let tax = 0;
  let prev = 0;
  for (const [top, rate] of IR_TABLE) {
    if (base > prev) tax += (Math.min(base, top) - prev) * rate;
    prev = top;
  }
  return Math.round(tax * 100) / 100;
}

export interface TaxPreview {
  year: number;
  salario: number;
  extra: number;
  saude: number;
  educacao: number;
  dependentes: number;
  deducoes: number;
  base: number;
  devido: number;
  retido: number;
  result: number;
  impostoInvest: number;
}

export function taxPreview(s: GameState, year: number): TaxPreview {
  const yt = yearTotals(s, year);
  const dependentes = s.people.filter((p) => p.role === 'filho').length * 2275.08;
  const educ = Math.min(yt.educacao, DEDUCTIBLE_EDU_CAP);
  const deducoes = yt.saude + educ + dependentes;
  const base = Math.max(0, yt.salario + yt.extra - deducoes);
  const retido = irOn(yt.salario);
  const devido = irOn(base);
  return { year, salario: yt.salario, extra: yt.extra, saude: yt.saude, educacao: educ, dependentes, deducoes, base, devido, retido, result: Math.round((devido - retido) * 100) / 100, impostoInvest: yt.impostoInvest };
}

/** Janela de entrega: 1º de março a 30 de abril, sobre o ano anterior. */
export function taxWindow(s: GameState) {
  const { y, m } = dateParts(s.now);
  return { year: y - 1, open: m === 3 || m === 4 };
}

function addTaxBill(s: GameState, name: string, amount: number, due: number) {
  s.finance.bills.push({ kind: 'imposto', name, amount, id: uid(s, 'b'), due, paid: false, overdueDays: 0, fine: 0 });
}

export function fileTax(s: GameState): PayResult {
  const f = ensureMoney(s);
  const { year, open } = taxWindow(s);
  if (!open) return { ok: false, error: 'A declaração só abre em 1º de março (vai até 30 de abril).' };
  if (f.tax![String(year)]?.filedAt) return { ok: false, error: 'Você já entregou a declaração deste ano.' };
  const p = taxPreview(s, year);
  const ret: TaxReturn = { filedAt: s.now, result: p.result };
  f.tax![String(year)] = ret;
  const { y } = dateParts(s.now);
  if (p.result > 0.5) {
    addTaxBill(s, `DARF — Imposto de Renda ${year}`, p.result, s.now + 20 * DAY);
    notify(s, 'Declaração entregue', `Imposto a pagar: ${brl(p.result, true)} (DARF em Contas, vence em 20 dias).`, 'alerta');
  } else if (p.result < -0.5) {
    ret.refundAt = mk(y, 6, 15, 9);
    notify(s, 'Declaração entregue', `Restituição de ${brl(-p.result, true)} prevista para 15/06.`, 'dinheiro');
  } else notify(s, 'Declaração entregue', 'Sem imposto a pagar nem a restituir.', 'info');
  s.finance.creditScore = clamp(s.finance.creditScore + 3, 0, 1000);
  return { ok: true };
}

function taxDaily(s: GameState) {
  const f = ensureMoney(s);
  const { y, m, d } = dateParts(s.now);
  const year = y - 1;
  const yt = f.yearTotals![String(year)];
  const ret = f.tax![String(year)];
  if (m === 3 && d === 1 && yt && !ret) notify(s, 'Imposto de Renda 📄', `A entrega da declaração de ${year} abriu (vai até 30/04). Veja em Finanças › Imposto.`, 'alerta');
  if (m === 4 && d === 20 && yt && !ret?.filedAt) notify(s, 'Declaração do IR vence em 10 dias', 'Entregue em Finanças › Imposto para não pagar multa.', 'perigo');
  if (m === 5 && d === 1 && yt && !ret?.filedAt) {
    const p = taxPreview(s, year);
    f.tax![String(year)] = { filedAt: s.now, result: p.result, fined: true };
    const fine = Math.max(165.74, Math.round(Math.max(0, p.result) * 0.01 * 100) / 100);
    addTaxBill(s, `Multa por atraso — IR ${year}`, fine, s.now + 15 * DAY);
    if (p.result > 0.5) addTaxBill(s, `DARF — Imposto de Renda ${year}`, p.result, s.now + 15 * DAY);
    f.creditScore = clamp(f.creditScore - 20, 0, 1000);
    notify(s, 'Declaração fora do prazo', `Multa de ${brl(fine, true)} aplicada. Sem entrega, a Receita declarou por você.`, 'perigo');
  }
  for (const [k, r] of Object.entries(f.tax!)) {
    if (r.refundAt && !r.refunded && s.now >= r.refundAt) {
      r.refunded = true;
      earn(s, -r.result, 'impostos', `Restituição do Imposto de Renda ${k}`);
      notify(s, 'Restituição caiu! 💸', `${brl(-r.result, true)} do Imposto de Renda ${k}.`, 'dinheiro');
    }
  }
}

// ---------- Ciclo diário/mensal ----------

export function financeDaily(s: GameState) {
  const { d } = dateParts(s.now);
  ensureMoney(s);
  if (d === 6) goalsAuto(s);
  if (d === 1) {
    recordMonth(s);
    monthlyYield(s);
    for (const h of cardHolders(s)) closeInvoice(s, h);
    generateMonthBills(s);
    banksMonthly(s);
  }
  if (d === 5 && s.finance.pendingSalary > 0) {
    const v = Math.round(s.finance.pendingSalary * difficultyOf(s).income * 100) / 100;
    earn(s, v, 'salario', `Salário — ${s.job?.company ?? 'último emprego'}`);
    s.finance.pendingSalary = 0;
    const vr = s.job ? mealAid(s.job.defId) : 0;
    if (vr > 0 && s.job) earn(s, vr, 'salario', `Vale-refeição — ${s.job.company}`);
    notify(s, 'Salário recebido! 💰', `${brl(v, true)} caiu na sua conta.${vr > 0 ? ` + vale-refeição de ${brl(vr)}.` : ''}`, 'dinheiro');
  }
  dailyBills(s);
  for (const h of cardHolders(s)) invoiceDue(s, h);
  loanDue(s);
  taxDaily(s);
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
  return f.balance + f.savings + investTotal(s) + goalsTotal(s) + carEquity(s) + clubEquity(s) + luxEquity(s) - debt;
}
