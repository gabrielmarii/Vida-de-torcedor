// Álbum da vida: a retrospectiva de cada temporada (jogos, pessoas, viagens, decisões e fotos).
// O calendário e os jogos são refeitos na virada da temporada, então yearbookDraft tira a "foto"
// dos dados antes de closeSeason e yearbookClose guarda o álbum pronto em s.yearbooks.
// Só lê o que os outros sistemas já registram (matchLog, Memórias, Enredo, arcos, álbum de fotos).
import { scriptById, type ArcTone } from '../data/arcs';
import { clubById } from '../data/clubs';
import { shortName } from './people';
import { publishPost } from './phone';
import { PLOTS } from './saga';
import { myResult } from './stats';
import { dateParts, mk } from './time';
import type { Fixture, GameState, SeasonRecord } from './types';
import { notify } from './util';
import { venueOf } from './world';

export interface BookGame { label: string; score: string; place: string; t: number; result: 'V' | 'E' | 'D'; stadium: boolean }
export interface BookPerson { id: string; name: string; emoji: string; games: number; trips: number }
export interface BookMoment { t: number; title: string; desc: string; art: string; hue: number }
export interface BookPhoto { title: string; place: string; art: string; hue: number }
export interface BookChoice { t: number; emoji: string; who: string; text: string; tone: ArcTone }

export interface Yearbook {
  year: number;
  clubId: string;
  /** false enquanto a temporada está em andamento */
  closed: boolean;
  headline: string;
  pos?: number;
  pts?: number;
  division?: string;
  titles: string[];
  games: { seen: number; stadium: number; v: number; e: number; d: number; goals: number };
  best?: BookGame;
  worst?: BookGame;
  stadiums: string[];
  trips: number;
  km: number;
  spent: number;
  people: BookPerson[];
  moments: BookMoment[];
  photos: BookPhoto[];
  choices: BookChoice[];
  plot?: { name: string; emoji: string; outcome: string };
  /** dedicatória escrita pelo jogador */
  note?: string;
  posted?: boolean;
}

export interface YearbooksState { books: Yearbook[] }

const MAX_BOOKS = 40;
interface Res { ok: boolean; msg: string }

const inYear = (year: number) => { const a = mk(year, 1, 1), b = mk(year + 1, 1, 1); return (t: number) => t >= a && t < b; };

/** Parte que vem de registros com data (pode ser refeita a qualquer momento). */
function dated(s: GameState, year: number): Pick<Yearbook, 'trips' | 'km' | 'spent' | 'moments' | 'photos' | 'choices'> {
  const on = inYear(year);
  const trips = (s.bookings ?? []).filter((b) => b.status === 'concluida' && on(b.actualArrive));
  let spent = 0;
  for (const [k, row] of Object.entries(s.lifeUp?.cat ?? {})) if (k.startsWith(`${year}-`)) spent += row.futebol ?? 0;
  const weight: Record<string, number> = { titulo: 5, vida: 4, estadio: 3, viagem: 3, clube: 2 };
  const moments = (s.memories ?? []).filter((m) => on(m.t))
    .sort((a, b) => (weight[b.category] ?? 1) - (weight[a.category] ?? 1) || b.t - a.t).slice(0, 6)
    .sort((a, b) => a.t - b.t).map(({ t, title, desc, art, hue }) => ({ t, title, desc, art, hue }));
  const photos = (s.album ?? []).filter((p) => on(p.t))
    .sort((a, b) => Number(!!b.fav) - Number(!!a.fav) || b.quality - a.quality).slice(0, 6)
    .map((p) => ({ title: p.caption || p.title, place: p.place, art: p.art, hue: p.hue }));
  const choices: BookChoice[] = [];
  for (const a of s.arcs?.list ?? []) {
    for (const x of a.steps) if (on(x.t)) choices.push({ t: x.t, emoji: x.emoji, who: a.who, text: x.mark, tone: x.tone });
    if (a.end && !a.end.cut && on(a.end.t)) choices.push({ t: a.end.t, emoji: a.end.emoji, who: a.who, text: `${scriptById(a.script)?.name ?? 'História'}: ${a.end.title}`, tone: a.end.tone });
  }
  choices.sort((a, b) => a.t - b.t);
  return { trips: trips.length, km: Math.round(trips.reduce((n, b) => n + b.option.distanceKm, 0)), spent: Math.round(spent), moments, photos, choices: choices.slice(-8) };
}

function headline(b: Yearbook): string {
  if (b.titles.length) return `O ano em que ${b.titles.length > 1 ? 'as taças vieram' : 'a taça veio'}`;
  if (b.closed && b.pos && b.division === 'A' && b.pos > 16) return 'O ano em que a gente caiu junto';
  if (b.games.stadium >= 15) return 'O ano em que a arquibancada virou casa';
  if (b.trips >= 8) return 'O ano da estrada';
  if (b.choices.length >= 4) return 'O ano das pessoas';
  if (b.games.v > b.games.d) return 'Um ano para lembrar sorrindo';
  if (b.games.seen > 0) return 'Um ano de amor sem garantia';
  return 'Um ano começando a história';
}

/** Monta o álbum com o que existe agora (jogos do calendário atual inclusive). */
export function yearbookDraft(s: GameState, year = s.league.season): Yearbook {
  const me = s.character.clubId;
  const fx = new Map<string, Fixture>();
  for (const f of s.league.fixtures) if (f.played && (f.home === me || f.away === me)) fx.set(f.id, f);
  const games = { seen: 0, stadium: 0, v: 0, e: 0, d: 0, goals: 0 };
  const stadiums = new Set<string>();
  let best: BookGame | undefined, worst: BookGame | undefined, bs = -Infinity, ws = -Infinity;
  const count = new Map<string, { games: number; trips: number }>();
  const bump = (id: string, k: 'games' | 'trips') => { const c = count.get(id) ?? { games: 0, trips: 0 }; c[k]++; count.set(id, c); };
  const together = new Map(s.tickets.filter((t) => t.status === 'usado').map((t) => [t.fixtureId, t.companions]));
  const on = inYear(year);
  for (const m of s.matchLog) {
    if (m.how === 'perdeu' || !on(m.t)) continue;
    const f = fx.get(m.fixtureId);
    const r = f && myResult(s, f);
    if (!f || !r) continue;
    const at = m.how === 'estadio';
    games.seen++;
    games[r === 'V' ? 'v' : r === 'E' ? 'e' : 'd']++;
    const gf = f.home === me ? f.hg : f.ag, ga = f.home === me ? f.ag : f.hg;
    games.goals += gf;
    const place = venueOf(f).stadium;
    if (at) { games.stadium++; stadiums.add(place); for (const id of together.get(f.id) ?? []) bump(id, 'games'); }
    // o jogo do ano pesa saldo, gols, mata-mata e ter estado lá
    const score = (gf - ga) * 2 + gf + (f.stage ? 3 : 0) + (f.stage === 'Final' ? 8 : 0) + (at ? 4 : 0);
    const pain = (ga - gf) * 2 + (f.stage ? 3 : 0) + (f.stage === 'Final' ? 8 : 0) + (at ? 2 : 0);
    const g: BookGame = { label: `${clubById(f.home).name} x ${clubById(f.away).name}`, score: `${f.hg} x ${f.ag}${f.pens ? ` (${f.pens[0]} x ${f.pens[1]} pên.)` : ''}`, place, t: f.kickoff, result: r, stadium: at };
    if (r === 'V' && score > bs) { bs = score; best = g; }
    if (r === 'D' && pain > ws) { ws = pain; worst = g; }
  }
  for (const b of s.bookings) if (b.status === 'concluida' && on(b.actualArrive)) for (const id of b.companions) bump(id, 'trips');
  const people: BookPerson[] = [...count].map(([id, c]) => ({ id, p: s.people.find((x) => x.id === id), c })).filter((x) => x.p)
    .sort((a, b) => b.c.games + b.c.trips - a.c.games - a.c.trips).slice(0, 4)
    .map(({ id, p, c }) => ({ id, name: shortName(p!), emoji: p!.emoji, games: c.games, trips: c.trips }));
  const sp = s.saga?.season?.year === year ? s.saga.season : undefined;
  const b: Yearbook = {
    year, clubId: me, closed: false, headline: '', titles: [], games, best, worst, stadiums: [...stadiums], people, ...dated(s, year),
    ...(sp ? { plot: { name: PLOTS[sp.plot].name, emoji: PLOTS[sp.plot].emoji, outcome: sp.chapters.at(-1)?.text ?? PLOTS[sp.plot].blurb } } : {}),
  };
  b.headline = headline(b);
  return b;
}

/** Fecha o álbum da temporada com a classificação e os títulos. Chamado depois de closeSeason. */
export function yearbookClose(s: GameState, draft: Yearbook, rec: SeasonRecord) {
  const y = (s.yearbooks ??= { books: [] });
  if (y.books.some((b) => b.year === draft.year)) return;
  const past = s.saga?.past.find((x) => x.year === draft.year);
  const b: Yearbook = {
    ...draft, ...dated(s, draft.year), closed: true, pos: rec.myClubPos, pts: rec.myClubPts, division: rec.myDivision ?? 'A',
    titles: (s.league.titles[draft.clubId] ?? []).filter((x) => x.endsWith(` ${draft.year}`)),
    ...(past ? { plot: { name: past.title, emoji: PLOTS[past.plot].emoji, outcome: past.outcome } } : {}),
  };
  b.headline = headline(b);
  y.books.unshift(b);
  if (y.books.length > MAX_BOOKS) y.books.length = MAX_BOOKS;
  notify(s, `Seu álbum de ${b.year} ficou pronto 📔`, `"${b.headline}". Reviva a temporada em Perfil › Vida › Álbum › Álbum da vida.`, 'sucesso');
}

/** Em 1º de janeiro, completa o álbum com o que aconteceu entre o fim da temporada e o Réveillon. */
export function yearbookDaily(s: GameState) {
  const d = dateParts(s.now);
  if (d.m !== 1 || d.d !== 1) return;
  const b = s.yearbooks?.books.find((x) => x.year === d.y - 1);
  if (b) Object.assign(b, dated(s, b.year));
}

/** Álbuns para mostrar: a temporada em andamento e as encerradas (somente leitura). */
export function yearbooksView(s: GameState): Yearbook[] {
  const done = s.yearbooks?.books ?? [];
  const cur = done.some((b) => b.year === s.league.season) ? [] : [yearbookDraft(s)];
  return [...cur, ...done];
}

export function setBookNote(s: GameState, year: number, text: string): Res {
  const b = s.yearbooks?.books.find((x) => x.year === year);
  if (!b) return { ok: false, msg: 'A dedicatória abre quando a temporada termina.' };
  b.note = text.trim().slice(0, 140) || undefined;
  return { ok: true, msg: 'Dedicatória salva.' };
}

/** Posta a retrospectiva na Fotorcida (uma vez por temporada encerrada). */
export function postYearbook(s: GameState, year: number): Res {
  const b = s.yearbooks?.books.find((x) => x.year === year);
  if (!b) return { ok: false, msg: 'Espere a temporada terminar para postar a retrospectiva.' };
  if (b.posted) return { ok: false, msg: 'Você já postou essa retrospectiva.' };
  const res = publishPost(s, null, `Meu ${b.year}: ${b.headline.toLowerCase()}. ${b.games.seen} jogos, ${b.games.v} vitórias e ${b.trips} viagens 📔`, 'resenha');
  if (res.ok) b.posted = true;
  return res;
}
