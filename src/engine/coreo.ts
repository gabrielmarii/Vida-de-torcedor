// Coreografias da torcida: você escolhe o tipo, ensaia com a galera, desenha as placas e
// comanda a coreografia no estádio (minigame de ritmo). O resultado define o CLIMA da arquibancada
// e vira Memória. O placar NÃO muda: é só a vivência de quem faz a festa.
import { clubById } from '../data/clubs';
import { charge, type PayMethod } from './finance';
import { recordMemory, clubHue } from './memories';
import { doTimedAction } from './sim';
import { addPresence, rankIndex, torcidaActive } from './torcida';
import { DAY, MIN, fmtDateTime } from './time';
import type { Fixture, GameState } from './types';
import { R, brl, clamp, notify } from './util';
import { venueOf } from './world';
import { festaOff, isBigGame } from './festa';
import { isClassic } from './league';

interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export type CoreoId = 'ola' | 'pulo' | 'cachecol' | 'lanternas' | 'placas';
export interface CoreoDef { id: CoreoId; name: string; emoji: string; desc: string; cost: number; clima: number; beats: number; big?: boolean }
export const COREOS: CoreoDef[] = [
  { id: 'ola', name: 'Ola mexicana', emoji: '🌊', desc: 'A onda dá a volta no setor. Simples e bonita.', cost: 0, clima: 6, beats: 5 },
  { id: 'pulo', name: 'Pulo coletivo', emoji: '🦘', desc: 'Quem não pula... A arquibancada treme.', cost: 0, clima: 7, beats: 6 },
  { id: 'cachecol', name: 'Cachecolada', emoji: '🧣', desc: 'Cachecóis erguidos ao som do hino.', cost: 60, clima: 9, beats: 6 },
  { id: 'lanternas', name: 'Mar de luzes', emoji: '🔦', desc: 'Luzes de celular acendem em sequência. Só jogo grande.', cost: 90, clima: 11, beats: 7, big: true },
  { id: 'placas', name: 'Placas desenhadas', emoji: '🎨', desc: 'Você desenha o painel e o setor ergue as placas. Só jogo grande.', cost: 160, clima: 14, beats: 8, big: true },
];
export const coreoDef = (id: CoreoId) => COREOS.find((c) => c.id === id)!;

export const GRID_W = 12;
export const GRID_H = 6;
export const MIN_FILL = 18;
export const MAX_REHEARSALS = 3;
const REHEARSAL_MIN = 60;
const MAX_COREO = 16;
const FADE_MIN = 40;

export interface CoreoPlan {
  id: CoreoId; rehearsals: number; helpers: number; paid: number; member: boolean; at: number;
  design?: string; result?: { score: number; label: string; hits: number; total: number; at: number };
}
export interface CoreoState { plans: Record<string, CoreoPlan>; design: string; done: number; perfect: number; best: number }

export const blankDesign = () => '0'.repeat(GRID_W * GRID_H);
export function ensureCoreo(s: GameState): CoreoState {
  const c = (s.coreo ??= { plans: {}, design: blankDesign(), done: 0, perfect: 0, best: 0 });
  if (!c.design || c.design.length !== GRID_W * GRID_H) c.design = blankDesign();
  return c;
}

// ---------- Desenho das placas ----------
export const PRESETS: { id: string; name: string; make: () => string }[] = [
  { id: 'coracao', name: '❤️ Coração', make: () => grid((x, y) => { const dx = (x - 5.5) / 5.5, dy = (y - 2.2) / 2.6; return (dx * dx + dy * dy - 0.5) ** 3 - dx * dx * dy ** 3 * 0.9 < 0.02 && y < 5.4; }) },
  { id: 'listras', name: '🟥 Listras', make: () => grid((x) => Math.floor(x / 2) % 2 === 0) },
  { id: 'escudo', name: '🛡️ Escudo', make: () => grid((x, y) => x >= 3 && x <= 8 && (y < 4 || (y === 4 && x >= 4 && x <= 7) || (y === 5 && x >= 5 && x <= 6))) },
  { id: 'xis', name: '✖️ Xis', make: () => grid((x, y) => Math.abs(x / 2 - y - 0.25) < 0.9 || Math.abs((GRID_W - 1 - x) / 2 - y - 0.25) < 0.9) },
];
function grid(f: (x: number, y: number) => boolean): string {
  let o = '';
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) o += f(x, y) ? '1' : '0';
  return o;
}
export const fillOf = (d: string) => [...d].filter((c) => c === '1').length;
/** Desenho simétrico (espelhado na horizontal) rende bônus no ensaio. */
export function symmetric(d: string): boolean {
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W / 2; x++) if (d[y * GRID_W + x] !== d[y * GRID_W + (GRID_W - 1 - x)]) return false;
  return fillOf(d) > 0;
}
export function saveDesign(s: GameState, d: string): Res {
  if (typeof d !== 'string' || d.length !== GRID_W * GRID_H || /[^01]/.test(d)) return fail('Desenho inválido.');
  ensureCoreo(s).design = d;
  return ok('');
}

// ---------- Planejar ----------
export const homeGames = (s: GameState, days = 14) =>
  s.league.fixtures.filter((f) => !f.played && f.home === s.character.clubId && f.kickoff > s.now && f.kickoff < s.now + days * DAY).sort((a, b) => a.kickoff - b.kickoff).slice(0, 12);

export function coreoCost(s: GameState, id: CoreoId) {
  const base = coreoDef(id).cost;
  if (!base) return 0;
  const off = festaOff(s, 'mosaico');
  return Math.round(base * (off > 0 ? 1 - off : 1.3));
}

export function planCoreo(s: GameState, fixtureId: string, id: CoreoId, pay: PayMethod = { type: 'saldo' }): Res {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  const def = COREOS.find((c) => c.id === id);
  if (!f || !def) return fail('Jogo não encontrado.');
  if (f.played || f.home !== s.character.clubId) return fail('Coreografia é para jogos do seu time em casa.');
  if (def.big && !isBigGame(s, f)) return fail('Essa coreografia fica para clássico, final, mata-mata ou copa.');
  const co = ensureCoreo(s);
  if (co.plans[f.id]) return fail('Já existe uma coreografia planejada para esse jogo.');
  if (f.kickoff - s.now > 14 * DAY) return fail('Os preparativos abrem 14 dias antes do jogo.');
  if (f.kickoff - s.now < 3 * 60 * MIN) return fail('Tarde demais: faltam menos de 3h para o jogo.');
  const club = clubById(f.home);
  if (s.location.transit || s.location.cityId !== club.cityId) return fail(`Os preparativos são em ${club.name}.`);
  let design: string | undefined;
  if (id === 'placas') {
    design = co.design;
    if (fillOf(design) < MIN_FILL) return fail(`Desenhe o painel primeiro (pelo menos ${MIN_FILL} placas acesas).`);
  }
  const price = coreoCost(s, id);
  if (price > 0) {
    const res = charge(s, price, 'futebol', `Coreografia ${def.name} — ${club.short} x ${clubById(f.away).short}`, pay);
    if (!res.ok) return fail(res.error ?? 'Pagamento recusado.');
  }
  co.plans[f.id] = { id, rehearsals: 0, helpers: 0, paid: price, member: torcidaActive(s), at: s.now, ...(design ? { design } : {}) };
  s.needs.happiness = clamp(s.needs.happiness + 2);
  return ok(`${def.emoji} ${def.name} planejada${price ? ` (${brl(price)})` : ''}. Ensaie com a galera e comande no estádio!`);
}

/** Preparo (0-100): ensaios, amigos, organizada, desenho simétrico e bandeirão no setor. */
export function prepOf(s: GameState, fixtureId: string): number {
  const p = s.coreo?.plans[fixtureId];
  if (!p) return 0;
  const sym = p.design && symmetric(p.design) ? 8 : 0;
  const flag = s.festa?.carry[fixtureId] ? 5 : 0;
  const member = p.member ? 8 + rankIndex(s.torcida?.presence ?? 0) * 3 : 0;
  return clamp(20 + p.rehearsals * 15 + p.helpers * 7 + member + sym + flag, 0, 100);
}

export function rehearse(s: GameState, fixtureId: string): Res {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  const p = s.coreo?.plans[fixtureId];
  if (!f || !p || f.played) return fail('Planeje a coreografia antes de ensaiar.');
  if (p.rehearsals >= MAX_REHEARSALS) return fail('Já são 3 ensaios. Mais que isso só cansa.');
  const club = clubById(f.home);
  if (s.location.transit || s.location.cityId !== club.cityId) return fail(`Os ensaios são em ${club.name}.`);
  if (s.activity && s.activity.until > s.now) return fail('Você está ocupado agora.');
  if (f.kickoff - s.now < (REHEARSAL_MIN + 90) * MIN) return fail('Tarde demais para ensaiar.');
  if (s.needs.energy < 20) return fail('Sem energia para ensaiar.');
  p.rehearsals += 1;
  s.needs.energy = clamp(s.needs.energy - 6);
  s.needs.happiness = clamp(s.needs.happiness + 1);
  doTimedAction(s, 'torcida', 'Ensaio da coreografia', REHEARSAL_MIN);
  return ok(`🎼 Ensaio ${p.rehearsals}/${MAX_REHEARSALS} feito. Preparo ${prepOf(s, f.id)}%.`);
}

export const helperPool = (s: GameState) => s.people.filter((p) => p.clubId === s.character.clubId && p.affinity >= 25);

export function callCoreoHelpers(s: GameState, fixtureId: string): Res {
  const p = s.coreo?.plans[fixtureId];
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  if (!p || !f || f.played) return fail('Planeje a coreografia antes de chamar a galera.');
  if (p.helpers > 0) return fail('Você já chamou a galera.');
  const list = helperPool(s).slice(0, 6);
  if (!list.length) return fail('Nenhum amigo seu torce pelo mesmo clube (ou a amizade está fraca).');
  const r = R(s);
  let n = 0;
  for (const per of list) {
    if (!r.chance(0.35 + per.affinity / 200)) continue;
    n++; per.affinity = clamp(per.affinity + 3); per.lastContact = s.now;
  }
  p.helpers = n;
  if (!n) return ok('Ninguém pôde ajudar dessa vez.');
  return ok(`🤝 ${n} amigo(s) vão ajudar a comandar o setor.`);
}

// ---------- Executar no estádio ----------
export const qualityOf = (score: number) => (score >= 80 ? { label: 'Espetacular', mult: 1.4 } : score >= 55 ? { label: 'Bonita', mult: 1 } : { label: 'Tímida', mult: 0.6 });

/** Coreografia pendente para comandar agora: no estádio, nos primeiros minutos de jogo. */
export function coreoDue(s: GameState, f: Fixture, elapsed: number): CoreoPlan | null {
  const p = s.coreo?.plans[f.id];
  if (!p || p.result || elapsed < 0.4 || elapsed > 6) return null;
  return s.matchLog.find((e) => e.fixtureId === f.id)?.how === 'estadio' ? p : null;
}

export function runCoreo(s: GameState, fixtureId: string, hits: number, total: number): Res {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  const co = ensureCoreo(s);
  const p = co.plans[fixtureId];
  if (!f || !p) return fail('Coreografia não encontrada.');
  if (p.result) return fail('Essa coreografia já foi comandada.');
  const def = coreoDef(p.id);
  const t = Math.max(1, Math.round(total));
  const h = clamp(Math.round(Number.isFinite(hits) ? hits : 0), 0, t);
  const prep = prepOf(s, f.id);
  const score = Math.round(prep * 0.55 + (h / t) * 45);
  const q = qualityOf(score);
  p.result = { score, label: q.label, hits: h, total: t, at: s.now };
  co.done += 1;
  if (score >= 80) co.perfect += 1;
  co.best = Math.max(co.best, score);
  const gain = p.member && s.torcida ? addPresence(s, Math.round(18 * q.mult), 'mosaico') : 0;
  s.needs.happiness = clamp(s.needs.happiness + (score >= 80 ? 8 : score >= 55 ? 5 : 2));
  s.fan.reputation = clamp(s.fan.reputation + (score >= 80 ? 2 : 1));
  if (score >= 80) s.fan.passion = clamp(s.fan.passion + 0.4);
  const classic = isClassic(f);
  recordMemory(s, {
    key: `coreo:${f.id}`, category: 'estadio', art: def.emoji, hue: clubHue(s), place: venueOf(f).stadium,
    title: score >= 80 ? `Coreografia espetacular: ${def.name}` : `Coreografia: ${def.name}`,
    desc: `${classic ? 'Dia de clássico. ' : ''}Você comandou ${def.name.toLowerCase()} no setor. Nota ${score}.`,
    details: [{ label: 'Partida', value: `${clubById(f.home).name} x ${clubById(f.away).name}` }, { label: 'Data', value: fmtDateTime(f.kickoff) }, { label: 'Ensaios', value: String(p.rehearsals) }, { label: 'Amigos ajudando', value: String(p.helpers) }, { label: 'Acertos no ritmo', value: `${h}/${t}` }],
  });
  notify(s, `Coreografia ${q.label.toLowerCase()} ${def.emoji}`, `${def.name}: nota ${score}${gain ? ` (+${gain} de presença)` : ''}.`, score >= 55 ? 'sucesso' : 'jogo');
  return ok(`${def.emoji} ${def.name} ${q.label.toLowerCase()}! Nota ${score}. Clima +${coreoBonus(s, f.id, 0)}.`);
}

export const coreoInfo = (s: GameState, fixtureId: string) => {
  const p = s.coreo?.plans[fixtureId];
  return p ? { plan: p, def: coreoDef(p.id), prep: prepOf(s, fixtureId) } : null;
};

/** Bônus de clima: vale na hora e esmaece em 40 min de jogo. */
export function coreoBonus(s: GameState, fixtureId: string, elapsed: number): number {
  const p = s.coreo?.plans[fixtureId];
  if (!p?.result) return 0;
  const fade = Math.max(0, 1 - Math.max(0, elapsed) / FADE_MIN);
  return Math.min(MAX_COREO, Math.round(coreoDef(p.id).clima * qualityOf(p.result.score).mult * fade));
}

export function coreoLine(s: GameState, fixtureId: string, elapsed: number): string | null {
  const p = s.coreo?.plans[fixtureId];
  if (!p?.result || elapsed >= 5) return null;
  const d = coreoDef(p.id);
  return `${d.emoji} ${d.name} ${p.result.label.toLowerCase()} no setor: ${p.id === 'placas' ? 'o painel desenhado por você aparece inteiro' : 'a arquibancada inteira acompanha'}!`;
}
