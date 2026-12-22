// "Hoje": resumo do dia com o que importa (jogo, contas, convites), sem poluição.
// Somente leitura. Cada item aponta para a tela onde resolver. No máximo MAX itens, por urgência.
import { clubById } from '../data/clubs';
import type { TabId } from '../ui/nav';
import { nextFixtureOf } from './league';
import { DAY, HOUR, fmtTime, startOfDay } from './time';
import type { GameState } from './types';
import { brl } from './util';

export interface TodayItem {
  id: string;
  icon: string;
  text: string;
  tone: 'bad' | 'warn' | 'info' | 'good';
  to: [tab: TabId, sub?: string];
  /** quanto menor, mais urgente */
  rank: number;
}

const MAX = 5;

export function buildToday(s: GameState): TodayItem[] {
  const out: TodayItem[] = [];
  const day0 = startOfDay(s.now);
  const my = s.character.clubId;

  const f = nextFixtureOf(s.league, my, s.now);
  if (f && f.kickoff > s.now - 2 * HOUR) {
    const days = Math.floor((startOfDay(f.kickoff) - day0) / DAY);
    const opp = clubById(f.home === my ? f.away : f.home).short;
    const hasTicket = s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido');
    if (days === 0) out.push({ id: 'jogo', icon: '⚽', text: `Jogo hoje contra o ${opp} às ${fmtTime(f.kickoff)}${hasTicket ? ' · ingresso ok' : ''}`, tone: 'good', to: ['time', 'jogos'], rank: 1 });
    else if (days === 1) out.push({ id: 'jogo', icon: '⚽', text: `Jogo amanhã contra o ${opp} às ${fmtTime(f.kickoff)}${hasTicket ? ' · ingresso ok' : ' · sem ingresso'}`, tone: hasTicket ? 'info' : 'warn', to: hasTicket ? ['time', 'jogos'] : ['time', 'ingressos'], rank: 3 });
  }

  const late = s.finance.bills.filter((b) => !b.paid && b.overdueDays > 0);
  if (late.length) out.push({ id: 'atraso', icon: '🚨', text: `${late.length} conta(s) atrasada(s): ${brl(late.reduce((a, b) => a + b.amount + b.fine, 0))}`, tone: 'bad', to: ['financas', 'contas'], rank: 0 });
  const soon = s.finance.bills.filter((b) => !b.paid && b.overdueDays <= 0 && b.due >= s.now && b.due < s.now + 2 * DAY);
  if (soon.length) out.push({ id: 'vence', icon: '🧾', text: `${soon.length} conta(s) vencem em até 2 dias: ${brl(soon.reduce((a, b) => a + b.amount, 0))}`, tone: 'warn', to: ['financas', 'contas'], rank: 2 });

  const pend = (s.phone?.invites ?? []).filter((i) => i.status === 'pendente' && i.start > s.now);
  if (pend.length) out.push({ id: 'convite', icon: '💬', text: `${pend.length} convite(s) esperando resposta`, tone: 'info', to: ['telefone', 'resenha'], rank: 4 });

  const box = (s.clubLife?.box?.invites ?? []).filter((i) => i.status === 'aberto' && i.expires > s.now);
  if (box.length) out.push({ id: 'camarote', icon: '🥂', text: `${box.length} convite(s) de camarote em aberto`, tone: 'info', to: ['time', 'vidaclube'], rank: 5 });

  const c = s.commitments.filter((x) => !x.done && x.start >= s.now && x.start < s.now + 12 * HOUR).sort((a, b) => a.start - b.start)[0];
  if (c) out.push({ id: 'compromisso', icon: '📌', text: `${c.title} às ${fmtTime(c.start)}`, tone: 'info', to: ['calendario'], rank: 3.5 });

  const n = s.needs;
  if (n.health < 30) out.push({ id: 'saude', icon: '🩺', text: 'Saúde baixa: cuide de você', tone: 'bad', to: ['perfil', 'saude'], rank: 1.5 });
  else if (n.satiety < 20) out.push({ id: 'fome', icon: '🍽️', text: 'Você está com fome', tone: 'warn', to: ['perfil', 'comida'], rank: 2.5 });
  else if (n.energy < 20 || n.sleep < 20) out.push({ id: 'sono', icon: '😴', text: 'Cansaço no limite: hora de dormir', tone: 'warn', to: ['perfil'], rank: 2.6 });

  return out.sort((a, b) => a.rank - b.rank).slice(0, MAX);
}
