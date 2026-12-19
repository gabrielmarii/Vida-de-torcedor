// Guarda de compromissos: viagens compradas e ingressos têm prioridade sobre qualquer salto de tempo
// (piloto automático e pulo de horas). Faz check-in, pede folga do trabalho e avisa quando algo não fecha.
import { DAY, HOUR, dayKey, fmtDate, startOfDay } from './time';
import { checkIn } from './actions';
import { isOffDay, requestDayOff, shiftOn } from './work';
import type { GameState } from './types';

export interface Plan {
  /** início do preparo (sair de casa / chegar ao aeroporto) */
  at: number;
  /** fim do compromisso */
  end: number;
  label: string;
  /** precisa ficar fora do trabalho durante a janela */
  needsOff: boolean;
}

const PREP_FLIGHT = 4 * HOUR;
const PREP_OTHER = 2.5 * HOUR;
const PREP_GAME = 6 * HOUR;

/** Viagens confirmadas e ingressos válidos dos próximos dias. */
export function upcomingPlans(s: GameState, horizon = 21 * DAY): Plan[] {
  const out: Plan[] = [];
  const home = s.character.homeCityId;
  const books = s.bookings
    .filter((b) => b.status === 'confirmada' && b.option.depart > s.now && b.option.depart - s.now <= horizon)
    .sort((a, b) => a.option.depart - b.option.depart);
  for (const b of books) {
    const o = b.option;
    const prep = o.mode === 'aviao' ? PREP_FLIGHT : PREP_OTHER;
    let end = b.option.arrive;
    // ida que sai de casa: o personagem fica fora até a volta
    if (o.fromCity === home && o.toCity !== home) {
      const back = books.find((c) => c.option.depart > o.arrive && c.option.toCity === home);
      if (back) end = back.option.arrive;
    }
    out.push({ at: o.depart - prep, end, label: `viagem de ${fmtDate(o.depart)}`, needsOff: true });
  }
  for (const t of s.tickets) {
    if (t.status !== 'valido') continue;
    const f = s.league.fixtures.find((x) => x.id === t.fixtureId);
    if (!f || f.played || f.kickoff <= s.now || f.kickoff - s.now > horizon) continue;
    out.push({ at: f.kickoff - PREP_GAME, end: f.kickoff + 3 * HOUR, label: `jogo de ${fmtDate(f.kickoff)}`, needsOff: true });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Primeiro preparo que ainda não começou (para parar o pulo antes dele). */
export function nextPlanStart(s: GameState): number | null {
  const p = upcomingPlans(s, 14 * DAY).find((x) => x.at > s.now);
  return p ? p.at : null;
}

/** Há compromisso começando dentro de `ms`, ou já em andamento? */
export function planSoon(s: GameState, ms: number): boolean {
  return upcomingPlans(s, 2 * DAY).some((p) => p.at - s.now < ms);
}

export interface GuardStop { title: string; body: string }

/**
 * Rotina de proteção: check-in dos voos (48h antes) e folga para os dias de viagem/jogo.
 * Roda no máximo a cada 3h de jogo. Devolve um aviso se uma folga negada impede o compromisso.
 */
export function guardRun(s: GameState): GuardStop | null {
  const slot = Math.floor(s.now / (3 * HOUR));
  if (s.counters['tg-slot'] === slot) return null;
  s.counters['tg-slot'] = slot;

  for (const b of s.bookings) {
    if (b.status === 'confirmada' && b.option.mode === 'aviao' && !b.checkedIn && b.option.depart - s.now <= 48 * HOUR && b.option.depart > s.now) checkIn(s, b.id);
  }

  const j = s.job;
  if (!j) return null;
  const today = startOfDay(s.now);
  for (const p of upcomingPlans(s)) {
    if (!p.needsOff) continue;
    for (let d = startOfDay(p.at); d <= p.end; d += DAY) {
      if (d < today) continue;
      const sh = shiftOn(j, d);
      if (!sh || sh[1] <= p.at || sh[0] >= p.end) continue;
      if (isOffDay(j, d)) continue;
      const k = dayKey(d);
      const tried = 'tg-off-' + k + '-' + dayKey(s.now);
      if (!s.counters[tried]) {
        s.counters[tried] = 1;
        requestDayOff(s, d);
        if (isOffDay(j, d)) continue;
      }
      // folga negada e já é amanhã (ou hoje, antes do preparo): para e avisa
      if (d - today <= DAY && p.at > s.now && !s.counters['tg-stop-' + k]) {
        s.counters['tg-stop-' + k] = 1;
        return {
          title: 'Folga negada para o ' + p.label,
          body: `O chefe negou a folga de ${fmtDate(d)} e o expediente bate com a ${p.label}. Peça folga/férias em Trabalho, remarque ou siga assim e arrisque faltar.`,
        };
      }
    }
  }
  return null;
}
