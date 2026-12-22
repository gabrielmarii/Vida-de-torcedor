// Caravana jogável: você escolhe seu lugar no ônibus, puxa o canto no ritmo, decide os
// imprevistos da estrada e chega ao estádio com a galera pegando fogo (ou murcha).
// Vale para a sua caravana (engine/caravan.ts, usa c.clima) e para as que você pega de
// passageiro (engine/fanTrip.ts). O que acontece aqui tem consequência: atraso real na
// chegada, clima da arquibancada, voz e energia no jogo, amizades, bolão do ônibus e
// favores que voltam em outra viagem. Sem violência.

import { cityById } from '../data/cities';
import { clubById } from '../data/clubs';
import { unlock } from './achievements';
import { caravanById } from './caravan';
import { weatherOf } from './climate';
import { pushEvent } from './events';
import { charge, earn } from './finance';
import { isClassic, matchWinner } from './league';
import { clubHue, recordMemory } from './memories';
import { shortName } from './people';
import { SONGS, peekPreAfter, requestSong } from './preAfter';
import { nextRoadStop } from './roadStops';
import { DAY, MIN, fmtTime, hourOf } from './time';
import { addPresence, torcidaActive } from './torcida';
import type { EventOption, Fixture, GameState, Person, TravelBooking } from './types';
import { R, brl, clamp, notify } from './util';
import { venueOf } from './world';

export interface Res { ok: boolean; msg: string }
const fail = (msg: string): Res => ({ ok: false, msg });

// ---------- Estado ----------

export type SeatRole = 'fundao' | 'copiloto' | 'galera';
export const ROLES: Record<SeatRole, { name: string; emoji: string; hint: string }> = {
  fundao: { name: 'Fundão, com a bateria', emoji: '🥁', hint: 'A cantoria rende mais, mas cansa' },
  copiloto: { name: 'Na frente, ao lado do motorista', emoji: '🧭', hint: 'Os atrasos da estrada diminuem' },
  galera: { name: 'No meio, com a galera', emoji: '🤝', hint: 'As amizades crescem mais' },
};

export interface RoadEntry { t: number; emoji: string; text: string; tone: 'bom' | 'ruim' | 'neutro' }
export interface RoadTrip {
  bookingId: string;
  fixtureId?: string;
  back: boolean;
  /** clima da galera quando você é passageiro (na sua caravana vale c.clima) */
  vibe: number;
  beats: number;
  role?: SeatRole;
  /** música que o corredor está pedindo */
  ask: string;
  sung: string[];
  best: number;
  talked: string[];
  banner?: boolean;
  seen: string[];
  log: RoadEntry[];
}
export interface RoadArrival { vibe: number; banner: boolean; songs: number; at: number }
export interface RoadPool { fixtureId: string; guess: Outcome; stake: number; players: number }
export type Outcome = 'V' | 'E' | 'D';

export interface RoadState {
  trips: RoadTrip[];
  /** última vez que cada cena apareceu */
  last: Record<string, number>;
  arrivals: Record<string, RoadArrival>;
  pool?: RoadPool;
  /** caravanas que você socorreu e que ainda te devem uma */
  favors: number;
  /** caravanas que você deixou na mão */
  snubs: number;
  songs: number;
  helped: number;
}

export function ensureRoad(s: GameState): RoadState {
  if (!s.caravanRoad) s.caravanRoad = { trips: [], last: {}, arrivals: {}, favors: 0, snubs: 0, songs: 0, helped: 0 };
  return s.caravanRoad;
}

export const isCaravanRide = (b?: TravelBooking): b is TravelBooking => b?.option.mode === 'caravana';
export const isBackLeg = (b: TravelBooking) => b.option.id.endsWith('-volta');
export const roadTripOf = (s: GameState, bookingId: string) => s.caravanRoad?.trips.find((t) => t.bookingId === bookingId);
/** Reserva da caravana em que você está agora. */
export function rideNow(s: GameState): TravelBooking | undefined {
  const b = s.location.transit ? s.bookings.find((x) => x.id === s.location.transit) : undefined;
  return isCaravanRide(b) && b.status === 'em-andamento' ? b : undefined;
}

export function rideFixture(s: GameState, b: TravelBooking): Fixture | undefined {
  const own = b.option.caravanId ? caravanById(s, b.option.caravanId)?.fixtureId : undefined;
  const id = own ?? b.tripTag ?? s.bookings.find((x) => x.option.id === b.option.id.replace('-volta', '-ida'))?.tripTag;
  return id ? s.league.fixtures.find((f) => f.id === id) : undefined;
}

const outcome = (s: GameState, f?: Fixture): Outcome | null => {
  if (!f?.played) return null;
  const w = matchWinner(f);
  return w === null ? 'E' : w === s.character.clubId ? 'V' : 'D';
};

export function vibeOf(s: GameState, b: TravelBooking): number {
  const c = b.option.caravanId ? caravanById(s, b.option.caravanId) : undefined;
  return Math.round(c?.clima ?? roadTripOf(s, b.id)?.vibe ?? 55);
}
export const vibeLabel = (v: number) => (v >= 80 ? 'Pegando fogo' : v >= 60 ? 'Animada' : v >= 40 ? 'Morna' : v >= 20 ? 'Murcha' : 'Azeda');

/** Gente conhecida no ônibus (convidados, acompanhantes e amigos na sua lista de passageiros). */
export function aboard(s: GameState, b: TravelBooking): Person[] {
  const c = b.option.caravanId ? caravanById(s, b.option.caravanId) : undefined;
  const ids = new Set([...b.companions, ...(c?.riders.map((r) => r.personId) ?? [])]);
  return s.people.filter((p) => ids.has(p.id));
}
export function headcount(s: GameState, b: TravelBooking): number {
  const c = b.option.caravanId ? caravanById(s, b.option.caravanId) : undefined;
  return c ? c.riders.length + 1 : b.option.seatsTaken.length + b.passengers;
}

/** Folga entre a chegada prevista e a bola rolando (minutos). */
export function kickoffSlack(s: GameState, b: TravelBooking): number | null {
  const f = rideFixture(s, b);
  if (!f || f.played || isBackLeg(b)) return null;
  return Math.round((f.kickoff - b.actualArrive) / MIN) - b.option.transferMin;
}

function openTrip(s: GameState, b: TravelBooking): RoadTrip {
  const cur = roadTripOf(s, b.id);
  if (cur) return cur;
  const road = ensureRoad(s);
  const back = isBackLeg(b);
  const f = rideFixture(s, b);
  const res = back ? outcome(s, f) : null;
  const go = back ? road.trips.find((t) => !t.back && !!f && t.fixtureId === f.id) : undefined;
  const t: RoadTrip = {
    bookingId: b.id, fixtureId: f?.id, back, vibe: back ? (res === 'V' ? 82 : res === 'D' ? 32 : 52) : 55,
    beats: 0, role: go?.role, ask: R(s).pick(SONGS).id, sung: [], best: 0, talked: [], seen: [], log: [],
  };
  if (back && b.option.caravanId && res && res !== 'E') {
    const c = caravanById(s, b.option.caravanId);
    if (c) c.clima = clamp(c.clima + (res === 'V' ? 8 : -8));
  }
  road.trips.unshift(t);
  if (road.trips.length > 6) road.trips.length = 6;
  return t;
}

// ---------- Efeitos ----------

interface Ctx {
  s: GameState; b: TravelBooking; t: RoadTrip; f?: Fixture;
  frac: number; night: boolean; raining: boolean; own: boolean; classic: boolean;
  res: Outcome | null; buddy?: Person;
}

function ctxOf(s: GameState, b: TravelBooking): Ctx {
  const t = openTrip(s, b);
  const f = rideFixture(s, b);
  const dur = Math.max(1, b.actualArrive - b.actualDepart);
  const frac = Math.min(1, Math.max(0, (s.now - b.actualDepart) / dur));
  const h = hourOf(s.now);
  const people = aboard(s, b);
  return {
    s, b, t, f, frac, night: h >= 22 || h < 5, raining: weatherOf(frac < 0.5 ? b.option.fromCity : b.option.toCity, s.now).raining,
    own: !!b.option.caravanId, classic: !!f && isClassic(f), res: t.back ? outcome(s, f) : null,
    buddy: people.length ? people[t.beats % people.length] : undefined,
  };
}

function vibe(c: Ctx, d: number) {
  const own = c.b.option.caravanId ? caravanById(c.s, c.b.option.caravanId) : undefined;
  if (own) own.clima = clamp(own.clima + d);
  else c.t.vibe = clamp(c.t.vibe + d);
}
/** Muda a chegada de verdade; o copiloto reduz os atrasos. Devolve os minutos aplicados. */
function delay(c: Ctx, min: number): number {
  if (c.b.status !== 'em-andamento') return 0;
  let m = min > 0 && c.t.role === 'copiloto' ? Math.round(min * 0.6) : min;
  if (m < 0) m = -Math.max(0, Math.min(-m, Math.floor((c.b.actualArrive - c.s.now) / MIN) - 10));
  c.b.actualArrive += m * MIN;
  c.b.delayMin = Math.max(0, c.b.delayMin + m);
  if (m > 0) c.b.incidents.push(`Estrada: +${m} min`);
  return m;
}
function bond(c: Ctx, d: number) {
  const k = c.t.role === 'galera' ? 1.6 : 1;
  for (const p of aboard(c.s, c.b)) p.affinity = clamp(p.affinity + Math.round(d * k));
}
function feel(c: Ctx, joy: number, stress = 0, energy = 0) {
  const n = c.s.needs;
  n.happiness = clamp(n.happiness + joy);
  n.stress = clamp(n.stress + stress);
  n.energy = clamp(n.energy + energy);
}
function rep(c: Ctx, d: number) {
  c.s.fan.reputation = clamp(c.s.fan.reputation + d);
  if (c.own && c.s.caravanOrg) c.s.caravanOrg.rep = clamp(c.s.caravanOrg.rep + d);
}
function note(c: Ctx, emoji: string, text: string, tone: RoadEntry['tone'] = 'neutro') {
  c.t.log.unshift({ t: c.s.now, emoji, text, tone });
  if (c.t.log.length > 12) c.t.log.length = 12;
}
const pay = (c: Ctx, v: number, desc: string) => charge(c.s, v, 'viagens', desc).ok;
const mins = (m: number) => (m > 0 ? `+${m} min` : m < 0 ? `${m} min` : 'sem atraso');

// ---------- Cenas da estrada ----------

interface Choice { id: string; label: string; hint?: string; when?: (c: Ctx) => boolean; run: (c: Ctx) => string }
interface Scene {
  id: string; emoji: string; title: string; weight: number;
  when: (c: Ctx) => boolean;
  body: (c: Ctx) => string;
  choices: Choice[];
}

const go = (c: Ctx) => !c.t.back;
const club = (c: Ctx) => clubById(c.s.character.clubId);
const POOL_STAKE = 10;
const HELP_COST = 60;
const FIX_COST = 90;
const PAINT_COST = 30;

export const SCENES: Scene[] = [
  {
    id: 'blitz', emoji: '🚓', title: 'Blitz na rodovia', weight: 3, when: () => true,
    body: () => 'A polícia rodoviária manda encostar. Querem ver a lista de passageiros e dar uma olhada no bagageiro.',
    choices: [
      { id: 'lista', label: 'Entregar a lista e ajudar', hint: 'Poucos minutos, sem dor de cabeça', run: (c) => { const m = delay(c, 10); rep(c, 1); note(c, '🚓', 'Blitz resolvida com a lista na mão.', 'bom'); return `Tudo certo em minutos (${mins(m)}). O policial ainda desejou boa sorte.`; } },
      { id: 'piada', label: 'Quebrar o gelo com uma piada', hint: 'Ou libera na hora, ou demora', run: (c) => {
        if (R(c.s).chance(0.5)) { vibe(c, 7); note(c, '😂', 'A piada na blitz funcionou.', 'bom'); return 'O guarda riu e liberou na hora. O ônibus inteiro aplaudiu.'; }
        const m = delay(c, 35); vibe(c, -4); note(c, '🚓', 'Piada na hora errada: revista completa.', 'ruim'); return `Ele não achou graça. Revista mala por mala (${mins(m)}).`;
      } },
      { id: 'calado', label: 'Ficar quieto no banco', hint: 'Demora o normal', run: (c) => { const m = delay(c, 20); note(c, '🚓', 'Blitz demorada.'); return `Conferiram tudo com calma (${mins(m)}).`; } },
    ],
  },
  {
    id: 'chuva', emoji: '🌧️', title: 'Chuva forte na pista', weight: 9, when: (c) => c.raining,
    body: () => 'A chuva fechou a visão e o motorista reduziu. Ele pergunta o que a galera prefere.',
    choices: [
      { id: 'devagar', label: 'Seguir devagar e com calma', hint: 'Atraso médio, seguro', run: (c) => { const m = delay(c, 20); note(c, '🌧️', 'Seguiu devagar na chuva.'); return `Devagar e sempre (${mins(m)}). Todo mundo inteiro.`; } },
      { id: 'parar', label: 'Esperar no próximo posto', hint: 'Atraso maior, vira resenha', run: (c) => { const m = delay(c, 35); vibe(c, 6); bond(c, 2); note(c, '☕', 'Resenha no posto esperando a chuva.', 'bom'); return `Café, história e cantoria debaixo da marquise (${mins(m)}).`; } },
      { id: 'pressa', label: 'Pedir para manter o ritmo', hint: 'Sem atraso, mas arriscado', run: (c) => {
        if (R(c.s).chance(0.55)) { note(c, '🌧️', 'Manteve o ritmo na chuva e deu certo.'); return 'O motorista foi firme e o tempo abriu. Sem atraso.'; }
        const m = delay(c, 45); vibe(c, -14); feel(c, -3, 8); note(c, '😨', 'Susto na chuva: o ônibus foi parar no acostamento.', 'ruim'); return `Freada, susto e acostamento. Ninguém se machucou, mas o clima azedou (${mins(m)}).`;
      } },
    ],
  },
  {
    id: 'quebrada', emoji: '🆘', title: 'Caravana parada no acostamento', weight: 4, when: go,
    body: (c) => `Um ônibus com bandeira do ${club(c).short} está parado com o capô aberto. Gente acenando na beira da pista.`,
    choices: [
      { id: 'ajudar', label: `Parar e ajudar (${brl(HELP_COST)} de peça)`, hint: 'Atrasa, mas a estrada não esquece', run: (c) => {
        if (!pay(c, HELP_COST, 'Peça para a caravana parada')) { const m = delay(c, 15); vibe(c, 2); note(c, '🔦', 'Parou para dar uma força.', 'bom'); return `Sem saldo para a peça, você segurou a lanterna e chamou o guincho (${mins(m)}).`; }
        const m = delay(c, 25); const r = ensureRoad(c.s); r.favors += 1; r.helped += 1; vibe(c, 8); rep(c, 2); unlock(c.s, 'irmao-de-estrada');
        note(c, '🛠️', 'Socorreu outra caravana do clube.', 'bom'); return `O ônibus deles voltou a roncar (${mins(m)}). “Na próxima, conta com a gente!”`;
      } },
      { id: 'guincho', label: 'Ligar para o guincho e seguir', hint: 'Ajuda sem atrasar', run: (c) => { vibe(c, 1); note(c, '📞', 'Chamou o guincho para outra caravana.'); return 'O guincho está a caminho. Eles agradeceram com a buzina.'; } },
      { id: 'passar', label: 'Passar direto', hint: 'Sem atraso, mas alguém vai lembrar', run: (c) => { ensureRoad(c.s).snubs += 1; vibe(c, -6); note(c, '🙈', 'Deixou uma caravana do clube na mão.', 'ruim'); return 'O corredor ficou em silêncio. Eles anotaram o nome da caravana.'; } },
    ],
  },
  {
    id: 'motor', emoji: '🌡️', title: 'O motor ferveu', weight: 3, when: () => true,
    body: (c) => {
      const r = ensureRoad(c.s);
      return `Fumaça no capô e ônibus no acostamento. ${r.favors > 0 ? 'Você lembra da caravana que ajudou outro dia: eles também estão na estrada.' : r.snubs > 0 ? 'A caravana que você deixou na mão passa ao lado, buzina e segue.' : 'O mecânico mais perto está a 20 km.'}`;
    },
    choices: [
      { id: 'favor', label: 'Ligar para quem você ajudou', hint: 'Eles te devem uma', when: (c) => ensureRoad(c.s).favors > 0, run: (c) => { ensureRoad(c.s).favors -= 1; const m = delay(c, 10); vibe(c, 12); feel(c, 5); note(c, '🤝', 'A caravana que você ajudou apareceu para socorrer.', 'bom'); return `Chegaram em dez minutos com água e ferramenta (${mins(m)}). Favor pago, amizade feita.`; } },
      { id: 'mecanico', label: `Pagar o mecânico (${brl(FIX_COST)})`, hint: 'Resolve rápido', run: (c) => {
        if (!pay(c, FIX_COST, 'Mecânico na estrada')) { const m = delay(c, 60); vibe(c, -6); note(c, '🌡️', 'Motor fervido e sem dinheiro para o mecânico.', 'ruim'); return `Sem saldo. O jeito foi esperar esfriar (${mins(m)}).`; }
        const m = delay(c, 25); rep(c, 1); note(c, '🔧', 'Mecânico resolveu o motor.'); return `Mangueira trocada (${mins(m)}). O motorista te deve um café.`;
      } },
      { id: 'batuque', label: 'Esperar esfriar com batucada', hint: 'De graça, demora, mas une', run: (c) => { const m = delay(c, 55); vibe(c, 9); feel(c, 3, -2, -3); bond(c, 2); note(c, '🪘', 'Batucada no acostamento enquanto o motor esfriava.', 'bom'); return `Roda de samba no acostamento (${mins(m)}). Até quem passava buzinou junto.`; } },
    ],
  },
  {
    id: 'rival', emoji: '😈', title: 'Ônibus do rival ao lado', weight: 3, when: (c) => go(c) || c.classic,
    body: (c) => `No posto, para bem ao lado um ônibus ${c.classic && c.f ? `do ${clubById(c.f.home === c.s.character.clubId ? c.f.away : c.f.home).short}` : 'de outra torcida'}. Eles começam a cantar pela janela.`,
    choices: [
      { id: 'cantar', label: 'Responder cantando mais alto', hint: 'Duelo de gogó: depende do clima', run: (c) => {
        if (R(c.s).chance(clamp(vibeOf(c.s, c.b) + 10, 20, 90) / 100)) { vibe(c, 12); feel(c, 4, 0, -3); note(c, '📣', 'Ganhou o duelo de cantos no posto.', 'bom'); return 'Vocês abafaram o canto deles. Até o frentista bateu palma.'; }
        vibe(c, -5); feel(c, 0, 0, -3); note(c, '📣', 'Perdeu o duelo de cantos no posto.', 'ruim'); return 'O canto saiu cada um num tom. Eles riram o posto inteiro.';
      } },
      { id: 'pelada', label: 'Propor uma pelada no estacionamento', hint: 'Atrasa um pouco, vira história', run: (c) => { const m = delay(c, 20); const win = R(c.s).chance(0.5); vibe(c, win ? 11 : 4); feel(c, 5, -4, -6); rep(c, 1); note(c, '⚽', win ? 'Ganhou a pelada contra o ônibus rival.' : 'Perdeu a pelada para o ônibus rival, na paz.', win ? 'bom' : 'neutro'); return win ? `Gol de bico no último lance (${mins(m)}). Respeito mútuo e foto juntos.` : `Perderam por um gol e ganharam uma foto juntos (${mins(m)}).`; } },
      { id: 'paz', label: 'Trocar um aceno e seguir', hint: 'Tranquilo', run: (c) => { vibe(c, 1); rep(c, 1); note(c, '✌️', 'Cumprimentou a torcida rival no posto.'); return 'Aceno de cabeça, boa viagem para os dois lados.'; } },
    ],
  },
  {
    id: 'novato', emoji: '🧒', title: 'Primeiro jogo fora', weight: 3, when: go,
    body: (c) => `${c.buddy ? `${shortName(c.buddy)} te cutuca: a pessoa do banco da frente` : 'A pessoa do banco da frente'} nunca viajou para ver o ${club(c).short} e está com o estômago embrulhado de nervoso.`,
    choices: [
      { id: 'janela', label: 'Ceder a janela e contar histórias', hint: 'Você descansa menos, alguém não esquece', run: (c) => { vibe(c, 6); feel(c, 5, -2, -3); rep(c, 1); bond(c, 1); note(c, '🪟', 'Cedeu a janela para quem ia ao primeiro jogo fora.', 'bom'); return 'O nervoso virou sorriso. “Um dia eu conto essa viagem para os meus filhos.”'; } },
      { id: 'batismo', label: 'Fazer o batismo da caravana', hint: 'Festa garantida', run: (c) => { vibe(c, 9); feel(c, 3); note(c, '🎉', 'Batismo de novato no corredor.', 'bom'); return 'Corredor de palmas, hino desafinado e batismo feito.'; } },
      { id: 'dormir', label: 'Deixar quieto e cochilar', hint: 'Recupera energia', run: (c) => { feel(c, 0, 0, 6); return 'Você encostou na janela e apagou.'; } },
    ],
  },
  {
    id: 'faixa', emoji: '🎨', title: 'Faixa no corredor', weight: 4, when: (c) => go(c) && !c.t.banner && !c.night,
    body: () => 'Alguém abre um pano branco enorme no corredor. Falta tinta e falta quem tenha letra bonita.',
    choices: [
      { id: 'pintar', label: `Comprar tinta e pintar (${brl(PAINT_COST)})`, hint: 'A faixa entra com vocês no estádio', run: (c) => {
        if (!pay(c, PAINT_COST, 'Tinta para a faixa da caravana')) return 'Sem saldo para a tinta. O pano voltou para a mochila.';
        c.t.banner = true; vibe(c, 7); feel(c, 3, -2, -2); note(c, '🎨', 'Pintou a faixa da caravana.', 'bom'); return 'Ficou torta e linda. Vai para a grade do setor visitante.';
      } },
      { id: 'frase', label: 'Só inventar a frase', hint: 'De graça: pode ficar boa ou não', run: (c) => {
        if (R(c.s).chance(0.5)) { c.t.banner = true; vibe(c, 5); note(c, '✍️', 'Sua frase foi parar na faixa.', 'bom'); return 'A frase pegou! Alguém arrumou a tinta e a faixa saiu.'; }
        vibe(c, -1); note(c, '✍️', 'A frase da faixa não colou.'); return 'Ninguém entendeu a piada. O pano virou cobertor.';
      } },
      { id: 'nao', label: 'Deixar para a próxima', run: () => 'O pano foi dobrado e guardado.' },
    ],
  },
  {
    id: 'transito', emoji: '🚧', title: 'Trânsito parado', weight: 4, when: (c) => go(c) && c.frac > 0.4,
    body: (c) => { const k = kickoffSlack(c.s, c.b); return `Obra na pista e fila até a curva. ${k === null ? '' : k < 60 ? 'A bola rola daqui a pouco e o corredor começa a suar.' : 'Ainda há folga, mas ela está diminuindo.'}`; },
    choices: [
      { id: 'atalho', label: 'Arriscar a estrada de terra', hint: 'Pode ganhar tempo ou atolar', run: (c) => {
        if (R(c.s).chance(c.raining ? 0.3 : c.t.role === 'copiloto' ? 0.75 : 0.55)) { const m = delay(c, -15); vibe(c, 5); note(c, '🛤️', 'O atalho deu certo.', 'bom'); return `Poeira para todo lado e tempo recuperado (${mins(m)}). Gênio da estrada.`; }
        const m = delay(c, 50); vibe(c, -8); note(c, '🛤️', 'O atalho terminou em atoleiro.', 'ruim'); return `Atolou. Todo mundo desceu para empurrar (${mins(m)}).`;
      } },
      { id: 'esperar', label: 'Esperar na fila', hint: 'Atraso certo e conhecido', run: (c) => { const m = delay(c, 25); vibe(c, -2); note(c, '🚧', 'Fila na obra.'); return `Andou de metro em metro (${mins(m)}).`; } },
      { id: 'ola', label: 'Puxar uma ola entre os carros', hint: 'Atrasa igual, mas anima', run: (c) => { const m = delay(c, 25); vibe(c, 7); feel(c, 2, -2, -2); note(c, '🙌', 'Ola no meio do trânsito.', 'bom'); return `A ola passou por três ônibus e um caminhão de melancia (${mins(m)}).`; } },
    ],
  },
  {
    id: 'bolao', emoji: '🎯', title: 'Bolão do ônibus', weight: 4, when: (c) => go(c) && !!c.f && !c.f.played && !ensureRoad(c.s).pool,
    body: (c) => `O boné passa de mão em mão: ${brl(POOL_STAKE)} por cabeça, quem acertar o resultado divide tudo. O que vai ser do ${club(c).short}?`,
    choices: [
      { id: 'V', label: 'Vitória', hint: 'Quase todo mundo vai nessa: prêmio menor', run: (c) => joinPool(c, 'V') },
      { id: 'E', label: 'Empate', hint: 'Menos gente, prêmio maior', run: (c) => joinPool(c, 'E') },
      { id: 'D', label: 'Derrota', hint: 'Prêmio gordo, mas vão te chamar de secador', run: (c) => joinPool(c, 'D') },
      { id: 'fora', label: 'Ficar de fora', run: () => 'Você passou o boné adiante.' },
    ],
  },
  {
    id: 'veterano', emoji: '👴', title: 'Quarenta anos de estrada', weight: 2, when: () => true,
    body: (c) => `Um senhor de camisa desbotada conta que viaja atrás do ${club(c).short} desde antes de você nascer.`,
    choices: [
      { id: 'ouvir', label: 'Ouvir até o fim', hint: 'Paixão pelo clube', run: (c) => {
        c.s.fan.passion = clamp(c.s.fan.passion + 1); feel(c, 5, -4, -2); note(c, '👴', 'Ouviu as histórias do veterano da caravana.', 'bom');
        recordMemory(c.s, { key: 'estrada:veterano', category: 'viagem', art: '👴', hue: clubHue(c.s), place: 'Na estrada', title: 'O veterano da caravana', desc: `Um senhor contou quarenta anos de viagens atrás do ${club(c).name}. Você guardou cada palavra.`, details: [] });
        return 'Ele descreveu gols que você só viu em vídeo. No fim, te deu um tapinha: “agora é com vocês”.';
      } },
      { id: 'contar', label: 'Contar as suas histórias também', hint: 'Quem viajou mais, rende mais', run: (c) => { const v = Math.min(9, 3 + Math.floor(c.s.fan.caravans / 2)); vibe(c, v); feel(c, 3); note(c, '💬', 'Trocou histórias de arquibancada.', 'bom'); return v >= 6 ? 'Juntou gente no corredor para ouvir os dois.' : 'Ele sorriu: “você ainda vai ter muita coisa para contar”.'; } },
      { id: 'dormir', label: 'Sorrir e cochilar', hint: 'Recupera energia', run: (c) => { feel(c, 0, 0, 6); return 'A voz dele virou canção de ninar.'; } },
    ],
  },
  {
    id: 'sono', emoji: '🥱', title: 'O motorista está bocejando', weight: 9, when: (c) => c.night,
    body: () => 'Todo mundo dorme. Pelo retrovisor, você vê o motorista piscar devagar.',
    choices: [
      { id: 'cafe', label: 'Pedir uma parada para o café', hint: 'Atrasa, mas é o certo', run: (c) => { const m = delay(c, 20); feel(c, 1, -2); rep(c, 1); note(c, '☕', 'Parada para o motorista acordar.', 'bom'); return `Café preto e água no rosto (${mins(m)}). Ele agradeceu baixinho.`; } },
      { id: 'papo', label: 'Sentar na frente e puxar papo', hint: 'Sem atraso, você não dorme', run: (c) => { feel(c, 2, 0, c.t.role === 'copiloto' ? -4 : -9); note(c, '🌙', 'Passou a madrugada conversando com o motorista.', 'bom'); return 'Falaram de futebol até o sol nascer. Você está moído, o ônibus está inteiro.'; } },
      { id: 'ignorar', label: 'Fechar os olhos e confiar', hint: 'Risco de susto', run: (c) => {
        if (R(c.s).chance(0.6)) { feel(c, 0, 0, 5); return 'Deu tudo certo. Você dormiu bem.'; }
        const m = delay(c, 40); vibe(c, -15); feel(c, -4, 12); note(c, '😨', 'O ônibus saiu da pista na madrugada. Só susto.', 'ruim'); return `Barulho de cascalho e gritaria: só um susto no acostamento (${mins(m)}).`;
      } },
    ],
  },
  {
    id: 'volta-festa', emoji: '🎉', title: 'A volta da vitória', weight: 12, when: (c) => c.t.back && c.res === 'V',
    body: () => 'Ninguém quer dormir. O gol é narrado pela décima vez e o corredor virou arquibancada.',
    choices: [
      { id: 'festa', label: 'Comandar a festa', hint: 'Humor lá em cima, energia embora', run: (c) => { vibe(c, 10); feel(c, 9, -6, -9); bond(c, 3); note(c, '🎉', 'Comandou a festa da volta.', 'bom'); return 'Você narrou o gol de pé no banco. Sem voz e sem arrependimento.'; } },
      { id: 'resenha', label: 'Repassar o jogo com a galera', hint: 'Fortalece as amizades', run: (c) => { feel(c, 5, -4, -3); bond(c, 4); note(c, '💬', 'Resenha da vitória na volta.', 'bom'); return 'Cada um viu um jogo diferente. Todos ganharam.'; } },
      { id: 'dormir', label: 'Dormir sorrindo', hint: 'Recupera energia', run: (c) => { feel(c, 3, -5, 9); return 'Você dormiu com a camisa suada e um sorriso.'; } },
    ],
  },
  {
    id: 'volta-silencio', emoji: '🌧️', title: 'A volta da derrota', weight: 12, when: (c) => c.t.back && c.res === 'D',
    body: () => 'Só se ouve o motor. Alguém funga na poltrona de trás e ninguém comenta.',
    choices: [
      { id: 'canto', label: 'Puxar um canto de apoio', hint: 'Pode levantar o ônibus ou pesar mais', run: (c) => {
        if (R(c.s).chance(0.45 + c.s.fan.reputation / 250)) { vibe(c, 18); feel(c, 6, -6, -4); rep(c, 2); note(c, '📣', 'Levantou o ônibus depois da derrota.', 'bom'); return 'Começou sozinho, terminou com o ônibus inteiro. É por isso que se viaja.'; }
        vibe(c, -4); feel(c, -2, 2, -2); note(c, '🔇', 'O canto não pegou.', 'ruim'); return '“Hoje não, parceiro.” O silêncio voltou.';
      } },
      { id: 'abraco', label: 'Sentar ao lado de quem está mal', hint: 'Amizade nas horas ruins', run: (c) => { feel(c, 2, -3); bond(c, 5); note(c, '🫂', 'Consolou a galera na volta.', 'bom'); return c.buddy ? `${shortName(c.buddy)} encostou a cabeça e dormiu no seu ombro.` : 'Vocês dividiram um pacote de bolacha em silêncio. Bastou.'; } },
      { id: 'quieto', label: 'Respeitar o silêncio', hint: 'Descansar e virar a página', run: (c) => { feel(c, 0, -2, 7); return 'A estrada foi longa. Amanhã é outro dia.'; } },
    ],
  },
];

const EMOJI: Record<Outcome, string> = { V: 'vitória', E: 'empate', D: 'derrota' };

function joinPool(c: Ctx, guess: Outcome): string {
  if (!c.f) return 'O bolão não saiu.';
  if (!pay(c, POOL_STAKE, 'Bolão do ônibus')) return 'Sem saldo para o bolão.';
  ensureRoad(c.s).pool = { fixtureId: c.f.id, guess, stake: POOL_STAKE, players: Math.max(4, Math.min(24, headcount(c.s, c.b))) };
  if (guess === 'D') vibe(c, -4);
  note(c, '🎯', `Apostou em ${EMOJI[guess]} no bolão do ônibus.`);
  return guess === 'D' ? 'Vaia geral. “Secador!” Mas a aposta está anotada.' : `Anotado: ${EMOJI[guess]}. O boné ficou pesado.`;
}
/** Quanto cada acertador leva. */
export function poolPrize(p: RoadPool): number {
  const share = { V: 0.6, E: 0.25, D: 0.12 }[p.guess];
  return Math.floor((p.players * p.stake) / Math.max(1, Math.round(p.players * share)));
}

// ---------- Relógio da estrada ----------

/** Momentos da viagem em que algo pede a sua decisão (fração da duração). */
export function beatsFor(km: number, back: boolean): number[] {
  if (back) return km >= 400 ? [0.12, 0.5] : [0.12];
  return km < 150 ? [0.02, 0.47] : km < 400 ? [0.02, 0.47, 0.82] : [0.02, 0.18, 0.47, 0.82];
}

const evt = (scene: string, choice: string) => `estrada:${scene}:${choice}`;

/** Chamado a cada passo do relógio com a caravana em andamento. */
export function caravanRoadTick(s: GameState, b: TravelBooking, t1: number) {
  if (!isCaravanRide(b) || b.status !== 'em-andamento') return;
  const dur = b.actualArrive - b.actualDepart;
  if (dur <= 0) return;
  const beats = beatsFor(b.option.distanceKm, isBackLeg(b));
  const t = openTrip(s, b);
  // um momento por vez: se outra decisão está na tela, espera a próxima passada
  if (t.beats >= beats.length || s.pendingEvents.length || b.actualDepart + dur * beats[t.beats] > t1) return;
  const beat = t.beats;
  t.beats += 1;
  if (beat === 0 && !t.back) { roleEvent(s, b); return; }
  if (b.actualArrive - t1 < 20 * MIN) return;
  sceneEvent(s, b);
}

function roleEvent(s: GameState, b: TravelBooking) {
  const f = rideFixture(s, b);
  pushEvent(s, {
    title: 'A caravana vai sair', emoji: '🚌',
    body: `${headcount(s, b)} pessoas a bordo rumo a ${cityById(b.option.toCity).name}${f ? ` para ver ${clubById(f.home).short} x ${clubById(f.away).short}` : ''}. Onde você senta? Isso muda a viagem.`,
    options: (Object.keys(ROLES) as SeatRole[]).map((r) => ({ label: `${ROLES[r].emoji} ${ROLES[r].name}`, action: evt('lugar', r), hint: ROLES[r].hint })),
    data: { bookingId: b.id },
  });
}

/** Sorteia uma cena que combine com o momento, evitando repetir as recentes. */
export function pickScene(s: GameState, b: TravelBooking): Scene | null {
  const c = ctxOf(s, b);
  const road = ensureRoad(s);
  const fits = SCENES.filter((x) => !c.t.seen.includes(x.id) && x.when(c));
  if (!fits.length) return null;
  const w = fits.map((x) => x.weight * (s.now - (road.last[x.id] ?? -Infinity) < 40 * DAY ? 0.25 : 1));
  let roll = R(s).next() * w.reduce((a, v) => a + v, 0);
  for (let i = 0; i < fits.length; i++) { roll -= w[i]; if (roll <= 0) return fits[i]; }
  return fits[fits.length - 1];
}

function sceneEvent(s: GameState, b: TravelBooking) {
  const sc = pickScene(s, b);
  if (!sc) return;
  const c = ctxOf(s, b);
  c.t.seen.push(sc.id);
  ensureRoad(s).last[sc.id] = s.now;
  const k = kickoffSlack(s, b);
  const slack = k === null ? '' : ` Chegada prevista às ${fmtTime(b.actualArrive)}${k > 0 ? `, ${k >= 60 ? `${Math.floor(k / 60)}h${String(k % 60).padStart(2, '0')}` : `${k} min`} antes de a bola rolar.` : ', com o jogo já rolando.'}`;
  pushEvent(s, {
    title: sc.title, emoji: sc.emoji, body: sc.body(c).trim() + slack,
    options: sc.choices.filter((o) => !o.when || o.when(c)).map((o): EventOption => ({ label: o.label, action: evt(sc.id, o.id), hint: o.hint })),
    data: { bookingId: b.id },
  });
}

export function resolveRoadEvent(s: GameState, action: string, data?: Record<string, string | number>): string | null {
  if (!action.startsWith('estrada:')) return null;
  const [, sceneId, choiceId] = action.split(':');
  const b = s.bookings.find((x) => x.id === data?.bookingId);
  if (!b) return '';
  const c = ctxOf(s, b);
  if (sceneId === 'lugar') {
    const role = (choiceId in ROLES ? choiceId : 'galera') as SeatRole;
    c.t.role = role;
    if (role === 'galera') bond(c, 1);
    if (role === 'fundao') vibe(c, 4);
    note(c, ROLES[role].emoji, `Lugar: ${ROLES[role].name.toLowerCase()}.`);
    return `${ROLES[role].name}. Boa viagem!`;
  }
  return SCENES.find((x) => x.id === sceneId)?.choices.find((o) => o.id === choiceId)?.run(c) ?? '';
}

// ---------- Cantoria e papo ----------

export const MAX_SONGS = 3;
export const SONG_GAP_MIN = 20;

export function singState(s: GameState, bookingId: string): { left: number; waitMin: number } {
  const a = peekPreAfter(s);
  return {
    left: Math.max(0, MAX_SONGS - (a.songs.byTrip[bookingId] ?? 0)),
    waitMin: Math.max(0, Math.ceil(SONG_GAP_MIN - (s.now - a.songs.lastAt) / MIN)),
  };
}

/** Puxar o canto: `acc` (0 a 1) vem do seu ritmo no batuque. */
export function roadSing(s: GameState, bookingId: string, songId: string, acc: number): Res {
  const b = rideNow(s);
  const song = SONGS.find((x) => x.id === songId);
  if (!b || b.id !== bookingId || !song) return fail('Só dá para puxar o canto dentro da caravana.');
  const st = singState(s, b.id);
  if (!st.left) return fail('A voz da galera acabou nesta viagem.');
  if (st.waitMin > 0) return fail(`Deixe a galera respirar: mais ${st.waitMin} min.`);
  const a = clamp(Number.isFinite(acc) ? acc : 0, 0, 1);
  const c = ctxOf(s, b);
  const res = requestSong(s, songId, a);
  const asked = c.t.ask === songId;
  const again = c.t.sung.includes(songId);
  let gain = a >= 0.9 ? 14 : a >= 0.7 ? 10 : a >= 0.5 ? 6 : -4;
  if (gain > 0) {
    if (asked) gain += 4;
    if (songId === 'provoca' && c.classic) gain += 3;
    if (c.t.role === 'fundao') gain *= 1.3;
    if (again) gain *= 0.5;
  }
  gain = Math.round(gain);
  vibe(c, gain);
  feel(c, 0, 0, c.t.role === 'fundao' ? -4 : -2);
  c.t.sung.push(songId);
  c.t.best = Math.max(c.t.best, Math.round(a * 100));
  c.t.ask = R(s).pick(SONGS.filter((x) => x.id !== songId)).id;
  ensureRoad(s).songs += 1;
  if (a >= 0.95) unlock(s, 'maestro-da-estrada');
  note(c, song.emoji, `${song.name}: ${Math.round(a * 100)}% no ritmo.`, gain > 0 ? 'bom' : 'ruim');
  return { ok: res.ok, msg: `${a >= 0.9 ? 'O ônibus tremeu!' : a >= 0.7 ? 'Todo mundo cantou junto.' : a >= 0.5 ? 'Pegou, meio torto.' : 'Desandou no refrão.'}${asked && gain > 0 ? ' Era a que pediram.' : ''} Clima ${gain >= 0 ? '+' : ''}${gain}.` };
}

/** Trocar ideia com alguém conhecido a bordo (uma vez por viagem). */
export function roadTalk(s: GameState, bookingId: string, personId: string): Res {
  const b = rideNow(s);
  const p = s.people.find((x) => x.id === personId);
  if (!b || b.id !== bookingId || !p || !aboard(s, b).some((x) => x.id === p.id)) return fail('Essa pessoa não está na caravana.');
  const c = ctxOf(s, b);
  if (c.t.talked.includes(p.id)) return fail(`Você já trocou ideia com ${shortName(p)} nesta viagem.`);
  c.t.talked.push(p.id);
  p.affinity = clamp(p.affinity + (c.t.role === 'galera' ? 4 : 2));
  p.lastContact = s.now;
  feel(c, 2, -1);
  note(c, '💬', `Trocou ideia com ${shortName(p)}.`, 'bom');
  return { ok: true, msg: `${shortName(p)}: “${R(s).pick(['Lembra daquele jogo na chuva? Eu faria tudo de novo.', 'Se a gente ganhar hoje, o churrasco é por minha conta.', 'Estrada com você passa mais rápido.', 'Nem dormi de ansiedade. E você?'])}”` };
}

// ---------- Chegada e efeito no jogo ----------

export function caravanRoadOnArrive(s: GameState, b: TravelBooking) {
  if (!isCaravanRide(b)) return;
  const t = roadTripOf(s, b.id);
  const f = rideFixture(s, b);
  if (!t || t.back || !f || f.played) return;
  const road = ensureRoad(s);
  const v = vibeOf(s, b);
  road.arrivals[f.id] = { vibe: v, banner: !!t.banner, songs: t.sung.length, at: s.now };
  const keys = Object.keys(road.arrivals);
  for (const k of keys.slice(0, Math.max(0, keys.length - 8))) delete road.arrivals[k];
  const bonus = arrivalBonus(road.arrivals[f.id]);
  if (v >= 60) { s.needs.happiness = clamp(s.needs.happiness + 4); if (torcidaActive(s)) addPresence(s, v >= 80 ? 6 : 3, 'bateria'); }
  else if (v < 40) s.needs.stress = clamp(s.needs.stress + 5);
  notify(s, `A caravana chegou: ${vibeLabel(v).toLowerCase()}`, `Clima ${v}%.${t.banner ? ' A faixa vai para a grade.' : ''} ${bonus > 0 ? `Na arquibancada isso vale +${bonus} de clima no começo do jogo.` : bonus < 0 ? `A galera desceu murcha: ${bonus} de clima no começo do jogo.` : ''}`.trim(), v >= 60 ? 'sucesso' : 'viagem');
  if (v >= 80 || t.banner) {
    recordMemory(s, {
      key: `estrada:${f.id}`, category: 'viagem', art: '🚌', hue: clubHue(s), place: venueOf(f).stadium,
      title: v >= 80 ? 'A caravana chegou cantando' : 'A faixa da caravana',
      desc: `${b.option.distanceKm} km até ${cityById(b.option.toCity).name}, clima ${v}%.${t.log[0] ? ` ${t.log[0].text}` : ''}`,
      details: [{ label: 'Jogo', value: `${clubById(f.home).short} x ${clubById(f.away).short}` }, { label: 'Cantos puxados', value: String(t.sung.length) }, ...(t.best ? [{ label: 'Melhor ritmo', value: `${t.best}%` }] : [])],
    });
  }
}

export const arrivalBonus = (a: RoadArrival) => Math.max(-6, Math.min(12, Math.round((a.vibe - 50) / 5) + (a.banner ? 3 : 0)));

const FADE_MIN = 40;
/** Clima que a caravana leva para a arquibancada: forte no início, some aos 40 min. */
export function caravanBonus(s: GameState, fixtureId: string, elapsed: number): number {
  const a = s.caravanRoad?.arrivals[fixtureId];
  if (!a || s.matchLog.find((e) => e.fixtureId === fixtureId)?.how !== 'estadio') return 0;
  return Math.round(arrivalBonus(a) * Math.max(0, 1 - Math.max(0, elapsed) / FADE_MIN));
}
export function caravanLine(s: GameState, fixtureId: string, elapsed: number): string | null {
  const a = s.caravanRoad?.arrivals[fixtureId];
  if (!a || elapsed < 5 || elapsed >= 9 || !caravanBonus(s, fixtureId, elapsed)) return null;
  if (a.banner) return '🎨 A faixa pintada na estrada está na grade do setor!';
  return a.vibe >= 60 ? '🚌 A galera da caravana puxa o canto da viagem no setor!' : a.vibe < 40 ? '🚌 A caravana chegou cansada e canta pouco.' : null;
}

/** Fim de jogo: paga o bolão do ônibus. */
export function caravanRoadOnFullTime(s: GameState, f: Fixture) {
  const p = s.caravanRoad?.pool;
  if (!p || p.fixtureId !== f.id) return;
  const res = outcome(s, f);
  s.caravanRoad!.pool = undefined;
  if (res === p.guess) {
    const prize = poolPrize(p);
    earn(s, prize, 'outros', 'Bolão do ônibus');
    notify(s, 'Você ganhou o bolão do ônibus 🎯', `Cravou ${EMOJI[p.guess]} e levou ${brl(prize)}.`, 'sucesso');
  } else notify(s, 'Bolão do ônibus', `Você apostou em ${EMOJI[p.guess]} e deu ${res ? EMOJI[res] : 'outro resultado'}. O boné foi para outra mão.`, 'info');
}

/** Dados da tela da viagem. */
export function rideView(s: GameState, b: TravelBooking) {
  const t = roadTripOf(s, b.id);
  const v = vibeOf(s, b);
  return { trip: t, fixture: rideFixture(s, b), vibe: v, label: vibeLabel(v), slack: kickoffSlack(s, b), people: aboard(s, b), count: headcount(s, b), sing: singState(s, b.id), next: nextRoadStop(b) };
}
