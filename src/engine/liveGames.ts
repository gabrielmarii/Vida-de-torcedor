// Mais coisas para jogar ao vivo: o Grito da torcida (toques no ritmo) e o Quiz do intervalo
// (3 perguntas com prêmio). O resultado da partida já está sorteado: nada aqui muda o placar,
// só pontos no ranking do palpite, humor, dinheiro do patrocinador e metas.
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { QUIZ } from '../data/quiz';
import { difficultyOf } from './difficulty';
import { earn } from './finance';
import { addXp, unlock } from './achievements';
import { ensureLiveGames, ensureLiveBoost, type Res } from './liveBoost';
import { createRng, hashSeed } from './rng';
import type { Fixture, GameState } from './types';
import { brl, clamp, notify } from './util';

const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

// ---------- Grito da torcida ----------

export interface ShoutPrompt { key: string; at: number; title: string; line: string }

/** Dois momentos por jogo: o começo do 1º tempo e a reta final. */
export function shoutPrompts(): ShoutPrompt[] {
  return [
    { key: 'ini', at: 22, title: 'Puxe o grito!', line: 'O estádio espera alguém começar. Toque rápido para a torcida cantar junto!' },
    { key: 'fim', at: 96, title: 'Reta final: apoie o time!', line: 'Falta pouco. A arquibancada precisa de voz até o apito final!' },
  ];
}
export const SHOUT_SECONDS = 5;
export const SHOUT_GOOD = 10;
export const SHOUT_GREAT = 18;

export function shoutDue(s: GameState, f: Fixture, elapsed: number): (ShoutPrompt & { fullKey: string }) | null {
  const done = ensureLiveGames(s).shout.done;
  for (const p of shoutPrompts()) {
    const fullKey = `${f.id}:${p.key}`;
    if (done[fullKey] === undefined && elapsed >= p.at - 0.45 && elapsed < p.at + 0.3) return { ...p, fullKey };
  }
  return null;
}

export function shoutLevel(taps: number): 'fraco' | 'bom' | 'otimo' {
  return taps >= SHOUT_GREAT ? 'otimo' : taps >= SHOUT_GOOD ? 'bom' : 'fraco';
}

export function answerShout(s: GameState, fullKey: string, taps: number): Res {
  const g = ensureLiveGames(s).shout;
  if (g.done[fullKey] !== undefined) return fail('Você já gritou nesse momento.');
  const n = clamp(Math.round(Number.isFinite(taps) ? taps : 0), 0, 80);
  g.done[fullKey] = n;
  g.tries += 1;
  const lvl = shoutLevel(n);
  const pts = lvl === 'otimo' ? 5 : lvl === 'bom' ? 2 : 0;
  g.pts += pts;
  if (lvl === 'otimo') g.great += 1;
  const rk = ensureLiveBoost(s).rank;
  if (rk.season === s.league.season) rk.pts += pts;
  s.needs.happiness = clamp(s.needs.happiness + (lvl === 'otimo' ? 2 : lvl === 'bom' ? 1 : 0));
  const keys = Object.keys(g.done);
  if (keys.length > 80) for (const k of keys.slice(0, keys.length - 80)) delete g.done[k];
  return ok(lvl === 'otimo' ? `🔊 O estádio inteiro cantou com você! +${pts} pts` : lvl === 'bom' ? `📣 A arquibancada respondeu. +${pts} pts` : '🤏 Só a sua fileira cantou. Dessa vez não pegou.');
}

// ---------- Quiz do intervalo ----------

export interface QuizItem { q: string; options: string[]; correct: number; fun?: string }

/** As 3 perguntas do jogo: 2 de futebol e 1 sobre um clube/estádio, sempre as mesmas para o mesmo jogo. */
export function quizFor(_s: GameState, f: Fixture): QuizItem[] {
  const r = createRng(hashSeed('quiz', f.id));
  const idx = new Set<number>();
  while (idx.size < 2) idx.add(r.int(0, QUIZ.length - 1));
  const out: QuizItem[] = [...idx].map((i) => {
    const q = QUIZ[i];
    const opts = [q.a, ...q.wrong];
    const order = opts.map((_, k) => k).sort(() => r.next() - 0.5);
    return { q: q.q, options: order.map((k) => opts[k]), correct: order.indexOf(0), fun: q.fun };
  });
  // pergunta dinâmica com os clubes da partida
  const home = clubById(f.home);
  const away = clubById(f.away);
  const pool = [home, away].filter((c) => c.stadium);
  const c = pool.length ? r.pick(pool) : home;
  const others = ['corinthians', 'palmeiras', 'flamengo', 'sao-paulo', 'santos', 'vasco', 'gremio', 'cruzeiro', 'internacional', 'atletico-mg', 'botafogo', 'fluminense', 'bahia']
    .map((id) => { try { return clubById(id); } catch { return undefined; } })
    .filter((x): x is NonNullable<typeof x> => !!x && x.id !== c.id && x.stadium !== c.stadium);
  const wrongClubs = others.sort(() => r.next() - 0.5).slice(0, 3);
  if (wrongClubs.length === 3) {
    const byStadium = r.next() < 0.5;
    const right = byStadium ? c.stadium : cityById(c.cityId).name;
    const wrong = wrongClubs.map((w) => (byStadium ? w.stadium : cityById(w.cityId).name)).filter((x) => x !== right);
    if (new Set([right, ...wrong]).size === 4) {
      const opts = [right, ...wrong];
      const order = opts.map((_, k) => k).sort(() => r.next() - 0.5);
      out.push({ q: byStadium ? `Qual é o estádio do ${c.name}?` : `Em que cidade fica o ${c.name}?`, options: order.map((k) => opts[k]), correct: order.indexOf(0) });
    }
  }
  while (out.length < 3) {
    const q = QUIZ[r.int(0, QUIZ.length - 1)];
    if (out.some((x) => x.q === q.q)) continue;
    const opts = [q.a, ...q.wrong];
    const order = opts.map((_, k) => k).sort(() => r.next() - 0.5);
    out.push({ q: q.q, options: order.map((k) => opts[k]), correct: order.indexOf(0), fun: q.fun });
  }
  return out;
}

export const QUIZ_PER_HIT = 20;
export const QUIZ_BONUS = 60;
export const quizDone = (s: GameState, f: Fixture) => s.liveBoost?.games?.quiz.done[f.id] !== undefined;

export function quizPrize(s: GameState, right: number) {
  const k = difficultyOf(s).reward;
  return Math.round((right * QUIZ_PER_HIT + (right >= 3 ? QUIZ_BONUS : 0)) * k);
}

/** Fecha o quiz com o número de acertos e paga o prêmio do patrocinador do intervalo. */
export function finishQuiz(s: GameState, f: Fixture, right: number): Res {
  const q = ensureLiveGames(s).quiz;
  if (q.done[f.id] !== undefined) return fail('O quiz deste jogo já foi jogado.');
  const n = clamp(Math.round(right), 0, 3);
  q.done[f.id] = n;
  q.games += 1;
  q.right += n;
  if (n >= 3) { q.perfect += 1; unlock(s, 'quiz-gabarito'); }
  const prize = quizPrize(s, n);
  if (prize > 0) {
    q.earned += prize;
    earn(s, prize, 'outros', `Quiz do intervalo: ${n}/3 acertos`);
    addXp(s, n * 4 + (n >= 3 ? 10 : 0));
  }
  const rk = ensureLiveBoost(s).rank;
  if (rk.season === s.league.season) rk.pts += n * 2;
  s.needs.happiness = clamp(s.needs.happiness + n);
  notify(s, `Quiz do intervalo: ${n}/3`, prize > 0 ? `O patrocinador pagou ${brl(prize)}.${n >= 3 ? ' Gabaritou! 🧠' : ''}` : 'Sem prêmio dessa vez.', n >= 2 ? 'sucesso' : 'info');
  const keys = Object.keys(q.done);
  if (keys.length > 80) for (const k of keys.slice(0, keys.length - 80)) delete q.done[k];
  return ok(prize > 0 ? `Você levou ${brl(prize)}.` : 'Sem prêmio dessa vez.');
}
