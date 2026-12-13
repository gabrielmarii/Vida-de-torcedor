// Dono de clube: o torcedor compra o clube (ou uma fatia) com o dinheiro do jogo e vira
// investidor/dono. Sem controlar jogadores em campo: decisões de diretoria (preço do ingresso,
// folha salarial, reforços, obras, patrocínio), caixa, dívidas, humor da torcida e dividendos.
// Preço, receitas e despesas são SIMULADOS (clubes reais, números fictícios).
// Tudo em s.ownership (ensureOwnership; saves antigos migram sem trocar SAVE_VERSION).

import { CLUBS, LOWER_CLUBS, SERIE_B_CLUBS, clubById } from '../data/clubs';
import { earn, charge } from './finance';
import { unlock } from './achievements';
import { divisionsOf } from './league';
import { DAY } from './time';
import type { GameState } from './types';
import { R, brl, clamp, notify, uid } from './util';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export type TicketLvl = 0 | 1 | 2; // popular, normal, premium
export type PayrollLvl = 0 | 1 | 2; // enxuta, equilibrada, estrelas
export const TICKET_LVLS = [
  { id: 0 as TicketLvl, label: 'Popular', desc: 'Ingresso barato: estádio cheio e torcida feliz, menos receita.', mult: 0.6, att: 1.12, mood: 1.5 },
  { id: 1 as TicketLvl, label: 'Normal', desc: 'Preço de mercado.', mult: 1, att: 1, mood: 0 },
  { id: 2 as TicketLvl, label: 'Premium', desc: 'Ingresso caro: mais receita, torcida reclama.', mult: 1.5, att: 0.88, mood: -2 },
];
export const PAYROLL_LVLS = [
  { id: 0 as PayrollLvl, label: 'Enxuta', desc: 'Corta custos. O time perde força aos poucos.', mult: 0.8, str: -0.25, mood: -1 },
  { id: 1 as PayrollLvl, label: 'Equilibrada', desc: 'Mantém o elenco.', mult: 1, str: 0, mood: 0 },
  { id: 2 as PayrollLvl, label: 'Estrelas', desc: 'Contrata caro. O time ganha força, o caixa sofre.', mult: 1.3, str: 0.3, mood: 1 },
];
export const STAKES = [10, 30, 51, 100] as const;
export const WORKS = [
  { name: 'Reforma dos banheiros e bares', cap: 0, gate: 0.04 },
  { name: 'Novo setor de cadeiras', cap: 2500, gate: 0.07 },
  { name: 'Arena moderna (telão, camarotes, gramado)', cap: 6000, gate: 0.12 },
];
export const MAX_WORKS = WORKS.length;

export interface SponsorDef { id: string; name: string; emoji: string; monthlyPct: number; months: number; moodReq?: number }
export const SPONSORS: SponsorDef[] = [
  { id: 'banco', name: 'Banco Horizonte', emoji: '🏦', monthlyPct: 0.0016, months: 12 },
  { id: 'bet', name: 'Casa de apostas Lance Certo', emoji: '🎰', monthlyPct: 0.0026, months: 12 },
  { id: 'cerveja', name: 'Cerveja Arquibancada', emoji: '🍺', monthlyPct: 0.0022, months: 12 },
  { id: 'telecom', name: 'Telecom Conecta', emoji: '📶', monthlyPct: 0.0019, months: 24 },
  { id: 'loja', name: 'Supermercados Nossa Gente', emoji: '🛒', monthlyPct: 0.0012, months: 6 },
  { id: 'aerea', name: 'Aérea Céu Azul', emoji: '✈️', monthlyPct: 0.0030, months: 24, moodReq: 60 },
];

export interface MonthReport {
  t: number;
  gate: number; tv: number; sponsor: number; socio: number;
  payroll: number; ops: number; works: number; interest: number;
  net: number; dividend: number; games: number; w: number; l: number; mood: number;
}
export interface ClubOpp { id: string; kind: 'venda' | 'proposta'; title: string; text: string; amount: number; expires: number }
export interface OwnershipState {
  clubId: string;
  /** % do clube que você tem (10 a 100). */
  stake: number;
  /** Quanto você já pagou no total (compra e aportes). */
  invested: number;
  since: number;
  /** Caixa do clube (negativo = dívida). */
  cash: number;
  ticketLvl: TicketLvl;
  payrollLvl: PayrollLvl;
  sponsor?: { id: string; until: number };
  /** Nível de obras concluídas e obra em andamento (mês de término). */
  works: number;
  building?: { level: number; done: number };
  mood: number; // humor da torcida 0-100
  dividends: boolean;
  divTotal: number;
  lastMonth?: MonthReport;
  reports: MonthReport[];
  opps: ClubOpp[];
  lastDiv?: 'A' | 'B' | 'C';
  log: { t: number; text: string }[];
}

export function ensureOwnership(s: GameState): OwnershipState | undefined {
  const o = s.ownership;
  if (!o) return undefined;
  o.reports ??= [];
  o.opps ??= [];
  o.log ??= [];
  return o;
}

// ---------- Preço e economia ----------

export const BUYABLE = [...CLUBS, ...SERIE_B_CLUBS, ...LOWER_CLUBS];
export const isBuyable = (clubId: string) => BUYABLE.some((c) => c.id === clubId);

export function divisionOf(s: GameState, clubId: string): 'A' | 'B' | 'C' {
  const d = divisionsOf(s.league);
  return d.a.includes(clubId) ? 'A' : d.b.includes(clubId) ? 'B' : 'C';
}
const DIV_TV = { A: 1, B: 0.55, C: 0.3 };

/** Valor de mercado simulado do clube (100%), por força e divisão. */
export function clubValue(s: GameState, clubId: string): number {
  const c = clubById(clubId);
  const str = s.league.strength[clubId] ?? c.strength;
  const base = 2_000_000 * Math.pow(1.2, str - 48);
  const v = base * (0.8 + 0.2 * (DIV_TV[divisionOf(s, clubId)] / 1)) * (0.9 + c.capacity / 600_000);
  return Math.round(v / 100_000) * 100_000;
}
/** Receita-base mensal (referência para as despesas). */
const monthlyBase = (value: number) => (value * 0.4) / 12;

/** Preço de uma fatia: acima de 50% paga ágio de controle. */
export function stakePrice(s: GameState, clubId: string, pct: number, current = 0): number {
  const v = clubValue(s, clubId);
  const after = current + pct;
  const premium = after >= 51 && current < 51 ? 1.15 : 1;
  return Math.round((v * pct) / 100 * premium / 1000) * 1000;
}

export const hasControl = (o?: OwnershipState) => !!o && o.stake >= 51;
export const myShare = (s: GameState) => (s.ownership ? (clubValue(s, s.ownership.clubId) * s.ownership.stake) / 100 : 0);

// ---------- Compra, aporte e venda ----------

export function buyStake(s: GameState, clubId: string, pct: number): Res {
  const o = ensureOwnership(s);
  if (!isBuyable(clubId)) return fail('Esse clube não está à venda.');
  if (o && o.clubId !== clubId) return fail('Você já é dono de outro clube. Venda a participação antes.');
  const cur = o?.stake ?? 0;
  if (cur + pct > 100) return fail('Passa de 100% do clube.');
  if (!o && pct < 10) return fail('A fatia mínima é 10%.');
  const price = stakePrice(s, clubId, pct, cur);
  const pay = charge(s, price, 'negocio', `Compra de ${pct}% — ${clubById(clubId).name}`);
  if (!pay.ok) return fail(`Saldo insuficiente. Precisa de ${brl(price)}.`);
  if (!o) {
    s.ownership = {
      clubId, stake: pct, invested: price, since: s.now, cash: Math.round(clubValue(s, clubId) * 0.02), ticketLvl: 1, payrollLvl: 1,
      works: 0, mood: 65, dividends: true, divTotal: 0, reports: [], opps: [], lastDiv: divisionOf(s, clubId),
      log: [{ t: s.now, text: `Comprou ${pct}% por ${brl(price)}.` }],
    };
    const c = clubById(clubId);
    unlock(s, 'dono-clube');
    notify(s, 'Você é dono de clube! 🏢', `${pct}% do ${c.name}. ${pct >= 51 ? 'Você manda: abra Finanças › Meu clube.' : 'Compre 51% para ter o controle.'}`, 'sucesso');
  } else {
    o.stake += pct; o.invested += price;
    o.log.unshift({ t: s.now, text: `Comprou mais ${pct}% por ${brl(price)} (total ${o.stake}%).` });
    if (o.stake >= 51 && o.stake - pct < 51) unlock(s, 'dono-controle');
    notify(s, 'Participação ampliada', `Você tem ${o.stake}% do ${clubById(clubId).name}.`, 'sucesso');
  }
  if (s.ownership!.stake >= 100) unlock(s, 'dono-controle');
  return ok(`Comprou ${pct}% do ${clubById(clubId).name}.`);
}

/** Vende toda a participação (10% de taxas/ágio; dívida do caixa abate). */
export function sellStake(s: GameState): Res {
  const o = ensureOwnership(s);
  if (!o) return fail('Você não tem clube.');
  const gross = Math.round((clubValue(s, o.clubId) * o.stake) / 100);
  const debtShare = o.cash < 0 ? Math.round((-o.cash * o.stake) / 100) : 0;
  const net = Math.max(0, Math.round(gross * 0.92) - debtShare);
  earn(s, net, 'negocio', `Venda de ${o.stake}% — ${clubById(o.clubId).name}`);
  const profit = net - o.invested + o.divTotal;
  notify(s, 'Participação vendida', `${brl(net)} recebidos. Resultado total (com dividendos): ${profit >= 0 ? '+' : ''}${brl(profit)}.`, profit >= 0 ? 'sucesso' : 'alerta');
  s.ownership = undefined;
  return ok(`Vendeu por ${brl(net)}.`);
}

/** Aporte do seu bolso no caixa do clube (só com controle ou como ajuda). */
export function injectCash(s: GameState, amount: number): Res {
  const o = ensureOwnership(s);
  if (!o) return fail('Você não tem clube.');
  const pay = charge(s, amount, 'negocio', `Aporte no caixa — ${clubById(o.clubId).name}`);
  if (!pay.ok) return fail('Saldo insuficiente.');
  o.cash += amount; o.invested += amount;
  o.log.unshift({ t: s.now, text: `Aportou ${brl(amount)} no caixa.` });
  return ok(`Aporte de ${brl(amount)} feito.`);
}

// ---------- Decisões (precisam de controle) ----------

const needControl = (o?: OwnershipState): Res | null => (!o ? fail('Você não tem clube.') : !hasControl(o) ? fail('Precisa de 51% para mandar no clube.') : null);

export function setTicketLvl(s: GameState, lvl: TicketLvl): Res {
  const o = ensureOwnership(s); const e = needControl(o); if (e) return e;
  o!.ticketLvl = lvl; return ok(`Ingresso ${TICKET_LVLS[lvl].label.toLowerCase()}.`);
}
export function setPayrollLvl(s: GameState, lvl: PayrollLvl): Res {
  const o = ensureOwnership(s); const e = needControl(o); if (e) return e;
  o!.payrollLvl = lvl; return ok(`Folha ${PAYROLL_LVLS[lvl].label.toLowerCase()}.`);
}
export const toggleDividends = (s: GameState): Res => {
  const o = ensureOwnership(s); if (!o) return fail('Você não tem clube.');
  o.dividends = !o.dividends; return ok(o.dividends ? 'Dividendos ligados.' : 'Lucro fica no caixa.');
};

/** Custo de um pacote de reforços (diretoria contrata; você não escolhe jogadores). */
export const reinforceCost = (s: GameState, o: OwnershipState) => Math.round((clubValue(s, o.clubId) * 0.03) / 100_000) * 100_000;
export function reinforce(s: GameState): Res {
  const o = ensureOwnership(s); const e = needControl(o); if (e) return e;
  const L = s.league;
  const cost = reinforceCost(s, o!);
  if (o!.cash < cost) return fail(`O caixa do clube não cobre (${brl(cost)}). Faça um aporte.`);
  if ((L.strength[o!.clubId] ?? 60) >= 94) return fail('O elenco já está no teto.');
  o!.cash -= cost;
  const gain = 1.6 + R(s).next() * 0.8;
  L.strength[o!.clubId] = clamp((L.strength[o!.clubId] ?? clubById(o!.clubId).strength) + gain, 50, 95);
  o!.mood = clamp(o!.mood + 6);
  o!.log.unshift({ t: s.now, text: `Reforços contratados por ${brl(cost)} (+${gain.toFixed(1)} de força).` });
  notify(s, 'Reforços contratados', `A diretoria trouxe nomes por ${brl(cost)}. A torcida aprovou.`, 'sucesso');
  return ok(`Reforços: +${gain.toFixed(1)} de força.`);
}

export const worksCost = (s: GameState, o: OwnershipState) => Math.round((clubValue(s, o.clubId) * 0.05 * (o.works + 1)) / 100_000) * 100_000;
export function startWorks(s: GameState): Res {
  const o = ensureOwnership(s); const e = needControl(o); if (e) return e;
  if (o!.building) return fail('Já há uma obra em andamento.');
  if (o!.works >= MAX_WORKS) return fail('O estádio já está no máximo.');
  const cost = worksCost(s, o!);
  if (o!.cash < cost) return fail(`O caixa não cobre a obra (${brl(cost)}). Faça um aporte.`);
  o!.cash -= cost;
  o!.building = { level: o!.works + 1, done: s.now + (60 + o!.works * 30) * DAY };
  o!.log.unshift({ t: s.now, text: `Obra iniciada: ${WORKS[o!.works].name} (${brl(cost)}).` });
  return ok('Obra iniciada. Dura alguns meses.');
}

export function signSponsor(s: GameState, id: string): Res {
  const o = ensureOwnership(s); const e = needControl(o); if (e) return e;
  const sp = SPONSORS.find((x) => x.id === id)!;
  if (o!.sponsor && o!.sponsor.until > s.now) return fail('Já há patrocinador master em vigor.');
  if (sp.moodReq && o!.mood < sp.moodReq) return fail('A marca exige torcida mais animada.');
  o!.sponsor = { id, until: s.now + sp.months * 30 * DAY };
  o!.log.unshift({ t: s.now, text: `Patrocínio: ${sp.name} por ${sp.months} meses.` });
  if (id === 'bet') o!.mood = clamp(o!.mood - 3);
  return ok(`${sp.name} assinou por ${sp.months} meses.`);
}
export const sponsorMonthly = (s: GameState, o: OwnershipState, id: string) => Math.round((clubValue(s, o.clubId) * SPONSORS.find((x) => x.id === id)!.monthlyPct) / 1000) * 1000;

export function answerOpp(s: GameState, id: string, accept: boolean): Res {
  const o = ensureOwnership(s); if (!o) return fail('Você não tem clube.');
  const opp = o.opps.find((x) => x.id === id);
  if (!opp) return fail('A oferta expirou.');
  o.opps = o.opps.filter((x) => x.id !== id);
  if (!accept) return ok('Recusou.');
  const e = needControl(o);
  if (e) return e;
  o.cash += opp.amount;
  s.league.strength[o.clubId] = clamp((s.league.strength[o.clubId] ?? 60) - 0.6, 50, 95);
  o.mood = clamp(o.mood - 5);
  o.log.unshift({ t: s.now, text: `Vendeu a revelação: ${brl(opp.amount)} para o caixa.` });
  return ok(`Venda fechada: ${brl(opp.amount)} no caixa.`);
}

// ---------- Fechamento do mês ----------

function lastMonthFixtures(s: GameState, clubId: string) {
  const end = s.now - (s.now % DAY);
  const start = end - 31 * DAY;
  return s.league.fixtures.filter((f) => f.played && f.kickoff >= start && f.kickoff < end && (f.home === clubId || f.away === clubId));
}

export function ownershipMonthly(s: GameState) {
  const o = ensureOwnership(s);
  if (!o) return;
  const club = clubById(o.clubId);
  const L = s.league;
  const value = clubValue(s, o.clubId);
  const base = monthlyBase(value);
  const ctl = hasControl(o);
  const ticket = TICKET_LVLS[o.ticketLvl];
  const pay = PAYROLL_LVLS[o.payrollLvl];
  const div = divisionOf(s, o.clubId);
  const games = lastMonthFixtures(s, o.clubId);
  const home = games.filter((f) => f.home === o.clubId);
  const cap = club.capacity + (o.works > 0 ? WORKS.slice(0, o.works).reduce((a, w) => a + w.cap, 0) : 0);
  const moodAtt = 0.7 + o.mood / 250;
  const worksGate = 1 + WORKS.slice(0, o.works).reduce((a, w) => a + w.gate, 0);
  const price = 18 + (clubById(o.clubId).strength / 100) * 70;
  const gate = Math.round(home.reduce((a, f) => a + Math.min(cap, (f.attendance ?? cap * 0.55) * (cap / club.capacity)) * ticket.att * moodAtt * price * ticket.mult * worksGate, 0));
  const tv = Math.round(base * 0.35 * DIV_TV[div] * 12 / 12);
  const spOn = o.sponsor && o.sponsor.until > s.now;
  const sponsor = spOn ? sponsorMonthly(s, o, o.sponsor!.id) : Math.round(base * 0.04);
  const socio = Math.round(base * 0.15 * (0.6 + o.mood / 125));
  const revenue = gate + tv + sponsor + socio;
  const payroll = Math.round(base * 0.62 * pay.mult * (div === 'A' ? 1 : div === 'B' ? 0.7 : 0.45) * (0.85 + (L.strength[o.clubId] ?? 60) / 400));
  const ops = Math.round(base * 0.12 + cap * 6);
  const works = 0;
  const interest = o.cash < 0 ? Math.round(-o.cash * 0.012) : 0;
  const net = revenue - payroll - ops - works - interest;
  o.cash += net;

  // resultados e humor
  const w = games.filter((f) => (f.home === o.clubId ? f.hg > f.ag : f.ag > f.hg)).length;
  const l = games.filter((f) => (f.home === o.clubId ? f.hg < f.ag : f.ag < f.hg)).length;
  let mood = o.mood + (w - l) * 2 + ticket.mood + pay.mood + (o.cash < 0 ? -3 : 0) + (o.building ? 1 : 0) + (50 - o.mood) * 0.04;
  // rebaixamento/acesso
  if (o.lastDiv && o.lastDiv !== div) {
    const up = div < o.lastDiv;
    mood += up ? 15 : -18;
    notify(s, up ? 'Acesso! 🎉' : 'Rebaixamento 😔', `${club.name} foi para a Série ${div}. ${up ? 'A torcida explode de alegria.' : 'A receita de TV cai e a torcida cobra.'}`, up ? 'sucesso' : 'alerta');
    o.log.unshift({ t: s.now, text: up ? `Acesso para a Série ${div}.` : `Rebaixado para a Série ${div}.` });
    if (up) unlock(s, 'dono-acesso');
  }
  o.lastDiv = div;
  o.mood = clamp(Math.round(mood));

  // obra
  if (o.building && o.building.done <= s.now) {
    o.works = o.building.level; o.building = undefined; o.mood = clamp(o.mood + 8);
    notify(s, 'Obra concluída 🏟️', `${club.stadium}: ${WORKS[o.works - 1].name}.`, 'sucesso');
    o.log.unshift({ t: s.now, text: `Obra concluída: ${WORKS[o.works - 1].name}.` });
  }
  // força: folha e calendário
  L.strength[o.clubId] = clamp((L.strength[o.clubId] ?? club.strength) + pay.str, 50, 95);

  // dividendos (reserva de 1 mês de despesas)
  let dividend = 0;
  const reserve = (payroll + ops) * 1;
  if (o.dividends && o.cash > reserve * 1.5) {
    dividend = Math.round(((o.cash - reserve) * o.stake) / 100);
    o.cash -= Math.round(o.cash - reserve);
    o.divTotal += dividend;
    earn(s, dividend, 'rendimentos', `Dividendos — ${club.name} (${o.stake}%)`);
  }
  // patrocínio vencido
  if (o.sponsor && o.sponsor.until <= s.now) { notify(s, 'Patrocínio vencido', `O contrato master do ${club.name} acabou. Renove em Finanças › Meu clube.`, 'info'); o.sponsor = undefined; }

  const rep: MonthReport = { t: s.now, gate, tv, sponsor, socio, payroll, ops, works, interest, net, dividend, games: games.length, w, l, mood: o.mood };
  o.lastMonth = rep;
  o.reports.unshift(rep);
  if (o.reports.length > 12) o.reports.length = 12;

  // eventos aleatórios
  const r = R(s);
  o.opps = o.opps.filter((x) => x.expires > s.now);
  if (ctl && r.chance(0.3) && o.opps.length < 2) {
    const amount = Math.round((value * (0.01 + r.next() * 0.02)) / 50_000) * 50_000;
    o.opps.push({ id: uid(s, 'op'), kind: 'venda', title: 'Proposta por uma revelação da base', text: `Um clube do exterior quer um garoto da base por ${brl(amount)}. A torcida gosta dele.`, amount, expires: s.now + 20 * DAY });
  }
  if (o.cash < -base * 3) {
    notify(s, 'Clube no vermelho 🚨', `${club.name} deve ${brl(-o.cash)}. Faça um aporte ou corte a folha.`, 'alerta');
    o.mood = clamp(o.mood - 4);
  }
  if (o.mood < 25) notify(s, 'Torcida em revolta', `Protesto no ${club.stadium}: a torcida pede sua saída.`, 'alerta');
  if (net > 0 && dividend > 0) notify(s, 'Dividendos recebidos 💰', `${brl(dividend)} do ${club.name} (${o.stake}%).`, 'dinheiro');
  else notify(s, `${club.short}: resultado do mês`, `${net >= 0 ? 'Lucro' : 'Prejuízo'} de ${brl(Math.abs(net))}. Caixa ${brl(o.cash)}.`, net >= 0 ? 'info' : 'alerta');
  if (o.divTotal >= 1_000_000) unlock(s, 'dono-dividendos');
}

/** Busca por nome para a vitrine. */
export function listings(s: GameState) {
  return BUYABLE.map((c) => ({ c, div: divisionOf(s, c.id), value: clubValue(s, c.id) })).sort((a, b) => b.value - a.value);
}
