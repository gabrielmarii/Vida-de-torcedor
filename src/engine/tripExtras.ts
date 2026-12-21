// Viagens e ingressos melhores (itens 31 a 40): comparar roteiros, alertas de preço e
// lotação, check-in com assento, avaliações de hospedagem, mapa offline da cidade,
// compra rápida, revenda/passe de ingresso, seguro viagem, roteiro compartilhado e checklist.
// Preços, avaliações e imprevistos são SIMULADOS (nada é real).

import { cityById, type City } from '../data/cities';
import { isFood, spotsIn } from '../data/attractions';
import { createRng, hashSeed } from './rng';
import { bondGain } from './friends';
import { docCheck } from './abroad';
import { charge, earn, type PayMethod } from './finance';
import { chatForPerson, pushMsg } from './phone';
import { shortName } from './people';
import { blockAllowed } from './actions';
import { bestSeats, blockAvailability, stadiumLayout } from './stadium';
import { gameDemand, rankBlocks, ticketQuote } from './ticketShop';
import { searchBuses, searchFlights, workFit, type WorkFit } from './travel';
import { tripOdds } from './tripCrew';
import { venueOf } from './world';
import { DAY, HOUR, MIN, fmtDate, fmtShortDate, fmtTime, startOfDay } from './time';
import { brl, notify, uid } from './util';
import type { PlannedRoute } from './allRoutes';
import type { Fixture, GameState, Stay, Ticket, TransportOption, TravelBooking, UrbanMode } from './types';

type Res = { ok: boolean; msg: string };
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

// ============================================================ estado

export interface PriceAlert {
  id: string;
  mode: 'aviao' | 'onibus';
  from: string;
  to: string;
  /** dia da viagem (início do dia) */
  date: number;
  /** avisa quando o menor preço ficar nesse valor ou menos (por pessoa) */
  target: number;
  /** avisa quando o voo/ônibus mais barato passar dessa ocupação (0-1) */
  loadPct: number;
  createdAt: number;
  lastMin: number | null;
  firedPrice?: number;
  firedLoad?: boolean;
}

export type InsurancePlan = 'basico' | 'completo';
export interface Insurance { bookingId: string; plan: InsurancePlan; paid: number; at: number; claims: string[] }

export interface SharedPlan {
  id: string;
  at: number;
  title: string;
  lines: string[];
  total: number;
  people: { id: string; reply: 'topa' | 'talvez' | 'nao'; msg: string }[];
}

export interface TravelExtras {
  alerts: PriceAlert[];
  /** itens manuais do checklist marcados, por reserva (ou "geral") */
  checks: Record<string, string[]>;
  insurance: Record<string, Insurance>;
  shared: SharedPlan[];
  /** cidades com mapa baixado para uso offline (id → dia do download) */
  offline: Record<string, number>;
  /** avisos já feitos (check-in aberto, lembrete de checklist), para não repetir */
  notified: string[];
}

export function ensureExtras(s: GameState): TravelExtras {
  const x = (s.travelExtras ??= { alerts: [], checks: {}, insurance: {}, shared: [], offline: {}, notified: [] });
  x.alerts ??= []; x.checks ??= {}; x.insurance ??= {}; x.shared ??= []; x.offline ??= {}; x.notified ??= [];
  return x;
}

// ============================================================ 31 · comparar roteiros

export interface CompareRow { label: string; cells: string[]; best: number | null }
const FIT_ORDER = ['ideal', 'ok', 'apertado', 'risco', 'perde'];
const hm = (min: number) => `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, '0')}`;
/** Índice do menor valor; ignora vazios e não marca nada quando todos empatam. */
const idxMin = (v: (number | null)[]) => {
  const ok = v.map((x, i) => [x, i] as const).filter((x): x is readonly [number, number] => x[0] != null);
  if (ok.length < 2) return null;
  const min = Math.min(...ok.map((x) => x[0]));
  if (ok.every((x) => x[0] === min)) return null;
  return ok.find((x) => x[0] === min)![1];
};

/** Tabela lado a lado (até 3 roteiros). `best` marca a melhor coluna de cada linha. */
export function compareRoutes(routes: PlannedRoute[], pax: number): CompareRow[] {
  const r = routes.slice(0, 3);
  if (r.length < 2) return [];
  const rows: CompareRow[] = [];
  rows.push({ label: 'Meio', cells: r.map((x) => x.title), best: null });
  rows.push({ label: 'Ida', cells: r.map((x) => `${fmtShortDate(x.go.depart)} ${fmtTime(x.go.depart)} → ${fmtTime(x.go.arrive)}`), best: null });
  rows.push({ label: 'Volta', cells: r.map((x) => (x.back ? `${fmtShortDate(x.back.depart)} ${fmtTime(x.back.depart)} → ${fmtTime(x.back.arrive)}` : '—')), best: null });
  rows.push({ label: 'Tempo na estrada/ar', cells: r.map((x) => hm(x.travelMin)), best: idxMin(r.map((x) => x.travelMin)) });
  rows.push({ label: 'Por pessoa', cells: r.map((x) => brl(x.perPerson)), best: idxMin(r.map((x) => x.perPerson)) });
  rows.push({ label: `Total (${pax} ${pax === 1 ? 'pessoa' : 'pessoas'})`, cells: r.map((x) => brl(x.perPerson * pax)), best: idxMin(r.map((x) => x.perPerson)) });
  rows.push({ label: 'Empresa', cells: r.map((x) => x.go.company), best: null });
  if (r.some((x) => x.arrival)) rows.push({ label: 'Chegada ao jogo', cells: r.map((x) => x.arrival?.message ?? '—'), best: idxMin(r.map((x) => (x.arrival ? (x.arrival.ok ? 0 : 1) : null))) });
  if (r.some((x) => x.fit)) rows.push({ label: 'Trabalho (meta: 9h antes)', cells: r.map((x) => x.fit?.label ?? '—'), best: idxMin(r.map((x) => (x.fit && x.fit.level !== 'perde' ? FIT_ORDER.indexOf(x.fit.level) : x.fit ? 9 : null))) });
  rows.push({ label: 'Destaques', cells: r.map((x) => x.tags.join(' • ') || '—'), best: null });
  return rows;
}

// ============================================================ 32 · alertas de preço e lotação

export interface FareSnapshot {
  min: number | null;
  cheapest: TransportOption | null;
  /** ocupação da opção mais barata (0-1) */
  load: number;
  trend: 'sobe' | 'cai' | 'estavel';
  advice: string;
  days: number;
}

const searchFor = (mode: 'aviao' | 'onibus') => (mode === 'aviao' ? searchFlights : searchBuses);

export function fareSnapshot(s: GameState, mode: 'aviao' | 'onibus', from: string, to: string, date: number): FareSnapshot {
  const day = startOfDay(date);
  const list = searchFor(mode)(from, to, day, s.now).filter((o) => o.depart > s.now);
  const days = Math.max(0, Math.round((day - startOfDay(s.now)) / DAY));
  if (!list.length) return { min: null, cheapest: null, load: 0, trend: 'estavel', advice: 'Sem opções nesse dia.', days };
  const cheapest = list.reduce((a, b) => (b.price < a.price ? b : a));
  const load = cheapest.seatsTotal ? Math.min(1, cheapest.seatsTaken.length / cheapest.seatsTotal) : 0;
  let trend: FareSnapshot['trend'] = 'estavel';
  const later = s.now + Math.min(3, Math.max(0, days - 1)) * DAY;
  if (later > s.now) {
    const l2 = searchFor(mode)(from, to, day, later).filter((o) => o.depart > later);
    if (l2.length) {
      const m2 = Math.min(...l2.map((o) => o.price));
      trend = m2 > cheapest.price * 1.04 ? 'sobe' : m2 < cheapest.price * 0.96 ? 'cai' : 'estavel';
    }
  }
  const advice = trend === 'sobe' ? 'Tende a subir nos próximos dias: compre logo.' : trend === 'cai' ? 'Pode baixar um pouco: dá para esperar.' : 'Preço estável por enquanto.';
  return { min: cheapest.price, cheapest, load, trend, advice: load >= 0.8 ? `Lotação alta (${Math.round(load * 100)}%). ${advice}` : advice, days };
}

export function addPriceAlert(s: GameState, a: { mode: 'aviao' | 'onibus'; from: string; to: string; date: number; target?: number; loadPct?: number }): Res {
  const x = ensureExtras(s);
  if (a.from === a.to) return fail('Escolha origem e destino diferentes.');
  if (startOfDay(a.date) <= s.now) return fail('Escolha uma data futura.');
  if (x.alerts.length >= 8) return fail('Limite de 8 alertas. Remova algum.');
  const snap = fareSnapshot(s, a.mode, a.from, a.to, a.date);
  if (snap.min == null) return fail('Não há opções nessa data para acompanhar.');
  if (x.alerts.some((y) => y.mode === a.mode && y.from === a.from && y.to === a.to && y.date === startOfDay(a.date))) return fail('Você já acompanha esse trecho.');
  x.alerts.push({
    id: uid(s, 'al'), mode: a.mode, from: a.from, to: a.to, date: startOfDay(a.date), target: Math.round(a.target ?? snap.min * 0.9),
    loadPct: a.loadPct ?? 0.8, createdAt: s.now, lastMin: snap.min,
  });
  return ok(`Alerta criado: aviso se ficar por ${brl(Math.round(a.target ?? snap.min * 0.9))} ou menos, ou se lotar.`);
}

export function removePriceAlert(s: GameState, id: string) {
  const x = ensureExtras(s);
  x.alerts = x.alerts.filter((a) => a.id !== id);
}

/** Roda todo dia: avisa queda de preço e lotação, e apaga alertas vencidos. */
export function travelAlertsDaily(s: GameState) {
  const x = ensureExtras(s);
  x.alerts = x.alerts.filter((a) => a.date > s.now);
  for (const a of x.alerts) {
    const snap = fareSnapshot(s, a.mode, a.from, a.to, a.date);
    if (snap.min == null) continue;
    const route = `${cityById(a.from).name} → ${cityById(a.to).name} (${fmtShortDate(a.date)})`;
    const icon = a.mode === 'aviao' ? '✈️' : '🚌';
    if (snap.min <= a.target && a.firedPrice !== snap.min) {
      notify(s, `Preço baixou ${icon}`, `${route}: a partir de ${brl(snap.min)} (seu alvo: ${brl(a.target)}).`, 'viagem');
      a.firedPrice = snap.min;
    }
    if (snap.load >= a.loadPct && !a.firedLoad) {
      notify(s, `Lotação alta ${icon}`, `${route}: o mais barato já está com ${Math.round(snap.load * 100)}% dos lugares vendidos.`, 'viagem');
      a.firedLoad = true;
    }
    a.lastMin = snap.min;
  }
}

// ============================================================ 33 · check-in e cartão de embarque

const LETTERS = 'ABCDEF';
export const seatLabel = (n: number) => `${Math.ceil(n / 6)}${LETTERS[(n - 1) % 6]}`;
export const seatKind = (n: number) => ((n - 1) % 6 === 0 || (n - 1) % 6 === 5 ? 'janela' : (n - 1) % 6 === 2 || (n - 1) % 6 === 3 ? 'corredor' : 'meio');

export interface SeatChoice { n: number; label: string; kind: 'janela' | 'corredor' | 'meio'; extra: number }

/** Assentos livres para escolher no check-in (os das primeiras 5 fileiras custam R$ 59). */
export function freeSeats(b: TravelBooking): SeatChoice[] {
  const o = b.option;
  const taken = new Set([...o.seatsTaken, ...b.seats]);
  const out: SeatChoice[] = [];
  for (let n = 1; n <= o.seatsTotal; n++) if (!taken.has(n)) out.push({ n, label: seatLabel(n), kind: seatKind(n), extra: n <= 30 ? 59 : 0 });
  return out;
}

export function boardingZone(b: TravelBooking): string {
  if (/executiva/i.test(b.category)) return 'Zona 1';
  const row = b.seats.length ? Math.ceil(Math.min(...b.seats) / 6) : 20;
  return row > 20 ? 'Zona 2' : row > 10 ? 'Zona 3' : 'Zona 4';
}

/** Check-in online (abre 48h antes), com troca de assento opcional. */
export function checkInOnline(s: GameState, bookingId: string, seat?: number, pay: PayMethod = { type: 'saldo' }): Res {
  const b = s.bookings.find((x) => x.id === bookingId);
  if (!b || b.option.mode !== 'aviao') return fail('Reserva inválida.');
  if (b.status !== 'confirmada') return fail('Check-in indisponível.');
  if (b.option.depart - s.now > 48 * HOUR) return fail('O check-in abre 48h antes do voo.');
  if (b.option.depart - s.now < 45 * MIN) return fail('O check-in online já fechou: vá ao balcão.');
  let extra = '';
  if (seat != null) {
    const pick = freeSeats(b).find((x) => x.n === seat);
    if (!pick) return fail('Esse assento não está mais livre.');
    if (b.passengers > 1) return fail('Com mais de um passageiro, troque os assentos no balcão.');
    if (pick.extra) {
      const r = charge(s, pick.extra, 'viagens', `Assento ${pick.label} — ${b.option.company}`, pay);
      if (!r.ok) return fail(r.error!);
    }
    b.seats = [pick.n];
    extra = ` Assento ${pick.label} (${pick.kind})${pick.extra ? ` por ${brl(pick.extra)}` : ''}.`;
  }
  b.checkedIn = true;
  return ok(`Check-in feito! ${boardingZone(b)}, portão ${b.gate ?? 'a confirmar'}, embarque às ${fmtTime(b.option.depart - 40 * MIN)}.${extra}`);
}

/** Linhas do cartão de embarque (digital). */
export function boardingCardInfo(s: GameState, b: TravelBooking) {
  const o = b.option;
  const names = [`${s.character.firstName} ${s.character.lastName}`.toUpperCase(), ...b.companions.map((id) => (s.people.find((p) => p.id === id)?.name ?? 'ACOMPANHANTE').toUpperCase())].slice(0, Math.max(1, b.passengers));
  const serial = `${o.code}-${b.id}-${b.seats.join('')}`;
  return {
    names, serial, zone: o.mode === 'aviao' ? boardingZone(b) : 'Plataforma',
    seats: b.seats.map(seatLabel).join(', ') || (o.mode === 'aviao' ? 'a definir' : 'livre'),
    boardAt: o.mode === 'aviao' ? o.depart - 40 * MIN : o.depart - 15 * MIN,
    closesAt: o.mode === 'aviao' ? o.depart - 15 * MIN : o.depart - 2 * MIN,
    ready: o.mode !== 'aviao' || b.checkedIn,
  };
}

/** Avisa quando o check-in abre. */
export function checkInRemindersDaily(s: GameState) {
  const x = ensureExtras(s);
  for (const b of s.bookings) {
    if (b.option.mode !== 'aviao' || b.status !== 'confirmada' || b.checkedIn) continue;
    const left = b.option.depart - s.now;
    const key = `ci:${b.id}`;
    if (left > 0 && left <= 48 * HOUR && !x.notified.includes(key)) {
      x.notified.push(key);
      notify(s, 'Check-in aberto ✈️', `${b.option.company} ${cityById(b.option.fromCity).name} → ${cityById(b.option.toCity).name}: faça o check-in e escolha seu assento em Viagens › Minhas viagens.`, 'viagem');
    }
  }
  if (x.notified.length > 120) x.notified.splice(0, x.notified.length - 120);
}

// ============================================================ 34 · hospedagem: avaliações e fotos

export type PhotoScene = 'fachada' | 'quarto' | 'banheiro' | 'cafe' | 'piscina' | 'sala' | 'churrasqueira' | 'vista';
export interface StayReview { who: string; stars: number; when: string; text: string }
export interface StayProfile {
  scores: { label: string; v: number }[];
  reviews: StayReview[];
  photos: { scene: PhotoScene; caption: string; hue: number }[];
  verdict: string;
}

const WHO = ['Rafa', 'Camila', 'Seu Zé', 'Bia', 'Thiago', 'Dona Lúcia', 'Gui', 'Paty', 'Marcão', 'Nanda', 'Léo', 'Vini'];
const GOOD = ['Quarto limpo e cama ótima.', 'Fica pertinho do estádio, fui a pé.', 'Atendimento top, deixaram guardar a mala.', 'Café da manhã farto e variado.', 'Ótimo custo-benefício.', 'Silencioso, dormi muito bem.', 'Chuveiro quente de verdade!', 'Voltaria com certeza.'];
const BAD = ['Barulho na rua até tarde.', 'Wi-Fi caía toda hora.', 'Banheiro meio velho.', 'Demorou para liberar o quarto.', 'Ar-condicionado fraco.', 'Fica longe de tudo, só de carro.', 'Café da manhã simples demais.'];
const PHOTO_CAPTION: Record<PhotoScene, string> = {
  fachada: 'Fachada', quarto: 'Quarto', banheiro: 'Banheiro', cafe: 'Café da manhã', piscina: 'Piscina', sala: 'Sala de estar', churrasqueira: 'Churrasqueira', vista: 'Vista do estádio',
};

/** Avaliações e fotos ilustradas de uma hospedagem (determinísticas pelo nome). */
export function stayProfile(name: string, kind: Stay['kind'], rating: number): StayProfile {
  const r = createRng(hashSeed('stayprof', name));
  const spread = (base: number) => Math.round(Math.max(2.5, Math.min(5, base + (r.next() - 0.5) * 1.2)) * 10) / 10;
  const scores = [
    { label: 'Limpeza', v: spread(rating) }, { label: 'Localização', v: spread(rating) }, { label: 'Conforto', v: spread(rating) },
    { label: kind === 'hostel' ? 'Clima da galera' : 'Atendimento', v: spread(rating) }, { label: 'Custo-benefício', v: spread(rating) },
  ];
  const n = r.int(3, 4);
  const reviews: StayReview[] = [];
  const when = ['há 1 semana', 'há 2 semanas', 'mês passado', 'há 2 meses', 'há 3 meses'];
  for (let i = 0; i < n; i++) {
    const stars = Math.max(1, Math.min(5, Math.round(rating + (r.next() - 0.45) * 2)));
    reviews.push({ who: r.pick(WHO), stars, when: when[i % when.length], text: stars >= 4 ? r.pick(GOOD) : stars === 3 ? `${r.pick(GOOD)} ${r.pick(BAD)}` : r.pick(BAD) });
  }
  const base: PhotoScene[] = kind === 'casa' ? ['fachada', 'sala', 'churrasqueira', 'quarto', 'piscina', 'banheiro'] : kind === 'apartamento' ? ['fachada', 'quarto', 'sala', 'banheiro', 'vista'] : kind === 'hostel' ? ['fachada', 'quarto', 'cafe', 'banheiro'] : ['fachada', 'quarto', 'banheiro', 'cafe', r.chance(0.6) ? 'piscina' : 'vista'];
  const hue = r.int(0, 359);
  const photos = base.map((scene, i) => ({ scene, caption: PHOTO_CAPTION[scene], hue: (hue + i * 17) % 360 }));
  const avg = scores.reduce((a, b) => a + b.v, 0) / scores.length;
  const verdict = avg >= 4.5 ? 'Excelente' : avg >= 4 ? 'Muito bom' : avg >= 3.5 ? 'Bom' : avg >= 3 ? 'Razoável' : 'Fraco';
  return { scores, reviews, photos, verdict };
}

// ============================================================ 35 · mapa offline da cidade

export type PinKind = 'estadio' | 'aeroporto' | 'rodoviaria' | 'hospedagem' | 'passeio' | 'comida' | 'metro';
export interface CityPin { id: string; kind: PinKind; name: string; emoji: string; /** posição -1..1 */ x: number; y: number; km: number; min: number; note?: string }
export interface CityGuide { cityId: string; name: string; pins: CityPin[]; sizeMb: number; downloaded: boolean; downloadedAt?: number }

const KIND_EMOJI: Record<PinKind, string> = { estadio: '🏟️', aeroporto: '✈️', rodoviaria: '🚌', hospedagem: '🏨', passeio: '📸', comida: '🍽️', metro: '🚇' };

/** Mapa esquemático da cidade com os pontos úteis (distâncias aproximadas, simuladas). */
export function cityGuide(s: GameState, cityId: string): CityGuide {
  const c: City = cityById(cityId);
  const r = createRng(hashSeed('cityguide', cityId));
  const pins: CityPin[] = [];
  const place = (id: string, kind: PinKind, name: string, km: number, note?: string) => {
    const ang = r.next() * Math.PI * 2;
    const rad = Math.min(0.95, 0.12 + km / 30);
    pins.push({ id, kind, name, emoji: KIND_EMOJI[kind], x: Math.cos(ang) * rad, y: Math.sin(ang) * rad, km: Math.round(km * 10) / 10, min: Math.max(5, Math.round(km * 3.2)), note });
  };
  const venues = new Set<string>();
  for (const f of s.league.fixtures) {
    if (f.played) continue;
    const v = venueOf(f);
    if (v.cityId === cityId && !venues.has(v.stadium)) { venues.add(v.stadium); place(`st-${venues.size}`, 'estadio', v.stadium, 2 + r.next() * 6); }
    if (venues.size >= 3) break;
  }
  for (const a of c.airports) place(`ap-${a.code}`, 'aeroporto', `${a.code} — ${a.name}`, a.transferMin / 3.2, `${a.transferMin} min do centro`);
  place('bus', 'rodoviaria', c.busStation, 1 + r.next() * 3);
  if (c.metro) place('metro', 'metro', 'Estação central do metrô', 0.6 + r.next());
  for (const st of s.stays.filter((x) => x.cityId === cityId && (x.status === 'reservada' || x.status === 'ativa'))) place(`stay-${st.id}`, 'hospedagem', st.name.split(' — ')[0], st.distanceKm, `${fmtDate(st.checkIn)} → ${fmtDate(st.checkOut)}`);
  for (const sp of spotsIn(cityId).slice(0, 8)) place(`sp-${sp.id}`, isFood(sp) ? 'comida' : 'passeio', sp.name, 1 + r.next() * 9);
  const downloadedAt = ensureExtras(s).offline[cityId];
  return { cityId, name: c.name, pins, sizeMb: Math.round((18 + pins.length * 3.2 + (c.country === 'Brasil' ? 0 : 14)) * 10) / 10, downloaded: downloadedAt != null, downloadedAt };
}

export function downloadOffline(s: GameState, cityId: string): Res {
  const x = ensureExtras(s);
  if (x.offline[cityId] != null) return fail('Esse mapa já está salvo no celular.');
  const g = cityGuide(s, cityId);
  x.offline[cityId] = s.now;
  return ok(`Mapa de ${g.name} salvo para usar sem internet (${g.sizeMb} MB).`);
}

export function removeOffline(s: GameState, cityId: string) {
  delete ensureExtras(s).offline[cityId];
}

/** Baixa sozinho o mapa de quem tem viagem marcada nos próximos 3 dias. */
export function offlineAutoDaily(s: GameState) {
  const x = ensureExtras(s);
  for (const b of s.bookings) {
    if (b.status !== 'confirmada' || b.option.toCity === s.character.homeCityId) continue;
    if (b.option.depart - s.now > 3 * DAY || x.offline[b.option.toCity] != null) continue;
    x.offline[b.option.toCity] = s.now;
    notify(s, 'Mapa offline salvo 🗺️', `Baixei o mapa de ${cityById(b.option.toCity).name} para sua viagem.`, 'viagem');
  }
}

// ============================================================ 36 · compra rápida de ingresso

export interface QuickBuyPlan { blockId: string; blockName: string; seats: string[]; qty: number; total: number; urban: UrbanMode; why: string }

/** Melhor lugar disponível (visão) para você e quem já foi chamado, sem passar pelos passos. */
export function quickBuyPlan(s: GameState, f: Fixture, qty = 1): QuickBuyPlan | null {
  const layout = stadiumLayout(f.venue ?? f.home);
  const ranked = rankBlocks(s, f, layout, 'visao');
  const city = cityById(venueOf(f).cityId);
  for (const b of ranked) {
    if (!blockAllowed(s, f, b)) continue;
    const av = blockAvailability(s, f, b);
    if (av.free < qty) continue;
    const seats = bestSeats(b, av.taken, qty);
    if (seats.length !== qty) continue;
    const q = ticketQuote(s, f, b, qty);
    return { blockId: b.id, blockName: b.name, seats, qty, total: q.total, urban: city.metro ? 'metro' : 'uber', why: 'melhor visão disponível' };
  }
  return null;
}

// ============================================================ 37 · revenda e passe de ingresso

export interface ResaleOffer { payout: number; gross: number; fee: number; factor: number; reason: string }

export function resaleOffer(s: GameState, t: Ticket): ResaleOffer | null {
  if (t.status !== 'valido' || t.gift) return null;
  const f = s.league.fixtures.find((x) => x.id === t.fixtureId);
  if (!f || f.played || f.kickoff - s.now < 2 * HOUR) return null;
  const d = gameDemand(s, f);
  const factor = Math.round(Math.max(0.5, Math.min(1.25, 0.5 + d.occupancy * 0.75)) * 100) / 100;
  const left = f.kickoff - s.now;
  const late = left < DAY ? 0.9 : 1;
  const gross = Math.round(t.price * factor * late);
  const fee = Math.round(gross * 0.1);
  const reason = factor >= 1.05 ? 'Jogo disputado: dá para vender com ágio.' : factor >= 0.85 ? 'Procura normal: sai perto do que você pagou.' : 'Pouca procura: o preço cai.';
  return { payout: gross - fee, gross, fee, factor, reason };
}

export function resellTicket(s: GameState, ticketId: string): Res {
  const t = s.tickets.find((x) => x.id === ticketId);
  if (!t) return fail('Ingresso não encontrado.');
  if (t.scalper?.fake) return fail('A plataforma recusou o ingresso: o QR não passou na verificação.');
  const o = resaleOffer(s, t);
  if (!o) return fail('Esse ingresso não pode ser revendido (presente, jogo próximo ou já usado).');
  t.status = 'revendido';
  t.lostReason = `Revendido por ${brl(o.payout)}`;
  earn(s, o.payout, 'futebol', 'Revenda de ingresso (taxa de 10% descontada)');
  return ok(`Ingresso revendido! Você recebeu ${brl(o.payout)} (taxa ${brl(o.fee)}).`);
}

/** Passa o ingresso para uma pessoa: ela vai no seu lugar e fica agradecida. */
export function giveTicket(s: GameState, ticketId: string, personId: string): Res {
  const t = s.tickets.find((x) => x.id === ticketId);
  const p = s.people.find((x) => x.id === personId);
  if (!t || !p) return fail('Ingresso ou pessoa não encontrados.');
  if (t.status !== 'valido') return fail('Esse ingresso não está mais válido.');
  const f = s.league.fixtures.find((x) => x.id === t.fixtureId);
  if (!f || f.played || f.kickoff - s.now < HOUR) return fail('Tarde demais para passar o ingresso.');
  t.status = 'revendido';
  t.lostReason = `Passou para ${shortName(p)}`;
  bondGain(s, p, 3);
  pushMsg(s, chatForPerson(s, p.id), 'me', `Tô sem poder ir no jogo ${fmtShortDate(f.kickoff)}. Fica com meu ingresso! 🎟️`);
  pushMsg(s, chatForPerson(s, p.id), p.id, 'Sério?! Valeu demais, tamo junto! ⚽🔥');
  return ok(`Você passou o ingresso para ${shortName(p)}. Ficou combinado: ele(a) vai no seu lugar.`);
}

// ============================================================ 38 · seguro viagem e imprevistos

export const INSURANCE: Record<InsurancePlan, { label: string; rate: number; min: number; covers: string[] }> = {
  basico: { label: 'Básico', rate: 0.05, min: 19, covers: ['Atraso acima de 3h: R$ 100 por pessoa', 'Voo/viagem cancelado: R$ 100 por pessoa', 'Bagagem extraviada: reembolso até R$ 400'] },
  completo: { label: 'Completo', rate: 0.09, min: 39, covers: ['Tudo do básico, com R$ 180 por pessoa', 'Atendimento médico no destino', 'Documento perdido ou roubado', 'Viagem perdida por problema de saúde: reembolso'] },
};

export const insurancePrice = (b: TravelBooking, plan: InsurancePlan) => Math.round(Math.max(INSURANCE[plan].min, b.price * INSURANCE[plan].rate) * (b.option.mode === 'aviao' ? 1 : 0.6));
export const insuranceOf = (s: GameState, bookingId: string) => ensureExtras(s).insurance[bookingId];

export function buyInsurance(s: GameState, bookingId: string, plan: InsurancePlan, pay: PayMethod = { type: 'saldo' }): Res {
  const b = s.bookings.find((x) => x.id === bookingId);
  if (!b || b.status !== 'confirmada') return fail('Só dá para contratar antes da viagem começar.');
  if (b.option.mode === 'carro') return fail('Seguro viagem vale para avião e ônibus.');
  const x = ensureExtras(s);
  if (x.insurance[bookingId]) return fail('Essa viagem já tem seguro.');
  const price = insurancePrice(b, plan);
  const r = charge(s, price, 'viagens', `Seguro viagem ${INSURANCE[plan].label} — ${b.option.company}`, pay);
  if (!r.ok) return fail(r.error!);
  x.insurance[bookingId] = { bookingId, plan, paid: price, at: s.now, claims: [] };
  return ok(`Seguro ${INSURANCE[plan].label} contratado por ${brl(price)}.`);
}

function claim(s: GameState, b: TravelBooking, ins: Insurance, amount: number, text: string) {
  earn(s, amount, 'viagens', `Seguro viagem: ${text}`);
  ins.claims.push(`${text} (+${brl(amount)})`);
  b.incidents.push(`🛡️ Seguro pagou ${brl(amount)}: ${text}`);
}

/** Voo/viagem cancelado: o seguro paga uma compensação. */
export function insuranceOnCancel(s: GameState, b: TravelBooking) {
  const ins = insuranceOf(s, b.id);
  if (!ins) return;
  claim(s, b, ins, (ins.plan === 'completo' ? 180 : 100) * b.passengers, 'viagem cancelada');
}

/**
 * Imprevistos da viagem (sorteio próprio, não mexe na sequência do jogo): bagagem extraviada,
 * mal-estar e documento. Com seguro, o valor volta; sem seguro, o prejuízo é seu.
 * Também paga o atraso longo. Devolve as linhas para o registro da viagem.
 */
export function rollMishaps(s: GameState, b: TravelBooking, delayMin: number): string[] {
  const o = b.option;
  const lines: string[] = [];
  const ins = insuranceOf(s, b.id);
  const r = createRng(hashSeed('mishap', b.id, o.depart));
  const abroad = cityById(o.toCity).country !== cityById(o.fromCity).country;
  if (ins && delayMin >= 180) claim(s, b, ins, (ins.plan === 'completo' ? 180 : 100) * b.passengers, `atraso de ${hm(delayMin)}`);
  if (o.mode === 'aviao' && b.baggage && b.baggage !== 'mao' && r.chance(0.05)) {
    const cost = 250 * b.passengers;
    lines.push('Mala extraviada: veio no voo seguinte, você precisou comprar o básico');
    if (ins) claim(s, b, ins, Math.min(cost, 400), 'bagagem extraviada');
    else { charge(s, cost, 'viagens', 'Compras emergenciais (mala extraviada)'); lines.push(`Sem seguro: gasto de ${brl(cost)} com roupas e itens`); }
  }
  if ((o.mode === 'aviao' || o.mode === 'onibus') && r.chance(abroad ? 0.04 : 0.02)) {
    const cost = r.int(180, 650);
    lines.push('Mal-estar no caminho: atendimento médico');
    if (ins?.plan === 'completo') claim(s, b, ins, cost, 'atendimento médico');
    else { charge(s, cost, 'saude', 'Atendimento médico na viagem'); lines.push(`Sem seguro completo: consulta de ${brl(cost)}`); }
  }
  if (abroad && r.chance(0.015)) {
    const cost = 380;
    lines.push('Documento perdido no destino: segunda via de emergência');
    if (ins?.plan === 'completo') claim(s, b, ins, cost, 'documento perdido');
    else { charge(s, cost, 'viagens', 'Segunda via de documento no exterior'); lines.push(`Sem seguro completo: ${brl(cost)} de taxas`); }
  }
  return lines;
}

// ============================================================ 39 · roteiro compartilhado

export interface ItineraryItem { at: number; text: string; cost: number }

/** Junta tudo o que está marcado nos próximos dias (passagens, hospedagem, ingresso). */
export function itineraryItems(s: GameState, horizonDays = 12): ItineraryItem[] {
  const end = s.now + horizonDays * DAY;
  const items: ItineraryItem[] = [];
  for (const b of s.bookings) {
    if (!['confirmada', 'em-andamento'].includes(b.status) || b.option.depart > end) continue;
    const o = b.option;
    items.push({ at: o.depart, text: `${o.mode === 'aviao' ? '✈️' : o.mode === 'onibus' ? '🚌' : o.mode === 'carro' ? '🚗' : '🚐'} ${cityById(o.fromCity).name} → ${cityById(o.toCity).name} • ${fmtShortDate(o.depart)} ${fmtTime(o.depart)} (${o.company})`, cost: b.price });
  }
  for (const st of s.stays) {
    if (!['reservada', 'ativa'].includes(st.status) || st.checkIn > end) continue;
    items.push({ at: st.checkIn, text: `🏨 ${st.name.split(' — ')[0]} em ${cityById(st.cityId).name} • ${fmtShortDate(st.checkIn)} a ${fmtShortDate(st.checkOut)}`, cost: st.total });
  }
  for (const t of s.tickets) {
    if (t.status !== 'valido') continue;
    const f = s.league.fixtures.find((x) => x.id === t.fixtureId);
    if (!f || f.kickoff > end || f.kickoff < s.now) continue;
    items.push({ at: f.kickoff, text: `🎟️ Jogo ${fmtShortDate(f.kickoff)} ${fmtTime(f.kickoff)} • ${venueOf(f).stadium}`, cost: t.price });
  }
  return items.sort((a, b) => a.at - b.at);
}

export function shareItinerary(s: GameState, personIds: string[]): Res {
  const items = itineraryItems(s);
  if (!items.length) return fail('Nada marcado nos próximos 12 dias para compartilhar.');
  if (!personIds.length) return fail('Escolha quem vai receber o roteiro.');
  const x = ensureExtras(s);
  const total = items.reduce((a, b) => a + b.cost, 0);
  const perHead = Math.round(total / (personIds.length + 1));
  const first = items[0];
  const cityId = s.bookings.find((b) => b.option.depart === first.at)?.option.toCity ?? s.location.cityId;
  const plan: SharedPlan = { id: uid(s, 'sh'), at: s.now, title: `Roteiro de ${fmtShortDate(first.at)}`, lines: items.map((i) => i.text), total, people: [] };
  for (const id of personIds) {
    const p = s.people.find((q) => q.id === id);
    if (!p) continue;
    const odds = tripOdds(s, p, { start: first.at, end: items[items.length - 1].at, cityId, perHead, split: false });
    const roll = createRng(hashSeed('share', plan.id, id)).next();
    const reply: SharedPlan['people'][number]['reply'] = roll < odds.chance ? 'topa' : roll < odds.chance + 0.25 ? 'talvez' : 'nao';
    const msg = reply === 'topa' ? 'Fechou! Tô dentro, me avisa o que precisar pagar 🙌' : reply === 'talvez' ? 'Parece ótimo, mas preciso ver minha agenda. Te falo!' : `Queria muito, mas ${odds.reason || 'não consigo agora'} 😕`;
    const chat = chatForPerson(s, id);
    pushMsg(s, chat, 'me', `Olha o roteiro da viagem:\n${plan.lines.join('\n')}`);
    pushMsg(s, chat, id, msg);
    if (reply === 'topa') bondGain(s, p, 1);
    plan.people.push({ id, reply, msg });
  }
  x.shared.unshift(plan);
  if (x.shared.length > 10) x.shared.length = 10;
  const yes = plan.people.filter((p) => p.reply === 'topa').length;
  return ok(`Roteiro enviado a ${plan.people.length} pessoa(s): ${yes} topou(aram). Rachando entre quem vai, dá ${brl(Math.round(total / (yes + 1)))} por cabeça.`);
}

export const itineraryText = (s: GameState) => itineraryItems(s).map((i) => i.text).join('\n');

// ============================================================ 40 · checklist pré-viagem

export interface CheckItem { id: string; label: string; done: boolean; auto: boolean; hint?: string; tone?: 'good' | 'warn' | 'bad'; go?: string }
export interface TripChecklist { key: string; title: string; when: number; items: CheckItem[]; pending: number; booking: TravelBooking }

export const MANUAL_ITEMS: { id: string; label: string }[] = [
  { id: 'mala', label: 'Fazer a mala' },
  { id: 'carregar', label: 'Carregar o celular e a bateria externa' },
  { id: 'avisar', label: 'Avisar família e trabalho' },
];

/** Próxima viagem (reserva confirmada que sai de casa nos próximos 30 dias) e o que falta resolver. */
export function nextTripChecklist(s: GameState): TripChecklist | null {
  const home = s.character.homeCityId;
  const out = s.bookings
    .filter((b) => b.status === 'confirmada' && b.option.fromCity === home && b.option.toCity !== home && b.option.depart > s.now && b.option.depart - s.now < 30 * DAY)
    .sort((a, b) => a.option.depart - b.option.depart)[0];
  if (!out) return null;
  const o = out.option;
  const x = ensureExtras(s);
  const items: CheckItem[] = [];
  const back = s.bookings.find((b) => b.status === 'confirmada' && b.option.fromCity === o.toCity && b.option.toCity === home && b.option.depart > o.arrive);
  items.push({ id: 'ida', label: 'Passagem de ida', done: true, auto: true, hint: `${o.company} • ${fmtShortDate(o.depart)} ${fmtTime(o.depart)}` });
  items.push({ id: 'volta', label: 'Passagem de volta', done: !!back, auto: true, hint: back ? `${back.option.company} • ${fmtShortDate(back.option.depart)} ${fmtTime(back.option.depart)}` : 'Ainda sem volta marcada', tone: back ? 'good' : 'warn', go: 'planejar' });
  if (s.job && back) {
    const fit: WorkFit | null = workFit(s, back.option);
    const good = !fit || fit.level === 'ideal';
    items.push({ id: 'trabalho', label: 'Voltar 9h antes do trabalho', done: good, auto: true, hint: fit?.detail ?? 'Sem expediente conflitando', tone: good ? 'good' : fit?.level === 'perde' || fit?.level === 'risco' ? 'bad' : 'warn', go: 'planejar' });
  }
  const spans = back ? back.option.depart - o.arrive > 14 * HOUR : true;
  if (spans) {
    const stay = s.stays.find((st) => ['reservada', 'ativa'].includes(st.status) && st.cityId === o.toCity && st.checkOut > o.arrive - DAY && st.checkIn < o.arrive + DAY);
    items.push({ id: 'hospedagem', label: 'Hospedagem reservada', done: !!stay, auto: true, hint: stay ? stay.name.split(' — ')[0] : 'Dormir sem reserva derruba energia e sono', tone: stay ? 'good' : 'warn', go: 'hospedagem' });
  }
  if (out.tripTag) {
    const t = s.tickets.find((tk) => tk.fixtureId === out.tripTag && tk.status === 'valido');
    items.push({ id: 'ingresso', label: 'Ingresso do jogo', done: !!t, auto: true, hint: t ? 'Ingresso válido' : 'Sem ingresso para o jogo da viagem', tone: t ? 'good' : 'bad' });
  }
  const abroad = cityById(o.toCity).country !== cityById(home).country;
  if (abroad) {
    const d = docCheck(s, o.depart, cityById(o.toCity).country);
    items.push({ id: 'documento', label: 'Documentos para o exterior', done: d.ok, auto: true, hint: d.msg, tone: d.ok ? 'good' : 'bad', go: 'passaporte' });
  }
  if (o.mode === 'aviao') {
    const open = o.depart - s.now <= 48 * HOUR;
    items.push({ id: 'checkin', label: 'Check-in online', done: out.checkedIn, auto: true, hint: out.checkedIn ? 'Feito' : open ? 'Já pode fazer, em Minhas viagens' : 'Abre 48h antes do voo', tone: out.checkedIn ? 'good' : open ? 'warn' : undefined, go: 'minhas' });
  }
  if (o.mode === 'aviao' || o.mode === 'onibus') {
    items.push({ id: 'seguro', label: 'Seguro viagem', done: !!x.insurance[out.id], auto: true, hint: x.insurance[out.id] ? `Plano ${INSURANCE[x.insurance[out.id].plan].label}` : 'Opcional: cobre atraso, cancelamento e mala', go: 'minhas' });
  }
  items.push({ id: 'offline', label: 'Mapa da cidade offline', done: x.offline[o.toCity] != null, auto: true, hint: `Mapa de ${cityById(o.toCity).name}`, go: 'mapa' });
  const manual = x.checks[out.id] ?? [];
  for (const m of MANUAL_ITEMS) items.push({ id: m.id, label: m.label, done: manual.includes(m.id), auto: false });
  if (abroad) items.push({ id: 'cambio', label: 'Levar moeda local / cartão internacional', done: manual.includes('cambio'), auto: false });
  return { key: out.id, title: `${cityById(home).name} → ${cityById(o.toCity).name}`, when: o.depart, items, pending: items.filter((i) => !i.done).length, booking: out };
}

export function toggleCheck(s: GameState, bookingId: string, itemId: string) {
  const x = ensureExtras(s);
  const list = (x.checks[bookingId] ??= []);
  const i = list.indexOf(itemId);
  if (i >= 0) list.splice(i, 1); else list.push(itemId);
}

/** Um dia antes da saída, lembra do que ainda está pendente. */
export function checklistDaily(s: GameState) {
  const c = nextTripChecklist(s);
  if (!c) return;
  const x = ensureExtras(s);
  const key = `cl:${c.key}`;
  if (c.booking.option.depart - s.now > DAY || x.notified.includes(key) || !c.pending) return;
  x.notified.push(key);
  const names = c.items.filter((i) => !i.done).slice(0, 4).map((i) => i.label).join(', ');
  notify(s, `Viagem amanhã: ${c.pending} pendência(s)`, `${c.title}: falta ${names}. Veja o checklist em Viagens › Preparo.`, 'alerta');
}

/** Roda todo dia (chamado em sim.daily). */
export function tripExtrasDaily(s: GameState) {
  travelAlertsDaily(s);
  checkInRemindersDaily(s);
  offlineAutoDaily(s);
  checklistDaily(s);
}
