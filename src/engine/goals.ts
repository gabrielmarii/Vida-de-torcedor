// Metas de longo prazo do torcedor (Perfil › Metas): missões que levam semanas ou temporadas,
// com recompensa em dinheiro e XP. O progresso é calculado a partir do estado do jogo, então
// saves antigos já entram contando o que foi feito. Conquistas (engine/achievements.ts) são
// marcos avulsos; metas são projetos maiores e escalam com o modo de dificuldade.
import { CLUBS, SERIE_B_CLUBS } from '../data/clubs';
import { ALBUM_TOTAL } from '../data/collections';
import { addXp, unlock } from './achievements';
import { albumProgress } from './collections';
import { difficultyOf } from './difficulty';
import { earn, netWorth } from './finance';
import { ensureAlbum } from './album';
import { ensureLiveGames } from './liveBoost';
import { ensureMemories, recordMemory, clubHue } from './memories';
import { DAY } from './time';
import type { GameState } from './types';
import { brl, notify } from './util';

export type GoalGroup = 'estadios' | 'jogos' | 'colecao' | 'viagem' | 'dinheiro' | 'vida' | 'aovivo';

export interface GoalDef {
  id: string;
  group: GoalGroup;
  emoji: string;
  name: string;
  desc: string;
  target: number;
  money: number;
  xp: number;
  /** como mostrar o progresso (padrão: "x / meta") */
  unit?: 'brl';
  prog: (s: GameState) => number;
}

export const GOAL_GROUPS: { id: GoalGroup; label: string; emoji: string }[] = [
  { id: 'estadios', label: 'Estádios', emoji: '🏟️' },
  { id: 'jogos', label: 'Jogos', emoji: '🎟️' },
  { id: 'colecao', label: 'Coleção', emoji: '📚' },
  { id: 'viagem', label: 'Viagens', emoji: '✈️' },
  { id: 'dinheiro', label: 'Dinheiro', emoji: '💰' },
  { id: 'vida', label: 'Vida', emoji: '🌿' },
  { id: 'aovivo', label: 'Ao vivo', emoji: '🎮' },
];

const seen = (s: GameState, list: { stadium: string }[]) => {
  const have = new Set(s.fan.stadiums);
  return new Set(list.map((c) => c.stadium).filter((x) => have.has(x))).size;
};
const stadiumsOf = (list: { stadium: string }[]) => new Set(list.map((c) => c.stadium)).size;
const A_TOTAL = stadiumsOf(CLUBS);
const B_TOTAL = stadiumsOf(SERIE_B_CLUBS);

export const GOALS: GoalDef[] = [
  { id: 'tour-a-10', group: 'estadios', emoji: '🧭', name: 'Meio caminho da Série A', desc: 'Conheça 10 estádios diferentes de clubes da Série A.', target: 10, money: 1500, xp: 300, prog: (s) => seen(s, CLUBS) },
  { id: 'tour-a', group: 'estadios', emoji: '🏟️', name: 'Tour da Série A', desc: `Veja um jogo em cada estádio da Série A (${A_TOTAL} estádios).`, target: A_TOTAL, money: 6000, xp: 1000, prog: (s) => seen(s, CLUBS) },
  { id: 'tour-b', group: 'estadios', emoji: '🚏', name: 'Tour da Série B', desc: `Veja um jogo em cada estádio da Série B (${B_TOTAL} estádios).`, target: B_TOTAL, money: 4000, xp: 700, prog: (s) => seen(s, SERIE_B_CLUBS) },
  { id: 'estadios-25', group: 'estadios', emoji: '🌎', name: 'Mapa cheio de pinos', desc: 'Conheça 25 estádios no total.', target: 25, money: 3500, xp: 600, prog: (s) => s.fan.stadiums.length },
  { id: 'jogos-50', group: 'jogos', emoji: '🎟️', name: 'Cadeira cativa', desc: 'Assista a 50 jogos no estádio.', target: 50, money: 2500, xp: 400, prog: (s) => s.fan.gamesAttended },
  { id: 'jogos-200', group: 'jogos', emoji: '🔥', name: 'Patrimônio da arquibancada', desc: 'Assista a 200 jogos no estádio.', target: 200, money: 10000, xp: 1500, prog: (s) => s.fan.gamesAttended },
  { id: 'fora-10', group: 'jogos', emoji: '🚌', name: 'Fiel na estrada', desc: 'Acompanhe o time em 10 jogos fora de casa.', target: 10, money: 2000, xp: 300, prog: (s) => s.fan.awayGames },
  { id: 'classicos-5', group: 'jogos', emoji: '⚔️', name: 'Sangue no clássico', desc: 'Veja 5 clássicos no estádio.', target: 5, money: 1500, xp: 250, prog: (s) => s.fan.classicsAttended },
  { id: 'finais-3', group: 'jogos', emoji: '🏆', name: 'Noites de decisão', desc: 'Esteja em 3 finais no estádio.', target: 3, money: 3000, xp: 500, prog: (s) => s.fan.finalsAttended },
  { id: 'album-meio', group: 'colecao', emoji: '📖', name: 'Álbum pela metade', desc: 'Cole metade das figurinhas do álbum do ano.', target: Math.ceil(ALBUM_TOTAL / 2), money: 1500, xp: 300, prog: (s) => albumProgress(s).have },
  { id: 'album-cheio', group: 'colecao', emoji: '🏅', name: 'Álbum completo', desc: 'Complete o álbum de figurinhas do ano.', target: ALBUM_TOTAL, money: 8000, xp: 1200, prog: (s) => albumProgress(s).have },
  { id: 'fotos-25', group: 'colecao', emoji: '📸', name: 'Fotógrafo da torcida', desc: 'Guarde 25 fotos no Álbum do estádio.', target: 25, money: 800, xp: 150, prog: (s) => ensureAlbum(s).length },
  { id: 'memorias-30', group: 'colecao', emoji: '🕰️', name: 'Historiador do clube', desc: 'Registre 30 Memórias de Arquibancada.', target: 30, money: 1000, xp: 200, prog: (s) => ensureMemories(s).length },
  { id: 'viagens-10', group: 'viagem', emoji: '🧳', name: 'Mala sempre pronta', desc: 'Faça 10 viagens.', target: 10, money: 2000, xp: 300, prog: (s) => s.fan.trips },
  { id: 'viagens-30', group: 'viagem', emoji: '🌍', name: 'Cidadão do mundo', desc: 'Faça 30 viagens.', target: 30, money: 6000, xp: 800, prog: (s) => s.fan.trips },
  { id: 'poupanca-50k', group: 'dinheiro', emoji: '🐷', name: 'Reserva parruda', desc: 'Junte R$ 50.000 na poupança.', target: 50000, money: 3000, xp: 600, unit: 'brl', prog: (s) => s.finance.savings },
  { id: 'patrimonio-250k', group: 'dinheiro', emoji: '🏦', name: 'Patrimônio de peso', desc: 'Chegue a R$ 250.000 de patrimônio.', target: 250000, money: 6000, xp: 900, unit: 'brl', prog: (s) => Math.round(netWorth(s)) },
  { id: 'amigos-10', group: 'vida', emoji: '🍻', name: 'Galera da arquibancada', desc: 'Tenha 10 amigos com afinidade 60 ou mais.', target: 10, money: 1500, xp: 250, prog: (s) => s.people.filter((p) => p.role === 'amigo' && p.affinity >= 60).length },
  { id: 'palpite-exato-5', group: 'aovivo', emoji: '🎯', name: 'Olho de vidente', desc: 'Cravar 5 placares exatos no palpite do jogo.', target: 5, money: 1500, xp: 300, prog: (s) => ensureLiveGames(s).exactTotal },
  { id: 'bola-parada-10', group: 'aovivo', emoji: '🥅', name: 'Sabe onde ele bate', desc: 'Acerte 10 palpites de pênalti ou escanteio.', target: 10, money: 800, xp: 150, prog: (s) => s.liveBoost?.arcadeStat.hits ?? 0 },
  { id: 'grito-10', group: 'aovivo', emoji: '📣', name: 'Voz da geral', desc: 'Faça o estádio cantar de verdade em 10 gritos.', target: 10, money: 800, xp: 150, prog: (s) => ensureLiveGames(s).shout.great },
  { id: 'quiz-30', group: 'aovivo', emoji: '🧠', name: 'Enciclopédia do futebol', desc: 'Acerte 30 perguntas do quiz do intervalo.', target: 30, money: 1200, xp: 200, prog: (s) => ensureLiveGames(s).quiz.right },
  { id: 'infiltrado-3', group: 'aovivo', emoji: '🕶️', name: 'Rosto na multidão', desc: 'Termine 3 jogos no meio da torcida rival sem ser descoberto.', target: 3, money: 1500, xp: 300, prog: (s) => s.moments?.cleanGames ?? 0 },
  { id: 'lances-15', group: 'aovivo', emoji: '⚡', name: 'Reflexo de torcedor', desc: 'Vença 15 lances: infiltrado, chefe, antena ou bola na arquibancada.', target: 15, money: 1200, xp: 250, prog: (s) => Object.values(s.moments?.stats ?? {}).reduce((n, x) => n + x.win, 0) },
  { id: 'quiz-perfeito-3', group: 'aovivo', emoji: '💡', name: 'Gabaritou três vezes', desc: 'Acerte as 3 perguntas do quiz em 3 jogos.', target: 3, money: 1000, xp: 200, prog: (s) => ensureLiveGames(s).quiz.perfect },
];

export interface GoalsState {
  /** dia (timestamp) em que a meta foi cumprida */
  done: Record<string, number>;
  /** dinheiro pago ao resgatar */
  claimed: Record<string, number>;
  /** metas fixadas no topo (até 3) */
  pinned: string[];
  checkedDay?: number;
}

export function ensureGoals(s: GameState): GoalsState {
  const g = (s.goals ??= { done: {}, claimed: {}, pinned: [] } as GoalsState);
  g.done ??= {}; g.claimed ??= {}; g.pinned ??= [];
  return g;
}

export const goalById = (id: string) => GOALS.find((g) => g.id === id);
export const goalReward = (s: GameState, g: GoalDef) => Math.round((g.money * difficultyOf(s).reward) / 10) * 10;
export const goalXp = (s: GameState, g: GoalDef) => Math.round(g.xp * (difficultyOf(s).reward >= 1.5 ? 1.25 : 1));

export interface GoalView { def: GoalDef; value: number; pct: number; done: boolean; claimed: boolean; pinned: boolean; reward: number; xp: number }

export function goalView(s: GameState, def: GoalDef): GoalView {
  const g = ensureGoals(s);
  const value = Math.min(def.target, Math.max(0, Math.round(def.prog(s))));
  return { def, value, pct: Math.round((value / def.target) * 100), done: value >= def.target || g.done[def.id] !== undefined, claimed: g.claimed[def.id] !== undefined, pinned: g.pinned.includes(def.id), reward: goalReward(s, def), xp: goalXp(s, def) };
}
export const allGoals = (s: GameState) => GOALS.map((d) => goalView(s, d));

/** Marca metas cumpridas (uma checagem por dia de jogo, ou quando force). */
export function checkGoals(s: GameState, force = false) {
  const g = ensureGoals(s);
  const day = Math.floor(s.now / DAY);
  if (!force && g.checkedDay === day) return;
  g.checkedDay = day;
  for (const def of GOALS) {
    if (g.done[def.id] !== undefined) continue;
    if (def.prog(s) < def.target) continue;
    g.done[def.id] = s.now;
    notify(s, `Meta cumprida: ${def.name} ${def.emoji}`, `${def.desc} Resgate ${brl(goalReward(s, def))} em Perfil › Metas.`, 'sucesso');
    recordMemory(s, { key: `meta:${def.id}`, category: 'conquista', title: `Meta cumprida: ${def.name}`, desc: def.desc, place: '', art: def.emoji, hue: clubHue(s), details: [{ label: 'Meta', value: def.name }], silent: true });
  }
  const n = Object.keys(g.claimed).length;
  if (n >= 5) unlock(s, 'metas-5');
  if (n >= 15) unlock(s, 'metas-15');
}

export function claimGoal(s: GameState, id: string): { ok: boolean; msg: string } {
  const def = goalById(id);
  if (!def) return { ok: false, msg: 'Meta não encontrada.' };
  checkGoals(s, true);
  const g = ensureGoals(s);
  if (g.done[id] === undefined) return { ok: false, msg: 'Essa meta ainda não foi cumprida.' };
  if (g.claimed[id] !== undefined) return { ok: false, msg: 'Recompensa já resgatada.' };
  const v = goalReward(s, def);
  g.claimed[id] = v;
  earn(s, v, 'outros', `Meta: ${def.name}`);
  addXp(s, goalXp(s, def));
  checkGoals(s, true);
  return { ok: true, msg: `Meta resgatada: ${brl(v)} e ${goalXp(s, def)} XP. 🎉` };
}

export function claimAllGoals(s: GameState): { ok: boolean; msg: string } {
  checkGoals(s, true);
  const g = ensureGoals(s);
  let n = 0; let total = 0;
  for (const def of GOALS) {
    if (g.done[def.id] === undefined || g.claimed[def.id] !== undefined) continue;
    const r = claimGoal(s, def.id);
    if (r.ok) { n++; total += g.claimed[def.id] ?? 0; }
  }
  return n ? { ok: true, msg: `${n} meta(s) resgatadas: ${brl(total)}.` } : { ok: false, msg: 'Nenhuma meta para resgatar.' };
}

export function togglePin(s: GameState, id: string): { ok: boolean; msg: string } {
  const g = ensureGoals(s);
  if (g.pinned.includes(id)) { g.pinned = g.pinned.filter((x) => x !== id); return { ok: true, msg: 'Meta desafixada.' }; }
  if (g.pinned.length >= 3) return { ok: false, msg: 'Só dá para fixar 3 metas. Desafixe uma antes.' };
  g.pinned.push(id);
  return { ok: true, msg: 'Meta fixada no topo.' };
}

/** Metas mais perto de acabar (para o Início). */
export function nearestGoals(s: GameState, n = 3): GoalView[] {
  const g = ensureGoals(s);
  const pinned = g.pinned.map((id) => goalById(id)).filter((d): d is GoalDef => !!d).map((d) => goalView(s, d)).filter((v) => !v.claimed);
  const rest = allGoals(s).filter((v) => !v.claimed && !v.pinned && !v.done).sort((a, b) => b.pct - a.pct);
  return [...pinned, ...rest].slice(0, n);
}
