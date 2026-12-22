// Ingressos de outros times: qualquer jogo do calendário (Brasileirão, Série B, estaduais, Copa do Brasil,
// Libertadores, Sul-Americana, Champions, Mundial, seleções...) pode ser visto pela TV ou no estádio, mesmo
// que o seu clube não jogue. Aqui ficam a lista filtrável e a logística de cada jogo (como ir, quanto custa,
// documentos, vendas, folga do trabalho, outros jogos na mesma cidade e conflito com seu time).
import { cityById, haversineKm, roadKm } from '../data/cities';
import { clubById } from '../data/clubs';
import { COUNTRIES } from '../data/international';
import { salesOpen, salesOpenAt, sectorsFor } from './actions';
import { docCheck } from './abroad';
import { compLabel, isClassic, isFinal } from './league';
import { DAY, HOUR, weekday } from './time';
import { MIN_FLIGHT_KM } from './travel';
import { venueOf } from './world';
import { shiftOn } from './work';
import type { Competition, Fixture, GameState } from './types';

export type CompGroup = 'todas' | 'mundo' | 'feminino' | 'americas' | 'nacional' | 'copas' | 'continental' | 'fifa' | 'europa' | 'ligas' | 'copas-eu' | 'selecoes' | 'amistosos';

/** Grupos de campeonato do filtro (cada um lista as competições internas). */
export const COMP_GROUPS: { id: CompGroup; label: string; emoji: string; comps: Competition[] }[] = [
  { id: 'todas', label: 'Todos', emoji: '🌎', comps: [] },
  { id: 'nacional', label: 'Brasileirão e Séries B, C e D', emoji: '🇧🇷', comps: ['brasileirao', 'serie-b', 'serie-c', 'serie-d'] },
  { id: 'copas', label: 'Estaduais e Copas', emoji: '🏆', comps: ['estadual', 'copa', 'supercopa', 'nordeste', 'verde', 'copinha'] },
  { id: 'feminino', label: 'Feminino e Sub-20', emoji: '👩‍🦰', comps: ['fem-a1', 'fem-a2', 'fem-lib', 'sub20', 'copa-sub20', 'sub17', 'lib-sub20', 'copa-fem'] },
  { id: 'americas', label: 'Argentina e Uruguai', emoji: '🇦🇷', comps: ['argentina', 'uruguai', 'copa-arg', 'copa-uru', 'colombia', 'chile', 'paraguai', 'mexico', 'mls'] },
  { id: 'mundo', label: 'Ligas do mundo (Arábia, Holanda, Turquia, Japão)', emoji: '🌐', comps: ['arabia', 'holanda', 'turquia', 'japao'] },
  { id: 'continental', label: 'Libertadores e Sula', emoji: '🌎', comps: ['libertadores', 'sulamericana', 'recopa'] },
  { id: 'europa', label: 'Champions e Europa', emoji: '⭐', comps: ['champions', 'europa', 'conference', 'super-uefa'] },
  { id: 'ligas', label: 'Ligas da Europa', emoji: '🌍', comps: ['premier', 'laliga', 'calcio', 'bundesliga', 'ligue1', 'liga-pt', 'super-eng', 'super-esp', 'super-ita', 'super-ger', 'super-fra', 'super-por'] },
  { id: 'copas-eu', label: 'Copas nacionais da Europa', emoji: '🏆', comps: ['fa-cup', 'copa-rey', 'coppa', 'dfb-pokal', 'coupe', 'taca'] },
  { id: 'fifa', label: 'Mundial e Intercontinental', emoji: '🌍', comps: ['mundial', 'intercontinental'] },
  { id: 'selecoes', label: 'Seleções', emoji: '🇧🇷', comps: ['selecoes'] },
  { id: 'amistosos', label: 'Supercopas, verão e Datas FIFA', emoji: '🤝', comps: ['amistoso'] },
];

export type WhereFilter = 'todos' | 'perto' | 'brasil' | 'exterior';
export type SortBy = 'data' | 'destaque' | 'preco' | 'perto';

export interface GameFilter {
  group: CompGroup;
  where: WhereFilter;
  /** quantos dias à frente */
  days: number;
  /** só jogos com venda de ingresso aberta */
  openOnly: boolean;
  /** só jogos em dia sem expediente */
  freeDays: boolean;
  sort: SortBy;
  /** texto livre: clube, cidade ou estádio */
  q: string;
}

export const DEFAULT_FILTER: GameFilter = { group: 'todas', where: 'todos', days: 30, openOnly: false, freeDays: false, sort: 'data', q: '' };

export interface TripEstimate {
  mode: 'local' | 'estrada' | 'voo';
  km: number;
  /** horas de viagem (só ida) */
  hours: number;
  /** ida e volta, por pessoa, estimativa grosseira (o planejador calcula o valor exato) */
  cost: number;
  /** noites de hotel recomendadas */
  nights: number;
}

export interface GameRow {
  f: Fixture;
  label: string;
  stadium: string;
  cityId: string;
  cityName: string;
  country: string;
  flag: string;
  tv: boolean;
  ticket: boolean;
  salesAt: number;
  salesOpen: boolean;
  /** menor preço de ingresso */
  price: number;
  trip: TripEstimate;
  /** documento exigido (passaporte, visto...) e se você já tem */
  docs: { ok: boolean; msg: string } | null;
  workDay: boolean;
  /** avisos de logística (conflito, expediente, antecedência) */
  alerts: { tone: 'warn' | 'bad' | 'good'; text: string }[];
  /** outros jogos na mesma cidade em até 3 dias (dá para montar um roteiro) */
  cluster: Fixture[];
  hot: number;
}

const fromCity = (s: GameState) => (s.location.transit ? s.character.homeCityId : s.location.cityId);

/** Estimativa de ida e volta até a cidade do jogo (carro/ônibus até 650 km, avião acima, como no planejador). */
export function estimateTrip(from: string, to: string): TripEstimate {
  if (from === to) return { mode: 'local', km: 0, hours: 0.5, cost: 30, nights: 0 };
  const a = cityById(from);
  const b = cityById(to);
  const dist = haversineKm(a, b);
  const road = roadKm(from, to);
  const intl = a.country !== b.country;
  const sameRoadBloc = ['Brasil', 'Argentina', 'Uruguai', 'Paraguai', 'Chile'];
  const byRoad = dist < MIN_FLIGHT_KM || (!intl && dist < 650) || (intl && dist < 1300 && sameRoadBloc.includes(a.country) && sameRoadBloc.includes(b.country));
  if (byRoad) {
    return { mode: 'estrada', km: road, hours: Math.round((road / 75) * 10) / 10 + (intl ? 1.5 : 0), cost: Math.round(2 * (road * 0.38 + (intl ? 60 : 0))), nights: road > 300 ? 1 : 0 };
  }
  const one = (170 + Math.min(dist, 4000) * 0.42 + Math.max(0, dist - 4000) * 0.16) * (intl ? 1.3 : 1) + (intl ? 95 : 0);
  const hours = Math.round((dist / 750 + 2.7 + (intl ? 0.7 : 0)) * 10) / 10;
  return { mode: 'voo', km: Math.round(dist), hours, cost: Math.round(2 * one), nights: intl || dist > 1500 ? 2 : 1 };
}

const FLAGS: Record<string, string> = { Brasil: '🇧🇷' };
export const flagOf = (country: string) => FLAGS[country] ?? COUNTRIES[country]?.flag ?? '🌍';

const isWorkDay = (s: GameState, f: Fixture) => {
  const w = s.job ? shiftOn(s.job, f.kickoff) : null;
  // o jogo cai dentro do expediente ou a menos de 2h do fim dele
  return !!w && f.kickoff < w[1] + 2 * HOUR && f.kickoff + 2 * HOUR > w[0];
};

function hotness(s: GameState, f: Fixture): number {
  const L = s.league;
  let v = ((L.strength[f.home] ?? 60) + (L.strength[f.away] ?? 60)) / 2 - 55;
  if (isClassic(f)) v += 14;
  if (isFinal(f)) v += 30;
  else if (f.stage) v += 8;
  if (f.comp === 'champions' || f.comp === 'europa' || f.comp === 'libertadores' || f.comp === 'mundial') v += 6;
  if (f.comp === 'selecoes') v += 10;
  return Math.round(v);
}

/** Linha completa de um jogo (preço, logística, avisos). */
export function gameRow(s: GameState, f: Fixture, all: Fixture[] = s.league.fixtures): GameRow {
  const v = venueOf(f);
  const city = cityById(v.cityId);
  const from = fromCity(s);
  const trip = estimateTrip(from, v.cityId);
  const open = salesOpen(s, f);
  const price = Math.min(...sectorsFor(s, f).map((x) => x.price));
  const docs = city.country !== 'Brasil' ? docCheck(s, f.kickoff, city.country) : null;
  const alerts: GameRow['alerts'] = [];
  const my = s.character.clubId;
  const work = isWorkDay(s, f);
  if (work && trip.mode !== 'local') alerts.push({ tone: 'warn', text: 'Dia de expediente: peça folga, férias ou use o banco de horas.' });
  else if (work) alerts.push({ tone: 'warn', text: 'Cai no seu horário de trabalho.' });
  if (docs && !docs.ok) alerts.push({ tone: 'bad', text: docs.msg });
  const mine = all.find((x) => (x.home === my || x.away === my) && !x.played && Math.abs(x.kickoff - f.kickoff) < (trip.mode === 'local' ? 5 : trip.hours + 12) * HOUR);
  if (mine) alerts.push({ tone: 'bad', text: `Conflita com ${clubById(mine.home).short} x ${clubById(mine.away).short}, jogo do seu time.` });
  const tk = s.tickets.find((t) => t.status === 'valido' && t.fixtureId !== f.id && (() => { const x = all.find((y) => y.id === t.fixtureId); return !!x && Math.abs(x.kickoff - f.kickoff) < 6 * HOUR; })());
  if (tk) alerts.push({ tone: 'bad', text: 'Você já tem ingresso para outro jogo nesse horário.' });
  if (!open) {
    const days = Math.ceil((salesOpenAt(s, f) - s.now) / DAY);
    alerts.push({ tone: 'warn', text: `Vendas abrem em ${days} dia(s).` });
  } else if (f.kickoff - s.now < 2 * DAY && trip.mode === 'voo') alerts.push({ tone: 'warn', text: 'Pouco tempo: passagem de última hora é mais cara.' });
  if (trip.mode !== 'local' && trip.hours > 6) alerts.push({ tone: 'good', text: `Chegue na véspera: ${trip.nights} noite(s) de hotel evitam correria.` });
  const cluster = all.filter((x) => x.id !== f.id && !x.played && Math.abs(x.kickoff - f.kickoff) <= 3 * DAY && venueOf(x).cityId === v.cityId && x.home !== my && x.away !== my);
  if (cluster.length) alerts.push({ tone: 'good', text: `Mais ${cluster.length} jogo(s) em ${city.name} em até 3 dias: monte um roteiro.` });
  return {
    f, label: compLabel(f), stadium: v.stadium, cityId: v.cityId, cityName: city.name, country: city.country, flag: flagOf(city.country),
    tv: !!s.tvPicks?.includes(f.id), ticket: s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido'),
    salesAt: salesOpenAt(s, f), salesOpen: open, price, trip, docs, workDay: work, alerts, cluster, hot: hotness(s, f),
  };
}

/** Jogos de outros clubes que podem ser vistos agora, já filtrados e ordenados. */
export function listOtherGames(s: GameState, flt: GameFilter = DEFAULT_FILTER, limit = 80): GameRow[] {
  const my = s.character.clubId;
  const comps = COMP_GROUPS.find((g) => g.id === flt.group)?.comps ?? [];
  const from = fromCity(s);
  const fromCountry = cityById(from).country;
  const q = flt.q.trim().toLowerCase();
  // só os jogos perto da janela pesquisada: conflitos e roteiros olham no máximo 3 dias para os lados
  const all = s.league.fixtures.filter((f) => !f.played && f.kickoff > s.now - 4 * DAY && f.kickoff <= s.now + (flt.days + 4) * DAY);
  const rows: GameRow[] = [];
  for (const f of all) {
    if (f.played || f.kickoff <= s.now || f.kickoff > s.now + flt.days * DAY) continue;
    if (f.home === my || f.away === my) continue;
    if (comps.length && !comps.includes(f.comp)) continue;
    const v = venueOf(f);
    const city = cityById(v.cityId);
    if (flt.where === 'brasil' && city.country !== 'Brasil') continue;
    if (flt.where === 'exterior' && city.country === fromCountry) continue;
    if (flt.where === 'perto' && (city.country !== fromCountry || roadKm(from, v.cityId) > 400)) continue;
    if (q) {
      const hay = `${clubById(f.home).name} ${clubById(f.away).name} ${v.stadium} ${city.name}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    rows.push(gameRow(s, f, all));
  }
  let out = rows;
  if (flt.openOnly) out = out.filter((r) => r.salesOpen);
  if (flt.freeDays) out = out.filter((r) => !r.workDay);
  const by: Record<SortBy, (a: GameRow, b: GameRow) => number> = {
    data: (a, b) => a.f.kickoff - b.f.kickoff,
    destaque: (a, b) => b.hot - a.hot || a.f.kickoff - b.f.kickoff,
    preco: (a, b) => a.price + a.trip.cost - (b.price + b.trip.cost) || a.f.kickoff - b.f.kickoff,
    perto: (a, b) => a.trip.km - b.trip.km || a.f.kickoff - b.f.kickoff,
  };
  return out.sort(by[flt.sort]).slice(0, limit);
}

export const weekdayName = (t: number) => ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][weekday(t)];
