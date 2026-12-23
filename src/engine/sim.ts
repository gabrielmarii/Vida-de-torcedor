// Núcleo da simulação: avança o relógio em passos de 15 minutos e
// interliga vida pessoal, trabalho, viagens, partidas e finanças.

import { scanList, scanWindow } from './scan';
import { braReaction } from './nations';
import { venueOf } from './world';
import { cityById } from '../data/cities';
import { clubById } from '../data/clubs';
import { jobDef } from '../data/jobs';
import { addXp, checkAchievements, unlock } from './achievements';
import { docCheck } from './abroad';
import { countryOf } from '../data/international';
import { checkMatchConflicts, pushEvent, rollDailyEvent } from './events';
import { charge, earn, energyCut, financeDaily } from './finance';
import { isEuroComp } from '../data/euro';
import { altitudeOnArrive, docsDaily } from './abroad';
import { stubOf } from './ticketStub';
import { addNews, closeSeason, expireStaleTickets, compLabel, dailyTransfers, ofComp, divisionsOf, isClassic, isFinal, matchWinner, maybeCoachChange, progressCompetitions, simulateFixture, tieWinner } from './league';
import { birthdaysOn, socialDaily } from './social';
import { DAY, HOUR, MIN, ageAt, dateParts, dayKey, fmtDateTime, fmtTime, hourOf, minuteOfDay, startOfDay, weekday } from './time';
import { STADIUM_BASE_MIN, urbanCost } from './travel';
import type { Fixture, GameState, MatchLogEntry, TravelBooking, TxCategory } from './types';
import { R, brl, clamp, notify, uid } from './util';
import { incomeDaily, runGigCommitment } from './income';
import { businessMonthly, hourlyRate, isFlex, isRemote, refreshJobOffers, workDaily, workWindowAt } from './work';
import { accrueFlex, flexAuto, homeOfficeActive, homeOfficeEff, workFlexDaily } from './workFlex';
import { ticketPlace } from './stadium';
import { buildLive } from './live';
import { lotteryDaily, lotteryStep } from './lottery';
import { addMoment, phoneDaily, phoneOnArrive, phoneOnMatch, phoneStep, runInviteCommitment } from './phone';
import { runScheduledVisit, tourismOnArrive } from './tourism';
import { ensureRentals, processRentals } from './rental';
import { idolSelfie } from './album';
import { checkFakeAtGate } from './scalper';
import { memoriesOnArrive, memoriesOnStadiumGame, memoryOnShirt, memoryOnSeason, clubHue } from './memories';
import { socioCheckin, socioDaily } from './socio';
import { torcidaDaily, torcidaOnArrive, torcidaOnGame } from './torcida';
import { standOnFullTime } from './stand';
import { arenaDaily, arenaOnFullTime, arenaOnLate } from './arena';
import { festaOnFullTime } from './festa';
import { fanLifeDaily, fanLifeOnFullTime } from './fanLife';
import { lifeUpDaily } from './lifeUp';
import { scaleNeedsDrop } from './difficulty';
import { routineStep } from './routine';
import { digestDaily } from './digest';
import { arcsDaily } from './arcs';
import { yearbookClose, yearbookDaily, yearbookDraft } from './yearbook';
import { sagaDaily, sagaOnSeasonEnd } from './saga';
import { marketDaily, marketOnSeasonEnd } from './market';
import { fanFamilyDaily, fanFamilyOnStadium } from './fanFamily';
import { fanCelebrateDaily, fanCelebrateOnBra } from './fanCelebrate';
import { processHolds } from './groupPay';
import { dreamSync } from './dream';
import { connectionInfo, hasPriority, processPlans, voyageDaily, voyageOnArrive, voyageOnStadium, voyageOnStayDone } from './voyage';
import { homeHappy, homeRest, housingDaily } from './housing';
import { autoMeal, foodDaily, foodNeeds, hungerCheck } from './food';
import { climateDaily, weatherAtStadium, weatherTravel } from './climateLife';
import { healthDaily, healthNeeds, runHealthVisit } from './health';
import { roadStopsOnArrive, roadStopsTick } from './roadStopsRun';
import { seasonPassDaily } from './seasonPass';
import { caravanDaily, caravanOnArrive } from './caravan';
import { caravanRoadOnArrive, caravanRoadOnFullTime, caravanRoadTick } from './caravanRoad';
import { fanTripOnArrive, fanTripOnGame, passengerTick, stayCheckIn } from './fanTrip';
import { botecoDaily, botecoOnFullTime, botecoStep } from './boteco';
import { bastidoresDaily, bastidoresOnFullTime, bastidoresPreClose } from './bastidores';
import { varzeaDaily, varzeaStep } from './varzea';
import { podcastsDaily, podcastsStep } from './podcasts';
import { mediaDaily } from './media';
import { clubLifeDaily, clubLifeOnFullTime, clubLifeOnStadium } from './clubLife';
import { alarmsDaily, alarmsStep } from './roundAgenda';
import { tripPlansDaily } from './tripPlanner';
import { eurotripDaily } from './eurotrip';
import { tripCrewDaily } from './tripCrew';
import { dayTripsDaily } from './dayTrip';
import { insuranceOnCancel, rollMishaps, tripExtrasDaily } from './tripExtras';
import { mundialPassDaily } from './mundialTrip';
import { crewStep } from './mundialCrew';
import { lifeDaily, runLifeCommitment } from './life';
import { ownershipMonthly } from './ownership';
import { luxuryMonthly } from './luxury';
import { shirtsMonthly } from './shirts';
import { collectionsMonthly } from './collections';
import { careerDaily, runCareerCommitment } from './career';
import { careerOnFullTime } from './careerPlay';
import { carDaily, carOnArrive, carOnDepart } from './carUse';
import { matchDayStep } from './matchDay';
import { liveBoostOnFullTime } from './liveBoost';
import { momentsOnFullTime } from './playMoments';
import { preAfterDaily, preAfterOnFullTime, preAfterStep } from './preAfter';
import { finalDayStep } from './finalDay';
import { clubMoodDaily, clubMoodOnCoach, clubMoodOnFullTime, clubMoodOnSeason, clubMoodStep, isMajorTitle, titleFestStart } from './clubMood';
import { friendsDaily, recordShared } from './friends';
import { giftsDaily, giftsStep } from './gifts';
import { ACCESS_RISK, accessCost, accessOptions, terminalOf } from '../data/terminals';

export const STEP = 15 * MIN;

/** Cobra no saldo; se faltar, tenta o cartão. */
export function chargeAny(s: GameState, amount: number, cat: TxCategory, desc: string) {
  if (charge(s, amount, cat, desc).ok) return true;
  return charge(s, amount, cat, desc, { type: 'credito', installments: 1 }).ok;
}

export function startActivity(s: GameState, kind: string, label: string, minutes: number, timed = false) {
  s.activity = { kind, label, start: s.now, until: s.now + minutes * MIN, ...(timed ? { timed: true } : {}) };
}

export const stayAt = (s: GameState, cityId: string, t: number) =>
  s.stays.find((st) => st.status !== 'cancelada' && st.cityId === cityId && t >= st.checkIn - 10 * HOUR && t < st.checkOut);

export type Status = 'transito' | 'atividade' | 'trabalho' | 'sono' | 'livre';

export function statusAt(s: GameState, t = s.now): { status: Status; absentFromWork: boolean; overtime: boolean; bank?: boolean } {
  const work = workWindowAt(s, t);
  const busy = !!s.location.transit || (s.activity && t < s.activity.until);
  const remoteOk = s.job ? isRemote(s.job) : false;
  const atWorkCity = s.location.cityId === s.character.homeCityId || remoteOk;
  if (work) {
    if (!busy && atWorkCity) return { status: 'trabalho', absentFromWork: false, overtime: work.overtime, bank: work.bank };
    return { status: s.location.transit ? 'transito' : busy ? 'atividade' : 'livre', absentFromWork: true, overtime: work.overtime };
  }
  if (s.location.transit) return { status: 'transito', absentFromWork: false, overtime: false };
  if (s.activity && t < s.activity.until) return { status: s.activity.kind === 'sono' ? 'sono' : 'atividade', absentFromWork: false, overtime: false };
  const h = hourOf(t);
  if (h >= 23 || h < 7 || (h < 10 && s.needs.sleep < 50) || s.needs.sleep < 5) return { status: 'sono', absentFromWork: false, overtime: false };
  return { status: 'livre', absentFromWork: false, overtime: false };
}

// ---------- Necessidades ----------

function updateNeeds(s: GameState, dtH: number) {
  const n = s.needs;
  const before = { sleep: n.sleep, satiety: n.satiety, energy: n.energy };
  const st = statusAt(s);
  const job = s.job;
  if (st.status === 'trabalho' && job) {
    const def = jobDef(job.defId);
    n.energy -= 3.2 * dtH;
    n.sleep -= 3.6 * dtH;
    n.stress += def.stress * 1.6 * dtH * (s.character.personality === 'workaholic' ? 0.6 : 1);
    n.satiety -= 4 * dtH;
    // hora extra no banco de horas não é paga agora: vira folga paga depois
    if (st.bank) job.hourBank = (job.hourBank ?? 0) + dtH;
    else if (isFlex(job) && !st.overtime) accrueFlex(s, job, dtH);
    else s.finance.pendingSalary += hourlyRate(job) * dtH * (st.overtime ? 1.5 : 1);
    job.workedToday += dtH;
  } else if (job && st.status !== 'sono' && homeOfficeActive(s)) {
    // home office: de casa, do hotel ou até no ônibus (rende menos fora de casa)
    const eff = homeOfficeEff(s);
    const def = jobDef(job.defId);
    n.energy -= 2.4 * dtH;
    n.sleep -= 3.4 * dtH;
    n.stress += def.stress * 1.1 * dtH * (s.character.personality === 'workaholic' ? 0.6 : 1) * (eff < 0.6 ? 1.3 : 1);
    n.satiety -= 3.6 * dtH;
    accrueFlex(s, job, dtH * eff);
    job.workedToday += dtH * eff;
  } else if (st.status === 'sono') {
    const away = s.location.cityId !== s.character.homeCityId;
    const goodBed = !away || !!stayAt(s, s.location.cityId, s.now);
    const rest = homeRest(s);
    const q = goodBed ? 1 + rest / 40 : 0.45;
    n.sleep += 11.5 * q * dtH;
    n.energy += 7 * q * dtH;
    n.stress -= 0.8 * dtH;
    n.satiety -= 1.2 * dtH;
    if (!goodBed && !s.counters['dormiu-mal-' + dayKey(s.now)]) {
      s.counters['dormiu-mal-' + dayKey(s.now)] = 1;
      notify(s, 'Noite mal dormida', `Sem hospedagem reservada em ${cityById(s.location.cityId).name}, você dormiu mal.`, 'alerta');
    }
  } else if (st.status === 'transito') {
    const b = s.bookings.find((x) => x.id === s.location.transit);
    const h = hourOf(s.now);
    const night = h >= 23 || h < 6;
    const comfort = b?.option.mode === 'onibus' ? (b.category.includes('Leito') ? 0.7 : b.category === 'Semi-leito' ? 0.45 : 0.25) : b?.option.mode === 'aviao' ? 0.2 : 0.15;
    if (night) n.sleep += 10 * comfort * dtH; else n.sleep -= 3 * dtH;
    n.energy -= (b?.option.mode === 'carro' ? 4 : 2.2) * dtH;
    n.stress += 0.4 * dtH;
    n.satiety -= 3 * dtH;
  } else {
    n.energy -= 1.6 * dtH;
    n.sleep -= 3.8 * dtH;
    n.satiety -= 3.8 * dtH;
    n.stress -= 0.25 * dtH;
  }
  if (st.absentFromWork && job) job.absentToday += dtH;
  // efeitos colaterais
  if (n.satiety < 15) { n.health -= 0.6 * dtH; n.happiness -= 0.8 * dtH; }
  if (n.sleep < 15) { n.health -= 0.3 * dtH; n.stress += 1 * dtH; n.energy = Math.min(n.energy, 30); }
  if (n.stress > 80) n.health -= 0.35 * dtH;
  foodNeeds(s, n, dtH);
  scaleNeedsDrop(s, before);
  healthNeeds(s, n, dtH, st.status);
  if (n.health < 100 && n.satiety > 40 && n.sleep > 40 && n.stress < 60) n.health += 0.15 * dtH;
  const baseline = 55 + homeHappy(s) + (s.relationship.status !== 'solteiro' ? 5 : 0) + (s.fan.passion - 50) / 10;
  n.happiness += (baseline - n.happiness) * 0.004 * dtH;
  if (n.stress > 70) n.happiness -= 0.3 * dtH;
  for (const k of Object.keys(n) as (keyof typeof n)[]) n[k] = clamp(n[k]);
}

function meals(s: GameState, t0: number, t1: number) {
  const slots = [[7 * 60 + 30, 'cafe'], [12 * 60 + 30, 'almoco'], [19 * 60 + 30, 'jantar']] as const;
  for (const [mealMin, slot] of slots) {
    const mt = startOfDay(t1) + mealMin * MIN;
    if (!(mt > t0 && mt <= t1)) continue;
    const st = statusAt(s, mt);
    if (st.status === 'sono') continue;
    autoMeal(s, slot, mt, st.status === 'trabalho');
  }
  hungerCheck(s);
}

// ---------- Viagens ----------

const MODE_NAME = { aviao: 'voo', onibus: 'ônibus', carro: 'viagem de carro', caravana: 'caravana' };

/** Cobra o acesso ao terminal de embarque e sorteia imprevisto no caminho. Devolve um motivo se perdeu a saída. */
function accessFromStart(s: GameState, b: TravelBooking): string | null {
  const o = b.option;
  if (!b.accessFrom || (o.mode !== 'aviao' && o.mode !== 'onibus')) return null;
  const term = terminalOf(o.mode, o.fromTerminal, o.fromCity);
  if (!term) return null;
  const opt = accessOptions(term, o.fromTransferMin ?? o.transferMin).find((x) => x.mode === b.accessFrom);
  if (!opt) return null;
  const cost = accessCost(opt, b.passengers);
  chargeAny(s, cost, 'transporte', `${opt.name} até ${term.name}`);
  const r = R(s);
  if (!r.chance(ACCESS_RISK[opt.mode] * (term.size === 3 ? 1.3 : 1))) return null;
  b.incidents.push(`Imprevisto no caminho (${opt.name})`);
  const lose = o.mode === 'aviao' ? (b.checkedIn ? 0.15 : 0.45) : 0.3;
  if (!hasPriority(s, o.company) && r.chance(lose)) return `${opt.name} atrasou muito no caminho para ${term.name}: você chegou depois do fechamento do embarque. Remarque na aba Viagens.`;
  notify(s, 'Aperto no caminho', `${opt.name} demorou, mas você chegou ao ${term.name} a tempo.`, 'viagem');
  return null;
}

function accessToEnd(s: GameState, b: TravelBooking) {
  const o = b.option;
  if (!b.accessTo || (o.mode !== 'aviao' && o.mode !== 'onibus')) return;
  const term = terminalOf(o.mode, o.toTerminal, o.toCity);
  const opt = term ? accessOptions(term, o.transferMin).find((x) => x.mode === b.accessTo) : undefined;
  if (term && opt) chargeAny(s, accessCost(opt, b.passengers), 'transporte', `${opt.name}: saída de ${term.name}`);
}

function departBooking(s: GameState, b: TravelBooking) {
  const o = b.option;
  const r = R(s);
  const where = cityById(o.fromCity).name;
  if (s.location.cityId !== o.fromCity || (s.location.transit && s.location.transit !== b.id)) {
    b.status = 'perdida';
    notify(s, `Você perdeu o ${MODE_NAME[o.mode]}!`, `Você não estava em ${where} no horário de saída (${fmtTime(o.depart)}). Remarque na aba Viagens.`, 'perigo');
    return;
  }
  const accessErr = accessFromStart(s, b);
  if (accessErr) { b.status = 'perdida'; notify(s, `Perdeu o ${MODE_NAME[o.mode]}!`, accessErr, 'perigo'); return; }
  if (o.mode === 'aviao' && !b.checkedIn && !hasPriority(s, o.company) && r.chance(0.35)) {
    b.status = 'perdida';
    notify(s, 'Perdeu o voo ✈️', 'Sem check-in antecipado, a fila do balcão foi longa e o embarque fechou. Remarque a passagem.', 'perigo');
    return;
  }
  let delay = 0;
  const inc: string[] = [];
  if (o.mode === 'aviao') {
    if (r.chance(0.03)) {
      b.status = 'remarcar';
      notify(s, 'Voo cancelado ❌', `${o.company} cancelou o voo ${o.code}. Remarque sem custo na aba Viagens.`, 'perigo');
      b.incidents.push('Voo cancelado pela companhia');
      insuranceOnCancel(s, b);
      return;
    }
    if (r.chance(0.1)) { const g = `${r.pick(['A', 'B', 'C'])}${r.int(1, 30)}`; inc.push(`Mudança de portão: ${b.gate} → ${g}`); b.gate = g; }
    if (r.chance(0.18)) { const d = r.int(20, 150); delay += d; inc.push(`Atraso de ${d} min`); }
    const conn = connectionInfo(o);
    if (conn) {
      const missed = delay > conn.layoverMin - 35 || r.chance(conn.missChance);
      if (missed) {
        delay += 180;
        inc.push(`Perda de conexão em ${o.legs[0].to}: realocado no próximo voo (+3h)`);
        const meal = 60 * b.passengers;
        earn(s, meal, 'viagens', `Voucher de alimentação — ${o.company}`);
        inc.push(`A companhia deu voucher de lanche de ${brl(meal)}`);
      } else if (conn.level === 'curta') inc.push(`Conexão curta em ${o.legs[0].to}: você correu e pegou o voo por pouco`);
    }
  } else if (o.mode === 'onibus' || o.mode === 'caravana') {
    // o veículo da sua caravana é fretado por você: a empresa não cancela
    if (!o.caravanId && r.chance(0.02)) {
      b.status = 'remarcar';
      notify(s, 'Viagem cancelada ❌', `${o.company} cancelou a viagem das ${fmtTime(o.depart)}. Remarque sem custo.`, 'perigo');
      b.incidents.push('Viagem cancelada pela empresa');
      insuranceOnCancel(s, b);
      return;
    }
    if (r.chance(0.22)) { const d = r.int(15, 100); delay += d; inc.push(`Trânsito intenso: +${d} min`); }
    if (r.chance(0.05)) { const d = r.int(60, 200); delay += d; inc.push(`Problema mecânico: troca de ônibus (+${d} min)`); }
  } else if (o.mode === 'carro') {
    if (r.chance(0.3)) { const d = r.int(10, 90); delay += d; inc.push(`Trânsito na rodovia: +${d} min`); }
    if (o.rentalId && r.chance(0.03)) { const d = r.int(30, 70); delay += d; inc.push(`Pneu furado no carro alugado: troca pelo estepe (+${d} min)`); }
    const cd = carOnDepart(s, b, r, inc);
    if (cd.abort) { b.status = 'perdida'; notify(s, 'Viagem de carro cancelada 🚫', cd.abort, 'perigo'); return; }
    delay += cd.delay;
  }
  const wx = weatherTravel(s, o.mode, o.fromCity, o.toCity, o.depart);
  if (wx.cancel) {
    b.status = 'remarcar';
    notify(s, 'Voo cancelado pelo tempo ⛈️', `${o.company} cancelou o voo ${o.code} por causa do temporal. Remarque sem custo na aba Viagens.`, 'perigo');
    b.incidents.push(...wx.notes);
    insuranceOnCancel(s, b);
    return;
  }
  delay += wx.delay;
  inc.push(...wx.notes);
  b.delayMin = delay;
  inc.push(...rollMishaps(s, b, delay));
  b.incidents.push(...inc);
  b.status = 'em-andamento';
  // carro: se você chegou atrasado ao ponto de partida, a saída é quando você chega
  const wait = o.mode === 'carro' ? Math.max(0, Math.round((s.now - o.depart) / MIN)) : 0;
  if (wait >= 15) { delay += wait; inc.push(`Saída adiada: você só pegou a estrada às ${fmtTime(s.now)}`); }
  b.actualDepart = o.depart + (o.mode === 'aviao' ? delay : wait >= 15 ? wait : 0) * MIN;
  b.actualArrive = o.arrive + delay * MIN;
  s.location.transit = b.id;
  if (inc.length) notify(s, `Imprevisto na ${MODE_NAME[o.mode]}`, inc.join(' • ') + ` Nova chegada: ${fmtDateTime(b.actualArrive)}.`, 'viagem');
  if (s.activity) s.activity = null;
}

/** Chegada ao exterior: imigração, altitude e conquistas internacionais. */
function abroadOnArrive(s: GameState, b: TravelBooking) {
  const o = b.option;
  const to = cityById(o.toCity);
  const home = cityById(s.character.homeCityId);
  if (to.country === home.country) return;
  const countries = new Set(s.fan.countries ?? []);
  const wasNew = !countries.has(to.country);
  countries.add(to.country);
  s.fan.countries = [...countries];
  s.counters['viagens-intl'] = (s.counters['viagens-intl'] ?? 0) + 1;
  unlock(s, 'primeira-internacional');
  if (countries.size >= 3) unlock(s, 'tres-paises');
  if ([...countries].filter((c) => !countryOf(c).passportOnly).length >= 6) unlock(s, 'sul-americano');
  const doc = o.mode === 'aviao' || o.mode === 'onibus' || o.mode === 'carro' ? docCheck(s, s.now, to.country) : null;
  notify(s, `Imigração: bem-vindo a ${to.country} ${countryOf(to.country).flag}`, `${doc?.doc ?? 'Documento'} conferido${wasNew ? ' e carimbo novo no passaporte mental' : ''}. ${countryOf(to.country).tip}`, 'viagem');
  altitudeOnArrive(s, to.id);
}

function arriveBooking(s: GameState, b: TravelBooking) {
  const o = b.option;
  b.status = 'concluida';
  s.location.transit = null;
  s.location.cityId = o.toCity;
  const rental = o.rentalId ? ensureRentals(s).find((x) => x.id === o.rentalId) : undefined;
  if (rental) rental.kmDriven += o.distanceKm;
  else if (o.mode === 'carro') carOnArrive(s, b);
  if (o.toCity !== s.character.homeCityId) {
    s.fan.trips += 1;
    if (o.mode === 'caravana') s.fan.caravans += 1;
    addXp(s, 15);
  }
  memoriesOnArrive(s, b);
  torcidaOnArrive(s, b);
  caravanRoadOnArrive(s, b);
  caravanOnArrive(s, b);
  fanTripOnArrive(s, b);
  accessToEnd(s, b);
  voyageOnArrive(s, b);
  abroadOnArrive(s, b);
  roadStopsOnArrive(s, b);
  phoneOnArrive(s, b);
  tourismOnArrive(s, b);
  notify(s, `Chegou em ${cityById(o.toCity).name}`, `${o.company} • ${fmtDateTime(s.now)}${b.delayMin ? ` (atraso de ${b.delayMin} min)` : ''}.`, 'viagem');
}

function processTravel(s: GameState, t0: number, t1: number) {
  const list = [...s.bookings].sort((a, b) => a.option.depart - b.option.depart);
  for (const b of list) {
    if (b.status === 'confirmada' && b.option.mode === 'carro' && b.option.depart <= t1) {
      // De carro dá para sair um pouco depois: espera você chegar (voo atrasado,
      // retirada do carro alugado) por até 12h antes de dar a viagem como perdida.
      const rental = b.option.rentalId ? ensureRentals(s).find((x) => x.id === b.option.rentalId) : undefined;
      const ready = s.location.cityId === b.option.fromCity && !s.location.transit && (!rental || rental.status === 'ativa') && (!s.activity || s.activity.kind !== 'locadora' || s.activity.until <= t1);
      if (ready || t1 - b.option.depart >= 12 * HOUR) departBooking(s, b);
      else if (b.option.depart > t0) notify(s, 'Saída de carro adiada', `Você ainda não está pronto para sair de ${cityById(b.option.fromCity).name}. A viagem começa assim que você chegar${rental && rental.status === 'reservada' ? ' e retirar o carro' : ''}.`, 'viagem');
      continue;
    } else if (b.status === 'confirmada' && b.option.depart > t0 && b.option.depart <= t1) departBooking(s, b);
    if (b.status === 'em-andamento') { roadStopsTick(s, b, Math.min(t1, b.actualArrive)); passengerTick(s, b, Math.min(t1, b.actualArrive)); caravanRoadTick(s, b, Math.min(t1, b.actualArrive)); }
    if (b.status === 'em-andamento' && b.actualArrive > t0 && b.actualArrive <= t1) arriveBooking(s, b);
    // lembrete de check-in
    if (b.status === 'confirmada' && b.option.mode === 'aviao' && !b.checkedIn) {
      const open = b.option.depart - 48 * HOUR;
      if (open > t0 && open <= t1) notify(s, 'Check-in aberto', `Faça o check-in do voo ${b.option.code} (${fmtDateTime(b.option.depart)}).`, 'viagem');
    }
  }
  processRentals(s, t0, t1);
  for (const st of s.stays) {
    if (st.status === 'reservada' && st.checkIn <= t1) { st.status = 'ativa'; stayCheckIn(s, st); }
    if (st.status === 'ativa' && st.checkOut <= t1) { st.status = 'concluida'; voyageOnStayDone(s, st.cityId, Math.max(1, Math.round((startOfDay(st.checkOut) - startOfDay(st.checkIn)) / DAY))); }
  }
}

// ---------- Partidas ----------

function lastArrivalInto(s: GameState, cityId: string, before: number) {
  return s.bookings
    .filter((b) => b.status === 'concluida' && b.option.toCity === cityId && b.actualArrive <= before && before - b.actualArrive < 2 * DAY)
    .sort((a, b) => b.actualArrive - a.actualArrive)[0];
}

function onKickoff(s: GameState, f: Fixture) {
  const my = s.character.clubId;
  f.live = buildLive(s, f);
  const stadiumCity = venueOf(f).cityId;
  const ticket = s.tickets.find((t) => t.fixtureId === f.id && t.status === 'valido');
  const entry: MatchLogEntry = { fixtureId: f.id, how: 'perdeu', t: s.now };
  const st = statusAt(s, s.now - 1);
  if (ticket) {
    if (s.location.cityId === stadiumCity && !s.location.transit) {
      const arr = lastArrivalInto(s, stadiumCity, f.kickoff);
      const urban = urbanCost(ticket.urbanMode, STADIUM_BASE_MIN);
      let lateMin = 0;
      if (arr) lateMin = Math.round((arr.actualArrive + (arr.option.transferMin + urban.minutes) * MIN - f.kickoff) / MIN);
      if (s.activity && s.activity.until > f.kickoff && s.activity.kind !== 'estadio') lateMin = Math.max(lateMin, Math.round((s.activity.until - f.kickoff) / MIN));
      if (checkFakeAtGate(s, ticket, f)) {
        entry.how = 'perdeu';
      } else if (lateMin > 100) {
        ticket.status = 'perdido';
        ticket.lostReason = `Chegou ${lateMin} min depois do início do jogo.`;
        entry.how = st.status === 'trabalho' ? 'radio' : 'perdeu';
        notify(s, 'Não deu tempo! 😭', `Você chegaria ao estádio ${lateMin} min depois do início. Ingresso perdido.`, 'perigo');
      } else {
        // o dia de jogo (matchDay.ts) já cobrou a ida quando você saiu de casa
        if (ticket.urbanMode !== 'a-pe' && !s.counters[`md-urban:${f.id}`] && !chargeAny(s, urban.price, 'transporte', `${ticket.urbanMode === 'uber' ? 'Uber' : ticket.urbanMode === 'taxi' ? 'Táxi' : 'Transporte'} até o ${venueOf(f).stadium}`)) {
          ticket.urbanMode = 'a-pe';
        }
        ticket.status = 'usado';
        weatherAtStadium(s, f.kickoff, venueOf(f).cityId, ticket.sector === 'camarote' || ticket.sector === 'cadeira-especial');
        entry.how = 'estadio';
        entry.late = lateMin > 0;
        arenaOnLate(s, f, lateMin);
        s.activity = { kind: 'estadio', label: `No ${venueOf(f).stadium}`, start: s.now, until: f.kickoff + 150 * MIN };
        notify(s, lateMin > 0 ? `Chegou atrasado (${lateMin} min) 🏃` : 'Bola rolando! 🏟️', `Você está no ${venueOf(f).stadium} para ${clubById(f.home).name} x ${clubById(f.away).name}.`, 'jogo');
      }
    } else {
      ticket.status = 'perdido';
      ticket.lostReason = s.location.transit ? `Em trânsito quando a bola rolou (o jogo era em ${cityById(stadiumCity).name}).` : `Você não estava em ${cityById(stadiumCity).name} quando a bola rolou.`;
      notify(s, 'Ingresso perdido 🎟️', `O jogo começou e você não está em ${cityById(stadiumCity).name}${s.location.transit ? ' (ainda em trânsito)' : ''}.`, 'perigo');
    }
  }
  if (entry.how === 'perdeu') {
    if (s.activity && s.activity.kind === 'bar-jogo' && s.activity.until > s.now) entry.how = 'bar';
    else if (st.status === 'livre' || st.status === 'sono') entry.how = energyCut(s) || s.location.cityId !== s.character.homeCityId ? 'radio' : 'tv';
    else if (st.status === 'trabalho' || st.status === 'transito') entry.how = 'radio';
  }
  entry.note = f.home === my || f.away === my ? undefined : 'outro';
  s.matchLog.unshift(entry);
  s.matchLog = s.matchLog.slice(0, 300);
}

function onFullTime(s: GameState, f: Fixture) {
  const my = s.character.clubId;
  const watchedTv = !!s.tvPicks?.includes(f.id);
  if (watchedTv) s.tvPicks = s.tvPicks!.filter((id) => id !== f.id);
  simulateFixture(s, f);
  careerOnFullTime(s, f);
  if (f.home !== my && f.away !== my) {
    // torcedor no estádio num jogo de outros times (ingresso do pacote do Mundial)
    const t = s.tickets.find((x) => x.fixtureId === f.id && x.status === 'usado');
    const e = s.matchLog.find((x) => x.fixtureId === f.id);
    braReaction(s, f, watchedTv || e?.how === 'estadio');
    fanCelebrateOnBra(s, f, watchedTv || e?.how === 'estadio');
    if (t && e?.how === 'estadio') {
      const stadium = venueOf(f).stadium;
      s.fan.gamesAttended += 1;
      if (!s.fan.stadiums.includes(stadium)) s.fan.stadiums.push(stadium);
      if (isFinal(f)) s.fan.finalsAttended += 1;
      if (f.comp === 'intercontinental' || f.comp === 'mundial' || f.comp === 'champions' || f.comp === 'selecoes') unlock(s, 'jogo-fifa');
      s.needs.happiness = clamp(s.needs.happiness + (isFinal(f) ? 8 : 5));
      s.needs.energy = clamp(s.needs.energy - 10);
      addXp(s, 40 + (isFinal(f) ? 100 : 0));
      notify(s, 'Que jogão! 🏟️', `Você viu ${clubById(f.home).name} ${f.hg} x ${f.ag} ${clubById(f.away).name} no ${stadium}.`, 'jogo');
    }
    return;
  }
  const L = s.league;
  const winner = matchWinner(f);
  const result: 'V' | 'E' | 'D' = winner === my ? 'V' : winner === null ? 'E' : 'D';
  const entry = s.matchLog.find((e) => e.fixtureId === f.id);
  const how = entry?.how ?? 'perdeu';
  if (entry) entry.result = result;
  fanLifeOnFullTime(s, f, result, how);
  const classic = isClassic(f);
  const final = isFinal(f);
  const opp = clubById(f.home === my ? f.away : f.home);
  const score = `${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short}${f.pens ? ` (pên. ${f.pens[0]}x${f.pens[1]})` : ''}`;
  const weight = (how === 'estadio' ? 1.6 : how === 'bar' ? 1.2 : how === 'tv' ? 1 : 0.6) * (classic ? 1.4 : 1) * (final ? 2 : 1);
  const n = s.needs;
  const fan = s.fan;
  if (result === 'V') { n.happiness += 7 * weight; n.stress -= 4 * weight; fan.passion += 0.8 * weight; }
  else if (result === 'D') { n.happiness -= 6 * weight; n.stress += 4 * weight; fan.passion += 0.2; }
  else { n.happiness += 0.5 * weight; }
  n.happiness = clamp(n.happiness);
  n.stress = clamp(n.stress);
  fan.passion = clamp(fan.passion);
  if (how === 'estadio') {
    const t = s.tickets.find((x) => x.fixtureId === f.id && x.status === 'usado');
    const away = f.home !== my && !f.venue;
    fan.gamesAttended += 1;
    if (away) fan.awayGames += 1;
    if (classic) fan.classicsAttended += 1;
    if (final) fan.finalsAttended += 1;
    const stadium = venueOf(f).stadium;
    const newStadium = !fan.stadiums.includes(stadium);
    if (newStadium) fan.stadiums.push(stadium);
    socioCheckin(s, f, classic);
    clubLifeOnStadium(s, f, result);
    torcidaOnGame(s, f, result, classic, away);
    standOnFullTime(s, f);
    arenaOnFullTime(s, f);
    festaOnFullTime(s, f);
    fanFamilyOnStadium(s, f, result);
    voyageOnStadium(s, f, result);
    fanTripOnGame(s, f, true);
    dreamSync(s);
    if (cityById(venueOf(f).cityId).country !== cityById(s.character.homeCityId).country) unlock(s, 'jogo-exterior');
    if (f.comp === 'libertadores') unlock(s, 'primeira-libertadores');
    if (f.comp === 'intercontinental' || f.comp === 'mundial' || f.comp === 'champions' || f.comp === 'selecoes') unlock(s, 'jogo-fifa');
    memoriesOnStadiumGame(s, f, result, newStadium);
    fan.reputation = clamp(fan.reputation + (away ? 2 : 1) + (fan.torcidaMember ? 1 : 0));
    addXp(s, 40 + (away ? 30 : 0) + (classic ? 30 : 0) + (final ? 100 : 0) + (result === 'V' ? 10 : 0) - (entry?.late ? 15 : 0));
    n.energy = clamp(n.energy - 12);
    s.inventory.push({ id: uid(s, 'i'), itemId: 'ingresso', name: `Ingresso: ${score}`, category: 'ingresso', acquiredAt: s.now, note: `${stadium} • ${fmtDateTime(f.kickoff)}${t ? ` • ${ticketPlace(t)}` : ''}`, displayed: true, value: 0, stub: stubOf(s, f, t) });
    if (t) for (const pid of t.companions) {
      const p = s.people.find((x) => x.id === pid);
      if (p) { p.affinity = clamp(p.affinity + 10); p.lastContact = s.now; }
    }
    if (t) recordShared(s, t.companions, 'jogo', 6 + (away ? 3 : 0) + (classic ? 2 : 0));
    const r = R(s);
    if (fan.torcidaMember && f.home === my && !s.torcida?.mosaics.includes(f.id)) {
      fan.reputation = clamp(fan.reputation + 1);
      if (r.chance(0.3)) notify(s, 'Festa na arquibancada 🎉', 'Você ajudou no mosaico e na bateria da torcida. +reputação', 'jogo');
    }
    if (r.chance(0.05 + fan.reputation / 1000)) {
      const p = r.pick(L.squads[my]);
      s.inventory.push({ id: uid(s, 'i'), itemId: 'autografo', name: `Autógrafo de ${p.name}`, category: 'autografo', acquiredAt: s.now, note: `Conseguido na saída do ${stadium}`, displayed: true, value: 300 });
      notify(s, 'Autógrafo! ✍️', `Você conseguiu um autógrafo de ${p.name} na saída do estádio.`, 'sucesso');
    }
    addMoment(s, 'estadio', `${score} no ${stadium}`, stadium, result === 'V' ? '📸' : '🏟️', clubHue(s), result === 'V' ? 1.3 : 0.9, { clubId: f.home, fixtureId: f.id });
    idolSelfie(s, f, result);
    if (r.chance(0.25)) {
      s.inventory.push({ id: uid(s, 'i'), itemId: 'foto', name: `Foto no ${stadium}`, category: 'foto', acquiredAt: s.now, note: score, displayed: false, value: 0 });
    }
  } else if (how === 'tv' || how === 'bar') {
    fan.gamesTV += 1;
    addXp(s, how === 'bar' ? 12 : 8 + (s.inventory.some((i) => i.itemId === 'tv' || i.itemId === 'streaming') ? 3 : 0));
  } else if (how === 'radio') {
    addXp(s, 3);
  }
  // mata-mata: quem passa (pênaltis e agregado contam)
  const advances = f.stage ? tieWinner(L, f) : null;
  const champ = final && advances === my;
  const title = champ ? `É CAMPEÃO ${ofComp(f).toUpperCase()}! 🏆` : final && advances ? 'Vice... perdemos a final 💔'
    : f.leg === 2 && advances === my ? 'Classificado! 🙌' : f.leg === 2 && advances ? 'Eliminado 💔'
    : result === 'V' ? (classic ? 'Vitória no clássico! 🔥' : 'Vitória! ⚽') : result === 'D' ? (classic ? 'Derrota no clássico 😡' : 'Derrota 😞') : 'Empate';
  notify(s, title, `${score} — ${compLabel(f)}. ${how === 'estadio' ? 'Você estava lá!' : how === 'tv' ? 'Você assistiu pela TV.' : how === 'bar' ? 'Você assistiu no bar com os amigos.' : 'Você acompanhou pelo rádio/celular.'}`, 'jogo');
  phoneOnMatch(s, f, result, how);
  clubMoodOnFullTime(s, f, result);
  clubLifeOnFullTime(s, f, result);
  botecoOnFullTime(s, f, result, how);
  bastidoresOnFullTime(s, f, result);
  preAfterOnFullTime(s, f, result, how);
  caravanRoadOnFullTime(s, f);
  liveBoostOnFullTime(s, f);
  momentsOnFullTime(s, f);
  addNews(s, my, `${score}`, `${clubById(f.home).name} e ${clubById(f.away).name} se enfrentaram no ${venueOf(f).stadium}. Público: ${f.attendance?.toLocaleString('pt-BR')}.`, 'resultado');
  if (champ) {
    s.inventory.push({ id: uid(s, 'i'), itemId: 'historico', name: `Recorte de jornal: título ${ofComp(f)} ${L.season}`, category: 'historico', acquiredAt: s.now, note: `Final contra ${opp.name}`, displayed: true, value: 150 });
    if (f.comp === 'estadual') unlock(s, 'campeao-estadual');
    if (f.comp === 'libertadores') unlock(s, 'campeao-libertadores');
    if (f.comp === 'sulamericana') unlock(s, 'campeao-sulamericana');
    if (f.comp === 'supercopa') unlock(s, 'campeao-supercopa');
    if (f.comp === 'intercontinental' || f.comp === 'mundial') unlock(s, 'campeao-mundial');
    n.happiness = clamp(n.happiness + 10);
    titleFestStart(s, { key: `${f.comp}-${L.season}-${f.group ?? ''}`, name: `${compLabel(f).split(' • ')[0]} ${L.season}`, trophy: ofComp(f).replace(/^(do|da) /, ''), major: isMajorTitle(f.comp), score });
  }
  const oldCoach = L.coaches[my];
  if (L.boardApproval[my] < 30 && maybeCoachChange(s, my)) {
    clubMoodOnCoach(s, oldCoach, L.coaches[my]);
    notify(s, 'Troca de treinador', `${clubById(my).name} anunciou ${L.coaches[my]} como novo técnico.`, 'jogo');
  }
}

function processCommitments(s: GameState, t0: number, t1: number) {
  for (const c of s.commitments) {
    if (c.done || c.start <= t0 || c.start > t1) continue;
    c.done = true;
    if (c.payload?.inviteId) {
      if (runInviteCommitment(s, c) && c.blocking) startActivity(s, 'social', c.title, (c.end - c.start) / MIN);
      continue;
    }
    if (c.payload?.offerId) {
      runGigCommitment(s, c);
      continue;
    }
    if (c.payload?.life) {
      runLifeCommitment(s, c);
      continue;
    }
    if (c.payload?.career) {
      runCareerCommitment(s, c);
      continue;
    }
    if (c.payload?.spotId) {
      runScheduledVisit(s, c);
      continue;
    }
    if (c.payload?.healthVisit) {
      runHealthVisit(s, c);
      continue;
    }
    if (s.location.transit || s.location.cityId !== c.cityId) {
      notify(s, 'Compromisso perdido', `Você não estava em ${cityById(c.cityId).name} para "${c.title}".`, 'alerta');
      continue;
    }
    if (c.kind === 'consulta') {
      if (chargeAny(s, 150, 'saude', `Consulta: ${c.title}`)) s.needs.health = clamp(s.needs.health + 20);
    } else {
      s.needs.happiness = clamp(s.needs.happiness + 2);
    }
    if (c.blocking) startActivity(s, c.kind, c.title, (c.end - c.start) / MIN);
    notify(s, 'Compromisso', `${c.title} (${fmtTime(c.start)}).`, 'info');
  }
}

let lastFullScan = -1;
function processMatches(s: GameState, t0: number, t1: number) {
  const my = s.character.clubId;
  const visit = (f: Fixture) => {
    if (f.played) return;
    // jogos do seu time e jogos de outros times em que você tem ingresso (ex.: final do Mundial como torcedor)
    if (f.kickoff > t0 && f.kickoff <= t1 && (f.home === my || f.away === my || s.tickets.some((x) => x.fixtureId === f.id && x.status === 'valido') || s.tvPicks?.includes(f.id))) onKickoff(s, f);
    const end = f.kickoff + 115 * MIN;
    if (end > t0 && end <= t1) onFullTime(s, f);
    else if (end <= t0) onFullTime(s, f); // segurança: partidas esquecidas
  };
  // uma varredura completa por dia (pega partidas esquecidas); nos demais passos só a janela do relógio
  const day = Math.floor(t1 / DAY);
  if (day !== lastFullScan) {
    lastFullScan = day;
    scanList(s.league.fixtures, (f) => !f.played && f.kickoff <= t1, visit);
  } else scanWindow(s.league.fixtures, t0 - 116 * MIN, t1, visit);
}

// ---------- Rotina diária ----------

function daily(s: GameState) {
  const today = startOfDay(s.now);
  const yesterday = today - DAY;
  const { d, m } = dateParts(s.now);
  financeDaily(s);
  incomeDaily(s);
  foodDaily(s);
  healthDaily(s);
  climateDaily(s);
  arenaDaily(s);
  housingDaily(s);
  workFlexDaily(s, yesterday);
  workDaily(s, yesterday);
  if (d === 1) businessMonthly(s);
  if (d === 1) ownershipMonthly(s);
  if (d === 1) luxuryMonthly(s);
  if (d === 1) { shirtsMonthly(s); collectionsMonthly(s); }
  if (weekday(today) === 1 || s.jobOffers.length === 0) refreshJobOffers(s);
  socialDaily(s);
  lifeDaily(s);
  careerDaily(s);
  phoneDaily(s);
  lotteryDaily(s);
  socioDaily(s);
  torcidaDaily(s);
  clubMoodDaily(s);
  clubLifeDaily(s);
  docsDaily(s);
  voyageDaily(s);
  tripCrewDaily(s);
  dreamSync(s);
  tripPlansDaily(s);
  eurotripDaily(s);
  dayTripsDaily(s);
  tripExtrasDaily(s);
  seasonPassDaily(s);
  caravanDaily(s);
  botecoDaily(s);
  varzeaDaily(s);
  bastidoresDaily(s);
  preAfterDaily(s);
  alarmsDaily(s);
  podcastsDaily(s);
  mediaDaily(s);
  mundialPassDaily(s);
  carDaily(s, yesterday);
  friendsDaily(s);
  giftsDaily(s);
  fanLifeDaily(s);
  lifeUpDaily(s);
  digestDaily(s);
  sagaDaily(s);
  yearbookDaily(s);
  marketDaily(s);
  fanFamilyDaily(s);
  fanCelebrateDaily(s);
  for (const b of birthdaysOn(s, today)) {
    if (b.self) {
      s.needs.happiness = clamp(s.needs.happiness + 15);
      notify(s, 'Feliz aniversário! 🎂', `Você completou ${ageAt(s.character.birth, s.now)} anos.`, 'social');
      const r = R(s);
      if (r.chance(0.5)) {
        s.inventory.push({ id: uid(s, 'i'), itemId: 'camisa-1', name: 'Camisa do time (presente de aniversário)', category: 'camisa', acquiredAt: s.now, note: 'Presente da família', displayed: true, value: 399 });
        notify(s, 'Presente!', 'Sua família te deu uma camisa do time.', 'social');
        memoryOnShirt(s, 'Camisa do time', 0, 'Presente de aniversário da família.');
      }
    } else notify(s, 'Aniversário 🎈', `Hoje é aniversário de ${b.name}. Que tal mandar uma mensagem?`, 'social');
  }
  // cursos: lembrete se parado
  const transferWindow = m === 1 || m === 7;
  const tr = dailyTransfers(s, transferWindow);
  if (tr && tr.club === s.character.clubId) {
    s.fan.passion = clamp(s.fan.passion + 2);
    notify(s, 'Reforço! ✍️', `Seu time anunciou ${tr.signing.name} (${tr.signing.pos}, overall ${tr.signing.overall}).`, 'jogo');
  }
  progressCompetitions(s);
  const L = s.league;
  if (!L.fixtures.some((f) => !f.played && !isEuroComp(f.comp)) && !L.seasonClosed) {
    const ids = new Set(L.fixtures.map((f) => f.id));
    const followed = s.matchLog.filter((e) => ids.has(e.fixtureId) && (e.how === 'estadio' || e.how === 'tv' || e.how === 'bar')).length;
    const attended = s.matchLog.filter((e) => ids.has(e.fixtureId) && e.how === 'estadio').length;
    if (followed >= 30) s.fan.seasonsFollowed += 1;
    const prevSeason = L.season;
    const wasA = divisionsOf(L).a.includes(s.character.clubId);
    bastidoresPreClose(s);
    const book = yearbookDraft(s, prevSeason);
    const res = closeSeason(s, attended);
    seasonVerdict(s, wasA, res.relegated, res.promoted, res.champion);
    const rec = L.history[0];
    if (rec) memoryOnSeason(s, prevSeason, { pos: rec.myClubPos, pts: rec.myClubPts, division: rec.myDivision ?? 'A', champion: rec.champion === s.character.clubId || (rec.myDivision === 'B' && rec.serieBChampion === s.character.clubId), cup: rec.cupChampion === s.character.clubId, estadual: Object.values(rec.estaduais ?? {}).includes(s.character.clubId), promoted: !wasA && res.promoted.includes(s.character.clubId), relegated: wasA && res.relegated.includes(s.character.clubId), attended, followed });
    if (rec) marketOnSeasonEnd(s, { season: prevSeason, pos: rec.myClubPos, champion: rec.champion === s.character.clubId || (rec.myDivision === 'B' && rec.serieBChampion === s.character.clubId), promoted: !wasA && res.promoted.includes(s.character.clubId), relegated: wasA && res.relegated.includes(s.character.clubId), division: rec.myDivision ?? 'A' });
    if (rec) sagaOnSeasonEnd(s, { season: prevSeason, pos: rec.myClubPos, champion: rec.champion === s.character.clubId || (rec.myDivision === 'B' && rec.serieBChampion === s.character.clubId), promoted: !wasA && res.promoted.includes(s.character.clubId), relegated: wasA && res.relegated.includes(s.character.clubId), division: rec.myDivision ?? 'A' });
    if (rec) yearbookClose(s, book, rec);
    if (rec) clubMoodOnSeason(s, { season: prevSeason, champion: rec.champion === s.character.clubId, serieBChampion: rec.myDivision === 'B' && rec.serieBChampion === s.character.clubId, promoted: !wasA && res.promoted.includes(s.character.clubId), relegated: wasA && res.relegated.includes(s.character.clubId) });
    if (followed >= 30) {
      s.achievements['temporada-completa'] ??= s.now;
      addXp(s, 300);
    }
    notify(s, `Temporada ${prevSeason} encerrada`, `Veja o histórico em Meu Time. A temporada ${L.season} já tem calendário.`, 'jogo');
  }
  // lembrete do próximo jogo
  const next = L.fixtures.find((f) => !f.played && (f.home === s.character.clubId || f.away === s.character.clubId) && f.kickoff >= today + DAY && f.kickoff < today + 2 * DAY);
  if (next) notify(s, 'Amanhã tem jogo!', `${clubById(next.home).name} x ${clubById(next.away).name} às ${fmtTime(next.kickoff)} no ${venueOf(next).stadium}.`, 'jogo');
  expireStaleTickets(s);
  checkMatchConflicts(s);
  rollDailyEvent(s);
  arcsDaily(s);
  if (s.needs.health <= 4) {
    chargeAny(s, 1500, 'saude', 'Internação hospitalar');
    s.needs.health = 55;
    startActivity(s, 'hospital', 'Internado no hospital', 48 * 60);
    pushEvent(s, { title: 'Internado 🏥', emoji: '🏥', body: 'Você passou mal e ficou 2 dias internado. Cuide melhor da alimentação, sono e estresse.', options: [{ label: 'Entendi', action: 'ok' }] });
  }
  // limpeza de contadores antigos
  for (const k of Object.keys(s.counters)) if (k.startsWith('dormiu-mal-') || k.startsWith('saude-')) if (k.slice(-10) < dayKey(s.now - 5 * DAY)) delete s.counters[k];
  checkAchievements(s);
}

/** Rebaixamento, acesso e título mexem com a vida do torcedor. */
function seasonVerdict(s: GameState, wasA: boolean, relegated: string[], promoted: string[], champion: string) {
  const my = s.character.clubId;
  const club = clubById(my).name;
  const n = s.needs;
  const k = s.character.personality === 'fanatico' ? 1.4 : s.character.personality === 'racional' ? 0.7 : 1;
  if (champion === my) {
    n.happiness = clamp(n.happiness + 30 * k);
    unlock(s, 'campeao-brasileiro');
    s.inventory.push({ id: uid(s, 'i'), itemId: 'historico', name: `Pôster: ${club} campeão brasileiro`, category: 'historico', acquiredAt: s.now, note: `Temporada ${s.league.season - 1}`, displayed: true, value: 200 });
    notify(s, 'CAMPEÃO BRASILEIRO! 🏆', `O ${club} é campeão brasileiro! A cidade inteira vai para a rua.`, 'sucesso');
  }
  if (wasA && relegated.includes(my)) {
    n.happiness = clamp(n.happiness - 25 * k);
    n.stress = clamp(n.stress + 15 * k);
    s.fan.passion = clamp(s.fan.passion + 3);
    unlock(s, 'rebaixado');
    notify(s, 'Rebaixado... 💔', `O ${club} caiu para a Série B. Ano que vem é Série B: viagens para cidades novas e jogos de sexta a segunda. Quem é torcedor de verdade fica.`, 'perigo');
    pushEvent(s, { title: 'O time caiu 💔', emoji: '😢', body: `${club} rebaixado para a Série B. Os amigos rivais não vão perdoar. Como você reage?`, options: [{ label: 'Apoiar mais ainda', action: 'ok' }] });
  } else if (!wasA && promoted.includes(my)) {
    n.happiness = clamp(n.happiness + 25 * k);
    n.stress = clamp(n.stress - 10);
    s.fan.passion = clamp(s.fan.passion + 5);
    unlock(s, 'acesso');
    s.inventory.push({ id: uid(s, 'i'), itemId: 'historico', name: `Faixa do acesso: ${club} de volta à Série A`, category: 'historico', acquiredAt: s.now, note: `Temporada ${s.league.season - 1}`, displayed: true, value: 120 });
    notify(s, 'ACESSO! 🎉', `O ${club} voltou para a Série A!`, 'sucesso');
  }
}

// ---------- Avanço do tempo ----------

export function step(s: GameState, dt: number) {
  const t0 = s.now;
  const t1 = t0 + dt;
  processTravel(s, t0, t1);
  processMatches(s, t0, t1);
  matchDayStep(s, t0, t1);
  preAfterStep(s, t0, t1);
  botecoStep(s, t0, t1);
  varzeaStep(s, t0, t1);
  alarmsStep(s, t0, t1);
  podcastsStep(s, t0, t1);
  finalDayStep(s, t0, t1);
  clubMoodStep(s, t0, t1);
  processCommitments(s, t0, t1);
  phoneStep(s, t0, t1);
  lotteryStep(s, t0, t1);
  processPlans(s);
  processHolds(s);
  giftsStep(s);
  crewStep(s);
  meals(s, t0, t1);
  flexAuto(s, t0, t1);
  routineStep(s, t0, t1);
  updateNeeds(s, dt / HOUR);
  if (s.activity && s.activity.until <= t1) s.activity = null;
  s.now = t1;
  if (dayKey(s.now) !== s.lastProcessedDay) {
    s.lastProcessedDay = dayKey(s.now);
    daily(s);
  }
}

export function advance(s: GameState, minutes: number, stopOnEvent = true) {
  const target = s.now + Math.round(minutes) * MIN;
  while (s.now < target) {
    const toQuarter = STEP - (s.now % STEP) || STEP;
    step(s, Math.min(toQuarter, target - s.now));
    if (stopOnEvent && s.pendingEvents.length) break;
  }
}

/**
 * Inicia uma ação que consome tempo. O relógio NÃO salta: a interface
 * acelera o tempo até o fim da atividade (com a janelinha de progresso).
 */
export function doTimedAction(s: GameState, kind: string, label: string, minutes: number) {
  startActivity(s, kind, label, minutes, true);
}

/** Termina na hora a atividade em andamento (usado antes de começar outra). */
export function finishActivity(s: GameState) {
  if (s.activity?.timed && s.activity.until > s.now) advance(s, (s.activity.until - s.now) / MIN, false);
}

export const minutesToNextMorning = (s: GameState) => {
  const md = minuteOfDay(s.now);
  return md < 7 * 60 ? 7 * 60 - md : 24 * 60 - md + 7 * 60;
};

export { brl };
