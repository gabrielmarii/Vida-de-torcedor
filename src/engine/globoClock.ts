import { FIRST_HALF_END, SECOND_HALF_START } from './live';

export interface GloboClock {
  /** 1T, 2T, INT, FIM ou vazio no pré-jogo. */
  phase: string;
  /** Relógio do tempo regulamentar (mm:ss). */
  main: string;
  /** Acréscimos do período (ex.: 4) e relógio dos acréscimos (mm:ss). */
  extra?: { add: number; clock: string };
  /** Relógio corrido (45:07 nos acréscimos do 1º tempo, 90:12 no 2º), usado no placar do Paulistão. */
  run: string;
}

const mmss = (min: number) => {
  const t = Math.max(0, Math.floor(min * 60));
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

/** Relógio no estilo do placar da Globo a partir dos minutos reais desde o apito. */
export function globoClock(elapsed: number, finished = false): GloboClock {
  if (finished) return { phase: 'FIM', main: '90:00', run: '90:00' };
  if (elapsed < 0) return { phase: '', main: '00:00', run: '00:00' };
  if (elapsed <= 45) return { phase: '1T', main: mmss(elapsed), run: mmss(elapsed) };
  if (elapsed <= FIRST_HALF_END) return { phase: '1T', main: '45:00', extra: { add: FIRST_HALF_END - 45, clock: mmss(elapsed - 45) }, run: mmss(elapsed) };
  if (elapsed < SECOND_HALF_START) return { phase: 'INT', main: '45:00', run: '45:00' };
  const e2 = elapsed - SECOND_HALF_START;
  if (e2 <= 45) return { phase: '2T', main: mmss(45 + e2), run: mmss(45 + e2) };
  const add = 4;
  if (e2 <= 45 + add) return { phase: '2T', main: '90:00', extra: { add, clock: mmss(e2 - 45) }, run: mmss(45 + e2) };
  return { phase: 'FIM', main: '90:00', run: '90:00' };
}

/** O placar da Globo só aparece em jogos transmitidos pela Globo. */
export const hasGloboScore = (broadcast: string[]) => broadcast.includes('Globo');
