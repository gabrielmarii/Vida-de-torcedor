// O relógio do jogo é um timestamp em ms interpretado SEMPRE em UTC
// ("hora local do jogo"), evitando problemas de fuso do navegador.

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

export const mk = (y: number, m: number, d: number, h = 0, mi = 0) => Date.UTC(y, m - 1, d, h, mi);
/** Primeiro dia da semana `wd` (0 = domingo) a partir de y-m-d. */
export function weekdayOnOrAfter(y: number, m: number, d: number, wd: number) {
  let t = mk(y, m, d);
  while (weekday(t) !== wd) t += DAY;
  return t;
}
export const startOfDay = (t: number) => Math.floor(t / DAY) * DAY;
const dayKeyCache = new Map<number, string>();
/** "AAAA-MM-DD" do dia (UTC). Memoizado: é chamado milhares de vezes por dia simulado. */
export const dayKey = (t: number) => {
  const d0 = startOfDay(t);
  let k = dayKeyCache.get(d0);
  if (k === undefined) {
    if (dayKeyCache.size > 4000) dayKeyCache.clear();
    k = new Date(d0).toISOString().slice(0, 10);
    dayKeyCache.set(d0, k);
  }
  return k;
};
export const fromDayKey = (k: string) => Date.parse(k + 'T00:00:00Z');
export const hourOf = (t: number) => new Date(t).getUTCHours();
export const minuteOfDay = (t: number) => Math.floor((t % DAY) / MIN);
export const weekday = (t: number) => new Date(t).getUTCDay();
export const dateParts = (t: number) => {
  const d = new Date(t);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes() };
};

const p2 = (n: number) => String(n).padStart(2, '0');
export const fmtDate = (t: number) => {
  const { y, m, d } = dateParts(t);
  return `${p2(d)}/${p2(m)}/${y}`;
};
export const fmtShortDate = (t: number) => {
  const { m, d } = dateParts(t);
  return `${p2(d)}/${p2(m)}`;
};
export const fmtTime = (t: number) => {
  const { h, mi } = dateParts(t);
  return `${p2(h)}h${p2(mi)}`;
};
export const fmtDateTime = (t: number) => `${fmtDate(t)} • ${fmtTime(t)}`;
export const fmtWeekdayDate = (t: number) => `${WEEKDAYS_SHORT[weekday(t)]}, ${fmtShortDate(t)}`;
export const fmtDuration = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m}min`;
  return m ? `${h}h${p2(m)}` : `${h}h`;
};
export const daysBetween = (a: number, b: number) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);

export function addMonths(t: number, n: number) {
  const d = new Date(t);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.getTime();
}

export function ageAt(birth: number, t: number) {
  const b = dateParts(birth);
  const n = dateParts(t);
  let a = n.y - b.y;
  if (n.m < b.m || (n.m === b.m && n.d < b.d)) a--;
  return a;
}

export const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && b0 < a1;

// Feriados nacionais (fixos + móveis calculados pela Páscoa)
function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return mk(y, month, day);
}

export function holidays(y: number): { date: number; name: string }[] {
  const e = easter(y);
  return [
    { date: mk(y, 1, 1), name: 'Confraternização Universal' },
    { date: e - 48 * DAY, name: 'Carnaval' },
    { date: e - 47 * DAY, name: 'Carnaval' },
    { date: e - 2 * DAY, name: 'Sexta-feira Santa' },
    { date: mk(y, 4, 21), name: 'Tiradentes' },
    { date: mk(y, 5, 1), name: 'Dia do Trabalho' },
    { date: e + 60 * DAY, name: 'Corpus Christi' },
    { date: mk(y, 9, 7), name: 'Independência do Brasil' },
    { date: mk(y, 10, 12), name: 'Nossa Senhora Aparecida' },
    { date: mk(y, 11, 2), name: 'Finados' },
    { date: mk(y, 11, 15), name: 'Proclamação da República' },
    { date: mk(y, 11, 20), name: 'Dia da Consciência Negra' },
    { date: mk(y, 12, 25), name: 'Natal' },
  ];
}

export function holidayOn(t: number): string | null {
  const y = dateParts(t).y;
  const day = startOfDay(t);
  return holidays(y).find((h) => h.date === day)?.name ?? null;
}
