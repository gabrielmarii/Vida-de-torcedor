// Trabalho flexível (home office / híbrido), meta mensal de horas,
// avaliações automáticas (aumento, nível, promoção) e comemorações.

import { jobDef } from '../data/jobs';
import { charge } from './finance';
import { isFamilyRole } from './people';
import { DAY, HOUR, dateParts, dayKey, holidayOn, startOfDay, weekday } from './time';
import type { GameState, Job, WorkMode } from './types';
import { brl, clamp, notify, uid } from './util';
import { FLEX_QUOTA, applySchedule, careerInfo, fire, fmtHours, isFlex, modeOf, promote, shiftHours, shiftsBetween } from './work';

export const LEVELS = ['Júnior', 'Pleno', 'Sênior', 'Especialista'];
export const levelName = (j: Pick<Job, 'level'>) => LEVELS[Math.min(3, j.level ?? 0)];
export const REVIEW_DAYS = 60;
const p2 = (n: number) => String(n).padStart(2, '0');
export const monthKey = (t: number) => {
  const { y, m } = dateParts(t);
  return `${y}-${p2(m)}`;
};
const monthLen = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

// ---------- Migração de saves e jornada reduzida ----------

/** Saves antigos: jornada reduzida, modelo de trabalho, nível e avaliações. */
export function ensureWorkJob(s: GameState) {
  const j = s.job;
  if (!j || j.sched === 2) return;
  const def = jobDef(j.defId);
  const before = `${j.days.length} dias • ${shiftHours(j)}h`;
  j.mode ??= def.defaultMode ?? 'presencial';
  j.level ??= 0;
  j.roleSince ??= j.hiredAt;
  j.lastReview ??= s.now;
  j.lastAdjust ??= Math.max(j.hiredAt, s.now - 180 * DAY);
  j.raises ??= [];
  applySchedule(j, def);
  j.sched = 2;
  const now = isFlex(j) ? `meta de ${FLEX_QUOTA}h por mês, no horário que você quiser` : `${j.days.length} dias • ${shiftHours(j)}h`;
  notify(s, 'Jornada reduzida! 🕒', `Sua carga horária caiu (${before} → ${now}) e o salário continua ${brl(j.salary)}. ${isFlex(j) ? `Você pode trabalhar de casa ou de qualquer lugar (${modeLabel(j.mode!)}).` : ''}`, 'trabalho');
}

export const modeLabel = (m: WorkMode) => (m === 'remoto' ? 'home office' : m === 'hibrido' ? 'híbrido' : 'presencial');

// ---------- Meta mensal ----------

export interface QuotaView {
  key: string;
  target: number;
  done: number;
  credit: number;
  total: number;
  pct: number;
  daysLeft: number;
  perDay: number; // horas por dia restante para bater a meta
  expectedPct: number;
  behind: boolean;
}

/** Meta do mês (reduz com férias e entrada no meio do mês). */
export function targetHours(j: Job, y: number, m: number): number {
  const len = monthLen(y, m);
  let f = 1;
  if (j.vacation) {
    let vac = 0;
    for (let d = 1; d <= len; d++) {
      const k = `${y}-${p2(m)}-${p2(d)}`;
      if (k >= j.vacation.from && k <= j.vacation.to) vac++;
    }
    f -= vac / len;
  }
  const h = dateParts(j.hiredAt);
  if (h.y === y && h.m === m) f -= (h.d - 1) / len;
  return Math.max(0, Math.round(FLEX_QUOTA * f * 10) / 10);
}

/** Estado da meta sem alterar o save (para a interface). */
export function quotaView(s: GameState): QuotaView | null {
  const j = s.job;
  if (!j || !isFlex(j)) return null;
  const { y, m, d } = dateParts(s.now);
  const key = `${y}-${p2(m)}`;
  const q = j.quota && j.quota.key === key ? j.quota : { key, done: 0, credit: 0 };
  const target = targetHours(j, y, m);
  const len = monthLen(y, m);
  const total = q.done + q.credit;
  const daysLeft = Math.max(1, len - d + 1);
  const expectedPct = (d - 1 + (s.now % DAY) / DAY) / len;
  return {
    key, target, done: q.done, credit: q.credit, total,
    pct: target > 0 ? total / target : 1,
    daysLeft,
    perDay: Math.max(0, (target - total) / daysLeft),
    expectedPct,
    behind: target > 0 && total < target * (expectedPct - 0.1),
  };
}

function ensureQuota(s: GameState, j: Job) {
  const key = monthKey(s.now);
  if (!j.quota || j.quota.key !== key) j.quota = { key, done: 0, credit: 0, lastPct: j.quota?.lastPct };
  return j.quota;
}

/** Soma horas na meta e paga proporcional (até 130% da meta; acima da meta paga 25% a mais). */
export function accrueFlex(s: GameState, j: Job, hours: number) {
  const q = ensureQuota(s, j);
  const { y, m } = dateParts(s.now);
  const target = targetHours(j, y, m);
  const rate = j.salary / FLEX_QUOTA;
  const before = q.done + q.credit;
  q.done += hours;
  const within = Math.max(0, Math.min(hours, target - before));
  const extra = Math.max(0, Math.min(hours - within, target * 1.3 - Math.max(before, target)));
  s.finance.pendingSalary += rate * within + rate * 1.25 * extra;
}

// ---------- Trabalhar de onde quiser ----------

export interface HomeOfficeSpot { ok: boolean; eff: number; place: string; why?: string }

/** Onde você está e quão produtivo consegue ser aí. */
export function homeOfficeSpot(s: GameState): HomeOfficeSpot {
  const tr = s.location.transit ? s.bookings.find((b) => b.id === s.location.transit) : undefined;
  if (tr) {
    const mode = tr.option.mode;
    if (mode === 'carro') return { ok: false, eff: 0, place: 'dirigindo', why: 'Você está dirigindo.' };
    if (mode === 'aviao') return { ok: true, eff: 0.5, place: 'no avião (sem internet)' };
    return { ok: true, eff: 0.7, place: 'no ônibus' };
  }
  if (s.location.cityId === s.character.homeCityId) return { ok: true, eff: 1, place: 'em casa' };
  if (s.stays.some((st) => st.status !== 'cancelada' && st.cityId === s.location.cityId && s.now >= st.checkIn - 10 * HOUR && s.now < st.checkOut)) return { ok: true, eff: 0.9, place: 'na hospedagem' };
  return { ok: true, eff: 0.8, place: 'num café/coworking' };
}

/** Produtividade final: lugar × cansaço/sono/estresse. */
export function homeOfficeEff(s: GameState) {
  const spot = homeOfficeSpot(s);
  let eff = spot.eff;
  if (s.needs.energy < 25 || s.needs.sleep < 25) eff *= 0.6;
  else if (s.needs.stress > 85) eff *= 0.8;
  return Math.round(eff * 100) / 100;
}

export const homeOfficeActive = (s: GameState, t = s.now) =>
  !!s.job && isFlex(s.job) && !!s.activity && s.activity.kind === 'homeoffice' && t < s.activity.until;

export function startHomeOffice(s: GameState, hours: number) {
  const j = s.job;
  if (!j) return { ok: false, msg: 'Você está desempregado.' };
  if (!isFlex(j)) return { ok: false, msg: 'Seu emprego é presencial. Peça home office ou híbrido ao chefe, se o cargo permitir.' };
  if (s.activity && s.activity.until > s.now) return { ok: false, msg: 'Você já está ocupado com outra coisa.' };
  const spot = homeOfficeSpot(s);
  if (!spot.ok) return { ok: false, msg: spot.why ?? 'Agora não dá para trabalhar.' };
  const end = s.now + hours * HOUR;
  if (shiftsBetween(j, s.now, end).length) return { ok: false, msg: 'Esse horário bate com seu expediente no escritório (dia presencial).' };
  const clash = s.commitments.find((c) => !c.done && c.blocking && c.start < end && c.end > s.now);
  if (clash) return { ok: false, msg: `Bate com "${clash.title}". Escolha menos horas.` };
  s.activity = { kind: 'homeoffice', label: `Trabalhando ${spot.place}`, start: s.now, until: end, timed: true };
  const eff = homeOfficeEff(s);
  return { ok: true, msg: `${hours}h de trabalho ${spot.place}${eff < 1 ? ` (rendimento ${Math.round(eff * 100)}%)` : ''}.` };
}

export function stopHomeOffice(s: GameState) {
  if (s.activity?.kind === 'homeoffice') s.activity = null;
  return { ok: true, msg: 'Você parou de trabalhar. As horas feitas já valem na meta.' };
}

/** Cumprir a meta sozinho: todo dia útil no horário escolhido, enquanto faltar hora. */
export function setAutoWork(s: GameState, auto: { hours: number; start: number } | null) {
  const j = s.job;
  if (!j || !isFlex(j)) return { ok: false, msg: 'Só no home office ou híbrido.' };
  j.auto = auto;
  return { ok: true, msg: auto ? `Agendado: ${auto.hours}h por dia útil a partir das ${auto.start}h, até bater a meta.` : 'Piloto automático desligado.' };
}

/** Chamado a cada passo do relógio: inicia o piloto automático no horário. */
export function flexAuto(s: GameState, t0: number, t1: number) {
  const j = s.job;
  if (!j?.auto || !isFlex(j)) return;
  const trig = startOfDay(t1) + j.auto.start * HOUR;
  if (!(trig > t0 && trig <= t1)) return;
  const wd = weekday(trig);
  if (wd === 0 || wd === 6 || holidayOn(trig)) return;
  if (j.vacation && dayKey(trig) >= j.vacation.from && dayKey(trig) <= j.vacation.to) return;
  const v = quotaView(s);
  if (!v || v.total >= v.target) return;
  if (s.location.transit || (s.activity && s.activity.until > s.now) || s.needs.energy < 20) return;
  const hours = Math.max(1, Math.min(j.auto.hours, Math.ceil(v.target - v.total)));
  const r = startHomeOffice(s, hours);
  if (r.ok && !s.counters['auto-work-' + dayKey(trig)]) s.counters['auto-work-' + dayKey(trig)] = 1;
}

// ---------- Mudar o modelo de trabalho ----------

export function requestWorkMode(s: GameState, mode: WorkMode) {
  const j = s.job;
  if (!j) return { ok: false, msg: 'Você está desempregado.' };
  const def = jobDef(j.defId);
  if (modeOf(j) === mode) return { ok: true, msg: 'Você já trabalha assim.' };
  if (!(def.modes ?? ['presencial']).includes(mode)) return { ok: false, msg: `O cargo de ${def.title} não permite ${modeLabel(mode)}.` };
  const last = s.counters['work-mode-' + j.hiredAt] ?? 0;
  if (last && s.now - last < 30 * DAY) return { ok: false, msg: 'Você mudou de modelo há pouco tempo. Espere 30 dias.' };
  const months = (s.now - j.hiredAt) / (30 * DAY);
  const rank = { presencial: 0, hibrido: 1, remoto: 2 };
  if (rank[mode] > rank[modeOf(j)]) {
    if (months < 3) return { ok: false, msg: 'A empresa libera mais flexibilidade só depois de 3 meses de casa.' };
    if (j.performance < 65) return { ok: false, msg: 'Seu desempenho ainda não é suficiente para a empresa confiar no trabalho remoto (mínimo 65).' };
  }
  j.mode = mode;
  applySchedule(j, def);
  s.counters['work-mode-' + j.hiredAt] = s.now;
  ensureQuota(s, j);
  return { ok: true, msg: mode === 'presencial' ? 'Você voltou ao escritório, com expediente fixo.' : mode === 'hibrido' ? `Híbrido aprovado: terça e quinta no escritório e o resto da meta (${FLEX_QUOTA}h/mês) de onde quiser.` : `Home office aprovado! Meta de ${FLEX_QUOTA}h por mês, de qualquer lugar e a qualquer hora.` };
}

// ---------- Rotina diária ----------

export function workFlexDaily(s: GameState, yesterday: number) {
  ensureWorkJob(s);
  const j = s.job;
  if (!j) return;
  if (isFlex(j)) flexDaily(s, j, yesterday);
  annualAdjust(s);
  if (s.job && s.now - (s.job.lastReview ?? s.job.hiredAt) >= REVIEW_DAYS * DAY) runReview(s);
}

function flexDaily(s: GameState, j: Job, yesterday: number) {
  const key = monthKey(s.now);
  const prev = j.quota;
  // fechamento do mês anterior
  if (prev && prev.key !== key) {
    const [y, m] = prev.key.split('-').map(Number);
    const target = targetHours(j, y, m);
    const pct = target > 0 ? (prev.done + prev.credit) / target : 1;
    const miss = Math.max(0, target - prev.done - prev.credit);
    if (target > 0) {
      if (pct >= 1) {
        const extra = Math.max(0, prev.done + prev.credit - target);
        j.performance = clamp(j.performance + (pct >= 1.1 ? 6 : 4));
        notify(s, 'Meta do mês batida ✅', `Você fez ${fmtHours(prev.done)} de ${fmtHours(target)}${extra >= 1 ? ` (+${fmtHours(extra)} extras pagas com 25% a mais)` : ''}. O chefe gostou do ritmo.`, 'sucesso');
      } else if (pct >= 0.8) {
        notify(s, 'Meta do mês quase lá', `Você fez ${Math.round(pct * 100)}% da meta (faltaram ${fmtHours(miss)}). As horas não feitas não foram pagas.`, 'trabalho');
      } else {
        j.performance = clamp(j.performance - (pct < 0.5 ? 12 : 6));
        notify(s, 'Meta do mês não cumprida ⚠️', `Você fez só ${Math.round(pct * 100)}% da meta (faltaram ${fmtHours(miss)}). As horas não feitas não foram pagas e o desempenho caiu.`, 'perigo');
      }
    }
    const low = target > 0 && pct < 0.4;
    j.quota = { key, done: 0, credit: 0, lastPct: target > 0 ? pct : undefined };
    if (low && (prev.lastPct ?? 1) < 0.4) return fire(s, 'Meta de horas não cumprida por 2 meses seguidos', false);
  }
  const q = ensureQuota(s, j);
  // dia trabalhado vale desempenho; atestado abona horas; férias pagam o dia
  if (j.workedToday > 0 && s.needs.energy > 35) j.performance = clamp(j.performance + 0.4);
  if (s.needs.health < 35 && q.credit < 16) q.credit += 4;
  const k = dayKey(yesterday);
  if (j.vacation && k >= j.vacation.from && k <= j.vacation.to) s.finance.pendingSalary += j.salary / 30;
  // avisos de ritmo
  const v = quotaView(s);
  const { d } = dateParts(s.now);
  if (v && v.target > 0 && (d === 12 || d === 22) && v.behind && !s.counters[`flexwarn-${key}-${d}`]) {
    s.counters[`flexwarn-${key}-${d}`] = 1;
    notify(s, 'Meta de horas atrasada ⏰', `Você fez ${fmtHours(v.total)} de ${fmtHours(v.target)}. Para fechar o mês, trabalhe ${fmtHours(v.perDay)} por dia (Trabalho › Meu emprego).`, 'alerta');
  }
}

// ---------- Aumento e promoção automáticos ----------

function addRaise(j: Job, now: number, kind: 'nivel' | 'merito' | 'anual', pct: number, note: string) {
  const from = j.salary;
  j.salary = Math.round((j.salary * (1 + pct)) / 10) * 10;
  (j.raises ??= []).unshift({ t: now, kind, from, to: j.salary, note });
  if (j.raises.length > 20) j.raises.length = 20;
}

/** Reajuste anual (inflação) na data de contratação. */
function annualAdjust(s: GameState) {
  const j = s.job;
  if (!j) return;
  const last = j.lastAdjust ?? j.hiredAt;
  if (s.now - last < 365 * DAY) return;
  j.lastAdjust = s.now;
  addRaise(j, s.now, 'anual', 0.045, 'Reajuste anual');
  const r = j.raises![0];
  notify(s, 'Reajuste anual 📈', `A empresa corrigiu seu salário em 4,5% (inflação): ${brl(r.from)} → ${brl(r.to)}. Sem precisar pedir!`, 'dinheiro');
}

/** Avaliação automática a cada 60 dias: promoção, nível, aumento por mérito. */
export function runReview(s: GameState) {
  const j = s.job;
  if (!j) return;
  j.lastReview = s.now;
  const def = jobDef(j.defId);
  const lastPct = isFlex(j) ? j.quota?.lastPct : undefined;
  const motives: string[] = [];
  if (j.performance < 70) motives.push(`desempenho ${Math.round(j.performance)} (precisa de 70)`);
  if (j.absences.length > 0) motives.push('faltas no último mês');
  if (lastPct !== undefined && lastPct < 0.9) motives.push('meta de horas abaixo de 90%');
  // promoção de cargo
  const c = careerInfo(s);
  if (c?.ready) {
    const before = j.salary;
    promote(s);
    celebrate(s, `Promoção! ${s.job!.title}`, `Na avaliação, a empresa promoveu você a ${s.job!.title}: ${brl(before)} → ${brl(s.job!.salary)}.`);
    return;
  }
  if (motives.length) {
    notify(s, 'Avaliação de desempenho', `Sem aumento desta vez: ${motives.join(', ')}. Próxima avaliação em ${REVIEW_DAYS} dias.`, 'trabalho');
    return;
  }
  const lvl = j.level ?? 0;
  const tenure = (s.now - (j.roleSince ?? j.hiredAt)) / (30 * DAY);
  if (lvl < 3 && tenure >= 3 * (lvl + 1)) {
    j.level = lvl + 1;
    const pct = j.performance >= 85 ? 0.09 : 0.06;
    addRaise(j, s.now, 'nivel', pct, `Nível ${levelName(j)}`);
    const r = j.raises![0];
    celebrate(s, `Novo nível: ${levelName(j)} 🚀`, `${j.title} agora é ${levelName(j)}. Aumento automático de ${Math.round(pct * 100)}%: ${brl(r.from)} → ${brl(r.to)}.`);
  } else if (j.performance >= 75) {
    addRaise(j, s.now, 'merito', 0.03, 'Aumento por mérito');
    const r = j.raises![0];
    notify(s, 'Aumento por mérito 💸', `Bom desempenho: +3% automático (${brl(r.from)} → ${brl(r.to)}).`, 'dinheiro');
  } else {
    notify(s, 'Avaliação de desempenho', 'Resultado bom, mas ainda sem aumento. Continue assim.', 'trabalho');
  }
  // lembra do que falta para o cargo seguinte
  if (def.promotesTo && c && !c.ready) {
    const missing = c.checks.filter((x) => !x.ok).map((x) => `${x.label.toLowerCase()} (${x.detail})`);
    const flag = `promo-aviso-${j.defId}-${Math.floor(s.now / (120 * DAY))}`;
    if (missing.length && !s.counters[flag]) {
      s.counters[flag] = 1;
      notify(s, 'Rumo à promoção 🎯', `Para virar ${c.next.title}, falta: ${missing.join(', ')}.`, 'trabalho');
    }
  }
}

function celebrate(s: GameState, title: string, body: string) {
  s.needs.happiness = clamp(s.needs.happiness + 12);
  for (const p of s.people) if (isFamilyRole(p.role) || p.role === 'parceiro') p.affinity = clamp(p.affinity + 2);
  notify(s, title, `${body} Parabéns!`, 'sucesso');
  s.pendingEvents.push({
    id: uid(s, 'ev'), t: s.now, title: `${title} 🎉`, emoji: '🎉',
    body: `${body} Como você comemora?`,
    options: [
      { label: 'Churrasco com a galera (R$ 220)', action: 'trabalho:galera', hint: 'Amizades +, estresse −' },
      { label: 'Jantar em família (R$ 150)', action: 'trabalho:familia', hint: 'Família +, felicidade +' },
      { label: 'Guardar e seguir', action: 'trabalho:guardar', hint: 'Sem gasto' },
    ],
  });
}

/** Respostas dos eventos de comemoração (null se não for deste módulo). */
export function resolveWorkEvent(s: GameState, action: string, startActivity: (kind: string, label: string, minutes: number) => void): string | null {
  if (!action.startsWith('trabalho:')) return null;
  if (action === 'trabalho:guardar') return 'Você guardou a comemoração para outro dia. A conquista fica registrada.';
  if (action === 'trabalho:galera') {
    const res = charge(s, 220, 'lazer', 'Comemoração do trabalho com a galera');
    if (!res.ok) return res.error!;
    for (const p of s.people.filter((x) => x.role === 'amigo' || x.role === 'colega').sort((a, b) => b.affinity - a.affinity).slice(0, 4)) { p.affinity = clamp(p.affinity + 5); p.lastContact = s.now; }
    s.needs.happiness = clamp(s.needs.happiness + 12);
    s.needs.stress = clamp(s.needs.stress - 12);
    startActivity('social', 'Comemorando a conquista', 180);
    return 'A galera fez a festa! Amizades mais fortes e estresse lá embaixo.';
  }
  if (action === 'trabalho:familia') {
    const res = charge(s, 150, 'familia', 'Jantar de comemoração em família');
    if (!res.ok) return res.error!;
    for (const p of s.people.filter((x) => isFamilyRole(x.role) || x.role === 'parceiro')) { p.affinity = clamp(p.affinity + 6); p.lastContact = s.now; }
    s.needs.happiness = clamp(s.needs.happiness + 10);
    startActivity('familia', 'Jantar de comemoração', 150);
    return 'Jantar caprichado: a família ficou orgulhosa.';
  }
  return '';
}
