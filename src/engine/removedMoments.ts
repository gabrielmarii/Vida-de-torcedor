// Os "lances de torcedor" (infiltrado, chefe, antena e bola na arquibancada) saíram do jogo.
// Saves que passaram por eles guardam ids que não existem mais; aqui eles são limpos ao abrir.
// Dinheiro, XP, memórias e a bola guardada ficam com o jogador.
import type { GameState } from './types';

const ACHIEVEMENT_IDS = ['agente-duplo', 'bola-na-mao', 'chefe-convertido'];
const GOAL_IDS = ['infiltrado-3', 'lances-15'];

export function dropMoments(s: GameState) {
  delete (s as GameState & { moments?: unknown }).moments;
  for (const id of ACHIEVEMENT_IDS) if (s.achievements) delete s.achievements[id];
  for (const r of Object.values(s.lifeUp?.recaps ?? {})) r.achievements = r.achievements.filter((id) => !ACHIEVEMENT_IDS.includes(id));
  const g = s.goals;
  if (!g) return;
  for (const id of GOAL_IDS) { delete g.done?.[id]; delete g.claimed?.[id]; }
  if (g.pinned) g.pinned = g.pinned.filter((id) => !GOAL_IDS.includes(id));
}
