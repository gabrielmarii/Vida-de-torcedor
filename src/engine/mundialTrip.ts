// Pacote de viagem do Mundial de Clubes: junta TODAS as datas do torneio até a
// final num só roteiro (voos, hospedagem, locomoção, comida, ingressos, visto,
// desconto de sócio e milhas), com os jogos do seu time ou, se ele cair, como
// torcedor até a final. As fases ainda não sorteadas ficam "previstas" e o
// pacote se completa sozinho (ou pelo botão) quando o sorteio sai.
// Preços simulados; sede e datas do Mundial são simuladas (ver data/world.ts).
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { MUNDIAL, VENUES, isMundialYear, nextMundialYear } from '../data/world';
import { docCheck } from './abroad';
import { buyTicket, salesOpen, salesOpenAt, sectorsFor } from './actions';
import { canPay, type PayMethod } from './finance';
import { matchWinner } from './league';
import {
  bookPlan, ensureTrips, estimatePlan, topSpots,
  type FoodStyle, type LocalMode, type PlanEstimate, type StayChoice, type TripDraft,
} from './tripPlanner';
import { bondGain, ensureFriends, friendLevel, isFriendly } from './friends';
import { chatForPerson, ensurePhone, pushMsg } from './phone';
import { shortName } from './people';
import { DAY, HOUR, fmtDate, startOfDay } from './time';
import type { Fixture, GameState } from './types';
import { R, brl, clamp, notify, uid } from './util';
import { KO_DAYS, KO_ORDER, mundialChampion, mundialEntries, mundialStart, venueOf } from './world';
import { requestDayOff, requestVacation, shiftOn, vacationLeft } from './work';
import { clearConflicts, crewOnCity, crewOnEnd, ensureCrew, reactToPass } from './mundialCrew';
import { addSplit } from './voyage';

export const MUNDIAL_PKG = { id: 'mundial', name: 'Pacote Mundial de Clubes', agency: 'Arquibancada Turismo', discount: 0.1 };
/** Intervalo máximo (dias) entre dois jogos para ficar nos EUA em vez de voltar para casa. */
export const GAP_DAYS = 9;
/** Cidade-base presumida enquanto a fase não é sorteada (cidade do clube-sede). */
const HOST_CITY = 'miami';
/** Em quais dias da fase o jogo do seu time deve cair (sorteio ainda não feito): meio da faixa. */
const PROJ_OFFSET: Record<string, number> = { Oitavas: 1, 'Quartas de final': 0, Semifinal: 0, Final: 0 };

// ---------- Jornada: todas as datas do torneio ----------

export type MatchStatus = 'definido' | 'previsto';
export interface MundialMatch {
  key: string;
  stage: string;
  label: string;
  t: number;
  fixtureId?: string;
  /** null = sede ainda não definida */
  cityId: string | null;
  stadium: string | null;
  status: MatchStatus;
  /** jogo do seu time */
  mine: boolean;
  ticket: 'tem' | 'aberta' | 'fechada' | 'a-definir';
  salesAt?: number;
}

export interface MundialJourney {
  year: number;
  club: string;
  /** sorteio já feito (jogos reais no calendário) */
  drawn: boolean;
  qualified: boolean;
  eliminated: boolean;
  champion: boolean;
  finished: boolean;
  /** seu time não joga (não classificado ou eliminado): pacote de torcedor */
  fan: boolean;
  run: string | null;
  matches: MundialMatch[];
}

const shortOf = (id: string) => clubById(id)?.short ?? id;
const venueAt = (id: string) => VENUES[id];

function koTime(year: number, stage: string, i = 0) {
  return mundialStart(year) + (KO_DAYS[stage] + (stage === 'Final' ? 0 : Math.floor(i / 2))) * DAY + (stage === 'Final' ? 16 : i % 2 ? 22 : 16) * HOUR;
}

/** Estado do Mundial para o seu time e a lista de jogos que ainda vão rolar (até a final). */
export function mundialJourney(s: GameState): MundialJourney | null {
  const L = s.league;
  const my = s.character.clubId;
  const drawn = isMundialYear(L.season) && !!L.mundial;
  const year = drawn ? L.season : nextMundialYear(isMundialYear(L.season) && s.now < mundialStart(L.season) - DAY ? L.season : L.season + 1);
  const start = mundialStart(year);
  const fx = drawn ? L.fixtures.filter((f) => f.comp === 'mundial') : [];
  const isMine = (f: Fixture) => f.home === my || f.away === my;
  const myFx = fx.filter(isMine);
  const qualified = drawn ? !!L.mundial!.qualified[my] : mundialEntries(L, year).some((e) => e.clubId === my);
  const champion = drawn && mundialChampion(L) === my;
  const finished = drawn && fx.length > 0 && fx.every((f) => f.played);
  let eliminated = false;
  if (drawn && qualified && !champion) {
    const lost = myFx.some((f) => f.played && !!f.stage && matchWinner(f) !== my);
    const groups = fx.filter((f) => !f.stage);
    const groupsDone = groups.length > 0 && groups.every((f) => f.played);
    eliminated = lost || (groupsDone && fx.some((f) => f.stage === 'Oitavas') && !myFx.some((f) => f.stage === 'Oitavas'));
  }
  const fan = !qualified || eliminated || champion;
  const run = drawn ? (qualified ? (champion ? 'Campeão do mundo' : eliminated ? 'Eliminado' : 'Na disputa') : null) : null;

  const ticketState = (f?: Fixture): Pick<MundialMatch, 'ticket' | 'salesAt'> => {
    if (!f) return { ticket: 'a-definir' };
    if (s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido')) return { ticket: 'tem' };
    return salesOpen(s, f) ? { ticket: 'aberta' } : { ticket: 'fechada', salesAt: salesOpenAt(s, f) };
  };
  const fromFixture = (key: string, f: Fixture, stage: string, label: string): MundialMatch => {
    const v = venueOf(f);
    return { key, stage, label, t: f.kickoff, fixtureId: f.id, cityId: v.cityId, stadium: v.stadium, status: 'definido', mine: isMine(f), ...ticketState(f) };
  };
  const out: MundialMatch[] = [];

  if (!fan) {
    // jogos do seu time: 3 de grupo + mata-mata até a final
    for (let r = 1; r <= 3; r++) {
      const f = myFx.find((x) => !x.stage && x.round === r);
      if (f) {
        if (!f.played) out.push(fromFixture(`g${r}`, f, `Grupo ${f.group} • rodada ${r}`, `${shortOf(f.home)} x ${shortOf(f.away)}`));
      } else if (!drawn) {
        out.push({ key: `g${r}`, stage: `Fase de grupos • rodada ${r}`, label: 'Adversário a sortear', t: start + ((r - 1) * 5 + 1) * DAY + 19 * HOUR, cityId: null, stadium: null, status: 'previsto', mine: true, ticket: 'a-definir' });
      }
    }
    const lastPlayed = Math.max(-1, ...myFx.filter((f) => f.played && f.stage).map((f) => KO_ORDER.indexOf(f.stage!)));
    KO_ORDER.forEach((st, i) => {
      const f = myFx.find((x) => x.stage === st);
      if (f) {
        if (!f.played) out.push(fromFixture(`ko:${st}`, f, st, `${shortOf(f.home)} x ${shortOf(f.away)}`));
      } else if (i > lastPlayed) {
        const city = st === 'Final' ? venueAt(MUNDIAL.finalVenue).cityId : null;
        out.push({ key: `ko:${st}`, stage: st, label: st === 'Final' ? 'Se o seu time chegar' : 'Se o seu time avançar', t: koTime(year, st) + (PROJ_OFFSET[st] ?? 0) * DAY, cityId: city, stadium: st === 'Final' ? venueAt(MUNDIAL.finalVenue).stadium : null, status: 'previsto', mine: true, ticket: 'a-definir' });
      }
    });
  } else if (!finished) {
    // torcedor: as semifinais e a final (sede e horário já valem desde o sorteio)
    const semis = fx.filter((f) => f.stage === 'Semifinal').sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
    for (let i = 0; i < 2; i++) {
      const f = semis[i];
      const v = venueAt(MUNDIAL.venues[i]);
      if (f) { if (!f.played) out.push(fromFixture(`ko:Semifinal:${i}`, f, `Semifinal ${i + 1}`, `${shortOf(f.home)} x ${shortOf(f.away)}`)); }
      else out.push({ key: `ko:Semifinal:${i}`, stage: `Semifinal ${i + 1}`, label: 'Vencedores das quartas', t: koTime(year, 'Semifinal', i), cityId: v.cityId, stadium: v.stadium, status: 'previsto', mine: false, ticket: 'a-definir' });
    }
    const fin = fx.find((f) => f.stage === 'Final');
    const fv = venueAt(MUNDIAL.finalVenue);
    if (fin) { if (!fin.played) out.push(fromFixture('ko:Final', fin, 'Final', `${shortOf(fin.home)} x ${shortOf(fin.away)}`)); }
    else out.push({ key: 'ko:Final', stage: 'Final', label: 'Vencedores das semifinais', t: koTime(year, 'Final'), cityId: fv.cityId, stadium: fv.stadium, status: 'previsto', mine: false, ticket: 'a-definir' });
  }
  return { year, club: my, drawn, qualified, eliminated, champion, finished, fan, run, matches: out.filter((m) => m.t > s.now).sort((a, b) => a.t - b.t) };
}

/** Jogos marcados por padrão: todos os do seu time; como torcedor, só a final. */
export const defaultSelection = (j: MundialJourney) => (j.fan ? j.matches.filter((m) => m.key === 'ko:Final') : j.matches).map((m) => m.key);

// ---------- Roteiro: cidades e noites ----------

export interface PassOpts {
  stay: StayChoice;
  food: FoodStyle;
  local: LocalMode | 'auto';
  companions: string[];
  /** passeios famosos por cidade */
  spots: number;
  /** se o time cair, seguir até a final como torcedor */
  follow: boolean;
  /** reservar sozinho as fases que forem sendo definidas */
  auto: boolean;
  /** pedir férias/folgas no trabalho junto */
  leave: boolean;
  /** racha por Pix: true/undefined = todo mundo do pacote, false = você banca, lista = só esses */
  split?: boolean | string[];
}
export const defaultOpts = (): PassOpts => ({ stay: 'hotel', food: 'medio', local: 'auto', companions: [], split: true, spots: 0, follow: true, auto: true, leave: true });

export interface Leg {
  draft: TripDraft;
  keys: string[];
  matches: MundialMatch[];
  /** dá para reservar agora (jogo definido ou cidade já conhecida) */
  bookable: boolean;
  /** cidade presumida (a sede da fase ainda não saiu) */
  assumed: boolean;
}

/** Monta os trechos (uma cidade por trecho; viagens separadas quando o intervalo passa de GAP_DAYS). */
export function legsFor(s: GameState, ms: MundialMatch[], o: PassOpts, ctx: { fan: boolean; startCity: string; continuing?: boolean; lastEnd?: number }): Leg[] {
  const home = s.character.homeCityId;
  const sorted = [...ms].sort((a, b) => a.t - b.t);
  let last: string | null = ctx.continuing ? ctx.startCity : null;
  const items = sorted.map((m) => {
    const city = m.cityId ?? last ?? HOST_CITY;
    last = city;
    return { m, city, assumed: !m.cityId, bookable: m.status === 'definido' || (!!m.cityId && ctx.fan) };
  });
  const trips: (typeof items)[] = [];
  items.forEach((it, i) => {
    if (i === 0 || startOfDay(it.m.t) - startOfDay(items[i - 1].m.t) > GAP_DAYS * DAY) trips.push([it]);
    else trips[trips.length - 1].push(it);
  });
  const legs: Leg[] = [];
  trips.forEach((trip, ti) => {
    const runs: (typeof items)[] = [];
    trip.forEach((it) => {
      const prev = runs[runs.length - 1];
      if (prev && prev[0].city === it.city && prev[0].bookable === it.bookable) prev.push(it);
      else runs.push([it]);
    });
    const cont = ti === 0 && !!ctx.continuing;
    runs.forEach((run, ri) => {
      const city = run[0].city;
      const from = ri > 0 ? runs[ri - 1][0].city : ti === 0 ? ctx.startCity : home;
      const firstDay = startOfDay(run[0].m.t);
      const lastDay = startOfDay(run[run.length - 1].m.t);
      const prevEnd = ri > 0 ? startOfDay(legs[legs.length - 1].draft.start) + legs[legs.length - 1].draft.nights * DAY : ctx.lastEnd ?? firstDay;
      let start = ri === 0 && !cont ? firstDay - DAY : Math.min(prevEnd, firstDay);
      if (ri === 0 && !cont) start = Math.min(firstDay, Math.max(start, startOfDay(s.now) + DAY));
      const next = runs[ri + 1];
      const end = next ? Math.max(lastDay + DAY, startOfDay(next[0].m.t) - DAY) : lastDay + DAY;
      const nights = Math.max(0, Math.round((end - start) / DAY));
      const lastRun = ri === runs.length - 1;
      const local: LocalMode = o.local === 'auto' ? (cityById(city).metro ? 'metro' : 'app') : o.local;
      const draft: TripDraft = {
        cityId: city, fromCityId: from, start, nights, companions: o.companions, go: 'aviao', stay: o.stay, food: o.food,
        local: Array.from({ length: nights + 1 }, () => local), rides: 3,
        spots: o.spots ? topSpots(city, o.spots).map((x) => x.id) : [],
        fixtureIds: run.filter((x) => x.m.fixtureId).map((x) => x.m.fixtureId!),
        skipOut: from === city || undefined,
        ...(lastRun ? { returnTo: home } : { oneWay: true }),
      };
      legs.push({ draft, keys: run.map((x) => x.m.key), matches: run.map((x) => x.m), bookable: run[0].bookable, assumed: run.some((x) => x.assumed) });
    });
  });
  return legs;
}

// ---------- Estimativa ----------

export interface PassLine { id: string; label: string; detail: string; amount: number; icon: string }
export interface PassEstimate {
  legs: { leg: Leg; est: PlanEstimate }[];
  lines: PassLine[];
  total: number;
  /** passagens + hotel dos trechos reserváveis agora (o que sai do bolso na compra) */
  upfront: number;
  saving: number;
  days: number;
  start: number;
  end: number;
  travelers: number;
  perPerson: number;
  workDays: number[];
  blockers: string[];
  warnings: string[];
  money: { balance: number; card: number; ok: boolean };
  tickets: { m: MundialMatch; price: number; projected: boolean }[];
  /** cidades na ordem, para o resumo do roteiro */
  route: string[];
}

function projectedTicket(s: GameState, m: MundialMatch) {
  const my = s.character.clubId;
  const ko = KO_ORDER.includes(m.stage) ? m.stage : m.key.startsWith('ko:Semifinal') ? 'Semifinal' : m.key === 'ko:Final' ? 'Final' : undefined;
  const f = { id: 'proj', comp: 'mundial', round: 10, stage: ko, group: 'A', home: my, away: my, venue: MUNDIAL.venues[0], kickoff: m.t, played: false, hg: 0, ag: 0, events: [], broadcast: [] } as Fixture;
  const sec = sectorsFor(s, f);
  return sec.length ? Math.min(...sec.map((x) => x.price)) : 0;
}

export function estimateMundial(s: GameState, j: MundialJourney, selected: string[], o: PassOpts, ctx?: { startCity?: string; continuing?: boolean; lastEnd?: number }): PassEstimate {
  const home = s.character.homeCityId;
  const ms = j.matches.filter((m) => selected.includes(m.key));
  const blockers: string[] = [];
  const warnings: string[] = [];
  if (!ms.length) blockers.push('Escolha pelo menos um jogo.');
  for (let i = 1; i < ms.length; i++) if (ms[i].t - ms[i - 1].t < 5 * HOUR) blockers.push(`${ms[i - 1].stage} e ${ms[i].stage} acontecem quase juntas: escolha só uma.`);
  const startCity = ctx?.startCity ?? (s.location.transit ? home : s.location.cityId);
  const legs = legsFor(s, ms, o, { fan: j.fan, startCity, continuing: ctx?.continuing, lastEnd: ctx?.lastEnd }).map((leg) => ({ leg, est: estimatePlan(s, leg.draft) }));
  const n = 1 + o.companions.length;
  const sum = (ids: string[]) => legs.reduce((a, x) => a + x.est.lines.filter((l) => ids.includes(l.id)).reduce((b, l) => b + l.amount, 0), 0);
  // ingressos das fases ainda não sorteadas: preço estimado
  const tickets = ms.map((m) => ({ m, price: m.fixtureId ? 0 : projectedTicket(s, m) * n, projected: !m.fixtureId }));
  const projTickets = tickets.reduce((a, x) => a + x.price, 0);
  const lines: PassLine[] = [
    { id: 'voos', icon: '✈️', label: 'Voos', detail: `${legs.filter((x) => x.est.out).length + legs.filter((x) => x.est.back).length} trecho(s) • ${n} passageiro(s)`, amount: sum(['ida', 'volta']) },
    { id: 'translado', icon: '🚕', label: 'Translados', detail: 'Casa ↔ aeroporto e aeroporto ↔ hotel', amount: sum(['translado']) },
    { id: 'hospedagem', icon: '🛏️', label: 'Hospedagem', detail: `${legs.reduce((a, x) => a + x.leg.draft.nights, 0)} noite(s) em ${new Set(legs.map((x) => x.leg.draft.cityId)).size} cidade(s)`, amount: sum(['hospedagem']) },
    { id: 'locomocao', icon: '🚇', label: 'Locomoção local', detail: 'Metrô, app ou aluguel, dia a dia', amount: sum(['locomocao', 'aluguel']) },
    { id: 'comida', icon: '🍽️', label: 'Alimentação', detail: 'Preços da aba Alimentação', amount: sum(['comida']) },
    { id: 'passeios', icon: '📸', label: 'Passeios', detail: o.spots ? `${o.spots} por cidade` : 'nenhum', amount: sum(['passeios']) },
    { id: 'jogos', icon: '🎟️', label: 'Ingressos', detail: `${ms.length} jogo(s)${projTickets ? ' (alguns estimados)' : ''}`, amount: sum(['jogos']) + Math.round(projTickets * (1 + 0.0638)) },
    { id: 'imprevistos', icon: '🧯', label: 'Imprevistos', detail: '10% (câmbio, atrasos, lembranças)', amount: sum(['imprevistos']) + Math.round(projTickets * 0.1) },
  ].filter((l) => l.amount > 0 || l.id === 'voos' || l.id === 'hospedagem');
  const total = lines.reduce((a, l) => a + l.amount, 0);
  for (const x of legs) for (const b of x.est.blockers) if (!blockers.includes(b)) blockers.push(b);
  for (const x of legs) for (const w of x.est.warnings) if (!w.includes('dia(s) de expediente') && !warnings.includes(w)) warnings.push(w);
  const workDays = Array.from(new Set(legs.flatMap((x) => x.est.workDays))).sort((a, b) => a - b);
  const upfrontLegs = legs.filter((x) => x.leg.bookable);
  const upfront = upfrontLegs.reduce((a, x) => a + x.est.lines.filter((l) => ['ida', 'volta', 'hospedagem'].includes(l.id)).reduce((b, l) => b + l.amount, 0), 0);
  const saving = Math.round(upfront * MUNDIAL_PKG.discount);
  const first = legs[0]?.leg.draft;
  const lastLeg = legs[legs.length - 1]?.leg.draft;
  const start = first ? startOfDay(first.start) : 0;
  const end = lastLeg ? startOfDay(lastLeg.start) + lastLeg.nights * DAY : 0;
  const card = legs[0]?.est.money.card ?? 0;
  if (legs.some((x) => x.leg.assumed)) warnings.push('Fases sem sede definida usam Miami como base na estimativa. A cidade e a data (±2 dias) saem quando o torneio avança.');
  if (j.drawn === false) warnings.push('O sorteio dos grupos ainda não saiu: as datas dos jogos do grupo e os adversários são previstos. Dá para reservar assim que o sorteio sair.');
  const route: string[] = [];
  for (const x of legs) if (route[route.length - 1] !== x.leg.draft.cityId) route.push(x.leg.draft.cityId);
  return {
    legs, lines, total, upfront, saving, days: first ? Math.round((end - start) / DAY) + 1 : 0, start, end, travelers: n, perPerson: Math.round(total / n), workDays, blockers, warnings,
    money: { balance: s.finance.balance, card, ok: s.finance.balance + card >= total - saving }, tickets, route,
  };
}

// ---------- Pacote comprado ----------

export interface MundialPass {
  id: string;
  year: number;
  mode: 'time' | 'torcedor';
  /** chaves dos jogos escolhidos (ver mundialJourney) */
  selected: string[];
  covered: string[];
  opts: PassOpts;
  pay: PayMethod;
  planIds: string[];
  fixtureIds: string[];
  lastCity: string | null;
  lastEnd: number;
  returnBooked: boolean;
  status: 'ativo' | 'concluido';
  createdAt: number;
  discount: number;
  /** avisos já dados (não repetir) */
  warned: string[];
  /** período em que você está fora (agenda ocupada para convites) */
  window?: [number, number];
  /** quanto já foi dividido com a galera (Pix) */
  splitTotal?: number;
  log: { t: number; text: string }[];
}

export function ensurePasses(s: GameState): MundialPass[] {
  if (!s.mundialPasses) s.mundialPasses = [];
  return s.mundialPasses;
}
export const activePass = (s: GameState) => ensurePasses(s).find((p) => p.status === 'ativo');

const addLog = (p: MundialPass, s: GameState, text: string) => { p.log.unshift({ t: s.now, text }); p.log = p.log.slice(0, 20); };
const fail = (msg: string) => ({ ok: false, msg });
interface Res { ok: boolean; msg: string }

/** Convida os amigos: cada um decide pelo bolso, pela amizade e pelo trabalho. Devolve quem topou. */
export function inviteCrew(s: GameState, ids: string[], perPerson: number, what: string, fixtureIds: string[] = []): { yes: string[]; no: string[] } {
  ensurePhone(s);
  const r = R(s);
  const yes: string[] = [];
  const no: string[] = [];
  const crews = ensureFriends(s).crews;
  for (const id of ids) {
    const person = s.people.find((x) => x.id === id);
    if (!person) continue;
    const lv = isFriendly(person) ? friendLevel(s, person) : 3;
    const money = perPerson > 6000 ? -0.2 : perPerson > 3500 ? -0.08 : 0.05;
    const chance = clamp(0.3 + person.affinity / 170 + (lv - 1) * 0.06 + money + (person.clubId === s.character.clubId ? 0.1 : 0), 0.08, 0.95);
    const chat = chatForPerson(s, id);
    person.lastContact = s.now;
    if (r.chance(chance)) {
      yes.push(id);
      pushMsg(s, chat, 'me', `Bora pro ${what}? Sai uns ${brl(perPerson)} pra cada um. 🌎⚽`);
      pushMsg(s, chat, id, r.pick(['TÔ DENTRO!! Já separo o passaporte 🛂🔥', 'Bora!! Mundial é uma vez na vida 🙌', 'Fechado, manda a data que eu peço folga!']));
      if (isFriendly(person)) bondGain(s, person, 1);
      for (const fid of fixtureIds) { const c = (crews[fid] ??= []); if (!c.includes(id)) c.push(id); }
    } else {
      no.push(id);
      pushMsg(s, chat, 'me', `Bora pro ${what}? Sai uns ${brl(perPerson)} pra cada um.`);
      pushMsg(s, chat, id, r.pick(['Queria muito, mas tá pesado pro meu bolso agora 😕', 'Não consigo tirar folga nessa data, foi mal!', 'Passo dessa vez, mas me manda foto!']));
    }
  }
  return { yes, no };
}

/** Reserva as etapas que já dá para reservar; devolve quantos trechos e mensagens. */
function bookLegs(s: GameState, p: MundialPass, legs: Leg[], pay: PayMethod): { n: number; msgs: string[]; err?: string; spent: number } {
  const msgs: string[] = [];
  let n = 0;
  let spent = 0;
  for (const leg of legs) {
    const city = cityById(leg.draft.cityId).name;
    const label = leg.matches[0].stage.replace(/ • .*/, '');
    const before = upfrontOf(s, leg.draft);
    const tk = s.tickets.length;
    const r = bookPlan(s, leg.draft, pay, { pkg: MUNDIAL_PKG, groupId: p.id, name: `Mundial ${p.year} — ${city} (${label}${leg.matches.length > 1 ? ' e outros' : ''})` });
    if (!r.ok) return { n, msgs, err: r.msg, spent };
    const plan = ensureTrips(s)[0];
    p.planIds.push(plan.id);
    p.discount += plan.discount ?? 0;
    spent += before - (plan.discount ?? 0) + s.tickets.slice(tk).reduce((a, x) => a + x.price, 0);
    p.covered.push(...leg.keys);
    p.fixtureIds.push(...leg.draft.fixtureIds.filter((id) => !p.fixtureIds.includes(id)));
    p.lastCity = leg.draft.cityId;
    p.lastEnd = startOfDay(leg.draft.start) + leg.draft.nights * DAY;
    if (!leg.draft.oneWay) p.returnBooked = true;
    msgs.push(`${city}: ${fmtDate(leg.draft.start)} a ${fmtDate(p.lastEnd)}`);
    n++;
  }
  if (p.window) p.window[1] = Math.max(p.window[1], p.lastEnd);
  return { n, msgs, spent };
}

const upfrontOf = (s: GameState, d: TripDraft) => estimatePlan(s, d).lines.filter((l) => ['ida', 'volta', 'hospedagem'].includes(l.id)).reduce((a, l) => a + l.amount, 0);

/** Quem racha: só quem está no pacote. */
export const splitters = (o: PassOpts): string[] => (o.split === false ? [] : Array.isArray(o.split) ? o.split.filter((id) => o.companions.includes(id)) : o.companions);

/** Manda a parte de cada um da galera que racha (o valor pago cobre todos os viajantes). */
function splitPassCost(s: GameState, p: MundialPass, amount: number, desc: string) {
  const ids = splitters(p.opts);
  if (!ids.length || amount <= 0) return;
  const n = 1 + p.opts.companions.length;
  const share = amount / n;
  addSplit(s, ids, Math.round(share * (ids.length + 1)), `Mundial ${p.year}: ${desc}`);
  p.splitTotal = (p.splitTotal ?? 0) + Math.round(share * ids.length);
}

/** Compra o pacote: reserva tudo que já está definido e deixa o resto "previsto". */
export function bookMundial(s: GameState, selected: string[], o: PassOpts, pay: PayMethod): Res {
  if (activePass(s)) return fail('Você já tem um pacote do Mundial ativo. Veja em Pacotes › Mundial.');
  const j = mundialJourney(s);
  if (!j) return fail('Sem Mundial no calendário.');
  if (!j.drawn) return fail('O sorteio ainda não saiu. Quando sair, o pacote abre para reserva.');
  const est = estimateMundial(s, j, selected, o);
  if (est.blockers.length) return fail(est.blockers[0]);
  const now = est.legs.filter((x) => x.leg.bookable);
  if (!now.length) return fail('Nenhum jogo reservável agora: aguarde a definição da fase.');
  const check = canPay(s, est.upfront, pay);
  if (!check.ok) return fail(check.error ?? 'Saldo/limite insuficiente.');
  // amigos convidados decidem antes de a compra sair (quem não topa fica de fora e a conta é refeita)
  let crewMsg = '';
  const unconfirmed = o.companions.filter((id) => s.mundialCrew?.members.find((m) => m.personId === id)?.status !== 'topou');
  if (unconfirmed.length) {
    const per = Math.round((est.total - est.saving) / (o.split === false ? 1 : est.travelers));
    const fx = j.matches.map((m) => m.fixtureId).filter((x): x is string => !!x);
    const c0 = inviteCrew(s, unconfirmed, per, `Mundial de Clubes ${j.year}`, fx);
    const c = { yes: [...o.companions.filter((id) => !unconfirmed.includes(id)), ...c0.yes], no: c0.no };
    if (c.no.length) crewMsg = ` ${c.no.map((id) => shortName(s.people.find((x) => x.id === id))).join(', ')} não ${c.no.length > 1 ? 'toparam' : 'topou'}.`;
    o = { ...o, companions: c.yes };
    if (c.no.length) {
      const again = estimateMundial(s, j, selected, o);
      if (again.blockers.length) return fail(again.blockers[0]);
      const ck = canPay(s, again.upfront, pay);
      if (!ck.ok) return fail(ck.error ?? 'Saldo/limite insuficiente.');
    }
  }
  const p: MundialPass = {
    id: uid(s, 'mp'), year: j.year, mode: j.fan ? 'torcedor' : 'time', selected: [...selected], covered: [], opts: structuredClone(o), pay, planIds: [], fixtureIds: [],
    lastCity: null, lastEnd: 0, returnBooked: false, status: 'ativo', createdAt: s.now, discount: 0, warned: [], log: [],
  };
  const r = bookLegs(s, p, now.map((x) => x.leg), pay);
  if (!r.n) return fail(r.err ?? 'Não foi possível reservar.');
  ensurePasses(s).unshift(p);
  addLog(p, s, `Pacote comprado: ${r.msgs.join(' • ')}`);
  p.window = [est.start, Math.max(est.end, p.lastEnd)];
  splitPassCost(s, p, r.spent, 'voos, hotel e ingressos');
  const cleared = clearConflicts(s, p.window[0], p.window[1], j.matches.filter((m) => m.fixtureId).map((m) => m.fixtureId!));
  ensureCrew(s, j.year);
  reactToPass(s, j.year, p.opts.companions, now[0].leg.draft.cityId);
  if (p.opts.companions.length) addLog(p, s, `Galera no pacote: ${p.opts.companions.length} pessoa(s)${splitters(p.opts).length ? `, ${splitters(p.opts).length} rachando no Pix` : ''}.`);
  const pending = selected.filter((k) => !p.covered.includes(k)).length;
  let leave = '';
  if (o.leave) leave = ' ' + requestPassLeave(s, est.start, est.end).msg;
  notify(s, 'Pacote Mundial reservado 🌐', `${r.msgs.join(' • ')}${pending ? `. ${pending} fase(s) entram no pacote quando forem definidas.` : '.'}`, 'viagem');
  const split = splitters(p.opts).length ? ` Racha enviado: ${splitters(p.opts).length} pessoa(s) te pagam a parte por Pix.` : '';
  const conf = cleared ? ` ${cleared} convite(s) na mesma data foram desmarcados.` : '';
  return { ok: true, msg: `Pacote reservado! Desconto de R$ ${p.discount.toLocaleString('pt-BR')}.${pending ? ` ${pending} fase(s) ainda previstas: entram sozinhas quando saírem.` : ''}${crewMsg}${split}${conf}${r.err ? ` Atenção: ${r.err}` : ''}${leave}` };
}

/** Reserva as fases que foram definidas depois da compra (e a volta, quando acabar). */
export function extendPass(s: GameState, p: MundialPass, silent = false): Res {
  const j = mundialJourney(s);
  if (!j) return fail('Sem Mundial no calendário.');
  const home = s.character.homeCityId;
  const ms = j.matches.filter((m) => p.selected.includes(m.key) && !p.covered.includes(m.key));
  let msg = '';
  if (ms.length) {
    let startCity = p.lastCity ?? (s.location.transit ? home : s.location.cityId);
    let continuing = !!p.lastCity && !p.returnBooked;
    const firstDay = startOfDay(ms[0].t);
    // intervalo grande: volta para casa e sai de novo
    if (continuing && firstDay - p.lastEnd > GAP_DAYS * DAY) {
      const r = bookReturn(s, p);
      if (!r.ok) return r;
      startCity = home;
      continuing = false;
    } else if (p.returnBooked) { startCity = home; }
    const legs = legsFor(s, ms, p.opts, { fan: p.mode === 'torcedor', startCity, continuing, lastEnd: p.lastEnd }).filter((l) => l.bookable);
    if (legs.length) {
      const r = bookLegs(s, p, legs, p.pay);
      if (r.n) {
        addLog(p, s, `Fase reservada: ${r.msgs.join(' • ')}`); msg = `Reservado: ${r.msgs.join(' • ')}.`;
        splitPassCost(s, p, r.spent, `nova fase (${legs.map((l) => cityById(l.draft.cityId).name).join(', ')})`);
        if (p.window) clearConflicts(s, p.window[0], p.window[1]);
      }
      if (r.err) return r.n ? { ok: true, msg: `${msg} Falhou: ${r.err}` } : fail(r.err);
    } else if (!silent) return fail('Nenhuma fase nova para reservar.');
  }
  // acabou o que vai ser reservado: compra a volta para casa
  if (!p.returnBooked && p.lastCity && !pendingKeys(s, p).length) {
    const r = bookReturn(s, p);
    if (r.ok) msg += ` ${r.msg}`; else return r;
  }
  return { ok: true, msg: msg.trim() || 'Nada novo para reservar.' };
}

/** Jogos escolhidos que ainda não entraram no pacote e ainda podem acontecer. */
export function pendingKeys(s: GameState, p: MundialPass) {
  const j = mundialJourney(s);
  if (!j) return [];
  return j.matches.filter((m) => p.selected.includes(m.key) && !p.covered.includes(m.key)).map((m) => m.key);
}

/** Volta para casa depois do último jogo (voo de um trecho só). */
function bookReturn(s: GameState, p: MundialPass): Res {
  if (p.returnBooked || !p.lastCity) return { ok: true, msg: '' };
  const home = s.character.homeCityId;
  const day = Math.max(p.lastEnd, startOfDay(s.now));
  const d: TripDraft = {
    cityId: p.lastCity, fromCityId: home, start: day, nights: 0, companions: p.opts.companions, go: 'aviao', stay: 'hotel', food: p.opts.food,
    local: ['app'], rides: 1, spots: [], fixtureIds: [], skipOut: true,
  };
  const cost = upfrontOf(s, d);
  const r = bookPlan(s, d, p.pay, { pkg: MUNDIAL_PKG, groupId: p.id, name: `Mundial ${p.year} — Volta para casa` });
  if (!r.ok) return r;
  const plan = ensureTrips(s)[0];
  p.planIds.push(plan.id);
  p.discount += plan.discount ?? 0;
  splitPassCost(s, p, cost - (plan.discount ?? 0), 'voo de volta');
  if (p.window) p.window[1] = Math.max(p.window[1], day);
  p.returnBooked = true;
  addLog(p, s, 'Voo de volta para casa reservado.');
  return { ok: true, msg: 'Voo de volta para casa reservado.' };
}

/** Cancela o que ainda não foi usado e desativa (as passagens e hotéis seguem em Minhas viagens). */
export function endPass(s: GameState, id: string): Res {
  const p = ensurePasses(s).find((x) => x.id === id);
  if (!p) return fail('Pacote não encontrado.');
  p.status = 'concluido';
  addLog(p, s, 'Pacote encerrado: sem novas reservas automáticas.');
  return { ok: true, msg: 'Pacote encerrado. Passagens e hotéis já reservados continuam em Minhas viagens (cancele lá se quiser).' };
}

export function setPassOpts(s: GameState, id: string, patch: Partial<Pick<PassOpts, 'follow' | 'auto' | 'split'>>): Res {
  const p = ensurePasses(s).find((x) => x.id === id);
  if (!p) return fail('Pacote não encontrado.');
  Object.assign(p.opts, patch);
  return { ok: true, msg: 'Preferência salva.' };
}

/** Marca os jogos de fora de campo que passam a existir como "cobertos" nos trechos já reservados. */
function attachFixtures(s: GameState, p: MundialPass, j: MundialJourney) {
  for (const m of j.matches) {
    if (!m.fixtureId || !p.covered.includes(m.key) || p.fixtureIds.includes(m.fixtureId)) continue;
    p.fixtureIds.push(m.fixtureId);
    for (const id of p.planIds) {
      const plan = ensureTrips(s).find((x) => x.id === id);
      if (plan && plan.draft.cityId === m.cityId && startOfDay(plan.draft.start) <= m.t && m.t < startOfDay(plan.draft.start) + (plan.draft.nights + 1) * DAY && !plan.draft.fixtureIds.includes(m.fixtureId)) plan.draft.fixtureIds.push(m.fixtureId);
    }
  }
}

/** Compra os ingressos dos jogos do pacote assim que a venda abre. */
function buyPassTickets(s: GameState, p: MundialPass) {
  const n = 1 + p.opts.companions.length;
  for (const fid of p.fixtureIds) {
    const f = s.league.fixtures.find((x) => x.id === fid);
    if (!f || f.played || s.tickets.some((t) => t.fixtureId === fid && t.status === 'valido') || !salesOpen(s, f)) continue;
    const sec = sectorsFor(s, f).sort((a, b) => a.price - b.price)[0];
    if (!sec) continue;
    const city = cityById(venueOf(f).cityId);
    const r = buyTicket(s, f, sec.id, Math.min(6, n), p.opts.companions, city.metro ? 'metro' : 'uber', p.pay);
    if (r.ok) { splitPassCost(s, p, s.tickets[s.tickets.length - 1].price, `ingressos ${shortOf(f.home)} x ${shortOf(f.away)}`); addLog(p, s, `Ingresso comprado: ${shortOf(f.home)} x ${shortOf(f.away)}.`); notify(s, 'Ingresso do pacote 🎟️', `${shortOf(f.home)} x ${shortOf(f.away)} (${fmtDate(f.kickoff)}) — ${sec.name}.`, 'jogo'); }
    else if (!p.warned.includes(`t:${fid}`)) {
      p.warned.push(`t:${fid}`);
      notify(s, 'Pacote Mundial: ingresso não comprado', `${shortOf(f.home)} x ${shortOf(f.away)}: ${r.msg} Compre em Meu Time.`, 'perigo');
    }
  }
}

/** Rodado à meia-noite: ingressos, fases novas, time eliminado e volta para casa. */
export function mundialPassDaily(s: GameState) {
  const passes = s.mundialPasses;
  if (!passes?.length) return;
  for (const p of passes) {
    if (p.status !== 'ativo') continue;
    const j = mundialJourney(s);
    if (!j || j.year !== p.year) {
      if (!j || j.year > p.year) { p.status = 'concluido'; addLog(p, s, 'Mundial terminou: pacote concluído.'); closeCrew(s, p); }
      continue;
    }
    attachFixtures(s, p, j);
    // seu time caiu
    if (p.mode === 'time' && j.fan) {
      if (p.opts.follow && !j.finished) {
        p.mode = 'torcedor';
        p.selected = [...p.covered, 'ko:Final'];
        addLog(p, s, 'Seu time caiu: seguindo até a final como torcedor.');
        notify(s, 'Seu time caiu 😢', 'O pacote agora segue até a final do Mundial como torcedor (volta para casa só depois dela).', 'info');
      } else {
        p.selected = p.selected.filter((k) => p.covered.includes(k));
        addLog(p, s, 'Seu time caiu: pacote encerra nos jogos já reservados.');
        notify(s, 'Seu time caiu 😢', 'As fases seguintes saem do pacote. As reservas já feitas continuam.', 'info');
      }
    }
    // fase nova definida
    const fresh = j.matches.filter((m) => p.selected.includes(m.key) && !p.covered.includes(m.key) && (m.status === 'definido' || (p.mode === 'torcedor' && m.cityId)));
    if (fresh.length) {
      if (p.opts.auto) {
        const r = extendPass(s, p, true);
        if (r.ok && r.msg !== 'Nada novo para reservar.') notify(s, 'Pacote Mundial atualizado 🌐', r.msg, 'viagem');
        else if (!r.ok && !p.warned.includes(`x:${fresh[0].key}`)) {
          p.warned.push(`x:${fresh[0].key}`);
          notify(s, 'Pacote Mundial: fase não reservada', `${fresh[0].stage}: ${r.msg} Reserve em Pacotes › Mundial.`, 'perigo');
        }
      } else if (!p.warned.includes(`n:${fresh[0].key}`)) {
        p.warned.push(`n:${fresh[0].key}`);
        notify(s, 'Nova fase do Mundial definida', `${fresh[0].stage}: ${fresh[0].label} em ${cityById(fresh[0].cityId!).name}. Reserve em Pacotes › Mundial.`, 'viagem');
      }
    } else if (!p.returnBooked && p.lastCity && !pendingKeys(s, p).length && p.opts.auto) {
      extendPass(s, p, true);
    }
    buyPassTickets(s, p);
    passCrewDaily(s, p);
    if (j.finished || (p.returnBooked && s.now > p.lastEnd + 2 * DAY && !pendingKeys(s, p).length)) { p.status = 'concluido'; addLog(p, s, 'Pacote concluído.'); closeCrew(s, p); }
  }
}

/** Galera durante a viagem: encontros nas cidades do pacote. */
function passCrewDaily(s: GameState, p: MundialPass) {
  if (s.location.transit) return;
  const here = s.location.cityId;
  if (here === s.character.homeCityId) return;
  const inPass = p.planIds.some((id) => ensureTrips(s).find((x) => x.id === id)?.draft.cityId === here);
  if (inPass) crewOnCity(s, p.year, here);
}

/** Fim do pacote: racha o que foi gasto no dia a dia (locomoção) e registra a memória com a galera. */
function closeCrew(s: GameState, p: MundialPass) {
  const local = p.planIds.reduce((a, id) => a + (ensureTrips(s).find((x) => x.id === id)?.localSpent ?? 0), 0);
  if (!p.warned.includes('split:local')) { p.warned.push('split:local'); splitPassCost(s, p, local, 'locomoção nas cidades'); }
  crewOnEnd(s, p.year, p.opts.companions);
}

// ---------- Trabalho ----------

/** Pede férias (se couberem) e folgas para o período da viagem. */
export function requestPassLeave(s: GameState, from: number, to: number): Res {
  const j = s.job;
  if (!j) return { ok: true, msg: 'Sem emprego: nada a pedir no trabalho.' };
  const a = startOfDay(from);
  const b = startOfDay(to);
  const days: number[] = [];
  for (let t = a; t <= b; t += DAY) if (shiftOn(j, t)) days.push(t);
  if (!days.length) return { ok: true, msg: 'Nenhum dia de expediente no período.' };
  const span = Math.round((b - a) / DAY) + 1;
  const parts: string[] = [];
  let covered = 0;
  const left = vacationLeft(s);
  if (left > 0 && a - startOfDay(s.now) >= 7 * DAY) {
    const dd = Math.min(left, span);
    const r = requestVacation(s, a, dd);
    if (r.ok) { covered = dd; parts.push(`férias de ${dd} dia(s)`); } else parts.push(r.msg);
  }
  const rest = days.filter((t) => t >= a + covered * DAY);
  let ok = 0;
  for (const t of rest) if (requestDayOff(s, t).ok) ok++;
  if (rest.length) parts.push(`${ok}/${rest.length} folga(s) aprovada(s)`);
  const denied = rest.length - ok;
  return { ok: denied === 0, msg: `Trabalho: ${parts.join(', ')}.${denied ? ` ${denied} dia(s) sem folga: vão contar falta.` : ''}` };
}

// ---------- Meta de poupança ----------

export function passGoalTarget(est: PassEstimate) {
  return Math.round(est.total - est.saving);
}

/** Documentos para entrar nos EUA na data de ida. */
export const docsStatus = (s: GameState, t: number) => docCheck(s, t, 'Estados Unidos');

/** Chama amigos para um pacote já comprado: valem para as próximas fases, ingressos e a volta. */
export function addPassCrew(s: GameState, id: string, ids: string[]): Res {
  const p = ensurePasses(s).find((x) => x.id === id);
  if (!p || p.status !== 'ativo') return fail('Pacote não encontrado.');
  const fresh = ids.filter((x) => !p.opts.companions.includes(x));
  if (!fresh.length) return fail('Escolha amigos que ainda não estão no pacote.');
  if (p.opts.companions.length + fresh.length > 5) return fail('No máximo 5 acompanhantes.');
  const j = mundialJourney(s);
  const fx = (j?.matches ?? []).map((m) => m.fixtureId).filter((x): x is string => !!x);
  const per = Math.round(est0(s, p) / (p.opts.companions.length + fresh.length + 1));
  const c = inviteCrew(s, fresh, per, `Mundial de Clubes ${p.year}`, fx);
  if (!c.yes.length) return fail('Ninguém topou entrar agora.');
  p.opts.companions.push(...c.yes);
  addLog(p, s, `${c.yes.map((i) => shortName(s.people.find((x) => x.id === i))).join(', ')} entrou(aram) no pacote (vale para as próximas fases e ingressos).`);
  return { ok: true, msg: `${c.yes.length} amigo(s) toparam! Entram nas próximas fases${p.opts.split ? ' e dividem os custos por Pix' : ''}. Reservas já feitas continuam como estavam.` };
}

/** Custo estimado das fases que ainda faltam reservar (para o convite mostrar o valor por pessoa). */
function est0(s: GameState, p: MundialPass) {
  const j = mundialJourney(s);
  if (!j) return 0;
  const keys = j.matches.filter((m) => p.selected.includes(m.key) && !p.covered.includes(m.key)).map((m) => m.key);
  if (!keys.length) return 0;
  const e = estimateMundial(s, j, keys, p.opts);
  return e.total - e.saving;
}
