import { useRef } from 'react';
import type { GameState } from '../engine/types';
import { useGame } from './gameStore';

const BUCKET = 30 * 60_000; // meia hora de jogo

export interface Calm { raw: GameState; shown: GameState }

/**
 * Próxima versão do jogo que a tela deve mostrar: ações do jogador (o relógio não andou) aparecem na hora;
 * passos do relógio só a cada meia hora de jogo.
 */
export function calmStep(prev: Calm | null, g: GameState): Calm {
  if (!prev || prev.raw === g) return prev ?? { raw: g, shown: g };
  const action = g.now === prev.raw.now;
  const sameBucket = Math.floor(g.now / BUCKET) === Math.floor(prev.shown.now / BUCKET);
  return { raw: g, shown: action || !sameBucket ? g : prev.shown };
}

/** Como `useGame((s) => s.game)!`, sem redesenhar a cada passo do relógio. Para telas pesadas que não mostram a hora. */
export function useCalmGame(): GameState {
  const ref = useRef<Calm | null>(null);
  return useGame((s) => {
    ref.current = calmStep(ref.current, s.game!);
    return ref.current.shown;
  });
}
