import { BUSINESSES, COMPANIES, EDU_ORDER, JOBS, jobDef } from '../data/jobs';
import { charge, earn } from './finance';
import { DAY, HOUR, dayKey, fmtDate, holidayOn, startOfDay, weekday } from './time';
import type { GameState, Job, JobDef } from './types';
import { R, brl, clamp, notify, uid } from './util';

export const shiftHours = (j: Pick<Job, 'start' | 'end'>) => (j.end > j.start ? j.end - j.start : j.end + 24 - j.start);
export const hourlyRate = (j: Job) => j.salary / (j.days.length * shiftHours(j) * 4.33);

export function isOffDay(job: Job, day: number) {
  const k = dayKey(day);
  if (job.dayOffs.includes(k)) return 'folga';
  if (job.vacation && k >= job.vacation.from && k <= job.vacation.to) return 'ferias';
  const allWeekdays = job.days.length === 5 && job.days.every((d) => d >= 1 && d <= 5);
  if (allWeekdays && holidayOn(day)) return 'feriado';
  return null;
}

/** Janela de expediente do dia (se houver). */
export function shiftOn(job: Job, day: number): [number, number] | null {
  const d0 = startOfDay(day);
  if (!job.days.includes(weekday(d0))) return null;
  if (isOffDay(job, d0)) return null;
  const s0 = d0 + job.start * HOUR;
  return [s0, s0 + shiftHours(job) * HOUR];
}

export function shiftsBetween(job: Job, from: number, to: number): [number, number][] {
  const res: [number, number][] = [];
  for (let d = startOfDay(from) - DAY; d <= to; d += DAY) {
    const w = shiftOn(job, d);
    if (w && w[1] > from && w[0] < to) res.push(w);
  }
  return res;
}

export function overtimeWindow(s: GameState, day: number): [number, number] | null {
  if (!s.job) return null;
  const k = dayKey(day);
  const ot = s.job.overtime.find((o) => o.day === k);
  const shift = shiftOn(s.job, day);
  if (!ot || !shift) return null;
  return [shift[1], shift[1] + ot.hours * HOUR];
}

/** O expediente cobre o instante t? (inclui turno que vira a noite e hora extra) */
export function workWindowAt(s: GameState, t: number): { window: [number, number]; overtime: boolean } | null {
  if (!s.job) return null;
  for (const d of [startOfDay(t) - DAY, startOfDay(t)]) {
    const w = shiftOn(s.job, d);
    if (w && t >= w[0] && t < w[1]) return { window: w, overtime: false };
    const o = overtimeWindow(s, d);
    if (o && t >= o[0] && t < o[1]) return { window: o, overtime: true };
  }
  return null;
}

// ---------- Busca de emprego ----------

export function eduOk(s: GameState, def: JobDef) {
  return EDU_ORDER.indexOf(s.education.level) >= EDU_ORDER.indexOf(def.education);
}

export function refreshJobOffers(s: GameState) {
  const r = R(s);
  s.jobOffers = s.jobOffers.filter((o) => o.expires > s.now && o.status !== 'reprovado');
  const n = r.int(3, 5);
  for (let i = 0; i < n; i++) {
    const def = r.pick(JOBS);
    if (s.jobOffers.some((o) => o.defId === def.id)) continue;
    s.jobOffers.push({
      id: uid(s, 'vaga'),
      defId: def.id,
      company: r.pick(COMPANIES),
      salary: Math.round((def.salary * (0.9 + r.next() * 0.25)) / 50) * 50,
      expires: s.now + r.int(5, 12) * DAY,
      status: 'aberta',
    });
  }
}

export interface InterviewQuestion {
  q: string;
  options: { text: string; score: number }[];
}

export const INTERVIEW: InterviewQuestion[] = [
  { q: 'Por que você quer trabalhar conosco?', options: [{ text: 'Admiro a empresa e quero crescer aqui.', score: 3 }, { text: 'Preciso pagar as contas.', score: 1 }, { text: 'Ouvi dizer que vocês liberam em dia de jogo.', score: 0 }] },
  { q: 'Como você lida com pressão e prazos?', options: [{ text: 'Organizo prioridades e comunico riscos cedo.', score: 3 }, { text: 'Trabalho até tarde se precisar.', score: 2 }, { text: 'Fico nervoso, mas dou um jeito.', score: 1 }] },
  { q: 'Qual sua disponibilidade de horários?', options: [{ text: 'Total, inclusive fins de semana.', score: 3 }, { text: 'Horário comercial, com flexibilidade combinada.', score: 2 }, { text: 'Menos em dia de jogo do meu time.', score: 0 }] },
  { q: 'Conte um ponto a desenvolver.', options: [{ text: 'Estou estudando para melhorar minha organização.', score: 3 }, { text: 'Sou perfeccionista demais.', score: 1 }, { text: 'Não tenho pontos fracos.', score: 0 }] },
];

export function finishInterview(s: GameState, offerId: string, score: number) {
  const offer = s.jobOffers.find((o) => o.id === offerId);
  if (!offer) return { hired: false, msg: 'Vaga expirada.' };
  const def = jobDef(offer.defId);
  if (!eduOk(s, def)) {
    offer.status = 'reprovado';
    return { hired: false, msg: 'Você não tem a escolaridade exigida para a vaga.' };
  }
  const r = R(s);
  let p = 0.15 + score / 12 * 0.6;
  if (s.inventory.some((i) => i.itemId === 'roupas')) p += 0.08;
  if (s.character.personality === 'workaholic') p += 0.08;
  if (EDU_ORDER.indexOf(s.education.level) > EDU_ORDER.indexOf(def.education)) p += 0.08;
  if (s.needs.stress > 75) p -= 0.1;
  if (r.chance(clamp(p, 0.05, 0.95) as number)) {
    offer.status = 'contratado';
    hire(s, def, offer.company, offer.salary);
    return { hired: true, msg: `Parabéns! Você foi contratado como ${def.title} na ${offer.company}.` };
  }
  offer.status = 'reprovado';
  return { hired: false, msg: 'O recrutador agradeceu, mas escolheu outro candidato.' };
}

export function hire(s: GameState, def: JobDef, company: string, salary: number) {
  if (s.job) leaveJob(s, 'Trocou de emprego');
  s.job = {
    defId: def.id,
    company,
    title: def.title,
    salary,
    days: def.days,
    start: def.start,
    end: def.end,
    hiredAt: s.now,
    performance: 60,
    absences: [],
    lastRaiseAsk: s.now,
    dayOffs: [],
    overtime: [],
    workedToday: 0,
    absentToday: 0,
  };
  s.finance.cardLimit = Math.max(s.finance.cardLimit, Math.round(salary * 1.2 / 100) * 100);
  notify(s, 'Novo emprego! 💼', `${def.title} na ${company}. Salário de ${brl(salary)}.`, 'trabalho');
}

export function leaveJob(s: GameState, reason: string) {
  if (!s.job) return;
  s.jobHistory.unshift({ title: s.job.title, company: s.job.company, from: s.job.hiredAt, to: s.now, reason });
  s.job = null;
}

export function quitJob(s: GameState) {
  leaveJob(s, 'Pediu demissão');
  s.needs.stress = clamp(s.needs.stress - 15);
  notify(s, 'Você pediu demissão', 'Agora está desempregado. Procure vagas na aba Trabalho.', 'trabalho');
}

export function fire(s: GameState, reason: string) {
  if (!s.job) return;
  const company = s.job.company;
  leaveJob(s, reason);
  s.needs.happiness = clamp(s.needs.happiness - 20);
  s.needs.stress = clamp(s.needs.stress + 20);
  notify(s, 'Você foi demitido 😞', `${company}: ${reason}. Sem salário, viagens e ingressos podem ficar comprometidos.`, 'perigo');
}

export function askRaise(s: GameState) {
  const j = s.job;
  if (!j) return { ok: false, msg: 'Você está desempregado.' };
  if (s.now - j.lastRaiseAsk < 90 * DAY) return { ok: false, msg: 'Espere ao menos 3 meses entre pedidos de aumento.' };
  j.lastRaiseAsk = s.now;
  const r = R(s);
  if (r.chance(j.performance / 125)) {
    const pct = r.int(6, 15);
    j.salary = Math.round((j.salary * (1 + pct / 100)) / 10) * 10;
    s.needs.happiness = clamp(s.needs.happiness + 10);
    return { ok: true, msg: `Aumento aprovado: +${pct}%. Novo salário: ${brl(j.salary)}.` };
  }
  j.performance = clamp(j.performance - 3);
  s.needs.stress = clamp(s.needs.stress + 5);
  return { ok: false, msg: 'Pedido negado. Melhore seu desempenho e tente depois.' };
}

export function requestDayOff(s: GameState, day: number) {
  const j = s.job;
  if (!j) return { ok: false, msg: 'Você está desempregado.' };
  const k = dayKey(day);
  if (j.dayOffs.includes(k)) return { ok: true, msg: 'Folga já aprovada.' };
  if (!shiftOn(j, day)) return { ok: true, msg: 'Você não trabalha nesse dia.' };
  const advance = Math.round((startOfDay(day) - startOfDay(s.now)) / DAY);
  if (advance < 0) return { ok: false, msg: 'Data no passado.' };
  const recent = j.dayOffs.filter((d) => d >= dayKey(s.now - 30 * DAY)).length;
  const r = R(s);
  const p = 0.3 + j.performance / 220 + Math.min(advance, 14) * 0.025 - recent * 0.12;
  if (r.chance(clamp(p, 0.05, 0.92))) {
    j.dayOffs.push(k);
    return { ok: true, msg: `Folga aprovada para ${fmtDate(day)}!` };
  }
  j.performance = clamp(j.performance - 1);
  return { ok: false, msg: `Seu chefe negou a folga de ${fmtDate(day)}.` };
}

export function scheduleOvertime(s: GameState, day: number, hours: number) {
  const j = s.job;
  if (!j) return { ok: false, msg: 'Você está desempregado.' };
  if (!jobDef(j.defId).overtime) return { ok: false, msg: 'Seu cargo não permite hora extra.' };
  const shift = shiftOn(j, day);
  if (!shift) return { ok: false, msg: 'Não há expediente nesse dia.' };
  if (shift[1] + hours * HOUR <= s.now) return { ok: false, msg: 'Horário já passou.' };
  const k = dayKey(day);
  j.overtime = j.overtime.filter((o) => o.day !== k);
  j.overtime.push({ day: k, hours });
  return { ok: true, msg: `Hora extra agendada: ${hours}h após o expediente de ${fmtDate(day)} (pagamento 50% maior).` };
}

export function requestVacation(s: GameState, from: number, days: number) {
  const j = s.job;
  if (!j) return { ok: false, msg: 'Você está desempregado.' };
  if (s.now - j.hiredAt < 180 * DAY) return { ok: false, msg: 'Férias liberadas após 6 meses de empresa.' };
  if ((s.counters['ferias-' + j.hiredAt] ?? 0) >= 30) return { ok: false, msg: 'Você já usou os 30 dias de férias deste período.' };
  if (startOfDay(from) - startOfDay(s.now) < 7 * DAY) return { ok: false, msg: 'Peça férias com pelo menos 7 dias de antecedência.' };
  j.vacation = { from: dayKey(from), to: dayKey(from + (days - 1) * DAY) };
  s.counters['ferias-' + j.hiredAt] = (s.counters['ferias-' + j.hiredAt] ?? 0) + days;
  return { ok: true, msg: `Férias aprovadas de ${fmtDate(from)} a ${fmtDate(from + (days - 1) * DAY)}.` };
}

/** Avaliação diária: faltas, demissão e promoção. */
export function workDaily(s: GameState, yesterday: number) {
  const j = s.job;
  if (!j) return;
  const shift = shiftOn(j, yesterday);
  if (shift) {
    if (j.absentToday >= 2) {
      j.absences.push(yesterday);
      j.performance = clamp(j.performance - 14);
      notify(s, 'Falta no trabalho', `Você faltou ao expediente de ${fmtDate(yesterday)}. Desempenho caiu.`, 'trabalho');
    } else if (j.workedToday > 0) {
      j.performance = clamp(j.performance + (s.needs.energy > 40 ? 0.6 : 0.2));
    }
  }
  j.workedToday = 0;
  j.absentToday = 0;
  j.absences = j.absences.filter((t) => s.now - t < 30 * DAY);
  if (j.absences.length >= 3) return fire(s, 'Excesso de faltas (3 em 30 dias)');
  if (j.performance < 15) return fire(s, 'Desempenho abaixo do esperado');
  const def = jobDef(j.defId);
  const months = (s.now - j.hiredAt) / (30 * DAY);
  if (def.promotesTo && months >= 6 && j.performance >= 85 && R(s).chance(0.02)) {
    const next = jobDef(def.promotesTo);
    j.defId = next.id;
    j.title = next.title;
    j.salary = Math.max(Math.round(j.salary * 1.2), next.salary);
    j.days = next.days;
    j.start = next.start;
    j.end = next.end;
    j.performance = 65;
    s.needs.happiness = clamp(s.needs.happiness + 15);
    notify(s, 'Promoção! 🎉', `Você foi promovido a ${next.title}. Novo salário: ${brl(j.salary)}. Atenção: o horário mudou.`, 'trabalho');
  }
}

// ---------- Negócio próprio ----------

export function openBusiness(s: GameState, kind: string) {
  const def = BUSINESSES.find((b) => b.kind === kind)!;
  if (s.business) return { ok: false, msg: 'Você já tem um negócio.' };
  const res = charge(s, def.cost, 'negocio', `Abertura: ${def.name}`);
  if (!res.ok) return { ok: false, msg: res.error! };
  s.business = { kind, name: def.name, invested: def.cost, level: 1, management: 60, openedAt: s.now, lastProfit: 0 };
  return { ok: true, msg: `${def.name} inaugurado! Dedique horas de gestão para ele dar lucro.` };
}

export function businessMonthly(s: GameState) {
  const b = s.business;
  if (!b) return;
  const def = BUSINESSES.find((x) => x.kind === b.kind)!;
  const r = R(s);
  const profit = Math.round(def.baseProfit * b.level * (b.management / 70) * r.normal(1, 0.35) - def.baseProfit * 0.35);
  b.lastProfit = profit;
  b.management = clamp(b.management - 18);
  if (profit >= 0) earn(s, profit, 'negocio', `Lucro mensal — ${b.name}`);
  else {
    s.finance.balance += profit;
    s.finance.transactions.unshift({ id: uid(s, 't'), t: s.now, amount: profit, category: 'negocio', desc: `Prejuízo mensal — ${b.name}`, method: 'saldo' });
  }
  notify(s, profit >= 0 ? 'Negócio deu lucro' : 'Negócio deu prejuízo', `${b.name}: ${brl(profit)} no mês.`, profit >= 0 ? 'dinheiro' : 'alerta');
}

export function sellBusiness(s: GameState) {
  const b = s.business;
  if (!b) return;
  const value = Math.round(b.invested * 0.6 * (b.management / 70));
  earn(s, value, 'negocio', `Venda do negócio — ${b.name}`);
  s.business = null;
  return value;
}
