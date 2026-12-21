// Observadores de gasto (orçamento do torcedor etc.). Módulo sem imports para evitar ciclos com as finanças.
import type { GameState, TxCategory } from './types';

export const spendHooks: ((s: GameState, category: TxCategory, amount: number) => void)[] = [];
