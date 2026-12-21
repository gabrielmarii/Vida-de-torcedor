// Dia de jogo completo: a rotina do torcedor antes, durante e depois da
// partida. Acordar e o ritual (camisa, café, superstição), o encontro com os
// amigos ou com a torcida, o caminho até o estádio com trânsito, a fila e a
// revista no portão, o clima da arquibancada, a comemoração (ou o luto), a
// volta para casa e a ressaca no dia seguinte, com efeitos no humor, no
// trabalho e nas amizades. Tudo fica num diário do dia que vira memória.
//
// O módulo é "observador": sim.ts chama matchDayStep a cada passo e o
// estado mora em s.matchDay (ensureMatchDay migra saves antigos).

import { botecoMeetup } from './boteco';
import { barPriceFactor, barPicked, carpoolAdjust, legendBoost, legendRecord, listenRadio } from './preAfter';
import { venueOf } from './world';
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { URBAN_MODES } from '../data/companies';
import { isClassic, isFinal, matchWinner } from './league';
import { createRng, hashSeed } from './rng';
import { nightReturnRisk } from './arena';
import { DAY, HOUR, MIN, dayKey, fmtTime, hourOf, startOfDay } from './time';
import { STADIUM_BASE_MIN, urbanCost } from './travel';
import { statusAt, chargeAny, startActivity } from './sim';
import { cityFoodFactor, eatFromPantry, payFood, recordMeal } from './food';
import { activePlan } from './socio';
import { addPresence, myOrg, torcidaActive } from './torcida';
import { addMoment, chatForPerson, ensurePhone, pushMsg } from './phone';
import { clubHue, recordMemory } from './memories';
import { shortName } from './people';
import { shiftOn } from './work';
import type { Fixture, GameState, MatchLogEntry, Person, UrbanMode } from './types';
import type { NowInfo } from './narration';
import { R, brl, clamp, notify } from './util';

// ---------- Tipos ----------

export type MdWatch = 'estadio' | 'bar' | 'casa';
export type MdMeetup = 'nenhum' | 'portao' | 'bar' | 'churrasco' | 'torcida';
export type MdFood = 'nenhum' | 'espetinho' | 'lanche';
export type RitualId = 'camisa' | 'cafe' | 'caminho' | 'radio' | 'reza';
export type MdStage = 'plano' | 'ritual' | 'caminho' | 'encontro' | 'fila' | 'arquibancada' | 'jogo' | 'pos' | 'volta' | 'casa' | 'fim';

export interface MdLog { t: number; emoji: string; title: string; text: string; tone?: 'good' | 'bad' | 'warn' }

export interface MatchDayPlan {
  fixtureId: string;
  watch: MdWatch;
  /** id do item (camisa) do inventário vestido no dia */
  shirtId: string | null;
  rituals: RitualId[];
  meetup: MdMeetup;
  withIds: string[];
  /** minutos antes do apito para o encontro (bar, churrasco, torcida) */
  meetMin: number;
  route: UrbanMode;
  /** com quanto tempo de folga quer estar no portão antes do apito */
  gateMin: number;
  /** 0 = só refri, 1 = umas duas, 2 = várias, 3 = sem limite */
  drinkLevel: 0 | 1 | 2 | 3;
  food: MdFood;
  auto: boolean;
  createdAt: number;
  // ---- execução ----
  stage: MdStage;
  log: MdLog[];
  drinks: number;
  spent: number;
  clima?: number;
  how?: MatchLogEntry['how'];
  result?: 'V' | 'E' | 'D';
  /** escolha do pós-jogo */
  after?: 'comemorar' | 'festa' | 'casa';
  homeAt?: number;
  waitedWork?: boolean;
}

export interface MatchDiary {
  fixtureId: string;
  t: number;
  label: string;
  score: string;
  how: MatchLogEntry['how'] | 'perdeu';
  result?: 'V' | 'E' | 'D';
  clima?: number;
  drinks: number;
  spent: number;
  mood: string;
  log: MdLog[];
}

export interface ShirtLuck { v: number; e: number; d: number }

export interface MatchDayState {
  plans: MatchDayPlan[];
  diaries: MatchDiary[];
  shirts: Record<string, ShirtLuck>;
  /** jogos seguidos com o mesmo caminho (superstição) */
  sameRoute: number;
  lastRoute?: UrbanMode;
}

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

// ---------- Catálogos ----------

export const RITUALS: { id: RitualId; emoji: string; name: string; desc: string }[] = [
  { id: 'camisa', emoji: '👕', name: 'Vestir a camisa', desc: 'A camisa escolhida guarda o retrospecto: pode virar a da sorte.' },
  { id: 'cafe', emoji: '☕', name: 'Café reforçado', desc: 'Pão na chapa e café. Energia para o dia todo.' },
  { id: 'caminho', emoji: '🧭', name: 'Mesmo caminho de sempre', desc: 'Superstição: ir pelo mesmo trajeto do último jogo.' },
  { id: 'radio', emoji: '📻', name: 'Pré-jogo no rádio', desc: 'Ouvir a resenha e a escalação no rádio.' },
  { id: 'reza', emoji: '🙏', name: 'Promessa / reza', desc: 'Pedir ajuda lá de cima. Acalma os nervos.' },
];

export const MEETUPS: { id: MdMeetup; emoji: string; name: string; desc: string }[] = [
  { id: 'nenhum', emoji: '🚶', name: 'Direto para o estádio', desc: 'Sem encontro antes.' },
  { id: 'portao', emoji: '🚪', name: 'Encontrar no portão', desc: 'Rapidinho, na entrada.' },
  { id: 'bar', emoji: '🍻', name: 'Boteco perto do estádio', desc: 'Cerveja, petisco e resenha.' },
  { id: 'churrasco', emoji: '🍖', name: 'Churrasco na casa de um amigo', desc: 'Rateio, carne e samba.' },
  { id: 'torcida', emoji: '🥁', name: 'Concentração da organizada', desc: 'Bateria, bandeirão e caminhada até o estádio.' },
];

export const DRINKS = ['Só refri', 'Umas duas', 'Várias', 'Sem limite'] as const;
const DRINK_COUNT = [0, 2, 4, 7];

export const FOODS: { id: MdFood; emoji: string; name: string; price: number; desc: string }[] = [
  { id: 'nenhum', emoji: '🚫', name: 'Nada', price: 0, desc: 'Come em casa antes.' },
  { id: 'espetinho', emoji: '🍢', name: 'Espetinho na porta', price: 15, desc: 'O clássico churrasquinho do ambulante.' },
  { id: 'lanche', emoji: '🌭', name: 'Lanche no intervalo', price: 32, desc: 'Dentro do estádio. Caro, mas mata a fome.' },
];

const ROUTE_TRAFFIC: Record<UrbanMode, number> = { uber: 1, taxi: 1, carro: 1.1, 'onibus-urbano': 1.15, metro: 0.25, 'a-pe': 0 };

// ---------- Estado ----------

export function ensureMatchDay(s: GameState): MatchDayState {
  if (!s.matchDay || !Array.isArray(s.matchDay.plans)) s.matchDay = { plans: [], diaries: [], shirts: {}, sameRoute: 0 };
  s.matchDay.diaries ??= [];
  s.matchDay.shirts ??= {};
  s.matchDay.sameRoute ??= 0;
  return s.matchDay;
}

const fixtureOf = (s: GameState, id: string) => s.league.fixtures.find((f) => f.id === id);
export const planOf = (s: GameState, fixtureId: string) => (s.matchDay?.plans ?? []).find((p) => p.fixtureId === fixtureId);
const ticketOf = (s: GameState, f: Fixture) => s.tickets.find((t) => t.fixtureId === f.id && (t.status === 'valido' || t.status === 'usado'));
const isMine = (s: GameState, f: Fixture) => f.home === s.character.clubId || f.away === s.character.clubId;

/** Próximo jogo do seu time que ainda pode ganhar plano (até 3 dias) ou o de hoje em andamento. */
export function matchDayFixture(s: GameState): Fixture | undefined {
  const active = (f: Fixture) => { const p = planOf(s, f.id); return !!p && p.stage !== 'plano' && p.stage !== 'ritual'; };
  return s.league.fixtures
    .filter((f) => isMine(s, f) && ((!f.played && f.kickoff - s.now < 3 * DAY) || (f.played && active(f) && s.now - f.kickoff < 40 * HOUR)))
    .sort((a, b) => a.kickoff - b.kickoff)[0];
}

export const shirtsOwned = (s: GameState) => s.inventory.filter((i) => i.category === 'camisa');

export function shirtLuck(s: GameState, itemId: string): ShirtLuck & { label: string; tone: 'good' | 'bad' | 'warn' | '' } {
  const l = s.matchDay?.shirts[itemId] ?? { v: 0, e: 0, d: 0 };
  const n = l.v + l.e + l.d;
  const label = n === 0 ? 'Estreia' : l.v >= 3 && l.v > l.d * 2 ? 'Camisa da sorte 🍀' : n >= 3 && l.d > l.v ? 'Pé-frio 🥶' : `${l.v}V ${l.e}E ${l.d}D`;
  return { ...l, label, tone: label.includes('sorte') ? 'good' : label.includes('frio') ? 'bad' : '' };
}

function bestShirt(s: GameState): string | null {
  const list = shirtsOwned(s);
  if (!list.length) return null;
  const score = (id: string) => { const l = s.matchDay?.shirts[id]; return l ? l.v * 2 + l.e - l.d * 2 : 0; };
  return [...list].sort((a, b) => score(b.id) - score(a.id) || b.acquiredAt - a.acquiredAt)[0].id;
}

/** Plano padrão: criado sozinho para jogos com ingresso. Não gasta nada sem você escolher. */
export function defaultPlan(s: GameState, f: Fixture): MatchDayPlan {
  const t = ticketOf(s, f);
  const shirt = bestShirt(s);
  const companions = t?.companions.filter((id) => s.people.some((p) => p.id === id)) ?? [];
  return {
    fixtureId: f.id, watch: t ? 'estadio' : 'casa', shirtId: shirt, rituals: shirt ? ['camisa', 'cafe'] : ['cafe'],
    meetup: companions.length ? 'portao' : 'nenhum', withIds: companions, meetMin: 180, route: t?.urbanMode ?? 'uber', gateMin: 60,
    drinkLevel: 1, food: 'nenhum', auto: true, createdAt: s.now, stage: 'plano', log: [], drinks: 0, spent: 0,
  };
}

/** Cria ou atualiza o plano do dia de jogo. */
export function savePlan(s: GameState, fixtureId: string, patch: Partial<Pick<MatchDayPlan, 'watch' | 'shirtId' | 'rituals' | 'meetup' | 'withIds' | 'meetMin' | 'route' | 'gateMin' | 'drinkLevel' | 'food'>>): Res {
  const md = ensureMatchDay(s);
  const f = fixtureOf(s, fixtureId);
  if (!f || !isMine(s, f)) return fail('Jogo não encontrado.');
  if (f.played) return fail('Esse jogo já acabou.');
  let p = planOf(s, fixtureId);
  if (p && p.stage !== 'plano' && p.stage !== 'ritual') return fail('O dia de jogo já começou: não dá mais para mudar o plano.');
  const t = ticketOf(s, f);
  const next = { ...(p ?? defaultPlan(s, f)), ...patch, auto: false };
  if (next.watch === 'estadio' && !t) return fail('Para ir ao estádio, compre o ingresso primeiro (Meu Time › Ingressos).');
  if (next.shirtId && !s.inventory.some((i) => i.id === next.shirtId && i.category === 'camisa')) next.shirtId = null;
  next.rituals = [...new Set(next.rituals)].filter((r) => r !== 'camisa' || next.shirtId);
  next.withIds = next.withIds.filter((id) => s.people.some((x) => x.id === id));
  if (next.meetup === 'torcida' && (!torcidaActive(s) || f.home !== s.character.clubId || next.watch !== 'estadio')) return fail('A concentração da organizada é só para filiados ativos, em jogo em casa.');
  if (next.watch !== 'estadio' && (next.meetup === 'portao' || next.meetup === 'torcida')) next.meetup = 'nenhum';
  if (next.route === 'carro' && !s.car) return fail('Você não tem carro próprio. Escolha outro transporte.');
  next.meetMin = clamp(Math.round(next.meetMin), 90, 360);
  next.gateMin = clamp(Math.round(next.gateMin), 15, 150);
  if (p) Object.assign(p, next);
  else { p = next; md.plans.push(p); }
  if (t) t.urbanMode = p.route;
  return ok(p.watch === 'estadio' ? 'Plano do dia de jogo salvo. Saída marcada!' : p.watch === 'bar' ? 'Combinado: jogo no bar com a galera.' : 'Plano salvo: jogo em casa.');
}

// ---------- Cálculos de horário ----------

function trafficFactor(_s: GameState, f: Fixture, route: UrbanMode, salt: string) {
  const r = createRng(hashSeed('md-transito', f.id, salt));
  const big = (isClassic(f) ? 0.25 : 0) + (isFinal(f) ? 0.3 : 0) + (f.attendance ?? 0) / 400000;
  const rush = salt === 'ida' && hourOf(f.kickoff) >= 17 && hourOf(f.kickoff) <= 20 ? 0.25 : 0;
  const raw = r.next() * 0.55 + big + rush;
  return 1 + raw * (ROUTE_TRAFFIC[route] ?? 1);
}

const baseRouteMin = (route: UrbanMode) => urbanCost(route, STADIUM_BASE_MIN).minutes;

/** Fila estimada no portão (minutos). */
export function queueEstimate(s: GameState, f: Fixture, gateMin: number) {
  const venue = venueOf(f);
  const big = (isClassic(f) ? 10 : 0) + (isFinal(f) ? 14 : 0) + Math.min(14, venue.capacity / 6000);
  const late = gateMin < 30 ? 1.8 : gateMin < 50 ? 1.3 : 1;
  const t = s.tickets.find((x) => x.fixtureId === f.id);
  const socio = activePlan(s) && f.home === s.character.clubId ? 0.55 : 1;
  const away = t?.sector === 'visitante' ? 1.35 : 1;
  return Math.round((6 + big) * late * socio * away);
}

const meetsBefore = (p: MatchDayPlan) => p.meetup === 'bar' || p.meetup === 'churrasco' || p.meetup === 'torcida';

export interface MdRow { t: number; emoji: string; label: string; detail?: string; tone?: 'good' | 'bad' | 'warn'; key: MdStage | 'apito' | 'fim' | 'dormir' | 'trabalho' }

/** Agenda prevista do dia (sem sorteio de trânsito). */
export function schedule(s: GameState, f: Fixture, p: MatchDayPlan): MdRow[] {
  const rows: MdRow[] = [];
  const day = startOfDay(f.kickoff);
  const k = f.kickoff;
  rows.push({ t: Math.max(day + 7 * HOUR, Math.min(k - 5 * HOUR, day + 9 * HOUR)), emoji: '⏰', label: 'Acordar e ritual', detail: p.rituals.map((r) => RITUALS.find((x) => x.id === r)?.emoji).join(' ') || 'Sem ritual', key: 'ritual' });
  if (p.watch === 'estadio') {
    const q = queueEstimate(s, f, p.gateMin);
    const gate = k - p.gateMin * MIN;
    const route = baseRouteMin(p.meetup === 'torcida' ? 'a-pe' : p.route);
    const urban = urbanCost(p.route, STADIUM_BASE_MIN);
    if (meetsBefore(p)) {
      const meet = k - p.meetMin * MIN;
      const toMeet = baseRouteMin(p.route);
      rows.push({ t: meet - toMeet * MIN, emoji: routeEmoji(p.route), label: `Sair de casa (${routeName(p.route)})`, detail: `~${toMeet} min${urban.price ? ` • ${brl(urban.price)}` : ''}`, key: 'caminho' });
      const m = MEETUPS.find((x) => x.id === p.meetup)!;
      rows.push({ t: meet, emoji: m.emoji, label: m.name, detail: withText(s, p.withIds) || undefined, key: 'encontro' });
      rows.push({ t: gate - (p.meetup === 'torcida' ? route : 12) * MIN, emoji: p.meetup === 'torcida' ? '🥁' : '🚶', label: p.meetup === 'torcida' ? 'Caminhada com a torcida até o estádio' : 'Caminhar até o portão', key: 'caminho' });
    } else {
      rows.push({ t: gate - route * MIN, emoji: routeEmoji(p.route), label: `Sair para o estádio (${routeName(p.route)})`, detail: `~${route} min${urban.price ? ` • ${brl(urban.price)}` : ''}`, key: 'caminho' });
      if (p.meetup === 'portao') rows.push({ t: gate - 5 * MIN, emoji: '🚪', label: 'Encontro no portão', detail: withText(s, p.withIds) || undefined, key: 'encontro' });
    }
    rows.push({ t: gate, emoji: '🎫', label: 'Fila, revista e catraca', detail: `~${q} min de fila${activePlan(s) && f.home === s.character.clubId ? ' (entrada do sócio)' : ''}`, tone: gate + q * MIN > k - 10 * MIN ? 'warn' : undefined, key: 'fila' });
    rows.push({ t: gate + q * MIN, emoji: '🏟️', label: 'Na arquibancada', detail: 'Hino, festa e aquecimento', key: 'arquibancada' });
  } else if (p.watch === 'bar') {
    rows.push({ t: k - 40 * MIN, emoji: '🍻', label: 'Chegar no bar', detail: withText(s, p.withIds) || 'Mesa em frente à TV', key: 'encontro' });
  }
  rows.push({ t: k, emoji: '⚽', label: 'Apito inicial', detail: `${clubById(f.home).short} x ${clubById(f.away).short}`, key: 'apito' });
  rows.push({ t: k + 115 * MIN, emoji: '🏁', label: 'Fim de jogo e pós-jogo', detail: 'Comemorar, cobrar o time ou ir embora', key: 'fim' });
  if (p.watch !== 'casa') {
    const back = baseRouteMin(p.route) + 25;
    rows.push({ t: k + (115 + 20 + back) * MIN, emoji: '🏠', label: 'Chegar em casa (previsão)', detail: 'Sem contar a comemoração', key: 'casa' });
  }
  // trabalho no dia e no dia seguinte
  if (s.job) {
    const sh = shiftOn(s.job, day);
    const leave = rows.find((r) => r.key === 'caminho')?.t ?? k - 60 * MIN;
    if (sh && sh[1] > leave && sh[0] < k + 115 * MIN) rows.push({ t: sh[0], emoji: '💼', label: 'Expediente bate com o jogo', detail: `${fmtTime(sh[0])}–${fmtTime(sh[1])}: peça folga ou você sai atrasado`, tone: 'bad', key: 'trabalho' });
    const nx = shiftOn(s.job, day + DAY);
    if (nx) {
      const home = rows.find((r) => r.key === 'casa')?.t ?? k + 2 * HOUR;
      const rest = (nx[0] - home) / HOUR;
      rows.push({ t: nx[0], emoji: '💼', label: 'Trabalho no dia seguinte', detail: `${fmtTime(nx[0])} • ${rest >= 9 ? `${Math.floor(rest)}h de descanso` : `só ${Math.max(0, Math.floor(rest))}h de descanso: risco de ressaca no serviço`}`, tone: rest >= 9 ? undefined : 'warn', key: 'trabalho' });
    }
  }
  return rows.sort((a, b) => a.t - b.t);
}

/** Estimativa de gastos do dia. */
export function costEstimate(_s: GameState, f: Fixture, p: MatchDayPlan) {
  const ff = cityFoodFactor(venueOf(f).cityId);
  const urban = p.watch === 'casa' ? 0 : urbanCost(p.route, STADIUM_BASE_MIN).price * 2;
  const beer = Math.round(11 * ff);
  const drinks = p.watch === 'casa' ? 0 : DRINK_COUNT[p.drinkLevel] * beer;
  const meet = p.meetup === 'bar' ? Math.round(38 * ff) : p.meetup === 'churrasco' ? 45 : p.meetup === 'torcida' ? 20 : 0;
  const bar = p.watch === 'bar' ? Math.round(45 * ff) : 0;
  const food = Math.round((FOODS.find((x) => x.id === p.food)?.price ?? 0) * ff);
  const cafe = p.rituals.includes('cafe') ? 18 : 0;
  return { total: urban + drinks + meet + bar + food + cafe, urban, drinks, meet: meet + bar, food: food + cafe };
}

const routeName = (r: UrbanMode) => URBAN_MODES.find((u) => u.id === r)?.name.replace(' (+ estacionamento)', '') ?? r;
const routeEmoji = (r: UrbanMode) => ({ uber: '🚗', taxi: '🚕', 'onibus-urbano': '🚌', metro: '🚇', carro: '🚙', 'a-pe': '🚶' } as Record<UrbanMode, string>)[r] ?? '🚶';
export { routeName, routeEmoji };

function withText(s: GameState, ids: string[]) {
  return ids.map((id) => shortName(s.people.find((p) => p.id === id))).filter(Boolean).join(', ');
}

// ---------- Clima da arquibancada ----------

export function climaOf(s: GameState, f: Fixture): number {
  const venue = venueOf(f);
  const t = s.tickets.find((x) => x.fixtureId === f.id);
  const demand = Math.min(1, 0.35 + ((s.league.strength[f.home] ?? 60) - 60) / 120 + (isClassic(f) ? 0.25 : 0) + (isFinal(f) ? 0.35 : 0));
  let c = 38 + demand * 30;
  if (isClassic(f)) c += 10;
  if (isFinal(f)) c += 14;
  if (f.comp === 'libertadores') c += 6;
  if (torcidaActive(s) && f.home === s.character.clubId) c += 5;
  if (s.torcida?.mosaics.includes(f.id)) c += 6;
  const sector = t?.sector;
  c += sector === 'visitante' ? 8 : sector === 'arquibancada' ? 6 : sector === 'camarote' ? -14 : sector === 'cadeira-especial' ? -6 : 0;
  if (venue.capacity > 60000) c += 3;
  return Math.round(clamp(c));
}

export const climaLabel = (c: number) => (c >= 85 ? 'Caldeirão 🔥' : c >= 70 ? 'Pulsando 🥁' : c >= 55 ? 'Animado 🎶' : c >= 40 ? 'Morno 😐' : 'Frio 🥶');

/** Linha da arquibancada para a tela ao vivo (determinística). */
export function standLine(s: GameState, f: Fixture, elapsed: number, diff: number, lastGoalMine: boolean | null): string {
  const p = planOf(s, f.id);
  const friends = p ? withText(s, p.withIds) : '';
  const r = createRng(hashSeed('md-arq', f.id, Math.floor(elapsed / 5)));
  if (lastGoalMine === true) return r.pick([`Você abraça ${friends ? friends.split(', ')[0] : 'um desconhecido do lado'} e pula a grade da cadeira!`, 'Gritou tanto que a voz falhou. Valeu cada segundo.', 'Copo de cerveja voando, todo mundo abraçado.']);
  if (lastGoalMine === false) return r.pick(['Silêncio no seu setor. Só se ouve a torcida deles.', 'Alguém atrás de você xinga o zagueiro. Você concorda.', 'Mãos na cabeça. Ainda dá tempo.']);
  if (diff < 0) return r.pick(['A arquibancada tenta empurrar o time: “vamos virar!”', 'Corneta liberada no setor.', 'Você não consegue mais sentar.']);
  if (diff > 0) return r.pick(['“Olé!” começa tímido no seu setor.', 'A torcida canta sem parar, o estádio treme.', 'Você já pensa na comemoração depois.']);
  return r.pick(['O setor canta o hino do clube a plenos pulmões.', 'Ambulante passa gritando “água, refri, cerveja!”.', `${friends ? friends.split(', ')[0] + ' comenta' : 'O senhor do lado comenta'} a escalação do técnico.`, 'Bandeiras tremulando, papel picado no ar.']);
}

// ---------- Execução (chamada pela simulação) ----------

function log(p: MatchDayPlan, t: number, emoji: string, title: string, text: string, tone?: MdLog['tone']) {
  p.log.push({ t, emoji, title, text, ...(tone ? { tone } : {}) });
}

function pay(s: GameState, p: MatchDayPlan, amount: number, cat: 'transporte' | 'futebol' | 'lazer', desc: string) {
  if (amount <= 0) return true;
  const okPay = chargeAny(s, amount, cat, desc);
  if (okPay) p.spent += amount;
  return okPay;
}

function eat(s: GameState, p: MatchDayPlan, f: Fixture, base: number, desc: string, emoji: string, satiety: number, health: number) {
  const v = payFood(s, venueOf(f).cityId, base, desc);
  if (v === null) return false;
  p.spent += v;
  recordMeal(s, 'lanche', desc, emoji, v, satiety, health, 1);
  return true;
}

function begin(s: GameState, kind: string, label: string, from: number, minutes: number) {
  startActivity(s, kind, label, minutes, true);
  s.activity!.start = from;
  s.activity!.until = from + Math.round(minutes) * MIN;
}

const activityFree = (s: GameState, t: number) => !s.activity || s.activity.until <= t;
const isMdActivity = (k?: string) => !!k && k.startsWith('md-');

function doRitual(s: GameState, p: MatchDayPlan, f: Fixture, t: number) {
  if (p.stage !== 'plano') return;
  p.stage = 'ritual';
  const md = ensureMatchDay(s);
  const n = s.needs;
  const opp = clubById(f.home === s.character.clubId ? f.away : f.home);
  const parts: string[] = [];
  if (p.rituals.includes('camisa') && p.shirtId) {
    const item = s.inventory.find((i) => i.id === p.shirtId);
    const luck = shirtLuck(s, p.shirtId);
    n.happiness = clamp(n.happiness + 2);
    s.fan.passion = clamp(s.fan.passion + 0.5);
    if (luck.tone === 'bad') n.stress = clamp(n.stress + 2);
    if (luck.tone === 'good') n.stress = clamp(n.stress - 2);
    parts.push(`Vestiu ${item?.name ?? 'a camisa'} (${luck.label})`);
  } else if (!shirtsOwned(s).length) parts.push('Sem camisa do time no armário… dá para comprar na loja');
  if (p.rituals.includes('cafe')) {
    const home = s.location.cityId === s.character.homeCityId;
    const pantry = home ? eatFromPantry(s, 'cafe') : { ok: false };
    if (pantry.ok) parts.push('Café reforçado em casa');
    else if (eat(s, p, f, 18, 'Café reforçado na padaria (dia de jogo)', '☕', 25, 0)) parts.push('Pão na chapa e pingado na padaria');
    n.energy = clamp(n.energy + 5);
  }
  if (p.rituals.includes('caminho')) {
    if (md.lastRoute === p.route) md.sameRoute += 1; else md.sameRoute = 1;
    n.stress = clamp(n.stress - 2);
    parts.push(md.sameRoute > 1 ? `Mesmo caminho pelo ${md.sameRoute}º jogo seguido` : 'Caminho de sempre definido');
  }
  md.lastRoute = p.route;
  if (p.rituals.includes('radio')) { s.fan.passion = clamp(s.fan.passion + 0.3); parts.push('Ouviu a escalação no rádio'); }
  if (p.rituals.includes('reza')) { n.stress = clamp(n.stress - 3); parts.push(`Fez uma promessa para vencer o ${opp.name}`); }
  const lg = legendBoost(s, p.shirtId, p.rituals);
  if (lg) parts.push(lg);
  log(p, t, '⏰', 'Acordou em dia de jogo', parts.join(' • ') || 'Sem ritual hoje. Só ansiedade.');
}

/** Sai para o estádio (ou para o encontro). */
function depart(s: GameState, p: MatchDayPlan, f: Fixture, t: number) {
  doRitual(s, p, f, t);
  const venue = venueOf(f);
  const r = R(s);
  const route = p.route === 'carro' && !s.car ? 'uber' : p.route;
  const urban = urbanCost(route, STADIUM_BASE_MIN);
  const tf = trafficFactor(s, f, route, 'ida');
  let minutes = Math.max(8, Math.round(urban.minutes * tf));
  let price = urban.price;
  let extra = '';
  if (route === 'carro') {
    const flanelinha = r.chance(0.5);
    price = flanelinha ? 30 : urban.price;
    extra = flanelinha ? ' Estacionou com o flanelinha (R$ 30).' : ` Estacionamento oficial (${brl(urban.price)}).`;
  }
  const cp = carpoolAdjust(s, f, route, price);
  price = cp.price; minutes += cp.extraMin; extra += cp.note;
  const radio = p.rituals.includes('radio') ? listenRadio(s, f, route, minutes, tf) : null;
  if (radio) extra += ` ${radio}.`;
  if (!pay(s, p, price, 'transporte', `${routeName(route)} até o ${venue.stadium}`)) extra += ' Sem dinheiro para o transporte: foi a pé.';
  s.counters[`md-urban:${f.id}`] = 1;
  const meet = meetsBefore(p);
  const traffic = tf > 1.45 ? `Trânsito pesado: ${minutes} min de caminho.` : tf > 1.15 ? `Trânsito chato, ${minutes} min.` : `Caminho tranquilo, ${minutes} min.`;
  const crowd = route === 'metro' || route === 'onibus-urbano' ? r.pick([' Vagão lotado de camisas do time.', ' Gente cantando no ônibus.', ' Todo mundo de camisa no ponto.']) : '';
  log(p, t, routeEmoji(route), meet ? `Saiu para o ${p.meetup === 'torcida' ? 'ponto da torcida' : p.meetup === 'bar' ? 'boteco' : 'churrasco'}` : 'Saiu para o estádio', `${routeName(route)}. ${traffic}${crowd}${extra}`, tf > 1.45 ? 'warn' : undefined);
  begin(s, 'md-caminho', meet ? 'A caminho do encontro' : `A caminho do ${venue.stadium}`, t, minutes);
  p.stage = 'caminho';
}

function startMeetup(s: GameState, p: MatchDayPlan, f: Fixture, t: number) {
  const gate = f.kickoff - p.gateMin * MIN;
  const walk = p.meetup === 'torcida' ? Math.round(baseRouteMin('a-pe') * 0.6) : 12;
  const until = gate - walk * MIN;
  const minutes = Math.round((until - t) / MIN);
  if (minutes < 15) return false;
  const m = MEETUPS.find((x) => x.id === p.meetup)!;
  const n = s.needs;
  const people = p.withIds.map((id) => s.people.find((x) => x.id === id)).filter(Boolean) as Person[];
  const ff = cityFoodFactor(venueOf(f).cityId);
  const beers = DRINK_COUNT[p.drinkLevel];
  const parts: string[] = [];
  if (p.meetup === 'bar') {
    if (venueOf(f).cityId === s.character.homeCityId) {
      // boteco do Seu Valdir: desconto de freguês, freguesia e fiado de verdade
      const bm = botecoMeetup(s, beers, p.withIds, t);
      eat(s, p, f, Math.round(bm.petisco), 'Petisco no boteco antes do jogo', '🍟', 30, -0.5);
      if (beers) pay(s, p, Math.round(beers * bm.beer), 'lazer', `${beers} chopps no esquenta`);
      parts.push(`${bm.note}: ${beers ? `${beers} chopps e porção de fritas` : 'refri e porção de fritas'}`);
    } else {
      eat(s, p, f, 38, 'Petisco no boteco antes do jogo', '🍟', 30, -0.5);
      if (beers) pay(s, p, Math.round(beers * 11 * ff), 'lazer', `${beers} cervejas no esquenta`);
      parts.push(beers ? `${beers} cervejas e porção de fritas` : 'Refri e porção de fritas');
    }
  } else if (p.meetup === 'churrasco') {
    if (pay(s, p, 45, 'lazer', 'Rateio do churrasco pré-jogo')) recordMeal(s, 'almoco', 'Churrasco pré-jogo', '🍖', 45, 45, -0.5, 3);
    parts.push('Picanha, linguiça e pagode no rádio');
  } else if (p.meetup === 'torcida') {
    const org = myOrg(s);
    pay(s, p, 20, 'futebol', `Concentração ${org?.short ?? 'da torcida'}`);
    const gain = addPresence(s, 8);
    for (const x of s.people) if (x.inTorcida && x.clubId === s.character.clubId) { x.affinity = clamp(x.affinity + 2); x.lastContact = t; }
    parts.push(`Bateria, bandeirão e camisa de ${org?.short ?? 'torcida'}${gain ? ` (+${gain} presença)` : ''}`);
  }
  p.drinks += beers;
  for (const x of people) { x.affinity = clamp(x.affinity + 4); x.lastContact = t; }
  n.happiness = clamp(n.happiness + 4);
  n.stress = clamp(n.stress - 4);
  if (people.length) parts.push(`com ${withText(s, p.withIds)}`);
  ensurePhone(s);
  addMoment(s, p.meetup === 'torcida' ? 'estadio' : 'social', `${m.name} antes de ${clubById(f.home).short} x ${clubById(f.away).short}`, venueOf(f).stadium, m.emoji, clubHue(s), 1);
  log(p, t, m.emoji, m.name, parts.join(' • '), 'good');
  begin(s, 'md-encontro', m.name, t, minutes);
  p.stage = 'encontro';
  return true;
}

function startQueue(s: GameState, p: MatchDayPlan, f: Fixture, t: number, walk: number) {
  const r = R(s);
  const gateMin = Math.round((f.kickoff - t) / MIN);
  let q = Math.round(queueEstimate(s, f, gateMin) * (0.75 + r.next() * 0.6));
  const notes: string[] = [];
  if (p.meetup === 'portao' && p.withIds.length) { notes.push(`Encontrou ${withText(s, p.withIds)} no portão`); for (const id of p.withIds) { const x = s.people.find((y) => y.id === id); if (x) { x.affinity = clamp(x.affinity + 2); x.lastContact = t; } } }
  if (p.food === 'espetinho' && eat(s, p, f, 15, 'Espetinho na porta do estádio', '🍢', 20, -0.5)) notes.push('Espetinho do ambulante na porta');
  if (activePlan(s) && f.home === s.character.clubId) notes.push('Entrada exclusiva do sócio');
  const ev = r.next();
  if (ev < 0.12) { q += 8; notes.push('A catraca travou e não leu o ingresso (+8 min)'); }
  else if (ev < 0.22) { q += 10; notes.push('A biometria facial não reconheceu: voltou para a fila (+10 min)'); }
  else if (ev < 0.4) notes.push('Revista rápida, segurança simpático');
  else if (ev < 0.5) notes.push('Ambulante oferecendo bandeira e cachecol');
  log(p, t, '🎫', 'Fila e revista', `${q} min de fila.${notes.length ? ' ' + notes.join(' • ') + '.' : ''}`, q > 25 ? 'warn' : undefined);
  begin(s, 'md-fila', 'Na fila do portão', t, walk + q);
  p.stage = 'fila';
}

function enterStand(s: GameState, p: MatchDayPlan, f: Fixture, t: number) {
  p.clima = climaOf(s, f);
  const before = Math.round((f.kickoff - t) / MIN);
  const ticket = s.tickets.find((x) => x.fixtureId === f.id);
  const where = ticket?.blockName ?? ticket?.sector ?? 'arquibancada';
  log(p, t, '🏟️', 'Entrou no estádio', `${before > 0 ? `${before} min antes do apito` : 'Em cima da hora'} • ${where} • Clima: ${climaLabel(p.clima)}`, 'good');
  p.stage = 'arquibancada';
  if (before > 0) begin(s, 'md-arquibancada', 'Na arquibancada, esperando o time', t, before);
}

/** Pós-jogo: pergunta como o torcedor quer terminar o dia. */
function postGame(s: GameState, p: MatchDayPlan, f: Fixture, t: number) {
  const my = s.character.clubId;
  const w = matchWinner(f);
  const res: 'V' | 'E' | 'D' = w === my ? 'V' : w === null ? 'E' : 'D';
  p.result = res;
  const entry = s.matchLog.find((e) => e.fixtureId === f.id);
  p.how = entry?.how ?? 'perdeu';
  const md = ensureMatchDay(s);
  if (p.shirtId && p.rituals.includes('camisa')) {
    const l = (md.shirts[p.shirtId] ??= { v: 0, e: 0, d: 0 });
    if (res === 'V') l.v += 1; else if (res === 'E') l.e += 1; else l.d += 1;
  }
  legendRecord(s, p.shirtId, p.rituals, res);
  const score = `${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short}`;
  p.stage = 'pos';
  if (p.how === 'estadio' || p.how === 'bar') {
    const hearts = res === 'V' ? 'Vitória! A arquibancada explode.' : res === 'D' ? 'Derrota. O estádio esvazia em silêncio.' : 'Empate. Sensação de que dava para mais.';
    log(p, t, res === 'V' ? '🎉' : res === 'D' ? '😞' : '😐', 'Apito final', `${score}. ${hearts}`, res === 'V' ? 'good' : res === 'D' ? 'bad' : undefined);
    const where = p.how === 'estadio' ? venueOf(f).stadium : 'bar';
    const opts = res === 'V'
      ? [{ label: '🍻 Comemorar no bar com a galera', action: 'md:comemorar', hint: '~2h30, volta tarde' }, { label: '🎶 Festa na saída com a torcida', action: 'md:festa', hint: '1h, de graça' }, { label: '🏠 Ir para casa feliz', action: 'md:casa', hint: 'Descansa' }]
      : res === 'D'
        ? [{ label: '🍺 Afogar as mágoas no bar', action: 'md:comemorar', hint: '~2h, pesa amanhã' }, { label: '👏 Ficar e cobrar o time', action: 'md:festa', hint: '30 min, +paixão' }, { label: '🏠 Ir direto para casa, calado', action: 'md:casa', hint: 'Sem gastar' }]
        : [{ label: '🍻 Resenha no bar', action: 'md:comemorar', hint: '~2h de resenha' }, { label: '🏠 Ir para casa', action: 'md:casa', hint: 'Descansa' }];
    s.pendingEvents.push({ id: `ev-md-${f.id}`, t, title: res === 'V' ? 'Vitória! E agora? 🎉' : res === 'D' ? 'Derrota… e agora? 😞' : 'Empate. E agora?', emoji: res === 'V' ? '🎉' : res === 'D' ? '😞' : '😐', body: `${score} no ${where}. Como você termina o dia de jogo?`, options: opts, data: { fixtureId: f.id } });
  } else {
    log(p, t, p.how === 'tv' ? '📺' : '📱', 'Fim de jogo', `${score}. ${p.how === 'tv' ? 'Você viu pela TV.' : p.how === 'radio' ? 'Você acompanhou pelo rádio/celular.' : 'Você não conseguiu acompanhar ao vivo.'}`, res === 'V' ? 'good' : res === 'D' ? 'bad' : undefined);
    p.stage = 'casa';
    p.homeAt = t;
  }
}

/** Resolve a escolha do pós-jogo (events.ts). Devolve null se a ação não é deste módulo. */
export function resolveMatchDayEvent(s: GameState, action: string, data: Record<string, string | number> | undefined, start: (kind: string, label: string, minutes: number) => void): string | null {
  if (!action.startsWith('md:')) return null;
  const p = data?.fixtureId ? planOf(s, String(data.fixtureId)) : undefined;
  const f = p ? fixtureOf(s, p.fixtureId) : undefined;
  if (!p || !f) return 'Ok.';
  const n = s.needs;
  const res = p.result ?? 'E';
  const people = p.withIds.map((id) => s.people.find((x) => x.id === id)).filter(Boolean) as Person[];
  const ff = cityFoodFactor(venueOf(f).cityId);
  const k = isClassic(f) ? 1.4 : 1;
  if (action === 'md:comemorar') {
    p.after = 'comemorar';
    const beers = Math.max(1, DRINK_COUNT[p.drinkLevel] - 1) + (res === 'V' ? 1 : 0);
    p.drinks += beers;
    pay(s, p, Math.round((beers * 11 + 25) * ff), 'lazer', res === 'V' ? 'Comemoração no bar' : 'Resenha no bar depois do jogo');
    recordMeal(s, 'jantar', 'Porção no bar pós-jogo', '🍟', 0, 20, -0.5, 1);
    for (const x of people) { x.affinity = clamp(x.affinity + 5); x.lastContact = s.now; }
    if (res === 'V') { n.happiness = clamp(n.happiness + 6 * k); n.stress = clamp(n.stress - 5); }
    else { n.stress = clamp(n.stress - 6); n.happiness = clamp(n.happiness + 2); }
    const mins = res === 'V' ? 150 : 120;
    log(p, s.now, '🍻', res === 'V' ? 'Comemoração no bar' : 'Resenha no bar', `${beers} cervejas${people.length ? ` com ${withText(s, p.withIds)}` : ' com quem estava por lá'}. ${res === 'V' ? 'Cantoria até fechar a conta.' : 'Discussão sobre a escalação até tarde.'}`, res === 'V' ? 'good' : undefined);
    ensurePhone(s);
    addMoment(s, 'resenha', res === 'V' ? 'Comemoração pós-jogo' : 'Resenha pós-jogo', 'Bar perto do estádio', '🍻', clubHue(s), 1);
    start('md-pos', res === 'V' ? 'Comemorando no bar' : 'Resenha no bar', mins);
    return res === 'V' ? 'Bora comemorar! 🍻' : 'Uma gelada para esquecer…';
  }
  if (action === 'md:festa') {
    p.after = 'festa';
    if (res === 'V') {
      n.happiness = clamp(n.happiness + 4 * k);
      s.fan.passion = clamp(s.fan.passion + 1);
      log(p, s.now, '🎶', 'Festa na saída', 'Uma hora cantando na rua com a torcida. A voz foi embora.', 'good');
      start('md-pos', 'Festa na saída do estádio', 60);
      return 'A rua virou arquibancada! 🎶';
    }
    s.fan.passion = clamp(s.fan.passion + 2);
    s.fan.reputation = clamp(s.fan.reputation + 1);
    n.stress = clamp(n.stress - 2);
    log(p, s.now, '👏', 'Cobrou o time no alambrado', 'Você ficou para cobrar os jogadores (sem confusão). Torcedor de verdade não abandona.', undefined);
    start('md-pos', 'Cobrando o time no alambrado', 30);
    return 'Recado dado. 👏';
  }
  // md:casa
  p.after = 'casa';
  if (res === 'D') n.stress = clamp(n.stress + 2);
  log(p, s.now, '🏠', 'Foi embora', res === 'V' ? 'Saiu sorrindo, cantando baixinho.' : res === 'D' ? 'Saiu calado, fone no ouvido.' : 'Saiu pensando no próximo jogo.');
  return 'Partiu casa.';
}

function startReturn(s: GameState, p: MatchDayPlan, f: Fixture, t: number) {
  const r = R(s);
  const venue = venueOf(f);
  const homeCity = s.character.homeCityId;
  const inHome = venue.cityId === homeCity;
  let route: UrbanMode = p.how === 'bar' ? (p.route === 'carro' ? 'uber' : p.route) : p.route === 'carro' && !s.car ? 'uber' : p.route;
  const h = hourOf(t);
  const notes: string[] = [];
  if (route === 'carro' && p.drinks >= 2) { route = 'uber'; notes.push('Bebeu: deixou o carro e voltou de app (busca amanhã)'); }
  if ((route === 'metro' || route === 'onibus-urbano') && h < 5) { notes.push(route === 'metro' ? 'O metrô já tinha fechado: voltou de app' : 'Perdeu o último ônibus: voltou de app'); route = 'uber'; }
  const urban = urbanCost(route, STADIUM_BASE_MIN);
  const exit = p.how === 'estadio' ? r.int(10, 30) : 0;
  const tf = trafficFactor(s, f, route, 'volta');
  let price = urban.price;
  if (route === 'uber' && p.how === 'estadio' && p.after !== 'comemorar') {
    const surge = Math.round((1.4 + r.next() * 1.1) * 10) / 10;
    price = Math.round(urban.price * surge);
    notes.push(`Preço dinâmico ${surge.toFixed(1).replace('.', ',')}x na saída`);
  }
  const nightNote = nightReturnRisk(s, f, route, p.withIds.length);
  if (nightNote) notes.push(nightNote);
  if (route === 'carro') { price = 0; notes.push('Saída do estacionamento demorou'); }
  if (route === 'metro' || route === 'onibus-urbano') notes.push(r.pick(['Plataforma lotada, todo mundo cantando', 'Ônibus cheio de torcedor', 'Esperou dois trens passarem cheios']));
  pay(s, p, price, 'transporte', `Volta do ${venue.stadium} (${routeName(route)})`);
  const minutes = exit + Math.round(urban.minutes * tf);
  log(p, t, routeEmoji(route), inHome ? 'Voltando para casa' : 'Voltando para a hospedagem', `${routeName(route)} • ${minutes} min${price ? ` • ${brl(price)}` : ''}.${notes.length ? ' ' + notes.join(' • ') + '.' : ''}`);
  begin(s, 'md-volta', inHome ? 'Voltando para casa' : 'Voltando para a hospedagem', t, minutes);
  p.stage = 'volta';
}

/** Dia seguinte: ressaca, humor, trabalho e zoeira. */
function aftermath(s: GameState, p: MatchDayPlan, f: Fixture, t: number) {
  const n = s.needs;
  const r = R(s);
  const res = p.result ?? 'E';
  const k = (isClassic(f) ? 1.4 : 1) * (isFinal(f) ? 1.6 : 1) * (s.character.personality === 'fanatico' ? 1.3 : s.character.personality === 'racional' ? 0.7 : 1);
  const lateHome = p.homeAt ? Math.max(0, (p.homeAt - (startOfDay(f.kickoff) + DAY)) / HOUR) : 0;
  const hang = p.drinks + Math.round(lateHome);
  const parts: string[] = [];
  let mood = res === 'V' ? 'Euforia' : res === 'D' ? 'Luto' : 'Normal';
  if (res === 'V') { n.happiness = clamp(n.happiness + 4 * k); n.stress = clamp(n.stress - 3); parts.push('Acordou sorrindo e já foi rever os gols'); }
  else if (res === 'D') { n.happiness = clamp(n.happiness - 4 * k); n.stress = clamp(n.stress + 3 * k); parts.push('Nem quis abrir as notícias do jogo'); }
  if (hang >= 4) {
    mood = hang >= 7 ? 'Ressaca brava' : 'Ressaca';
    n.energy = clamp(n.energy - 10 - hang * 2);
    n.health = clamp(n.health - (hang >= 7 ? 6 : 3));
    n.happiness = clamp(n.happiness - 2);
    parts.push(hang >= 7 ? 'Cabeça explodindo, boca seca: ressaca brava' : 'Ressaquinha e corpo moído');
  }
  if (p.how === 'estadio' && (p.clima ?? 0) >= 70 && r.chance(0.55)) parts.push('Acordou rouco de tanto cantar');
  // trabalho
  const j = s.job;
  const sh = j ? shiftOn(j, startOfDay(t)) : null;
  if (j && sh && sh[1] > t) {
    const perf = (res === 'V' ? 1 : res === 'D' ? -1 : 0) - (hang >= 4 ? 2 : 0);
    j.performance = clamp(j.performance + perf);
    if (hang >= 7 && sh[0] - t < 2 * HOUR && activityFree(s, t)) {
      begin(s, 'md-ressaca', 'Curando a ressaca', t, 90);
      s.activity!.timed = undefined;
      parts.push('Perdeu a hora: vai chegar atrasado no serviço');
    }
    parts.push(res === 'V' ? 'No trabalho, chegou zoando os colegas rivais' : res === 'D' ? 'No trabalho, aguentou a zoeira calado' : 'No trabalho, o assunto foi a arbitragem');
  } else if (hang >= 7 && activityFree(s, t)) {
    begin(s, 'md-ressaca', 'Curando a ressaca', t, 120);
    s.activity!.timed = undefined;
  }
  // zoeira de um rival no celular
  const rival = s.people.filter((x) => x.clubId !== s.character.clubId && x.clubId && (x.role === 'amigo' || x.role === 'colega' || x.role === 'rival' || x.role === 'primo' || x.role === 'tio'));
  if (rival.length && p.how !== 'perdeu' && res !== 'E') {
    const who = r.pick(rival);
    ensurePhone(s);
    const chat = chatForPerson(s, who.id);
    const opp = clubById(f.home === s.character.clubId ? f.away : f.home).short;
    pushMsg(s, chat, who.id, res === 'D' ? r.pick([`E aí, dormiu bem depois daquela? 😂`, `Não vou nem falar nada… só 🤡`, `Vi que perderam pro ${opp}. Força aí, campeão 😂`]) : r.pick([`Tá, tá… ontem foi de vocês. Não precisa mandar figurinha.`, `Sorte, só sorte. Quero ver no próximo.`, `Parabéns aí pelo jogo de ontem (doeu escrever isso).`]));
    parts.push(`${shortName(who)} mandou mensagem de zoeira`);
  }
  log(p, t, hang >= 4 ? '🤕' : res === 'V' ? '😁' : res === 'D' ? '😔' : '🙂', 'Dia seguinte', parts.join(' • ') || 'Vida que segue.', hang >= 4 || res === 'D' ? 'bad' : res === 'V' ? 'good' : undefined);
  finish(s, p, f, mood);
}

function finish(s: GameState, p: MatchDayPlan, f: Fixture, mood: string) {
  const md = ensureMatchDay(s);
  p.stage = 'fim';
  const score = f.played ? `${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short}` : `${clubById(f.home).short} x ${clubById(f.away).short}`;
  md.diaries.unshift({ fixtureId: f.id, t: f.kickoff, label: `${clubById(f.home).name} x ${clubById(f.away).name}`, score, how: p.how ?? 'perdeu', result: p.result, clima: p.clima, drinks: p.drinks, spent: Math.round(p.spent), mood, log: p.log.slice(0, 30) });
  md.diaries = md.diaries.slice(0, 20);
  md.plans = md.plans.filter((x) => x !== p);
  if (p.how === 'estadio') {
    const full = p.log.length >= 6;
    if (full) recordMemory(s, {
      key: 'dia-de-jogo-completo', category: 'estadio', art: '🗓️', hue: clubHue(s), place: venueOf(f).stadium,
      title: 'Um dia de jogo completo', desc: `Do ritual de manhã à volta para casa: ${score}. ${p.withIds.length ? `Com ${withText(s, p.withIds)}.` : ''}`.trim(),
      details: [{ label: 'Partida', value: score }, { label: 'Clima', value: climaLabel(p.clima ?? 50) }, { label: 'Gasto no dia', value: brl(p.spent) }, { label: 'Dia seguinte', value: mood }],
    });
    if (p.result === 'V' && p.drinks >= 7) recordMemory(s, { key: 'ressaca-de-vitoria', category: 'estadio', art: '🍻', hue: clubHue(s), place: venueOf(f).stadium, title: 'A ressaca mais feliz da vida', desc: `Comemorou ${score} até tarde. A cabeça doeu, o coração não.`, details: [{ label: 'Partida', value: score }] });
  }
}

/** Passo da simulação: cria planos e avança as etapas do dia de jogo. */
export function matchDayStep(s: GameState, t0: number, t1: number) {
  const md = ensureMatchDay(s);
  const my = s.character.clubId;
  // plano automático para jogos com ingresso nas próximas 30h
  for (const tk of s.tickets) {
    if (tk.status !== 'valido') continue;
    const f = fixtureOf(s, tk.fixtureId);
    if (!f || f.played || (f.home !== my && f.away !== my) || f.kickoff - t1 > 30 * HOUR || planOf(s, f.id)) continue;
    md.plans.push(defaultPlan(s, f));
    if (f.kickoff - t1 > 6 * HOUR) notify(s, 'Dia de jogo chegando 🗓️', `${clubById(f.home).short} x ${clubById(f.away).short} às ${fmtTime(f.kickoff)}. Monte o plano do dia no card Próximo Jogo (camisa, encontro, transporte).`, 'jogo');
  }
  for (const p of [...md.plans]) {
    const f = fixtureOf(s, p.fixtureId);
    if (!f) { md.plans = md.plans.filter((x) => x !== p); continue; }
    runPlan(s, p, f, t0, t1);
  }
}

function runPlan(s: GameState, p: MatchDayPlan, f: Fixture, t0: number, t1: number) {
  const venue = venueOf(f);
  const day = startOfDay(f.kickoff);
  // jogo esquecido há muito tempo: encerra
  if (f.played && t1 - f.kickoff > 40 * HOUR && p.stage !== 'fim') { finish(s, p, f, p.result === 'V' ? 'Euforia' : p.result === 'D' ? 'Luto' : 'Normal'); return; }
  const ticket = s.tickets.find((x) => x.fixtureId === f.id);
  if (p.watch === 'estadio' && (!ticket || ticket.status === 'perdido') && !f.played && p.stage !== 'pos') {
    if (ticket?.status === 'perdido' && !p.log.some((l) => l.title === 'Ficou de fora')) log(p, t1, '😭', 'Ficou de fora', 'Não deu tempo de entrar: o ingresso foi perdido.', 'bad');
  }
  const st = statusAt(s, t1);
  // ritual ao acordar
  if (p.stage === 'plano' && t1 >= day + 6 * HOUR && t1 < f.kickoff && st.status !== 'sono' && !s.location.transit) doRitual(s, p, f, t1);
  const inCity = s.location.cityId === venue.cityId && !s.location.transit;
  if (p.watch === 'estadio' && !f.played && ticket?.status === 'valido') {
    const gate = f.kickoff - p.gateMin * MIN;
    const leaveAt = meetsBefore(p) ? f.kickoff - p.meetMin * MIN - baseRouteMin(p.route) * MIN : gate - baseRouteMin(p.route) * MIN;
    if ((p.stage === 'plano' || p.stage === 'ritual') && t1 >= leaveAt && t1 < f.kickoff) {
      if (!inCity) return;
      if (st.status === 'trabalho' || (s.activity && s.activity.until > t1 && !isMdActivity(s.activity.kind) && s.activity.kind !== 'sono')) {
        if (!p.waitedWork) { p.waitedWork = true; log(p, t1, st.status === 'trabalho' ? '💼' : '⏳', st.status === 'trabalho' ? 'Preso no trabalho' : 'Ainda ocupado', st.status === 'trabalho' ? 'O expediente ainda não acabou. Vai sair direto do serviço.' : `${s.activity?.label ?? 'Outro compromisso'} ainda não terminou.`, 'warn'); }
        return;
      }
      depart(s, p, f, Math.max(t0, leaveAt));
      return;
    }
    const ended = activityFree(s, t1);
    if (p.stage === 'caminho' && ended) {
      const at = s.activity?.until ?? t1;
      if (meetsBefore(p) && startMeetup(s, p, f, at)) return;
      startQueue(s, p, f, at, meetsBefore(p) ? (p.meetup === 'torcida' ? Math.round(baseRouteMin('a-pe') * 0.6) : 12) : 0);
      return;
    }
    if (p.stage === 'encontro' && ended) {
      const at = s.activity?.until ?? t1;
      if (p.meetup === 'torcida') log(p, at, '🥁', 'Caminhada com a torcida', 'Ruas tomadas, sinalizador de fumaça colorida e bateria até o portão.', 'good');
      startQueue(s, p, f, at, p.meetup === 'torcida' ? Math.round(baseRouteMin('a-pe') * 0.6) : 12);
      return;
    }
    if (p.stage === 'fila' && ended) { enterStand(s, p, f, s.activity?.until ?? t1); return; }
  }
  // bar com os amigos (sem ingresso)
  if (p.watch === 'bar' && !f.played && (p.stage === 'plano' || p.stage === 'ritual') && t1 >= f.kickoff - 40 * MIN && t1 < f.kickoff) {
    const homeCity = s.location.cityId === s.character.homeCityId && !s.location.transit;
    if (homeCity && st.status !== 'trabalho') {
      doRitual(s, p, f, t1);
      const ff = cityFoodFactor(s.location.cityId);
      const beers = DRINK_COUNT[p.drinkLevel];
      const bar = barPicked(s, f.id);
      pay(s, p, Math.round((beers * 11 + 45) * ff * barPriceFactor(s, f.id)), 'lazer', `Jogo no ${bar.name}`);
      recordMeal(s, 'lanche', 'Petiscos no bar (jogo)', '🍻', 0, 30, -0.5, 2);
      p.drinks += beers;
      for (const id of p.withIds) { const x = s.people.find((y) => y.id === id); if (x) { x.affinity = clamp(x.affinity + 5); x.lastContact = t1; } }
      s.needs.happiness = clamp(s.needs.happiness + 3);
      log(p, t1, bar.emoji, `Chegou no ${bar.name}`, `${withText(s, p.withIds) ? `Mesa com ${withText(s, p.withIds)}` : 'Mesa em frente ao telão'} • ${beers ? `${beers} cervejas` : 'só refri'} e petiscos.`, 'good');
      begin(s, 'bar-jogo', 'Jogo no bar com os amigos', t1, 40 + 130);
      s.activity!.timed = undefined;
      p.stage = 'encontro';
    }
  }
  // apito inicial: marca como foi
  if (f.live && !f.played && (p.stage === 'arquibancada' || p.stage === 'caminho' || p.stage === 'fila' || p.stage === 'encontro' || p.stage === 'plano' || p.stage === 'ritual') && t1 >= f.kickoff) {
    const e = s.matchLog.find((x) => x.fixtureId === f.id);
    if (e) {
      p.how = e.how;
      if (e.how === 'estadio' && p.stage !== 'arquibancada') { p.clima = climaOf(s, f); log(p, f.kickoff, '🏃', 'Entrou com a bola rolando', `Chegou atrasado, mas a tempo de ver o jogo. Clima: ${climaLabel(p.clima)}.`, 'warn'); }
      else if (e.how === 'estadio') log(p, f.kickoff, '⚽', 'Bola rolando', `Hino cantado${s.torcida?.mosaics.includes(f.id) ? ', mosaico erguido' : ''} e papel picado. Clima: ${climaLabel(p.clima ?? climaOf(s, f))}.`);
      else if (p.watch === 'estadio') log(p, f.kickoff, '📻', 'Fora do estádio', 'Não deu para entrar: acompanhou de onde estava.', 'bad');
      else if (e.how === 'tv') log(p, f.kickoff, '📺', 'Jogo na TV', `Sofá, controle na mão e ${f.broadcast[0] ?? 'a transmissão'}.`);
      p.stage = 'jogo';
    }
  }
  // lanche no intervalo
  if (p.stage === 'jogo' && p.how === 'estadio' && p.food === 'lanche' && !p.log.some((l) => l.title === 'Lanche no intervalo')) {
    const ht = f.kickoff + 50 * MIN;
    if (ht > t0 && ht <= t1 && eat(s, p, f, 32, 'Lanche no intervalo (estádio)', '🌭', 25, -0.5)) log(p, ht, '🌭', 'Lanche no intervalo', 'Fila no bar do estádio, cachorro-quente e refri a preço de ouro.');
  }
  // apito final
  if (f.played && (p.stage === 'jogo' || p.stage === 'arquibancada' || p.stage === 'plano' || p.stage === 'ritual' || p.stage === 'caminho' || p.stage === 'fila' || p.stage === 'encontro')) {
    if (p.how === 'estadio' && p.clima) { s.needs.happiness = clamp(s.needs.happiness + (p.clima - 50) / 20); }
    postGame(s, p, f, Math.min(t1, f.kickoff + 115 * MIN));
    return;
  }
  // pós-jogo: escolha descartada sem resposta vale como "ir para casa"
  if (p.stage === 'pos' && !p.after && !s.pendingEvents.some((e) => e.id === `ev-md-${f.id}`)) p.after = 'casa';
  // pós-jogo: depois da escolha, a volta
  if (p.stage === 'pos' && p.after && !s.pendingEvents.some((e) => e.id === `ev-md-${f.id}`)) {
    const busy = s.activity && s.activity.until > t1 && (s.activity.kind === 'md-pos' || s.activity.kind === 'bar-jogo');
    if (!busy) {
      const at = s.activity && s.activity.until <= t1 && s.activity.until > t0 ? s.activity.until : t1;
      if (s.activity?.kind === 'estadio') s.activity = null;
      startReturn(s, p, f, at);
    }
    return;
  }
  if (p.stage === 'volta' && activityFree(s, t1)) {
    const at = s.activity?.until ?? t1;
    p.homeAt = at;
    p.stage = 'casa';
    const late = hourOf(at) < 5;
    log(p, at, '🛏️', venue.cityId === s.character.homeCityId ? 'Chegou em casa' : 'Chegou na hospedagem', `${fmtTime(at)}.${late ? ' Madrugada alta: amanhã vai ser puxado.' : ' Banho e cama.'}`, late ? 'warn' : undefined);
    return;
  }
  // dia seguinte: ao acordar
  if (p.stage === 'casa') {
    const next = day + DAY;
    const wake = Math.max(next + 6 * HOUR, (p.homeAt ?? 0) + 5 * HOUR);
    const st2 = statusAt(s, t1);
    if (t1 >= wake && (st2.status !== 'sono' || t1 >= next + 11 * HOUR) && !s.location.transit) aftermath(s, p, f, t1);
  }
}

// ---------- Narração (janelinha "Agora") ----------

const MD_LINES: Record<string, string[]> = {
  'md-caminho': ['Cada vez mais camisas do time pelo caminho.', 'Ambulantes vendendo bandeira na esquina.', 'Buzinaço de torcedores no trânsito.', 'Você confere o ingresso no celular pela décima vez.'],
  'md-encontro': ['Brinde ao time! Alguém já arrisca o placar.', 'A resenha esquenta: quem entra no lugar do lateral?', 'Bateria tocando, bandeiras subindo.', 'Mais um chega com a camisa retrô.'],
  'md-fila': ['A fila anda devagar. O cheiro de espetinho domina.', 'Revista: braços abertos, ingresso na mão.', 'Do lado de fora já dá para ouvir a torcida.', 'Catraca liberada… quase lá.'],
  'md-arquibancada': ['O time entra para o aquecimento: aplausos.', 'O telão mostra a escalação, a torcida grita cada nome.', 'Bandeirões passando por cima das cabeças.', 'Você acha seu lugar e guarda o do amigo.'],
  'md-pos': ['Mais uma rodada! Ninguém quer ir embora.', 'Cantoria na mesa do bar.', 'Os lances do jogo revistos no celular.', 'A conta chegando… e o garçom torce pelo rival.'],
  'md-volta': ['Multidão saindo devagar pelos portões.', 'Ainda dá para ouvir gente cantando na rua.', 'Você revê os gols no celular no caminho.', 'Cansaço batendo, mas valeu o dia.'],
  'md-ressaca': ['Água, remédio e óculos escuros.', 'Promessa: nunca mais (até o próximo jogo).', 'Cabeça latejando a cada notificação.'],
};
const MD_EMOJI: Record<string, string> = { 'md-caminho': '🚶', 'md-encontro': '🍻', 'md-fila': '🎫', 'md-arquibancada': '🏟️', 'md-pos': '🎉', 'md-volta': '🏠', 'md-ressaca': '🤕' };

export function matchDayNow(s: GameState): NowInfo | null {
  const a = s.activity;
  if (!a || !isMdActivity(a.kind) || a.until <= s.now) return null;
  const list = MD_LINES[a.kind] ?? ['Dia de jogo!'];
  const r = createRng(hashSeed('md-narr', a.kind, Math.floor(s.now / (15 * MIN))));
  const p = (s.matchDay?.plans ?? []).find((x) => x.stage !== 'plano' && x.stage !== 'fim');
  const f = p ? fixtureOf(s, p.fixtureId) : undefined;
  return {
    kind: a.kind, emoji: MD_EMOJI[a.kind] ?? '⚽', title: a.label,
    place: f ? `Dia de jogo • ${clubById(f.home).short} x ${clubById(f.away).short} • ${cityById(venueOf(f).cityId).name}` : 'Dia de jogo',
    start: a.start, end: a.until, line: list[Math.floor(r.next() * list.length)], tone: a.kind === 'md-ressaca' ? 'alert' : a.kind === 'md-pos' || a.kind === 'md-encontro' ? 'social' : 'match', skippable: true,
  };
}

/** Progresso do caminho para o mini-mapa (0 a 1) e pontos. */
export function routeProgress(s: GameState, p: MatchDayPlan, f: Fixture) {
  const pts: { key: string; emoji: string; label: string }[] = [{ key: 'casa', emoji: '🏠', label: s.location.cityId === s.character.homeCityId ? 'Casa' : 'Hospedagem' }];
  if (meetsBefore(p)) pts.push({ key: 'encontro', emoji: MEETUPS.find((m) => m.id === p.meetup)!.emoji, label: MEETUPS.find((m) => m.id === p.meetup)!.name.split(' ')[0] });
  pts.push({ key: 'portao', emoji: '🎫', label: 'Portão' }, { key: 'estadio', emoji: '🏟️', label: venueOf(f).stadium });
  const a = s.activity;
  const frac = a && a.until > a.start ? clamp((s.now - a.start) / (a.until - a.start), 0, 1) : 0;
  const seg = (i: number) => i / (pts.length - 1);
  const n = pts.length - 1;
  let pos = 0;
  if (p.stage === 'caminho') pos = seg(0) + frac / n;
  else if (p.stage === 'encontro') pos = seg(1);
  else if (p.stage === 'fila') pos = seg(n - 1) + frac / n;
  else if (p.stage === 'arquibancada' || p.stage === 'jogo' || p.stage === 'pos') pos = 1;
  else if (p.stage === 'volta') pos = 1 - frac;
  else if (p.stage === 'casa' || p.stage === 'fim') pos = 0;
  if (p.stage === 'encontro' && !meetsBefore(p)) pos = seg(n - 1);
  return { pts, pos, moving: p.stage === 'caminho' || p.stage === 'fila' || p.stage === 'volta' };
}

export const isMatchDayActivity = isMdActivity;
export const MD_TODAY = (s: GameState) => { const f = matchDayFixture(s); return !!f && dayKey(f.kickoff) === dayKey(s.now); };
