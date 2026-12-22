// Legado: o que fazer DEPOIS de zerar o jogo (e no Jogo Novo+). Marcos de longo prazo medidos
// desde a final, plano do ano (3 desafios por ano), "superar o ancestral" e as heranças que o
// herdeiro escolhe ao começar. Tudo é calculado do estado do jogo (sem ganchos pesados).
import { clubById } from '../data/clubs';
import { addXp } from './achievements';
import { earn, netWorth } from './finance';
import { clubHue, ensureMemories, recordMemory } from './memories';
import { ensureLenda, type HallEntry } from './lenda';
import { addPerson } from './social';
import { clubTitles, totalTitles } from './titles';
import type { GameState } from './types';
import { brl, clamp, notify, uid } from './util';

interface Res { ok: boolean; msg: string }
export interface Snap { games: number; stadiums: number; trips: number; titles: number; mems: number; worth: number; friends: number; coreo: number }
export interface LegadoYear { y: number; snap: Snap; picks: string[]; paid?: boolean }
export interface LegadoState { base?: Snap; claimed: Record<string, number>; year?: LegadoYear; years: number; perks: string[] }

export function snapOf(s: GameState): Snap {
  return {
    games: s.fan.gamesAttended, stadiums: s.fan.stadiums.length, trips: s.fan.trips, titles: totalTitles(clubTitles(s, s.character.clubId)),
    mems: ensureMemories(s).length, worth: Math.round(netWorth(s)), friends: s.people.filter((p) => p.role === 'amigo' && p.affinity >= 70).length, coreo: s.coreo?.done ?? 0,
  };
}
export const legadoOpen = (s: GameState) => { const l = s.lenda; return !!l && (l.doneAt !== undefined || !!l.plus); };

export function ensureLegado(s: GameState): LegadoState {
  const g = (s.legado ??= { claimed: {}, years: 0, perks: [] });
  g.claimed ??= {}; g.perks ??= []; g.years ||= 0;
  if (legadoOpen(s)) {
    g.base ??= snapOf(s);
    rollYear(s, g);
  }
  return g;
}

// ---------- Marcos desde a final ----------
type Key = keyof Snap;
export interface Track { id: string; emoji: string; name: string; key: Key; unit: string; tiers: [number, number, number]; money: [number, number, number]; xp: [number, number, number] }
export const TRACKS: Track[] = [
  { id: 'jogos', emoji: '🎟️', name: 'Mais jogos na cadeira', key: 'games', unit: 'jogos', tiers: [50, 150, 300], money: [8000, 25000, 80000], xp: [800, 2500, 8000] },
  { id: 'estadios', emoji: '🏟️', name: 'Estádios novos', key: 'stadiums', unit: 'estádios', tiers: [3, 8, 15], money: [8000, 25000, 80000], xp: [800, 2500, 8000] },
  { id: 'viagens', emoji: '✈️', name: 'Mais estrada', key: 'trips', unit: 'viagens', tiers: [10, 30, 60], money: [8000, 25000, 80000], xp: [800, 2500, 8000] },
  { id: 'titulos', emoji: '🏆', name: 'Taças da nova era', key: 'titles', unit: 'títulos', tiers: [1, 3, 6], money: [10000, 30000, 90000], xp: [1000, 3000, 9000] },
  { id: 'memorias', emoji: '📚', name: 'Memórias novas', key: 'mems', unit: 'memórias', tiers: [25, 75, 150], money: [6000, 20000, 60000], xp: [600, 2000, 6000] },
  { id: 'patrimonio', emoji: '💰', name: 'Patrimônio da paixão', key: 'worth', unit: 'R$', tiers: [100000, 500000, 2000000], money: [10000, 30000, 100000], xp: [1000, 3000, 9000] },
  { id: 'amigos', emoji: '🫂', name: 'Galera nova de confiança', key: 'friends', unit: 'amigos', tiers: [3, 8, 15], money: [6000, 20000, 60000], xp: [600, 2000, 6000] },
  { id: 'coreo', emoji: '🎼', name: 'Coreografias comandadas', key: 'coreo', unit: 'coreos', tiers: [3, 10, 25], money: [6000, 20000, 60000], xp: [600, 2000, 6000] },
];
export const TIER_NAMES = ['Bronze', 'Prata', 'Ouro'];
const delta = (s: GameState, g: LegadoState, k: Key) => Math.max(0, snapOf(s)[k] - (g.base?.[k] ?? 0));

export interface TrackView { t: Track; value: number; tier: number; next: number | null; claimable: number[] }
export function trackViews(s: GameState): TrackView[] {
  const g = ensureLegado(s);
  const cur = snapOf(s);
  return TRACKS.map((t) => {
    const value = Math.max(0, cur[t.key] - (g.base?.[t.key] ?? 0));
    const reached = t.tiers.filter((x) => value >= x).length;
    const claimable = [0, 1, 2].filter((i) => value >= t.tiers[i] && g.claimed[`${t.id}:${i}`] === undefined);
    return { t, value, tier: reached, next: reached < 3 ? t.tiers[reached] : null, claimable };
  });
}
export function claimTier(s: GameState, id: string, i: number): Res {
  const t = TRACKS.find((x) => x.id === id);
  const g = ensureLegado(s);
  if (!t || i < 0 || i > 2) return { ok: false, msg: 'Marco não encontrado.' };
  if (g.claimed[`${id}:${i}`] !== undefined) return { ok: false, msg: 'Já resgatado.' };
  if (delta(s, g, t.key) < t.tiers[i]) return { ok: false, msg: 'Ainda falta para esse marco.' };
  g.claimed[`${id}:${i}`] = s.now;
  earn(s, t.money[i], 'outros', `Legado: ${t.name} (${TIER_NAMES[i]})`);
  addXp(s, t.xp[i]);
  return { ok: true, msg: `${t.emoji} ${t.name} ${TIER_NAMES[i]}: ${brl(t.money[i])} e ${t.xp[i]} XP.` };
}
export function claimAllTiers(s: GameState): Res {
  let n = 0; let money = 0;
  for (const v of trackViews(s)) for (const i of v.claimable) { const r = claimTier(s, v.t.id, i); if (r.ok) { n++; money += v.t.money[i]; } }
  for (const v of ancestorViews(s)) if (v.done && !v.claimed) { const r = claimAncestor(s, v.id); if (r.ok) { n++; money += ANCESTOR_MONEY; } }
  return n ? { ok: true, msg: `${n} recompensa(s) resgatadas: ${brl(money)}.` } : { ok: false, msg: 'Nada para resgatar agora.' };
}

// ---------- Plano do ano ----------
export interface YearChallenge { id: string; emoji: string; text: string; key: Key; target: number }
export const YEAR_POOL: YearChallenge[] = [
  { id: 'y-jogos', emoji: '🎟️', text: 'Ver 20 jogos no estádio', key: 'games', target: 20 },
  { id: 'y-jogos-lite', emoji: '🎟️', text: 'Ver 12 jogos no estádio', key: 'games', target: 12 },
  { id: 'y-est', emoji: '🏟️', text: 'Conhecer 2 estádios novos', key: 'stadiums', target: 2 },
  { id: 'y-trip', emoji: '✈️', text: 'Fazer 4 viagens atrás do time', key: 'trips', target: 4 },
  { id: 'y-mem', emoji: '📸', text: 'Guardar 12 memórias novas', key: 'mems', target: 12 },
  { id: 'y-amigo', emoji: '🍻', text: 'Ter mais 2 amigos de confiança', key: 'friends', target: 2 },
  { id: 'y-coreo', emoji: '🎼', text: 'Comandar 2 coreografias no estádio', key: 'coreo', target: 2 },
  { id: 'y-taca', emoji: '🏆', text: 'Ver o time ser campeão de algo', key: 'titles', target: 1 },
  { id: 'y-grana', emoji: '💰', text: 'Juntar mais R$ 20 mil de patrimônio', key: 'worth', target: 20000 },
];
const YEAR_REWARD = { money: 12000, xp: 1500 };
const yearOf = (s: GameState) => new Date(s.now).getFullYear();

function pickYear(s: GameState, y: number): string[] {
  const gen = ensureLenda(s).gen;
  const pool = YEAR_POOL.filter((c) => c.id !== (y % 2 ? 'y-jogos-lite' : 'y-jogos'));
  const out: string[] = [];
  let h = (y * 2654435761 + gen * 40503) >>> 0;
  while (out.length < 3) {
    h = (h * 1103515245 + 12345) >>> 0;
    const c = pool[(h >>> 8) % pool.length];
    if (!out.includes(c.id) && !out.some((o) => YEAR_POOL.find((p) => p.id === o)?.key === c.key)) out.push(c.id);
  }
  return out;
}
function rollYear(s: GameState, g: LegadoState) {
  const y = yearOf(s);
  if (g.year?.y === y) return;
  if (g.year && !g.year.paid && yearViews(s, g.year).every((v) => v.done)) payYear(s, g);
  g.year = { y, snap: snapOf(s), picks: pickYear(s, y) };
}
export interface YearView { c: YearChallenge; value: number; done: boolean }
function yearViews(s: GameState, yr: LegadoYear): YearView[] {
  const cur = snapOf(s);
  return yr.picks.map((id) => {
    const c = YEAR_POOL.find((x) => x.id === id)!;
    const value = Math.max(0, cur[c.key] - yr.snap[c.key]);
    return { c, value, done: value >= c.target };
  });
}
export function currentYear(s: GameState) {
  const g = ensureLegado(s);
  return g.year ? { y: g.year.y, paid: !!g.year.paid, views: yearViews(s, g.year), reward: YEAR_REWARD, years: g.years } : null;
}
function payYear(s: GameState, g: LegadoState) {
  if (!g.year || g.year.paid) return;
  g.year.paid = true; g.years += 1;
  earn(s, YEAR_REWARD.money, 'outros', `Legado: ano ${g.year.y}`);
  addXp(s, YEAR_REWARD.xp);
  s.fan.reputation = clamp(s.fan.reputation + 2);
  recordMemory(s, { key: `legado:ano:${g.year.y}`, category: 'conquista', art: '🌟', hue: clubHue(s), title: `Ano de Lenda ${g.year.y}`, desc: 'Você cumpriu os 3 desafios do ano com o clube no peito.', place: clubById(s.character.clubId).stadium, details: [] });
  notify(s, `Ano de Lenda ${g.year.y} 🌟`, `${brl(YEAR_REWARD.money)} e ${YEAR_REWARD.xp} XP.`, 'sucesso');
}
export function claimYear(s: GameState): Res {
  const g = ensureLegado(s);
  if (!g.year) return { ok: false, msg: 'Sem plano do ano.' };
  if (g.year.paid) return { ok: false, msg: 'Esse ano já foi resgatado.' };
  if (!yearViews(s, g.year).every((v) => v.done)) return { ok: false, msg: 'Ainda faltam desafios do ano.' };
  payYear(s, g);
  return { ok: true, msg: `Ano de Lenda! ${brl(YEAR_REWARD.money)} e ${YEAR_REWARD.xp} XP. 🌟` };
}

// ---------- Superar o ancestral ----------
export const ANCESTOR_MONEY = 10000;
export interface AncestorView { id: string; emoji: string; text: string; value: number; target: number; done: boolean; claimed: boolean; who: string }
export function ancestorViews(s: GameState): AncestorView[] {
  const a = s.lenda?.ancestors?.[0];
  if (!a) return [];
  const g = s.legado;
  const cur = { games: s.fan.gamesAttended, titles: totalTitles(clubTitles(s, s.character.clubId)), trips: s.fan.trips, stadiums: s.fan.stadiums.length };
  const rows: [string, string, string, number, number][] = [
    ['games', '🎟️', 'jogos no estádio', cur.games, a.games], ['titles', '🏆', 'títulos vividos', cur.titles, a.titles], ['trips', '✈️', 'viagens', cur.trips, a.trips],
  ];
  return rows.map(([id, emoji, label, value, theirs]) => {
    const target = Math.max(1, theirs + 1);
    return { id, emoji, text: `Passar ${a.name} em ${label} (${theirs})`, value, target, done: value >= target, claimed: g?.claimed[`anc:${id}`] !== undefined, who: a.name };
  });
}
export function claimAncestor(s: GameState, id: string): Res {
  const v = ancestorViews(s).find((x) => x.id === id);
  const g = ensureLegado(s);
  if (!v) return { ok: false, msg: 'Desafio não encontrado.' };
  if (!v.done) return { ok: false, msg: 'Ainda não passou o ancestral.' };
  if (v.claimed) return { ok: false, msg: 'Já resgatado.' };
  g.claimed[`anc:${id}`] = s.now;
  earn(s, ANCESTOR_MONEY, 'outros', `Legado: passou ${v.who}`);
  addXp(s, 1500);
  s.fan.passion = clamp(s.fan.passion + 1);
  return { ok: true, msg: `${v.emoji} Você passou ${v.who}! ${brl(ANCESTOR_MONEY)} e 1.500 XP.` };
}

// ---------- Heranças do Jogo Novo+ ----------
export interface Perk { id: string; emoji: string; name: string; desc: string }
export const PERKS: Perk[] = [
  { id: 'caixa', emoji: '📦', name: 'Caixa do ancestral', desc: 'Começa com camisa, cachecol e ingresso antigos na Vitrine.' },
  { id: 'poupanca', emoji: '🏦', name: 'Poupança da família', desc: '+50% de herança em dinheiro.' },
  { id: 'fama', emoji: '📣', name: 'Sobrenome conhecido', desc: 'A torcida já te reconhece: reputação +15, paixão +8.' },
  { id: 'padrinho', emoji: '🧓', name: 'Padrinho de arquibancada', desc: 'Um velho amigo do ancestral vira seu amigo de confiança.' },
  { id: 'historias', emoji: '📖', name: 'Histórias de família', desc: '3 Memórias herdadas já no seu álbum.' },
];
export const perkLimit = (gen: number) => (gen >= 3 ? 3 : 2);

/** Aplica as heranças escolhidas (chamado por applyPlus). */
export function applyPerks(s: GameState, entry: HallEntry, picks: string[]) {
  const g = (s.legado ??= { claimed: {}, years: 0, perks: [] });
  const list = [...new Set(picks)].filter((id) => PERKS.some((p) => p.id === id)).slice(0, perkLimit(entry.gen + 1));
  g.perks = list;
  const club = clubById(entry.clubId);
  const first = entry.name.split(' ')[0];
  const give = (name: string, category: 'camisa' | 'cachecol' | 'ingresso' | 'historico', note: string) => {
    const id = uid(s, 'inv');
    s.inventory.push({ id, itemId: `heranca:${id}`, name, category, acquiredAt: s.now, note, displayed: true, value: 0 });
  };
  for (const id of list) {
    if (id === 'caixa') {
      give(`Camisa retrô do ${first} (${club.short})`, 'camisa', `Vestida por ${entry.name} nos tempos de arquibancada.`);
      give(`Cachecol gasto do ${first}`, 'cachecol', 'Cheira a domingo de estádio.');
      give(`Ingresso antigo de ${entry.name}`, 'ingresso', `${entry.games} jogos depois, esse foi guardado.`);
    }
    if (id === 'poupanca') earn(s, Math.round(plusMoney(entry) * 0.5), 'outros', `Poupança da família (${entry.name})`);
    if (id === 'fama') { s.fan.reputation = clamp(s.fan.reputation + 15); s.fan.passion = clamp(s.fan.passion + 8); }
    if (id === 'padrinho') {
      addPerson(s, { name: 'Seu Osvaldo', nickname: 'Osvaldo', gender: 'm', role: 'amigo', clubId: entry.clubId, cityId: s.character.homeCityId, birth: s.now - 68 * 365.25 * 86400000, emoji: '🧓', trait: 'veterano', inTorcida: true, note: `Amigo de arquibancada de ${entry.name}.` });
      const p = s.people[s.people.length - 1];
      if (p) p.affinity = 75;
    }
    if (id === 'historias') {
      const tales = [
        ['Primeiro jogo de família', `${entry.name} contava do primeiro jogo no ${club.stadium}.`, '🎟️'],
        [`${entry.trips} viagens de ônibus`, 'As melhores histórias da família começaram numa estrada.', '🚌'],
        ['A taça que ficou na prateleira', `${entry.titles} título(s) viraram conversa de domingo.`, '🏆'],
      ];
      tales.forEach(([title, desc, art], i) => recordMemory(s, { key: `legado:hist:${i}`, category: 'vida', art, hue: clubHue(s), title, desc, place: club.stadium, details: [{ label: 'Contada por', value: entry.name }] }));
    }
  }
}
const plusMoney = (e: HallEntry) => Math.min(100000, 5000 + e.titles * 2000 + e.gen * 3000 + (e.final ? 10000 : 0));
