// Programa de sócio-torcedor: planos com mensalidade (vira conta do mês),
// desconto no ingresso dos jogos em casa, pré-venda, desconto na loja e nas
// viagens para jogos do time, pontos por mensalidade e check-in no estádio,
// e recompensas resgatáveis no clube. Planos e valores são simulados.
import { venueOf } from './world';
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { charge, type PayMethod } from './finance';
import { clubHue, recordMemory } from './memories';
import { doTimedAction } from './sim';
import { termSocioFactor } from './clubLife';
import { DAY, dateParts, fmtDate, fmtTime, startOfDay } from './time';
import type { Fixture, GameState, SocioMembership, SocioPlanId } from './types';
import { R, brl, clamp, notify, uid } from './util';

export interface SocioPlan {
  id: SocioPlanId;
  name: string;
  /** mensalidade num clube grande (clubes menores cobram 70%) */
  monthly: number;
  ticketOff: number;
  presaleDays: number;
  shopOff: number;
  travelOff: number;
  monthPts: number;
  color: string;
}

export const SOCIO_PLANS: SocioPlan[] = [
  { id: 'raiz', name: 'Raiz', monthly: 29.9, ticketOff: 0.3, presaleDays: 2, shopOff: 0.05, travelOff: 0, monthPts: 100, color: '#b0743c' },
  { id: 'paixao', name: 'Paixão', monthly: 69.9, ticketOff: 0.5, presaleDays: 4, shopOff: 0.1, travelOff: 0.05, monthPts: 250, color: '#b8c2cc' },
  { id: 'elite', name: 'Elite', monthly: 149.9, ticketOff: 1, presaleDays: 6, shopOff: 0.15, travelOff: 0.1, monthPts: 600, color: '#e0b84a' },
];

/** Desconto máximo por ingresso (o titular). */
export const TICKET_OFF_CAP = 250;
export const CHECKIN_PTS = 50;
/** Dias de atraso da mensalidade que suspendem os benefícios. */
export const SUSPEND_AFTER = 15;

export interface SocioReward {
  id: 'tour' | 'treino' | 'jogador';
  name: string;
  emoji: string;
  cost: number;
  minutes: number;
  desc: string;
}

export const SOCIO_REWARDS: SocioReward[] = [
  { id: 'tour', name: 'Tour pelo estádio e museu', emoji: '🏛️', cost: 400, minutes: 120, desc: 'Vestiário, túnel, beira do gramado e sala de troféus.' },
  { id: 'treino', name: 'Treino aberto no CT', emoji: '🥅', cost: 700, minutes: 180, desc: 'Assista ao treino do elenco de perto.' },
  { id: 'jogador', name: 'Encontro com jogador', emoji: '🤝', cost: 1200, minutes: 90, desc: 'Bate-papo, foto e autógrafo com um atleta do elenco.' },
];

export const planById = (id: SocioPlanId) => SOCIO_PLANS.find((p) => p.id === id)!;

export function ensureSocio(s: GameState): SocioMembership | null {
  if (s.socio === undefined) s.socio = null;
  return s.socio;
}

/** Mensalidade do plano no clube do jogador. */
export function planPrice(s: GameState, id: SocioPlanId, clubId = s.character.clubId) {
  const p = planById(id);
  const big = clubById(clubId).capacity >= 40000;
  const base = big ? p.monthly : Math.floor(p.monthly * 0.7) + 0.9;
  return Math.round(base * termSocioFactor(s) * 100) / 100;
}

export function socioStatus(s: GameState): 'ativo' | 'suspenso' | null {
  const m = ensureSocio(s);
  if (!m || m.clubId !== s.character.clubId) return null;
  const late = s.finance.bills.some((b) => b.kind === 'socio' && !b.paid && b.overdueDays >= SUSPEND_AFTER);
  return late ? 'suspenso' : 'ativo';
}

/** Plano com benefícios valendo agora (null se não é sócio ou está suspenso). */
export function activePlan(s: GameState): SocioPlan | null {
  return socioStatus(s) === 'ativo' ? planById(s.socio!.plan) : null;
}

// ---------- Benefícios ----------

/** Desconto do titular num ingresso de jogo em casa do seu time. */
export function socioTicketDiscount(s: GameState, f: Fixture, unit: number) {
  const p = activePlan(s);
  if (!p || f.home !== s.character.clubId) return 0;
  return Math.round(Math.min(unit * p.ticketOff, TICKET_OFF_CAP));
}

/** Dias de pré-venda antes da abertura ao público (jogos em casa). */
export function presaleDays(s: GameState, f: Fixture) {
  const p = activePlan(s);
  return p && f.home === s.character.clubId ? p.presaleDays : 0;
}

export function shopPrice(s: GameState, price: number, clubItem: boolean) {
  const p = activePlan(s);
  return p && clubItem ? Math.round(price * (1 - p.shopOff) * 100) / 100 : price;
}

/** Desconto em passagens/caravanas de viagens marcadas para um jogo do seu time. */
export function travelOff(s: GameState, tripTag?: string) {
  const p = activePlan(s);
  if (!p || !p.travelOff || !tripTag) return 0;
  const f = s.league.fixtures.find((x) => x.id === tripTag);
  const my = s.character.clubId;
  return f && (f.home === my || f.away === my) ? p.travelOff : 0;
}

/** Desconto em hospedagem na cidade de um jogo do seu time (ida e volta) dentro da estadia. */
export function stayOff(s: GameState, cityId: string, checkIn: number, checkOut: number) {
  const p = activePlan(s);
  if (!p || !p.travelOff) return 0;
  const my = s.character.clubId;
  const hit = s.league.fixtures.some((f) => !f.played && (f.home === my || f.away === my) && cityById(venueOf(f).cityId).id === cityId && f.kickoff >= checkIn - DAY && f.kickoff <= checkOut + DAY);
  return hit ? p.travelOff : 0;
}

// ---------- Ações ----------

interface Res { ok: boolean; msg: string }

export function joinSocio(s: GameState, plan: SocioPlanId, pay: PayMethod = { type: 'saldo' }): Res {
  if (ensureSocio(s)) return { ok: false, msg: 'Você já é sócio. Troque de plano abaixo.' };
  const club = clubById(s.character.clubId);
  const price = planPrice(s, plan);
  const res = charge(s, price, 'futebol', `Adesão sócio-torcedor ${club.short} ${planById(plan).name} (1ª mensalidade)`, pay);
  if (!res.ok) return { ok: false, msg: res.error! };
  const number = `${club.short}-${R(s).int(100000, 999999)}`;
  const p = planById(plan);
  s.socio = { clubId: club.id, plan, number, since: s.now, points: p.monthPts, checkins: 0, redeemed: [] };
  s.fan.passion = clamp(s.fan.passion + 3);
  recordMemory(s, {
    key: 'socio', category: 'clube', art: '💳', hue: clubHue(s), place: club.stadium,
    title: `Virei sócio do ${club.name}`, desc: `Carteirinha nº ${number}, plano ${p.name}. Agora o clube também conta com você todo mês.`,
    details: [{ label: 'Plano', value: `${p.name} — ${brl(price)}/mês` }, { label: 'Número', value: number }, { label: 'Clube', value: club.name }],
  });
  return { ok: true, msg: `Bem-vindo, sócio ${p.name}! Carteirinha ${number} no seu telefone.` };
}

export function changeSocioPlan(s: GameState, plan: SocioPlanId): Res {
  const m = ensureSocio(s);
  if (!m) return { ok: false, msg: 'Você ainda não é sócio.' };
  if (m.plan === plan) return { ok: false, msg: 'Esse já é o seu plano.' };
  m.plan = plan;
  return { ok: true, msg: `Plano alterado para ${planById(plan).name}. A nova mensalidade (${brl(planPrice(s, plan))}) vem na próxima conta.` };
}

export function cancelSocio(s: GameState): Res {
  if (!ensureSocio(s)) return { ok: false, msg: 'Você não é sócio.' };
  s.socio = null;
  return { ok: true, msg: 'Plano de sócio cancelado. Os pontos foram perdidos.' };
}

export function redeemReward(s: GameState, id: SocioReward['id']): Res {
  const m = ensureSocio(s);
  const rw = SOCIO_REWARDS.find((x) => x.id === id);
  if (!m || !rw) return { ok: false, msg: 'Recompensa indisponível.' };
  if (socioStatus(s) !== 'ativo') return { ok: false, msg: 'Benefícios suspensos: pague a mensalidade atrasada.' };
  if (m.points < rw.cost) return { ok: false, msg: `Faltam ${rw.cost - m.points} pontos.` };
  const club = clubById(m.clubId);
  if (s.location.transit || s.location.cityId !== club.cityId) return { ok: false, msg: `Você precisa estar em ${cityById(club.cityId).name} para isso.` };
  if (s.activity && s.activity.until > s.now) return { ok: false, msg: 'Você está ocupado agora.' };
  m.points -= rw.cost;
  m.redeemed.push({ id, t: s.now });
  s.needs.happiness = clamp(s.needs.happiness + 10);
  s.fan.passion = clamp(s.fan.passion + (id === 'treino' ? 5 : 3));
  let extra = '';
  const details = [{ label: 'Clube', value: club.name }, { label: 'Pontos usados', value: String(rw.cost) }];
  if (id === 'jogador') {
    const p = R(s).pick(s.league.squads[club.id]);
    extra = p.name;
    s.inventory.push({ id: uid(s, 'i'), itemId: 'autografo', name: `Autógrafo de ${p.name}`, category: 'autografo', acquiredAt: s.now, note: 'Encontro de sócios', displayed: true, value: 300 });
    details.push({ label: 'Jogador', value: `${p.name} (${p.pos}, camisa ${p.number})` });
  } else if (id === 'tour') {
    s.inventory.push({ id: uid(s, 'i'), itemId: 'foto', name: `Foto no gramado do ${club.stadium}`, category: 'foto', acquiredAt: s.now, note: 'Tour de sócio', displayed: true, value: 0 });
  }
  recordMemory(s, {
    key: `resgate:${uid(s, 'rw')}`, category: 'clube', art: rw.emoji, hue: clubHue(s), place: id === 'treino' ? `CT do ${club.short}` : club.stadium,
    title: id === 'jogador' ? `Encontro com ${extra}` : rw.name, desc: id === 'jogador' ? `Conversa, foto e autógrafo de ${extra}, do ${club.name}.` : rw.desc,
    details,
  });
  doTimedAction(s, 'socio', rw.name, rw.minutes);
  return { ok: true, msg: `${rw.emoji} ${rw.name}${extra ? ` com ${extra}` : ''}! (-${rw.cost} pontos)` };
}

/** Check-in na entrada do estádio num jogo em casa do seu time. */
export function socioCheckin(s: GameState, f: Fixture, classic: boolean) {
  if (!activePlan(s) || f.home !== s.character.clubId) return;
  const pts = CHECKIN_PTS + (classic ? 25 : 0);
  s.socio!.checkins += 1;
  s.socio!.points += pts;
  notify(s, 'Check-in de sócio ✅', `Carteirinha lida na catraca. +${pts} pontos (${s.socio!.points} no total).`, 'jogo');
}

/** Rotina diária: pontos do mês e aviso de pré-venda. */
export function socioDaily(s: GameState) {
  const p = activePlan(s);
  if (!p) return;
  const m = s.socio!;
  if (dateParts(s.now).d === 1 && s.now - m.since > DAY) {
    m.points += p.monthPts;
    notify(s, 'Pontos de sócio', `+${p.monthPts} pontos do mês (plano ${p.name}).`, 'jogo');
  }
  const today = startOfDay(s.now);
  const my = s.character.clubId;
  for (const f of s.league.fixtures) {
    if (f.played || f.home !== my) continue;
    const opens = f.kickoff - (20 + p.presaleDays) * DAY;
    if (opens >= today && opens < today + DAY) {
      notify(s, 'Pré-venda de sócio aberta 🎟️', `${clubById(f.home).short} x ${clubById(f.away).short} (${fmtDate(f.kickoff)} ${fmtTime(f.kickoff)}): compre antes do público em Meu Time › Ingressos.`, 'jogo');
    }
  }
}
