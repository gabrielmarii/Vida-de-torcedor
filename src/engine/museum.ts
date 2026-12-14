// Museu do Futebol: linha do tempo de cada partida histórica e filtros do acervo.
// O replay anda numa "linha" contínua u (minutos de jogo, com os acréscimos dentro); tudo aqui é puro.
import { MUSEUM, type MuseumEvent, type MuseumMatch } from '../data/museum';
import { clubById } from '../data/clubs';
import type { GameState } from './types';
import { recordMemory, clubHue } from './memories';

export interface Period {
  id: '1T' | '1X' | '2T' | '2X' | 'P1' | 'P2';
  /** início na linha u */
  start: number;
  len: number;
  /** minuto exibido no começo do período */
  min0: number;
  plus: boolean;
  /** pausa (intervalo) ao final */
  breakAfter?: string;
}

export interface Timeline {
  periods: Period[];
  total: number;
  /** eventos já posicionados */
  events: (MuseumEvent & { u: number })[];
  /** placar depois de cada gol */
  scores: [number, number][];
}

const maxExtra = (m: MuseumMatch, min: number) => m.events.filter((e) => e.min === min).reduce((a, e) => Math.max(a, e.extra ?? 0), 0);

export function buildTimeline(m: MuseumMatch): Timeline {
  const s1 = maxExtra(m, 45), s2 = maxExtra(m, 90);
  const periods: Period[] = [];
  let u = 0;
  const add = (p: Omit<Period, 'start'>) => { periods.push({ ...p, start: u }); u += p.len; };
  add({ id: '1T', len: 45, min0: 0, plus: false });
  if (s1 > 0) add({ id: '1X', len: s1, min0: 45, plus: true });
  periods[periods.length - 1].breakAfter = 'Intervalo';
  add({ id: '2T', len: 45, min0: 45, plus: false });
  if (s2 > 0) add({ id: '2X', len: s2, min0: 90, plus: true });
  if (m.et) {
    periods[periods.length - 1].breakAfter = 'Fim do tempo normal';
    add({ id: 'P1', len: 15, min0: 90, plus: false });
    periods[periods.length - 1].breakAfter = 'Intervalo da prorrogação';
    add({ id: 'P2', len: 15, min0: 105, plus: false });
  }
  const at = (e: MuseumEvent) => {
    if (e.extra) {
      const p = periods.find((x) => x.plus && x.min0 === e.min);
      return p ? p.start + Math.min(e.extra, p.len) : 0;
    }
    const p = periods.find((x) => !x.plus && e.min > x.min0 && e.min <= x.min0 + x.len)!;
    return p.start + (e.min - p.min0);
  };
  const events = m.events.map((e) => ({ ...e, u: at(e) })).sort((a, b) => a.u - b.u);
  let sc: [number, number] = [0, 0];
  const scores: [number, number][] = [];
  for (const e of events) {
    if (e.kind === 'gol') sc = e.side === 'home' ? [sc[0] + 1, sc[1]] : [sc[0], sc[1] + 1];
    scores.push(sc);
  }
  return { periods, total: u, events, scores };
}

/** Texto do relógio ("34'", "45+4'", "ET") para a posição u. */
export function clockLabel(t: Timeline, u: number): string {
  const p = [...t.periods].reverse().find((x) => u > x.start) ?? t.periods[0];
  const off = Math.min(u - p.start, p.len);
  if (p.plus) return `${p.min0}+${Math.max(1, Math.ceil(off))}'`;
  return `${p.min0 + Math.max(1, Math.ceil(off))}'`;
}

export const minuteText = (e: MuseumEvent) => (e.extra ? `${e.min}+${e.extra}'` : `${e.min}'`);

/** Placar na posição u (só gols já ocorridos). */
export function scoreAt(t: Timeline, u: number): [number, number] {
  let sc: [number, number] = [0, 0];
  t.events.forEach((e, i) => { if (e.u <= u) sc = t.scores[i]; });
  return sc;
}

export function eventText(m: MuseumMatch, e: MuseumEvent): string {
  const team = e.side === 'home' ? m.home.name : m.away.name;
  if (e.kind === 'vermelho') return `🟥 Expulsão: ${e.player} (${team})`;
  return `⚽ GOOOL! ${e.player}${e.how ? `, ${e.how}` : ''} — ${team}`;
}

// ---------- Acervo e filtros ----------

export interface MuseumFilter { club: string; comp: string; decade: string }
export const ALL = 'todos';

export const decadeOf = (year: number) => `${Math.floor(year / 10) * 10}s`;

export function museumList(f: MuseumFilter, mine?: string): MuseumMatch[] {
  return MUSEUM.filter((m) => (f.club === ALL || m.clubs.includes(f.club)) && (f.comp === ALL || m.comp === f.comp) && (f.decade === ALL || decadeOf(m.year) === f.decade))
    .sort((a, b) => Number(!!mine && b.clubs.includes(mine)) - Number(!!mine && a.clubs.includes(mine)) || b.year - a.year);
}

export const museumClubs = (): string[] => [...new Set(MUSEUM.flatMap((m) => m.clubs))];
export const museumDecades = (): string[] => [...new Set(MUSEUM.map((m) => decadeOf(m.year)))].sort();

const memKey = (id: string) => `museu:${id}`;
export const museumSeen = (s: GameState, id: string) => (s.memories ?? []).some((x) => x.key === memKey(id));
export const museumSeenCount = (s: GameState) => (s.memories ?? []).filter((x) => x.key.startsWith('museu:')).length;

/** Chegou ao fim do replay: vira Memória de Arquibancada (uma vez por jogo). */
export function museumWatched(s: GameState, m: MuseumMatch) {
  const mine = m.clubs.includes(s.character.clubId);
  return recordMemory(s, {
    key: memKey(m.id), category: 'colecao', title: `Museu: ${m.title}`, desc: `${m.home.name} ${m.score[0]} x ${m.score[1]} ${m.away.name}${m.pens ? ` (pên. ${m.pens[0]} x ${m.pens[1]})` : ''} — ${m.compLabel}, ${m.year}.`,
    place: 'Museu do Futebol', art: m.badge, hue: mine ? clubHue(s) : clubHue(s, m.clubs[0] ?? s.character.clubId),
    details: [{ label: 'Data', value: m.date }, { label: 'Local', value: `${m.venue}, ${m.city}` }], silent: !mine,
  });
}

export const museumClubName = (id: string) => clubById(id)?.name ?? id;
