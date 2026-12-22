// Avisos fora do app (notificações locais do Android) e dados do widget "Próximo jogo".
// O relógio do jogo só anda com o app aberto. Para o aviso chegar com o app fechado, o horário do
// jogo vira horário real por um ritmo escolhido pelo jogador: "1 hora do jogo = N minutos reais".
import { clubById } from '../data/clubs';
import { compLabel } from './league';
import { venueOf } from './world';
import { DAY, HOUR, MIN, fmtTime, fmtWeekdayDate } from './time';
import type { Fixture, GameState } from './types';
import { targets, upcomingAlarms, type Target } from './roundAgenda';

export const PACES: { realMinPerGameHour: number; label: string }[] = [
  { realMinPerGameHour: 2, label: '1 h do jogo = 2 min' },
  { realMinPerGameHour: 10, label: '1 h do jogo = 10 min' },
  { realMinPerGameHour: 30, label: '1 h do jogo = 30 min' },
  { realMinPerGameHour: 60, label: '1 h do jogo = 1 h real' },
];
export const DEFAULT_PACE = 10;
export const MAX_REMINDERS = 12;
/** Nunca agenda para daqui a menos de 1 min nem para além de 14 dias reais. */
const MIN_REAL_MIN = 1;
const MAX_REAL_MIN = 14 * 24 * 60;

export interface Reminder { id: number; at: number; title: string; body: string }

/** Minutos reais até um aviso, dado quanto tempo de jogo falta e o ritmo. */
export function realDelayMin(gameMs: number, pace: number): number {
  const m = (gameMs / HOUR) * pace;
  return Math.min(MAX_REAL_MIN, Math.max(MIN_REAL_MIN, m));
}

/** id numérico estável (as notificações do Android exigem inteiro). */
export function reminderId(key: string): number {
  let h = 7;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return Math.abs(h) % 2_000_000_000 + 1;
}

const fullName = (f: Fixture) => `${clubById(f.home).name} x ${clubById(f.away).name}`;
/** Fora do jogo a sigla (COR x ILI) diz pouco: usa o nome dos clubes. */
function fullTitle(s: GameState, t: Target): string {
  const f = t.fixtureId && s.league.fixtures.find((x) => x.id === t.fixtureId);
  return f ? t.title.replace(`${clubById(f.home).short} x ${clubById(f.away).short}`, fullName(f)) : t.title;
}

/** Avisos a agendar no Android, com a hora REAL (epoch ms) calculada a partir de realNow. */
export function buildReminders(s: GameState, realNow: number, pace = DEFAULT_PACE): Reminder[] {
  return upcomingAlarms(s, MAX_REMINDERS, 14 * DAY).map((n) => {
    const min = realDelayMin(n.fireAt - s.now, pace);
    return { id: reminderId(n.key), at: realNow + Math.round(min * 60_000), title: fullTitle(s, n.target), body: `No jogo: ${fmtWeekdayDate(n.target.at)} às ${fmtTime(n.target.at)} • ${n.target.body}` };
  });
}

export interface WidgetData { title: string; when: string; detail: string }

const left = (ms: number) => {
  const d = Math.floor(ms / DAY), h = Math.floor((ms % DAY) / HOUR), m = Math.floor((ms % HOUR) / MIN);
  return d > 0 ? `faltam ${d} d ${h} h` : h > 0 ? `faltam ${h} h ${m} min` : `faltam ${m} min`;
};

/** Próximo jogo do seu time para o widget. */
export function nextGameWidget(s: GameState): WidgetData {
  const t = targets(s, s.now, s.now + 60 * DAY).find((x) => (x.cat === 'meu-jogo' || x.cat === 'mata-mata') && x.fixtureId);
  const f = t && s.league.fixtures.find((x) => x.id === t.fixtureId);
  if (!t || !f) return { title: 'Sem jogo marcado', when: clubById(s.character.clubId).name, detail: 'Abra o jogo para ver o calendário' };
  const tv = f.broadcast?.length ? ` • ${f.broadcast.slice(0, 2).join(', ')}` : '';
  return {
    title: fullName(f),
    when: `${fmtWeekdayDate(f.kickoff)} • ${fmtTime(f.kickoff)} • ${left(f.kickoff - s.now)}`,
    detail: `${compLabel(f, true)} • ${venueOf(f).stadium}${tv}`,
  };
}
