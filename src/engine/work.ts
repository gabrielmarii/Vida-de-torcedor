import { BUSINESSES, COMPANIES, EDU_NAMES, EDU_ORDER, JOBS, jobDef } from '../data/jobs';
import { charge, earn } from './finance';
import { clubById } from '../data/clubs';
import { DAY, HOUR, dateParts, dayKey, fmtDate, fmtDateTime, holidayOn, startOfDay, weekday } from './time';
import type { Fixture, GameState, Job, JobDef, WorkMode } from './types';
import { R, brl, clamp, notify, uid } from './util';

export const shiftHours = (j: Pick<Job, 'start' | 'end'>) => (j.end > j.start ? j.end - j.start : j.end + 24 - j.start);
/** Meta mensal de horas no home office / híbrido (jornada reduzida: ~5h por dia útil). */
export const FLEX_QUOTA = 110;
export const modeOf = (j: Pick<Job, 'mode'>): WorkMode => j.mode ?? 'presencial';
export const isFlex = (j: Pick<Job, 'mode'>) => modeOf(j) !== 'presencial';
export const isRemote = (j: Pick<Job, 'mode'>) => modeOf(j) === 'remoto';
/** Carga mensal em horas (meta do flex ou escala fixa). */
export const monthlyHours = (j: Job) => (isFlex(j) ? FLEX_QUOTA : Math.round(j.days.length * shiftHours(j) * 4.33));
export const hourlyRate = (j: Job) => (isFlex(j) ? j.salary / FLEX_QUOTA : j.salary / (Math.max(1, j.days.length) * shiftHours(j) * 4.33));

/** Dias/horário da escala conforme o modelo: remoto sem dias fixos; híbrido só 2 dias no escritório. */
export function applySchedule(j: Job, def: JobDef) {
  j.start = def.start;
  j.end = def.end;
  if (modeOf(j) === 'remoto') j.days = [];
  else if (modeOf(j) === 'hibrido') {
    const office = def.days.filter((d) => d === 2 || d === 4);
    j.days = office.length === 2 ? office : def.days.slice(0, 2);
  } else j.days = [...def.days];
}
/** Valor de um dia de trabalho (usado em feriado, férias, folga compensada e descontos). */
export const dayPay = (j: Job) => hourlyRate(j) * shiftHours(j);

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
export function workWindowAt(s: GameState, t: number): { window: [number, number]; overtime: boolean; bank: boolean } | null {
  if (!s.job) return null;
  for (const d of [startOfDay(t) - DAY, startOfDay(t)]) {
    const w = shiftOn(s.job, d);
    if (w && t >= w[0] && t < w[1]) return { window: w, overtime: false, bank: false };
    const o = overtimeWindow(s, d);
    if (o && t >= o[0] && t < o[1]) return { window: o, overtime: true, bank: !!s.job.overtime.find((x) => x.day === dayKey(d))?.bank };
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
    mode: def.defaultMode ?? 'presencial',
    level: 0,
    roleSince: s.now,
    lastReview: s.now,
    lastAdjust: s.now,
    raises: [],
    sched: 2,
    performance: 60,
    absences: [],
    lastRaiseAsk: s.now,
    dayOffs: [],
    overtime: [],
    workedToday: 0,
    absentToday: 0,
  };
  applySchedule(s.job, def);
  s.finance.cardLimit = Math.max(s.finance.cardLimit, Math.round(salary * 1.2 / 100) * 100);
  const how = s.job.mode === 'remoto' ? ' Home office: cumpra a meta mensal de horas onde e quando quiser.' : s.job.mode === 'hibrido' ? ' Híbrido: 2 dias no escritório e o resto da meta de horas você faz de onde quiser.' : '';
  notify(s, 'Novo emprego! 💼', `${def.title} na ${company}. Salário de ${brl(salary)}.${how}`, 'trabalho');
}

export function leaveJob(s: GameState, reason: string) {
  if (!s.job) return;
  const bank = s.job.hourBank ?? 0;
  if (bank >= 0.25) earn(s, Math.round(bank * hourlyRate(s.job) * 1.5 * 100) / 100, 'salario', `Banco de horas pago na saída (${fmtHours(bank)})`);
  s.jobHistory.unshift({ title: s.job.title, company: s.job.company, from: s.job.hiredAt, to: s.now, reason });
  s.job = null;
}

export function quitJob(s: GameState) {
  leaveJob(s, 'Pediu demissão');
  s.needs.stress = clamp(s.needs.stress - 15);
  notify(s, 'Você pediu demissão', 'Agora está desempregado. Procure vagas na aba Trabalho.', 'trabalho');
}

/** Rescisão sem justa causa: aviso prévio (1 salário) + FGTS do período com multa de 40% (valores simplificados). */
export function severance(j: Job, now: number) {
  const months = Math.max(0, (now - j.hiredAt) / (30 * DAY));
  const fgts = j.salary * 0.08 * months;
  return { notice: j.salary, fgts: Math.round(fgts), fine: Math.round(fgts * 0.4), total: Math.round(j.salary + fgts * 1.4) };
}

export function fire(s: GameState, reason: string, justCause = true) {
  if (!s.job) return;
  const company = s.job.company;
  const sev = justCause ? null : severance(s.job, s.now);
  leaveJob(s, reason);
  if (sev && sev.total > 0) earn(s, sev.total, 'salario', `Rescisão — ${company}`);
  s.needs.happiness = clamp(s.needs.happiness - 20);
  s.needs.stress = clamp(s.needs.stress + 20);
  const extra = sev ? ` Rescisão sem justa causa: ${brl(sev.total)} (aviso prévio + FGTS e multa de 40%).` : ' Demissão por justa causa: sem aviso prévio nem multa do FGTS.';
  notify(s, 'Você foi demitido 😞', `${company}: ${reason}.${extra}`, 'perigo');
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
  const need = shiftHours(j);
  if ((j.hourBank ?? 0) >= need) {
    j.hourBank = (j.hourBank ?? 0) - need;
    j.dayOffs.push(k);
    j.paidOffs = [...(j.paidOffs ?? []), k];
    return { ok: true, msg: `Folga de ${fmtDate(day)} aprovada usando ${need}h do banco de horas (dia pago). Saldo: ${fmtHours(j.hourBank)}.` };
  }
  const recent = j.dayOffs.filter((d) => d >= dayKey(s.now - 30 * DAY)).length;
  const r = R(s);
  const p = 0.3 + j.performance / 220 + Math.min(advance, 14) * 0.025 - recent * 0.12;
  if (r.chance(clamp(p, 0.05, 0.92))) {
    j.dayOffs.push(k);
    return { ok: true, msg: `Folga aprovada para ${fmtDate(day)}! Sem banco de horas, o dia não é pago.` };
  }
  j.performance = clamp(j.performance - 1);
  return { ok: false, msg: `Seu chefe negou a folga de ${fmtDate(day)}.` };
}

export function scheduleOvertime(s: GameState, day: number, hours: number, bank = false) {
  const j = s.job;
  if (!j) return { ok: false, msg: 'Você está desempregado.' };
  if (!jobDef(j.defId).overtime) return { ok: false, msg: 'Seu cargo não permite hora extra.' };
  const shift = shiftOn(j, day);
  if (!shift) return { ok: false, msg: 'Não há expediente nesse dia.' };
  if (shift[1] + hours * HOUR <= s.now) return { ok: false, msg: 'Horário já passou.' };
  const k = dayKey(day);
  j.overtime = j.overtime.filter((o) => o.day !== k);
  j.overtime.push(bank ? { day: k, hours, bank } : { day: k, hours });
  return { ok: true, msg: bank ? `Hora extra agendada: ${hours}h após o expediente de ${fmtDate(day)}, indo para o banco de horas.` : `Hora extra agendada: ${hours}h após o expediente de ${fmtDate(day)} (pagamento 50% maior).` };
}

/** Período aquisitivo: 30 dias por ano de empresa (o 1º período mantém a chave antiga dos saves). */
export function vacationKey(j: Job, now: number) {
  const period = Math.max(0, Math.floor((now - j.hiredAt) / (365 * DAY)));
  return 'ferias-' + j.hiredAt + (period ? '-' + period : '');
}
export const vacationLeft = (s: GameState) => (s.job ? Math.max(0, 30 - (s.counters[vacationKey(s.job, s.now)] ?? 0)) : 0);

export function requestVacation(s: GameState, from: number, days: number) {
  const j = s.job;
  if (!j) return { ok: false, msg: 'Você está desempregado.' };
  if (s.now - j.hiredAt < 180 * DAY) return { ok: false, msg: 'Férias liberadas após 6 meses de empresa.' };
  const key = vacationKey(j, s.now);
  const used = s.counters[key] ?? 0;
  if (used + days > 30) return { ok: false, msg: used >= 30 ? 'Você já usou os 30 dias de férias deste período.' : `Restam só ${30 - used} dias de férias neste período.` };
  if (startOfDay(from) - startOfDay(s.now) < 7 * DAY) return { ok: false, msg: 'Peça férias com pelo menos 7 dias de antecedência.' };
  if (j.vacation && j.vacation.to >= dayKey(s.now)) return { ok: false, msg: 'Você já tem férias marcadas. Aproveite essas primeiro.' };
  j.vacation = { from: dayKey(from), to: dayKey(from + (days - 1) * DAY) };
  s.counters[key] = used + days;
  const third = Math.round((j.salary / 30) * days / 3);
  earn(s, third, 'salario', `1/3 de férias (${days} dias)`);
  return { ok: true, msg: `Férias aprovadas de ${fmtDate(from)} a ${fmtDate(from + (days - 1) * DAY)}. Os dias são pagos e o 1/3 de férias (${brl(third)}) já caiu na conta.` };
}

export const fmtHours = (h: number) => {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
};

/** Falta justificada: consulta marcada no horário do expediente ou saúde muito baixa (atestado). */
function justified(s: GameState, shift: [number, number]) {
  if (s.needs.health < 35) return 'atestado médico (saúde debilitada)';
  const c = s.commitments.find((x) => x.kind === 'consulta' && x.start < shift[1] && x.end > shift[0]);
  return c ? `atestado da consulta (${c.title})` : null;
}

/** Avaliação diária: faltas, atrasos, dias pagos sem trabalho, 13º, demissão e promoção. */
export function workDaily(s: GameState, yesterday: number) {
  const j = s.job;
  if (!j) return;
  const shift = shiftOn(j, yesterday);
  const pay = dayPay(j);
  if (shift) {
    const half = shiftHours(j) / 2;
    if (j.absentToday >= 2 && j.workedToday < half) {
      const why = justified(s, shift);
      if (why) {
        s.finance.pendingSalary += Math.max(0, pay - hourlyRate(j) * j.workedToday);
        notify(s, 'Falta justificada', `Você não foi trabalhar em ${fmtDate(yesterday)}, mas apresentou ${why}. Dia abonado.`, 'trabalho');
      } else {
        j.absences.push(yesterday);
        j.absences = j.absences.filter((t) => s.now - t < 30 * DAY);
        j.performance = clamp(j.performance - 14);
        // falta injustificada também desconta o descanso semanal remunerado (DSR)
        const dsr = Math.min(s.finance.pendingSalary, pay);
        s.finance.pendingSalary -= dsr;
        const warn = j.absences.length === 2 ? ' ⚠️ Advertência: mais uma falta em 30 dias e você é demitido por justa causa.' : '';
        notify(s, 'Falta no trabalho', `Você faltou ao expediente de ${fmtDate(yesterday)}. Desempenho caiu e ${brl(dsr)} de DSR será descontado.${warn}`, j.absences.length >= 2 ? 'perigo' : 'trabalho');
      }
    } else if (j.absentToday >= 0.5 && j.workedToday > 0) {
      j.performance = clamp(j.performance - 3);
      notify(s, 'Atraso no trabalho', `Você perdeu ${fmtHours(j.absentToday)} do expediente de ${fmtDate(yesterday)}. O chefe notou (desempenho −3).`, 'trabalho');
    } else if (j.workedToday > 0) {
      j.performance = clamp(j.performance + (s.needs.energy > 40 ? 0.6 : 0.2));
    }
  } else if (j.days.includes(weekday(startOfDay(yesterday)))) {
    // dia de escala sem expediente: feriado, férias e folga compensada são pagos
    const off = isOffDay(j, yesterday);
    const k = dayKey(yesterday);
    if (!isFlex(j) && (off === 'feriado' || off === 'ferias' || (off === 'folga' && (j.paidOffs ?? []).includes(k)))) s.finance.pendingSalary += pay;
    else if (isFlex(j) && off === 'folga' && (j.paidOffs ?? []).includes(k)) s.finance.pendingSalary += pay;
  }
  j.overtime = j.overtime.filter((o) => o.day >= dayKey(s.now - 7 * DAY));
  j.workedToday = 0;
  j.absentToday = 0;
  j.absences = j.absences.filter((t) => s.now - t < 30 * DAY);
  thirteenth(s);
  if (j.absences.length >= 3) return fire(s, 'Excesso de faltas (3 em 30 dias)');
  if (j.performance < 15) return fire(s, 'Desempenho abaixo do esperado', false);
}

/** 13º salário: 1ª parcela em 30/11, 2ª em 20/12, proporcional aos meses trabalhados no ano. */
export function thirteenth(s: GameState) {
  const j = s.job;
  if (!j) return;
  const { y, m, d } = dateParts(s.now);
  if (!((m === 11 && d === 30) || (m === 12 && d === 20))) return;
  const start = Math.max(j.hiredAt, Date.UTC(y, 0, 1));
  const months = clamp(Math.round((s.now - start) / (30.4 * DAY)), 0, 12);
  if (months < 1) return;
  const total = Math.round((j.salary * months) / 12);
  const k1 = `decimo-${y}-1`;
  const k2 = `decimo-${y}-2`;
  if (m === 11 && !s.counters[k1]) {
    const v = Math.round(total / 2);
    s.counters[k1] = v;
    earn(s, v, 'salario', `13º salário — 1ª parcela (${months}/12)`);
    notify(s, '13º salário! 🎁', `1ª parcela de ${brl(v)} na conta. A 2ª sai em 20/12.`, 'dinheiro');
  } else if (m === 12 && !s.counters[k2]) {
    const v = Math.max(0, total - (s.counters[k1] ?? 0));
    s.counters[k2] = v || 1;
    if (v > 0) {
      earn(s, v, 'salario', `13º salário — ${s.counters[k1] ? '2ª parcela' : 'parcela única'} (${months}/12)`);
      notify(s, '13º salário! 🎄', `${brl(v)} caiu na conta. Bom para as viagens de fim de ano.`, 'dinheiro');
    }
  }
}

// ---------- Carreira ----------

export interface CareerCheck { label: string; ok: boolean; detail: string }
export interface CareerInfo { next: JobDef; checks: CareerCheck[]; ready: boolean; chance: number; ladder: JobDef[]; canAsk: boolean; askIn: number }

const PROMO_MONTHS = 6;
const PROMO_PERF = 75;
const PROMO_COOLDOWN = 60 * DAY;

/** Próximo degrau da carreira e o que falta para chegar lá. */
export function careerInfo(s: GameState): CareerInfo | null {
  const j = s.job;
  if (!j) return null;
  const def = jobDef(j.defId);
  if (!def.promotesTo) return null;
  const next = jobDef(def.promotesTo);
  const ladder: JobDef[] = [];
  for (let x: JobDef | undefined = next; x && ladder.length < 5; x = x.promotesTo ? jobDef(x.promotesTo) : undefined) ladder.push(x);
  const months = (s.now - (j.roleSince ?? j.hiredAt)) / (30 * DAY);
  const checks: CareerCheck[] = [
    { label: 'Tempo de casa', ok: months >= PROMO_MONTHS, detail: `${Math.floor(months)}/${PROMO_MONTHS} meses` },
    { label: 'Desempenho', ok: j.performance >= PROMO_PERF, detail: `${Math.round(j.performance)}/${PROMO_PERF}` },
    { label: 'Escolaridade', ok: eduOk(s, next), detail: `exige ${EDU_NAMES[next.education]}` },
    { label: 'Faltas no mês', ok: j.absences.length === 0, detail: `${j.absences.length} falta(s) nos últimos 30 dias` },
  ];
  const ready = checks.every((c) => c.ok);
  const askIn = Math.max(0, Math.ceil(((j.lastPromoAsk ?? 0) + PROMO_COOLDOWN - s.now) / DAY));
  return { next, checks, ready, chance: ready ? clamp((j.performance - 50) / 50, 0.2, 0.9) : 0, ladder, canAsk: askIn === 0, askIn };
}

export function promote(s: GameState) {
  const j = s.job;
  if (!j) return;
  const def = jobDef(j.defId);
  if (!def.promotesTo) return;
  const next = jobDef(def.promotesTo);
  const oldHours = `${j.start}h–${j.end}h`;
  s.jobHistory.unshift({ title: j.title, company: j.company, from: j.hiredAt, to: s.now, reason: `Promovido a ${next.title}` });
  j.defId = next.id;
  j.title = next.title;
  const oldPay = j.salary;
  j.salary = Math.max(Math.round((j.salary * 1.2) / 10) * 10, next.salary);
  if (!(next.modes ?? ['presencial']).includes(modeOf(j))) j.mode = next.defaultMode ?? 'presencial';
  applySchedule(j, next);
  j.performance = 65;
  j.level = 0;
  j.roleSince = s.now;
  j.lastReview = s.now;
  (j.raises ??= []).unshift({ t: s.now, kind: 'promocao', from: oldPay, to: j.salary, note: `Promovido a ${next.title}` });
  s.needs.happiness = clamp(s.needs.happiness + 15);
  const changed = oldHours !== `${j.start}h–${j.end}h` ? ' Atenção: o horário mudou.' : '';
  notify(s, 'Promoção! 🎉', `Você foi promovido a ${next.title}. Novo salário: ${brl(j.salary)}.${changed}`, 'trabalho');
}

export function askPromotion(s: GameState) {
  const j = s.job;
  const c = careerInfo(s);
  if (!j || !c) return { ok: false, msg: 'Seu cargo atual não tem promoção prevista. Procure vagas melhores.' };
  if (!c.canAsk) return { ok: false, msg: `Espere ${c.askIn} dia(s) para conversar de novo sobre promoção.` };
  const miss = c.checks.filter((x) => !x.ok);
  if (miss.length) return { ok: false, msg: `Ainda falta: ${miss.map((x) => `${x.label.toLowerCase()} (${x.detail})`).join(', ')}.` };
  j.lastPromoAsk = s.now;
  if (R(s).chance(c.chance)) {
    promote(s);
    return { ok: true, msg: `Promoção aprovada! Agora você é ${j.title}, com salário de ${brl(j.salary)}.` };
  }
  s.needs.stress = clamp(s.needs.stress + 5);
  return { ok: false, msg: 'O chefe gostou da conversa, mas pediu para esperar a próxima avaliação (60 dias).' };
}

// ---------- Jogos x expediente ----------

export interface MatchClash { fixture: Fixture; label: string; shiftDay: number; hasTicket: boolean; off: 'folga' | 'ferias' | null; bankEnough: boolean }

/** Jogos do seu time nos próximos dias que batem com o expediente (inclui deslocamento). */
export function matchClashes(s: GameState, days = 21): MatchClash[] {
  const j = s.job;
  if (!j) return [];
  const my = s.character.clubId;
  const res: MatchClash[] = [];
  for (const f of s.league.fixtures) {
    if (f.played || (f.home !== my && f.away !== my) || f.kickoff < s.now || f.kickoff - s.now > days * DAY) continue;
    for (const d of [startOfDay(f.kickoff), startOfDay(f.kickoff) - DAY]) {
      if (!j.days.includes(weekday(d))) continue;
      const s0 = d + j.start * HOUR;
      const s1 = s0 + shiftHours(j) * HOUR;
      if (!(s0 < f.kickoff + 3 * HOUR && f.kickoff - 4 * HOUR < s1)) continue;
      const off = isOffDay(j, d);
      if (off === 'feriado') continue;
      res.push({
        fixture: f,
        label: `${clubById(f.home).name} x ${clubById(f.away).name} • ${fmtDateTime(f.kickoff)}`,
        shiftDay: d,
        hasTicket: s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido'),
        off: off === 'folga' || off === 'ferias' ? off : null,
        bankEnough: (j.hourBank ?? 0) >= shiftHours(j),
      });
      break;
    }
  }
  return res.sort((a, b) => a.fixture.kickoff - b.fixture.kickoff);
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
