import type { GameState } from './types';

/**
 * Cópia do jogo só para LER numa tela (os ensure* e prévias gravam campos que faltam).
 * O campeonato (milhares de jogos, 90% do peso) vai por referência: quem usa não pode alterar `league`.
 * structuredClone do jogo inteiro a cada redesenho travava o celular com o relógio andando.
 */
export function peek(g: GameState): GameState {
  const { league, ...rest } = g;
  return { ...structuredClone(rest), league } as GameState;
}
