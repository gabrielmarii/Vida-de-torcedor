// Eventos da vida: faculdade e cursos, casamento, filhos (gravidez, adoção,
// escola, quem cuida) e marcos (aniversários, formaturas, bodas e perdas).
// Tudo fica em s.life (ensureLife migra saves antigos sem trocar SAVE_VERSION).
// As escolhas mexem em finanças, trabalho, relacionamentos, tempo livre
// para jogos e viagens, e viram Memórias (categoria 'vida').
import {
  ANNIVERSARY_NAMES, BABY_NAMES, BIRTHDAY_PARTIES, BUFFETS, DEGREES, HONEYMOONS, KID_HEALTH_PLAN, LAYETTE, MIN_WAGE,
  PREGNANCY_PLAN, PRIVATE_SCHOOL, WEDDING_STYLES, degreeById, kidBasicCost, schoolStage, yearlyMortality,
  type Buffet, type DegreeDef, type SchoolKind, type WeddingStyle,
} from '../data/lifeEvents';
import { COMPANIES, EDU_NAMES, EDU_ORDER, JOBS, jobDef } from '../data/jobs';
import { CLUBS, clubById, isRival } from '../data/clubs';
import { cityById } from '../data/cities';
import { charge, earn } from './finance';
import { recordMemory, clubHue } from './memories';
import { makePerson, removePerson } from './social';
import { isFamilyRole, personCity, shortName } from './people';
import { workWindowAt } from './work';
import { kidMatchReaction } from './miniFan';
import { ensureDocs, rgValidAt } from './abroad';
import { unlock } from './achievements';
import { DAY, HOUR, MIN, ageAt, dateParts, dayKey, fmtDate, holidayOn, overlaps, startOfDay, weekday } from './time';
import type { Bill, Commitment, GameState, Person } from './types';
import { R, brl, clamp, notify, uid } from './util';

// ---------- Tipos ----------

export type StudentAid = 'prouni100' | 'prouni50' | 'fies';

export interface StudyEnrollment {
  id: string;
  degreeId: string;
  startedAt: number;
  semester: number;
  semStart: number;
  /** horas de estudo no semestre atual */
  studyHours: number;
  classes: number;
  missed: number;
  grades: number[];
  /** semestres reprovados (DP) */
  dps: number;
  aid?: StudentAid;
  /** quanto já foi financiado pelo FIES */
  financed: number;
  /** matrícula trancada desde */
  paused?: number;
}

export interface Diploma { degreeId: string; name: string; t: number; grade: number }

export interface WeddingPlan {
  style: WeddingStyle;
  date: number;
  buffet: Buffet;
  guests: string[];
  extraGuests: number;
  godparents: string[];
  honeymoon: string;
  nights: number;
  total: number;
  paid: number;
  createdAt: number;
  status: 'planejando' | 'realizado' | 'cancelado';
}

export interface Pregnancy {
  start: number;
  due: number;
  birthAt: number;
  carrier: 'eu' | 'parceiro';
  care: 'sus' | 'particular' | 'plano';
  planSince?: number;
  checkups: number;
  missed: number;
  sex?: 'm' | 'f';
  name?: string;
  layette: string[];
  shower?: boolean;
}

export interface Adoption { since: number; stage: 'habilitacao' | 'fila'; ready: number; courses: number }

export interface KidInfo {
  school: SchoolKind;
  /** 0-100: quanto a criança puxa para o seu time */
  loyalty: number;
  /** clube escolhido (a partir dos 6 anos) */
  decided?: string;
  games: number;
  plan: boolean;
  waitlist?: boolean;
  /** Torcedor mirim: camisa personalizada que ganhou (nome e número). */
  shirt?: { name: string; number: number; teamId: string; at: number };
  /** Últimos momentos de torcedor (mais novo primeiro). */
  moments?: { t: number; text: string }[];
  /** Último jogo (t do matchLog) que já rendeu reação. */
  reactedAt?: number;
}

export type Childcare = 'parceiro' | 'avos' | 'baba';

export interface LostPerson { id: string; name: string; role: string; emoji: string; birth: number; died: number; clubId: string }

export interface LifeState {
  studies: StudyEnrollment[];
  diplomas: Diploma[];
  exam?: { score: number; t: number };
  prepHours: number;
  wedding?: WeddingPlan | null;
  marriedAt?: number;
  spouse?: { title: string; salary: number };
  trying?: number;
  pregnancy?: Pregnancy | null;
  adoption?: Adoption | null;
  kids: Record<string, KidInfo>;
  childcare: Childcare;
  lost: LostPerson[];
  /** internações: pessoa -> data prevista do desfecho */
  sick: Record<string, number>;
  grief?: { until: number; name: string };
  inheritance?: { amount: number; at: number; from: string };
  alimony?: number;
  /** marcadores para não repetir eventos (ex.: 'aniv:2027') */
  marks: Record<string, number>;
}

type Res = { ok: boolean; msg: string };
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

// ---------- Base ----------

const emptyLife = (): LifeState => ({ studies: [], diplomas: [], prepHours: 0, kids: {}, childcare: 'parceiro', lost: [], sick: {}, marks: {} });

/** Leitura sem alterar o estado (para a interface). */
export const lifeView = (s: GameState): LifeState => s.life ?? emptyLife();

export function ensureLife(s: GameState): LifeState {
  if (!s.life) s.life = emptyLife();
  const L = s.life;
  L.studies ??= [];
  L.diplomas ??= [];
  L.kids ??= {};
  L.lost ??= [];
  L.sick ??= {};
  L.marks ??= {};
  L.prepHours ??= 0;
  L.childcare ??= 'parceiro';
  for (const p of s.people) {
    if (p.role !== 'filho' || L.kids[p.id]) continue;
    const age = ageAt(p.birth, s.now);
    L.kids[p.id] = { school: age >= 4 && age < 18 ? 'publica' : 'nenhuma', loyalty: 50, games: 0, plan: false, ...(age >= 6 ? { decided: p.clubId } : {}) };
  }
  // save antigo: bebê a caminho guardado em counters
  const bebe = s.counters?.['bebe'];
  if (bebe && !L.pregnancy) {
    L.pregnancy = { start: bebe - 266 * DAY, due: bebe, birthAt: bebe, carrier: carrierFor(s) ?? 'parceiro', care: 'sus', checkups: 0, missed: 0, layette: [] };
    delete s.counters['bebe'];
  }
  if (s.relationship.status === 'casado' && !L.marriedAt) L.marriedAt = s.relationship.since;
  if (s.relationship.status === 'casado' && !L.spouse) L.spouse = makeSpouseJob(s);
  return L;
}

const myCity = (s: GameState) => s.character.homeCityId;
const atHome = (s: GameState) => !s.location.transit && s.location.cityId === myCity(s);
export const partnerOf = (s: GameState) => s.people.find((p) => p.id === s.relationship.partnerId);
const kidsOf = (s: GameState) => s.people.filter((p) => p.role === 'filho');

function payAny(s: GameState, amount: number, cat: Parameters<typeof charge>[2], desc: string, installments = 1) {
  if (amount <= 0) return true;
  if (charge(s, amount, cat, desc).ok) return true;
  return charge(s, amount, cat, desc, { type: 'credito', installments }).ok;
}

function act(s: GameState, kind: string, label: string, minutes: number, timed = false) {
  s.activity = { kind, label, start: s.now, until: s.now + minutes * MIN, ...(timed ? { timed: true } : {}) };
}

function addCommit(s: GameState, c: Omit<Commitment, 'id' | 'done'>) {
  const full: Commitment = { ...c, id: uid(s, 'c'), done: false };
  s.commitments.push(full);
  return full;
}

function pushEv(s: GameState, e: { title: string; body: string; emoji: string; options: { label: string; action: string; hint?: string }[]; data?: Record<string, string | number> }) {
  s.pendingEvents.push({ ...e, id: uid(s, 'ev'), t: s.now });
}

function memory(s: GameState, key: string, title: string, desc: string, art: string, details: { label: string; value: string }[] = [], hue?: number) {
  return recordMemory(s, { key, category: 'vida', title, desc, place: cityById(s.location.cityId).name, art, hue: hue ?? clubHue(s), details });
}

/** Dia útil às `hour` horas a partir de t (pula fim de semana e feriado). */
function nextWeekday(t: number, hour: number) {
  let d = startOfDay(t);
  while (weekday(d) === 0 || weekday(d) === 6 || holidayOn(d)) d += DAY;
  return d + hour * HOUR;
}

function nextSaturday(t: number, hour: number) {
  let d = startOfDay(t);
  while (weekday(d) !== 6) d += DAY;
  return d + hour * HOUR;
}

/** Licença remunerada (gala, nojo, maternidade/paternidade): folgas pagas no trabalho. */
export function grantLeave(s: GameState, days: number, from = s.now) {
  const j = s.job;
  if (!j || days <= 0) return 0;
  j.paidOffs ??= [];
  let n = 0;
  for (let i = 0; i < days; i++) {
    const k = dayKey(from + i * DAY);
    if (!j.dayOffs.includes(k)) j.dayOffs.push(k);
    if (!j.paidOffs.includes(k)) j.paidOffs.push(k);
    n++;
  }
  return n;
}

/** Jogo do seu time no mesmo dia (para avisar conflitos). */
export function myMatchOn(s: GameState, t: number) {
  const my = s.character.clubId;
  const d0 = startOfDay(t);
  return s.league.fixtures.find((f) => (f.home === my || f.away === my) && startOfDay(f.kickoff) === d0);
}

const matchName = (_s: GameState, f: { home: string; away: string }) => `${clubById(f.home).short} x ${clubById(f.away).short}`;

// ---------- Estudos: vestibular, matrícula, aulas, provas e diploma ----------

export function examValid(s: GameState) {
  const e = lifeView(s).exam;
  return e && s.now - e.t < 365 * DAY ? e : undefined;
}

export function prepExam(s: GameState): Res {
  const L = ensureLife(s);
  if (s.needs.energy < 15) return fail('Muito cansado para estudar.');
  L.prepHours += 3;
  s.needs.energy = clamp(s.needs.energy - 9);
  s.needs.stress = clamp(s.needs.stress + 3);
  act(s, 'estudo', 'Estudando para o vestibular', 180, true);
  return ok(`3h de estudo para o vestibular (${L.prepHours}h no total).`);
}

export function examScoreEstimate(s: GameState) {
  const L = lifeView(s);
  const base = EDU_ORDER.indexOf(s.education.level) >= 1 ? 430 : 300;
  return Math.round(Math.min(960, base + Math.min(330, L.prepHours * 3.2)));
}

export function takeExam(s: GameState): Res {
  const L = ensureLife(s);
  if (EDU_ORDER.indexOf(s.education.level) < 1) return fail('Precisa concluir o ensino médio (Supletivo em Estudos).');
  if (L.exam && s.now - L.exam.t < 30 * DAY) return fail(`Próximo vestibular só a partir de ${fmtDate(L.exam.t + 30 * DAY)}.`);
  if (!charge(s, 95, 'educacao', 'Taxa do vestibular').ok) return fail('Sem saldo para a taxa (R$ 95).');
  const r = R(s);
  const tired = s.needs.energy < 35 || s.needs.sleep < 35 ? -45 : 0;
  const score = Math.round(clamp(examScoreEstimate(s) + r.normal(0, 55) + tired, 250, 990));
  L.exam = { score, t: s.now };
  s.needs.stress = clamp(s.needs.stress + 8);
  act(s, 'vestibular', 'Fazendo o vestibular', 300, true);
  const passed = DEGREES.filter((d) => d.entrance === 'vestibular' && score >= d.cutoff).map((d) => d.name);
  notify(s, 'Resultado do vestibular 📝', `Nota ${score}. ${passed.length ? `Aprovado(a) em: ${passed.join(', ')}.` : 'Sem aprovação nas públicas desta vez.'} A nota vale 1 ano (também para ProUni e FIES).`, passed.length ? 'sucesso' : 'alerta');
  return ok(`Vestibular feito: nota ${score}.`);
}

const familySize = (s: GameState) => 1 + (s.relationship.status === 'casado' ? 1 : 0) + kidsOf(s).length;
export const perCapitaIncome = (s: GameState) => ((s.job?.salary ?? 0) + (s.relationship.status === 'casado' ? lifeView(s).spouse?.salary ?? 0 : 0)) / familySize(s);

export function aidOptions(s: GameState, def: DegreeDef): { id: StudentAid; label: string; ok: boolean; why: string }[] {
  if (def.publica || def.monthly === 0) return [];
  const ex = examValid(s);
  const pc = perCapitaIncome(s);
  const score = ex?.score ?? 0;
  return [
    { id: 'prouni100', label: 'ProUni integral (100%)', ok: score >= 600 && pc <= 1.5 * MIN_WAGE, why: `nota 600+ e renda por pessoa até ${brl(1.5 * MIN_WAGE)}` },
    { id: 'prouni50', label: 'ProUni parcial (50%)', ok: score >= 600 && pc <= 3 * MIN_WAGE, why: `nota 600+ e renda por pessoa até ${brl(3 * MIN_WAGE)}` },
    { id: 'fies', label: 'FIES (financiamento)', ok: score >= 450, why: 'nota 450+; paga depois de formado(a), sem juros' },
  ];
}

export function netMonthly(def: DegreeDef, e?: Pick<StudyEnrollment, 'aid'>) {
  if (!e?.aid) return def.monthly;
  if (e.aid === 'prouni100' || e.aid === 'fies') return 0;
  return Math.round(def.monthly * 0.5);
}

/** Conflito das aulas com o expediente. */
export function classClash(s: GameState, def: DegreeDef): string | null {
  const j = s.job;
  if (!j || !def.days.length) return null;
  const days = def.days.filter((d) => j.days.includes(d));
  if (!days.length) return null;
  const jEnd = j.end > j.start ? j.end : j.end + 24;
  if (!overlaps(def.start, def.end, j.start, jEnd)) return null;
  return `As aulas (${fmtH(def.start)}–${fmtH(def.end)}) batem com seu expediente (${j.start}h–${j.end}h). Vai faltar aula ou trabalho.`;
}

export const fmtH = (h: number) => `${Math.floor(h)}h${h % 1 ? String(Math.round((h % 1) * 60)).padStart(2, '0') : ''}`;

export function canEnroll(s: GameState, def: DegreeDef): string | null {
  const L = lifeView(s);
  if (L.studies.some((e) => e.degreeId === def.id)) return 'Você já está matriculado(a).';
  if (L.diplomas.some((d) => d.degreeId === def.id)) return 'Você já tem esse diploma.';
  if (EDU_ORDER.indexOf(s.education.level) < EDU_ORDER.indexOf(def.requires)) return `Requer ${EDU_NAMES[def.requires]}.`;
  if (L.studies.filter((e) => !e.paused).length >= 2) return 'No máximo 2 cursos ao mesmo tempo.';
  if (def.entrance === 'vestibular') {
    const ex = examValid(s);
    if (!ex) return `Precisa de vestibular (nota de corte ${def.cutoff}).`;
    if (ex.score < def.cutoff) return `Sua nota ${ex.score} não alcançou o corte (${def.cutoff}).`;
  }
  return null;
}

export function enrollDegree(s: GameState, degreeId: string, aid?: StudentAid): Res {
  const def = degreeById(degreeId);
  if (!def) return fail('Curso não encontrado.');
  const why = canEnroll(s, def);
  if (why) return fail(why);
  if (aid) {
    const o = aidOptions(s, def).find((x) => x.id === aid);
    if (!o?.ok) return fail(`Sem direito: ${o?.why ?? 'bolsa indisponível'}.`);
  }
  const L = ensureLife(s);
  const e: StudyEnrollment = { id: uid(s, 'fac'), degreeId, startedAt: s.now, semester: 1, semStart: s.now, studyHours: 0, classes: 0, missed: 0, grades: [], dps: 0, financed: 0, ...(aid ? { aid } : {}) };
  const first = netMonthly(def, e);
  if (first > 0 && !charge(s, first, 'educacao', `Matrícula — ${def.name}`).ok) return fail(`Sem saldo para a matrícula (${brl(first)}).`);
  if (aid === 'fies') e.financed += def.monthly;
  L.studies.push(e);
  scheduleClasses(s);
  memory(s, `calouro:${degreeId}`, `Calouro(a) de ${def.name}`, `Matrícula feita na ${def.inst}. Começa uma nova fase.`, '🎒', [
    { label: 'Curso', value: `${def.name} (${def.semesters} semestres)` },
    { label: 'Mensalidade', value: first ? brl(first) : aid === 'fies' ? 'Financiada pelo FIES' : 'Gratuita' },
  ]);
  const clash = classClash(s, def);
  return ok(`Matrícula em ${def.name}! ${def.days.length ? `Aulas ${def.modality === 'sabado' ? 'aos sábados' : 'de segunda a sexta'}, ${fmtH(def.start)}–${fmtH(def.end)}.` : 'Estude pelo app e faça as provas no polo.'}${clash ? ' ⚠️ ' + clash : ''}`);
}

export function studyDegree(s: GameState, enrId: string): Res {
  const L = ensureLife(s);
  const e = L.studies.find((x) => x.id === enrId);
  if (!e || e.paused) return fail('Matrícula não ativa.');
  const def = degreeById(e.degreeId)!;
  if (s.needs.energy < 15) return fail('Muito cansado para estudar.');
  const h = def.modality === 'ead' ? 3 : 2;
  e.studyHours += h;
  s.needs.energy = clamp(s.needs.energy - 8);
  s.needs.stress = clamp(s.needs.stress + 3);
  act(s, 'estudo', `Estudando ${def.name}`, h * 60, true);
  return ok(`Estudou ${h}h (${Math.round(e.studyHours)}/${def.studyPerSem}h no semestre).`);
}

export function pauseDegree(s: GameState, enrId: string): Res {
  const e = ensureLife(s).studies.find((x) => x.id === enrId);
  if (!e) return fail('Matrícula não encontrada.');
  if (e.paused) {
    e.paused = undefined;
    e.semStart = s.now;
    e.studyHours = 0;
    e.classes = 0;
    e.missed = 0;
    scheduleClasses(s);
    return ok('Matrícula destrancada. O semestre recomeça hoje.');
  }
  e.paused = s.now;
  s.commitments = s.commitments.filter((c) => !(c.payload?.life === 'aula' && c.payload.enr === e.id && !c.done));
  return ok('Matrícula trancada. Sem mensalidade até destrancar.');
}

export function dropDegree(s: GameState, enrId: string): Res {
  const L = ensureLife(s);
  const e = L.studies.find((x) => x.id === enrId);
  if (!e) return fail('Matrícula não encontrada.');
  L.studies = L.studies.filter((x) => x.id !== enrId);
  s.commitments = s.commitments.filter((c) => !(c.payload?.life === 'aula' && c.payload.enr === e.id && !c.done));
  startFiesLoan(s, e);
  return ok(`Curso cancelado.${e.financed ? ' O FIES começa a ser cobrado.' : ''}`);
}

function startFiesLoan(s: GameState, e: StudyEnrollment) {
  if (!e.financed) return;
  const months = Math.max(12, Math.round((e.financed / degreeById(e.degreeId)!.monthly) * 1.5));
  const { y, m } = dateParts(s.now);
  s.finance.loans.push({ id: uid(s, 'l'), principal: e.financed, monthly: Math.round((e.financed / months) * 100) / 100, remaining: months, rate: 0, nextDue: Date.UTC(y, m, 15, 12) });
  notify(s, 'FIES 🏦', `Financiamento de ${brl(e.financed)} vira ${months} parcelas de ${brl(e.financed / months)} a partir do mês que vem.`, 'dinheiro');
}

/** Cria as aulas presenciais dos próximos 7 dias como compromissos na agenda. */
export function scheduleClasses(s: GameState) {
  const L = lifeView(s);
  for (const e of L.studies) {
    if (e.paused) continue;
    const def = degreeById(e.degreeId);
    if (!def || !def.days.length) continue;
    for (let i = 0; i < 7; i++) {
      const d = startOfDay(s.now) + i * DAY;
      if (!def.days.includes(weekday(d)) || holidayOn(d)) continue;
      const start = d + def.start * HOUR;
      if (start <= s.now) continue;
      const k = dayKey(d);
      if (s.commitments.some((c) => c.payload?.life === 'aula' && c.payload.enr === e.id && c.payload.day === k)) continue;
      addCommit(s, { kind: 'curso', title: `Aula — ${def.name}`, start, end: d + def.end * HOUR, cityId: myCity(s), blocking: true, payload: { life: 'aula', enr: e.id, day: k } });
    }
  }
}

function runClass(s: GameState, c: Commitment) {
  const e = lifeView(s).studies.find((x) => x.id === c.payload?.enr);
  if (!e || e.paused) return;
  const def = degreeById(e.degreeId)!;
  e.classes++;
  const busy = s.activity && s.activity.until > s.now && s.activity.kind !== 'sono';
  const work = workWindowAt(s, s.now);
  const why = s.location.transit ? 'você estava viajando' : s.location.cityId !== c.cityId ? `você estava em ${cityById(s.location.cityId).name}` : work ? 'você estava no trabalho' : busy ? `você estava em: ${s.activity!.label}` : null;
  if (why) {
    e.missed++;
    const freq = 1 - e.missed / e.classes;
    if (freq < 0.8) notify(s, 'Falta na faculdade 📚', `Faltou à aula de ${def.name} (${why}). Frequência: ${Math.round(freq * 100)}% (mínimo 75%).`, freq < 0.75 ? 'perigo' : 'alerta');
    return;
  }
  e.studyHours += 0.5;
  s.needs.energy = clamp(s.needs.energy - 5);
  act(s, 'aula', c.title, (c.end - c.start) / MIN);
}

export const attendance = (e: StudyEnrollment) => (e.classes ? 1 - e.missed / e.classes : 1);
export const semesterEnd = (e: StudyEnrollment) => e.semStart + 182 * DAY;

/** Nota prevista com o estudo e a frequência atuais. */
export function gradeForecast(s: GameState, e: StudyEnrollment) {
  const def = degreeById(e.degreeId)!;
  const prep = Math.min(1.25, e.studyHours / def.studyPerSem);
  const freq = attendance(e);
  return clamp(2.6 + prep * 5.6 + (def.days.length ? (freq - 0.75) * 3 : 0.6) - (s.needs.stress > 75 ? 0.6 : 0), 0, 10);
}

function evaluateSemester(s: GameState, e: StudyEnrollment) {
  const L = ensureLife(s);
  const def = degreeById(e.degreeId)!;
  const grade = Math.round(clamp(gradeForecast(s, e) + R(s).normal(0, 0.7), 0, 10) * 10) / 10;
  const freq = attendance(e);
  const passed = grade >= 6 && (!def.days.length || freq >= 0.75);
  if (passed) {
    e.grades.push(grade);
    if (e.semester >= def.semesters) return graduate(s, e, def);
    e.semester++;
    s.needs.happiness = clamp(s.needs.happiness + 6);
    notify(s, 'Semestre aprovado ✅', `${def.name}: média ${grade.toFixed(1)}${def.days.length ? `, frequência ${Math.round(freq * 100)}%` : ''}. Agora no ${e.semester}º semestre.`, 'sucesso');
  } else {
    e.dps++;
    s.needs.happiness = clamp(s.needs.happiness - 8);
    s.needs.stress = clamp(s.needs.stress + 8);
    const reason = grade < 6 ? `média ${grade.toFixed(1)} (mínimo 6)` : `frequência ${Math.round(freq * 100)}% (mínimo 75%)`;
    if (def.publica && e.dps >= 4) {
      L.studies = L.studies.filter((x) => x.id !== e.id);
      notify(s, 'Jubilado(a) 😞', `Reprovado(a) de novo em ${def.name} por ${reason}. A universidade cancelou sua vaga.`, 'perigo');
      return;
    }
    notify(s, 'Reprovado(a) no semestre ❌', `${def.name}: ${reason}. Vai repetir o ${e.semester}º semestre${def.monthly ? ' (mais 6 mensalidades)' : ''}.`, 'perigo');
  }
  e.semStart = s.now;
  e.studyHours = 0;
  e.classes = 0;
  e.missed = 0;
}

function graduate(s: GameState, e: StudyEnrollment, def: DegreeDef) {
  const L = ensureLife(s);
  const avg = Math.round((e.grades.reduce((a, b) => a + b, 0) / Math.max(1, e.grades.length)) * 10) / 10;
  L.studies = L.studies.filter((x) => x.id !== e.id);
  s.commitments = s.commitments.filter((c) => !(c.payload?.life === 'aula' && c.payload.enr === e.id && !c.done));
  L.diplomas.push({ degreeId: def.id, name: def.name, t: s.now, grade: avg });
  if (EDU_ORDER.indexOf(def.grants) > EDU_ORDER.indexOf(s.education.level)) s.education.level = def.grants;
  s.needs.happiness = clamp(s.needs.happiness + 25);
  startFiesLoan(s, e);
  const career = careerBoost(s, def);
  memory(s, `diploma:${def.id}`, `Formado(a) em ${def.name} 🎓`, `${e.grades.length} semestres, média final ${avg.toFixed(1)}${e.dps ? ` (com ${e.dps} DP)` : ''}. ${career}`, '🎓', [
    { label: 'Instituição', value: def.inst },
    { label: 'Escolaridade', value: EDU_NAMES[s.education.level] },
    { label: 'Duração', value: `${Math.round((s.now - e.startedAt) / (365 * DAY) * 10) / 10} anos` },
  ]);
  pushEv(s, {
    title: 'Formatura! 🎓', emoji: '🎓',
    body: `Você concluiu ${def.name} com média ${avg.toFixed(1)}. ${career} Como quer comemorar?`,
    options: [
      { label: 'Baile de formatura (R$ 2.800)', action: 'formatura:baile', hint: 'Família toda, foto oficial, festa até de manhã' },
      { label: 'Só a colação de grau', action: 'formatura:colacao', hint: 'Cerimônia com a família, sem custo' },
      { label: 'Colação de gabinete', action: 'formatura:gabinete', hint: 'Pega o diploma e pronto' },
    ],
    data: { degreeId: def.id },
  });
}

/** Diploma na área: aumento no emprego atual ou vaga nova ligada ao curso. */
function careerBoost(s: GameState, def: DegreeDef): string {
  const j = s.job;
  if (j && def.sectors.includes(jobDef(j.defId).sector)) {
    const old = j.salary;
    j.salary = Math.round((j.salary * 1.12) / 50) * 50;
    j.performance = clamp(j.performance + 8);
    notify(s, 'Reenquadramento pelo diploma 💼', `A empresa reconheceu o diploma: salário de ${brl(old)} para ${brl(j.salary)}.`, 'trabalho');
    return `No trabalho, o diploma rendeu aumento para ${brl(j.salary)}.`;
  }
  const target = def.jobIds.map((id) => JOBS.find((x) => x.id === id)).find((x) => x && EDU_ORDER.indexOf(x.education) <= EDU_ORDER.indexOf(s.education.level));
  if (target && !s.jobOffers.some((o) => o.defId === target.id)) {
    const r = R(s);
    s.jobOffers.push({ id: uid(s, 'vaga'), defId: target.id, company: r.pick(COMPANIES), salary: Math.round((target.salary * 1.05) / 50) * 50, expires: s.now + 15 * DAY, status: 'aberta' });
    notify(s, 'Vaga na área 📨', `Com o diploma, surgiu uma vaga de ${target.title}. Veja em Trabalho › Vagas.`, 'trabalho');
    return `Já apareceu vaga de ${target.title} em Trabalho › Vagas.`;
  }
  return 'O diploma abre portas para cargos melhores.';
}

// ---------- Casamento ----------

export interface WeddingInput { style: WeddingStyle; date: number; buffet: Buffet; guests: string[]; extraGuests: number; godparents: string[]; honeymoon: string; nights: number }

export function weddingCost(i: Pick<WeddingInput, 'style' | 'buffet' | 'guests' | 'extraGuests' | 'honeymoon' | 'nights'>) {
  const st = WEDDING_STYLES.find((x) => x.id === i.style)!;
  const bf = BUFFETS.find((x) => x.id === i.buffet)!;
  const n = i.guests.length + i.extraGuests;
  const party = Math.round(st.base + st.perGuest * n * (st.id === 'cartorio' ? 1 : bf.mult));
  const h = HONEYMOONS.find((x) => x.id === i.honeymoon) ?? HONEYMOONS[0];
  const honeymoon = h.id === 'nenhuma' ? 0 : Math.round(h.travel * 2 + h.perNight * i.nights);
  return { party, honeymoon, total: party + honeymoon, guests: n };
}

export function earliestWedding(s: GameState) {
  return startOfDay(Math.max(s.now + 30 * DAY, s.relationship.since + 60 * DAY));
}

export function planWedding(s: GameState, i: WeddingInput): Res {
  const L = ensureLife(s);
  const p = partnerOf(s);
  if (!p || s.relationship.status !== 'noivo') return fail('Primeiro fiquem noivos.');
  if (L.wedding?.status === 'planejando') return fail('O casamento já está marcado.');
  const st = WEDDING_STYLES.find((x) => x.id === i.style)!;
  const date = startOfDay(i.date);
  if (date < earliestWedding(s)) return fail(`Data mínima: ${fmtDate(earliestWedding(s))} (prazo para fornecedores e cartório).`);
  if (date > s.now + 540 * DAY) return fail('Marque em até 18 meses.');
  const c = weddingCost(i);
  if (c.guests > st.maxGuests) return fail(`${st.name}: até ${st.maxGuests} convidados.`);
  const h = HONEYMOONS.find((x) => x.id === i.honeymoon) ?? HONEYMOONS[0];
  if (h.abroad && !rgValidAt(ensureDocs(s), i.date)) return fail('Lua de mel fora do país precisa de documento válido (Viagens › Documentos).');
  const sinal = Math.round(c.total * 0.3);
  if (!payAny(s, sinal, 'familia', `Sinal do casamento (${st.name})`, 6)) return fail(`Sem saldo nem limite para o sinal (${brl(sinal)}).`);
  L.wedding = { ...i, date, total: c.total, paid: sinal, createdAt: s.now, status: 'planejando', godparents: i.godparents.slice(0, 6) };
  addCommit(s, { kind: 'familia', title: `💒 Casamento com ${shortName(p)}`, start: date + 16 * HOUR, end: date + 23 * HOUR + 45 * MIN, cityId: myCity(s), blocking: true, payload: { life: 'casamento' } });
  if (h.id !== 'nenhuma' && i.nights > 0) addCommit(s, { kind: 'ferias', title: `${h.emoji} Lua de mel — ${h.name}`, start: date + DAY + 10 * HOUR, end: date + DAY + i.nights * DAY, cityId: myCity(s), blocking: true, payload: { life: 'luademel', dest: h.id } });
  s.needs.stress = clamp(s.needs.stress + 6);
  p.romance = clamp(p.romance + 8);
  const f = myMatchOn(s, date);
  const workDays = s.job && h.id !== 'nenhuma' ? Math.max(0, i.nights - 2) : 0;
  return ok(`Casamento marcado para ${fmtDate(date)}! Sinal de ${brl(sinal)} pago; o resto (${brl(c.total - sinal)}) vence no dia.${f ? ` ⚠️ Seu time joga nesse dia (${matchName(s, f)}).` : ''}${workDays ? ` A licença-gala cobre 3 dias; marque férias para o resto da lua de mel.` : ''}`);
}

export function cancelWedding(s: GameState): Res {
  const L = ensureLife(s);
  if (L.wedding?.status !== 'planejando') return fail('Nenhum casamento marcado.');
  L.wedding.status = 'cancelado';
  s.commitments = s.commitments.filter((c) => !((c.payload?.life === 'casamento' || c.payload?.life === 'luademel') && !c.done));
  const p = partnerOf(s);
  if (p) p.romance = clamp(p.romance - 20);
  s.needs.happiness = clamp(s.needs.happiness - 10);
  return ok(`Casamento desmarcado. Os fornecedores ficaram com o sinal (${brl(L.wedding.paid)}).`);
}

function makeSpouseJob(s: GameState) {
  const r = R(s);
  const def = r.pick(JOBS);
  return { title: def.title, salary: Math.round((def.salary * (0.85 + r.next() * 0.35)) / 50) * 50 };
}

function runWedding(s: GameState, c: Commitment) {
  const L = ensureLife(s);
  const w = L.wedding;
  const p = partnerOf(s);
  if (!w || w.status !== 'planejando' || !p) return;
  if (!atHome(s)) {
    w.status = 'cancelado';
    p.romance = clamp(p.romance - 55);
    p.affinity = clamp(p.affinity - 40);
    s.needs.happiness = clamp(s.needs.happiness - 35);
    for (const id of w.guests) { const g = s.people.find((x) => x.id === id); if (g) g.affinity = clamp(g.affinity - 12); }
    s.commitments = s.commitments.filter((x) => !(x.payload?.life === 'luademel' && !x.done));
    pushEv(s, { title: 'Você não apareceu no casamento 💔', emoji: '💔', body: `${p.name} esperou no altar e os convidados foram embora. O dinheiro pago aos fornecedores foi perdido.`, options: [{ label: 'Que vergonha...', action: 'ok' }] });
    return;
  }
  const st = WEDDING_STYLES.find((x) => x.id === w.style)!;
  const rest = w.total - w.paid;
  payAny(s, rest, 'familia', `Casamento — ${st.name} (restante)`, 10);
  w.paid = w.total;
  w.status = 'realizado';
  const r = R(s);
  let gifts = 0;
  for (const id of w.guests) {
    const g = s.people.find((x) => x.id === id);
    if (!g) continue;
    g.affinity = clamp(g.affinity + (w.godparents.includes(id) ? 15 : 8));
    gifts += Math.round((80 + g.affinity * 2.5) * (isFamilyRole(g.role) ? 1.4 : 1));
  }
  gifts += w.extraGuests * r.int(90, 180);
  if (gifts > 0) earn(s, gifts, 'outros', 'Presentes de casamento (lista e Pix)');
  const snubbed = s.people.filter((x) => x.id !== p.id && !w.guests.includes(x.id) && x.role !== 'filho' && x.affinity >= 70 && (isFamilyRole(x.role) || x.role === 'amigo'));
  for (const x of snubbed) x.affinity = clamp(x.affinity - 10);
  s.relationship = { ...s.relationship, status: 'casado', since: s.now };
  L.marriedAt = s.now;
  L.spouse ??= makeSpouseJob(s);
  p.romance = clamp(p.romance + 15);
  s.needs.happiness = clamp(s.needs.happiness + 30);
  s.needs.stress = clamp(s.needs.stress - 10);
  grantLeave(s, 3, startOfDay(s.now));
  unlock(s, 'casamento');
  const f = myMatchOn(s, s.now);
  act(s, 'casamento', `Seu casamento com ${shortName(p)} 💒`, (c.end - s.now) / MIN);
  memory(s, 'casamento', `Casamento com ${shortName(p)} 💍`, `${st.name} para ${w.guests.length + w.extraGuests} convidados.${f ? ` No mesmo dia teve ${matchName(s, f)} — teve convidado escondendo o celular para ver o placar.` : ''}`, '💒', [
    { label: 'Padrinhos', value: w.godparents.map((id) => shortName(s.people.find((x) => x.id === id))).filter(Boolean).join(', ') || '—' },
    { label: 'Custo', value: brl(w.total) },
    { label: 'Presentes', value: brl(gifts) },
  ], 340);
  notify(s, 'Casaram! 💍', `Festa linda! Presentes: ${brl(gifts)}.${snubbed.length ? ` ${snubbed.length} pessoa(s) próxima(s) ficaram chateadas por não serem convidadas.` : ''} ${shortName(p)} trabalha como ${L.spouse.title} e vai dividir as contas.`, 'social');
}

function runHoneymoon(s: GameState, c: Commitment) {
  const h = HONEYMOONS.find((x) => x.id === c.payload?.dest);
  const p = partnerOf(s);
  if (!h || !p || s.relationship.status !== 'casado') return;
  if (!atHome(s)) { notify(s, 'Lua de mel perdida', 'Você não estava em casa para embarcar na lua de mel.', 'alerta'); p.romance = clamp(p.romance - 20); return; }
  p.romance = clamp(p.romance + 20);
  s.needs.stress = clamp(s.needs.stress - 30);
  s.needs.happiness = clamp(s.needs.happiness + 15);
  act(s, 'luademel', c.title, (c.end - s.now) / MIN);
  memory(s, `luademel:${h.id}`, `Lua de mel em ${h.name}`, `Dias inesquecíveis com ${shortName(p)}.`, h.emoji, [{ label: 'Duração', value: `${Math.round((c.end - c.start) / DAY)} noites` }], 190);
}

export function divorce(s: GameState): Res {
  const L = ensureLife(s);
  const p = partnerOf(s);
  if (!p || s.relationship.status !== 'casado') return fail('Você não é casado(a).');
  payAny(s, 3800, 'outros', 'Advogado — divórcio', 6);
  const half = Math.round(s.finance.savings / 2);
  s.finance.savings -= half;
  const inv = s.finance.investments;
  let invLost = 0;
  for (const k of Object.keys(inv) as (keyof typeof inv)[]) { const v = Math.round(inv[k] / 2); inv[k] -= v; invLost += v; }
  const kids = kidsOf(s).filter((k) => ageAt(k.birth, s.now) < 18).length;
  L.alimony = kids ? Math.round(Math.max(s.job?.salary ?? MIN_WAGE, MIN_WAGE) * Math.min(0.3, 0.15 * kids)) : undefined;
  p.role = 'conhecido';
  p.romance = 0;
  p.affinity = clamp(p.affinity - 40);
  s.relationship = { status: 'solteiro', partnerId: null, since: s.now };
  L.marriedAt = undefined;
  L.spouse = undefined;
  L.trying = undefined;
  s.needs.happiness = clamp(s.needs.happiness - 30);
  s.needs.stress = clamp(s.needs.stress + 20);
  return ok(`Divórcio feito. Partilha: ${brl(half + invLost)} da poupança e investimentos.${L.alimony ? ` Pensão alimentícia: ${brl(L.alimony)}/mês.` : ''}`);
}

// ---------- Filhos: gravidez, adoção, escola e rotina ----------

/** Quem gesta (null = o casal precisa de adoção ou reprodução assistida). */
export function carrierFor(s: GameState): 'eu' | 'parceiro' | null {
  const p = partnerOf(s);
  if (!p) return null;
  const me = s.character.gender;
  if (me === 'f' && p.gender === 'm') return 'eu';
  if (me === 'm' && p.gender === 'f') return 'parceiro';
  if (me === 'x') return p.gender === 'f' ? 'parceiro' : 'eu';
  return null;
}

export function canPlanBaby(s: GameState): string | null {
  const L = lifeView(s);
  const p = partnerOf(s);
  if (!p) return 'Precisa de um(a) parceiro(a).';
  if (L.pregnancy) return 'Já tem um bebê a caminho!';
  const rel = s.relationship;
  if (rel.status === 'namorando' && (s.now - rel.since < 365 * DAY || p.romance < 70)) return 'Namorando: precisa de 1 ano juntos e romance 70+.';
  if (p.romance < 55) return `${shortName(p)} não se sente pronto(a) agora (romance 55+).`;
  return null;
}

export function startTrying(s: GameState): Res {
  const why = canPlanBaby(s);
  if (why) return fail(why);
  const L = ensureLife(s);
  if (L.trying) { L.trying = undefined; return ok('Vocês pararam de tentar por enquanto.'); }
  if (!carrierFor(s)) return fail('Para vocês, os caminhos são adoção ou reprodução assistida.');
  L.trying = s.now;
  return ok('Vocês começaram a tentar ter um bebê. Leva alguns meses, em média. ❤️');
}

export function assistedReproduction(s: GameState): Res {
  const why = canPlanBaby(s);
  if (why) return fail(why);
  const p = partnerOf(s)!;
  const carrier = s.character.gender === 'f' ? 'eu' : p.gender === 'f' ? 'parceiro' : null;
  if (!carrier) return fail('Reprodução assistida aqui precisa de alguém para gestar. Considere a adoção.');
  if (!payAny(s, 18000, 'saude', 'Reprodução assistida (ciclo de FIV)', 12)) return fail('Sem saldo nem limite (R$ 18.000).');
  s.needs.stress = clamp(s.needs.stress + 10);
  if (R(s).chance(0.45)) { startPregnancy(s, carrier); return ok('Deu positivo! 🤰'); }
  s.needs.happiness = clamp(s.needs.happiness - 12);
  return ok('Não foi desta vez. A clínica sugere tentar outro ciclo.');
}

function carrierAge(s: GameState, carrier: 'eu' | 'parceiro') {
  return ageAt(carrier === 'eu' ? s.character.birth : partnerOf(s)?.birth ?? s.character.birth, s.now);
}

export function startPregnancy(s: GameState, carrier: 'eu' | 'parceiro') {
  const L = ensureLife(s);
  const r = R(s);
  const due = startOfDay(s.now + 266 * DAY);
  L.trying = undefined;
  L.pregnancy = { start: s.now, due, birthAt: due + r.int(-14, 7) * DAY + r.int(1, 22) * HOUR, carrier, care: 'sus', checkups: 0, missed: 0, layette: [] };
  const p = partnerOf(s);
  if (p) p.romance = clamp(p.romance + 10);
  s.needs.happiness = clamp(s.needs.happiness + 20);
  scheduleCheckup(s);
  const n = kidsOf(s).length + 1;
  memory(s, `gravidez:${n}`, n === 1 ? 'Vamos ser pais! 🤰' : `Bebê nº ${n} a caminho! 🤰`, `O teste deu positivo. Previsão de nascimento: ${fmtDate(due)}.`, '🤰', [], 320);
  pushEv(s, {
    title: 'Deu positivo! 🤰', emoji: '🤰',
    body: `${carrier === 'eu' ? 'Você está grávida' : `${p ? shortName(p) : 'Seu par'} está grávida`}! Previsão: ${fmtDate(due)}. Onde vão fazer o pré-natal e o parto?`,
    options: [
      { label: 'SUS (gratuito)', action: 'gravidez:sus', hint: 'Pré-natal na UBS e parto no hospital público' },
      { label: 'Particular', action: 'gravidez:particular', hint: 'Consultas R$ 350 e parto ~R$ 12.500' },
      { label: `Plano de saúde (${brl(PREGNANCY_PLAN)}/mês)`, action: 'gravidez:plano', hint: 'Carência de 300 dias para o parto!' },
    ],
  });
}

function scheduleCheckup(s: GameState) {
  const g = lifeView(s).pregnancy;
  if (!g) return;
  const at = nextWeekday(s.now + (g.checkups === 0 && !s.commitments.some((c) => c.payload?.life === 'prenatal') ? 7 : 30) * DAY, 10);
  if (at >= g.birthAt - DAY) return;
  addCommit(s, { kind: 'consulta', title: `🤰 Pré-natal (${g.checkups + g.missed + 1}ª consulta)`, start: at, end: at + 2 * HOUR, cityId: myCity(s), blocking: true, payload: { life: 'prenatal' } });
}

function runPrenatal(s: GameState, c: Commitment) {
  const g = lifeView(s).pregnancy;
  if (!g) return;
  const p = partnerOf(s);
  // CLT: a gestante é dispensada para as consultas e o parceiro pode acompanhar até 6 (falta abonada)
  const atWork = !!workWindowAt(s, s.now);
  const excused = atWork && (g.carrier === 'eu' || g.checkups < 6);
  if (!atHome(s) || (atWork && !excused)) {
    g.missed++;
    if (g.carrier === 'parceiro' && p) { p.romance = clamp(p.romance - 6); notify(s, 'Faltou ao pré-natal', `${shortName(p)} foi sozinha à consulta e ficou chateada.`, 'alerta'); }
    else notify(s, 'Consulta perdida', 'Você perdeu uma consulta do pré-natal. Remarcada para o mês que vem.', 'alerta');
  } else {
    g.checkups++;
    if (excused) { grantLeave(s, 1, startOfDay(s.now)); notify(s, 'Falta abonada 🩺', 'Consulta de pré-natal: a CLT garante a dispensa nesse dia.', 'trabalho'); }
    if (g.care === 'particular') payAny(s, 350, 'saude', 'Consulta de pré-natal (particular)');
    if (g.carrier === 'parceiro' && p) p.romance = clamp(p.romance + 4);
    else s.needs.health = clamp(s.needs.health + 5);
    act(s, 'consulta', c.title, 120);
  }
  scheduleCheckup(s);
}

export function buyLayette(s: GameState, itemId: string): Res {
  const g = ensureLife(s).pregnancy;
  const it = LAYETTE.find((x) => x.id === itemId);
  if (!it) return fail('Item não encontrado.');
  if (!g && !lifeView(s).adoption) return fail('Não há bebê a caminho.');
  if (g?.layette.includes(itemId)) return fail('Já comprado.');
  if (!payAny(s, it.price, 'familia', `Enxoval: ${it.name}`, 3)) return fail('Sem saldo nem limite.');
  g?.layette.push(itemId);
  return ok(`${it.emoji} ${it.name} comprado.`);
}

export function babyShower(s: GameState): Res {
  const g = ensureLife(s).pregnancy;
  if (!g) return fail('Não há bebê a caminho.');
  if (g.shower) return fail('O chá de bebê já aconteceu.');
  if (s.now - g.start < 120 * DAY) return fail('O chá de bebê costuma ser a partir do 4º mês.');
  if (!payAny(s, 450, 'familia', 'Chá de bebê')) return fail('Sem saldo (R$ 450).');
  g.shower = true;
  const r = R(s);
  const missing = LAYETTE.filter((x) => !g.layette.includes(x.id));
  const got: string[] = [];
  for (let i = 0; i < 3 && missing.length; i++) {
    const it = missing.splice(r.int(0, missing.length - 1), 1)[0];
    g.layette.push(it.id);
    got.push(it.name);
  }
  for (const p of s.people) if (p.role === 'amigo' || isFamilyRole(p.role)) p.affinity = clamp(p.affinity + 3);
  act(s, 'social', 'Chá de bebê', 240, true);
  memory(s, `cha:${kidsOf(s).length + 1}`, 'Chá de bebê 🍼', `Família e amigos reunidos. Presentes: ${got.join(', ') || 'muito carinho'}.`, '🍼', [], 200);
  return ok(`Chá de bebê! Ganharam: ${got.join(', ') || 'só abraço'}.`);
}

export function babyNameOptions(s: GameState, sex: 'm' | 'f') {
  const r = R(s);
  const pool = [...BABY_NAMES[sex]];
  return Array.from({ length: 3 }, () => pool.splice(r.int(0, pool.length - 1), 1)[0]);
}

export function setBabyName(s: GameState, name: string): Res {
  const g = ensureLife(s).pregnancy;
  if (!g) return fail('Não há bebê a caminho.');
  const n = name.trim().slice(0, 30);
  if (!n) return fail('Escolha um nome.');
  g.name = n;
  return ok(`O bebê vai se chamar ${n}. ❤️`);
}

function birth(s: GameState) {
  const L = ensureLife(s);
  const g = L.pregnancy!;
  const r = R(s);
  const p = partnerOf(s);
  const present = atHome(s) || g.carrier === 'eu';
  // parto
  const cesarea = r.chance(0.55);
  let partoCost = 0;
  if (g.care === 'particular') partoCost = cesarea ? 14000 : 11000;
  if (g.care === 'plano' && (!g.planSince || s.now - g.planSince < 300 * DAY)) {
    partoCost = cesarea ? 14000 : 11000;
    notify(s, 'Carência do plano 😬', 'O plano tinha menos de 300 dias: o parto não foi coberto e saiu como particular.', 'perigo');
  }
  if (partoCost) payAny(s, partoCost, 'saude', `Parto ${cesarea ? 'cesárea' : 'normal'} (${g.care})`, 10);
  const missing = LAYETTE.filter((x) => x.essential && !g.layette.includes(x.id));
  if (missing.length) {
    const extra = Math.round(missing.reduce((a, x) => a + x.price, 0) * 1.3);
    payAny(s, extra, 'familia', 'Enxoval de última hora', 3);
    s.needs.stress = clamp(s.needs.stress + 12);
  }
  const sex = g.sex ?? (r.chance(0.5) ? 'm' : 'f');
  const first = g.name || r.pick(BABY_NAMES[sex]);
  const last = s.character.lastName.split(' ').pop() || 'Silva';
  const kid = makePerson(s, 'filho', { birth: s.now, gender: sex, clubId: s.character.clubId, affinity: present ? 95 : 80 });
  kid.name = `${first} ${last}`;
  kid.emoji = '👶';
  kid.inTorcida = false;
  s.people.push(kid);
  L.kids[kid.id] = { school: 'nenhuma', loyalty: 35 + (g.layette.includes('body-time') ? 12 : 0), games: 0, plan: false };
  L.pregnancy = null;
  s.needs.happiness = clamp(s.needs.happiness + 30);
  const leave = g.carrier === 'eu' ? 120 : 5;
  const got = grantLeave(s, leave, startOfDay(s.now));
  if (p) p.romance = clamp(p.romance + (present ? 15 : -25));
  for (const x of s.people) if (x.role === 'mae' || x.role === 'pai' || x.role === 'avo') x.affinity = clamp(x.affinity + 6);
  memory(s, `nascimento:${kid.id}`, `Nasceu ${first}! 👶`, present ? `Parto ${cesarea ? 'cesárea' : 'normal'}. ${first} chegou com ${r.int(46, 52)} cm e ${(r.int(28, 39) / 10).toFixed(1)} kg.${g.layette.includes('body-time') ? ` Já saiu da maternidade com o body do ${clubById(s.character.clubId).short}.` : ''}` : `Você não estava lá na hora... ${first} nasceu enquanto você estava longe.`, '👶', [
    { label: 'Data', value: fmtDate(s.now) },
    ...(got ? [{ label: 'Licença', value: `${leave} dias (${leave === 120 ? 'maternidade' : 'paternidade'})` }] : []),
  ], 50);
  notify(s, 'Nasceu! 👶', `${kid.name} chegou!${got ? ` Licença de ${leave} dias no trabalho.` : ''} As despesas mensais aumentaram (Finanças).${present ? '' : ' Você perdeu o parto 😞'}`, 'social');
  checkSchoolNeeds(s);
}

export function startAdoption(s: GameState): Res {
  const L = ensureLife(s);
  if (L.adoption) return fail('Processo de adoção já em andamento.');
  if (L.pregnancy) return fail('Esperem o bebê nascer.');
  if (ageAt(s.character.birth, s.now) < 18) return fail('Precisa ter 18 anos ou mais.');
  L.adoption = { since: s.now, stage: 'habilitacao', ready: s.now + 180 * DAY, courses: 0 };
  for (let i = 0; i < 2; i++) {
    const at = nextSaturday(s.now + (7 + i * 14) * DAY, 9);
    addCommit(s, { kind: 'pessoal', title: `📋 Curso preparatório para adoção (${i + 1}/2)`, start: at, end: at + 4 * HOUR, cityId: myCity(s), blocking: true, payload: { life: 'curso-adocao' } });
  }
  return ok('Pedido de habilitação aberto na Vara da Infância. São 2 encontros obrigatórios; a habilitação leva uns 6 meses.');
}

function runAdoptionCourse(s: GameState, c: Commitment) {
  const a = lifeView(s).adoption;
  if (!a) return;
  if (!atHome(s)) {
    a.ready += 60 * DAY;
    notify(s, 'Faltou ao curso de adoção', 'Sem o curso, a habilitação atrasa uns 2 meses. Um novo encontro foi marcado.', 'alerta');
    const at = nextSaturday(s.now + 14 * DAY, 9);
    addCommit(s, { ...c, start: at, end: at + 4 * HOUR });
    return;
  }
  a.courses++;
  act(s, 'curso', c.title, 240);
}

function adoptionStep(s: GameState) {
  const L = ensureLife(s);
  const a = L.adoption;
  if (!a || s.now < a.ready) return;
  const r = R(s);
  if (a.stage === 'habilitacao') {
    if (a.courses < 2) return;
    a.stage = 'fila';
    a.ready = s.now + r.int(120, 540) * DAY;
    notify(s, 'Habilitados para adoção ✅', 'Vocês entraram no Sistema Nacional de Adoção. Agora é aguardar a ligação do fórum.', 'social');
    return;
  }
  const age = r.pick([1, 2, 3, 4, 5, 6, 7, 8]);
  const sex = r.chance(0.5) ? 'm' : 'f';
  const name = r.pick(BABY_NAMES[sex]);
  pushEv(s, {
    title: 'Ligação do fórum 📞', emoji: '🧒',
    body: `${name}, ${age} ano(s), está esperando uma família. Querem conhecer e iniciar a aproximação?`,
    options: [{ label: 'Sim! Queremos conhecer', action: 'adocao:sim' }, { label: 'Ainda não estamos prontos', action: 'adocao:nao', hint: 'Volta para a fila' }],
    data: { age, sex, name },
  });
  a.ready = s.now + 365 * DAY;
}

function welcomeAdopted(s: GameState, age: number, sex: 'm' | 'f', first: string) {
  const L = ensureLife(s);
  const last = s.character.lastName.split(' ').pop() || 'Silva';
  const { y, m, d } = dateParts(s.now);
  const kid = makePerson(s, 'filho', { birth: Date.UTC(y - age, Math.max(0, m - 1 - R(s).int(0, 11)), Math.min(28, d)), gender: sex, clubId: s.character.clubId, affinity: 70 });
  kid.name = `${first} ${last}`;
  kid.emoji = age < 3 ? '👶' : '🧒';
  kid.inTorcida = false;
  s.people.push(kid);
  L.kids[kid.id] = { school: age >= 4 ? 'publica' : 'nenhuma', loyalty: 30, games: 0, plan: false };
  L.adoption = null;
  s.needs.happiness = clamp(s.needs.happiness + 30);
  const leave = s.character.gender === 'f' || !partnerOf(s) ? 120 : 5;
  grantLeave(s, leave, startOfDay(s.now));
  memory(s, `adocao:${kid.id}`, `${first} chegou em casa 🏡`, `Depois de ${Math.round((s.now - kid.birth) / (365 * DAY))} ano(s) esperando, ${first} ganhou uma família. A sua.`, '🧒', [{ label: 'Licença-adotante', value: `${leave} dias` }], 30);
  notify(s, 'Bem-vindo(a) à família! 🏡', `${kid.name} agora é seu filho(a). Licença de ${leave} dias no trabalho.`, 'social');
}

export function setSchool(s: GameState, kidId: string, kind: SchoolKind): Res {
  const L = ensureLife(s);
  const k = L.kids[kidId];
  const p = s.people.find((x) => x.id === kidId);
  if (!k || !p) return fail('Criança não encontrada.');
  const age = ageAt(p.birth, s.now);
  const stage = schoolStage(age);
  if (stage === 'adulto') return fail('Já é adulto(a).');
  if (kind === 'nenhuma' && age >= 4) return fail('A partir dos 4 anos a escola é obrigatória por lei.');
  k.waitlist = false;
  if (kind === 'publica' && stage === 'creche' && !R(s).chance(0.55)) {
    k.school = 'nenhuma';
    k.waitlist = true;
    return ok('Sem vaga na creche pública agora: ficou na fila de espera. Tentamos de novo todo mês.');
  }
  k.school = kind;
  return ok(kind === 'particular' ? `Matrícula na escola particular: ${brl(PRIVATE_SCHOOL[stage])}/mês.` : kind === 'publica' ? 'Matrícula na escola pública. 🎒' : 'Fica em casa por enquanto.');
}

export function setKidPlan(s: GameState, kidId: string): Res {
  const k = ensureLife(s).kids[kidId];
  if (!k) return fail('Criança não encontrada.');
  k.plan = !k.plan;
  return ok(k.plan ? `Plano de saúde infantil: ${brl(KID_HEALTH_PLAN)}/mês.` : 'Plano de saúde cancelado.');
}

export function setChildcare(s: GameState, mode: Childcare): Res {
  const L = ensureLife(s);
  if (mode === 'parceiro' && !partnerOf(s)) return fail('Sem parceiro(a) para ficar com as crianças.');
  if (mode === 'avos' && !grandparentsNear(s).length) return fail('Nenhum avô/avó na sua cidade.');
  L.childcare = mode;
  return ok(mode === 'baba' ? 'Babá contratada por diária (jogos e viagens).' : mode === 'avos' ? 'Os avós ficam com as crianças.' : 'Seu par fica com as crianças.');
}

/** Pais do jogador na mesma cidade (avós das crianças). */
export const grandparentsNear = (s: GameState) => s.people.filter((p) => (p.role === 'mae' || p.role === 'pai') && personCity(p, myCity(s)) === myCity(s));

export function kidTime(s: GameState, kidId: string, football: boolean): Res {
  const L = ensureLife(s);
  const p = s.people.find((x) => x.id === kidId);
  const k = L.kids[kidId];
  if (!p || !k) return fail('Criança não encontrada.');
  if (!atHome(s)) return fail('Você está longe de casa.');
  const age = ageAt(p.birth, s.now);
  p.affinity = clamp(p.affinity + 6);
  p.lastContact = s.now;
  s.needs.happiness = clamp(s.needs.happiness + 5);
  s.needs.stress = clamp(s.needs.stress - 5);
  if (football && !k.decided) k.loyalty = clamp(k.loyalty + 3);
  act(s, 'familia', football ? `Vendo futebol com ${shortName(p)}` : `Brincando com ${shortName(p)}`, 120, true);
  return ok(football ? `${shortName(p)} ${age < 3 ? 'dormiu no seu colo no segundo tempo' : 'gritou gol junto com você'}! ⚽` : `Tarde boa com ${shortName(p)}. ❤️`);
}

export function buyKidShirt(s: GameState, kidId: string): Res {
  const L = ensureLife(s);
  const p = s.people.find((x) => x.id === kidId);
  const k = L.kids[kidId];
  if (!p || !k) return fail('Criança não encontrada.');
  if (!payAny(s, 189, 'futebol', `Camisa infantil do ${clubById(s.character.clubId).short} para ${shortName(p)}`)) return fail('Sem saldo (R$ 189).');
  p.affinity = clamp(p.affinity + 5);
  if (!k.decided) k.loyalty = clamp(k.loyalty + 8);
  return ok(`${shortName(p)} não quer mais tirar a camisa! 👕`);
}

function checkSchoolNeeds(s: GameState) {
  const L = lifeView(s);
  for (const p of kidsOf(s)) {
    const k = L.kids[p.id];
    if (!k) continue;
    const age = ageAt(p.birth, s.now);
    if (k.waitlist && schoolStage(age) === 'creche' && R(s).chance(0.35)) {
      k.waitlist = false;
      k.school = 'publica';
      notify(s, 'Vaga na creche! 🎒', `Saiu a vaga de ${shortName(p)} na creche pública.`, 'social');
    }
    if (age >= 4 && age < 18 && k.school === 'nenhuma') {
      k.school = 'publica';
      k.waitlist = false;
      notify(s, 'Matrícula obrigatória 🏫', `${shortName(p)} fez ${age} anos: escola é obrigatória. Matriculado(a) na rede pública (mude em Perfil › Eventos da vida).`, 'alerta');
    }
  }
}

function decideClub(s: GameState, p: Person, k: KidInfo) {
  const r = R(s);
  const my = s.character.clubId;
  const rivals = s.people.filter((x) => x.id !== p.id && x.clubId !== my && x.affinity >= 55 && (isFamilyRole(x.role) || x.role === 'parceiro'));
  const pull = clamp(k.loyalty + Math.min(20, k.games * 4) - rivals.length * 6, 5, 97);
  if (r.chance(pull / 100)) {
    k.decided = my;
    p.clubId = my;
    s.fan.passion = clamp(s.fan.passion + 4);
    s.needs.happiness = clamp(s.needs.happiness + 12);
    memory(s, `time-filho:${p.id}`, `${shortName(p)} escolheu o ${clubById(my).short}! 💪`, 'Missão cumprida: mais um(a) torcedor(a) na família.', '🧒', [{ label: 'Jogos juntos no estádio', value: String(k.games) }]);
  } else {
    const other = rivals.length ? r.pick(rivals) : undefined;
    const club = other?.clubId ?? r.pick(CLUBS.filter((c) => c.id !== my)).id;
    k.decided = club;
    p.clubId = club;
    s.needs.happiness = clamp(s.needs.happiness - 10);
    notify(s, 'Golpe duro 💔', `${shortName(p)} decidiu torcer para o ${clubById(club).short}${other ? ` por causa de ${shortName(other)}` : ''}.${isRival(club, my) ? ' E é rival!' : ''}`, 'social');
  }
}

/** Quem cuida das crianças quando você sai para o jogo ou viaja. */
function childcareFor(s: GameState, kind: 'jogo' | 'noite') {
  const L = lifeView(s);
  const small = kidsOf(s).filter((k) => ageAt(k.birth, s.now) < 12);
  if (!small.length) return;
  const p = partnerOf(s);
  const partnerAlong = p && s.bookings.some((b) => b.companions.includes(p.id) && (b.status === 'em-andamento' || (b.status === 'concluida' && s.now - b.actualArrive < 2 * DAY)));
  let mode = L.childcare;
  if (mode === 'parceiro' && (!p || partnerAlong)) mode = grandparentsNear(s).length ? 'avos' : 'baba';
  if (mode === 'avos' && !grandparentsNear(s).length) mode = 'baba';
  if (mode === 'parceiro' && p) p.romance = clamp(p.romance - (kind === 'noite' ? 3 : 2));
  else if (mode === 'avos') for (const g of grandparentsNear(s)) g.affinity = clamp(g.affinity - (kind === 'noite' ? 1.5 : 0.8));
  else payAny(s, (kind === 'noite' ? 170 : 95) * Math.min(3, small.length), 'familia', `Babá (${kind === 'noite' ? 'pernoite' : 'dia de jogo'})`);
  for (const k of small) k.affinity = clamp(k.affinity - (kind === 'noite' ? 1.5 : 0.5));
}

// ---------- Marcos: aniversários, bodas, convites e perdas ----------

function birthdayToday(birth: number, t: number) {
  const a = dateParts(birth), b = dateParts(t);
  return a.m === b.m && a.d === b.d;
}

function marksOnce(s: GameState, key: string) {
  const L = ensureLife(s);
  if (L.marks[key]) return false;
  L.marks[key] = s.now;
  return true;
}

function milestones(s: GameState) {
  const L = ensureLife(s);
  const { y } = dateParts(s.now);
  const today = startOfDay(s.now);
  if (birthdayToday(s.character.birth, today) && marksOnce(s, `aniv:${y}`)) {
    const age = ageAt(s.character.birth, s.now);
    pushEv(s, {
      title: `${age} anos! 🎂`, emoji: '🎂', body: 'Hoje é seu aniversário. Como vai comemorar?',
      options: [...BIRTHDAY_PARTIES.map((b) => ({ label: `${b.emoji} ${b.name}${b.cost ? ` (${brl(b.cost)})` : ''}`, action: `aniv:${b.id}` })), { label: 'Deixar passar', action: 'aniv:nada' }],
      data: { age },
    });
    return;
  }
  const p = partnerOf(s);
  if (p && birthdayToday(p.birth, today) && marksOnce(s, `aniv-par:${y}`)) {
    pushEv(s, {
      title: `Aniversário de ${shortName(p)} 🎁`, emoji: '🎁', body: 'Não vai esquecer, né?',
      options: [{ label: 'Jantar surpresa (R$ 240)', action: 'aniv-par:jantar' }, { label: 'Presente caprichado (R$ 180)', action: 'aniv-par:presente' }, { label: 'Só um parabéns', action: 'aniv-par:nada' }],
      data: { personId: p.id },
    });
    return;
  }
  if (s.relationship.status === 'casado' && L.marriedAt && birthdayToday(L.marriedAt, today) && s.now - L.marriedAt > 300 * DAY && marksOnce(s, `bodas:${y}`)) {
    const n = ageAt(L.marriedAt, s.now);
    pushEv(s, {
      title: `${n} ano(s) de casados 💞`, emoji: '💞', body: `Bodas${ANNIVERSARY_NAMES[n] ? ` de ${ANNIVERSARY_NAMES[n]}` : ''}! Como vão comemorar?`,
      options: [{ label: 'Jantar especial (R$ 260)', action: 'bodas:jantar' }, { label: 'Fim de semana fora (R$ 1.600)', action: 'bodas:viagem' }, { label: 'Ver o jogo juntos em casa', action: 'bodas:casa' }],
      data: { years: n },
    });
    return;
  }
  for (const k of kidsOf(s)) {
    const age = ageAt(k.birth, s.now);
    if (age >= 1 && age <= 14 && birthdayToday(k.birth, today) && marksOnce(s, `kid-aniv:${k.id}:${y}`)) {
      pushEv(s, {
        title: `${shortName(k)} faz ${age} ano(s)! 🎈`, emoji: '🎈', body: 'Festinha?',
        options: [{ label: `Festa com tema do ${clubById(s.character.clubId).short} (R$ 1.600)`, action: 'kid-aniv:festa' }, { label: 'Bolo em casa (R$ 180)', action: 'kid-aniv:bolo' }, { label: 'Passar em branco', action: 'kid-aniv:nada' }],
        data: { personId: k.id, age },
      });
      return;
    }
  }
  const friend = s.people.find((x) => x.role !== 'filho' && x.id !== p?.id && x.affinity >= 58 && ['amigo', 'irmao', 'primo', 'mae', 'pai', 'avo'].includes(x.role) && birthdayToday(x.birth, today));
  if (friend && marksOnce(s, `festa:${friend.id}:${y}`)) {
    pushEv(s, {
      title: `Festa de ${shortName(friend)} 🎉`, emoji: '🎉', body: `${shortName(friend)} faz aniversário e chamou você para comemorar hoje às 20h.`,
      options: [{ label: 'Ir (presente R$ 90)', action: 'festa:ir' }, { label: 'Mandar mensagem', action: 'festa:msg' }, { label: 'Não vou', action: 'festa:nao' }],
      data: { personId: friend.id },
    });
    return;
  }
  // convites de casamento e formatura de amigos/parentes
  const r = R(s);
  if (r.chance(0.012)) {
    const pool = s.people.filter((x) => (x.role === 'amigo' || x.role === 'primo' || x.role === 'irmao') && x.affinity >= 50 && ageAt(x.birth, s.now) >= 20);
    if (pool.length) {
      const x = r.pick(pool);
      const wed = r.chance(0.55);
      const date = nextSaturday(s.now + r.int(20, 50) * DAY, wed ? 17 : 19);
      const f = myMatchOn(s, date);
      pushEv(s, wed ? {
        title: `${shortName(x)} vai casar! 💌`, emoji: '💌', body: `Convite para ${fmtDate(date)}.${f ? ` ⚠️ Seu time joga nesse dia (${matchName(s, f)}).` : ''}${x.affinity >= 75 ? ' E quer você como padrinho/madrinha!' : ''}`,
        options: [...(x.affinity >= 75 ? [{ label: 'Aceitar ser padrinho/madrinha (R$ 700)', action: 'conv:padrinho' }] : []), { label: 'Confirmar presença (presente R$ 250)', action: 'conv:ir' }, { label: 'Não vou poder', action: 'conv:nao' }],
        data: { personId: x.id, date, kind: 'casamento' },
      } : {
        title: `Formatura de ${shortName(x)} 🎓`, emoji: '🎓', body: `${shortName(x)} se forma e convidou você para o baile em ${fmtDate(date)}.${f ? ` ⚠️ Seu time joga nesse dia (${matchName(s, f)}).` : ''}`,
        options: [{ label: 'Ir ao baile (convite R$ 180)', action: 'conv:ir' }, { label: 'Mandar parabéns', action: 'conv:nao' }],
        data: { personId: x.id, date, kind: 'formatura' },
      });
    }
  }
}

/** Saúde dos parentes mais velhos: internação, perda, luto e herança. */
function healthOfRelatives(s: GameState) {
  const L = ensureLife(s);
  const r = R(s);
  for (const [id, at] of Object.entries(L.sick)) {
    const p = s.people.find((x) => x.id === id);
    if (!p) { delete L.sick[id]; continue; }
    if (s.now >= at) {
      delete L.sick[id];
      if (r.chance(0.65)) return loss(s, p);
      notify(s, 'Alta do hospital 🙏', `${shortName(p)} teve alta e está se recuperando em casa.`, 'social');
    }
  }
  for (const p of s.people) {
    if (!['avo', 'pai', 'mae', 'tio'].includes(p.role) || L.sick[p.id]) continue;
    const age = ageAt(p.birth, s.now);
    if (age < 55) continue;
    if (!r.chance(yearlyMortality(age) / 365)) continue;
    if (r.chance(0.55)) {
      L.sick[p.id] = s.now + r.int(3, 18) * DAY;
      pushEv(s, {
        title: `${shortName(p)} foi internado(a) 🏥`, emoji: '🏥', body: `${shortName(p)}, ${age} anos, foi internado(a) em ${cityById(personCity(p, myCity(s))).name}. A família pede para você ir.`,
        options: [{ label: 'Ir ao hospital visitar', action: 'hosp:visitar' }, { label: 'Ligar e mandar mensagem', action: 'hosp:ligar' }],
        data: { personId: p.id },
      });
    } else return loss(s, p);
    return;
  }
}

function loss(s: GameState, p: Person) {
  const L = ensureLife(s);
  const r = R(s);
  const age = ageAt(p.birth, s.now);
  const close = p.role === 'pai' || p.role === 'mae';
  L.lost.push({ id: p.id, name: p.name, role: p.role, emoji: p.emoji, birth: p.birth, died: s.now, clubId: p.clubId });
  const aff = p.affinity;
  s.needs.happiness = clamp(s.needs.happiness - Math.max(15, aff * (close ? 0.6 : 0.4)));
  s.needs.stress = clamp(s.needs.stress + (close ? 25 : 14));
  L.grief = { until: s.now + (close ? 60 : 30) * DAY, name: shortName(p) };
  const leave = ['pai', 'mae', 'avo'].includes(p.role) ? grantLeave(s, 2, startOfDay(s.now)) : 0;
  const siblings = s.people.filter((x) => x.role === 'irmao').length;
  if (close) payAny(s, Math.round(5200 / (1 + siblings)), 'familia', `Funeral de ${shortName(p)} (sua parte)`, 3);
  if (['avo', 'pai', 'mae'].includes(p.role) && r.chance(0.45)) {
    const amount = Math.round((r.int(3, 40) * 1000) / (1 + siblings) / (p.role === 'avo' ? 2 : 1));
    L.inheritance = { amount: (L.inheritance?.amount ?? 0) + amount, at: s.now + 120 * DAY, from: shortName(p) };
  }
  const shared = p.clubId === s.character.clubId;
  memory(s, `luto:${p.id}`, `Em memória de ${shortName(p)} 🕊️`, `${p.name} partiu aos ${age} anos.${shared ? ` Torcia para o ${clubById(p.clubId).short} e foi quem fez você amar esse time.` : ` Torcia para o ${clubById(p.clubId).short}, e mesmo assim a resenha era boa.`}`, '🕊️', [
    { label: 'Vínculo', value: p.role },
    { label: 'Nascimento', value: fmtDate(p.birth) },
  ], 220);
  const where = personCity(p, myCity(s));
  const far = where !== s.location.cityId || !!s.location.transit;
  pushEv(s, {
    title: `${shortName(p)} faleceu 🕊️`, emoji: '🕊️',
    body: `Uma notícia triste: ${p.name} faleceu aos ${age} anos. O velório é amanhã em ${cityById(where).name}.${leave ? ' Você tem 2 dias de licença-nojo no trabalho.' : ''}`,
    options: far
      ? [{ label: 'Viajar para o velório (~R$ 350)', action: 'luto:viajar' }, { label: 'Não vou conseguir ir', action: 'luto:nao' }]
      : [{ label: 'Ir ao velório', action: 'luto:ir' }, { label: 'Não vou conseguir ir', action: 'luto:nao' }],
    data: { name: shortName(p) },
  });
  removePerson(s, p.id);
}

/** Resolve escolhas dos eventos da vida (null = não é deste módulo). */
export function resolveLifeEvent(s: GameState, action: string, data: Record<string, string | number> | undefined, startActivity: (kind: string, label: string, minutes: number) => void): string | null {
  const [ns, opt] = action.split(':');
  const L = () => ensureLife(s);
  const person = data?.personId ? s.people.find((p) => p.id === data.personId) : undefined;
  const fam = () => s.people.filter((p) => isFamilyRole(p.role) || p.role === 'parceiro');
  switch (ns) {
    case 'gravidez': {
      const g = L().pregnancy;
      if (!g) return '';
      g.care = opt as Pregnancy['care'];
      if (g.care === 'plano') g.planSince = s.now;
      return g.care === 'plano' ? 'Plano contratado. Atenção: o parto só é coberto depois de 300 dias.' : g.care === 'particular' ? 'Pré-natal particular: consultas de R$ 350.' : 'Pré-natal pelo SUS na UBS do bairro.';
    }
    case 'nome': return setBabyName(s, opt).msg;
    case 'formatura': {
      const def = degreeById(String(data?.degreeId));
      if (opt === 'baile') {
        if (!payAny(s, 2800, 'educacao', 'Baile de formatura', 6)) return 'Sem saldo nem limite para o baile.';
        for (const p of fam()) p.affinity = clamp(p.affinity + 6);
        s.needs.happiness = clamp(s.needs.happiness + 15);
        startActivity('formatura', `Formatura de ${def?.name ?? 'curso'}`, 360);
        return 'Noite inesquecível! A família toda emocionada. 🎓';
      }
      if (opt === 'colacao') {
        for (const p of fam()) p.affinity = clamp(p.affinity + 4);
        startActivity('formatura', 'Colação de grau', 180);
        return 'Colação de grau com a família na plateia. 👏';
      }
      return 'Diploma retirado na secretaria.';
    }
    case 'aniv': {
      const b = BIRTHDAY_PARTIES.find((x) => x.id === opt);
      if (!b) { s.needs.happiness = clamp(s.needs.happiness - 3); return 'Aniversário discreto.'; }
      if (!payAny(s, b.cost, 'lazer', `Aniversário: ${b.name}`)) return 'Sem saldo para a comemoração.';
      const who = s.people.filter((p) => p.role !== 'rival' && p.role !== 'conhecido' && (b.who === 'todos' || (b.who === 'familia' ? isFamilyRole(p.role) || p.role === 'parceiro' : p.affinity >= 55)));
      for (const p of who) { p.affinity = clamp(p.affinity + b.aff); p.lastContact = s.now; }
      s.needs.happiness = clamp(s.needs.happiness + b.happy);
      const pix = Math.round(who.filter((p) => isFamilyRole(p.role)).length * R(s).int(40, 150));
      if (pix) earn(s, pix, 'outros', 'Pix de aniversário da família');
      startActivity('social', b.name, b.minutes);
      const age = Number(data?.age);
      if ([18, 21, 25, 30, 35, 40, 50, 60, 70].includes(age)) memory(s, `aniv:${age}`, `${age} anos! 🎂`, `${b.name} com ${who.length} pessoa(s).`, b.emoji);
      return `${b.emoji} ${who.length} pessoa(s) vieram${pix ? `; ganhou ${brl(pix)} de Pix` : ''}!`;
    }
    case 'aniv-par': {
      if (!person) return '';
      if (opt === 'jantar') { if (!payAny(s, 240, 'lazer', 'Jantar de aniversário')) return 'Sem saldo.'; person.romance = clamp(person.romance + 12); startActivity('social', 'Jantar surpresa', 180); return 'Surpresa perfeita! ❤️'; }
      if (opt === 'presente') { if (!payAny(s, 180, 'compras', 'Presente de aniversário')) return 'Sem saldo.'; person.romance = clamp(person.romance + 7); return 'Adorou o presente!'; }
      person.romance = clamp(person.romance - 12);
      return 'Só um parabéns... ficou um clima estranho.';
    }
    case 'bodas': {
      const p = partnerOf(s);
      if (!p) return '';
      const years = Number(data?.years);
      if (opt === 'jantar') { if (!payAny(s, 260, 'lazer', 'Jantar de bodas')) return 'Sem saldo.'; p.romance = clamp(p.romance + 12); startActivity('social', 'Jantar de bodas', 180); }
      else if (opt === 'viagem') { if (!payAny(s, 1600, 'viagens', 'Fim de semana de bodas', 3)) return 'Sem saldo nem limite.'; p.romance = clamp(p.romance + 22); s.needs.stress = clamp(s.needs.stress - 15); }
      else p.romance = clamp(p.romance + (myMatchOn(s, s.now) ? 3 : -6));
      if ([1, 5, 10, 25].includes(years)) memory(s, `bodas:${years}`, `Bodas${ANNIVERSARY_NAMES[years] ? ` de ${ANNIVERSARY_NAMES[years]}` : ''} 💞`, `${years} ano(s) de casados com ${shortName(p)}.`, '💞', [], 340);
      return opt === 'casa' ? (myMatchOn(s, s.now) ? 'Pipoca, sofá e jogo. Do jeito de vocês. ⚽❤️' : 'Não tinha jogo... e ficou parecendo descaso.') : 'Comemoração linda! 💞';
    }
    case 'kid-aniv': {
      if (!person) return '';
      const k = L().kids[person.id];
      if (opt === 'festa') {
        if (!payAny(s, 1600, 'familia', `Festa de ${shortName(person)}`, 3)) return 'Sem saldo nem limite.';
        person.affinity = clamp(person.affinity + 12);
        if (k && !k.decided) k.loyalty = clamp(k.loyalty + 6);
        for (const p of fam()) p.affinity = clamp(p.affinity + 3);
        startActivity('social', `Festa de ${shortName(person)}`, 240);
        memory(s, `kid-festa:${person.id}:${data?.age}`, `Festa de ${data?.age} anos de ${shortName(person)} 🎈`, `Tema: ${clubById(s.character.clubId).name}. Bolo com escudo e tudo.`, '🎈');
        return 'Festa do time! A criançada amou. 🎈';
      }
      if (opt === 'bolo') { payAny(s, 180, 'familia', 'Bolo de aniversário'); person.affinity = clamp(person.affinity + 6); return 'Parabéns em casa, com velinha e tudo. 🎂'; }
      person.affinity = clamp(person.affinity - 10);
      return `${shortName(person)} ficou triste...`;
    }
    case 'festa': {
      if (!person) return '';
      if (opt === 'ir') {
        const at = startOfDay(s.now) + 20 * HOUR;
        if (s.now > at + 2 * HOUR) return 'A festa já acabou.';
        if (!payAny(s, 90, 'compras', `Presente para ${shortName(person)}`)) return 'Sem saldo para o presente.';
        addCommit(s, { kind: 'social', title: `🎉 Aniversário de ${shortName(person)}`, start: Math.max(at, s.now + 15 * MIN), end: at + 3.5 * HOUR, cityId: personCity(person, myCity(s)), blocking: true, payload: { life: 'festa', person: person.id } });
        return 'Presença confirmada às 20h (está na agenda).';
      }
      if (opt === 'msg') { person.affinity = clamp(person.affinity + 1); return 'Mensagem enviada. 🎈'; }
      person.affinity = clamp(person.affinity - 5);
      return `${shortName(person)} sentiu sua falta.`;
    }
    case 'conv': {
      if (!person) return '';
      const date = Number(data?.date);
      const wed = data?.kind === 'casamento';
      if (opt === 'nao') { person.affinity = clamp(person.affinity - (wed ? 6 : 2)); return 'Você recusou o convite.'; }
      const cost = opt === 'padrinho' ? 700 : wed ? 250 : 180;
      if (!payAny(s, cost, 'compras', wed ? `Presente de casamento — ${shortName(person)}` : `Convite de formatura — ${shortName(person)}`)) return 'Sem saldo.';
      addCommit(s, { kind: 'social', title: wed ? `💌 Casamento de ${shortName(person)}${opt === 'padrinho' ? ' (padrinho/madrinha)' : ''}` : `🎓 Formatura de ${shortName(person)}`, start: date, end: date + 6 * HOUR, cityId: personCity(person, myCity(s)), blocking: true, payload: { life: 'festa', person: person.id, bonus: opt === 'padrinho' ? 15 : 8, kind: String(data?.kind) } });
      return `Presença confirmada para ${fmtDate(date)} (na agenda).`;
    }
    case 'hosp': {
      if (!person) return '';
      if (opt === 'visitar') {
        const far = personCity(person, myCity(s)) !== s.location.cityId;
        if (far && !payAny(s, 350, 'viagens', `Viagem para visitar ${shortName(person)}`)) return 'Sem saldo para a viagem.';
        person.affinity = clamp(person.affinity + 10);
        L().marks[`visitou:${person.id}`] = s.now;
        startActivity('familia', `Visitando ${shortName(person)} no hospital`, far ? 20 * 60 : 180);
        return 'Você ficou ao lado e conversaram bastante. ❤️';
      }
      person.affinity = clamp(person.affinity + 2);
      return 'Você ligou e mandou força.';
    }
    case 'luto': {
      if (opt === 'nao') {
        s.needs.stress = clamp(s.needs.stress + 8);
        for (const p of fam()) p.affinity = clamp(p.affinity - 4);
        return 'A família sentiu sua ausência.';
      }
      if (opt === 'viajar' && !payAny(s, 350, 'viagens', 'Viagem para o velório')) return 'Sem saldo para a viagem.';
      for (const p of fam()) p.affinity = clamp(p.affinity + 5);
      startActivity('familia', `Velório de ${data?.name ?? ''}`, opt === 'viajar' ? 24 * 60 : 6 * 60);
      return 'Você esteve com a família na despedida. 🕊️';
    }
    case 'adocao': {
      if (opt === 'sim') { welcomeAdopted(s, Number(data?.age), data?.sex === 'f' ? 'f' : 'm', String(data?.name)); return 'Depois da aproximação, a guarda saiu! 🏡'; }
      const a = L().adoption;
      if (a) a.ready = s.now + R(s).int(90, 240) * DAY;
      return 'Vocês continuam na fila.';
    }
  }
  return null;
}

function runParty(s: GameState, c: Commitment) {
  const p = s.people.find((x) => x.id === c.payload?.person);
  if (!p) return;
  if (s.location.transit || s.location.cityId !== c.cityId) { p.affinity = clamp(p.affinity - 8); notify(s, 'Você não foi 😕', `${shortName(p)} esperava você em "${c.title}".`, 'alerta'); return; }
  p.affinity = clamp(p.affinity + Number(c.payload?.bonus ?? 8));
  p.lastContact = s.now;
  s.needs.happiness = clamp(s.needs.happiness + 6);
  act(s, 'social', c.title, (c.end - s.now) / MIN);
  if (c.payload?.bonus === 15) memory(s, `padrinho:${p.id}`, `Padrinho/madrinha de ${shortName(p)} 💐`, 'Subiu no altar ao lado de um dos seus.', '💐');
}

/** Compromissos marcados por este módulo (payload.life). */
export function runLifeCommitment(s: GameState, c: Commitment) {
  switch (c.payload?.life) {
    case 'aula': return runClass(s, c);
    case 'casamento': return runWedding(s, c);
    case 'luademel': return runHoneymoon(s, c);
    case 'prenatal': return runPrenatal(s, c);
    case 'curso-adocao': return runAdoptionCourse(s, c);
    case 'festa': return runParty(s, c);
    case 'escola': {
      const p = s.people.find((x) => x.id === c.payload?.person);
      if (!p) return;
      if (!atHome(s) || workWindowAt(s, s.now)) { p.affinity = clamp(p.affinity - 5); notify(s, 'Reunião de pais perdida', `Você não foi à reunião da escola de ${shortName(p)}.`, 'alerta'); return; }
      p.affinity = clamp(p.affinity + 5);
      act(s, 'familia', c.title, (c.end - c.start) / MIN);
      return;
    }
  }
}

// ---------- Rotina diária ----------

export function lifeDaily(s: GameState) {
  const L = ensureLife(s);
  const { d, m } = dateParts(s.now);
  const r = R(s);
  // estudos
  for (const e of [...L.studies]) {
    if (e.paused) continue;
    const def = degreeById(e.degreeId);
    if (!def) continue;
    if (d === 1 && e.aid === 'fies') e.financed += def.monthly;
    const left = semesterEnd(e) - s.now;
    if (left > 11 * DAY && left <= 12 * DAY) notify(s, 'Semana de provas chegando 📚', `${def.name}: nota prevista ${gradeForecast(s, e).toFixed(1)}. Estude mais para garantir.`, 'info');
    if (s.now >= semesterEnd(e)) evaluateSemester(s, e);
  }
  scheduleClasses(s);
  s.commitments = s.commitments.filter((c) => !(c.payload?.life === 'aula' && c.done && c.end < s.now - 2 * DAY));
  // família
  if (L.trying) {
    const carrier = carrierFor(s);
    if (!carrier || !partnerOf(s)) L.trying = undefined;
    else {
      const age = carrierAge(s, carrier);
      const f = age < 30 ? 1 : age < 35 ? 0.85 : age < 40 ? 0.55 : age < 45 ? 0.2 : 0.03;
      if (r.chance(0.0085 * f * (0.4 + s.needs.health / 100))) startPregnancy(s, carrier);
    }
  }
  const g = L.pregnancy;
  if (g) {
    const weeks = (s.now - g.start) / (7 * DAY);
    if (weeks >= 20 && !g.sex) {
      g.sex = r.chance(0.5) ? 'm' : 'f';
      const names = babyNameOptions(s, g.sex);
      pushEv(s, { title: `Ultrassom: é ${g.sex === 'm' ? 'menino' : 'menina'}! ${g.sex === 'm' ? '💙' : '💗'}`, emoji: '🩻', body: 'Já pensaram no nome?', options: [...names.map((n) => ({ label: n, action: `nome:${n}` })), { label: 'Decidir depois (Eventos da vida)', action: 'ok' }] });
    }
    if (g.carrier === 'eu') { s.needs.energy = clamp(s.needs.energy - (weeks > 28 ? 6 : 3)); s.needs.sleep = clamp(s.needs.sleep - (weeks > 30 ? 4 : 1)); }
    if (startOfDay(s.now) >= startOfDay(g.birthAt)) birth(s);
  }
  adoptionStep(s);
  // recém-nascidos: noites mal dormidas
  const babies = kidsOf(s).filter((k) => s.now - k.birth < 180 * DAY);
  if (babies.length && atHome(s)) {
    const help = (partnerOf(s) ? 0.5 : 1) * (grandparentsNear(s).length ? 0.8 : 1);
    s.needs.sleep = clamp(s.needs.sleep - 14 * help);
    s.needs.energy = clamp(s.needs.energy - 5 * help);
    s.needs.stress = clamp(s.needs.stress + 1.5 * help);
    s.needs.happiness = clamp(s.needs.happiness + 1);
  }
  // pernoite longe de casa e jogos no estádio: quem fica com as crianças
  if (s.location.cityId !== myCity(s) || s.location.transit) {
    childcareFor(s, 'noite');
    const p = partnerOf(s);
    if (p && s.relationship.status === 'casado' && !s.bookings.some((b) => b.companions.includes(p.id) && b.status === 'em-andamento')) p.romance = clamp(p.romance - 1);
  }
  const yStart = startOfDay(s.now) - DAY;
  for (const e of s.matchLog) {
    if (e.how !== 'estadio' || e.t < yStart || e.t >= yStart + DAY) continue;
    const ticket = s.tickets.find((t) => t.fixtureId === e.fixtureId);
    const kidsAlong = kidsOf(s).filter((k) => ticket?.companions.includes(k.id));
    for (const k of kidsAlong) {
      const info = L.kids[k.id];
      if (!info) continue;
      info.games++;
      if (!info.decided) info.loyalty = clamp(info.loyalty + 12);
      k.affinity = clamp(k.affinity + 8);
      kidMatchReaction(s, k, info, e, true);
      if (info.games === 1) memory(s, `primeiro-jogo-filho:${k.id}`, `Primeiro jogo de ${shortName(k)} no estádio 🏟️`, `${ageAt(k.birth, s.now)} anos, de mãos dadas com você na arquibancada.`, '🧒');
    }
    if (!kidsAlong.length && atHome(s)) childcareFor(s, 'jogo');
  }
  // jogos vistos em casa/bar: o pequeno reage junto (se estiver em casa)
  for (const e of s.matchLog) {
    if (e.how === 'estadio' || e.how === 'perdeu' || e.t < yStart || e.t >= yStart + DAY || !atHome(s)) continue;
    for (const k of kidsOf(s)) {
      const info = L.kids[k.id];
      if (info && e.how !== 'bar') kidMatchReaction(s, k, info, e, false);
    }
  }
  for (const k of kidsOf(s)) {
    const info = L.kids[k.id];
    if (!info) continue;
    if (!info.decided && ageAt(k.birth, s.now) >= 6) decideClub(s, k, info);
    if (s.now - k.lastContact > 4 * DAY && atHome(s)) k.affinity = clamp(k.affinity - 0.15);
  }
  if (d === 1) checkSchoolNeeds(s);
  if ([3, 5, 8, 10].includes(m) && d === 12) {
    for (const k of kidsOf(s)) {
      const info = L.kids[k.id];
      if (!info || info.school === 'nenhuma' || ageAt(k.birth, s.now) < 4 || ageAt(k.birth, s.now) >= 18) continue;
      const at = nextWeekday(s.now + 3 * DAY, 19);
      addCommit(s, { kind: 'familia', title: `🏫 Reunião de pais — ${shortName(k)}`, start: at, end: at + 1.5 * HOUR, cityId: myCity(s), blocking: true, payload: { life: 'escola', person: k.id } });
    }
  }
  // casamento: renda do cônjuge dividindo as contas
  if (d === 5 && s.relationship.status === 'casado' && L.spouse) {
    const part = Math.round(L.spouse.salary * 0.3);
    earn(s, part, 'outros', `${shortName(partnerOf(s))} — parte das contas da casa`);
  }
  if (L.wedding?.status === 'planejando') {
    const days = Math.round((startOfDay(L.wedding.date) - startOfDay(s.now)) / DAY);
    if (days === 7 || days === 1) notify(s, days === 1 ? 'Amanhã é o grande dia! 💒' : 'Falta 1 semana para o casamento 💒', `Às 16h. Esteja em ${cityById(myCity(s)).name}!`, 'social');
    if (days > 0 && days < 30) s.needs.stress = clamp(s.needs.stress + 0.5);
  }
  // marcos e perdas
  milestones(s);
  healthOfRelatives(s);
  if (L.grief && s.now < L.grief.until) s.needs.happiness = clamp(s.needs.happiness - 0.6);
  else if (L.grief) L.grief = undefined;
  if (L.inheritance && s.now >= L.inheritance.at) {
    earn(s, L.inheritance.amount, 'outros', `Herança — inventário de ${L.inheritance.from}`);
    notify(s, 'Inventário concluído', `Sua parte da herança de ${L.inheritance.from}: ${brl(L.inheritance.amount)}.`, 'dinheiro');
    L.inheritance = undefined;
  }
}

// ---------- Contas mensais ----------

/** Mensalidades, escola, filhos, planos e pensão (entra em monthlyBills). */
export function lifeBills(s: GameState): Omit<Bill, 'id' | 'due' | 'paid' | 'overdueDays' | 'fine'>[] {
  const L = lifeView(s);
  const out: Omit<Bill, 'id' | 'due' | 'paid' | 'overdueDays' | 'fine'>[] = [];
  for (const e of L.studies) {
    if (e.paused) continue;
    const def = degreeById(e.degreeId);
    const v = def ? netMonthly(def, e) : 0;
    if (def && v > 0) out.push({ kind: 'curso', name: `Mensalidade — ${def.name}${e.aid === 'prouni50' ? ' (ProUni 50%)' : ''}`, amount: v });
  }
  if (L.pregnancy?.care === 'plano') out.push({ kind: 'outros', name: 'Plano de saúde (gestante)', amount: PREGNANCY_PLAN });
  let basic = 0, n = 0;
  for (const p of kidsOf(s)) {
    const age = ageAt(p.birth, s.now);
    if (age >= 18) continue;
    const k = L.kids[p.id];
    basic += kidBasicCost(age);
    n++;
    if (k?.school === 'particular') out.push({ kind: 'filhos', name: `Escola particular — ${shortName(p)}`, amount: PRIVATE_SCHOOL[schoolStage(age)] });
    if (k?.plan) out.push({ kind: 'filhos', name: `Plano de saúde — ${shortName(p)}`, amount: KID_HEALTH_PLAN });
    if (age < 4 && k?.school === 'nenhuma' && s.job && !(L.childcare === 'avos' && grandparentsNear(s).length)) out.push({ kind: 'filhos', name: `Babá mensal — ${shortName(p)} (sem creche)`, amount: 1900 });
  }
  if (n) out.push({ kind: 'filhos', name: `Despesas com filhos (${n}): fraldas, comida, roupas`, amount: basic });
  if (L.alimony) out.push({ kind: 'filhos', name: 'Pensão alimentícia', amount: L.alimony });
  return out;
}

/** Agenda da vida nos próximos dias com conflitos com jogos do seu time. */
export function lifeAgenda(s: GameState, days = 21) {
  const my = s.character.clubId;
  return s.commitments
    .filter((c) => c.payload?.life && !c.done && c.start >= s.now && c.start < s.now + days * DAY)
    .sort((a, b) => a.start - b.start)
    .map((c) => {
      const clash = s.league.fixtures.find((f) => (f.home === my || f.away === my) && overlaps(c.start, c.end, f.kickoff - 90 * MIN, f.kickoff + 2.5 * HOUR));
      return { c, clash };
    });
}
