// Jogo ao vivo mais rico: palpite do jogo (placar, primeiro gol, gols, expulsão) com
// ranking entre os amigos, e minigames de bola parada (pênalti e escanteio) em que o
// torcedor só adivinha, nunca joga. O resultado da partida já está sorteado: nada aqui
// muda o placar. Estado opcional em s.liveBoost (ensureLiveBoost migra saves antigos).

import { clubById } from '../data/clubs';
import { crew } from './preAfter';
import { unlock } from './achievements';
import { createRng, hashSeed } from './rng';
import { shortName } from './people';
import type { Fixture, GameState } from './types';
import { clamp, notify } from './util';

export interface Res { ok: boolean; msg: string }

export interface GuessPick {
  home: number;
  away: number;
  first: 'home' | 'away' | 'none';
  goals: 'mais' | 'menos'; // mais ou menos de 2,5 gols
  red: boolean; // alguém é expulso?
}
export interface GuessPart { label: string; pts: number; hit: boolean }
export interface Guess {
  fixtureId: string;
  pick: GuessPick;
  madeAt: number;
  done?: boolean;
  pts?: number;
  parts?: GuessPart[];
  friends?: { id: string; name: string; pts: number; score: string }[];
}
export interface GuessRank { season: number; games: number; pts: number; exact: number; best: number; friends: Record<string, { name: string; games: number; pts: number }> }
export interface ArcadeRec { kind: 'pen' | 'escanteio'; pick: number; correct: number; hit: boolean }
export interface LiveBoostState {
  guesses: Record<string, Guess>;
  rank: GuessRank;
  arcade: Record<string, ArcadeRec>;
  arcadeStat: { tries: number; hits: number; pts: number };
  /** Grito da torcida e quiz do intervalo (engine/liveGames.ts). */
  games?: LiveGamesState;
}
export interface LiveGamesState {
  shout: { tries: number; great: number; pts: number; done: Record<string, number> };
  quiz: { games: number; right: number; perfect: number; earned: number; done: Record<string, number> };
  /** placares exatos no palpite, de todas as temporadas */
  exactTotal: number;
}

const blank = (season: number): GuessRank => ({ season, games: 0, pts: 0, exact: 0, best: 0, friends: {} });

export function ensureLiveBoost(s: GameState): LiveBoostState {
  const a = (s.liveBoost ??= {} as LiveBoostState);
  a.guesses ??= {};
  a.rank ??= blank(s.league.season);
  a.arcade ??= {};
  a.arcadeStat ??= { tries: 0, hits: 0, pts: 0 };
  return a;
}
export function ensureLiveGames(s: GameState): LiveGamesState {
  const a = ensureLiveBoost(s);
  const g = (a.games ??= {} as LiveGamesState);
  g.shout ??= { tries: 0, great: 0, pts: 0, done: {} };
  g.quiz ??= { games: 0, right: 0, perfect: 0, earned: 0, done: {} };
  g.exactTotal ??= 0;
  return g;
}
export const peekLiveBoost = (s: GameState): LiveBoostState => s.liveBoost ?? ensureLiveBoost({ league: { season: s.league.season } } as unknown as GameState);

const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

// ---------- Palpite do jogo ----------

export const guessOpen = (s: GameState, f: Fixture) => !f.played && s.now <= f.kickoff && !peekLiveBoost(s).guesses[f.id]?.done;
export const guessOf = (s: GameState, id: string) => s.liveBoost?.guesses?.[id];

export function makeGuess(s: GameState, fixtureId: string, pick: GuessPick): Res {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  if (!f) return fail('Jogo não encontrado.');
  if (!guessOpen(s, f)) return fail('O palpite fecha no apito inicial.');
  const clean: GuessPick = { home: clamp(Math.round(pick.home), 0, 9), away: clamp(Math.round(pick.away), 0, 9), first: pick.first, goals: pick.goals, red: !!pick.red };
  ensureLiveBoost(s).guesses[fixtureId] = { fixtureId, pick: clean, madeAt: s.now };
  return ok('Palpite salvo! Vale até o apito inicial.');
}

export interface Actual { home: number; away: number; first: 'home' | 'away' | 'none'; goals: 'mais' | 'menos'; red: boolean }

/** O que realmente aconteceu (placar e eventos do tempo normal e prorrogação). */
export function actualOf(f: Fixture): Actual {
  const goals = [...f.events].filter((e) => e.type === 'gol' || e.type === 'penalti').sort((a, b) => a.minute - b.minute);
  return { home: f.hg, away: f.ag, first: goals[0]?.side ?? 'none', goals: f.hg + f.ag > 2 ? 'mais' : 'menos', red: f.events.some((e) => e.type === 'vermelho') };
}

const res = (h: number, a: number) => (h > a ? 'home' : h < a ? 'away' : 'empate');

export function scoreGuess(p: GuessPick, a: Actual): { pts: number; parts: GuessPart[] } {
  const parts: GuessPart[] = [
    { label: 'Resultado (quem vence)', pts: res(p.home, p.away) === res(a.home, a.away) ? 10 : 0, hit: res(p.home, p.away) === res(a.home, a.away) },
    { label: 'Placar exato', pts: p.home === a.home && p.away === a.away ? 25 : 0, hit: p.home === a.home && p.away === a.away },
    { label: 'Quem faz o 1º gol', pts: p.first === a.first ? (a.first === 'none' ? 12 : 8) : 0, hit: p.first === a.first },
    { label: 'Mais/menos de 2,5 gols', pts: p.goals === a.goals ? 6 : 0, hit: p.goals === a.goals },
    { label: 'Expulsão no jogo', pts: p.red === a.red ? (a.red ? 15 : 2) : 0, hit: p.red === a.red },
  ];
  return { pts: parts.reduce((n, x) => n + x.pts, 0), parts };
}

function friendPick(s: GameState, f: Fixture, id: string): GuessPick {
  const hs = s.league.strength[f.home] ?? 60;
  const as = s.league.strength[f.away] ?? 60;
  const r = createRng(hashSeed('lb-fr', id, f.id));
  const lamH = clamp(1.35 + (hs - as) / 35, 0.4, 3);
  const lamA = clamp(1.05 - (hs - as) / 35, 0.3, 2.6);
  const home = clamp(Math.round(lamH + (r.next() - 0.5) * 1.6), 0, 5);
  const away = clamp(Math.round(lamA + (r.next() - 0.5) * 1.6), 0, 5);
  const first: GuessPick['first'] = home + away === 0 ? 'none' : home > away ? 'home' : away > home ? 'away' : r.next() < 0.5 ? 'home' : 'away';
  return { home, away, first, goals: home + away > 2 ? 'mais' : 'menos', red: r.next() < 0.12 };
}

/** Fecha o palpite do jogo e os minigames: chamado pelo motor no apito final. */
export function liveBoostOnFullTime(s: GameState, f: Fixture) {
  const a = s.liveBoost;
  const g = a?.guesses[f.id];
  if (!a || !g || g.done) return;
  const act = actualOf(f);
  const { pts, parts } = scoreGuess(g.pick, act);
  g.pts = pts; g.parts = parts; g.done = true;
  if (a.rank.season !== s.league.season) a.rank = blank(s.league.season);
  const rk = a.rank;
  rk.games += 1; rk.pts += pts; rk.best = Math.max(rk.best, pts);
  const exact = g.pick.home === act.home && g.pick.away === act.away;
  if (exact) { rk.exact += 1; ensureLiveGames(s).exactTotal += 1; unlock(s, 'olho-clinico'); }
  g.friends = [];
  for (const c of crew(s).slice(0, 5)) {
    const fp = friendPick(s, f, c.id);
    const sc = scoreGuess(fp, act).pts;
    g.friends.push({ id: c.id, name: shortName(c), pts: sc, score: `${fp.home} x ${fp.away}` });
    const fr = (rk.friends[c.id] ??= { name: shortName(c), games: 0, pts: 0 });
    fr.games += 1; fr.pts += sc;
  }
  const beat = g.friends.filter((x) => x.pts > pts).length;
  s.needs.happiness = clamp(s.needs.happiness + (pts >= 30 ? 3 : pts >= 16 ? 1 : 0));
  notify(s, `Palpite do jogo: ${pts} pontos`, `${clubById(f.home).short} ${g.pick.home} x ${g.pick.away} ${clubById(f.away).short}${exact ? ' — placar exato! 🎯' : ''}. ${beat ? `${beat} amigo(s) fizeram mais.` : 'Ninguém te passou! 🏅'}`, pts >= 25 ? 'sucesso' : 'info');
  // guarda só os últimos 30 palpites
  const ids = Object.keys(a.guesses);
  if (ids.length > 30) for (const id of ids.sort((x, y) => (a.guesses[x].madeAt - a.guesses[y].madeAt)).slice(0, ids.length - 30)) delete a.guesses[id];
}

// ---------- Minigames de bola parada (palpite, nunca jogador) ----------

export interface ArcadePrompt {
  key: string;
  at: number; // minuto real do lance no feed
  kind: 'pen' | 'escanteio';
  side: 'home' | 'away';
  player?: string;
  options: string[];
  correct: number;
  win: number; // pontos do acerto
  /** frase revelada depois da escolha */
  reveal: string;
}

export const PEN_OPTS = ['Canto esquerdo', 'Meio do gol', 'Canto direito'];
export const CORNER_OPTS = ['Primeiro pau', 'Meio da área', 'Segundo pau'];

/** Lances do feed que viram minigame (pênaltis sempre; até 2 escanteios a favor do seu time). */
export function arcadePrompts(f: Fixture, myClub: string): ArcadePrompt[] {
  const out: ArcadePrompt[] = [];
  const feed = f.live?.feed ?? [];
  let corners = 0;
  for (const it of feed) {
    if (!it.side) continue;
    const key = `${f.id}:${it.at.toFixed(1)}`;
    if (it.kind === 'penalti') {
      const correct = createRng(hashSeed('lb-pen', key)).int(0, 2);
      out.push({ key, at: it.at, kind: 'pen', side: it.side, player: it.player, options: PEN_OPTS, correct, win: 8, reveal: `${it.player ?? 'O batedor'} bateu no ${PEN_OPTS[correct].toLowerCase()}!` });
    } else if (it.kind === 'escanteio' && (it.side === 'home' ? f.home : f.away) === myClub && corners < 2) {
      const r = createRng(hashSeed('lb-esc', key));
      if (r.next() > 0.55) continue;
      corners++;
      const correct = r.int(0, 2);
      out.push({ key, at: it.at, kind: 'escanteio', side: it.side, player: it.player, options: CORNER_OPTS, correct, win: 3, reveal: `A bola foi no ${CORNER_OPTS[correct].toLowerCase()}${correct === 1 ? ': a zaga afastou' : ': quase!'}` });
    }
  }
  return out;
}

/** Próximo minigame a abrir agora (ainda sem resposta, dentro da janela de meio minuto antes do lance). */
export function arcadeDue(s: GameState, f: Fixture, elapsed: number): ArcadePrompt | null {
  const done = s.liveBoost?.arcade ?? {};
  return arcadePrompts(f, s.character.clubId).find((p) => !done[p.key] && elapsed >= p.at - 0.45 && elapsed < p.at + 0.3) ?? null;
}

export function answerArcade(s: GameState, f: Fixture, key: string, pick: number): Res {
  const p = arcadePrompts(f, s.character.clubId).find((x) => x.key === key);
  if (!p) return fail('Lance não encontrado.');
  const a = ensureLiveBoost(s);
  if (a.arcade[key]) return fail('Já respondido.');
  const hit = pick === p.correct;
  a.arcade[key] = { kind: p.kind, pick, correct: p.correct, hit };
  a.arcadeStat.tries += 1;
  if (hit) {
    a.arcadeStat.hits += 1; a.arcadeStat.pts += p.win;
    if (a.rank.season !== s.league.season) a.rank = blank(s.league.season);
    a.rank.pts += p.win;
  }
  const keys = Object.keys(a.arcade);
  if (keys.length > 60) for (const k of keys.slice(0, keys.length - 60)) delete a.arcade[k];
  return ok(hit ? `Acertou! +${p.win} pontos no ranking.` : 'Errou dessa vez.');
}

/** Pênaltis deste jogo que ainda dá para palpitar (mostra aviso no pré-jogo). */
export const arcadeCount = (f: Fixture, my: string) => arcadePrompts(f, my).length;
