// Resumos da semana e do mês no lugar de muitos avisos. Cada período guarda um retrato inicial
// (dinheiro, necessidades) e, no fim, vira um relatório (mesmo formato do piloto automático).
// Modo silencioso: avisos de baixa urgência entram lidos e são só contados no resumo.
import { autoReport, autoSnap, type AutoReport, type AutoSnap } from './autopilot';
import { DAY, dateParts, weekday } from './time';
import type { GameState } from './types';
import { notify } from './util';

export interface DigestItem {
  kind: 'semana' | 'mes';
  report: AutoReport;
  silenced: number;
  seen: boolean;
}

export interface DigestState {
  quiet: boolean;
  silenced: number;
  week?: AutoSnap;
  month?: AutoSnap;
  weeks: DigestItem[];
  months: DigestItem[];
}

export function ensureDigest(s: GameState): DigestState {
  if (!s.digest) s.digest = { quiet: false, silenced: 0, weeks: [], months: [] };
  const d = s.digest;
  d.week ??= autoSnap(s);
  d.month ??= autoSnap(s);
  return d;
}

/** Contadores do que a rotina fez no período (semana e mês). */
export function digestSinks(s: GameState): Record<string, number>[] {
  const d = ensureDigest(s);
  return [d.week!.log, d.month!.log];
}

export const unseenDigests = (s: GameState) =>
  s.digest ? [...s.digest.weeks, ...s.digest.months].filter((x) => !x.seen).length : 0;

export function markDigestsSeen(s: GameState) {
  for (const x of [...(s.digest?.weeks ?? []), ...(s.digest?.months ?? [])]) x.seen = true;
}

export function setQuiet(s: GameState, on: boolean) {
  ensureDigest(s).quiet = on;
}

function close(s: GameState, d: DigestState, kind: DigestItem['kind']) {
  const snap = kind === 'semana' ? d.week! : d.month!;
  const report = autoReport(s, snap, null);
  const item: DigestItem = { kind, report, silenced: d.silenced, seen: false };
  const list = kind === 'semana' ? d.weeks : d.months;
  list.unshift(item);
  if (list.length > (kind === 'semana' ? 12 : 12)) list.length = 12;
  if (kind === 'semana') d.week = autoSnap(s); else d.month = autoSnap(s);
  if (kind === 'semana') d.silenced = 0;
  notify(s, kind === 'semana' ? '📰 Resumo da semana' : '📅 Resumo do mês', 'Veja como foram o dinheiro, a saúde, os jogos e o que a rotina fez.', 'info');
  s.notifications[0].read = false;
}

/** Fecha a semana na segunda-feira e o mês no dia 1 (com pelo menos 3 / 20 dias de período). */
export function digestDaily(s: GameState) {
  const d = ensureDigest(s);
  if (weekday(s.now) === 1 && s.now - d.week!.from >= 3 * DAY) close(s, d, 'semana');
  if (dateParts(s.now).d === 1 && s.now - d.month!.from >= 20 * DAY) close(s, d, 'mes');
}
