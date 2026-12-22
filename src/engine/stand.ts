// Torcida no estádio: bandeirão escolhido antes do jogo e cantos durante a partida.
// Mexem no CLIMA da arquibancada, na sua voz (energia), no humor e na narração.
// O resultado da partida NÃO muda: é só a vivência de quem está no estádio.
import { anthemVerse } from './lenda';
import { clubById } from '../data/clubs';
import { arenaBonus, permitOk, needsPermit } from './arena';
import { caravanBonus, caravanLine } from './caravanRoad';
import { coreoBonus, coreoLine } from './coreo';
import { festaBonus, festaLine } from './festa';
import { charge, type PayMethod } from './finance';
import type { Fixture, GameState } from './types';
import { brl, clamp } from './util';

interface Res { ok: boolean; msg: string }

export type FlagId = 'faixas' | 'bandeirao' | 'papel';
export type ChantId = 'hino' | 'apoio' | 'ole' | 'bateria';
type Fit = 'perdendo' | 'ganhando' | 'empatando';

export const FLAGS: { id: FlagId; name: string; emoji: string; cost: number; clima: number; desc: string }[] = [
  { id: 'faixas', name: 'Faixas', emoji: '🎗️', cost: 15, clima: 3, desc: 'Faixas de apoio penduradas na grade do setor.' },
  { id: 'bandeirao', name: 'Bandeirão gigante', emoji: '🚩', cost: 40, clima: 6, desc: 'Passa por cima do setor inteiro quando o time entra.' },
  { id: 'papel', name: 'Papel picado', emoji: '🎊', cost: 25, clima: 5, desc: 'Chuva de papel picado na entrada do time e nos gols.' },
];

export const CHANTS: { id: ChantId; name: string; emoji: string; fit: Fit | null; verse: string; desc: string }[] = [
  { id: 'hino', name: 'Hino do clube', emoji: '🎶', fit: null, verse: 'Todo mundo de pé cantando o hino do clube.', desc: 'Serve em qualquer momento.' },
  { id: 'apoio', name: 'Empurra o time', emoji: '📣', fit: 'perdendo', verse: '“Vamos, vamos, time!” — o setor inteiro empurrando.', desc: 'Rende mais quando o time está perdendo.' },
  { id: 'ole', name: 'Olé, olé', emoji: '🙌', fit: 'ganhando', verse: '“Olé, olé, olé!” — a arquibancada saboreia a vitória.', desc: 'Rende mais quando o time está ganhando.' },
  { id: 'bateria', name: 'Batucada', emoji: '🥁', fit: 'empatando', verse: 'A bateria dispara o ritmo e o setor sacode junto.', desc: 'Rende mais no empate. Ala Bateria rende +50%.' },
];

export const CHANT_COOLDOWN = 8; // minutos de jogo
const DECAY_PER_MIN = 0.7;
const MAX_BOOST = 24;

interface Sung { at: number; pts: number; n: number; last?: ChantId }
export interface StandState { flags: Record<string, FlagId>; sung: Record<string, Sung> }

export function ensureStand(s: GameState): StandState {
  if (!s.stand) s.stand = { flags: {}, sung: {} };
  return s.stand;
}

export const flagOf = (s: GameState, fixtureId: string): FlagId | undefined => s.stand?.flags[fixtureId];

export function canPickFlag(s: GameState, f: Fixture) {
  return !f.played && s.now < f.kickoff + 5 * 60_000 && s.tickets.some((t) => t.fixtureId === f.id && (t.status === 'valido' || t.status === 'usado'));
}

export function pickFlag(s: GameState, fixtureId: string, flag: FlagId, pay: PayMethod = { type: 'saldo' }): Res {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  const def = FLAGS.find((x) => x.id === flag);
  if (!f || !def) return { ok: false, msg: 'Jogo não encontrado.' };
  if (!canPickFlag(s, f)) return { ok: false, msg: 'Só dá para levar bandeirão com ingresso, antes do apito.' };
  if (needsPermit(flag as never) && !permitOk(s, f.id, flag as never)) return { ok: false, msg: `${def.name} precisa de autorização da organização do estádio (peça antes de pagar).` };
  const st = ensureStand(s);
  if (st.flags[f.id]) return { ok: false, msg: 'Você já escolheu o que levar nesse jogo.' };
  const res = charge(s, def.cost, 'futebol', `${def.name} — ${clubById(f.home).short} x ${clubById(f.away).short}`, pay);
  if (!res.ok) return { ok: false, msg: res.error ?? 'Pagamento recusado.' };
  st.flags[f.id] = flag;
  s.needs.happiness = clamp(s.needs.happiness + 2);
  return { ok: true, msg: `${def.emoji} ${def.name} garantido (${brl(def.cost)}). Clima +${def.clima}.` };
}

const fitOf = (diff: number): Fit => (diff < 0 ? 'perdendo' : diff > 0 ? 'ganhando' : 'empatando');

/** Empurrão atual dos cantos (decai com o tempo de jogo). */
export function chantBoost(s: GameState, fixtureId: string, elapsed: number): number {
  const sg = s.stand?.sung[fixtureId];
  if (!sg) return 0;
  return Math.max(0, Math.round(sg.pts - Math.max(0, elapsed - sg.at) * DECAY_PER_MIN));
}

/** Bônus total no clima: bandeirão/faixas + cantos recentes. */
export function standBonus(s: GameState, fixtureId: string, elapsed: number): number {
  const flag = FLAGS.find((x) => x.id === flagOf(s, fixtureId));
  const fx = s.league.fixtures.find((x) => x.id === fixtureId);
  return (flag?.clima ?? 0) + chantBoost(s, fixtureId, elapsed) + festaBonus(s, fixtureId, elapsed) + coreoBonus(s, fixtureId, elapsed) + (fx ? arenaBonus(s, fx) : 0) + caravanBonus(s, fixtureId, elapsed);
}

export function chantReadyIn(s: GameState, fixtureId: string, elapsed: number): number {
  const sg = s.stand?.sung[fixtureId];
  return sg ? Math.max(0, Math.ceil(sg.at + CHANT_COOLDOWN - elapsed)) : 0;
}

export function singChant(s: GameState, fixtureId: string, chant: ChantId, elapsed: number, diff: number): Res {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  const def = CHANTS.find((x) => x.id === chant);
  if (!f || !def) return { ok: false, msg: 'Canto não encontrado.' };
  const entry = s.matchLog.find((e) => e.fixtureId === f.id);
  if (entry?.how !== 'estadio') return { ok: false, msg: 'Só dá para puxar canto de dentro do estádio.' };
  if (elapsed < 1) return { ok: false, msg: 'Espere o apito inicial.' };
  const wait = chantReadyIn(s, f.id, elapsed);
  if (wait > 0) return { ok: false, msg: `Sua voz precisa de ${wait} min de descanso.` };
  if (s.needs.energy < 15) return { ok: false, msg: 'Sem voz: você está exausto.' };
  const st = ensureStand(s);
  const sg = st.sung[f.id] ?? { at: -99, pts: 0, n: 0 };
  const fits = def.fit === fitOf(diff);
  let gain = def.fit === null ? 9 : fits ? 16 : 6;
  if (chant === 'bateria' && s.torcida?.ala === 'bateria') gain = Math.round(gain * 1.5);
  if (sg.last === chant) gain = Math.round(gain * 0.5); // repetir cansa
  const cur = chantBoost(s, f.id, elapsed);
  st.sung[f.id] = { at: elapsed, pts: Math.min(MAX_BOOST, cur + gain), n: sg.n + 1, last: chant };
  s.needs.energy = clamp(s.needs.energy - 2);
  s.needs.happiness = clamp(s.needs.happiness + (fits ? 2 : 1));
  return { ok: true, msg: `${def.emoji} ${def.name}: ${def.verse}${fits ? ' Encaixou no momento!' : ''}` };
}

/** Fim de jogo no estádio: cantou bastante rende reputação e humor. */
export function standOnFullTime(s: GameState, f: Fixture) {
  const sg = s.stand?.sung[f.id];
  if (!sg) return;
  if (sg.n >= 3) {
    s.needs.happiness = clamp(s.needs.happiness + 3);
    s.fan.reputation = clamp(s.fan.reputation + 1);
  }
  if (sg.n >= 6) s.fan.passion = clamp(s.fan.passion + 0.3);
}

/** Linha de narração do canto mais recente (ou da bandeira no começo). */
export function standExtraLine(s: GameState, fixtureId: string, elapsed: number): string | null {
  const sg = s.stand?.sung[fixtureId];
  if (sg?.last && elapsed - sg.at < 3) return (sg.last === 'hino' ? anthemVerse(s) : null) ?? CHANTS.find((c) => c.id === sg.last)!.verse;
  const co = coreoLine(s, fixtureId, elapsed);
  if (co) return co;
  const fl = festaLine(s, fixtureId, elapsed);
  if (fl) return fl;
  const cv = caravanLine(s, fixtureId, elapsed);
  if (cv) return cv;
  const flag = FLAGS.find((x) => x.id === flagOf(s, fixtureId));
  if (flag && elapsed < 4) return `${flag.emoji} ${flag.desc}`;
  return null;
}
