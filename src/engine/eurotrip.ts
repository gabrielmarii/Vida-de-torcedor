// Eurotrip: uma viagem por várias cidades da Europa. Cada parada vira um
// trecho do planejador (tripPlanner): ida e hospedagem por cidade, trem,
// ônibus ou avião entre elas, volta de avião para casa. Em cima disso:
// jogos de clubes europeus (ingresso, estádio no passaporte), moeda local,
// fuso/jet lag, folga no trabalho e memórias. Preços e jogos são SIMULADOS.
import { cityById, roadKm, TRAIN_STATIONS } from '../data/cities';
import { clubById } from '../data/clubs';
import { nationLabel } from '../data/nations';
import { compLabel } from './league';
import { isEuroComp } from '../data/euro';
import { countryOf, IOF_CARD, type CountryInfo } from '../data/international';
import { EURO_CLUBS, EURO_OPPONENTS, euroCity, MAX_NIGHTS, MAX_STOPS } from '../data/euroTrip';
import { fxRate, fxTrend } from './abroad';
import { canPay, charge, type PayMethod } from './finance';
import { recordMemory, clubHue } from './memories';
import { createRng, hashSeed } from './rng';
import { requestPassLeave } from './mundialTrip';
import { bookPlan, ensureTrips, estimatePlan, removePlan, topSpots, travelersOf, type FoodStyle, type LocalMode, type PlanEstimate, type StayChoice, type TripDraft } from './tripPlanner';
import { searchBuses, searchFlights, MIN_FLIGHT_KM } from './travel';
import { DAY, HOUR, dayKey, fmtDate, startOfDay, weekday } from './time';
import type { Res } from './actions';
import type { GameState } from './types';
import { clamp, notify, uid } from './util';
import { voyageOnStadium } from './voyage';
import { ticketPrice } from './actions';
import { venueOf } from './world';

export type EuroMode = 'auto' | 'aviao' | 'trem' | 'bus';
export interface EuroStop { cityId: string; nights: number }

export interface EuroDraft {
  /** dia da chegada à primeira cidade */
  start: number;
  stops: EuroStop[];
  /** meio de cada trecho entre paradas (stops.length - 1) */
  modes: EuroMode[];
  stay: StayChoice;
  food: FoodStyle;
  local: LocalMode | 'auto';
  /** passeios famosos por cidade */
  spots: number;
  companions: string[];
  /** chaves dos jogos escolhidos */
  matches: string[];
  /** pedir férias/folgas no trabalho */
  leave: boolean;
}

export interface EuroMatch {
  key: string;
  clubId: string;
  club: string;
  opponent: string;
  comp: string;
  cityId: string;
  stadium: string;
  /** início no relógio do jogo (Brasília) */
  t: number;
  /** preço de um ingresso em R$ */
  unit: number;
  currency: string;
}

export interface EuroTicket extends EuroMatch { qty: number; paid: number; status: 'comprado' | 'visto' | 'perdido' }

export interface EuroPlan {
  id: string;
  name: string;
  draft: EuroDraft;
  status: 'rascunho' | 'reservado' | 'em-viagem' | 'concluido' | 'cancelado';
  createdAt: number;
  estimate: number;
  planIds: string[];
  tickets: EuroTicket[];
  spent?: number;
  jet: { ida?: boolean; volta?: boolean };
}

export const ensureEuro = (s: GameState): EuroPlan[] => (s.euroTrips ??= []);

// ---------- Rascunho ----------

export function newEuroDraft(s: GameState, over: Partial<EuroDraft> = {}): EuroDraft {
  const stops = over.stops ?? [{ cityId: 'lisboa', nights: 3 }, { cityId: 'madri', nights: 3 }, { cityId: 'paris', nights: 3 }];
  return {
    start: startOfDay(s.now) + 45 * DAY, stops, modes: stops.slice(1).map(() => 'auto'), stay: 'hotel', food: 'medio', local: 'auto', spots: 2,
    companions: [], matches: [], leave: true, ...over,
  };
}

/** Ajusta a lista de meios quando as paradas mudam. */
export const fitModes = (d: EuroDraft): EuroMode[] => d.stops.slice(1).map((_, i) => d.modes[i] ?? 'auto');

export const euroEnd = (d: EuroDraft) => startOfDay(d.start) + d.stops.reduce((a, x) => a + x.nights, 0) * DAY;

/** Trem, avião ou ônibus: o que existe de verdade entre as duas cidades na data. */
export function resolveMode(s: GameState, a: string, b: string, t: number, m: EuroMode): Exclude<EuroMode, 'auto'> {
  if (m !== 'auto') return m;
  const km = roadKm(a, b);
  const buses = TRAIN_STATIONS[a] && TRAIN_STATIONS[b] ? searchBuses(a, b, t, s.now) : [];
  if (km <= 1100 && buses.some((o) => o.category.startsWith('Trem'))) return 'trem';
  if (km >= MIN_FLIGHT_KM * 1.3 && searchFlights(a, b, t, s.now).length) return 'aviao';
  return 'bus';
}

export interface EuroLeg { stop: EuroStop; draft: TripDraft; mode: Exclude<EuroMode, 'auto'> | 'casa'; start: number; end: number }

export function euroLegs(s: GameState, d: EuroDraft): EuroLeg[] {
  const home = s.character.homeCityId;
  let cursor = startOfDay(d.start);
  return d.stops.map((stop, i) => {
    const from = i === 0 ? home : d.stops[i - 1].cityId;
    const last = i === d.stops.length - 1;
    const mode = i === 0 ? 'casa' as const : resolveMode(s, from, stop.cityId, cursor, d.modes[i - 1] ?? 'auto');
    const city = cityById(stop.cityId);
    const lm: LocalMode = d.local === 'auto' ? (city.metro ? 'metro' : 'app') : d.local;
    const draft: TripDraft = {
      cityId: stop.cityId, fromCityId: from, start: cursor, nights: stop.nights, companions: d.companions,
      go: i === 0 || mode === 'aviao' ? 'aviao' : 'onibus', ...(mode === 'trem' ? { via: 'trem' as const } : mode === 'bus' ? { via: 'bus' as const } : {}),
      stay: d.stay, food: d.food, local: Array.from({ length: stop.nights + 1 }, () => lm), rides: 3,
      spots: d.spots ? topSpots(stop.cityId, d.spots).map((x) => x.id) : [], fixtureIds: [],
      ...(last ? { returnTo: home, backGo: 'aviao' as const } : { oneWay: true }),
    };
    const leg = { stop, draft, mode, start: cursor, end: cursor + stop.nights * DAY };
    cursor += stop.nights * DAY;
    return leg;
  });
}

// ---------- Jogos de clubes europeus ----------

/** Jogos em casa dos clubes (simulados) nos dias inteiros da estadia em cada cidade. */
export function euroMatches(s: GameState, d: EuroDraft): EuroMatch[] {
  const out: EuroMatch[] = [];
  for (const leg of euroLegs(s, d)) {
    // clubes da Europa real (ligas, Champions, Europa e Conference) usam os jogos do calendário; só os demais ganham jogos de exemplo
    const real = new Set(Object.values(s.league.euro?.clubs ?? {}).flat());
    for (let t = leg.start + DAY; t <= leg.start + (leg.stop.nights - 1) * DAY; t += DAY) out.push(...matchesOn(leg.stop.cityId, t).filter((m) => !real.has(m.clubId) && (!s.league.champions || m.comp !== 'Champions League')));
    // jogos europeus de verdade (calendário do jogo): jogos em casa na cidade durante a estadia
    for (const f of s.league.fixtures) {
      if (!isEuroComp(f.comp) || f.played) continue;
      const v = venueOf(f);
      if (v.cityId !== leg.stop.cityId || f.kickoff < leg.start + DAY || f.kickoff >= leg.start + leg.stop.nights * DAY) continue;
      out.push({
        key: `ucl-${f.id}`, clubId: f.home, club: clubById(f.home).name, opponent: clubById(f.away).name, comp: compLabel(f, true),
        cityId: v.cityId, stadium: v.stadium, t: f.kickoff, unit: ticketPrice(s, f, 'arquibancada'), currency: 'EUR',
      });
    }
    // Copas de seleções (Copa do Mundo, Olimpíadas...): jogos na cidade durante a estadia
    for (const f of s.league.fixtures) {
      if (f.comp !== 'selecoes' || f.played) continue;
      const v = venueOf(f);
      if (v.cityId !== leg.stop.cityId || f.kickoff < leg.start + DAY || f.kickoff >= leg.start + leg.stop.nights * DAY) continue;
      out.push({
        key: `sel-${f.id}`, clubId: f.home, club: nationLabel(f.home), opponent: nationLabel(f.away), comp: compLabel(f, true),
        cityId: v.cityId, stadium: v.stadium, t: f.kickoff, unit: ticketPrice(s, f, 'arquibancada'), currency: countryOf(cityById(v.cityId).country)?.currency ?? 'USD',
      });
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

export function matchesOn(cityId: string, day: number): EuroMatch[] {
  const m = new Date(day).getUTCMonth() + 1;
  if (m === 6 || m === 7) return [];
  const wd = weekday(day);
  const tz = euroCity(cityId)?.tz ?? 4;
  const list: EuroMatch[] = [];
  for (const c of EURO_CLUBS.filter((x) => x.cityId === cityId)) {
    const rng = createRng(hashSeed('euro-jogo', c.clubId, dayKey(day)));
    const weekend = wd === 0 || wd === 6;
    const midweek = wd === 2 || wd === 3;
    if (!weekend && !midweek) continue;
    if (rng.next() > (weekend ? 0.26 : 0.1)) continue;
    const opp = rng.pick(EURO_OPPONENTS.filter((o) => o !== clubById(c.clubId).name));
    const hour = midweek ? 21 : wd === 6 ? 16 : 17;
    const price = (c.ticket * (0.9 + rng.next() * 0.4)) / fxRate(c.currency, day);
    list.push({
      key: `${c.clubId}-${dayKey(day)}`, clubId: c.clubId, club: clubById(c.clubId).name, opponent: opp, comp: midweek ? 'Champions League' : 'Liga nacional',
      cityId, stadium: c.stadium, t: day + (hour - tz) * HOUR, unit: Math.round(price * (midweek ? 1.25 : 1)), currency: c.currency,
    });
  }
  return list;
}

// ---------- Estimativa ----------

export interface EuroLine { id: string; icon: string; label: string; detail: string; amount: number }
export interface EuroFx { country: string; info: CountryInfo; currency: string; rate: number; trend: number }

export interface EuroEstimate {
  draft: EuroDraft;
  legs: (EuroLeg & { est: PlanEstimate })[];
  lines: EuroLine[];
  matches: EuroMatch[];
  chosen: EuroMatch[];
  total: number;
  /** o que sai do bolso na reserva (passagens, hotéis, ingressos) */
  upfront: number;
  perPerson: number;
  travelers: number;
  days: number;
  start: number;
  end: number;
  workDays: number[];
  blockers: string[];
  warnings: string[];
  fx: EuroFx[];
  /** maior diferença de fuso para Brasília */
  tz: number;
  money: { balance: number; ok: boolean };
}

const sumLines = (legs: { est: PlanEstimate }[], pick: (l: { id: string; label: string }) => boolean) =>
  legs.reduce((a, x) => a + x.est.lines.filter(pick).reduce((b, l) => b + l.amount, 0), 0);

export function estimateEuro(s: GameState, d: EuroDraft): EuroEstimate {
  const n = travelersOf(d);
  const blockers: string[] = [];
  const warnings: string[] = [];
  if (!d.stops.length) blockers.push('Escolha pelo menos uma cidade.');
  if (d.stops.length > MAX_STOPS) blockers.push(`No máximo ${MAX_STOPS} cidades por Eurotrip.`);
  d.stops.forEach((x, i) => {
    if (x.nights < 1 || x.nights > MAX_NIGHTS) blockers.push(`${cityById(x.cityId).name}: de 1 a ${MAX_NIGHTS} noites.`);
    if (i > 0 && d.stops[i - 1].cityId === x.cityId) blockers.push(`${cityById(x.cityId).name} aparece duas vezes seguidas.`);
  });
  const legs = euroLegs(s, d).map((leg) => ({ ...leg, est: estimatePlan(s, leg.draft) }));
  for (const l of legs) for (const b of l.est.blockers) if (!blockers.includes(b)) blockers.push(b);
  for (const l of legs) for (const w of l.est.warnings) if (!w.includes('dia(s) de expediente') && !warnings.includes(w)) warnings.push(w);
  const matches = euroMatches(s, d);
  const chosen = matches.filter((m) => d.matches.includes(m.key));
  const ticketsTotal = Math.round(chosen.reduce((a, m) => a + m.unit * n, 0) * (1 + IOF_CARD));
  const air = (l: { label: string }) => l.label.endsWith('Voo');
  const train = (l: { label: string }) => l.label.endsWith('Trem');
  const bus = (l: { label: string }) => l.label.endsWith('Ônibus');
  const isTr = (l: { id: string }) => l.id === 'ida' || l.id === 'volta';
  const nightsTotal = d.stops.reduce((a, x) => a + x.nights, 0);
  const lines: EuroLine[] = [
    { id: 'voos', icon: '✈️', label: 'Voos', detail: `ida e volta do Brasil${legs.some((l) => l.mode === 'aviao') ? ' + voos entre cidades' : ''} • ${n} pessoa(s)`, amount: sumLines(legs, (l) => isTr(l) && air(l)) },
    { id: 'trens', icon: '🚆', label: 'Trens', detail: 'alta velocidade entre as cidades', amount: sumLines(legs, (l) => isTr(l) && train(l)) },
    { id: 'onibus', icon: '🚌', label: 'Ônibus', detail: 'FlixBus e linhas regionais', amount: sumLines(legs, (l) => isTr(l) && bus(l)) },
    { id: 'translado', icon: '🚕', label: 'Translados', detail: 'aeroporto/estação ↔ hotel', amount: sumLines(legs, (l) => l.id === 'translado') },
    { id: 'hospedagem', icon: '🛏️', label: 'Hospedagem', detail: `${nightsTotal} noite(s) em ${d.stops.length} cidade(s)`, amount: sumLines(legs, (l) => l.id === 'hospedagem') },
    { id: 'locomocao', icon: '🚇', label: 'Locomoção local', detail: 'metrô, app ou aluguel por dia', amount: sumLines(legs, (l) => l.id === 'locomocao' || l.id === 'aluguel') },
    { id: 'comida', icon: '🍽️', label: 'Alimentação', detail: 'preços do país, com IOF', amount: sumLines(legs, (l) => l.id === 'comida' || l.id === 'paradas') },
    { id: 'passeios', icon: '📸', label: 'Passeios e tours', detail: d.spots ? `${d.spots} por cidade (estádios, museus)` : 'nenhum', amount: sumLines(legs, (l) => l.id === 'passeios') },
    { id: 'jogos', icon: '🎟️', label: 'Jogos na Europa', detail: `${chosen.length} jogo(s)`, amount: ticketsTotal },
    { id: 'imprevistos', icon: '🧯', label: 'Imprevistos', detail: 'câmbio, atrasos, lembranças', amount: sumLines(legs, (l) => l.id === 'imprevistos') + Math.round(ticketsTotal * 0.05) },
  ].filter((l) => l.amount > 0 || l.id === 'voos' || l.id === 'hospedagem');
  const total = lines.reduce((a, l) => a + l.amount, 0);
  const upfront = sumLines(legs, (l) => ['ida', 'volta', 'hospedagem'].includes(l.id)) + ticketsTotal;
  const start = startOfDay(d.start);
  const end = euroEnd(d);
  const workDays = Array.from(new Set(legs.flatMap((l) => l.est.workDays))).sort((a, b) => a - b);
  if (workDays.length) warnings.push(`${workDays.length} dia(s) de expediente no período${d.leave ? ': a reserva já pede férias/folgas' : ': peça folga ou conte faltas'}.`);
  const countries = Array.from(new Set(d.stops.map((x) => cityById(x.cityId).country)));
  const seen = new Set<string>();
  const fx: EuroFx[] = [];
  for (const c of countries) {
    const info = countryOf(c);
    if (seen.has(info.currency)) continue;
    seen.add(info.currency);
    fx.push({ country: c, info, currency: info.currency, rate: fxRate(info.currency, s.now), trend: fxTrend(info.currency, s.now) });
  }
  const tz = Math.max(0, ...d.stops.map((x) => euroCity(x.cityId)?.tz ?? 4));
  const pay = canPay(s, upfront, { type: 'saldo' });
  const card = canPay(s, upfront, { type: 'credito', installments: 1 });
  return {
    draft: d, legs, lines, matches, chosen, total, upfront, perPerson: Math.round(total / n), travelers: n, days: nightsTotal + 1, start, end,
    workDays, blockers, warnings, fx, tz, money: { balance: s.finance.balance, ok: pay.ok || card.ok },
  };
}

// ---------- Reservar ----------

const nameOf = (d: EuroDraft) => `Eurotrip — ${d.stops.map((x) => cityById(x.cityId).name).join(', ')}`;
const fail = (msg: string): Res => ({ ok: false, msg });

export function saveEuro(s: GameState, d: EuroDraft): Res & { id?: string } {
  const est = estimateEuro(s, d);
  const id = uid(s, 'eu');
  ensureEuro(s).unshift({ id, name: nameOf(d), draft: structuredClone(d), status: 'rascunho', createdAt: s.now, estimate: est.total, planIds: [], tickets: [], jet: {} });
  return { ok: true, msg: `Eurotrip salva: custo estimado de R$ ${est.total.toLocaleString('pt-BR')}.`, id };
}

export function bookEuro(s: GameState, d: EuroDraft, pay: PayMethod, planId?: string): Res {
  const est = estimateEuro(s, d);
  if (est.blockers.length) return fail(est.blockers[0]);
  const check = canPay(s, est.upfront, pay);
  if (!check.ok) return fail(check.error ?? 'Saldo/limite insuficiente.');
  const list = ensureEuro(s);
  let plan = planId ? list.find((x) => x.id === planId) : undefined;
  if (!plan) {
    plan = { id: uid(s, 'eu'), name: nameOf(d), draft: structuredClone(d), status: 'rascunho', createdAt: s.now, estimate: est.total, planIds: [], tickets: [], jet: {} };
    list.unshift(plan);
  }
  const msgs: string[] = [];
  let booked = 0;
  for (const leg of est.legs) {
    const r = bookPlan(s, leg.draft, pay, { groupId: plan.id, name: `Eurotrip — ${cityById(leg.stop.cityId).name}` });
    if (!r.ok) {
      if (!booked) { if (!planId) list.shift(); return fail(r.msg); }
      msgs.push(`${cityById(leg.stop.cityId).name} não reservada: ${r.msg}`);
      break;
    }
    plan.planIds.push(ensureTrips(s)[0].id);
    booked++;
  }
  const n = est.travelers;
  for (const m of est.chosen) {
    const price = Math.round(m.unit * n * (1 + IOF_CARD));
    const r = charge(s, price, 'futebol', `Ingresso ${m.club} x ${m.opponent} (${cityById(m.cityId).name})`, pay);
    if (r.ok) plan.tickets.push({ ...m, qty: n, paid: price, status: 'comprado' });
    else msgs.push(`Ingresso ${m.club}: ${r.error ?? 'sem saldo'}`);
  }
  Object.assign(plan, { status: 'reservado', draft: structuredClone(d), estimate: est.total });
  const leave = d.leave ? ' ' + requestPassLeave(s, est.start, est.end).msg : '';
  notify(s, 'Eurotrip reservada 🌍', `${plan.name}: ${fmtDate(est.start)} a ${fmtDate(est.end)}.`, 'viagem');
  return { ok: true, msg: `Eurotrip reservada! ${booked} cidade(s)${plan.tickets.length ? `, ${plan.tickets.length} ingresso(s)` : ''}.${msgs.length ? ` ${msgs.join(' ')}` : ''}${leave}` };
}

export function removeEuro(s: GameState, id: string): Res {
  const list = ensureEuro(s);
  const p = list.find((x) => x.id === id);
  if (!p) return fail('Eurotrip não encontrada.');
  if (p.status === 'reservado' || p.status === 'em-viagem') {
    for (const pid of p.planIds) removePlan(s, pid);
    p.status = 'cancelado';
    return { ok: true, msg: 'Eurotrip arquivada. Passagens, hotéis e ingressos continuam valendo: cancele em Minhas viagens, se quiser.' };
  }
  s.euroTrips = list.filter((x) => x.id !== id);
  return { ok: true, msg: 'Eurotrip removida.' };
}

// ---------- Dia a dia ----------

/** Meia-noite: jet lag na ida e na volta, jogos vistos e memória no fim. */
export function eurotripDaily(s: GameState) {
  const list = s.euroTrips;
  if (!list?.length) return;
  const today = startOfDay(s.now);
  for (const p of list) {
    if (p.status !== 'reservado' && p.status !== 'em-viagem') continue;
    const start = startOfDay(p.draft.start);
    const end = euroEnd(p.draft);
    if (today > start && today <= end + DAY && p.status === 'reservado') p.status = 'em-viagem';
    if (p.status === 'em-viagem' && !p.jet.ida && today > start) {
      p.jet.ida = true;
      const tz = Math.max(0, ...p.draft.stops.map((x) => euroCity(x.cityId)?.tz ?? 4));
      s.needs.energy = clamp(s.needs.energy - tz * 3);
      s.needs.stress = clamp(s.needs.stress + 4);
      notify(s, 'Jet lag 😴', `A Europa está ${tz}h à frente de Brasília. O corpo ainda não entendeu a hora.`, 'viagem');
    }
    for (const tk of p.tickets) {
      if (tk.status !== 'comprado' || tk.t + 3 * HOUR > s.now) continue;
      const leg = euroLegs(s, p.draft).find((l) => l.stop.cityId === tk.cityId && tk.t >= l.start && tk.t < l.end);
      if (!leg) { tk.status = 'perdido'; continue; }
      tk.status = 'visto';
      voyageOnStadium(s, { home: tk.clubId, hg: null, ag: null }, 'E');
      s.needs.happiness = clamp(s.needs.happiness + 8);
      recordMemory(s, {
        key: `euro-jogo-${p.id}-${tk.key}`, category: 'estadio', title: `${tk.club} x ${tk.opponent}`, art: '🏟️', hue: clubHue(s),
        desc: `Noite europeia em ${tk.stadium}: ${tk.comp}, torcida cantando, cerveja e cachecol.`, place: `${cityById(tk.cityId).name} – ${cityById(tk.cityId).country}`,
        details: [{ label: 'Jogo', value: `${tk.club} x ${tk.opponent}` }, { label: 'Competição', value: tk.comp }, { label: 'Estádio', value: tk.stadium }, { label: 'Ingresso', value: `${tk.qty}x • R$ ${tk.paid.toLocaleString('pt-BR')}` }],
      });
      notify(s, 'Jogo na Europa ⚽', `${tk.club} x ${tk.opponent} em ${tk.stadium}: valeu cada euro.`, 'sucesso');
    }
    if (today > end + DAY) {
      p.status = 'concluido';
      const legs = ensureTrips(s).filter((x) => p.planIds.includes(x.id));
      p.spent = Math.round(legs.reduce((a, x) => a + (x.spent ?? 0), 0) + p.tickets.reduce((a, t) => a + t.paid, 0));
      if (!p.jet.volta) {
        p.jet.volta = true;
        s.needs.energy = clamp(s.needs.energy - 8);
      }
      s.needs.happiness = clamp(s.needs.happiness + 6);
      const cities = p.draft.stops.map((x) => cityById(x.cityId).name);
      recordMemory(s, {
        key: `eurotrip-${p.id}`, category: 'viagem', title: `Eurotrip: ${cities.length} cidades`, art: '🌍', hue: 220,
        desc: `${cities.join(' → ')}. Passaporte carimbado, mala cheia de lembranças e a conta no cartão para sempre.`, place: 'Europa',
        details: [{ label: 'Roteiro', value: cities.join(' • ') }, { label: 'Período', value: `${fmtDate(start)} a ${fmtDate(end)}` }, { label: 'Gasto', value: `R$ ${(p.spent ?? 0).toLocaleString('pt-BR')}` }, { label: 'Jogos', value: String(p.tickets.filter((t) => t.status === 'visto').length) }],
      });
      notify(s, 'Fim da Eurotrip 🌍', `${cities.length} cidades, ${p.tickets.filter((t) => t.status === 'visto').length} jogo(s) e R$ ${(p.spent ?? 0).toLocaleString('pt-BR')} gastos.`, 'viagem');
    }
  }
}
