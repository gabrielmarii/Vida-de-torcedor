// Modos de dificuldade: relaxado, realista (o jogo como sempre foi) e hardcore.
// Mexem em dinheiro (salário, contas, saldo inicial, prêmios) e em tempo (fome, sono e energia
// descem mais devagar ou mais rápido). Saves antigos não têm o campo: valem como "realista".
import type { GameState } from './types';
import { notify } from './util';

export type DifficultyId = 'relaxado' | 'realista' | 'hardcore';

export interface DifficultyDef {
  id: DifficultyId;
  label: string;
  emoji: string;
  desc: string;
  /** multiplica o salário que cai na conta */
  income: number;
  /** multiplica as contas mensais (água, luz, aluguel já em Moradia, internet etc.) */
  bills: number;
  /** multiplica a velocidade com que sono, fome e energia descem */
  needs: number;
  /** multiplica prêmios de metas e do quiz */
  reward: number;
  /** multiplica saldo e poupança iniciais ao criar o jogo */
  start: number;
  bullets: string[];
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyDef> = {
  relaxado: {
    id: 'relaxado', label: 'Relaxado', emoji: '🛋️', income: 1.15, bills: 0.85, needs: 0.8, reward: 1, start: 1.5,
    desc: 'Para curtir o futebol sem aperto: dinheiro sobra e o corpo pede menos.',
    bullets: ['Salário +15%', 'Contas −15%', 'Fome, sono e cansaço 20% mais lentos', 'Saldo e poupança iniciais ×1,5'],
  },
  realista: {
    id: 'realista', label: 'Realista', emoji: '⚖️', income: 1, bills: 1, needs: 1, reward: 1, start: 1,
    desc: 'O jogo como ele é: sem bônus e sem castigo.',
    bullets: ['Valores normais', 'Mesmo ritmo de sempre'],
  },
  hardcore: {
    id: 'hardcore', label: 'Hardcore', emoji: '🔥', income: 0.9, bills: 1.2, needs: 1.25, reward: 1.5, start: 0.7,
    desc: 'Dinheiro curto e tempo apertado: cada ingresso é uma decisão.',
    bullets: ['Salário −10%', 'Contas +20%', 'Fome, sono e cansaço 25% mais rápidos', 'Saldo e poupança iniciais ×0,7', 'Prêmios de metas e quiz ×1,5'],
  },
};

export const DIFFICULTY_ORDER: DifficultyId[] = ['relaxado', 'realista', 'hardcore'];

export const difficultyOf = (s: Pick<GameState, 'difficulty'>): DifficultyDef => DIFFICULTIES[s.difficulty ?? 'realista'] ?? DIFFICULTIES.realista;

export function setDifficulty(s: GameState, id: DifficultyId): { ok: boolean; msg: string } {
  if (!DIFFICULTIES[id]) return { ok: false, msg: 'Modo desconhecido.' };
  if ((s.difficulty ?? 'realista') === id) return { ok: true, msg: `Você já está no modo ${DIFFICULTIES[id].label}.` };
  s.difficulty = id;
  notify(s, `Modo ${DIFFICULTIES[id].label} ${DIFFICULTIES[id].emoji}`, DIFFICULTIES[id].desc, 'info');
  return { ok: true, msg: `Modo ${DIFFICULTIES[id].label} ativado.` };
}

/** Aplica a velocidade das necessidades: só a parte que desce (sono, fome, energia) muda. */
export function scaleNeedsDrop(s: GameState, before: { sleep: number; satiety: number; energy: number }) {
  const k = difficultyOf(s).needs;
  if (k === 1) return;
  const n = s.needs;
  for (const key of ['sleep', 'satiety', 'energy'] as const) {
    const d = n[key] - before[key];
    if (d < 0) n[key] = before[key] + d * k;
  }
}
