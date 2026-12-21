// Vida e finanças melhores: histórico por categoria, previsão do orçamento, coach de metas,
// dívidas (avisos e renegociação), eventos no trabalho, aniversários, rotina da semana,
// recompensa das conquistas e resumo do ano.
// Estado em s.lifeUp (ensureLifeUp cria; saves antigos migram sem trocar SAVE_VERSION).
import { ACHIEVEMENTS, type AchievementDef } from '../data/progression';
import { CAT_LABEL, charge, earn, ensureMoney, loanRate, netWorth, payBill, type PayResult } from './finance';
import { agenda, type AgendaKind } from './calendar';
import { spendHooks } from './spendHooks';
import { shortName } from './people';
import { DAY, HOUR, dateParts, mk, startOfDay, weekday } from './time';
import type { GameState, TxCategory } from './types';
import { R, brl, clamp, notify } from './util';

// ---------------- estado ----------------

export interface YearRecap {
  year: number;
  income: number;
  expense: number;
  topCats: [string, number][];
  netStart: number;
  netEnd: number;
  games: number;
  trips: number;
  newStadiums: number;
  achievements: string[];
  xp: number;
  friends: number;
  savedEnd: number;
  rewards: number;
  workEvents: number;
}

export interface LifeUpState {
  /** gasto por mês ('2027-03') e categoria (não perde histórico quando o extrato é cortado) */
  cat: Record<string, Record<string, number>>;
  seeded: boolean;
  alerts: string[];
  miles: Record<string, number>;
  reneg: Record<string, number>;
  /** conquista → valor pago de recompensa */
  rewards: Record<string, number>;
  work: { log: { t: number; emoji: string; text: string }[]; count: number; praise: number; last: number };
  snap?: { year: number; net: number; games: number; trips: number; stadiums: number; xp: number; friends: number; ach: number; rewards: number; workEvents: number };
  recaps: Record<string, YearRecap>;
}

export function ensureLifeUp(s: GameState): LifeUpState {
  if (!s.lifeUp) s.lifeUp = { cat: {}, seeded: false, alerts: [], miles: {}, reneg: {}, rewards: {}, work: { log: [], count: 0, praise: 0, last: 0 }, recaps: {} };
  const L = s.lifeUp;
  if (!L.seeded) {
    L.seeded = true;
    for (const t of s.finance.transactions) {
      if (t.amount >= 0 || t.method === 'poupanca' || SKIP.includes(t.category)) continue;
      add(L, monthOf(t.t), t.category, -t.amount);
    }
  }
  return L;
}

const SKIP: TxCategory[] = ['investimento', 'cartao', 'emprestimo'];
const monthOf = (t: number) => new Date(t).toISOString().slice(0, 7);
function add(L: LifeUpState, month: string, cat: string, v: number) {
  const m = (L.cat[month] ??= {});
  m[cat] = Math.round(((m[cat] ?? 0) + v) * 100) / 100;
}

spendHooks.push((s, category, amount) => {
  if (SKIP.includes(category)) return;
  add(ensureLifeUp(s), monthOf(s.now), category, amount);
});

// ---------------- 41/48. Orçamento (previsão) e histórico por categoria ----------------

export const catName = (c: string) => CAT_LABEL[c as TxCategory] ?? c;

export function monthKeys(now: number, n: number) {
  const { y, m } = dateParts(now);
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(monthOf(mk(y, m - i, 1, 12)));
  return out;
}

export function monthCats(s: GameState, month: string) {
  const row = ensureLifeUp(s).cat[month] ?? {};
  return Object.entries(row).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
}

export const monthTotal = (s: GameState, month: string) => monthCats(s, month).reduce((a, [, v]) => a + v, 0);

export interface CatHistoryRow { cat: string; value: number; prev: number; delta: number; avg: number }

export function catHistory(s: GameState, month: string): CatHistoryRow[] {
  const first = mk(Number(month.slice(0, 4)), Number(month.slice(5)), 1, 12);
  const keys = monthKeys(first, 7).slice(0, 6);
  const prev = Object.fromEntries(monthCats(s, keys[keys.length - 1]));
  return monthCats(s, month).map(([cat, value]) => {
    const vals = keys.map((k) => ensureLifeUp(s).cat[k]?.[cat] ?? 0).filter((v) => v > 0);
    const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    return { cat, value, prev: prev[cat] ?? 0, delta: prev[cat] ? (value - prev[cat]) / prev[cat] : 0, avg };
  });
}

export interface ForecastRow { cat: string; spent: number; limit: number; projected: number; pct: number; state: 'ok' | 'atencao' | 'estoura' }

export function budgetForecast(s: GameState) {
  const { y, m, d } = dateParts(s.now);
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const frac = Math.max(1 / dim, d / dim);
  const month = monthOf(s.now);
  const row = ensureLifeUp(s).cat[month] ?? {};
  const budget = s.finance.budget ?? {};
  const rows: ForecastRow[] = (Object.entries(budget) as [TxCategory, number][]).filter(([, l]) => l > 0).map(([cat, limit]) => {
    const spent = row[cat] ?? 0;
    const projected = Math.round(spent / frac);
    const state: ForecastRow['state'] = spent >= limit || projected > limit * 1.1 ? 'estoura' : projected > limit * 0.9 ? 'atencao' : 'ok';
    return { cat, spent, limit, projected, pct: spent / limit, state };
  }).sort((a, b) => b.pct - a.pct);
  const totalSpent = Object.values(row).reduce((a, b) => a + b, 0);
  const totalLimit = rows.reduce((a, r) => a + r.limit, 0);
  return { day: d, dim, frac, rows, totalSpent, totalLimit, projectedTotal: Math.round(totalSpent / frac), free: Object.entries(row).filter(([c]) => !(c in budget)).sort((a, b) => b[1] - a[1]) };
}

// ---------------- 42. Metas de poupança: ritmo, marcos e sugestões ----------------

export function goalPace(s: GameState, id: string) {
  const g = (s.finance.goals ?? []).find((x) => x.id === id);
  if (!g) return null;
  const left = Math.max(0, g.target - g.saved);
  const pct = g.target ? g.saved / g.target : 0;
  if (g.done || left <= 0) return { state: 'feita' as const, pct: 1, need: 0, eta: 0, left: 0 };
  const months = g.deadline ? Math.max(1, Math.ceil((g.deadline - s.now) / (30 * DAY))) : 0;
  const need = months ? left / months : 0;
  const rate = g.auto ?? 0;
  const eta = rate > 0 ? s.now + Math.ceil(left / rate) * 30 * DAY : 0;
  let state: 'sem-prazo' | 'em-dia' | 'atrasada' | 'adiantada' = 'sem-prazo';
  if (g.deadline) {
    const elapsed = (s.now - g.createdAt) / Math.max(DAY, g.deadline - g.createdAt);
    if (s.now > g.deadline) state = 'atrasada';
    else if (pct >= elapsed + 0.1) state = 'adiantada';
    else if (pct + 0.1 < elapsed) state = 'atrasada';
    else state = 'em-dia';
  }
  return { state, pct, need, eta, left };
}

export interface GoalIdea { key: string; emoji: string; name: string; target: number; months: number; why: string }

export function goalIdeas(s: GameState): GoalIdea[] {
  const fixed = Math.max(1500, Math.round((s.job?.salary ?? 2000) * 0.7));
  const have = new Set((s.finance.goals ?? []).map((g) => g.name));
  const out: GoalIdea[] = [
    { key: 'reserva', emoji: '🐷', name: 'Reserva de emergência', target: Math.round((fixed * 6) / 100) * 100, months: 18, why: `6 meses de contas (~${brl(fixed)}/mês)` },
    { key: 'jogo-fora', emoji: '🚌', name: 'Viagem para jogo fora', target: 2500, months: 6, why: 'Passagem, hospedagem e ingresso' },
    { key: 'camisa', emoji: '👕', name: 'Camisa e ingressos da temporada', target: 1500, months: 6, why: 'Presença no estádio o ano todo' },
    { key: 'carro', emoji: '🚗', name: 'Entrada do carro', target: 12000, months: 24, why: 'Menos financiamento depois' },
    { key: 'mundial', emoji: '🌍', name: 'Copa/Mundial no exterior', target: 15000, months: 36, why: 'Pacote, voo e hospedagem' },
  ];
  return out.filter((o) => !have.has(o.name));
}

function goalMilestones(s: GameState, L: LifeUpState) {
  for (const g of s.finance.goals ?? []) {
    if (!g.target) continue;
    const pct = g.saved / g.target;
    const reached = pct >= 1 ? 100 : pct >= 0.75 ? 75 : pct >= 0.5 ? 50 : pct >= 0.25 ? 25 : 0;
    const prev = L.miles[g.id] ?? 0;
    if (reached > prev) {
      L.miles[g.id] = reached;
      if (reached < 100 && prev > 0 || reached < 100 && g.saved > 0) notify(s, `Meta ${reached}%! ${g.emoji}`, `${g.name}: ${brl(g.saved)} de ${brl(g.target)}.`, 'sucesso');
    }
  }
}

// ---------------- 43. Dívidas ----------------

export interface DebtItem { id: string; kind: 'emprestimo' | 'parcela' | 'fatura' | 'conta' | 'rotativo'; label: string; total: number; monthly: number; note: string; late?: boolean }

export function debtList(s: GameState): DebtItem[] {
  const f = s.finance;
  const out: DebtItem[] = [];
  for (const l of f.loans) out.push({ id: l.id, kind: 'emprestimo', label: 'Empréstimo pessoal', total: Math.round(l.monthly * l.remaining), monthly: l.monthly, note: `${l.remaining}x restantes • ${(l.rate * 100).toFixed(1)}% a.m.` });
  for (const h of [f as typeof f, ...(f.banks ?? [])]) {
    for (const i of h.installments) out.push({ id: i.id, kind: 'parcela', label: i.desc, total: Math.round(i.monthly * i.remaining), monthly: i.monthly, note: `${i.remaining} parcelas no cartão` });
    for (const inv of h.invoices) if (inv.status === 'fechada' || inv.status === 'atrasada') {
      const rest = inv.amount - inv.paid;
      if (rest > 0.01 && inv.status === 'fechada') out.push({ id: inv.id, kind: 'fatura', label: 'Fatura fechada', total: Math.round(rest), monthly: Math.round(rest), note: 'vence dia 8' });
    }
  }
  for (const b of f.bills) if (!b.paid && b.overdueDays > 0) out.push({ id: b.id, kind: 'conta', label: b.name, total: Math.round(b.amount + b.fine), monthly: 0, note: `${b.overdueDays} dias de atraso • multa ${brl(b.fine)}`, late: true });
  return out;
}

export function debtSummary(s: GameState) {
  const items = debtList(s);
  const total = items.reduce((a, b) => a + b.total, 0);
  const monthly = items.reduce((a, b) => a + b.monthly, 0);
  const overdue = items.filter((i) => i.late);
  const income = s.job?.salary ?? 0;
  const ratio = income > 0 ? monthly / income : monthly > 0 ? 1 : 0;
  const level: 'ok' | 'atencao' | 'critico' = overdue.length > 0 || ratio > 0.5 ? 'critico' : ratio > 0.3 ? 'atencao' : 'ok';
  return { items, total, monthly, overdue, ratio, level };
}

/** Valor presente de um empréstimo (o que falta pagar sem os juros futuros). */
function loanPV(l: { monthly: number; remaining: number; rate: number }) {
  return l.rate > 0 ? (l.monthly * (1 - Math.pow(1 + l.rate, -l.remaining))) / l.rate : l.monthly * l.remaining;
}

export function renegotiateQuote(s: GameState, loanId: string, months: number) {
  const l = s.finance.loans.find((x) => x.id === loanId);
  if (!l) return null;
  const pv = loanPV(l);
  const rate = Math.max(loanRate(s), l.rate * 0.9) + 0.004;
  const monthly = Math.round(((pv * rate) / (1 - Math.pow(1 + rate, -months))) * 100) / 100;
  return { pv: Math.round(pv), rate, monthly, total: Math.round(monthly * months), oldTotal: Math.round(l.monthly * l.remaining) };
}

export function renegotiateLoan(s: GameState, loanId: string, months: number): PayResult {
  const L = ensureLifeUp(s);
  const l = s.finance.loans.find((x) => x.id === loanId);
  if (!l) return { ok: false, error: 'Empréstimo não encontrado.' };
  if (months < 3 || months > 60) return { ok: false, error: 'Prazo entre 3 e 60 meses.' };
  if (s.now - (L.reneg[loanId] ?? -1e15) < 90 * DAY) return { ok: false, error: 'Esse contrato já foi renegociado há menos de 90 dias.' };
  const q = renegotiateQuote(s, loanId, months)!;
  l.monthly = q.monthly;
  l.remaining = months;
  l.rate = q.rate;
  L.reneg[loanId] = s.now;
  s.finance.creditScore = clamp(s.finance.creditScore - 10, 0, 1000);
  return { ok: true };
}

/** Quanto custa quitar as contas atrasadas com acordo (multa e juros perdoados em 70%). */
export function settleQuote(s: GameState) {
  const late = s.finance.bills.filter((b) => !b.paid && b.overdueDays > 0);
  const principal = late.reduce((a, b) => a + b.amount, 0);
  const fines = late.reduce((a, b) => a + b.fine, 0);
  return { count: late.length, total: Math.round((principal + fines * 0.3) * 100) / 100, saved: Math.round(fines * 0.7 * 100) / 100 };
}

export function settleOverdue(s: GameState): PayResult {
  const q = settleQuote(s);
  if (!q.count) return { ok: false, error: 'Nenhuma conta atrasada.' };
  if (s.finance.balance < q.total) return { ok: false, error: `Saldo insuficiente. O acordo custa ${brl(q.total, true)}.` };
  for (const b of s.finance.bills.filter((x) => !x.paid && x.overdueDays > 0)) {
    b.fine = Math.round(b.fine * 0.3 * 100) / 100;
    payBill(s, b.id);
  }
  s.finance.creditScore = clamp(s.finance.creditScore + 20, 0, 1000);
  return { ok: true };
}

function debtAlerts(s: GameState, L: LifeUpState) {
  const today = startOfDay(s.now);
  const once = (id: string, title: string, body: string, kind: 'alerta' | 'perigo') => {
    if (L.alerts.includes(id)) return;
    L.alerts.push(id);
    notify(s, title, body, kind);
  };
  for (const l of s.finance.loans) {
    const days = Math.round((startOfDay(l.nextDue) - today) / DAY);
    if (days >= 0 && days <= 3) once(`l:${l.id}:${l.nextDue}`, 'Parcela do empréstimo chegando 💳', `${brl(l.monthly, true)} em ${days === 0 ? 'hoje' : `${days} dia${days > 1 ? 's' : ''}`}. Deixe saldo na conta.`, 'alerta');
  }
  for (const b of s.finance.bills) {
    if (b.paid) continue;
    const days = Math.round((startOfDay(b.due) - today) / DAY);
    if (days >= 0 && days <= 2 && s.finance.balance < b.amount) once(`b:${b.id}`, 'Conta vence e o saldo não cobre ⚠️', `${b.name}: ${brl(b.amount, true)} em ${days} dia(s). Saldo ${brl(s.finance.balance, true)}.`, 'perigo');
  }
  for (const inv of s.finance.invoices) {
    if (inv.status !== 'fechada') continue;
    const days = Math.round((startOfDay(inv.due) - today) / DAY);
    if (days >= 0 && days <= 3) once(`i:${inv.id}`, 'Fatura do cartão vencendo 💳', `${brl(inv.amount - inv.paid, true)} em ${days} dia(s). Pague para evitar o rotativo de 14% a.m.`, 'alerta');
  }
  if (L.alerts.length > 80) L.alerts = L.alerts.slice(-50);
}

// ---------------- 44. Eventos no trabalho ----------------

interface WorkEv { id: string; weight: number; when: (s: GameState) => boolean; make: (s: GameState) => { title: string; body: string; emoji: string; options: { label: string; action: string; hint?: string }[] } }

const nextGameIn = (s: GameState, days: number) => s.league.fixtures.find((f) => !f.played && (f.home === s.character.clubId || f.away === s.character.clubId) && f.kickoff > s.now && f.kickoff < s.now + days * DAY);
const colleague = (s: GameState) => s.people.filter((p) => p.role === 'colega').sort((a, b) => b.affinity - a.affinity)[0];

const WORK_EVENTS: WorkEv[] = [
  { id: 'reuniao', weight: 4, when: () => true, make: () => ({ title: 'Reunião de última hora 📋', emoji: '📋', body: 'O chefe puxou uma reunião no fim do expediente para fechar um prazo.', options: [{ label: 'Ficar e ajudar', action: 'wk:ficar', hint: 'Mais desempenho, mais estresse' }, { label: 'Sair no horário', action: 'wk:sair', hint: 'Sem pressão, mas o chefe repara' }] }) },
  { id: 'ajuda', weight: 4, when: (s) => !!colleague(s), make: (s) => ({ title: `${shortName(colleague(s)!)} pediu ajuda 🤝`, emoji: '🤝', body: 'Um colega está atolado numa tarefa e pediu uma força.', options: [{ label: 'Ajudar', action: 'wk:ajudar', hint: 'Amizade sobe, energia cai' }, { label: 'Dizer que está corrido', action: 'wk:recusar' }] }) },
  { id: 'vaquinha', weight: 3, when: (s) => !!colleague(s), make: (s) => ({ title: 'Vaquinha do escritório 🎂', emoji: '🎂', body: `Estão juntando dinheiro para o aniversário de ${shortName(colleague(s)!)}. Cota: R$ 30.`, options: [{ label: 'Participar (R$ 30)', action: 'wk:vaquinha' }, { label: 'Não desta vez', action: 'wk:recusar' }] }) },
  { id: 'plantao', weight: 3, when: (s) => !!nextGameIn(s, 4), make: () => ({ title: 'Cobrir plantão no dia do jogo 😬', emoji: '😬', body: 'Pediram para você cobrir um turno extra perto do jogo do seu time. Paga R$ 220.', options: [{ label: 'Aceitar (+R$ 220)', action: 'wk:plantao', hint: 'Dinheiro agora, humor lá embaixo' }, { label: 'Recusar', action: 'wk:recusar', hint: 'O jogo vem primeiro' }] }) },
  { id: 'treino', weight: 2, when: () => true, make: () => ({ title: 'Treinamento na empresa 🎓', emoji: '🎓', body: 'A empresa abriu vagas num workshop pago por ela.', options: [{ label: 'Participar', action: 'wk:treino', hint: 'Desempenho sobe, cansa' }, { label: 'Passar', action: 'wk:recusar' }] }) },
  { id: 'cliente', weight: 3, when: () => true, make: () => ({ title: 'Cliente difícil 😤', emoji: '😤', body: 'Um cliente está gritando por causa de um erro que nem foi seu.', options: [{ label: 'Manter a calma', action: 'wk:calma', hint: 'Estresse alto, boa reputação' }, { label: 'Passar para o chefe', action: 'wk:passar' }] }) },
  { id: 'boato', weight: 1, when: () => true, make: () => ({ title: 'Boato de corte de gastos 😰', emoji: '😰', body: 'Corre a notícia de que a empresa vai reduzir a equipe.', options: [{ label: 'Mostrar serviço', action: 'wk:mostrar', hint: 'Desempenho sobe, estresse também' }, { label: 'Ignorar o boato', action: 'wk:recusar' }] }) },
];

export function workEventsDaily(s: GameState) {
  if (!s.job || s.pendingEvents.length > 1) return;
  const L = ensureLifeUp(s);
  if (s.now - L.work.last < 4 * DAY) return;
  const wd = weekday(s.now);
  if (!s.job.days.includes(wd)) return;
  const r = R(s);
  if (!r.chance(0.16)) return;
  const pool = WORK_EVENTS.filter((e) => e.when(s));
  let x = r.next() * pool.reduce((a, e) => a + e.weight, 0);
  for (const e of pool) {
    x -= e.weight;
    if (x > 0) continue;
    L.work.last = s.now;
    const ev = e.make(s);
    s.pendingEvents.push({ id: `wke${s.now}${e.id}`, t: s.now, ...ev, data: { wk: e.id } });
    return;
  }
}

function wkLog(s: GameState, emoji: string, text: string) {
  const w = ensureLifeUp(s).work;
  w.log.unshift({ t: s.now, emoji, text });
  w.log.length = Math.min(w.log.length, 30);
  w.count += 1;
}

export function resolveLifeUpEvent(s: GameState, action: string): string | null {
  if (!action.startsWith('wk:')) return null;
  const j = s.job;
  const perf = (n: number) => { if (j) j.performance = clamp(j.performance + n); };
  const L = ensureLifeUp(s);
  switch (action) {
    case 'wk:ficar': perf(5); s.needs.stress = clamp(s.needs.stress + 8); s.needs.energy = clamp(s.needs.energy - 10); wkLog(s, '📋', 'Ficou para fechar o prazo (+desempenho).'); return 'O chefe percebeu o esforço. Desempenho +5, estresse +8.';
    case 'wk:sair': perf(-2); s.needs.stress = clamp(s.needs.stress - 3); wkLog(s, '🚪', 'Saiu no horário.'); return 'Você saiu na hora. O chefe fez cara feia (-2 de desempenho).';
    case 'wk:ajudar': { const c = colleague(s); if (c) { c.affinity = clamp(c.affinity + 8); c.lastContact = s.now; } perf(2); s.needs.energy = clamp(s.needs.energy - 6); wkLog(s, '🤝', `Ajudou ${c ? shortName(c) : 'um colega'}.`); return 'Você deu a mão ao colega. Amizade +8, desempenho +2.'; }
    case 'wk:vaquinha': { const res = charge(s, 30, 'lazer', 'Vaquinha do escritório'); if (!res.ok) return res.error!; const c = colleague(s); if (c) c.affinity = clamp(c.affinity + 4); s.needs.happiness = clamp(s.needs.happiness + 4); wkLog(s, '🎂', 'Entrou na vaquinha do escritório.'); return 'Parabéns cantado e bolo na copa. Todo mundo gostou.'; }
    case 'wk:plantao': { earn(s, 220, 'renda_extra', 'Plantão extra no dia do jogo'); s.needs.happiness = clamp(s.needs.happiness - 8); s.needs.energy = clamp(s.needs.energy - 15); wkLog(s, '😬', 'Cobriu plantão perto do jogo (+R$ 220).'); return 'R$ 220 na conta, mas a cabeça já está no jogo. Confira sua agenda!'; }
    case 'wk:treino': perf(6); s.needs.energy = clamp(s.needs.energy - 8); wkLog(s, '🎓', 'Fez workshop pago pela empresa.'); return 'Aprendeu bastante: desempenho +6.';
    case 'wk:calma': perf(4); s.needs.stress = clamp(s.needs.stress + 10); L.work.praise += 1; wkLog(s, '😤', 'Segurou a onda com cliente difícil.'); if (R(s).chance(0.4)) { earn(s, 150, 'salario', 'Bônus por bom atendimento'); return 'O cliente se acalmou e o chefe te deu R$ 150 de bônus.'; } return 'Você segurou a onda. Desempenho +4, estresse +10.';
    case 'wk:passar': perf(-3); s.needs.stress = clamp(s.needs.stress - 2); wkLog(s, '😤', 'Empurrou o cliente para o chefe.'); return 'O chefe resolveu, mas anotou: -3 de desempenho.';
    case 'wk:mostrar': perf(5); s.needs.stress = clamp(s.needs.stress + 6); wkLog(s, '😰', 'Mostrou serviço durante o boato.'); return 'Boa! Desempenho +5, estresse +6.';
    default: wkLog(s, '🙂', 'Recusou com educação.'); return 'Sem problemas, ficou tudo certo.';
  }
}

// ---------------- 46. Aniversários ----------------

export interface BirthdayRow { id: string; name: string; emoji: string; role: string; t: number; days: number; age: number; self: boolean; closeness: number }

export function upcomingBirthdays(s: GameState, within = 60): BirthdayRow[] {
  const today = startOfDay(s.now);
  const { y } = dateParts(s.now);
  const mine = { id: '', name: `${s.character.firstName} (você)`, birth: s.character.birth, emoji: '🎉', role: 'você', self: true, affinity: 100 };
  const all = [mine, ...s.people.filter((p) => p.role !== 'conhecido' && p.role !== 'rival').map((p) => ({ id: p.id, name: shortName(p), birth: p.birth, emoji: p.emoji, role: p.role as string, self: false, affinity: p.affinity }))];
  return all.map((x) => {
    const b = dateParts(x.birth);
    let t = mk(y, b.m, b.d);
    if (t < today) t = mk(y + 1, b.m, b.d);
    const age = new Date(t).getUTCFullYear() - new Date(x.birth).getUTCFullYear();
    return { id: x.id, name: x.name, emoji: x.emoji, role: x.role, t, days: Math.round((t - today) / DAY), age, self: x.self, closeness: x.affinity };
  }).filter((b) => b.days <= within).sort((a, b) => a.t - b.t);
}

function birthdayReminders(s: GameState, L: LifeUpState) {
  const { y } = dateParts(s.now);
  for (const b of upcomingBirthdays(s, 7)) {
    if (b.self) continue;
    for (const [n, label] of [[7, 'em uma semana'], [1, 'amanhã']] as const) {
      if (b.days !== n) continue;
      const id = `bd:${y}:${b.id}:${n}`;
      if (L.alerts.includes(id)) continue;
      L.alerts.push(id);
      notify(s, `🎂 Aniversário de ${b.name} ${label}`, `Faz ${b.age} anos em ${dateLabel(b.t)}. Que tal mandar um presente ou um Pix? (Social › Presentes)`, 'social');
    }
  }
}

const dateLabel = (t: number) => `${String(dateParts(t).d).padStart(2, '0')}/${String(dateParts(t).m).padStart(2, '0')}`;

// ---------------- 45. Rotina semanal ----------------

export interface RoutineBlock { id: string; kind: AgendaKind | 'sono'; title: string; from: number; to: number }

export function weekStart(t: number) { return startOfDay(t) - weekday(t) * DAY; }

export function weekRoutine(s: GameState, start: number) {
  const items = agenda(s, start, start + 7 * DAY).filter((i) => !i.allDay && i.kind !== 'hospedagem');
  const days = Array.from({ length: 7 }, (_, d) => {
    const day = start + d * DAY;
    const blocks: RoutineBlock[] = [];
    for (const i of items) {
      const from = Math.max(i.start, day);
      const to = Math.min(i.end, day + DAY);
      if (to > from) blocks.push({ id: `${i.id}:${d}`, kind: i.kind, title: i.title, from: (from - day) / HOUR, to: (to - day) / HOUR });
    }
    const hrs = (k: (b: RoutineBlock) => boolean) => blocks.filter(k).reduce((a, b) => a + (b.to - b.from), 0);
    const work = hrs((b) => b.kind === 'trabalho' || b.kind === 'hora-extra');
    const fut = hrs((b) => b.kind === 'jogo' || b.kind === 'jogo-ingresso' || b.kind === 'viagem');
    const other = hrs((b) => b.kind === 'compromisso' || b.kind === 'atividade' || b.kind === 'passeio' || b.kind === 'aluguel');
    return { day, blocks, work, fut, other, free: Math.max(0, 24 - 8 - work - fut - other), busy: work + fut + other };
  });
  const sum = (k: 'work' | 'fut' | 'other' | 'free') => Math.round(days.reduce((a, d) => a + d[k], 0) * 10) / 10;
  const heaviest = days.reduce((a, b) => (b.busy > a.busy ? b : a), days[0]);
  return { days, work: sum('work'), fut: sum('fut'), other: sum('other'), free: sum('free'), sleep: 56, heaviest, conflicts: items.filter((i) => i.conflict).length };
}

// ---------------- 49. Conquistas com recompensa ----------------

export const rewardOf = (a: AchievementDef) => Math.round((a.xp * 3) / 10) * 10;

export function payAchievementReward(s: GameState, a: AchievementDef) {
  const L = ensureLifeUp(s);
  if (L.rewards[a.id] !== undefined) return;
  const v = rewardOf(a);
  L.rewards[a.id] = v;
  earn(s, v, 'outros', `Recompensa: ${a.name}`);
  notify(s, `Recompensa: ${brl(v)} 🎁`, `Pela conquista "${a.name}". Já está na sua conta.`, 'dinheiro');
}

export function claimReward(s: GameState, id: string): PayResult {
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  if (!a || !s.achievements[id]) return { ok: false, error: 'Conquista ainda não liberada.' };
  if (ensureLifeUp(s).rewards[id] !== undefined) return { ok: false, error: 'Recompensa já resgatada.' };
  payAchievementReward(s, a);
  return { ok: true };
}

export function pendingRewards(s: GameState) {
  const L = ensureLifeUp(s);
  return ACHIEVEMENTS.filter((a) => s.achievements[a.id] && L.rewards[a.id] === undefined);
}

export function nextAchievements(s: GameState, n = 3) {
  return ACHIEVEMENTS.filter((a) => !s.achievements[a.id]).sort((a, b) => a.xp - b.xp).slice(0, n);
}

// ---------------- 50. Resumo do ano ----------------

function takeSnap(s: GameState, year: number) {
  const L = ensureLifeUp(s);
  L.snap = { year, net: Math.round(netWorth(s)), games: s.fan.gamesAttended, trips: s.fan.trips, stadiums: s.fan.stadiums.length, xp: s.fan.xp, friends: s.people.filter((p) => p.role === 'amigo').length, ach: Object.keys(s.achievements).length, rewards: Object.values(L.rewards).reduce((a, b) => a + b, 0), workEvents: L.work.count };
}

export function buildRecap(s: GameState, year: number): YearRecap | null {
  const L = ensureLifeUp(s);
  const sn = L.snap;
  if (!sn || sn.year !== year) return null;
  const cats: Record<string, number> = {};
  for (let m = 1; m <= 12; m++) for (const [c, v] of Object.entries(L.cat[`${year}-${String(m).padStart(2, '0')}`] ?? {})) cats[c] = (cats[c] ?? 0) + v;
  const yt = s.finance.yearTotals?.[String(year)];
  const startAt = mk(year, 1, 1);
  return {
    year,
    income: Math.round((yt?.salario ?? 0) + (yt?.extra ?? 0)),
    expense: Math.round(Object.values(cats).reduce((a, b) => a + b, 0)),
    topCats: Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c, v]) => [c, Math.round(v)]),
    netStart: sn.net,
    netEnd: Math.round(netWorth(s)),
    games: s.fan.gamesAttended - sn.games,
    trips: s.fan.trips - sn.trips,
    newStadiums: s.fan.stadiums.length - sn.stadiums,
    achievements: ACHIEVEMENTS.filter((a) => (s.achievements[a.id] ?? 0) >= startAt).map((a) => a.id),
    xp: s.fan.xp - sn.xp,
    friends: s.people.filter((p) => p.role === 'amigo').length - sn.friends,
    savedEnd: Math.round(s.finance.savings + (s.finance.goals ?? []).reduce((a, g) => a + g.saved, 0)),
    rewards: Object.values(L.rewards).reduce((a, b) => a + b, 0) - sn.rewards,
    workEvents: L.work.count - sn.workEvents,
  };
}

function yearCheck(s: GameState, L: LifeUpState) {
  const { y, m, d } = dateParts(s.now);
  if (!L.snap) { takeSnap(s, y); return; }
  if (L.snap.year < y && m === 1 && d >= 1) {
    const prev = L.snap.year;
    const rec = buildRecap(s, prev);
    if (rec) {
      L.recaps[String(prev)] = rec;
      notify(s, `Resumo de ${prev} pronto 📊`, `Você foi a ${rec.games} jogos, fez ${rec.trips} viagens e ${rec.netEnd >= rec.netStart ? 'aumentou' : 'reduziu'} o patrimônio. Veja em Perfil › Planejar › Resumo do ano.`, 'sucesso');
    }
    takeSnap(s, y);
  }
}

/** Resumo parcial do ano em andamento. */
export function recapNow(s: GameState) {
  const { y } = dateParts(s.now);
  ensureLifeUp(s);
  if (!s.lifeUp!.snap) takeSnap(s, y);
  return buildRecap(s, s.lifeUp!.snap!.year);
}

// ---------------- gancho diário ----------------

export function lifeUpDaily(s: GameState) {
  const L = ensureLifeUp(s);
  ensureMoney(s);
  // recompensa das conquistas novas cai no dia seguinte (as antigas ficam para resgatar à mão)
  for (const a of pendingRewards(s)) if (s.achievements[a.id] >= s.now - 3 * DAY) payAchievementReward(s, a);
  goalMilestones(s, L);
  debtAlerts(s, L);
  birthdayReminders(s, L);
  workEventsDaily(s);
  yearCheck(s, L);
  const keys = Object.keys(L.cat).sort();
  while (keys.length > 60) delete L.cat[keys.shift()!];
}

