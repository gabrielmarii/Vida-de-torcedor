// Saúde e rotina: condicionamento físico, academia, sono (horas e qualidade),
// doenças, lesões, saúde mental, remédios, planos de saúde/SUS, consultas,
// atestados (com INSS após 15 dias) e hábitos (álcool e cigarro).
//
// Integra com: necessidades (sim.updateNeeds → healthNeeds), virada do dia
// (sim.daily → healthDaily), trabalho (atestado = folga paga; desempenho),
// alimentação (dieta → peso; nutricionista), finanças (mensalidades e
// farmácia), viagens (avisos e sono no trajeto) e dia de jogo (estádio doente,
// bebida, pressão alta em clássico, atestado flagrado).

import { cityById } from '../data/cities';
import { countryOf } from '../data/international';
import { homeRest } from './housing';
import { daySummary, seasonOf } from './climate';
import { isClassic } from './league';
import {
  AGE_BANDS, COMPANY_PLAN_SALARY, CONDITIONS, DAY_PASS, ER_PRIVATE, GYMS, MEDS, PACK_PRICE, PLANS, TELE_PRIVATE, VISITS, WORKOUTS,
  condDef, gymById, medById, planDef, visitById, workoutById,
  type ConditionDef, type DrinkHabit, type GymId, type PlanId, type Specialist, type Workout,
} from '../data/health';
import { cityFoodFactor } from './food';
import { charge, earn } from './finance';
import { hashSeed } from './rng';
import { chargeAny, doTimedAction, startActivity, stayAt, type Status } from './sim';
import { DAY, HOUR, MIN, ageAt, dateParts, dayKey, fmtDate, fmtTime, fromDayKey, hourOf, minuteOfDay, startOfDay } from './time';
import type { Commitment, GameState, Needs } from './types';
import { R, brl, clamp, notify, uid } from './util';
import { dayPay, shiftHours, shiftOn } from './work';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

// ---------- Estado ----------

export interface Condition {
  id: string;
  defId: string;
  since: number;
  until: number;
  /** duração original em dias (base para remédios que encurtam) */
  total: number;
  diagnosed: boolean;
  /** alívio de sintomas até (remédio) */
  relief?: number;
  /** última dose do tratamento (remédio de receita ou contínuo) */
  lastDose?: number;
}

export interface Night { day: string; hours: number; quality: number }

export interface HealthState {
  fitness: number;
  weight: number;
  height: number;
  gym: GymId;
  gymSince: number;
  plan: PlanId;
  planSince: number;
  conditions: Condition[];
  history: { t: number; defId: string; days: number }[];
  meds: Record<string, number>;
  /** receitas válidas (id do remédio → validade) */
  rx: Record<string, number>;
  workouts: { t: number; id: string }[];
  nights: Night[];
  night: { start: number; min: number; q: number } | null;
  drink: DrinkHabit;
  drinks: Record<string, number>;
  dryUntil?: number;
  cigs: number;
  cigsBefore?: number;
  quitSince?: number;
  stressDays: number;
  sadDays: number;
  leaves: { from: string; to: string; reason: string; paidTo: string }[];
  lastCheckup?: number;
  nutriUntil?: number;
  stretchUntil?: number;
  melatoninDay?: string;
  therapy: { year: number; used: number };
  /** treino automático da rotina */
  routine: { days: number[]; hour: number; workout: string } | null;
  /** hora de ir dormir sozinho (null = padrão 23h) */
  bedtime: number | null;
  seenAct?: number;
  seenMatch?: number;
  /** último diário do dia de jogo já somado (doses de bebida) */
  seenDiary?: number;
  seenTransit?: string | null;
  log: { t: number; emoji: string; text: string }[];
}

declare module './types' {
  interface GameState {
    /** Saúde e rotina (engine/health.ts; ensureHealth migra saves antigos). */
    health?: HealthState;
  }
}

export function ensureHealth(s: GameState): HealthState {
  if (s.health) return s.health;
  const r = R(s);
  const height = s.character.gender === 'f' ? 1.58 + r.int(0, 12) / 100 : 1.68 + r.int(0, 14) / 100;
  const fitBase = { fanatico: 30, equilibrado: 40, festeiro: 32, racional: 42, workaholic: 28 }[s.character.personality] ?? 35;
  s.health = {
    fitness: fitBase, weight: Math.round(24 * height * height * 10) / 10, height,
    gym: 'nenhuma', gymSince: 0, plan: 'sus', planSince: s.now,
    conditions: [], history: [], meds: { dipirona: 4 }, rx: {}, workouts: [], nights: [], night: null,
    drink: s.character.personality === 'festeiro' ? 'frequente' : s.character.personality === 'racional' ? 'nao' : 'social',
    drinks: {}, cigs: 0, stressDays: 0, sadDays: 0, leaves: [], therapy: { year: dateParts(s.now).y, used: 0 },
    routine: null, bedtime: null, seenAct: s.activity?.start, seenMatch: s.matchLog[0]?.t ?? 0, seenDiary: s.matchDay?.diaries[0]?.t ?? 0, seenTransit: s.location.transit, log: [],
  };
  return s.health;
}

const hlog = (s: GameState, emoji: string, text: string) => {
  const h = ensureHealth(s);
  h.log.unshift({ t: s.now, emoji, text });
  if (h.log.length > 60) h.log.length = 60;
};

export const age = (s: GameState) => ageAt(s.character.birth, s.now);
export const bmi = (h: HealthState) => h.weight / (h.height * h.height);
export function bmiLabel(v: number) {
  return v < 18.5 ? 'Abaixo do peso' : v < 25 ? 'Peso saudável' : v < 30 ? 'Sobrepeso' : 'Obesidade';
}
export const fitnessLabel = (f: number) => (f >= 80 ? 'Atleta' : f >= 60 ? 'Em forma' : f >= 40 ? 'Razoável' : f >= 20 ? 'Sedentário' : 'Fora de forma');
export const condName = (c: Condition) => (c.diagnosed ? condDef(c.defId).name : `Sintomas: ${condDef(c.defId).symptoms}`);
export const active = (s: GameState) => ensureHealth(s).conditions;
export const hasCond = (s: GameState, id: string) => active(s).some((c) => c.defId === id);
const atHome = (s: GameState) => !s.location.transit && s.location.cityId === s.character.homeCityId;
const abroad = (s: GameState) => cityById(s.location.cityId).country !== 'Brasil';

/** Saúde mental (0-100): estresse, felicidade, sono e condições mentais. */
export function mentalScore(s: GameState) {
  const n = s.needs;
  const mental = active(s).filter((c) => condDef(c.defId).kind === 'mental').length;
  return Math.round(clamp(100 - n.stress * 0.55 - (100 - n.happiness) * 0.3 - mental * 15 - Math.max(0, sleepDebt(s) - 3) * 3 + 12));
}

// ---------- Sono ----------

export function sleepDebt(s: GameState) {
  return ensureHealth(s).nights.slice(-3).reduce((a, n) => a + Math.max(0, 7.5 - n.hours), 0);
}
export function sleepAvg(s: GameState, days = 7) {
  const ns = ensureHealth(s).nights.slice(-days);
  if (!ns.length) return null;
  return { hours: ns.reduce((a, n) => a + n.hours, 0) / ns.length, quality: ns.reduce((a, n) => a + n.quality, 0) / ns.length };
}
export const lastNight = (s: GameState) => ensureHealth(s).nights[ensureHealth(s).nights.length - 1];
const drankOn = (h: HealthState, t: number) => h.drinks[dayKey(t)] ?? 0;
const trainedOn = (h: HealthState, t: number) => h.workouts.some((w) => dayKey(w.t) === dayKey(t));

/** Qualidade do sono agora (0-100) e o motivo principal se estiver ruim. */
export function sleepQualityNow(s: GameState, transit = false): { q: number; why: string[] } {
  const h = ensureHealth(s);
  const n = s.needs;
  const why: string[] = [];
  let q = 76 + homeRest(s);
  if (transit) { q = 38; why.push('dormindo no trajeto'); }
  else if (!atHome(s) && !stayAt(s, s.location.cityId, s.now)) { q -= 35; why.push('sem hospedagem'); }
  if (n.stress > 50) { q -= (n.stress - 50) * 0.45; if (n.stress > 65) why.push('estresse alto'); }
  for (const c of h.conditions) {
    const d = condDef(c.defId);
    const hit = d.sleepHit * 60 * (c.relief && c.relief > s.now ? 0.5 : 1);
    if (hit >= 6) why.push(d.name.toLowerCase());
    q -= hit;
  }
  const units = drankOn(h, s.now - 6 * HOUR);
  if (units) { q -= Math.min(25, units * 3); why.push('álcool'); }
  if (trainedOn(h, s.now - 6 * HOUR)) q += 6;
  if (h.melatoninDay === dayKey(s.now - 6 * HOUR)) q += hasCond(s, 'insonia') ? 14 : 6;
  if (h.fitness > 60) q += 4;
  if (h.cigs) q -= h.cigs * 0.35;
  if (n.satiety < 20) { q -= 8; why.push('fome'); }
  return { q: clamp(q, 5, 100), why };
}

function closeNight(s: GameState) {
  const h = ensureHealth(s);
  const nt = h.night;
  h.night = null;
  if (!nt || nt.min < 150) return;
  const quality = Math.round(nt.q / nt.min);
  const hours = Math.round((nt.min / 60) * 10) / 10;
  h.nights.push({ day: dayKey(s.now), hours, quality });
  if (h.nights.length > 21) h.nights.splice(0, h.nights.length - 21);
  // ressaca depois de beber muito
  const units = drankOn(h, nt.start - 2 * HOUR) + drankOn(h, nt.start);
  if (units >= 6 && !hasCond(s, 'ressaca') && R(s).chance(clamp(0.3 + (units - 6) * 0.1, 0, 0.9))) getSick(s, 'ressaca', { quiet: true, diagnosed: true, days: 0.6 });
  if (hours < 5) notify(s, 'Noite curta 😵', `Você dormiu só ${hours.toLocaleString('pt-BR')}h. Energia e humor vão sentir hoje.`, 'alerta');
}

// ---------- Necessidades (chamado a cada passo de 15 min) ----------

export function healthNeeds(s: GameState, n: Needs, dtH: number, status: Status) {
  const h = ensureHealth(s);
  const night = hourOf(s.now) >= 22 || hourOf(s.now) < 7;
  const sleeping = status === 'sono' || (status === 'transito' && night);
  if (sleeping) {
    const { q } = sleepQualityNow(s, status === 'transito');
    h.night ??= { start: s.now, min: 0, q: 0 };
    h.night.min += dtH * 60;
    h.night.q += q * dtH * 60;
    // sono de qualidade descansa mais; sono ruim rende menos
    n.sleep += ((q - 70) / 100) * 5 * dtH;
    n.energy += ((q - 70) / 100) * 3 * dtH;
  } else if (h.night) closeNight(s);

  // sintomas das condições ativas
  for (const c of h.conditions) {
    const d = condDef(c.defId);
    let k = c.relief && c.relief > s.now ? 0.3 : 1;
    if (d.kind === 'cronica' && c.lastDose && s.now - c.lastDose < 30 * HOUR) k = 0.1;
    if (d.kind === 'mental' && c.lastDose && s.now - c.lastDose < 30 * HOUR && s.now - c.since > 14 * DAY) k *= 0.6;
    if (sleeping) k *= 0.4;
    n.energy += (d.fx.energy ?? 0) * k * dtH;
    n.happiness += (d.fx.happiness ?? 0) * k * dtH;
    n.stress += (d.fx.stress ?? 0) * k * dtH;
    n.health += (d.fx.health ?? 0) * k * dtH;
  }
  // repouso acelera a recuperação
  if (s.activity?.kind === 'repouso' && s.activity.until > s.now) {
    n.energy += 2 * dtH;
    for (const c of h.conditions) if (condDef(c.defId).kind === 'doenca' || condDef(c.defId).kind === 'lesao') c.until -= dtH * 0.5 * HOUR;
  }
  // condicionamento físico
  if (!sleeping) n.energy += ((h.fitness - 40) / 100) * 0.5 * dtH;
  n.health += (h.fitness / 100) * 0.04 * dtH;
  if (h.fitness > 60) n.stress -= 0.05 * dtH;
  // dívida de sono pesa no humor
  const debt = sleepDebt(s);
  if (debt > 3 && !sleeping) { n.stress += 0.15 * dtH; n.happiness -= 0.1 * dtH; }
  // cigarro: alívio rápido, conta alta
  if (h.cigs) { n.health -= h.cigs * 0.0035 * dtH; if (!sleeping) n.stress -= h.cigs * 0.01 * dtH; }
  // álcool em excesso no mês
  const month = monthlyUnits(h, s.now);
  if (month > 70) n.health -= 0.04 * dtH;

  observe(s, status);
}

/** Observa atividades, jogos e viagens iniciados por outros sistemas. */
function observe(s: GameState, status: Status) {
  const h = ensureHealth(s);
  const a = s.activity;
  if (a && a.start !== h.seenAct) {
    h.seenAct = a.start;
    onActivity(s, a.kind, a.label);
  }
  const m = s.matchLog[0];
  if (m && m.t > (h.seenMatch ?? 0)) {
    h.seenMatch = m.t;
    onMatch(s, m.how, m.fixtureId);
  }
  // dia de jogo (matchDay.ts) controla a cerveja do jogo e a ressaca: aqui só somam as doses do diário
  const diary = s.matchDay?.diaries[0];
  if (diary && diary.t > (h.seenDiary ?? 0)) {
    h.seenDiary = diary.t;
    if (diary.drinks > 0) {
      const k = dayKey(diary.t);
      h.drinks[k] = (h.drinks[k] ?? 0) + diary.drinks;
    }
  }
  const tr = s.location.transit;
  if (tr !== (h.seenTransit ?? null)) {
    h.seenTransit = tr;
    if (tr) onDepart(s);
  }
  routineTick(s, status);
}

function onActivity(s: GameState, kind: string, label: string) {
  // atividades do dia de jogo (md-*) e jogo no bar já são contadas pelo diário/matchLog
  if (kind.startsWith('md-') || kind === 'bar-jogo') return;
  if (/pelada/i.test(label)) {
    exerciseEffects(s, { id: 'pelada', name: 'Pelada', emoji: '⚽', minutes: 120, intensity: 3, needs: null, energy: 0, stress: 0, happiness: 0, injury: 0.03, desc: '' }, false);
  } else if (label === 'Academia' || label === 'Correr no parque') {
    exerciseEffects(s, workoutById(label === 'Academia' ? 'musculacao' : 'corrida'), false);
  } else if (/\bbar\b|churrasco|boteco|happy hour/i.test(label)) {
    drinkOccasion(s, 'bar');
  } else if (label === 'Consulta médica') {
    const res = applyVisit(s, 'clinico', 'particular');
    hlog(s, '🩺', `Consulta médica: ${res}`);
  } else if (label === 'Sessão de terapia') {
    applyVisit(s, 'psicologo', 'particular');
  }
}

function onMatch(s: GameState, how: string, fixtureId: string) {
  const h = ensureHealth(s);
  // com roteiro do dia de jogo, a bebida vem do diário (sem contar duas vezes)
  const planned = !!s.matchDay?.plans.some((p) => p.fixtureId === fixtureId);
  if (how === 'bar' && !planned) drinkOccasion(s, 'bar');
  if (how !== 'estadio') return;
  if (!planned) drinkOccasion(s, 'estadio');
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  const n = s.needs;
  const r = R(s);
  for (const c of h.conditions) {
    const d = condDef(c.defId);
    if (d.kind === 'lesao' && d.noExercise) {
      c.until += DAY;
      n.happiness = clamp(n.happiness - 4);
      notify(s, 'Estádio com dor 🦶', `Subir arquibancada com ${d.name.toLowerCase()} doeu e atrasou a recuperação em 1 dia.`, 'alerta');
    } else if (d.kind === 'doenca' && (d.contagious || (d.fx.energy ?? 0) <= -0.9)) {
      c.until += DAY;
      n.health = clamp(n.health - 5);
      notify(s, 'Foi ao jogo doente 🤒', `Com ${condName(c).toLowerCase()}, o estádio cobrou: recuperação mais lenta${d.contagious ? ' e quem estava do lado pode ter pego também' : ''}.`, 'alerta');
    } else if (d.id === 'hipertensao' && !(c.lastDose && s.now - c.lastDose < 30 * HOUR) && f && (f.stage || isClassic(f)) && r.chance(0.35)) {
      n.health = clamp(n.health - 10);
      getSick(s, 'enxaqueca', { quiet: true, diagnosed: true });
      notify(s, 'A pressão subiu 🫀', 'Jogo tenso e pressão sem remédio: dor forte na nuca na saída do estádio. Tome a losartana todo dia.', 'perigo');
    }
  }
  // atestado e estádio no mesmo dia: o chefe pode descobrir
  const k = dayKey(s.now);
  if (s.job && onLeave(s, k) && r.chance(0.3)) {
    s.job.performance = clamp(s.job.performance - 15);
    s.job.absences.push(s.now);
    notify(s, 'Flagrado no estádio 📸', 'Uma foto sua na arquibancada chegou ao chefe no dia do atestado. Advertência e desempenho −15.', 'perigo');
  }
}

function onDepart(s: GameState) {
  const sick = active(s).filter((c) => (condDef(c.defId).noTravel || condDef(c.defId).contagious) && c.until > s.now);
  if (!sick.length) return;
  const n = s.needs;
  n.energy = clamp(n.energy - 10);
  n.stress = clamp(n.stress + 6);
  notify(s, 'Viajando doente 😷', `Com ${sick.map((c) => condName(c).toLowerCase()).join(' e ')}, a viagem vai ser pesada. Leve remédio e água.`, 'viagem');
}

// ---------- Rotina automática ----------

function routineTick(s: GameState, status: Status) {
  const h = ensureHealth(s);
  const md = minuteOfDay(s.now);
  const k = dayKey(s.now);
  if (status !== 'livre' || s.activity) return;
  // hora de dormir
  if (h.bedtime !== null && hourOf(s.now) === h.bedtime && md % 60 < 15 && s.counters['deitar-' + k] !== 1 && (atHome(s) || stayAt(s, s.location.cityId, s.now))) {
    s.counters['deitar-' + k] = 1;
    startActivity(s, 'sono', 'Dormindo (rotina)', 24 * 60 - md + 7 * 60);
    return;
  }
  const rt = h.routine;
  if (!rt || !rt.days.includes(new Date(s.now).getUTCDay()) || hourOf(s.now) !== rt.hour || md % 60 >= 15) return;
  if (s.counters['rotina-treino-' + k] === 1) return;
  s.counters['rotina-treino-' + k] = 1;
  const w = workoutById(rt.workout);
  const why = workoutBlock(s, w, true);
  if (why) { notify(s, 'Treino da rotina pulado', why, 'info'); return; }
  if (w.needs && !gymCovers(h, w)) { notify(s, 'Treino da rotina pulado', `Seu plano de academia não inclui ${w.name.toLowerCase()}.`, 'info'); return; }
  exerciseEffects(s, w, true);
  startActivity(s, 'lazer', `${w.name} (rotina)`, w.minutes + (w.needs ? 20 : 0));
}

export function setRoutine(s: GameState, r: HealthState['routine']): Res {
  ensureHealth(s).routine = r;
  if (!r) return ok('Rotina de treino desligada.');
  const w = workoutById(r.workout);
  return ok(`Rotina salva: ${w.name} às ${r.hour}h (${r.days.length}x por semana). Se estiver livre, você vai sozinho.`);
}
export function setBedtime(s: GameState, hour: number | null): Res {
  ensureHealth(s).bedtime = hour;
  return ok(hour === null ? 'Hora de dormir: padrão (23h).' : `Você vai deitar às ${hour}h quando estiver livre.`);
}

// ---------- Exercício ----------

const gymCovers = (h: HealthState, w: Workout) => !w.needs || (gymById(h.gym)?.perks.includes(w.needs) ?? false);
export const recentWorkouts = (s: GameState, days = 7) => ensureHealth(s).workouts.filter((w) => s.now - w.t < days * DAY);

function workoutBlock(s: GameState, w: Workout, auto = false): string | null {
  const block = active(s).find((c) => condDef(c.defId).noExercise && !(w.id === 'natacao' && condDef(c.defId).kind === 'lesao') && !(w.id === 'alongamento' && c.defId === 'lombalgia'));
  if (block) return `Com ${condName(block).toLowerCase()} não dá para treinar. ${condDef(block.defId).kind === 'lesao' ? 'Natação e fisioterapia ajudam na recuperação.' : 'Repouse.'}`;
  if (s.needs.energy < (auto ? 25 : 15)) return 'Sem energia para treinar. Descanse antes.';
  if (s.needs.satiety < 15) return 'Treinar em jejum total? Coma algo antes.';
  if (w.needs) {
    const g = gymById(ensureHealth(s).gym);
    const hr = hourOf(s.now);
    const open = g ? g.open : 6;
    const close = g ? g.close : 22;
    if (hr < open || hr >= close) return `A academia está fechada agora (abre ${open}h–${close}h).`;
    if (!atHome(s) && !g) return 'Fora de casa: só treinos na rua ou no hotel.';
  }
  if (w.outdoor && (hourOf(s.now) >= 22 || hourOf(s.now) < 5)) return 'Muito tarde para treinar na rua.';
  return null;
}

/** Ganho de condicionamento, risco de lesão e dor pós-treino. */
function exerciseEffects(s: GameState, w: Workout, applyNeeds: boolean) {
  const h = ensureHealth(s);
  const n = s.needs;
  const r = R(s);
  const pause = !h.workouts.some((x) => s.now - x.t < 10 * DAY);
  const week = recentWorkouts(s, 7);
  const cap = 100 - h.cigs * 1.5 - Math.max(0, bmi(h) - 30) * 2;
  const gain = w.intensity * 1.3 * (1 - h.fitness / 115) * (h.fitness < cap ? 1 : 0);
  h.fitness = clamp(h.fitness + gain);
  h.workouts.push({ t: s.now, id: w.id });
  h.workouts = h.workouts.filter((x) => s.now - x.t < 45 * DAY);
  if (applyNeeds) {
    n.energy = clamp(n.energy + w.energy * (1.2 - h.fitness / 200));
    n.stress = clamp(n.stress + w.stress);
    n.happiness = clamp(n.happiness + w.happiness);
    n.health = clamp(n.health + w.intensity * 1.5);
    n.satiety = clamp(n.satiety - 6 * w.intensity);
  }
  if (w.id === 'alongamento') h.stretchUntil = s.now + 2 * DAY;
  // lesão: preparo, cansaço, excesso de treino e aquecimento
  let risk = w.injury * (1.7 - h.fitness / 100) * (n.energy < 30 ? 1.8 : 1) * (h.stretchUntil && h.stretchUntil > s.now ? 0.6 : 1) * (bmi(h) > 30 ? 1.4 : 1);
  if (week.filter((x) => workoutById(x.id)?.intensity === 3 || x.id === 'pelada').length >= 4) risk *= 2.2;
  if (risk > 0 && r.chance(risk)) {
    const lesion = w.id === 'corrida' || w.id === 'pelada' ? r.pick(['torcao', 'estiramento', 'torcao']) : w.id === 'musculacao' || w.id === 'cross' ? r.pick(['lombalgia', 'estiramento']) : 'estiramento';
    getSick(s, lesion, { diagnosed: false, cause: `no treino (${w.name.toLowerCase()})` });
    return { gain, injured: lesion };
  }
  if (week.length >= 6 && w.intensity >= 2 && r.chance(0.06)) getSick(s, 'tendinite', { cause: 'excesso de treino sem descanso' });
  else if (pause && w.intensity >= 2 && r.chance(0.55)) getSick(s, 'dor-muscular', { diagnosed: true, quiet: true });
  return { gain, injured: null as string | null };
}

export function workout(s: GameState, id: string, dayPass = false): Res {
  const h = ensureHealth(s);
  const w = workoutById(id);
  if (!w) return fail('Treino desconhecido.');
  if (s.location.transit) return fail('Você está em trânsito.');
  const why = workoutBlock(s, w);
  if (why) return fail(why);
  let extra = 0;
  if (w.needs && !gymCovers(h, w)) {
    if (!dayPass) return fail(h.gym === 'nenhuma' ? 'Você não tem academia. Matricule-se ou pague uma diária.' : 'Seu plano não inclui esse treino. Pague uma diária ou troque de plano.');
    const price = Math.round(DAY_PASS * cityFoodFactor(s.location.cityId));
    const res = charge(s, price, 'saude', `Diária de academia (${w.name})`);
    if (!res.ok) return fail(res.error!);
  }
  if (w.needs) {
    extra = 20; // ida e volta
    const hr = hourOf(s.now);
    if (hr >= 18 && hr < 20 && h.gym === 'rede') extra += 15; // academia lotada
  }
  const before = h.fitness;
  const res = exerciseEffects(s, w, true);
  doTimedAction(s, 'lazer', w.name, w.minutes + extra);
  const delta = Math.round((h.fitness - before) * 10) / 10;
  if (res.injured) return ok(`${w.emoji} ${w.name}... e algo doeu: ${condDef(res.injured).symptoms}. Veja em Saúde.`);
  return ok(`${w.emoji} ${w.name} feito! Condicionamento ${delta > 0 ? `+${delta.toLocaleString('pt-BR')}` : 'mantido'}${extra >= 35 ? ' (academia lotada, demorou mais)' : ''}.`);
}

export function meditate(s: GameState): Res {
  s.needs.stress = clamp(s.needs.stress - 6);
  s.needs.happiness = clamp(s.needs.happiness + 1);
  doTimedAction(s, 'lazer', 'Meditando', 15);
  return ok('🧘 15 minutos de respiração. Estresse −6.');
}

export function rest(s: GameState, hours = 3): Res {
  if (s.location.transit) return fail('Você está em trânsito.');
  doTimedAction(s, 'repouso', 'De repouso', hours * 60);
  return ok(`🛌 Repouso de ${hours}h: a recuperação anda mais rápido.`);
}

// ---------- Academia ----------

/** Mensalidade ajustada ao custo de vida da cidade, com final ,90 como no mercado. */
export const gymPrice = (s: GameState, id: GymId) => {
  const m = gymById(id)?.monthly ?? 0;
  return m ? Math.floor(m * cityFoodFactor(s.character.homeCityId)) + 0.9 : 0;
};

export function joinGym(s: GameState, id: GymId): Res {
  const h = ensureHealth(s);
  const g = gymById(id);
  if (!g) return fail('Academia inválida.');
  if (h.gym === id) return fail('Você já treina aqui.');
  if (h.gym !== 'nenhuma') { const c = cancelGym(s); if (!c.ok) return c; }
  const price = gymPrice(s, id);
  const res = charge(s, price, 'saude', `Matrícula + 1ª mensalidade — ${g.name}`);
  if (!res.ok) return fail(res.error!);
  h.gym = id;
  h.gymSince = s.now;
  hlog(s, g.emoji, `Matrícula: ${g.name}`);
  return ok(`Matriculado na ${g.name}! ${brl(price, true)}/mês na conta de todo dia 1º${g.loyalty ? ` (fidelidade de ${g.loyalty} meses)` : ''}.`);
}

export function cancelGym(s: GameState): Res {
  const h = ensureHealth(s);
  const g = gymById(h.gym);
  if (!g) return fail('Você não tem academia.');
  const months = (s.now - h.gymSince) / (30 * DAY);
  if (g.loyalty && months < g.loyalty) {
    const fine = gymPrice(s, g.id);
    const res = chargeAny(s, fine, 'saude', `Multa de fidelidade — ${g.name}`);
    if (!res) return fail(`Multa de ${brl(fine, true)} por quebrar a fidelidade e sem saldo para pagar.`);
  }
  h.gym = 'nenhuma';
  hlog(s, '✂️', `Cancelou ${g.name}`);
  return ok(`Plano da ${g.name} cancelado${g.loyalty && months < g.loyalty ? ' (com multa de fidelidade)' : ''}.`);
}

// ---------- Plano de saúde ----------

export const companyPlanOk = (s: GameState) => !!s.job && s.job.salary >= COMPANY_PLAN_SALARY;
export function planPrice(s: GameState, id: PlanId) {
  const p = planDef(id);
  if (!p.base) return 0;
  const a = age(s);
  const mult = AGE_BANDS.find(([max]) => a <= max)?.[1] ?? 5.5;
  return Math.round(p.base * mult * 100) / 100;
}
export const inGrace = (s: GameState) => {
  const h = ensureHealth(s);
  return (h.plan === 'basico' || h.plan === 'completo') && s.now - h.planSince < 30 * DAY;
};

export function setPlan(s: GameState, id: PlanId): Res {
  const h = ensureHealth(s);
  if (h.plan === id) return fail('Esse já é o seu plano.');
  if (id === 'empresa' && !companyPlanOk(s)) return fail(`A empresa só oferece plano para salários a partir de ${brl(COMPANY_PLAN_SALARY)}.`);
  const price = planPrice(s, id);
  if (price) {
    const res = charge(s, price, 'saude', `1ª mensalidade — ${planDef(id).name}`);
    if (!res.ok) return fail(res.error!);
  }
  const fromCompany = h.plan === 'empresa';
  h.plan = id;
  h.planSince = id === 'empresa' && fromCompany ? h.planSince : s.now;
  hlog(s, planDef(id).emoji, `Plano: ${planDef(id).name}`);
  if (id === 'sus') return ok('Você ficou só com o SUS. De graça, mas com fila.');
  if (id === 'empresa') return ok('Plano da empresa ativado: sem mensalidade, coparticipação de R$ 30 por consulta.');
  return ok(`${planDef(id).name} contratado: ${brl(price, true)}/mês. Consultas liberadas após 30 dias de carência (urgência já vale).`);
}

// ---------- Doenças ----------

export function getSick(s: GameState, defId: string, o: { diagnosed?: boolean; quiet?: boolean; days?: number; cause?: string } = {}) {
  const h = ensureHealth(s);
  if (hasCond(s, defId)) return null;
  const d = condDef(defId);
  const r = R(s);
  const days = o.days ?? (d.days[0] === d.days[1] ? d.days[0] : r.int(d.days[0], d.days[1]));
  const c: Condition = { id: uid(s, 'hc'), defId, since: s.now, until: s.now + days * DAY, total: days, diagnosed: !!o.diagnosed };
  h.conditions.push(c);
  hlog(s, d.emoji, o.diagnosed ? d.name : `Começou: ${d.symptoms}`);
  if (!o.quiet) notify(s, `${d.emoji} Não está se sentindo bem`, `${o.cause ? `Aconteceu ${o.cause}: ` : 'Você começou a sentir '}${d.symptoms}.${d.kind === 'cronica' ? '' : ' Repouse, tome um remédio ou procure um médico (Perfil › Saúde).'}`, 'alerta');
  return c;
}

function cure(s: GameState, c: Condition, msg = true) {
  const h = ensureHealth(s);
  const d = condDef(c.defId);
  h.conditions = h.conditions.filter((x) => x.id !== c.id);
  h.history.unshift({ t: s.now, defId: c.defId, days: Math.max(1, Math.round((s.now - c.since) / DAY)) });
  if (h.history.length > 40) h.history.length = 40;
  if (msg && d.id !== 'dor-muscular' && d.id !== 'ressaca') notify(s, 'Recuperado 💪', `${c.diagnosed ? d.name : 'Os sintomas'} passou${c.diagnosed && d.name.endsWith('s') ? 'ram' : ''}. Você está bem de novo.`, 'sucesso');
  hlog(s, '✅', `Curado: ${d.name}`);
}

/** Pesos de cada doença no sorteio diário. */
function illnessWeights(s: GameState): [string, number][] {
  const h = ensureHealth(s);
  const { m } = dateParts(s.now);
  const brazil = cityById(s.location.cityId).country === 'Brasil';
  const sum = daySummary(s.location.cityId, s.now);
  const seas = seasonOf(s.location.cityId, s.now);
  const winter = brazil ? (m >= 5 && m <= 8) || sum.max <= 19 : sum.max <= 15;
  const summer = brazil && (seas.id === 'verao' || seas.id === 'chuvas');
  const n = s.needs;
  const desk = s.job && /adm|analista|program|atendente|assist|escrit|banc/i.test(s.job.title) ? 2 : 1;
  const diet = s.food?.diet ?? 55;
  return [
    ['resfriado', 30 * (winter ? 1.5 : 1) * (h.cigs ? 1.4 : 1)],
    ['gripe', 14 * (winter ? 2.5 : 0.6) * (h.cigs ? 1.4 : 1)],
    ['virose', 10],
    ['amigdalite', 5 * (winter ? 1.5 : 1)],
    ['enxaqueca', 7 * (n.stress > 65 || sleepDebt(s) > 3 ? 2.5 : 1)],
    ['dengue', brazil && summer ? 5 * (cityById(s.location.cityId).metro ? 1.3 : 1) : 0],
    ['lombalgia', 5 * desk * (h.fitness < 30 ? 1.6 : 1) * (bmi(h) > 30 ? 1.5 : 1)],
    ['intoxicacao', 3 * (diet < 40 ? 2 : 1)],
    ['insonia', n.stress > 60 ? 9 : 1],
  ];
}

function dailyIllnessRoll(s: GameState) {
  const h = ensureHealth(s);
  const n = s.needs;
  const r = R(s);
  if (h.conditions.some((c) => condDef(c.defId).kind === 'doenca' && condDef(c.defId).id !== 'ressaca')) return;
  let p = 0.0065;
  if (n.health < 50) p *= 2;
  if (sleepDebt(s) > 4) p *= 1.5;
  if (n.stress > 70) p *= 1.4;
  if (h.fitness > 60) p *= 0.7;
  if (h.cigs) p *= 1.3;
  if ((s.food?.diet ?? 55) >= 70) p *= 0.85;
  if (!r.chance(p)) return;
  const ws = illnessWeights(s).filter(([, w]) => w > 0);
  const total = ws.reduce((a, [, w]) => a + w, 0);
  let x = r.next() * total;
  for (const [id, w] of ws) {
    x -= w;
    if (x <= 0) { if (!hasCond(s, id)) getSick(s, id); return; }
  }
}

/** Estresse alto por dias seguidos vira ansiedade ou esgotamento. */
function mentalDaily(s: GameState) {
  const h = ensureHealth(s);
  const n = s.needs;
  const r = R(s);
  h.stressDays = n.stress > 75 ? h.stressDays + 1 : Math.max(0, h.stressDays - 2);
  h.sadDays = n.happiness < 30 && n.stress > 55 ? h.sadDays + 1 : Math.max(0, h.sadDays - 1);
  if (h.stressDays >= 8 && s.job && !hasCond(s, 'esgotamento') && r.chance(0.1 + (h.stressDays - 8) * 0.02)) {
    getSick(s, 'esgotamento', { cause: `depois de ${h.stressDays} dias seguidos no limite` });
    h.stressDays = 0;
  } else if (h.sadDays >= 6 && !hasCond(s, 'ansiedade') && r.chance(0.08)) {
    getSick(s, 'ansiedade');
    h.sadDays = 0;
  } else if (h.stressDays === 5) {
    notify(s, 'Sinal amarelo 🧠', 'Cinco dias seguidos de estresse muito alto. Descanse, treine, tire uma folga ou marque um psicólogo antes que vire esgotamento.', 'alerta');
  }
}

function chronicRisk(s: GameState) {
  const h = ensureHealth(s);
  if (hasCond(s, 'hipertensao') || age(s) < 28) return;
  let p = 0.0002;
  if (h.cigs) p *= 3;
  if (h.drink === 'frequente' || monthlyUnits(h, s.now) > 70) p *= 3;
  if (bmi(h) > 30) p *= 3;
  if (h.fitness < 25) p *= 2;
  if (age(s) > 40) p *= 2;
  if (R(s).chance(p)) getSick(s, 'hipertensao', { quiet: true });
}

// ---------- Remédios ----------

export const medPrice = (s: GameState, id: string) => {
  const m = medById(id);
  return Math.round(m.price * cityFoodFactor(s.location.cityId) * 100) / 100;
};
export const hasRx = (s: GameState, id: string) => (ensureHealth(s).rx[id] ?? 0) > s.now;
/** Remédio do SUS com receita sai de graça (farmácia popular/UBS) no Brasil. */
export const medFree = (s: GameState, id: string) => !!medById(id).sus && hasRx(s, id) && !abroad(s);

export function buyMed(s: GameState, id: string): Res {
  const h = ensureHealth(s);
  const m = medById(id);
  if (!m) return fail('Remédio desconhecido.');
  if (s.location.transit) return fail('Você está em trânsito.');
  if (m.rx && !hasRx(s, id)) return fail(`${m.name} só com receita. Passe no médico.`);
  const free = medFree(s, id);
  if (!free) {
    const res = charge(s, medPrice(s, id), 'saude', `Farmácia: ${m.name}`);
    if (!res.ok) return fail(res.error!);
  }
  h.meds[id] = (h.meds[id] ?? 0) + m.doses;
  return ok(`${m.emoji} ${m.name}: +${m.doses} doses${free ? ' (de graça com a receita)' : ` por ${brl(medPrice(s, id), true)}`}.`);
}

export function takeMed(s: GameState, id: string): Res {
  const h = ensureHealth(s);
  const m = medById(id);
  if (!(h.meds[id] > 0)) return fail(`Sem ${m.name} em casa. Compre na farmácia.`);
  const k = 'dose-' + id + '-' + dayKey(s.now);
  if (m.heals && m.rx && s.counters[k]) return fail(`${m.name}: uma dose por dia. Já tomou hoje.`);
  h.meds[id] -= 1;
  s.counters[k] = 1;
  const bad = active(s).find((c) => m.avoid?.includes(c.defId));
  if (bad) {
    s.needs.health = clamp(s.needs.health - 12);
    bad.until += 2 * DAY;
    notify(s, 'Remédio errado ⚠️', `${m.name} é contraindicado com ${condDef(bad.defId).name.toLowerCase()}${bad.diagnosed ? '' : ' (que você ainda não sabia que tinha)'}. Você piorou.`, 'perigo');
    return fail(`Piorou: ${m.name} não combina com o que você tem.`);
  }
  if (id === 'melatonina') h.melatoninDay = dayKey(s.now - 6 * HOUR);
  if (id === 'relaxante') s.needs.energy = clamp(s.needs.energy - 8);
  const hit = active(s).filter((c) => m.treats.includes(c.defId));
  for (const c of hit) {
    if (m.relief) c.relief = s.now + m.relief * HOUR;
    if (m.heals) c.until = Math.max(s.now + 2 * HOUR, c.until - m.heals * c.total * DAY);
    c.lastDose = s.now;
  }
  if (!hit.length) return ok(`${m.emoji} Tomou ${m.name}, mas não tinha o que tratar.`);
  return ok(`${m.emoji} ${m.name} tomado${m.relief ? `: alívio por ~${m.relief}h` : ''}.`);
}

/** Remédios contínuos e tratamentos com receita são tomados sozinhos 1x ao dia. */
function autoDoses(s: GameState) {
  const h = ensureHealth(s);
  for (const c of h.conditions) {
    const d = condDef(c.defId);
    const medId = d.rx ?? (d.kind === 'mental' && hasRx(s, 'ansiolitico') ? 'ansiolitico' : null);
    if (!medId || !c.diagnosed) continue;
    if (h.meds[medId] > 0) takeMed(s, medId);
    else if (hasRx(s, medId) && !s.counters['sem-remedio-' + medId + '-' + dayKey(s.now)]) {
      s.counters['sem-remedio-' + medId + '-' + dayKey(s.now)] = 1;
      notify(s, 'Acabou o remédio 💊', `Sem ${medById(medId).name} em casa. ${medFree(s, medId) ? 'Pegue de graça na farmácia com a receita.' : 'Compre na farmácia.'} (Perfil › Saúde › Farmácia)`, 'alerta');
    }
  }
}

// ---------- Consultas ----------

export type Via = 'sus' | 'plano' | 'particular';
export interface VisitRoute { via: Via; label: string; price: number; days: number; ok: boolean; note: string }

const SUS_WAIT: Record<Specialist, [number, number]> = {
  clinico: [4, 14], ortopedista: [25, 60], fisioterapia: [10, 30], psicologo: [20, 45], psiquiatra: [30, 60], nutricionista: [20, 40], checkup: [7, 20],
};
const stableWait = (s: GameState, sp: string, via: string, [a, b]: [number, number]) => a + (hashSeed(dayKey(s.now), sp, via, s.character.firstName) % (b - a + 1));

export function visitRoutes(s: GameState, sp: Specialist): VisitRoute[] {
  const h = ensureHealth(s);
  const v = visitById(sp);
  const factor = cityFoodFactor(s.location.cityId);
  if (abroad(s)) {
    const lvl = countryOf(cityById(s.location.cityId).country).costLevel;
    return [{ via: 'particular', label: 'Clínica particular (exterior)', price: Math.round(v.price * lvl * 1.6), days: 1, ok: true, note: 'SUS e plano nacional não cobrem fora do país.' }];
  }
  const res: VisitRoute[] = [];
  const susNote = sp === 'ortopedista' || sp === 'psiquiatra' ? 'Precisa de encaminhamento da UBS (fila longa)' : sp === 'psicologo' ? 'Pelo CAPS/UBS, fila longa' : 'UBS do bairro, de graça';
  res.push({ via: 'sus', label: 'SUS', price: 0, days: stableWait(s, sp, 'sus', SUS_WAIT[sp]), ok: true, note: susNote });
  if (h.plan !== 'sus') {
    const p = planDef(h.plan);
    const grace = inGrace(s);
    const therapyLeft = p.therapy - (h.therapy.year === dateParts(s.now).y ? h.therapy.used : 0);
    const isTherapy = sp === 'psicologo';
    const covered = !isTherapy || therapyLeft > 0;
    res.push({
      via: 'plano', label: p.name, price: covered ? p.copay : Math.round(v.price * factor), days: stableWait(s, sp, 'plano', p.wait),
      ok: !grace, note: grace ? `Carência até ${fmtDate(h.planSince + 30 * DAY)}` : isTherapy ? (covered ? `${therapyLeft} sessões cobertas no ano` : 'Sessões do ano esgotadas: preço cheio') : p.copay ? 'Coparticipação' : 'Sem custo extra',
    });
  }
  res.push({ via: 'particular', label: 'Particular', price: Math.round(v.price * factor), days: stableWait(s, sp, 'part', [1, 3]), ok: true, note: 'Agenda rápida, paga na hora' });
  return res;
}

export function bookVisit(s: GameState, sp: Specialist, via: Via, hour = 9): Res {
  const route = visitRoutes(s, sp).find((r) => r.via === via);
  if (!route || !route.ok) return fail(route?.note ?? 'Opção indisponível.');
  if (s.location.transit) return fail('Você está em trânsito.');
  const v = visitById(sp);
  const day = startOfDay(s.now) + route.days * DAY;
  const start = day + hour * HOUR;
  const minutes = v.minutes + 40 + (via === 'sus' ? 60 : 15);
  const clash = s.commitments.find((c) => !c.done && c.start < start + minutes * MIN && c.end > start);
  if (clash) return fail(`Choca com "${clash.title}" (${fmtTime(clash.start)}).`);
  const c: Commitment = {
    id: uid(s, 'cm'), kind: 'consulta', title: `${v.emoji} ${v.name} (${route.label})`, start, end: start + minutes * MIN,
    cityId: s.location.cityId, payload: { healthVisit: sp, via }, done: false, blocking: true,
  };
  s.commitments.push(c);
  s.commitments.sort((a, b) => a.start - b.start);
  const shift = s.job ? shiftOn(s.job, day) : null;
  const atWork = shift && start < shift[1] && start + minutes * MIN > shift[0];
  return ok(`Consulta marcada: ${v.name} em ${fmtDate(day)} às ${hour}h (${route.price ? brl(route.price) : 'grátis'}).${atWork ? ' Cai no expediente: a declaração de comparecimento abona as horas.' : ''}`);
}

export function cancelVisit(s: GameState, id: string): Res {
  const c = s.commitments.find((x) => x.id === id && !x.done);
  if (!c) return fail('Consulta não encontrada.');
  s.commitments = s.commitments.filter((x) => x.id !== id);
  return ok('Consulta desmarcada.');
}

export const upcomingVisits = (s: GameState) => s.commitments.filter((c) => !c.done && c.payload?.healthVisit);

/** Chamado por sim.processCommitments quando chega a hora da consulta. */
export function runHealthVisit(s: GameState, c: Commitment) {
  const sp = c.payload!.healthVisit as Specialist;
  const via = c.payload!.via as Via;
  if (s.location.transit || s.location.cityId !== c.cityId) {
    notify(s, 'Faltou na consulta', `Você não estava em ${cityById(c.cityId).name} para "${c.title}".${via === 'sus' ? ' No SUS, volta para o fim da fila.' : ''}`, 'alerta');
    return;
  }
  const route = visitRoutes(s, sp).find((r) => r.via === via);
  const price = route?.price ?? 0;
  if (price > 0 && !chargeAny(s, price, 'saude', c.title.replace(/^\S+\s/, ''))) {
    notify(s, 'Consulta cancelada', `Sem saldo nem limite para pagar ${brl(price)}.`, 'alerta');
    return;
  }
  startActivity(s, 'consulta', c.title, (c.end - c.start) / MIN);
  const msg = applyVisit(s, sp, via);
  hlog(s, visitById(sp).emoji, `${visitById(sp).name}: ${msg}`);
  notify(s, `${visitById(sp).emoji} ${visitById(sp).name}`, msg, 'info');
}

function prescribe(s: GameState, medId: string, days = 30) {
  ensureHealth(s).rx[medId] = s.now + days * DAY;
}

/** Concede atestado: dias de escala viram folga paga; depois de 15 dias, INSS. */
export function grantLeave(s: GameState, days: number, reason: string): string {
  const h = ensureHealth(s);
  const j = s.job;
  if (!j || days <= 0) return '';
  const today = startOfDay(s.now);
  // dias de atestado colados aos anteriores contam juntos para o limite de 15
  let chained = 0;
  for (const l of h.leaves) if (fromDayKey(l.to) >= today - DAY) chained += Math.round((fromDayKey(l.to) - fromDayKey(l.from)) / DAY) + 1;
  let paidTo = dayKey(today - DAY);
  for (let i = 0; i < days; i++) {
    const d = today + i * DAY;
    const k = dayKey(d);
    const companyPays = chained + i < 15;
    if (companyPays) paidTo = k;
    if (!shiftOn(j, d)) continue;
    j.dayOffs.push(k);
    const workedToday = i === 0 && j.workedToday > 0;
    if (companyPays && !workedToday) j.paidOffs = [...(j.paidOffs ?? []), k];
  }
  const to = dayKey(today + (days - 1) * DAY);
  h.leaves.push({ from: dayKey(today), to, reason, paidTo });
  h.leaves = h.leaves.filter((l) => fromDayKey(l.to) > s.now - 120 * DAY);
  const inss = chained + days > 15;
  return ` Atestado de ${days} dia${days > 1 ? 's' : ''} (até ${fmtDate(fromDayKey(to))})${inss ? ': a partir do 16º dia quem paga é o INSS (91% do salário)' : ', dias pagos pela empresa'}.`;
}

export const onLeave = (s: GameState, k = dayKey(s.now)) => ensureHealth(s).leaves.some((l) => k >= l.from && k <= l.to);

/** Efeito da consulta (diagnóstico, receita, atestado, recuperação). Devolve o resumo. */
export function applyVisit(s: GameState, sp: Specialist, via: Via | 'pronto' | 'tele'): string {
  const h = ensureHealth(s);
  const n = s.needs;
  const parts: string[] = [];
  const conds = h.conditions;
  const of = (kinds: ConditionDef['kind'][]) => conds.filter((c) => kinds.includes(condDef(c.defId).kind));
  const diagnose = (list: Condition[]) => list.forEach((c) => (c.diagnosed = true));
  const leaveFor = (list: Condition[], cap = 99) => {
    const need = list.map((c) => Math.min(condDef(c.defId).leave, Math.ceil((c.until - s.now) / DAY), cap)).reduce((a, b) => Math.max(a, b), 0);
    return need > 0 && s.job ? grantLeave(s, need, list.map((c) => condDef(c.defId).name).join(', ')) : '';
  };
  const rxFor = (list: Condition[]) => {
    const meds = [...new Set(list.map((c) => condDef(c.defId).rx).filter(Boolean) as string[])];
    meds.forEach((m) => prescribe(s, m, m === 'losartana' ? 180 : 30));
    return meds.length ? ` Receita: ${meds.map((m) => medById(m).name).join(', ')}${meds.some((m) => medById(m).sus) && via !== 'tele' && !abroad(s) ? ' (grátis na farmácia popular)' : ''}.` : '';
  };
  const otc = (list: Condition[]) => {
    const m = MEDS.find((x) => !x.rx && list.some((c) => x.treats.includes(c.defId) && !x.avoid?.some((a) => hasCond(s, a))));
    return m ? ` Indicou ${m.name}.` : '';
  };

  if (sp === 'clinico') {
    const physical = of(via === 'tele' ? ['doenca', 'mental'] : ['doenca', 'mental', 'cronica', 'lesao']);
    diagnose(physical);
    n.health = clamp(n.health + (physical.length ? 8 : 3));
    n.stress = clamp(n.stress - 3);
    if (!physical.length) {
      parts.push('Tudo certo com você.');
      if (age(s) > 35 && (!h.lastCheckup || s.now - h.lastCheckup > 365 * DAY)) parts.push(' Pediu um check-up anual.');
      if (bmi(h) >= 30) parts.push(' Recomendou nutricionista e exercício.');
    } else {
      parts.push(`Diagnóstico: ${physical.map((c) => condDef(c.defId).name).join(', ')}.`);
      parts.push(rxFor(physical));
      parts.push(otc(physical));
      for (const c of physical) if (condDef(c.defId).kind === 'doenca') c.until = Math.max(s.now + 6 * HOUR, c.until - 0.15 * c.total * DAY);
      const lesions = physical.filter((c) => condDef(c.defId).kind === 'lesao' && condDef(c.defId).id !== 'dor-muscular');
      if (lesions.length) parts.push(' Encaminhou para o ortopedista.');
      if (physical.some((c) => condDef(c.defId).kind === 'mental')) parts.push(' Sugeriu acompanhamento com psicólogo.');
      parts.push(leaveFor(physical, via === 'tele' ? 3 : 99));
    }
  } else if (sp === 'ortopedista') {
    const les = of(['lesao']);
    diagnose(les);
    if (!les.length) parts.push('Nenhuma lesão encontrada. Siga alongando antes de treinar.');
    else {
      parts.push(`Diagnóstico: ${les.map((c) => condDef(c.defId).name).join(', ')}. Indicou fisioterapia (cada sessão acelera a volta) e gelo.`);
      for (const c of les) c.until = Math.max(s.now + DAY, c.until - 0.15 * c.total * DAY);
      parts.push(leaveFor(les));
    }
  } else if (sp === 'fisioterapia') {
    const les = of(['lesao']);
    for (const c of les) c.until = Math.max(s.now + 12 * HOUR, c.until - 2 * DAY);
    n.stress = clamp(n.stress - 4);
    parts.push(les.length ? `Sessão feita: recuperação ${les.length > 1 ? 'das lesões' : 'da lesão'} 2 dias mais rápida.` : 'Sessão preventiva: postura e mobilidade melhores (menos risco de lesão).');
    h.stretchUntil = s.now + 4 * DAY;
  } else if (sp === 'psicologo') {
    const men = of(['mental']);
    diagnose(men);
    for (const c of men) c.until = Math.max(s.now + DAY, c.until - 4 * DAY);
    n.stress = clamp(n.stress - 18);
    n.happiness = clamp(n.happiness + 5);
    h.stressDays = Math.max(0, h.stressDays - 3);
    if (via === 'plano') {
      const y = dateParts(s.now).y;
      if (h.therapy.year !== y) h.therapy = { year: y, used: 0 };
      h.therapy.used += 1;
    }
    parts.push(men.length ? `Sessão boa: falaram sobre ${condDef(men[0].defId).name.toLowerCase()}. Estresse −18.` : 'Sessão boa: estresse −18. Toda semana rende mais.');
    if (men.some((c) => c.defId === 'esgotamento')) parts.push(' Recomendou psiquiatra para avaliar afastamento.');
  } else if (sp === 'psiquiatra') {
    const men = of(['mental']);
    diagnose(men);
    n.stress = clamp(n.stress - 8);
    if (men.length) {
      if (men.some((c) => c.defId === 'ansiedade' || c.defId === 'esgotamento')) prescribe(s, 'ansiolitico', 60);
      parts.push(`Diagnóstico: ${men.map((c) => condDef(c.defId).name).join(', ')}.${hasRx(s, 'ansiolitico') ? ' Receitou antidepressivo (efeito em ~2 semanas).' : ''}`);
      parts.push(leaveFor(men));
    } else parts.push('Avaliação sem alterações. Cuide do sono e do estresse.');
  } else if (sp === 'nutricionista') {
    h.nutriUntil = s.now + 60 * DAY;
    parts.push(`Plano alimentar de 60 dias: dieta melhora sozinha mais rápido. IMC ${bmi(h).toFixed(1).replace('.', ',')} (${bmiLabel(bmi(h)).toLowerCase()}).`);
  } else if (sp === 'checkup') {
    h.lastCheckup = s.now;
    const all = [...conds];
    diagnose(all);
    n.health = clamp(n.health + 5);
    const tips: string[] = [];
    if (hasCond(s, 'hipertensao')) { tips.push('pressão alta (receitou losartana)'); prescribe(s, 'losartana', 180); }
    if (bmi(h) >= 25) tips.push(`IMC ${bmi(h).toFixed(1).replace('.', ',')}`);
    if (h.cigs) tips.push('parar de fumar');
    if (monthlyUnits(h, s.now) > 40) tips.push('menos álcool');
    if (h.fitness < 30) tips.push('fazer exercício');
    const avg = sleepAvg(s);
    if (avg && avg.hours < 6.5) tips.push('dormir mais');
    parts.push(tips.length ? `Exames prontos. Atenção: ${tips.join(', ')}.` : 'Exames ótimos! Continue assim.');
  }
  return parts.join('').trim();
}

/** Pronto-socorro / UPA agora. */
export function goER(s: GameState, via: Via): Res {
  const h = ensureHealth(s);
  if (s.location.transit) return fail('Você está em trânsito.');
  const r = R(s);
  const plan = h.plan !== 'sus' && via === 'plano' ? planDef(h.plan) : planDef('sus');
  if (via === 'plano' && h.plan === 'sus') return fail('Você não tem plano de saúde.');
  if (abroad(s) && via !== 'particular') return fail('Fora do Brasil só hospital particular.');
  const wait = via === 'particular' ? r.int(20, 50) : r.int(plan.erWait[0], plan.erWait[1]);
  const lvl = abroad(s) ? countryOf(cityById(s.location.cityId).country).costLevel * 1.8 : 1;
  const price = via === 'particular' ? Math.round(ER_PRIVATE * cityFoodFactor(s.location.cityId) * lvl) : via === 'plano' ? plan.copay * 2 : 0;
  if (price && !chargeAny(s, price, 'saude', via === 'particular' ? 'Pronto-socorro particular' : 'Pronto-socorro (coparticipação)')) return fail(`Sem saldo para ${brl(price)}.`);
  const sp: Specialist = active(s).some((c) => condDef(c.defId).kind === 'lesao') && !active(s).some((c) => condDef(c.defId).kind === 'doenca') ? 'ortopedista' : 'clinico';
  const msg = applyVisit(s, sp, 'pronto');
  for (const c of active(s)) if (condDef(c.defId).kind !== 'cronica') c.relief = s.now + (wait / 60 + 8) * HOUR;
  s.needs.health = clamp(s.needs.health + 6);
  s.needs.stress = clamp(s.needs.stress + (wait > 180 ? 6 : 2));
  const place = via === 'sus' ? 'UPA' : 'Pronto-socorro';
  doTimedAction(s, 'hospital', `${place}: espera e atendimento`, wait + 50);
  hlog(s, '🏥', `${place}: ${msg}`);
  return ok(`🏥 ${place}: ${Math.round(wait / 60 * 10) / 10}h de espera${price ? ` • ${brl(price)}` : ' • grátis'}. ${msg}`);
}

/** Teleconsulta (inclusa no plano ou particular), sem sair de casa. */
export function teleconsult(s: GameState): Res {
  const h = ensureHealth(s);
  const covered = h.plan !== 'sus' && planDef(h.plan).tele;
  const price = covered ? 0 : TELE_PRIVATE;
  if (price && !chargeAny(s, price, 'saude', 'Teleconsulta')) return fail(`Sem saldo para ${brl(price)}.`);
  const msg = applyVisit(s, 'clinico', 'tele');
  doTimedAction(s, 'consulta', 'Teleconsulta', 30);
  hlog(s, '📱', `Teleconsulta: ${msg}`);
  return ok(`📱 Teleconsulta${covered ? ' (plano)' : ` (${brl(price)})`}: ${msg}${active(s).some((c) => condDef(c.defId).kind === 'lesao' && !c.diagnosed) ? ' Lesão precisa de exame presencial.' : ''}`);
}

/** Avisar o chefe que está doente sem atestado: usa banco de horas ou perde o dia (sem advertência). */
export function callInSick(s: GameState): Res {
  const j = s.job;
  if (!j) return fail('Você está desempregado.');
  const today = startOfDay(s.now);
  const shift = shiftOn(j, today);
  if (!shift) return fail('Hoje você não trabalha.');
  if (s.now > shift[1]) return fail('O expediente de hoje já acabou.');
  const k = dayKey(today);
  const sick = active(s).length > 0 || s.needs.health < 45;
  const need = shiftHours(j);
  if ((j.hourBank ?? 0) >= need) {
    j.hourBank = (j.hourBank ?? 0) - need;
    j.dayOffs.push(k);
    j.paidOffs = [...(j.paidOffs ?? []), k];
    return ok(`Chefe avisado: o dia saiu do banco de horas (${need}h). Descanse.`);
  }
  if (!sick) {
    j.performance = clamp(j.performance - 4);
    return fail('O chefe estranhou: você não parece doente. Vá trabalhar (desempenho −4).');
  }
  j.dayOffs.push(k);
  j.performance = clamp(j.performance - 2);
  return ok(`Chefe avisado. Sem atestado e sem banco de horas, o dia não é pago (${brl(dayPay(j))}). Uma teleconsulta pode render atestado.`);
}

// ---------- Hábitos ----------

export function monthlyUnits(h: HealthState, now: number) {
  let sum = 0;
  for (let i = 0; i < 28; i++) sum += h.drinks[dayKey(now - i * DAY)] ?? 0;
  return sum;
}

function drinkOccasion(s: GameState, where: 'bar' | 'estadio' | 'casa') {
  const h = ensureHealth(s);
  if (h.drink === 'nao' || (h.dryUntil && h.dryUntil > s.now)) return;
  if (active(s).some((c) => c.defId === 'dengue' || (c.lastDose && medById('antibiotico') && s.now - c.lastDose < 30 * HOUR && condDef(c.defId).rx === 'antibiotico'))) return;
  const r = R(s);
  const units = h.drink === 'frequente' ? r.int(where === 'casa' ? 3 : 6, where === 'casa' ? 5 : 10) : r.int(where === 'estadio' ? 2 : 3, 5);
  const k = dayKey(s.now);
  h.drinks[k] = (h.drinks[k] ?? 0) + units;
  s.needs.happiness = clamp(s.needs.happiness + 2);
  s.needs.stress = clamp(s.needs.stress - 3);
  for (const key of Object.keys(h.drinks)) if (fromDayKey(key) < s.now - 40 * DAY) delete h.drinks[key];
}

export function setDrink(s: GameState, d: DrinkHabit): Res {
  ensureHealth(s).drink = d;
  return ok(d === 'nao' ? 'Você não bebe mais. Sono e saúde agradecem.' : d === 'social' ? 'Só socialmente: bar, churrasco e jogo.' : 'Bebendo com frequência: mais resenha, mais ressaca e mais gasto.');
}
export function dryMonth(s: GameState): Res {
  ensureHealth(s).dryUntil = s.now + 30 * DAY;
  return ok('Mês sem álcool começou! 30 dias.');
}

export function setSmoking(s: GameState, cigs: number): Res {
  const h = ensureHealth(s);
  if (cigs === h.cigs) return fail('Nada mudou.');
  if (cigs === 0) {
    h.cigsBefore = h.cigs;
    h.cigs = 0;
    h.quitSince = s.now;
    getSick(s, 'abstinencia', { diagnosed: true, quiet: true });
    hlog(s, '🚭', 'Parou de fumar');
    return ok('Você parou de fumar! As 2 primeiras semanas são as piores. O adesivo de nicotina ajuda.');
  }
  const started = h.cigs === 0;
  h.cigs = cigs;
  h.quitSince = undefined;
  hlog(s, '🚬', started ? `Começou a fumar (${cigs}/dia)` : `Fumando ${cigs}/dia`);
  return ok(started ? `Agora você fuma ${cigs} cigarros por dia (${brl((cigs / 20) * PACK_PRICE * 30)}/mês). Saúde e fôlego vão cair.` : `Agora são ${cigs} cigarros por dia.`);
}

function habitsDaily(s: GameState) {
  const h = ensureHealth(s);
  const r = R(s);
  if (h.cigs) {
    const cost = Math.round((h.cigs / 20) * PACK_PRICE * 100) / 100;
    if (!charge(s, cost, 'compras', 'Cigarro').ok) { s.needs.stress = clamp(s.needs.stress + 8); notify(s, 'Sem dinheiro pro cigarro 🚬', 'A fissura bateu forte hoje.', 'alerta'); }
  }
  // recaída durante a abstinência
  const abst = active(s).find((c) => c.defId === 'abstinencia');
  if (abst && h.cigsBefore && s.needs.stress > 60 && r.chance(abst.relief && abst.relief > s.now ? 0.03 : 0.12)) {
    h.cigs = h.cigsBefore;
    h.quitSince = undefined;
    cure(s, abst, false);
    notify(s, 'Recaída 🚬', `O estresse pesou e você voltou a fumar (${h.cigs}/dia). Dá para tentar de novo quando quiser.`, 'alerta');
  }
  if (h.quitSince && !h.cigs && Math.round((s.now - h.quitSince) / DAY) === 30) {
    s.needs.happiness = clamp(s.needs.happiness + 10);
    notify(s, '30 dias sem cigarro! 🎉', 'Fôlego melhor, paladar de volta e dinheiro sobrando.', 'sucesso');
  }
  // bebida em casa para quem bebe com frequência
  if (h.drink === 'frequente' && !(h.dryUntil && h.dryUntil > s.now) && atHome(s) && r.chance(0.45)) {
    const price = Math.round(24 * cityFoodFactor(s.character.homeCityId) * 100) / 100;
    if (charge(s, price, 'alimentacao', 'Cerveja em casa').ok) drinkOccasion(s, 'casa');
  }
  const month = monthlyUnits(h, s.now);
  const k = 'alcool-aviso-' + dayKey(s.now).slice(0, 7);
  if (month > 70 && !s.counters[k]) { s.counters[k] = 1; notify(s, 'Bebendo demais 🍺', `${month} doses em 4 semanas. Fígado, pressão, sono e peso estão pagando a conta.`, 'perigo'); }
  if (h.dryUntil && h.dryUntil <= s.now && h.dryUntil > s.now - DAY) { notify(s, 'Mês sem álcool concluído! 🏅', 'Sono melhor e mais dinheiro na conta.', 'sucesso'); s.needs.happiness = clamp(s.needs.happiness + 6); }
}

// ---------- Virada do dia ----------

export function healthDaily(s: GameState) {
  const h = ensureHealth(s);
  const n = s.needs;
  const r = R(s);
  const yesterday = startOfDay(s.now) - DAY;
  const { d, m, y } = dateParts(s.now);
  // mensalidades no dia 1º (academia e plano), vencendo dia 10
  if (d === 1) {
    const due = Date.UTC(y, m - 1, 10, 12);
    const push = (name: string, amount: number) => amount > 0 && s.finance.bills.push({ id: uid(s, 'b'), kind: 'outros', name, amount, due, paid: false, overdueDays: 0, fine: 0 });
    const g = gymById(h.gym);
    if (g) push(`Academia — ${g.name}`, gymPrice(s, g.id));
    if (h.plan === 'basico' || h.plan === 'completo') push(`Plano de saúde — ${planDef(h.plan).name}`, planPrice(s, h.plan));
  }
  // plano da empresa acaba com o emprego
  if (h.plan === 'empresa' && !companyPlanOk(s)) {
    h.plan = 'sus';
    notify(s, 'Plano de saúde encerrado', 'Sem o emprego, o plano da empresa acabou. Você está só com o SUS (Perfil › Saúde).', 'alerta');
  }
  // trabalho de ontem: render com sono ruim, doença e ressaca
  const j = s.job;
  if (j && j.workedToday >= 2) {
    const last = lastNight(s);
    const sick = h.conditions.filter((c) => { const dd = condDef(c.defId); return dd.contagious || (dd.fx.energy ?? 0) <= -0.9 || dd.id === 'esgotamento'; });
    let delta = 0;
    const why: string[] = [];
    if (sick.length) { delta -= 2; why.push(condName(sick[0]).toLowerCase()); }
    if (hasCond(s, 'ressaca')) { delta -= 1.5; why.push('ressaca'); }
    if (last && last.hours < 5) { delta -= 1; why.push('noite mal dormida'); }
    if (!delta && h.fitness >= 65 && last && last.quality >= 75) delta += 0.3;
    if (delta) j.performance = clamp(j.performance + delta);
    if (delta < -1.5) notify(s, 'Rendeu pouco no trabalho', `Ontem você trabalhou com ${why.join(' e ')}. Desempenho ${delta.toLocaleString('pt-BR')}.${sick.some((c) => condDef(c.defId).contagious) ? ' E ainda arriscou passar para os colegas.' : ''}`, 'trabalho');
  }
  // INSS a partir do 16º dia de afastamento (por dia corrido)
  const ky = dayKey(yesterday);
  const leave = h.leaves.find((l) => ky >= l.from && ky <= l.to && ky > l.paidTo);
  if (leave && j) earn(s, Math.round((j.salary * 0.91 / 30) * 100) / 100, 'salario', 'Auxílio por incapacidade (INSS)');

  // evolução das condições
  for (const c of [...h.conditions]) {
    const dd = condDef(c.defId);
    if (c.until <= s.now) { cure(s, c); continue; }
    const treated = c.lastDose && s.now - c.lastDose < 36 * HOUR;
    if (dd.rx && dd.kind !== 'cronica' && !treated && s.now - c.since > 3 * DAY) { c.until += 0.6 * DAY; n.health = clamp(n.health - 1); }
    if (dd.worsens && !c.diagnosed && !treated && r.chance(dd.worsens.chance)) {
      const to = dd.worsens.to;
      if (to !== dd.id) { cure(s, c, false); getSick(s, to, { cause: `${dd.name.toLowerCase()} mal curada` }); }
    }
  }
  autoDoses(s);
  dailyIllnessRoll(s);
  mentalDaily(s);
  chronicRisk(s);
  habitsDaily(s);

  // condicionamento cai sem treino; peso segue dieta, álcool e exercício
  const lastWorkout = h.workouts[h.workouts.length - 1]?.t ?? 0;
  // sem treino o condicionamento cai até o nível de quem só anda no dia a dia (~22)
  if (s.now - lastWorkout > 3 * DAY && h.fitness > 22) h.fitness = clamp(h.fitness - (h.fitness > 50 ? 0.2 : 0.08), 22);
  const diet = s.food?.diet ?? 55;
  const week = recentWorkouts(s, 7).length;
  const units7 = [0, 1, 2, 3, 4, 5, 6].reduce((a, i) => a + (h.drinks[dayKey(s.now - i * DAY)] ?? 0), 0);
  h.weight = Math.round(clamp(h.weight + ((60 - diet) / 100) * 0.05 + units7 * 0.0015 - week * 0.012 + (h.fitness < 30 ? 0.004 : 0) - (h.cigs ? 0.004 : 0), 40, 180) * 100) / 100;
  // nutricionista: a dieta melhora mais rápido durante o plano
  if (h.nutriUntil && h.nutriUntil > s.now && s.food) s.food.diet = clamp(s.food.diet + (75 - s.food.diet) * 0.05);

  // avisos: jogo e viagem com a saúde ruim
  const sickNow = h.conditions.filter((c) => condDef(c.defId).kind !== 'cronica' && c.defId !== 'dor-muscular');
  if (sickNow.length) {
    const my = s.character.clubId;
    const game = s.league.fixtures.find((f) => !f.played && (f.home === my || f.away === my) && f.kickoff >= s.now && f.kickoff < s.now + DAY && s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido'));
    if (game) notify(s, 'Dia de jogo, mas...', `Você tem ingresso hoje e está com ${condName(sickNow[0]).toLowerCase()}. Ir ao estádio pode atrasar a recuperação${condDef(sickNow[0].defId).contagious ? ' e passar para os outros' : ''}.`, 'jogo');
    const trip = s.bookings.find((b) => b.status === 'confirmada' && b.option.depart > s.now && b.option.depart < s.now + 2 * DAY);
    const bad = sickNow.find((c) => condDef(c.defId).noTravel);
    if (trip && bad) notify(s, 'Viagem chegando 🧳', `${condName(bad)}: viajar nos próximos 2 dias vai ser difícil. Trate antes ou pense em remarcar (aba Viagens).`, 'viagem');
  }
  // alertas de saúde geral (substituem o antigo aviso do sim)
  if (n.health < 20 && !s.counters['saude-' + dayKey(s.now)]) {
    s.counters['saude-' + dayKey(s.now)] = 1;
    notify(s, 'Saúde em risco', 'Sua saúde está muito baixa. Vá ao médico ou à UPA (Perfil › Saúde).', 'perigo');
  }
  for (const k of Object.keys(s.counters)) if ((k.startsWith('deitar-') || k.startsWith('rotina-treino-') || k.startsWith('dose-') || k.startsWith('sem-remedio-')) && k.slice(-10) < dayKey(s.now - 5 * DAY)) delete s.counters[k];
}

/** Resumo para cartões de outras telas. */
export function healthSummary(s: GameState) {
  const h = ensureHealth(s);
  const avg = sleepAvg(s);
  return { fitness: h.fitness, mental: mentalScore(s), sleep: avg, conditions: h.conditions, plan: planDef(h.plan), gym: gymById(h.gym) };
}

export { CONDITIONS, GYMS, MEDS, PLANS, VISITS, WORKOUTS };
