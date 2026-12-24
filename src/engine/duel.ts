// Duelo ao vivo entre amigos: a mesma partida nos dois aparelhos, a partir da mesma semente. Cada torcedor palpita o
// placar, o fim de cada lance e responde o quiz do intervalo. Ninguém joga bola: só torce e palpita.
// Tudo aqui é função pura; quem conversa com o servidor é src/online/duels.ts.
import { CLUBS, clubById } from '../data/clubs';
import { QUIZ } from '../data/quiz';
import { goalMinute, realSquad, generateSquad } from './league';
import { DEFESA, CHANCE, GOAL_HOW, SITUACIONAL, fillTpl } from './narrator';
import { createRng, hashSeed, poisson, type Rng } from './rng';
import type { SquadPlayer } from './types';
import { clamp } from './util';

export type Side = 'home' | 'away';
export interface DuelMatch { seed: number; home: string; away: string }
export interface DuelStep {
  id: string;
  kind: 'placar' | 'lance' | 'quiz';
  /** milissegundos desde o início do duelo */
  at: number;
  /** até quando dá para responder; depois vem o resultado, até `end` */
  close: number;
  end: number;
  /** minuto da partida (relógio parado durante a pergunta) */
  minute: number;
  side?: Side;
  title: string;
  options: string[];
  correct: number;
  reveal: string;
}
export interface DuelGoal { minute: number; side: Side; player: string; step?: string }
export interface DuelScript extends DuelMatch {
  steps: DuelStep[];
  goals: DuelGoal[];
  feed: { minute: number; text: string }[];
  final: [number, number];
  /** trechos em que o relógio da partida anda */
  runs: { at: number; end: number; from: number; to: number }[];
  end: number;
}
export interface DuelAnswer { pick: number; ms: number }
export type DuelAnswers = Record<string, DuelAnswer>;

/** Placares do palpite: opção = casa * 5 + fora (0 a 4 gols; 4 vale "4 ou mais"). */
export const MAX_GUESS = 4;
export const scoreOption = (h: number, a: number) => Math.min(h, MAX_GUESS) * (MAX_GUESS + 1) + Math.min(a, MAX_GUESS);
export const optionScore = (o: number): [number, number] => [Math.floor(o / (MAX_GUESS + 1)), o % (MAX_GUESS + 1)];

export const PTS = { exact: 30, winner: 12, goal: 20, lance: 10, quiz: 10, speed: 5 };
const SCORE_MS = 25_000;
const ASK_MS = 10_000;
const SHOW_MS = 4_000;
const MINUTE_MS = 1_000;
const LANCES = 3; // por tempo
const QUESTIONS = 5;

/** Quem joga: cada amigo com seu time; se torcem para o mesmo, o time pega um rival e os dois torcem juntos. */
export function duelClubs(host: string, guest: string, seed: number): [string, string] {
  if (host !== guest) return [host, guest];
  const r = createRng(hashSeed('duelo-rival', seed));
  const rivals = clubById(host).rivals.filter((c) => c !== host);
  return [host, rivals.length ? r.pick(rivals) : r.pick(CLUBS.filter((c) => c.id !== host)).id];
}

const LANCE = {
  penalti: { w: [74, 18, 8], title: 'PÊNALTI para o {c}! {p} vai bater.' },
  falta: { w: [26, 40, 34], title: 'Falta na entrada da área para o {c}. {p} ajeita a bola.' },
  cara: { w: [42, 34, 24], title: '{p}, do {c}, sai na cara do gol!' },
  escanteio: { w: [22, 40, 38], title: 'Escanteio para o {c}. {p} espera na área.' },
  longe: { w: [18, 44, 38], title: '{p}, do {c}, prepara a bomba de longe.' },
} as const;
const KINDS = ['falta', 'cara', 'escanteio', 'longe', 'penalti'] as const;
export const LANCE_OPTIONS = ['Gol', 'Defesa', 'Para fora'];

const squadOf = (id: string): SquadPlayer[] => { const s = clubById(id).strength; return realSquad(id, s, 1) ?? generateSquad(id, s, 1); };
function striker(r: Rng, squad: SquadPlayer[]): string {
  const front = squad.filter((p) => p.pos === 'ATA' || p.pos === 'MEI').slice(0, 9);
  return r.pick(front.length ? front : squad).name;
}
function shuffled<T>(r: Rng, list: readonly T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = r.int(0, i); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** A partida inteira, igual nos dois aparelhos. */
export function buildDuel(m: DuelMatch): DuelScript {
  const r = createRng(hashSeed('duelo', m.seed, m.home, m.away));
  const clubs = { home: clubById(m.home), away: clubById(m.away) };
  const squads = { home: squadOf(m.home), away: squadOf(m.away) };
  const diff = clamp((clubs.home.strength - clubs.away.strength) / 10, -2, 2);
  const goals: DuelGoal[] = [];
  const say = (text: string, side: Side, p: string) => fillTpl(text, { p, c: clubs[side].name, o: clubs[side === 'home' ? 'away' : 'home'].name });

  // lances: minutos espalhados em cada tempo; o fim de cada um entra no placar
  const lances = [[6, 17], [19, 31], [33, 44], [51, 62], [65, 76], [79, 90]].map(([a, b], i) => {
    const minute = r.int(a, b);
    const side: Side = r.chance(0.5 + diff * 0.09) ? 'home' : 'away';
    const kind = LANCE[r.pick(r.chance(0.8) ? KINDS.slice(0, 4) : KINDS)];
    const u = r.next() * 100;
    const correct = u < kind.w[0] ? 0 : u < kind.w[0] + kind.w[1] ? 1 : 2;
    const p = striker(r, squads[side]);
    const id = `l${i}`;
    if (correct === 0) goals.push({ minute, side, player: p, step: id });
    const reveal = correct === 0 ? `GOOOL DO ${clubs[side].name.toUpperCase()}! ${p} ${r.pick(GOAL_HOW)}!`
      : correct === 1 ? say(r.pick(DEFESA), side, p) : `Para fora! ${p} perde a chance.`;
    return { id, minute, side, title: say(kind.title, side, p), correct, reveal };
  });
  // gols de bola rolando, fora dos minutos dos lances
  const free = (side: Side, n: number) => {
    for (let i = 0; i < n; i++) {
      let minute = Math.min(90, goalMinute(r));
      while (lances.some((l) => l.minute === minute) || goals.some((g) => g.minute === minute) || minute === 45) minute = minute > 1 ? minute - 1 : 89;
      goals.push({ minute, side, player: striker(r, squads[side]) });
    }
  };
  free('home', Math.min(3, poisson(r, 0.45 + 0.1 * diff)));
  free('away', Math.min(3, poisson(r, 0.4 - 0.1 * diff)));
  goals.sort((a, b) => a.minute - b.minute);
  const final: [number, number] = [goals.filter((g) => g.side === 'home').length, goals.filter((g) => g.side === 'away').length];

  // linha do tempo: palpite, 1º tempo, quiz, 2º tempo
  const steps: DuelStep[] = [];
  const runs: DuelScript['runs'] = [];
  let t = 0;
  const ask = (s: Omit<DuelStep, 'at' | 'close' | 'end'>, ms: number, show = SHOW_MS) => {
    steps.push({ ...s, at: t, close: t + ms, end: t + ms + show });
    t += ms + show;
  };
  let clock = 0;
  const run = (to: number) => { const end = t + (to - clock) * MINUTE_MS; runs.push({ at: t, end, from: clock, to }); t = end; clock = to; };
  ask({ id: 'placar', kind: 'placar', minute: 0, title: 'Qual vai ser o placar?', options: [], correct: scoreOption(...final), reveal: '' }, SCORE_MS, 0);
  const half = (list: typeof lances, to: number) => {
    for (const l of list) {
      run(l.minute);
      ask({ id: l.id, kind: 'lance', minute: l.minute, side: l.side, title: l.title, options: LANCE_OPTIONS, correct: l.correct, reveal: l.reveal }, ASK_MS);
    }
    run(to);
  };
  half(lances.slice(0, LANCES), 45);
  shuffled(r, QUIZ).slice(0, QUESTIONS).forEach((q, i) => {
    const options = shuffled(r, [q.a, ...q.wrong]);
    ask({ id: `q${i}`, kind: 'quiz', minute: 45, title: q.q, options, correct: options.indexOf(q.a), reveal: q.fun ?? '' }, ASK_MS);
  });
  half(lances.slice(LANCES), 90);

  // narração entre os lances
  const taken = new Set([...lances.map((l) => l.minute), ...goals.map((g) => g.minute)]);
  const feed = goals.filter((g) => !g.step).map((g) => ({ minute: g.minute, text: `GOOOL DO ${clubs[g.side].name.toUpperCase()}! ${g.player} ${r.pick(GOAL_HOW)}!` }));
  for (let min = 3; min < 90; min += r.int(5, 9)) {
    if (taken.has(min)) continue;
    const side: Side = r.chance(0.5 + diff * 0.09) ? 'home' : 'away';
    feed.push({ minute: min, text: say(r.pick(min < 8 ? SITUACIONAL.inicio : CHANCE), side, striker(r, squads[side])) });
  }
  feed.sort((a, b) => a.minute - b.minute);
  return { ...m, steps, goals, feed, final, runs, end: t };
}

/** Confere se os dois aparelhos montaram a mesma partida (versões diferentes do jogo podem ter dados diferentes). */
export const duelCheck = (d: DuelScript): number => hashSeed(JSON.stringify([d.steps, d.goals, d.end]));

export interface DuelView {
  phase: 'espera' | 'pergunta' | 'resposta' | 'jogo' | 'fim';
  minute: number;
  step: DuelStep | null;
  /** quanto falta para a pergunta fechar (ms) */
  left: number;
  score: [number, number];
  feed: { minute: number; text: string }[];
}
/** O que está na tela `t` milissegundos depois do início. */
export function duelView(d: DuelScript, t: number): DuelView {
  const step = d.steps.find((s) => t >= s.at && t < s.end) ?? null;
  const phase = t < 0 ? 'espera' : t >= d.end ? 'fim' : step ? (t < step.close ? 'pergunta' : 'resposta') : 'jogo';
  const cur = d.runs.find((r) => t >= r.at && t < r.end);
  const minute = step ? step.minute : cur ? cur.from + Math.floor((t - cur.at) / MINUTE_MS) : t >= d.end ? 90 : 0;
  const closed = (id: string) => t >= d.steps.find((s) => s.id === id)!.close;
  const seen = d.goals.filter((g) => (g.step ? closed(g.step) : t >= 0 && g.minute <= minute));
  const lines = [...d.feed.filter((f) => t >= 0 && f.minute <= minute), ...d.steps.filter((s) => s.kind === 'lance' && t >= s.close).map((s) => ({ minute: s.minute, text: s.reveal }))];
  return {
    phase, minute, step, left: step ? Math.max(0, step.close - t) : 0,
    score: [seen.filter((g) => g.side === 'home').length, seen.filter((g) => g.side === 'away').length],
    feed: lines.sort((a, b) => b.minute - a.minute),
  };
}

const speed = (s: DuelStep, a: DuelAnswer) => Math.round(PTS.speed * (1 - clamp(a.ms / (s.close - s.at), 0, 1)));
/** Pontos de uma resposta; o palpite do placar só fecha no fim. */
export function stepPoints(d: DuelScript, s: DuelStep, a: DuelAnswer | undefined): number {
  if (!a) return 0;
  if (s.kind === 'placar') {
    if (a.pick === s.correct) return PTS.exact;
    const [h, w] = optionScore(a.pick);
    return Math.sign(h - w) === Math.sign(d.final[0] - d.final[1]) ? PTS.winner : 0;
  }
  if (a.pick !== s.correct) return 0;
  return (s.kind === 'lance' && s.correct === 0 ? PTS.goal : s.kind === 'lance' ? PTS.lance : PTS.quiz) + speed(s, a);
}
/** Pontos até o instante `t`: só conta o que já foi revelado. */
export function duelPoints(d: DuelScript, answers: DuelAnswers, t = Infinity): number {
  return d.steps.reduce((n, s) => n + (t >= (s.kind === 'placar' ? d.end : s.close) ? stepPoints(d, s, answers[s.id]) : 0), 0);
}
export type DuelResult = 'V' | 'E' | 'D';
export const duelResult = (mine: number, theirs: number): DuelResult => (mine > theirs ? 'V' : mine < theirs ? 'D' : 'E');
