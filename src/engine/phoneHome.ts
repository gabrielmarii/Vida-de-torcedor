// Tela inicial do celular: avisos que juntam os sistemas do jogo (banco,
// carteira, agenda, fome, saúde, estádios dos sonhos), bateria e modo avião.

import { agenda } from './calendar';
import { ensureDream, nextGameAt, nextDream } from './dream';
import { unreadCount } from './phone';
import { freshCount } from './podcasts';
import { mediaBadge, tvInviteActive } from './media';
import { DAY, HOUR, hourOf, startOfDay } from './time';
import type { GameState } from './types';
import { brl } from './util';
import { venueOf } from './world';
import { clubById } from '../data/clubs';
import { dreamById } from '../data/dreamStadiums';

export type PhoneAppId = 'resenha' | 'fotorcida' | 'galeria' | 'banco' | 'carteira' | 'socio' | 'agenda' | 'viagens' | 'estadios' | 'rango' | 'saude' | 'noticias' | 'notas' | 'podcasts' | 'midia';

export interface PhoneAlert {
  id: string;
  app: PhoneAppId;
  emoji: string;
  text: string;
  tone: 'bad' | 'warn' | 'good' | 'info';
}

const TONE_ORDER = { bad: 0, warn: 1, good: 2, info: 3 } as const;

/** Avisos do dia, do mais urgente ao menos. */
export function phoneAlerts(s: GameState, max = 5): PhoneAlert[] {
  const out: PhoneAlert[] = [];
  const add = (a: PhoneAlert) => out.push(a);
  const now = s.now;
  const unread = unreadCount(s);
  if (unread > 0) add({ id: 'chat', app: 'resenha', emoji: '💬', text: `${unread} mensagem(ns) nova(s) no Resenha`, tone: 'info' });
  const invites = (s.phone?.invites ?? []).filter((i) => i.status === 'pendente').length;
  if (invites > 0) add({ id: 'invite', app: 'resenha', emoji: '🍻', text: `${invites} convite(s) esperando resposta`, tone: 'warn' });
  const inv = s.finance.invoices.find((i) => (i.status === 'fechada' || i.status === 'atrasada') && i.amount - i.paid > 0);
  if (inv) {
    const days = Math.ceil((inv.due - now) / DAY);
    add({ id: 'fatura', app: 'banco', emoji: '💳', text: inv.status === 'atrasada' ? `Fatura de ${brl(inv.amount - inv.paid)} em atraso` : `Fatura de ${brl(inv.amount - inv.paid)} vence ${days <= 0 ? 'hoje' : `em ${days} dia(s)`}`, tone: inv.status === 'atrasada' || days <= 2 ? 'bad' : 'warn' });
  }
  if (s.finance.balance < 150) add({ id: 'saldo', app: 'banco', emoji: '🏦', text: `Saldo baixo: ${brl(s.finance.balance, true)}`, tone: 'bad' });
  for (const t of s.tickets.filter((x) => x.status === 'valido')) {
    const f = s.league.fixtures.find((x) => x.id === t.fixtureId);
    if (!f || f.kickoff < now || f.kickoff - now > DAY) continue;
    add({ id: `tk-${t.id}`, app: 'carteira', emoji: '🎟️', text: `Jogo ${clubById(f.home).short} x ${clubById(f.away).short} em ${Math.max(1, Math.round((f.kickoff - now) / HOUR))}h (${venueOf(f).stadium})`, tone: 'good' });
  }
  for (const b of s.bookings.filter((x) => x.status === 'confirmada')) {
    const left = b.option.depart - now;
    if (left < 0 || left > DAY) continue;
    add({ id: `bk-${b.id}`, app: 'carteira', emoji: b.option.mode === 'aviao' ? '✈️' : b.option.mode === 'onibus' ? '🚌' : '🚗', text: b.checkedIn ? `Viagem em ${Math.max(1, Math.round(left / HOUR))}h: check-in feito` : `Viagem em ${Math.max(1, Math.round(left / HOUR))}h: falta o check-in`, tone: b.checkedIn ? 'info' : 'warn' });
  }
  const today = agenda(s, now, startOfDay(now) + DAY).filter((i) => !i.allDay && i.start > now);
  if (today.length) add({ id: 'agenda', app: 'agenda', emoji: '📅', text: `Hoje: ${today[0].title}${today.length > 1 ? ` (+${today.length - 1})` : ''}`, tone: today.some((i) => i.conflict) ? 'warn' : 'info' });
  const tv = tvInviteActive(s);
  if (tv) add({ id: 'tv', app: 'midia', emoji: '📺', text: `Convite de TV: ${tv.show}`, tone: 'good' });
  if (s.needs.satiety < 25) add({ id: 'fome', app: 'rango', emoji: '🍽️', text: 'Fome batendo: peça algo no Rango', tone: 'warn' });
  if (s.needs.health < 35) add({ id: 'saude', app: 'saude', emoji: '🩺', text: 'Saúde baixa: hora de se cuidar', tone: 'bad' });
  const d = ensureDream(s);
  for (const id of d.wishes) {
    const st = dreamById(id);
    const f = st && !d.stamps[id] ? nextGameAt(s, st) : null;
    if (st && f) { add({ id: `sonho-${id}`, app: 'estadios', emoji: '⭐', text: `Tem jogo do seu time no ${st.name} (${clubById(f.home).short} x ${clubById(f.away).short})`, tone: 'good' }); break; }
  }
  return out.sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone]).slice(0, max);
}

/** Selos numéricos (bolinha vermelha) dos apps. */
export function phoneBadges(s: GameState): Partial<Record<PhoneAppId, number>> {
  const b: Partial<Record<PhoneAppId, number>> = {};
  const unread = unreadCount(s);
  if (unread) b.resenha = unread;
  const tk = s.tickets.filter((t) => t.status === 'valido').length + s.bookings.filter((x) => x.status === 'confirmada' || x.status === 'em-andamento').length;
  if (tk) b.carteira = tk;
  const inv = s.finance.invoices.filter((i) => (i.status === 'fechada' || i.status === 'atrasada') && i.amount - i.paid > 0).length;
  if (inv) b.banco = inv;
  const ag = agenda(s, s.now, startOfDay(s.now) + DAY).filter((i) => !i.allDay && i.start > s.now).length;
  if (ag) b.agenda = ag;
  const raw = (s.phone?.gallery ?? []).filter((m) => !m.posted).length;
  if (raw) b.galeria = raw;
  const fresh = freshCount(s);
  if (fresh) b.podcasts = fresh;
  const md = mediaBadge(s);
  if (md) b.midia = md;
  const wishes = ensureDream(s).wishes.length;
  if (wishes) b.estadios = wishes;
  return b;
}

/** Bateria simulada: gasta ao longo do dia e carrega de madrugada (dormindo). */
export function batteryPct(s: GameState): { pct: number; charging: boolean } {
  const h = hourOf(s.now) + new Date(s.now).getUTCMinutes() / 60;
  const charging = h >= 23 || h < 6.5 || s.activity?.kind === 'sono';
  if (charging) return { pct: Math.min(100, 70 + Math.round(((h >= 23 ? h - 23 : h + 1) / 7.5) * 30)), charging: true };
  const awake = h - 6.5;
  return { pct: Math.max(8, Math.round(100 - awake * 4.9)), charging: false };
}

export function airplaneMode(s: GameState): boolean {
  const id = s.location.transit;
  if (!id) return false;
  return s.bookings.some((b) => b.id === id && b.option.mode === 'aviao');
}

export { nextDream };
