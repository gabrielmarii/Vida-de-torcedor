import { createRng, type Rng } from './rng';
import type { GameState, Notification, TxCategory } from './types';

export const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

export const brl = (v: number, cents = false) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });

/** Dinheiro compacto para espaços curtos: R$ 5,58 mi, R$ 12,3 mil. */
export function brlCompact(v: number): string {
  const a = Math.abs(v), sg = v < 0 ? '-' : '';
  const f = (n: number, d: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d });
  if (a >= 1e9) return `${sg}R$ ${f(a / 1e9, 2)} bi`;
  if (a >= 1e6) return `${sg}R$ ${f(a / 1e6, 2)} mi`;
  if (a >= 1e5) return `${sg}R$ ${f(a / 1e3, 0)} mil`;
  return brl(v);
}

/** RNG ligado ao estado salvo: cada chamada avança e grava s.rng */
export function R(s: GameState): Rng {
  const next = () => {
    const r = createRng(s.rng);
    const v = r.next();
    s.rng = r.state();
    return v;
  };
  return {
    next,
    int: (min, max) => Math.floor(next() * (max - min + 1)) + min,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    normal: (mean, sd) => {
      const u = Math.max(next(), 1e-9);
      const v = next();
      return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    state: () => s.rng,
  };
}

export function uid(s: GameState, prefix = 'id') {
  s.idSeq += 1;
  return `${prefix}${s.idSeq.toString(36)}`;
}

export function notify(s: GameState, title: string, body: string, kind: Notification['kind'] = 'info') {
  // Modo resumo: avisos de baixa urgência já entram lidos (sem selo) e vão para o resumo da semana.
  const quiet = !!s.digest?.quiet && (kind === 'info' || kind === 'social' || kind === 'dinheiro' || kind === 'trabalho');
  if (quiet) s.digest!.silenced = (s.digest!.silenced ?? 0) + 1;
  s.notifications.unshift({ id: uid(s, 'n'), t: s.now, title, body, kind, read: quiet });
  if (s.notifications.length > 150) s.notifications.length = 150;
}

export function bump(s: GameState, key: string, n = 1) {
  s.counters[key] = (s.counters[key] ?? 0) + n;
}

export type { TxCategory };

/** Número compacto pt-BR: 1,2 mil / 4,5 mi / 1,2 bi. */
export function fmtCompact(n: number): string {
  const a = Math.abs(n);
  const f = (v: number, suf: string) => `${(Math.round(v * 10) / 10).toString().replace('.', ',')} ${suf}`;
  if (a < 10000) return Math.round(n).toLocaleString('pt-BR');
  if (a < 1e6) return f(n / 1e3, 'mil');
  if (a < 1e9) return f(n / 1e6, 'mi');
  if (a < 1e12) return f(n / 1e9, 'bi');
  return f(n / 1e12, 'tri');
}
