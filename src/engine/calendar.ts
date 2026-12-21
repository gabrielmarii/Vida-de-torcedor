// Agenda unificada: junta jogos, trabalho, viagens, hospedagens,
// compromissos, feriados e aniversários, e detecta conflitos.

import { venueOf } from './world';
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { birthdaysOn } from './social';
import { compLabel } from './league';
import { DAY, HOUR, MIN, dateParts, dayKey, holidayOn, overlaps, startOfDay } from './time';
import { brl } from './util';
import type { GameState } from './types';
import { overtimeWindow, shiftsBetween } from './work';

export type AgendaKind = 'jogo' | 'jogo-ingresso' | 'trabalho' | 'hora-extra' | 'viagem' | 'hospedagem' | 'feriado' | 'aniversario' | 'ferias' | 'folga' | 'compromisso' | 'contas' | 'atividade' | 'passeio' | 'aluguel';

export interface AgendaItem {
  id: string;
  kind: AgendaKind;
  title: string;
  subtitle?: string;
  start: number;
  end: number;
  allDay?: boolean;
  blocking: boolean;
  ref?: string;
  conflict?: boolean;
}

export const AGENDA_COLORS: Record<AgendaKind, string> = {
  jogo: '#e8737a',
  'jogo-ingresso': '#ff4d5e',
  trabalho: '#6aa6ff',
  'hora-extra': '#8a7dff',
  viagem: '#ffb547',
  hospedagem: '#c08bff',
  feriado: '#4fd1a5',
  aniversario: '#ff8bd1',
  ferias: '#4fd1a5',
  folga: '#4fd1a5',
  compromisso: '#a0a0b8',
  contas: '#f6d365',
  atividade: '#7fd3ff',
  passeio: '#5ad1c8',
  aluguel: '#7bd88f',
};

export function agenda(s: GameState, from: number, to: number): AgendaItem[] {
  const items: AgendaItem[] = [];
  const my = s.character.clubId;
  for (const f of s.league.fixtures) {
    if (f.kickoff + 2 * HOUR < from || f.kickoff > to) continue;
    if (f.home !== my && f.away !== my) continue;
    const hasTicket = s.tickets.some((t) => t.fixtureId === f.id && (t.status === 'valido' || t.status === 'usado'));
    items.push({
      id: 'f-' + f.id,
      kind: hasTicket ? 'jogo-ingresso' : 'jogo',
      title: `${clubById(f.home).short} x ${clubById(f.away).short}${f.played ? ` (${f.hg}x${f.ag})` : ''}`,
      subtitle: `${compLabel(f, true)} • ${venueOf(f).stadium}${hasTicket ? ' • 🎟️ ingresso' : ''}`,
      start: f.kickoff,
      end: f.kickoff + 2 * HOUR,
      blocking: hasTicket,
      ref: f.id,
    });
  }
  if (s.job) {
    for (const [a, b] of shiftsBetween(s.job, from, to)) {
      items.push({ id: 'w-' + a, kind: 'trabalho', title: `Trabalho — ${s.job.title}`, subtitle: s.job.company, start: a, end: b, blocking: true });
    }
    for (let d = startOfDay(from); d <= to; d += DAY) {
      const ot = overtimeWindow(s, d);
      if (ot) items.push({ id: 'ot-' + d, kind: 'hora-extra', title: 'Hora extra', start: ot[0], end: ot[1], blocking: true });
      const k = dayKey(d);
      if (s.job.dayOffs.includes(k)) items.push({ id: 'fo-' + k, kind: 'folga', title: 'Folga aprovada', start: d, end: d + DAY, allDay: true, blocking: false });
      if (s.job.vacation && k >= s.job.vacation.from && k <= s.job.vacation.to) items.push({ id: 'fe-' + k, kind: 'ferias', title: 'Férias', start: d, end: d + DAY, allDay: true, blocking: false });
    }
  }
  for (const b of s.bookings) {
    if (b.status === 'cancelada') continue;
    const o = b.option;
    const dep = b.status === 'em-andamento' || b.status === 'concluida' ? b.actualDepart : o.depart;
    const arr = b.status === 'em-andamento' || b.status === 'concluida' ? b.actualArrive : o.arrive;
    if (arr < from || dep > to) continue;
    const icon = { aviao: '✈️', onibus: '🚌', carro: '🚗', caravana: '🚐' }[o.mode];
    items.push({
      id: 'b-' + b.id,
      kind: 'viagem',
      title: `${icon} ${cityById(o.fromCity).name} → ${cityById(o.toCity).name}`,
      subtitle: `${o.company} • ${b.status}`,
      start: dep,
      end: arr,
      blocking: true,
      ref: b.id,
    });
  }
  for (const r of s.rentals ?? []) {
    if (r.status === 'cancelada' || r.status === 'nao-retirada') continue;
    const pickEnd = (r.pickedAt ?? r.pickupAt) + 30 * MIN;
    const back = r.returnedAt ?? r.returnAt;
    if (pickEnd >= from && r.pickupAt <= to) items.push({ id: 'rp-' + r.id, kind: 'aluguel', title: `🔑 Retirar carro — ${r.company}`, subtitle: `${r.group} • ${r.pickup.name}`, start: r.pickedAt ?? r.pickupAt, end: pickEnd, blocking: false, ref: r.id });
    if (back + 20 * MIN >= from && back <= to) items.push({ id: 'rd-' + r.id, kind: 'aluguel', title: `🔑 Devolver carro — ${r.company}`, subtitle: `${r.dropoff.name} • até ${String(new Date(r.returnAt).getUTCHours()).padStart(2, '0')}h${String(new Date(r.returnAt).getUTCMinutes()).padStart(2, '0')}`, start: back, end: back + 20 * MIN, blocking: false, ref: r.id });
  }
  for (const st of s.stays) {
    if (st.status === 'cancelada' || st.checkOut < from || st.checkIn > to) continue;
    items.push({ id: 's-' + st.id, kind: 'hospedagem', title: `🏨 ${st.name}`, subtitle: st.neighborhood, start: st.checkIn, end: st.checkOut, blocking: false, allDay: false });
  }
  for (const c of s.commitments) {
    if (c.end < from || c.start > to) continue;
    items.push({ id: 'c-' + c.id, kind: c.kind === 'passeio' ? 'passeio' : 'compromisso', title: c.title, start: c.start, end: c.end, blocking: c.blocking, ref: c.payload?.career ? undefined : c.id });
  }
  for (const bl of s.finance.bills) {
    if (bl.paid || bl.due < from || bl.due > to) continue;
    items.push({ id: 'bl-' + bl.id, kind: 'contas', title: `Vence: ${bl.name}`, start: startOfDay(bl.due), end: startOfDay(bl.due) + DAY, allDay: true, blocking: false });
  }
  // vida financeira no mesmo calendário: parcelas, faturas, prazos de metas e salário
  const money = (id: string, title: string, t0: number) => { if (t0 >= from && t0 <= to) items.push({ id, kind: 'contas', title, start: startOfDay(t0), end: startOfDay(t0) + DAY, allDay: true, blocking: false }); };
  for (const l of s.finance.loans) money('ln-' + l.id, `💳 Parcela do empréstimo: ${brl(l.monthly)}`, l.nextDue);
  for (const inv of s.finance.invoices) if (inv.status === 'fechada') money('iv-' + inv.id, `💳 Fatura do cartão: ${brl(inv.amount - inv.paid)}`, inv.due);
  for (const g of s.finance.goals ?? []) if (g.deadline && !g.done) money('gl-' + g.id, `${g.emoji} Prazo da meta: ${g.name}`, g.deadline);
  if (s.job) for (let d = startOfDay(from); d <= to; d += DAY) if (dateParts(d).d === 5) money('sal-' + d, '💰 Salário cai na conta', d);
  for (let d = startOfDay(from); d <= to; d += DAY) {
    const h = holidayOn(d);
    if (h) items.push({ id: 'h-' + d, kind: 'feriado', title: `Feriado: ${h}`, start: d, end: d + DAY, allDay: true, blocking: false });
    for (const b of birthdaysOn(s, d)) items.push({ id: 'a-' + d + b.name, kind: 'aniversario', title: `🎂 ${b.name}`, start: d, end: d + DAY, allDay: true, blocking: false });
  }
  if (s.activity && s.activity.until > from && s.activity.start < to) {
    items.push({ id: 'act', kind: 'atividade', title: s.activity.label, start: s.activity.start, end: s.activity.until, blocking: true });
  }
  // conflitos entre itens que ocupam o personagem
  const blocking = items.filter((i) => i.blocking && !i.allDay);
  for (let i = 0; i < blocking.length; i++) {
    for (let j = i + 1; j < blocking.length; j++) {
      const a = blocking[i];
      const b = blocking[j];
      if (a.kind === b.kind) continue;
      const pad = a.kind.startsWith('jogo') || b.kind.startsWith('jogo') ? HOUR : 0;
      if (overlaps(a.start - pad, a.end, b.start - pad, b.end)) {
        a.conflict = true;
        b.conflict = true;
      }
    }
  }
  return items.sort((a, b) => a.start - b.start);
}

/** Próximos acontecimentos relevantes (para o painel inicial). */
export function upcoming(s: GameState, limit = 6) {
  return agenda(s, s.now, s.now + 21 * DAY)
    .filter((i) => i.end > s.now && !['hospedagem'].includes(i.kind))
    .slice(0, 40)
    .filter((i, idx, arr) => i.kind !== 'trabalho' || arr.findIndex((x) => x.kind === 'trabalho') === idx)
    .slice(0, limit);
}

/** Minutos até o início do próximo item (para "avançar até o próximo compromisso"). */
export function minutesToNext(s: GameState) {
  const next = agenda(s, s.now + MIN, s.now + 30 * DAY).find((i) => i.start > s.now && !i.allDay);
  if (!next) return 24 * 60;
  return Math.max(15, Math.round((next.start - s.now) / MIN) - (next.kind.startsWith('jogo') ? 0 : 0));
}
