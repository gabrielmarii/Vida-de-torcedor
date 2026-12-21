// Rotina automática permanente: o personagem toca o dia a dia (contas, treino, ligações, lazer barato,
// descanso, mercado) com as regras do jogador, sem precisar do piloto automático. Só decisões que
// importam (eventos, jogo, viagem) continuam com o jogador. Reaproveita autopilotDecide.
import { DAY, HOUR, MIN } from './time';
import { upcoming } from './calendar';
import { nextPlanStart } from './tripGuard';
import { AUTO_OPTS, autopilotDecide, isAutoRunning, type AutoOpts, type AutoSnap } from './autopilot';
import { nextMyKickoff } from './live';
import { setFoodPrefs } from './food';
import { isFlex } from './work';
import { setAutoWork } from './workFlex';
import type { GameState } from './types';

export interface RoutineState {
  on: boolean;
  opts: AutoOpts;
}

export const ROUTINE_DEFAULT: RoutineState = { on: false, opts: { ...AUTO_OPTS } };

export function ensureRoutine(s: GameState): RoutineState {
  if (!s.routine) s.routine = { on: false, opts: { ...AUTO_OPTS } };
  s.routine.opts = { ...AUTO_OPTS, ...s.routine.opts };
  return s.routine;
}

/** Liga/desliga a rotina e muda regras. Ao ligar, prepara débito automático, mercado e trabalho flexível. */
export function setRoutine(s: GameState, patch: { on?: boolean } & Partial<AutoOpts>) {
  const r = ensureRoutine(s);
  const { on, ...opts } = patch;
  r.opts = { ...r.opts, ...opts };
  if (on !== undefined && on !== r.on) {
    r.on = on;
    if (on) {
      s.finance.autopay = true;
      setFoodPrefs(s, { autoShop: true, fallbackOut: true });
      const j = s.job;
      if (j && isFlex(j) && !j.auto) setAutoWork(s, { hours: 8, start: 9 });
    }
  }
}

const Q = 15 * MIN;
const dummy = { log: {} } as AutoSnap;

/** Uma decisão por quarto de hora, nunca nas 3h antes do jogo do seu time e nunca com decisão pendente. */
export function routineStep(s: GameState, t0: number, t1: number) {
  const r = s.routine;
  if (!r?.on || Math.floor(t0 / Q) === Math.floor(t1 / Q)) return;
  if (isAutoRunning() || s.pendingEvents.length) return;
  const kick = nextMyKickoff(s);
  if (kick && kick - s.now < 3 * 60 * MIN) return;
  autopilotDecide(s, r.opts, dummy);
}

export interface Milestone { at: number; label: string }

/** Próximo marco do dia a dia: onde o tédio acaba e a emoção começa (jogo, viagem, festa, aniversário). */
export function nextMilestone(s: GameState): Milestone | null {
  const cands: Milestone[] = [];
  const kick = nextMyKickoff(s);
  // 3h antes do apito: dá tempo do ritual de dia de jogo (caminho, encontro, fila)
  if (kick) cands.push({ at: kick - 3 * HOUR, label: 'Dia de jogo' });
  const plan = nextPlanStart(s);
  if (plan) cands.push({ at: plan, label: 'Viagem/ingresso' });
  for (const i of upcoming(s, 40)) {
    if (['jogo-ingresso', 'viagem', 'aniversario', 'ferias', 'compromisso'].includes(i.kind)) cands.push({ at: i.start - (i.kind === 'viagem' ? 3 * HOUR : 0), label: i.title });
  }
  const ok = cands.filter((c) => c.at >= s.now + 2 * HOUR && c.at <= s.now + 14 * DAY).sort((a, b) => a.at - b.at);
  return ok[0] ?? null;
}
