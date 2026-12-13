// Alto padrão: loja de luxo, experiências e projetos para quem tem milhões.
// Liga com finanças (netWorth), felicidade, reputação de torcedor, memórias e conquistas.
// Estado em s.luxury (ensureLuxury migra saves antigos sem trocar SAVE_VERSION).
// Carros de luxo continuam na Garagem (esportivos); imóveis em Moradia; clubes em Meu clube.

import { TIERS, luxExp, luxItem, luxProject } from '../data/luxury';
import { unlock } from './achievements';
import { charge, earn, netWorth } from './finance';
import { recordMemory } from './memories';
import { DAY } from './time';
import type { GameState } from './types';
import { R, brl, clamp, notify, uid } from './util';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export interface LuxOwned {
  id: string; itemId: string; boughtAt: number; paid: number;
  /** valor de mercado atual (valoriza ou desvaloriza) */
  value: number;
  /** meses seguidos sem conseguir pagar a manutenção */
  late: number;
}
export interface LuxProjectState { id: string; since: number; months: number; late: number }
export interface LuxuryState {
  items: LuxOwned[];
  projects: LuxProjectState[];
  /** última vez que cada experiência foi feita */
  exps: Record<string, { count: number; last: number }>;
  log: { t: number; text: string }[];
  /** total gasto em manutenção/projetos (para mostrar o custo de vida) */
  spent: number;
}

export function ensureLuxury(s: GameState): LuxuryState {
  const l = (s.luxury ??= { items: [], projects: [], exps: {}, log: [], spent: 0 });
  l.items ??= []; l.projects ??= []; l.exps ??= {}; l.log ??= []; l.spent ??= 0;
  return l;
}
const addLog = (l: LuxuryState, s: GameState, text: string) => { l.log.unshift({ t: s.now, text }); if (l.log.length > 40) l.log.length = 40; };

// ---------- Faixas ----------

export function wealth(s: GameState) { return netWorth(s); }
export function tierOf(s: GameState): number {
  const w = wealth(s);
  return TIERS.filter((t) => w >= t.min).length;
}
export const tierInfo = (n: number) => TIERS[n - 1];
export const luxEquity = (s: GameState) => (s.luxury?.items ?? []).reduce((a, i) => a + i.value, 0);

/** Pontos de status da coleção (soma dos itens). */
export function statusOf(s: GameState) {
  return (s.luxury?.items ?? []).reduce((a, i) => a + (luxItem(i.itemId)?.status ?? 0), 0)
    + (s.luxury?.projects ?? []).reduce((a, p) => a + (luxProject(p.id)?.rep ?? 0) * 4, 0);
}
export function statusLabel(n: number) {
  return n >= 150 ? 'Lenda viva' : n >= 80 ? 'Ícone da sociedade' : n >= 40 ? 'Colunista social' : n >= 15 ? 'Muito bem de vida' : 'Discreto';
}

/** Custo mensal de manter tudo (itens + projetos). */
export function monthlyUpkeep(s: GameState) {
  const l = s.luxury;
  if (!l) return 0;
  return l.items.reduce((a, i) => a + upkeepOf(i), 0) + l.projects.reduce((a, p) => a + (luxProject(p.id)?.monthly ?? 0), 0);
}
export function upkeepOf(i: LuxOwned) {
  const d = luxItem(i.itemId);
  return d ? Math.round((d.price * d.upkeep) / 12) : 0;
}

// ---------- Loja ----------

export function canSee(s: GameState, tier: number) { return tierOf(s) >= tier; }
export const owns = (s: GameState, itemId: string) => !!s.luxury?.items.some((i) => i.itemId === itemId);
export const countOf = (s: GameState, itemId: string) => (s.luxury?.items ?? []).filter((i) => i.itemId === itemId).length;

export function buyItem(s: GameState, itemId: string): Res {
  const d = luxItem(itemId);
  if (!d) return fail('Item não encontrado.');
  if (!canSee(s, d.tier)) return fail(`Exige patrimônio de ${brl(TIERS[d.tier - 1].min)} (faixa ${TIERS[d.tier - 1].name}).`);
  if (d.unique && owns(s, itemId)) return fail('Você já tem este item.');
  if (s.finance.balance < d.price) return fail(`Saldo insuficiente: faltam ${brl(d.price - s.finance.balance)}.`);
  const l = ensureLuxury(s);
  const r = charge(s, d.price, 'compras', `Alto padrão: ${d.name}`);
  if (!r.ok) return fail(r.error ?? 'Pagamento recusado.');
  l.items.push({ id: uid(s, 'lx'), itemId, boughtAt: s.now, paid: d.price, value: d.price, late: 0 });
  s.needs.happiness = clamp(s.needs.happiness + Math.min(15, 4 + d.joy * 4));
  addLog(l, s, `Comprou ${d.name} por ${brl(d.price)}.`);
  unlock(s, 'luxo-primeiro');
  if (l.items.length >= 5) unlock(s, 'luxo-colecao');
  if (itemId === 'camarote') unlock(s, 'luxo-camarote');
  if (d.cat === 'ar' && d.price >= 50_000_000) unlock(s, 'luxo-jatinho');
  recordMemory(s, {
    key: `luxo:${itemId}`, category: 'vida', title: `Chegou: ${d.name}`, desc: d.desc, place: 'Alto padrão', art: d.emoji, hue: 45,
    details: [{ label: 'Valor', value: brl(d.price) }], silent: true,
  });
  return ok(`${d.emoji} ${d.name} é seu! Manutenção ~${brl(Math.round((d.price * d.upkeep) / 12))}/mês.`);
}

export function sellItem(s: GameState, id: string): Res {
  const l = ensureLuxury(s);
  const i = l.items.find((x) => x.id === id);
  if (!i) return fail('Item não encontrado.');
  const d = luxItem(i.itemId)!;
  const price = Math.round(i.value * d.resale);
  l.items = l.items.filter((x) => x.id !== id);
  earn(s, price, 'compras', `Venda: ${d.name}`);
  addLog(l, s, `Vendeu ${d.name} por ${brl(price)}.`);
  return ok(`Vendido por ${brl(price)}.`);
}

// ---------- Experiências ----------

export function expReady(s: GameState, id: string) {
  const e = luxExp(id); const st = s.luxury?.exps[id];
  if (!e || !st) return 0;
  return Math.max(0, st.last + e.cooldown * DAY - s.now);
}

export function doExperience(s: GameState, id: string): Res {
  const e = luxExp(id);
  if (!e) return fail('Experiência não encontrada.');
  if (!canSee(s, e.tier)) return fail(`Exige faixa ${TIERS[e.tier - 1].name} (${brl(TIERS[e.tier - 1].min)}).`);
  const wait = expReady(s, id);
  if (wait > 0) return fail(`Disponível de novo em ${Math.ceil(wait / DAY)} dia(s).`);
  if (s.finance.balance < e.price) return fail(`Saldo insuficiente: faltam ${brl(e.price - s.finance.balance)}.`);
  const l = ensureLuxury(s);
  const r = charge(s, e.price, 'lazer', `Experiência: ${e.name}`);
  if (!r.ok) return fail(r.error ?? 'Pagamento recusado.');
  const st = (l.exps[id] ??= { count: 0, last: 0 });
  st.count += 1; st.last = s.now;
  l.spent += e.price;
  s.needs.happiness = clamp(s.needs.happiness + e.joy);
  s.needs.stress = clamp(s.needs.stress - e.joy / 2);
  s.fan.reputation = clamp(s.fan.reputation + e.fan);
  s.fan.passion = clamp(s.fan.passion + e.fan / 2);
  s.fan.xp += e.xp;
  addLog(l, s, `${e.name} (${brl(e.price)}).`);
  unlock(s, 'luxo-experiencia');
  const kinds = Object.keys(l.exps).length;
  if (kinds >= 8) unlock(s, 'luxo-experiencias-8');
  recordMemory(s, {
    key: `luxo-exp:${id}:${st.count}`, category: 'vida', title: e.name, desc: e.desc, place: 'Alto padrão', art: e.art, hue: e.hue,
    details: [{ label: 'Investimento', value: brl(e.price) }, { label: 'Vez', value: `${st.count}ª` }],
  });
  return ok(`${e.emoji} ${e.name}: inesquecível! Felicidade +${e.joy}, reputação +${e.fan}.`);
}

// ---------- Projetos ----------

export function startProject(s: GameState, id: string): Res {
  const p = luxProject(id);
  if (!p) return fail('Projeto não encontrado.');
  const l = ensureLuxury(s);
  if (l.projects.some((x) => x.id === id)) return fail('Projeto já está ativo.');
  if (!canSee(s, p.tier)) return fail(`Exige faixa ${TIERS[p.tier - 1].name}.`);
  if (s.finance.balance < p.setup) return fail(`Saldo insuficiente: faltam ${brl(p.setup - s.finance.balance)}.`);
  const r = charge(s, p.setup, 'outros', `Projeto: ${p.name}`);
  if (!r.ok) return fail(r.error ?? 'Pagamento recusado.');
  l.projects.push({ id, since: s.now, months: 0, late: 0 });
  l.spent += p.setup;
  addLog(l, s, `Lançou: ${p.name}.`);
  if (id === 'fundacao') unlock(s, 'luxo-fundacao');
  unlock(s, 'luxo-projeto');
  recordMemory(s, { key: `luxo-proj:${id}`, category: 'vida', title: `Nasce: ${p.name}`, desc: p.desc, place: 'Alto padrão', art: p.emoji, hue: 150, details: [{ label: 'Investimento inicial', value: brl(p.setup) }] });
  return ok(`${p.emoji} ${p.name} começou! Custo mensal ${brl(p.monthly)}.`);
}
export function stopProject(s: GameState, id: string): Res {
  const l = ensureLuxury(s);
  const p = luxProject(id);
  if (!p || !l.projects.some((x) => x.id === id)) return fail('Projeto não está ativo.');
  l.projects = l.projects.filter((x) => x.id !== id);
  s.fan.reputation = clamp(s.fan.reputation - 2);
  addLog(l, s, `Encerrou: ${p.name}.`);
  return ok(`${p.name} encerrado. A comunidade sentiu.`);
}

// ---------- Rotina mensal (dia 1) ----------

export function luxuryMonthly(s: GameState) {
  const l = s.luxury;
  if (!l || (!l.items.length && !l.projects.length)) return;
  const r = R(s);
  let joy = 0, fan = 0;
  for (const i of [...l.items]) {
    const d = luxItem(i.itemId);
    if (!d) { l.items = l.items.filter((x) => x !== i); continue; }
    i.value = Math.max(1000, Math.round(i.value * Math.pow(1 + d.drift, 1 / 12)));
    const cost = upkeepOf(i);
    const pay = cost > 0 ? charge(s, cost, 'outros', `Manutenção/seguro: ${d.name}`) : { ok: true };
    if (pay.ok) { i.late = 0; l.spent += cost; joy += d.joy; fan += d.fan; }
    else {
      i.late += 1;
      notify(s, `${d.name}: manutenção atrasada`, `Faltou dinheiro para ${brl(cost)}. ${i.late >= 3 ? 'Vai ser retomado.' : 'Pague no próximo mês.'}`, 'alerta');
      if (i.late >= 3) {
        const price = Math.round(i.value * d.resale * 0.8);
        l.items = l.items.filter((x) => x !== i);
        earn(s, price, 'compras', `Retomada: ${d.name}`);
        addLog(l, s, `${d.name} retomado por falta de manutenção (${brl(price)}).`);
        notify(s, 'Bem retomado 😬', `${d.name} foi vendido por ${brl(price)}.`, 'alerta');
      }
    }
  }
  for (const pr of [...l.projects]) {
    const d = luxProject(pr.id)!;
    const pay = charge(s, d.monthly, 'outros', `Projeto: ${d.name}`);
    if (pay.ok) {
      pr.months += 1; pr.late = 0; l.spent += d.monthly; joy += d.joy; fan += d.rep;
      if (pr.id === 'escolinha' && r.chance(0.06)) {
        notify(s, 'Talento revelado ⚽', 'Um garoto da sua escolinha foi aprovado numa peneira de clube. A cidade comemorou!', 'sucesso');
        addLog(l, s, 'Um aluno da escolinha foi aprovado numa peneira.');
        fan += 1;
      }
      if (pr.id === 'fundacao' && pr.months % 12 === 0) {
        notify(s, 'Balanço da fundação 🤝', `Em ${pr.months / 12} ano(s) a fundação atendeu cerca de ${pr.months * 40} famílias.`, 'sucesso');
        unlock(s, 'luxo-fundacao-1ano');
      }
    } else {
      pr.late += 1;
      notify(s, `${d.name}: sem verba`, 'O repasse do mês não saiu. A comunidade reclama.', 'alerta');
      fan -= 1;
      if (pr.late >= 2) { l.projects = l.projects.filter((x) => x !== pr); addLog(l, s, `${d.name} fechou por falta de verba.`); }
    }
  }
  if (joy) s.needs.happiness = clamp(s.needs.happiness + Math.min(6, joy));
  if (fan) s.fan.reputation = clamp(s.fan.reputation + Math.max(-3, Math.min(4, fan)));
  if (wealth(s) >= 100_000_000) unlock(s, 'luxo-bilionario');
}
