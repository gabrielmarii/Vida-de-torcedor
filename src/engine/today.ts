// "Hoje": resumo do dia com o que importa (jogo, contas, convites), sem poluição.
// Somente leitura. Cada item aponta para a tela onde resolver. No máximo MAX itens, por urgência.
import { clubById } from '../data/clubs';
import type { TabId } from '../ui/nav';
import { nextFixtureOf } from './league';
import { DAY, HOUR, fmtTime, startOfDay } from './time';
import type { GameState } from './types';
import { brl } from './util';
import { salesOpen } from './actions';
import { liveFixture } from './live';
import { plannedCityAt } from './travel';
import { venueOf } from './world';
import { cityById } from '../data/cities';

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
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function buildToday(s: GameState): TodayItem[] {
  const out: TodayItem[] = [];
  const day0 = startOfDay(s.now);
  const my = s.character.clubId;

  const f = nextFixtureOf(s.league, my, s.now);
  if (f && f.kickoff > s.now - 2 * HOUR) {
    const days = Math.floor((startOfDay(f.kickoff) - day0) / DAY);
    const opp = clubById(f.home === my ? f.away : f.home).short;
    const hasTicket = s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido');
    if (days === 0) out.push({ id: 'jogo', icon: '⚽', text: `${opp} hoje, ${fmtTime(f.kickoff)}${hasTicket ? ' 🎟️' : ''}`, tone: 'good', to: ['time', 'jogos'], rank: 1 });
    else if (days === 1) out.push({ id: 'jogo', icon: '⚽', text: `${opp} amanhã, ${fmtTime(f.kickoff)}${hasTicket ? ' 🎟️' : ''}`, tone: hasTicket ? 'info' : 'warn', to: hasTicket ? ['time', 'jogos'] : ['time', 'ingressos'], rank: 3 });
  }

  const late = s.finance.bills.filter((b) => !b.paid && b.overdueDays > 0);
  if (late.length) out.push({ id: 'atraso', icon: '🚨', text: `${plural(late.length, 'conta atrasada', 'contas atrasadas')}: ${brl(late.reduce((a, b) => a + b.amount + b.fine, 0))}`, tone: 'bad', to: ['financas', 'contas'], rank: 0 });
  const soon = s.finance.bills.filter((b) => !b.paid && b.overdueDays <= 0 && b.due >= s.now && b.due < s.now + 2 * DAY);
  if (soon.length) out.push({ id: 'vence', icon: '🧾', text: `${plural(soon.length, 'conta vence', 'contas vencem')} logo: ${brl(soon.reduce((a, b) => a + b.amount, 0))}`, tone: 'warn', to: ['financas', 'contas'], rank: 2 });

  const pend = (s.phone?.invites ?? []).filter((i) => i.status === 'pendente' && i.start > s.now);
  if (pend.length) out.push({ id: 'convite', icon: '💬', text: plural(pend.length, 'convite', 'convites'), tone: 'info', to: ['telefone', 'resenha'], rank: 4 });

  const box = (s.clubLife?.box?.invites ?? []).filter((i) => i.status === 'aberto' && i.expires > s.now);
  if (box.length) out.push({ id: 'camarote', icon: '🥂', text: `Camarote: ${plural(box.length, 'convite', 'convites')}`, tone: 'info', to: ['time', 'vidaclube'], rank: 5 });

  const c = s.commitments.filter((x) => !x.done && x.start >= s.now && x.start < s.now + 12 * HOUR).sort((a, b) => a.start - b.start)[0];
  if (c) out.push({ id: 'compromisso', icon: '📌', text: `${c.title}, ${fmtTime(c.start)}`, tone: 'info', to: ['calendario'], rank: 3.5 });

  const n = s.needs;
  if (n.health < 30) out.push({ id: 'saude', icon: '🩺', text: 'Saúde baixa', tone: 'bad', to: ['perfil', 'saude'], rank: 1.5 });
  else if (n.satiety < 20) out.push({ id: 'fome', icon: '🍽️', text: 'Fome', tone: 'warn', to: ['perfil', 'comida'], rank: 2.5 });
  else if (n.energy < 20 || n.sleep < 20) out.push({ id: 'sono', icon: '😴', text: 'Muito cansado', tone: 'warn', to: ['perfil'], rank: 2.6 });

  return out.sort((a, b) => a.rank - b.rank).slice(0, MAX);
}

export interface NextStep {
  id: 'ao-vivo' | 'atraso' | 'saude' | 'fome' | 'sono' | 'viagem' | 'ingresso' | 'emprego' | 'convite' | 'jogo' | 'livre';
  icon: string;
  title: string;
  cta: string;
  /** tela onde resolver; sem isso, a própria tela executa a ação do id (ao-vivo, sono, jogo) */
  to?: [tab: TabId, sub?: string, params?: Record<string, string>];
}

/** Sem emprego e com menos que isto na conta, procurar trabalho vira o próximo passo. */
const JOB_WORRY = 20_000;

/** O que fazer agora: uma coisa só, a mais urgente, para o jogador nunca ficar perdido. Somente leitura. */
export function nextStep(s: GameState): NextStep {
  if (liveFixture(s)) return { id: 'ao-vivo', icon: '🔴', title: 'Seu time está jogando', cta: 'Assistir' };
  const urgent = new Map(buildToday(s).map((i) => [i.id, i]));
  const late = urgent.get('atraso');
  if (late) return { id: 'atraso', icon: late.icon, title: late.text, cta: 'Pagar', to: late.to };
  const n = s.needs;
  if (n.health < 30) return { id: 'saude', icon: '🩺', title: 'Saúde baixa', cta: 'Cuidar', to: ['perfil', 'saude'] };
  if (n.satiety < 20) return { id: 'fome', icon: '🍽️', title: 'Bateu a fome', cta: 'Comer', to: ['perfil', 'comida'] };
  if (n.energy < 20 || n.sleep < 20) return { id: 'sono', icon: '😴', title: 'Muito cansado', cta: 'Dormir' };

  const my = s.character.clubId;
  const f = nextFixtureOf(s.league, my, s.now);
  if (f && f.kickoff > s.now) {
    const venue = cityById(venueOf(f).cityId);
    const ticket = s.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido');
    const away = venue.id !== s.location.cityId && plannedCityAt(s, f.kickoff - HOUR / 2).cityId !== venue.id;
    if (ticket && away) return { id: 'viagem', icon: '🚌', title: `Falta a viagem: ${venue.name}`, cta: 'Planejar', to: ['viagens', 'planejar', { fixture: f.id }] };
    const near = venue.state === cityById(s.location.cityId).state && venue.country === cityById(s.location.cityId).country;
    if (!ticket && near && f.kickoff < s.now + 5 * DAY && f.kickoff > s.now + 3 * HOUR && salesOpen(s, f)) {
      return { id: 'ingresso', icon: '🎟️', title: `Vá ver ${clubById(f.home).short} x ${clubById(f.away).short}`, cta: 'Ingresso', to: ['time', 'ingressos', { fixture: f.id }] };
    }
  }
  if (!s.job && !s.business && s.finance.balance < JOB_WORRY) return { id: 'emprego', icon: '💼', title: 'Você está sem emprego', cta: 'Procurar', to: ['trabalho', 'vagas'] };
  const inv = urgent.get('convite');
  if (inv) return { id: 'convite', icon: inv.icon, title: `${inv.text} para responder`, cta: 'Abrir', to: inv.to };
  if (f && f.kickoff > s.now) return { id: 'jogo', icon: '⚽', title: `Próximo: ${clubById(f.home).short} x ${clubById(f.away).short}`, cta: 'Ir ao jogo' };
  return { id: 'livre', icon: '🍻', title: 'Dia livre', cta: 'Chamar a galera', to: ['social', 'programas'] };
}
