// Turismo nas viagens: pontos turísticos, comida típica e bares.
// Lugares reais; horários, preços, duração e deslocamento SIMULADOS.

import { venueOf } from './world';
import { KIND_META, SPOTS, isFood, spotById, spotsIn, type Spot } from '../data/attractions';
import { cityById } from '../data/cities';
import { addXp, unlock } from './achievements';
import { agenda } from './calendar';
import { charge } from './finance';
import { addMoment, ensurePhone } from './phone';
import { dreamSync } from './dream';
import { DAY, HOUR, MIN, MONTHS, WEEKDAYS_SHORT, dateParts, fmtTime, fmtWeekdayDate, minuteOfDay, overlaps, startOfDay, weekday } from './time';
import { GUEST_LINES, afterTour, dropGuests, inviteToTour, payForGuests, showUp, tripCompanions } from './tourCrew';
import { plannedCityAt, urbanCost } from './travel';
import type { Commitment, Fixture, GameState, Stay, TourismState, TravelBooking } from './types';
import { clamp, notify, uid } from './util';
import { workWindowAt } from './work';
import { shortName } from './people';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export function ensureTourism(s: GameState): TourismState {
  if (!s.tourism) s.tourism = { visits: [] };
  return s.tourism;
}

// ---------- Favoritos ----------

export const isFavSpot = (s: GameState, id: string) => !!ensureTourism(s).favorites?.includes(id);
export const isFavCity = (s: GameState, id: string) => !!ensureTourism(s).favCities?.includes(id);
export const favSpots = (s: GameState) => (ensureTourism(s).favorites ?? []).map((id) => spotById(id)).filter((x): x is Spot => !!x);

export function toggleFavSpot(s: GameState, id: string): Res {
  const sp = spotById(id);
  if (!sp) return fail('Lugar não encontrado.');
  const t = ensureTourism(s);
  t.favorites ??= [];
  if (t.favorites.includes(id)) { t.favorites = t.favorites.filter((x) => x !== id); return ok(`${sp.name.split(' (')[0]} saiu dos favoritos.`); }
  t.favorites.push(id);
  if (t.favorites.length >= 10) unlock(s, 'favoritos-10');
  return ok(`❤️ ${sp.name.split(' (')[0]} entrou nos favoritos.`);
}

export function toggleFavCity(s: GameState, cityId: string): Res {
  const t = ensureTourism(s);
  t.favCities ??= [];
  const name = cityById(cityId).name;
  if (t.favCities.includes(cityId)) { t.favCities = t.favCities.filter((x) => x !== cityId); return ok(`${name} saiu dos favoritos.`); }
  t.favCities.push(cityId);
  return ok(`❤️ ${name} entrou nos favoritos.`);
}

// ---------- Horários ----------

const hLabel = (h: number) => {
  const hh = Math.floor(h) % 24;
  const mm = Math.round((h % 1) * 60);
  return mm ? `${hh}h${String(mm).padStart(2, '0')}` : `${hh}h`;
};

export function hoursLabel(sp: Spot) {
  const base = sp.open === 0 && sp.close >= 24 ? '24h' : `${hLabel(sp.open)}–${hLabel(sp.close)}`;
  const season = sp.months?.length ? ` • só em ${sp.months.map((m) => MONTHS[m - 1].slice(0, 3).toLowerCase()).join('/')}` : '';
  if (sp.only) return `${base} • só ${sp.only.map((d) => WEEKDAYS_SHORT[d].toLowerCase()).join('/')}${season}`;
  if (season) return base + season;
  if (sp.closed?.length) return `${base} • fecha ${sp.closed.map((d) => WEEKDAYS_SHORT[d].toLowerCase()).join('/')}`;
  return base;
}

const dayOk = (sp: Spot, day: number) => {
  const wd = weekday(day);
  if (sp.months && !sp.months.includes(dateParts(day).m)) return false;
  if (sp.only && !sp.only.includes(wd)) return false;
  return !sp.closed?.includes(wd);
};

/** Expediente (abertura→fechamento) que contém o instante t, se houver. */
function sessionAt(sp: Spot, t: number): [number, number] | null {
  const day = startOfDay(t);
  const h = minuteOfDay(t) / 60;
  if (h >= sp.open && h < sp.close && dayOk(sp, day)) return [day + sp.open * HOUR, day + sp.close * HOUR];
  if (sp.close > 24 && h < sp.close - 24 && dayOk(sp, day - DAY)) return [day - DAY + sp.open * HOUR, day - DAY + sp.close * HOUR];
  return null;
}

export const isOpenAt = (sp: Spot, t: number) => !!sessionAt(sp, t);

/** Duração total do passeio (ida + visita + volta), em minutos. */
export const tourMinutes = (sp: Spot) => sp.minutes + 2 * sp.travelMin;

/** O passeio que sai em `start` cabe no horário de funcionamento? */
export function fitsHours(sp: Spot, start: number): boolean {
  const at = start + sp.travelMin * MIN;
  const sess = sessionAt(sp, at);
  return !!sess && at + sp.minutes * MIN <= sess[1];
}

export function rideCost(sp: Spot) {
  if (sp.travelMin <= 10) return { mode: 'a pé', price: 0 };
  return { mode: 'app', price: urbanCost('uber', sp.travelMin).price * 2 };
}

export function tourCost(sp: Spot) {
  return sp.price + rideCost(sp).price;
}

export function energyCost(sp: Spot) {
  const perHour = ['praia', 'passeio', 'mirante', 'parque', 'centro', 'natureza'].includes(sp.kind) ? 5 : ['aventura', 'esporte'].includes(sp.kind) ? 6 : isFood(sp) ? 1.5 : 3.5;
  return Math.min(22, Math.round(((sp.minutes + sp.travelMin) / 60) * perHour));
}

// ---------- Estatísticas / coleção ----------

export function visitsOf(s: GameState, spotId: string) {
  return ensureTourism(s).visits.filter((v) => v.spotId === spotId).length;
}

export function tourismStats(s: GameState) {
  const visits = ensureTourism(s).visits;
  const spots = new Set(visits.map((v) => v.spotId));
  const cities = new Set<string>();
  const foodCities = new Set<string>();
  for (const id of spots) {
    const sp = spotById(id);
    if (!sp) continue;
    if (!isFood(sp)) cities.add(sp.cityId);
    else foodCities.add(sp.cityId);
    cities.add(sp.cityId);
  }
  const souvenirs = s.inventory.filter((i) => i.category === 'lembranca').length;
  const complete = [...cities].filter((c) => spotsIn(c).every((sp) => spots.has(sp.id)));
  return { visits: visits.length, spots: spots.size, cities: [...cities], foodCities: foodCities.size, souvenirs, complete, totalSpots: SPOTS.length };
}

export function cityProgress(s: GameState, cityId: string) {
  const list = spotsIn(cityId);
  const done = list.filter((sp) => visitsOf(s, sp.id) > 0).length;
  return { done, total: list.length };
}

// ---------- Janelas de viagem (quando você estará em outra cidade) ----------

export interface TripWindow {
  cityId: string;
  from: number;
  to: number;
  current: boolean;
  arrive?: TravelBooking;
  leave?: TravelBooking;
  fixture?: Fixture;
  stay?: Stay;
}

const terminalLead = (b: TravelBooking) => (b.option.mode === 'aviao' ? 120 : b.option.mode === 'carro' ? 0 : 40) + (b.option.fromTransferMin ?? b.option.transferMin);

function departureFrom(s: GameState, cityId: string, after: number): { b: TravelBooking; leaveAt: number } | null {
  let best: { b: TravelBooking; leaveAt: number } | null = null;
  for (const b of s.bookings) {
    if (!['confirmada', 'em-andamento', 'remarcar'].includes(b.status)) continue;
    const o = b.option;
    // caravana: a perna de volta sai do estádio
    if (o.mode === 'caravana' && o.toCity === cityId && o.legs[1] && o.legs[1].depart >= after) {
      const t = o.legs[1].depart;
      if (!best || t < best.leaveAt) best = { b, leaveAt: t };
      continue;
    }
    if (o.fromCity !== cityId || o.depart < after) continue;
    const t = o.depart - terminalLead(b) * MIN;
    if (!best || t < best.leaveAt) best = { b, leaveAt: t };
  }
  return best;
}

/** Viagens (atual e próximas) com o período em que você estará na cidade de destino. */
export function tripWindows(s: GameState): TripWindow[] {
  const home = s.character.homeCityId;
  const out: TripWindow[] = [];
  const decorate = (w: TripWindow) => {
    const my = s.character.clubId;
    w.fixture = s.league.fixtures.find((f) => !f.played && (f.home === my || f.away === my) && venueOf(f).cityId === w.cityId && f.kickoff >= w.from - 3 * HOUR && f.kickoff <= w.to + 3 * HOUR);
    w.stay = s.stays.find((st) => st.status !== 'cancelada' && st.status !== 'concluida' && st.cityId === w.cityId && st.checkOut > w.from && st.checkIn < w.to);
    return w;
  };
  if (!s.location.transit && s.location.cityId !== home) {
    const dep = departureFrom(s, s.location.cityId, s.now);
    out.push(decorate({ cityId: s.location.cityId, from: s.now, to: dep?.leaveAt ?? s.now + 2 * DAY, current: true, leave: dep?.b }));
  }
  const arrivals = s.bookings
    .filter((b) => (b.status === 'confirmada' || b.status === 'em-andamento') && b.option.toCity !== home)
    .sort((a, b) => a.option.arrive - b.option.arrive);
  for (const b of arrivals) {
    const arr = (b.status === 'em-andamento' ? b.actualArrive : b.option.arrive) + b.option.transferMin * MIN;
    if (out.some((w) => w.cityId === b.option.toCity && Math.abs(w.from - arr) < 6 * HOUR)) continue;
    const dep = departureFrom(s, b.option.toCity, arr);
    out.push(decorate({ cityId: b.option.toCity, from: arr, to: dep?.leaveAt ?? arr + 2 * DAY, current: false, arrive: b, leave: dep?.b }));
  }
  return out.filter((w) => w.to > s.now).slice(0, 4);
}

// ---------- Conflitos com a agenda ----------

export interface Clash { title: string; hard: boolean }

/** O que atrapalha um passeio que sai em `start`. */
export function clashesFor(s: GameState, sp: Spot, start: number): Clash[] {
  const end = start + tourMinutes(sp) * MIN;
  const out: Clash[] = [];
  const p0 = plannedCityAt(s, start);
  const p1 = plannedCityAt(s, end);
  if (p0.transit || p1.transit) out.push({ title: 'Você estará viajando nesse horário', hard: true });
  else if (p0.cityId !== sp.cityId || p1.cityId !== sp.cityId) out.push({ title: `Você não estará em ${cityById(sp.cityId).name} nesse horário`, hard: true });
  for (const it of agenda(s, start - 4 * HOUR, end + 4 * HOUR)) {
    if (!it.blocking || it.allDay) continue;
    if (it.kind === 'atividade' && s.activity?.timed) continue; // a atividade atual termina antes de sair
    if (it.kind === 'viagem') {
      const b = s.bookings.find((x) => x.id === it.ref);
      const lead = b ? terminalLead(b) : 60;
      const tail = b ? b.option.transferMin : 30;
      if (overlaps(start, end, it.start - lead * MIN, it.end + tail * MIN)) out.push({ title: `${it.title} (precisa estar no terminal antes)`, hard: true });
    } else if (it.kind === 'jogo-ingresso') {
      if (overlaps(start, end, it.start - 90 * MIN, it.end + 30 * MIN)) out.push({ title: `Jogo: ${it.title} (chegar 1h30 antes)`, hard: true });
    } else if (it.kind === 'trabalho' || it.kind === 'hora-extra') {
      if (overlaps(start, end, it.start, it.end)) out.push({ title: `${it.title} — conta como falta`, hard: false });
    } else if (overlaps(start, end, it.start, it.end)) {
      out.push({ title: it.title, hard: true });
    }
  }
  return out;
}

/** Saídas possíveis num dia (de meia em meia hora) para um passeio, com status. */
export function slotsFor(s: GameState, sp: Spot, day: number) {
  const out: { t: number; clashes: Clash[] }[] = [];
  for (let m = 6 * 60; m <= 27 * 60; m += 30) {
    const t = day + m * MIN;
    if (t <= s.now + 15 * MIN) continue;
    if (!fitsHours(sp, t)) continue;
    out.push({ t, clashes: clashesFor(s, sp, t) });
  }
  return out;
}

/** Períodos livres (sem compromissos) durante uma janela de viagem, entre 8h e 23h. */
export function freeSlots(s: GameState, w: TripWindow) {
  const step = 30 * MIN;
  const out: [number, number][] = [];
  let cur: [number, number] | null = null;
  const items = agenda(s, w.from - DAY, w.to + DAY).filter((i) => i.blocking && !i.allDay);
  const busy = (t: number) => items.some((i) => {
    const pre = i.kind === 'jogo-ingresso' ? 90 * MIN : i.kind === 'viagem' ? 120 * MIN : 0;
    return t + step > i.start - pre && t < i.end + (i.kind === 'jogo-ingresso' ? 30 * MIN : 0);
  });
  for (let t = Math.ceil(Math.max(w.from, s.now) / step) * step; t < w.to; t += step) {
    const h = minuteOfDay(t) / 60;
    const free = h >= 8 && h < 23 && !busy(t);
    if (free) {
      if (cur && cur[1] === t) cur[1] = t + step;
      else { cur = [t, t + step]; out.push(cur); }
    }
  }
  return out.filter(([a, b]) => b - a >= 60 * MIN);
}

// ---------- Fazer o passeio ----------

const firstName = (s: GameState, id: string) => shortName(s.people.find((p) => p.id === id)) ?? '';

/** Aplica dinheiro, necessidades, XP, foto, lembrança e conquistas. Não mexe no relógio. */
interface VisitOpts { guests?: string[]; split?: boolean }

function applyVisit(s: GameState, sp: Spot, o: VisitOpts = {}): Res & { guests: string[] } {
  const t = ensureTourism(s);
  const first = visitsOf(s, sp.id) === 0;
  const city = cityById(sp.cityId).name;
  const cost = tourCost(sp);
  let invited = (o.guests ?? []).filter((id) => s.people.some((p) => p.id === id));
  if (invited.length) {
    const paid = payForGuests(s, sp, invited, rideCost(sp).price, !!o.split, `${sp.name.split(' (')[0]} (${city})`);
    if (!paid.ok) invited = [];
  }
  if (cost > 0) {
    const r = charge(s, cost, isFood(sp) ? 'alimentacao' : 'lazer', `${sp.name} (${city})`);
    if (!r.ok && !charge(s, cost, isFood(sp) ? 'alimentacao' : 'lazer', `${sp.name} (${city})`, { type: 'credito', installments: 1 }).ok) {
      return { ...fail(`Sem dinheiro para ${sp.name} (${cost.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}).`), guests: [] };
    }
  }
  const comp = [...new Set([...tripCompanions(s, sp.cityId), ...invited])];
  const n = s.needs;
  n.energy = clamp(n.energy - energyCost(sp));
  n.happiness = clamp(n.happiness + 3 + sp.star * 2 + (first ? 2 : 0) + Math.min(3, comp.length));
  n.stress = clamp(n.stress - (4 + sp.star * 2));
  if (sp.kind === 'comida') n.satiety = clamp(n.satiety + 50);
  if (sp.kind === 'bar') { n.satiety = clamp(n.satiety + 20); n.health = clamp(n.health - 1); n.sleep = clamp(n.sleep - 4); }
  for (const id of comp) {
    const p = s.people.find((x) => x.id === id);
    if (p) { p.affinity = clamp(p.affinity + 4); p.lastContact = s.now; if (p.id === s.relationship.partnerId) p.romance = clamp(p.romance + 4); }
  }
  t.visits.push({ spotId: sp.id, t: s.now, with: comp.length, ...(comp.length ? { ids: comp } : {}) });
  if (t.visits.length > 2000) t.visits.splice(0, t.visits.length - 2000);
  addXp(s, first ? 10 + sp.star * 5 : 3);
  ensurePhone(s);
  const who = comp.length ? ` com ${comp.map((id) => firstName(s, id)).filter(Boolean).slice(0, 2).join(' e ')}` : '';
  const hue = Math.abs([...sp.kind].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 360;
  addMoment(s, 'turismo', `${sp.name}${who}`, `${sp.name.split(' (')[0]}, ${city}`, sp.emoji, hue, 0.8 + sp.star * 0.25 + (first ? 0.2 : 0) + Math.min(0.3, comp.length * 0.1));
  let extra = '';
  if (first && sp.souvenir) {
    const shown = s.inventory.filter((i) => i.displayed).length;
    const cap = 8 + s.inventory.filter((i) => i.itemId === 'estante').length * 10 + (s.housingId === 'apto' || s.housingId === 'casa' ? 4 : 0);
    s.inventory.push({ id: uid(s, 'i'), itemId: 'lembranca:' + sp.id, name: sp.souvenir, category: 'lembranca', acquiredAt: s.now, note: `${sp.name} • ${city}`, displayed: shown < cap, value: 25 + sp.star * 15 });
    extra = ` 🧲 Lembrança nova: ${sp.souvenir}.`;
  }
  const prog = cityProgress(s, sp.cityId);
  if (first && prog.done === prog.total) {
    s.inventory.push({ id: uid(s, 'i'), itemId: 'passaporte:' + sp.cityId, name: `Passaporte carimbado: ${city}`, category: 'lembranca', acquiredAt: s.now, note: `Todos os ${prog.total} passeios de ${city}`, displayed: false, value: 120 });
    addXp(s, 60);
    notify(s, `${city} completa! 🏙️`, `Você conheceu todos os ${prog.total} passeios da cidade. Ganhou o carimbo no passaporte de turista.`, 'sucesso');
  }
  checkTourismAchievements(s);
  dreamSync(s);
  afterTour(s, sp, comp, first, sp.cityId !== s.character.homeCityId);
  return { ...ok(`${sp.emoji} ${sp.name}${who}!${first ? ' Primeira vez aqui.' : ''}${extra}`), guests: comp };
}

export function checkTourismAchievements(s: GameState) {
  const st = tourismStats(s);
  if (st.visits >= 1) unlock(s, 'primeiro-passeio');
  if (st.cities.length >= 3) unlock(s, 'turista-3');
  if (st.cities.length >= 8) unlock(s, 'turista-8');
  if (st.complete.length >= 1) unlock(s, 'cidade-completa');
  if (st.foodCities >= 5) unlock(s, 'gastronomo');
  if (st.souvenirs >= 10) unlock(s, 'lembrancas-10');
  if (st.visits >= 25) unlock(s, 'passeios-25');
}

function startTour(s: GameState, sp: Spot, timed: boolean, start = s.now, withIds: string[] = []) {
  s.activity = { kind: 'passeio', label: sp.name, start, until: start + tourMinutes(sp) * MIN, ref: sp.id, ...(timed ? { timed: true } : {}), ...(withIds.length ? { with: withIds } : {}) };
}

/** Sair agora para um passeio na cidade em que você está. */
export interface GroupOpts { invite?: string[]; split?: boolean }

export function visitNow(s: GameState, spotId: string, g: GroupOpts = {}): Res {
  const sp = spotById(spotId);
  if (!sp) return fail('Passeio não encontrado.');
  if (s.location.transit) return fail('Você está viajando.');
  if (s.location.cityId !== sp.cityId) return fail(`Você não está em ${cityById(sp.cityId).name}.`);
  if (s.activity && s.activity.until > s.now && !s.activity.timed) return fail(`Você está ocupado: ${s.activity.label}.`);
  if (!fitsHours(sp, s.now)) return fail(isOpenAt(sp, s.now + sp.travelMin * MIN) ? `Não dá tempo: ${sp.name} fecha antes de você terminar a visita.` : `${sp.name} está fechado agora (${hoursLabel(sp)}).`);
  if (s.needs.energy < 12) return fail('Você está sem energia para passear. Descanse um pouco.');
  const hard = clashesFor(s, sp, s.now).filter((c) => c.hard);
  if (hard.length) return fail(`Não dá: ${hard[0].title}.`);
  const work = !!workWindowAt(s, s.now) || !!workWindowAt(s, s.now + tourMinutes(sp) * MIN);
  let guests: string[] = [];
  let note = '';
  if (g.invite?.length) {
    const inv = inviteToTour(s, sp, null, g.invite, !!g.split);
    guests = showUp(s, inv.yes);
    note = inv.yes.length ? ` Foram junto: ${inv.yes.length}.` : ' Ninguém topou em cima da hora.';
    if (inv.lines.length) note += ` (${inv.lines.slice(0, 2).join('; ')})`;
  }
  const res = applyVisit(s, sp, { guests, split: g.split });
  if (!res.ok) return res;
  startTour(s, sp, true, s.now, res.guests);
  return ok(res.msg + note + (work ? ' ⚠️ Isso cai no seu horário de trabalho (falta!).' : ''));
}

/** Agendar um passeio numa janela da viagem. Vai para a agenda (com conflitos detectados). */
export function scheduleVisit(s: GameState, spotId: string, start: number, g: GroupOpts = {}): Res {
  const sp = spotById(spotId);
  if (!sp) return fail('Passeio não encontrado.');
  if (start <= s.now) return fail('Escolha um horário no futuro.');
  if (!fitsHours(sp, start)) return fail(`${sp.name} não está aberto nesse horário (${hoursLabel(sp)}).`);
  const clashes = clashesFor(s, sp, start);
  const hard = clashes.find((c) => c.hard);
  if (hard) return fail(`Conflito: ${hard.title}.`);
  const inv = g.invite?.length ? inviteToTour(s, sp, start, g.invite, !!g.split) : null;
  const guests = inv?.yes ?? [];
  s.commitments.push({
    id: uid(s, 'c'), kind: 'passeio', title: `${sp.emoji} ${sp.name}${guests.length ? ` (com ${guests.length})` : ''}`, start, end: start + tourMinutes(sp) * MIN,
    cityId: sp.cityId, payload: { spotId: sp.id, ...(guests.length ? { guests: guests.join(','), split: g.split ? 1 : 0 } : {}) }, done: false, blocking: true,
  });
  const warn = clashes.find((c) => !c.hard);
  const who = inv ? (guests.length ? ` Confirmados: ${guests.map((id) => firstName(s, id)).join(', ')}.` : ' Ninguém topou.') + (inv.lines.length ? ` (${inv.lines.slice(0, 2).join('; ')})` : '') : '';
  return ok(`Passeio agendado: ${sp.name} • ${fmtWeekdayDate(start)} às ${fmtTime(start)}.${who}${warn ? ` ⚠️ ${warn.title}.` : ''}`);
}

export const guestsOf = (c: Commitment): string[] => (c.payload?.guests ? String(c.payload.guests).split(',').filter(Boolean) : []);

export function cancelVisit(s: GameState, commitmentId: string): Res {
  const c = s.commitments.find((x) => x.id === commitmentId);
  if (c) dropGuests(s, guestsOf(c), false);
  s.commitments = s.commitments.filter((c) => c.id !== commitmentId);
  return ok('Passeio removido da agenda.');
}

export const scheduledVisits = (s: GameState) => s.commitments.filter((c) => c.kind === 'passeio' && !c.done && c.end > s.now).sort((a, b) => a.start - b.start);

/** Chamado pela simulação na hora de um passeio agendado. Retorna true se começou. */
export function runScheduledVisit(s: GameState, c: Commitment): boolean {
  const sp = spotById(String(c.payload?.spotId ?? ''));
  if (!sp) return false;
  if (s.location.transit || s.location.cityId !== sp.cityId) {
    notify(s, 'Passeio perdido', `Você não estava em ${cityById(sp.cityId).name} para ${sp.name}.`, 'alerta');
    dropGuests(s, guestsOf(c), true);
    return false;
  }
  const guests = showUp(s, guestsOf(c));
  const res = applyVisit(s, sp, { guests, split: c.payload?.split === 1 });
  if (!res.ok) { notify(s, 'Passeio cancelado', res.msg, 'alerta'); return false; }
  startTour(s, sp, false, c.start, res.guests);
  notify(s, `Passeio: ${sp.name}`, res.msg, 'social');
  return true;
}

/** Ao chegar numa cidade de fora, avisa o que dá para conhecer. */
export function tourismOnArrive(s: GameState, b: TravelBooking) {
  const cityId = b.option.toCity;
  if (cityId === s.character.homeCityId) return;
  const list = spotsIn(cityId);
  if (!list.length) return;
  const todo = list.filter((sp) => visitsOf(s, sp.id) === 0);
  const openNow = list.filter((sp) => fitsHours(sp, s.now + 30 * MIN));
  const city = cityById(cityId).name;
  const favs = list.filter((sp) => isFavSpot(s, sp.id));
  notify(s, `Conheça ${city} 📸`, favs.length ? `Seus favoritos aqui: ${favs.slice(0, 3).map((sp) => sp.name.split(' (')[0]).join(', ')}${favs.length > 3 ? '…' : ''}. Veja em Viagens › Passeios.` : todo.length
    ? `${todo.length} passeio(s) que você ainda não fez${openNow.length ? `, ${openNow.length} aberto(s) agora` : ''}. Veja em Viagens › Passeios.`
    : `Você já conhece todos os passeios de ${city}. Que tal repetir o favorito?`, 'viagem');
}

/** Sugestão para a janelinha "Agora" quando você está livre fora de casa. */
export function suggestion(s: GameState): Spot | null {
  if (s.location.cityId === s.character.homeCityId) return null;
  const list = spotsIn(s.location.cityId).filter((sp) => fitsHours(sp, s.now + 15 * MIN));
  if (!list.length) return null;
  const fresh = list.filter((sp) => visitsOf(s, sp.id) === 0);
  const favs = list.filter((sp) => isFavSpot(s, sp.id));
  const pool = favs.length ? favs : fresh.length ? fresh : list;
  return pool.sort((a, b) => b.star - a.star)[Math.floor(s.now / (40 * MIN)) % Math.min(2, pool.length)];
}

// ---------- Narração do passeio ----------

const TOUR_LINES: Record<string, string[]> = {
  mirante: ['O vento bate forte lá em cima.', 'Todo mundo disputa o melhor ângulo para a foto.', 'A vista compensa cada degrau.'],
  museu: ['Você lê cada plaquinha com calma.', 'Um guia explica a história da peça principal.', 'A lojinha do museu está te chamando.'],
  parque: ['Gente correndo, pedalando e tomando sol.', 'Você senta na grama e respira fundo.', 'Um vendedor passa com água de coco.'],
  praia: ['O mar está com uma cor incrível hoje.', 'Ambulantes oferecem de tudo na areia.', 'Você pega um mate gelado e relaxa.'],
  centro: ['Casarões antigos e muita história em cada esquina.', 'Um artista de rua junta uma pequena plateia.', 'Você entra numa lojinha de artesanato.'],
  mercado: ['Cheiros e cores de todo lado.', 'O vendedor dá uma provinha de graça.', 'Você negocia o preço como um local.'],
  futebol: ['Camisas históricas penduradas nas vitrines.', 'Você imagina o barulho da torcida em dia de clássico.', 'Fotos de craques em cada parede.'],
  religioso: ['Silêncio e luz entrando pelos vitrais.', 'Você acende uma vela pelo time.', 'Turistas e fiéis dividem o espaço com respeito.'],
  cultura: ['Cada canto rende uma foto diferente.', 'Um grupo de estudantes faz a visita guiada.', 'Você descobre um artista local.'],
  passeio: ['O guia conta histórias da região.', 'Você não para de tirar fotos.', 'Que dia! Vai ficar na memória.'],
  comida: ['O prato chega e o cheiro já ganha você.', 'O garçom recomenda a especialidade da casa.', 'Você manda foto do prato para a família.'],
  natureza: ['O silêncio só é quebrado pelos pássaros.', 'Você respira ar puro e esquece o estresse.', 'A trilha cansa, mas cada curva rende uma foto.'],
  aventura: ['O coração dispara na hora da descida.', 'O instrutor garante: é mais seguro do que parece.', 'Você grita, ri e já quer repetir.'],
  show: ['A multidão canta junto cada refrão.', 'A energia do público contagia você.', 'As luzes se acendem e todo mundo aplaude de pé.'],
  esporte: ['A torcida faz a arena tremer.', 'Você compra pipoca e entra no clima do jogo.', 'O telão mostra você na torcida!'],
  bar: ['Mais uma rodada chega na mesa.', 'Um torcedor local puxa papo sobre futebol.', 'A música ao vivo começa.'],
};

export function tourNarration(s: GameState, spotId: string, start: number, until: number): { line: string; phase: string } {
  const sp = spotById(spotId);
  if (!sp) return { line: 'Passeando pela cidade.', phase: '' };
  const goEnd = start + sp.travelMin * MIN;
  const backStart = until - sp.travelMin * MIN;
  const ride = rideCost(sp).mode;
  if (s.now < goEnd) return { line: ride === 'a pé' ? `Caminhando até ${sp.name.split(' (')[0]}.` : `No carro de aplicativo a caminho de ${sp.name.split(' (')[0]}.`, phase: 'indo' };
  if (s.now >= backStart && sp.travelMin > 0) return { line: s.stays.some((st) => st.status === 'ativa' && st.cityId === sp.cityId) ? 'Voltando para o hotel, com o celular cheio de fotos.' : 'Voltando, com o celular cheio de fotos.', phase: 'voltando' };
  const withIds = s.activity?.kind === 'passeio' && s.activity.ref === spotId ? s.activity.with ?? [] : [];
  const gn = withIds.length ? firstName(s, withIds[Math.floor(s.now / (30 * MIN)) % withIds.length]) : '';
  const lines = [sp.fact, ...(TOUR_LINES[sp.kind] ?? TOUR_LINES.passeio), ...(gn ? GUEST_LINES(gn) : [])];
  return { line: lines[Math.floor(s.now / (12 * MIN)) % lines.length], phase: KIND_META[sp.kind].label };
}
