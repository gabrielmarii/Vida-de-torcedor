// Palpite do jogo: antes do apito você crava o placar do seu time (com ou sem
// aposta em dinheiro). A galera do Resenha também palpita; no fim do jogo sai o
// ranking, o dinheiro e a zoação. Tudo em s.palpites (ensurePalpites migra saves).

import { clubById } from '../data/clubs';
import { charge, earn } from './finance';
import { addXp } from './achievements';
import { chatForPerson, pushMsg } from './phone';
import type { Fixture, GameState, Person } from './types';
import { R, brl, clamp, notify } from './util';
import { DAY, HOUR } from './time';

export interface Guess { who: string; hg: number; ag: number }
export interface Palpite {
  fixtureId: string;
  hg: number;
  ag: number;
  stake: number;
  friends: Guess[];
  t: number;
  done?: { pts: number; kind: 'exato' | 'resultado' | 'errou'; prize: number; rank: number; friendPts: Record<string, number> };
}
export interface PalpiteState {
  list: Palpite[];
  pts: number;
  exact: number;
  right: number;
  total: number;
  streak: number;
  best: number;
  profit: number;
}

declare module './types' {
  interface GameState {
    /** Palpites do jogo do seu time (engine/palpite.ts). */
    palpites?: PalpiteState;
  }
}

export const STAKES = [0, 10, 25, 50, 100] as const;
export const PAY_EXACT = 6;
export const PAY_RESULT = 2;

export function ensurePalpites(s: GameState): PalpiteState {
  if (!s.palpites) s.palpites = { list: [], pts: 0, exact: 0, right: 0, total: 0, streak: 0, best: 0, profit: 0 };
  return s.palpites;
}

/** Próximo jogo do seu time que ainda aceita palpite (até o apito, até 7 dias antes). */
export function palpiteFixture(s: GameState): Fixture | undefined {
  const my = s.character.clubId;
  return s.league.fixtures
    .filter((f) => !f.played && (f.home === my || f.away === my) && f.kickoff > s.now && f.kickoff - s.now <= 7 * DAY)
    .sort((a, b) => a.kickoff - b.kickoff)[0];
}
export const palpiteOf = (s: GameState, fixtureId: string) => s.palpites?.list.find((p) => p.fixtureId === fixtureId);

const sign = (a: number, b: number) => Math.sign(a - b);

/** Pontos: placar exato 5, vencedor/empate + saldo certo 3, só o resultado 2. */
export function scoreGuess(g: { hg: number; ag: number }, f: { hg: number; ag: number }): { pts: number; kind: 'exato' | 'resultado' | 'errou' } {
  if (g.hg === f.hg && g.ag === f.ag) return { pts: 5, kind: 'exato' };
  if (sign(g.hg, g.ag) !== sign(f.hg, f.ag)) return { pts: 0, kind: 'errou' };
  return { pts: g.hg - g.ag === f.hg - f.ag ? 3 : 2, kind: 'resultado' };
}

function palpiteiros(s: GameState): Person[] {
  return s.people.filter((p) => p.role !== 'conhecido' && p.role !== 'colega' && p.affinity >= 30).slice(0, 3);
}

/** Palpite de um amigo: puxa para o time dele (rival aposta contra), com ruído. */
function friendGuess(s: GameState, p: Person, f: Fixture): Guess {
  const r = R(s);
  const my = s.character.clubId;
  const mine = f.home === my ? 'home' : 'away';
  const st = (c: string) => s.league.strength[c] ?? 50;
  const diff = (st(my) - st(mine === 'home' ? f.away : f.home)) / 25 + (mine === 'home' ? 0.35 : -0.15);
  const rival = p.clubId && p.clubId !== my && clubById(p.clubId) && p.role === 'rival';
  const lean = rival ? -diff - 0.4 : diff + (p.clubId === my ? 0.4 : 0);
  const base = clamp(1.3 + lean * 0.8 + (r.next() - 0.5) * 1.6, 0, 4);
  const foe = clamp(1.1 - lean * 0.8 + (r.next() - 0.5) * 1.6, 0, 4);
  return { who: p.id, hg: Math.round(mine === 'home' ? base : foe), ag: Math.round(mine === 'home' ? foe : base) };
}

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

/** Registra (ou troca, até o apito) o palpite. hg/ag são do mandante/visitante da partida. */
export function placePalpite(s: GameState, fixtureId: string, hg: number, ag: number, stake: number): Res {
  const st = ensurePalpites(s);
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  if (!f || f.played || f.kickoff <= s.now) return fail('Esse jogo já começou.');
  if (hg < 0 || ag < 0 || hg > 9 || ag > 9) return fail('Placar inválido.');
  if (!(STAKES as readonly number[]).includes(stake)) return fail('Valor de aposta inválido.');
  const old = palpiteOf(s, fixtureId);
  if (old && old.stake > 0) { earn(s, old.stake, 'lazer', 'Palpite refeito (estorno)'); }
  if (stake > 0) {
    const res = charge(s, stake, 'lazer', `Palpite ${clubById(f.home).short} x ${clubById(f.away).short}`);
    if (!res.ok) {
      if (old && old.stake > 0) charge(s, old.stake, 'lazer', 'Palpite mantido');
      return fail('Saldo insuficiente para essa aposta.');
    }
  }
  const friends = old?.friends ?? palpiteiros(s).map((p) => friendGuess(s, p, f));
  const p: Palpite = { fixtureId, hg, ag, stake, friends, t: s.now };
  st.list = st.list.filter((x) => x.fixtureId !== fixtureId);
  st.list.push(p);
  if (st.list.length > 60) st.list.splice(0, st.list.length - 60);
  return ok(`Palpite: ${clubById(f.home).short} ${hg} x ${ag} ${clubById(f.away).short}${stake ? ` • aposta ${brl(stake)}` : ''}.`);
}

/** Fim de jogo (chamado em sim.onFullTime): pontua, paga, rankeia e a galera comenta. */
export function palpiteOnFullTime(s: GameState, f: Fixture) {
  const p = palpiteOf(s, f.id);
  if (!p || p.done) return;
  const st = ensurePalpites(s);
  const me = scoreGuess(p, f);
  const friendPts: Record<string, number> = {};
  for (const g of p.friends) friendPts[g.who] = scoreGuess(g, f).pts;
  const rank = 1 + Object.values(friendPts).filter((x) => x > me.pts).length;
  const mult = me.kind === 'exato' ? PAY_EXACT : me.kind === 'resultado' ? PAY_RESULT : 0;
  const prize = Math.round(p.stake * mult);
  if (prize > 0) earn(s, prize, 'lazer', 'Prêmio do palpite');
  p.done = { pts: me.pts, kind: me.kind, prize, rank, friendPts };
  st.pts += me.pts;
  st.total += 1;
  st.profit += prize - p.stake;
  if (me.kind === 'exato') st.exact += 1;
  if (me.kind !== 'errou') { st.right += 1; st.streak += 1; st.best = Math.max(st.best, st.streak); } else st.streak = 0;
  s.needs.happiness = clamp(s.needs.happiness + (me.kind === 'exato' ? 6 : me.kind === 'resultado' ? 2 : 0));
  addXp(s, me.kind === 'exato' ? 60 : me.pts * 5);
  const score = `${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short}`;
  const lead = me.kind === 'exato' ? 'CRAVOU! 🎯' : me.kind === 'resultado' ? 'Acertou o resultado ✅' : 'Palpite furado ❌';
  notify(s, `Palpite: ${lead}`, `${score}. Você palpitou ${p.hg} x ${p.ag}: ${me.pts} pt(s)${prize ? ` • prêmio ${brl(prize)}` : p.stake ? ` • perdeu ${brl(p.stake)}` : ''}${p.friends.length ? ` • ${rank}º no ranking da galera` : ''}.`, me.kind === 'errou' ? 'info' : 'sucesso');
  // a galera comenta no Resenha (só quem palpitou)
  const best = Object.entries(friendPts).sort((a, b) => b[1] - a[1])[0];
  for (const g of p.friends.slice(0, 2)) {
    const who = s.people.find((x) => x.id === g.who);
    if (!who) continue;
    const pts = friendPts[g.who];
    const text = pts === 5 ? `EU DISSE ${g.hg} x ${g.ag}!! 🎯 Sou vidente kkkk` : best && best[0] === g.who && best[1] > me.pts ? `Ganhei o bolão hoje 😎 (${g.hg} x ${g.ag}). Você só ${me.pts}, hein` : me.kind === 'exato' ? `Como você cravou esse placar?? 🤯 Respeito` : pts === 0 && me.pts > 0 ? 'meu palpite foi pro saco kkkk, você mandou bem' : '';
    if (text) pushMsg(s, chatForPerson(s, who.id), who.id, text);
  }
  void HOUR;
}
