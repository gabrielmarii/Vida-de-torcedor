// Várzea do bairro: o time da sua rua, a Copa da Várzea de março a abril, a vaquinha do uniforme,
// o churrasco no campo e o clássico contra o time da rua de cima. Você é só torcedor: não joga nem
// treina. Integra: amizades (convidar a galera), Alimentação (churrasco), Resenha (zoeira),
// Memórias, Álbum e a conta bancária. Estado opcional em s.varzea (ensureVarzea migra saves antigos).

import { unlock } from './achievements';
import { recordShared } from './friends';
import { recordMeal, slotNow } from './food';
import { recordMemory, clubHue } from './memories';
import { addMoment, chatForPerson, ensurePhone, pushMsg } from './phone';
import { isFamily, personCity } from './people';
import { createRng, hashSeed, poisson } from './rng';
import { chargeAny, doTimedAction } from './sim';
import { DAY, HOUR, MIN, dateParts, fmtDate, fmtTime, weekdayOnOrAfter } from './time';
import type { GameState } from './types';
import { R, brl, clamp, notify } from './util';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

// ---------- Catálogos ----------

export const TEAM_POOL: { name: string; emoji: string; hood: string }[] = [
  { name: 'Estrela da Vila FC', emoji: '⭐', hood: 'Vila Operária' },
  { name: 'Unidos do Jardim', emoji: '🌳', hood: 'Jardim das Flores' },
  { name: 'Real Boa Vista', emoji: '👑', hood: 'Boa Vista' },
  { name: 'Atlético da Rua de Baixo', emoji: '⬇️', hood: 'Rua de Baixo' },
  { name: 'Sport Clube Padaria Nova', emoji: '🥖', hood: 'Centro Velho' },
  { name: 'Ferroviária do Bairro', emoji: '🚂', hood: 'Estação' },
  { name: 'Nacional da Chácara', emoji: '🐔', hood: 'Chácara Santa Rita' },
  { name: 'Cruzeiro do Beco', emoji: '✨', hood: 'Beco do Zé' },
  { name: 'Galácticos da Quadra 7', emoji: '🪐', hood: 'Quadra 7' },
  { name: 'Peñarol do Terminal', emoji: '🚌', hood: 'Terminal' },
];

export const KIT_STEPS = [
  { name: 'Camisas novas', desc: 'Jogo de uniforme com número e tudo.', goal: 600 },
  { name: 'Bola oficial e rede nova', desc: 'Acabou a bola murcha e a rede remendada.', goal: 900 },
  { name: 'Kit médico e gelo', desc: 'Maca, gelo e o enfermeiro voluntário.', goal: 1200 },
  { name: 'Churrasqueira do campo', desc: 'Pós-jogo oficial com espeto e tudo.', goal: 1600 },
];

export const REP_LEVELS = [
  { min: 0, name: 'Cara novo no campinho', emoji: '🙋' },
  { min: 20, name: 'Conhecido da galera', emoji: '👋' },
  { min: 40, name: 'Torcedor fiel do bairro', emoji: '📣' },
  { min: 65, name: 'Conselheiro da várzea', emoji: '🧢' },
  { min: 85, name: 'Presidente de honra', emoji: '🏅' },
];
export const repLevel = (rep: number) => [...REP_LEVELS].reverse().find((l) => rep >= l.min) ?? REP_LEVELS[0];

export type VzMenu = 'nenhum' | 'basico' | 'completo';
export const VZ_MENUS: { id: VzMenu; name: string; emoji: string; per: number; desc: string }[] = [
  { id: 'nenhum', name: 'Só a água e o gelo', emoji: '🧊', per: 0, desc: 'Cada um se vira com a garrafa.' },
  { id: 'basico', name: 'Espetinho e refri', emoji: '🍢', per: 22, desc: 'O básico que todo campo de várzea tem.' },
  { id: 'completo', name: 'Churrasco no campo', emoji: '🥩', per: 42, desc: 'Carne, farofa e cerveja gelada no fim do jogo.' },
];

const HIGHLIGHT_WIN = [
  'O goleiro, seu Zé, pegou um pênalti de camisa de botão aberta.',
  'Golaço de bicicleta do filho da dona da padaria, a torcida invadiu o campo.',
  'Gol aos 49 do segundo tempo, com o juiz já apitando para ir embora.',
  'O capitão marcou de falta e saiu correndo para beijar a faixa do patrocinador, o açougue do Beto.',
];
const HIGHLIGHT_LOSE = [
  'O gol deles saiu de uma bola que bateu na galinha que atravessou o campo.',
  'Frango do nosso goleiro: a bola passou por baixo do braço e rolou até a calçada.',
  'Juiz da casa apitou pênalti inexistente, e o presidente do time quase brigou.',
  'Perdemos nos pênaltis, e o goleiro adversário defendeu com o pé de apoio.',
];
const HIGHLIGHT_DRAW = [
  'Dois gols de cada lado, um impedimento que ninguém viu e o refrigerante acabou no intervalo.',
  'Empate com gosto de derrota: a bola na trave no último minuto ainda está rolando.',
];

// ---------- Estado ----------

export interface VzTeam { id: string; name: string; emoji: string; hood: string; str: number }
export interface VzMatch {
  id: string; round: number; home: string; away: string; at: number;
  played: boolean; hg: number; ag: number; final?: boolean;
  /** você marcou presença */
  going?: boolean; menu?: VzMenu; guests?: string[];
  attended?: boolean; missed?: boolean; zoou?: boolean; note?: string;
}
export interface VzLog { t: number; emoji: string; text: string }
export interface VzSeasonRec { season: number; champion: string; myPos: number; myPts: number }

export interface VarzeaState {
  season: number;
  /** id do seu time (sempre a primeira entrada) */
  mine: string;
  rival: string;
  teams: VzTeam[];
  matches: VzMatch[];
  /** reputação no bairro, 0-100 */
  rep: number;
  /** entusiasmo do time com a sua torcida, 0-100 */
  apoio: number;
  kit: number;
  fund: { raised: number };
  rivalry: { w: number; d: number; l: number };
  titles: string[];
  history: VzSeasonRec[];
  attendedTotal: number;
  log: VzLog[];
  reminded: string[];
}

const vlog = (v: VarzeaState, t: number, emoji: string, text: string) => {
  v.log.unshift({ t, emoji, text });
  if (v.log.length > 25) v.log.length = 25;
};

const homeCity = (s: GameState) => s.character.homeCityId;
const yearOf = (t: number) => dateParts(t).y;
const cupStart = (y: number) => weekdayOnOrAfter(y, 3, 1, 0) + 15 * HOUR;
const LAST_ROUND = 6;
const cupEnd = (y: number) => cupStart(y) + (LAST_ROUND - 1) * 7 * DAY + 3 * HOUR;

/** Temporada da Copa da Várzea a mostrar: a do ano até a final e a do ano seguinte depois dela. */
export const seasonYearAt = (t: number) => (t > cupEnd(yearOf(t)) ? yearOf(t) + 1 : yearOf(t));

function buildSeason(s: GameState, y: number, prev?: VarzeaState): VarzeaState {
  const rng = createRng(hashSeed('varzea', s.character.homeCityId, s.character.homeCityId, y, prev ? 'n' : 'p'));
  const keep = prev?.teams;
  let teams: VzTeam[];
  if (keep) {
    teams = keep.map((t) => ({ ...t, str: clamp(t.str + rng.int(-4, 4), 35, 75) }));
  } else {
    const pool = [...TEAM_POOL].sort(() => rng.next() - 0.5).slice(0, 6);
    teams = pool.map((p, i) => ({ id: `vz${i}`, name: p.name, emoji: p.emoji, hood: p.hood, str: rng.int(46, 62) }));
  }
  const mine = teams[0].id;
  const rival = teams[1].id;
  const rounds = roundRobinPairs(teams.map((t) => t.id), rng);
  const matches: VzMatch[] = [];
  rounds.forEach((pairs, ri) => {
    pairs.forEach(([a, b], i) => {
      matches.push({ id: `vz${y}-r${ri + 1}-${i}`, round: ri + 1, home: a, away: b, at: cupStart(y) + ri * 7 * DAY + (i === 0 ? 0 : i === 1 ? 2 * HOUR : -3 * HOUR), played: false, hg: 0, ag: 0 });
    });
  });
  return {
    season: y, mine, rival, teams, matches,
    rep: prev?.rep ?? 15, apoio: prev ? Math.max(30, prev.apoio - 10) : 40, kit: prev?.kit ?? 0, fund: prev?.fund ?? { raised: 0 },
    rivalry: prev?.rivalry ?? { w: 0, d: 0, l: 0 }, titles: prev?.titles ?? [], history: prev?.history ?? [],
    attendedTotal: prev?.attendedTotal ?? 0, log: prev?.log ?? [], reminded: [],
  };
}

/** Rodadas de pontos corridos (método do círculo) para 6 times: 5 rodadas de 3 jogos, o time 0 em todas. */
function roundRobinPairs(ids: string[], rng: ReturnType<typeof createRng>): [string, string][][] {
  const list = [...ids];
  const out: [string, string][][] = [];
  for (let r = 0; r < list.length - 1; r++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < list.length / 2; i++) {
      const a = list[i], b = list[list.length - 1 - i];
      pairs.push(rng.chance(0.5) ? [a, b] : [b, a]);
    }
    // o jogo do seu time vai primeiro (é o de 15h)
    pairs.sort((p, q) => (p.includes(ids[0]) ? -1 : 0) - (q.includes(ids[0]) ? -1 : 0));
    out.push(pairs);
    list.splice(1, 0, list.pop()!);
  }
  return out;
}

export function ensureVarzea(s: GameState): VarzeaState {
  const y = seasonYearAt(s.now);
  if (!s.varzea) s.varzea = buildSeason(s, y);
  else if (s.varzea.season < y) s.varzea = buildSeason(s, y, s.varzea);
  return s.varzea;
}
export const peekVarzea = (s: GameState): VarzeaState | null => s.varzea ?? null;

export const teamOf = (v: VarzeaState, id: string) => v.teams.find((t) => t.id === id)!;
export const myMatches = (v: VarzeaState) => v.matches.filter((m) => m.home === v.mine || m.away === v.mine);
export const nextMatch = (s: GameState, v = ensureVarzea(s)) => v.matches.filter((m) => !m.played && m.at + 3 * HOUR > s.now).sort((a, b) => a.at - b.at).find((m) => m.home === v.mine || m.away === v.mine) ?? null;
export const isMine = (v: VarzeaState, m: VzMatch) => m.home === v.mine || m.away === v.mine;
export const isClassic = (v: VarzeaState, m: VzMatch) => isMine(v, m) && (m.home === v.rival || m.away === v.rival);

export interface VzRow { id: string; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number }
export function vzTable(v: VarzeaState): VzRow[] {
  const rows: Record<string, VzRow> = {};
  for (const t of v.teams) rows[t.id] = { id: t.id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
  for (const m of v.matches) {
    if (!m.played || m.final) continue;
    const h = rows[m.home], a = rows[m.away];
    h.p++; a.p++; h.gf += m.hg; h.ga += m.ag; a.gf += m.ag; a.ga += m.hg;
    if (m.hg > m.ag) { h.w++; h.pts += 3; a.l++; } else if (m.hg < m.ag) { a.w++; a.pts += 3; h.l++; } else { h.d++; a.d++; h.pts++; a.pts++; }
  }
  return Object.values(rows).sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf);
}

export const repOf = (s: GameState) => repLevel(ensureVarzea(s).rep);

// ---------- Presença ----------

/** Quem pode ser chamado para o campo: amigos e família da cidade. */
export function guestPool(s: GameState) {
  return s.people.filter((p) => personCity(p, homeCity(s)) === homeCity(s) && p.role !== 'rival' && (p.role === 'amigo' || p.role === 'colega' || p.role === 'conhecido' || p.role === 'parceiro' || isFamily(p)));
}

export function menuCost(menu: VzMenu, heads: number) {
  const m = VZ_MENUS.find((x) => x.id === menu)!;
  return Math.round(m.per * heads) + 10;
}

export function rsvp(s: GameState, matchId: string, menu: VzMenu, inviteIds: string[]): Res {
  const v = ensureVarzea(s);
  const m = v.matches.find((x) => x.id === matchId);
  if (!m || m.played) return fail('Esse jogo já passou.');
  if (m.at + 3 * HOUR <= s.now) return fail('Esse jogo já passou.');
  if (m.going) return fail('Você já marcou presença nesse jogo.');
  const r = R(s);
  const rep = v.rep;
  const guests: string[] = [];
  for (const id of inviteIds) {
    const p = s.people.find((x) => x.id === id);
    if (!p) continue;
    const chance = clamp(0.35 + p.affinity / 200 + rep / 400, 0.2, 0.92);
    const yes = r.chance(chance);
    ensurePhone(s);
    const c = chatForPerson(s, id);
    if (yes) {
      guests.push(id);
      pushMsg(s, c, id, r.pick(['Fechou! Vou torcer pro nosso time da várzea 🔥', 'Tô dentro, levo o isopor 🧊', 'Bora! Domingo sem várzea não é domingo ⚽', 'Confirmado, só não me chama pra jogar 😅']));
    } else pushMsg(s, c, id, r.pick(['Domingo não rola, foi mal!', 'Tô sem condição, manda foto do campo 📸', 'Vou ter que ficar com a família, boa sorte pros guris!']));
  }
  m.going = true; m.menu = menu; m.guests = guests;
  const opp = teamOf(v, m.home === v.mine ? m.away : m.home);
  vlog(v, s.now, '📌', `Presença marcada: ${fmtDate(m.at)} contra ${opp.name}${guests.length ? ` com ${guests.length} convidado(s)` : ''}`);
  return ok(`Presença marcada para ${fmtDate(m.at)} às ${fmtTime(m.at)}. ${guests.length ? `${guests.length} aceitaram.` : 'Ninguém aceitou o convite.'} O custo sai na hora do jogo.`);
}

export function cancelRsvp(s: GameState, matchId: string): Res {
  const v = ensureVarzea(s);
  const m = v.matches.find((x) => x.id === matchId);
  if (!m?.going || m.played) return fail('Sem presença marcada.');
  if (s.now >= m.at) return fail('O jogo já começou.');
  m.going = false; m.guests = []; m.menu = undefined;
  return ok('Presença cancelada. O time sentiu a falta, mas entende.');
}

// ---------- Vaquinha ----------

export const fundGoal = (v: VarzeaState) => KIT_STEPS[Math.min(v.kit, KIT_STEPS.length - 1)].goal;

export function contribute(s: GameState, amount: number): Res {
  const v = ensureVarzea(s);
  if (v.kit >= KIT_STEPS.length) return fail('O time já tem tudo que a vaquinha podia comprar. Valeu!');
  amount = Math.round(amount);
  if (amount < 5) return fail('Contribua com pelo menos R$ 5.');
  if (!chargeAny(s, amount, 'lazer', `Vaquinha do time da várzea (${KIT_STEPS[v.kit].name})`)) return fail('Saldo insuficiente.');
  v.fund.raised += amount;
  v.rep = clamp(v.rep + Math.min(4, amount / 40));
  v.apoio = clamp(v.apoio + 1);
  vlog(v, s.now, '💸', `Você colocou ${brl(amount)} na vaquinha`);
  return ok(`${brl(amount)} na vaquinha. Já são ${brl(v.fund.raised)} de ${brl(fundGoal(v))}.${checkFund(s, v)}`);
}

function checkFund(s: GameState, v: VarzeaState): string {
  if (v.kit >= KIT_STEPS.length || v.fund.raised < fundGoal(v)) return '';
  const step = KIT_STEPS[v.kit];
  v.kit += 1;
  v.fund.raised = 0;
  teamOf(v, v.mine).str = clamp(teamOf(v, v.mine).str + 3, 30, 80);
  v.rep = clamp(v.rep + 5);
  vlog(v, s.now, '🎉', `Vaquinha completa: ${step.name}`);
  notify(s, 'Vaquinha fechada! 🎉', `${step.name} chegaram para o ${teamOf(v, v.mine).name}. O time joga mais animado.`, 'social');
  return ` 🎉 Meta batida: ${step.name}! O time ficou mais forte.`;
}

/** Chama a galera para ajudar na vaquinha. */
export function callCrowdfund(s: GameState, ids: string[]): Res {
  const v = ensureVarzea(s);
  if (v.kit >= KIT_STEPS.length) return fail('A vaquinha já terminou.');
  if (!ids.length) return fail('Escolha quem chamar.');
  const r = R(s);
  let total = 0, yes = 0;
  ensurePhone(s);
  for (const id of ids) {
    const p = s.people.find((x) => x.id === id);
    if (!p) continue;
    const c = chatForPerson(s, id);
    if (r.chance(clamp(0.3 + p.affinity / 160, 0.2, 0.9))) {
      const val = r.pick([10, 15, 20, 30, 40, 50]);
      total += val; yes++;
      pushMsg(s, c, id, `Mandei ${brl(val)} pro time da várzea, que seja só o começo! 🤝`);
      p.affinity = clamp(p.affinity + 1);
    } else pushMsg(s, c, id, r.pick(['Mês apertado, mas na próxima eu ajudo!', 'Passa o PIX do seu Zé que eu vejo e te falo.']));
  }
  if (!total) return ok('Ninguém conseguiu ajudar dessa vez.');
  v.fund.raised += total;
  vlog(v, s.now, '🤝', `A galera mandou ${brl(total)} para a vaquinha`);
  return ok(`${yes} amigo(s) ajudaram: ${brl(total)}. Total ${brl(v.fund.raised)} de ${brl(fundGoal(v))}.${checkFund(s, v)}`);
}

// ---------- Zoeira ----------

export function zoeira(s: GameState, matchId: string): Res {
  const v = ensureVarzea(s);
  const m = v.matches.find((x) => x.id === matchId);
  if (!m || !m.played || !isClassic(v, m)) return fail('A zoeira só vale depois do clássico do bairro.');
  if (m.zoou) return fail('Você já deu seu recado nesse clássico.');
  const mineHome = m.home === v.mine;
  const mg = mineHome ? m.hg : m.ag, og = mineHome ? m.ag : m.hg;
  m.zoou = true;
  const victims = s.people.filter((p) => p.role === 'rival' || p.role === 'colega' || p.role === 'conhecido').slice(0, 3);
  if (mg > og) {
    for (const p of victims) { p.affinity = clamp(p.affinity - 1); ensurePhone(s); pushMsg(s, chatForPerson(s, p.id), p.id, R(s).pick(['Hoje vocês deram sorte, vingança domingo que vem 😤', 'Aproveita a zoeira, a rua de cima vai dar o troco!'])); }
    s.needs.happiness = clamp(s.needs.happiness + 6);
    v.rep = clamp(v.rep + 1);
    return ok('Você mandou o print do placar para a rua de cima. A resenha rendeu até a noite.');
  }
  const cost = mg < og ? 40 : 0;
  if (cost && !chargeAny(s, cost, 'lazer', 'Aposta perdida do clássico do bairro (pizza)')) return fail('Sem saldo para pagar a aposta.');
  s.needs.stress = clamp(s.needs.stress - 3);
  v.rep = clamp(v.rep + 2);
  return ok(mg < og ? `Você pagou a pizza da aposta (${brl(cost)}) e ganhou respeito pela palavra.` : 'Empate: todo mundo prometeu a revanche e dividiu a coxinha.');
}

// ---------- Motor ----------

const sim = (v: VarzeaState, m: VzMatch) => {
  const rng = createRng(hashSeed('vz-match', m.id));
  const h = teamOf(v, m.home), a = teamOf(v, m.away);
  const boost = (t: VzTeam) => (t.id === v.mine ? v.apoio / 30 + (m.attended ? 3 : 0) : 0);
  const sh = h.str + boost(h) + 2, sa = a.str + boost(a);
  m.hg = poisson(rng, 1.45 * Math.exp((sh - sa) / 45));
  m.ag = poisson(rng, 1.25 * Math.exp((sa - sh) / 45));
  if (m.final && m.hg === m.ag) { if (rng.chance(0.5)) m.hg += 1; else m.ag += 1; }
  m.played = true;
};

function tryAttend(s: GameState, v: VarzeaState, m: VzMatch) {
  const away = s.location.transit || s.location.cityId !== homeCity(s);
  const busy = s.activity && s.activity.until > s.now;
  if (away || busy) { m.missed = true; v.apoio = clamp(v.apoio - 3); v.rep = clamp(v.rep - 2); vlog(v, s.now, '😕', 'Marcou presença e furou'); notify(s, 'Furou a várzea 😕', 'Você marcou presença, mas estava longe. O time sentiu.', 'social'); return; }
  const guests = (m.guests ?? []).map((id) => s.people.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p);
  const heads = 1 + guests.length;
  const menu = m.menu ?? 'nenhum';
  let paid = menuCost(menu, heads);
  if (!chargeAny(s, paid, menu === 'nenhum' ? 'lazer' : 'alimentacao', `Várzea do bairro: ${VZ_MENUS.find((x) => x.id === menu)!.name}`)) {
    paid = 0; m.menu = 'nenhum'; notify(s, 'Sem grana para o churrasco', 'Você foi ao campo, mas sem o espetinho dessa vez.', 'dinheiro');
  }
  m.attended = true;
  v.attendedTotal += 1;
  if (m.menu && m.menu !== 'nenhum' && paid > 0) recordMeal(s, slotNow(s.now), 'Churrasco no campo da várzea', '🥩', paid, m.menu === 'completo' ? 45 : 28, -0.3, 8, s.now);
  doTimedAction(s, 'social', 'Torcendo na várzea do bairro', 165);
  vlog(v, s.now, '⚽', `No campo: ${teamOf(v, m.home).name} x ${teamOf(v, m.away).name}`);
}

function settle(s: GameState, v: VarzeaState, m: VzMatch) {
  sim(v, m);
  const mine = isMine(v, m);
  const home = teamOf(v, m.home), away = teamOf(v, m.away);
  if (!mine) {
    if (m.final) finalDone(s, v, m, false);
    return;
  }
  const mineHome = m.home === v.mine;
  const mg = mineHome ? m.hg : m.ag, og = mineHome ? m.ag : m.hg;
  const res = mg > og ? 'V' : mg < og ? 'D' : 'E';
  const rng = createRng(hashSeed('vz-hl', m.id));
  m.note = rng.pick(res === 'V' ? HIGHLIGHT_WIN : res === 'D' ? HIGHLIGHT_LOSE : HIGHLIGHT_DRAW);
  const opp = mineHome ? away : home;
  const classic = isClassic(v, m);
  if (classic) { if (res === 'V') v.rivalry.w++; else if (res === 'D') v.rivalry.l++; else v.rivalry.d++; }
  const score = `${home.name} ${m.hg} x ${m.ag} ${away.name}`;
  if (m.attended) {
    const guests = (m.guests ?? []).map((id) => s.people.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p);
    for (const p of guests) { p.affinity = clamp(p.affinity + 4); p.lastContact = s.now; }
    recordShared(s, guests.map((p) => p.id), 'jogo', 3);
    s.needs.happiness = clamp(s.needs.happiness + (res === 'V' ? 10 : res === 'E' ? 5 : 2));
    s.needs.stress = clamp(s.needs.stress - 5);
    v.apoio = clamp(v.apoio + (res === 'V' ? 4 : 2));
    v.rep = clamp(v.rep + (res === 'V' ? 3 : 1.5) + (classic ? 2 : 0));
    ensurePhone(s);
    addMoment(s, 'social', `Várzea: ${teamOf(v, v.mine).name} ${res === 'V' ? 'venceu' : res === 'D' ? 'perdeu' : 'empatou'}`, 'Campinho do bairro', '⚽', clubHue(s), 0.9 + (guests.length ? 0.2 : 0));
    if (v.attendedTotal === 1) recordMemory(s, { key: 'varzea-primeiro-jogo', category: 'vida', title: 'O primeiro jogo da várzea', desc: `Sábado de sol, campo de terra e o ${teamOf(v, v.mine).name} em campo. Você virou torcedor de rua.`, place: 'Campinho do bairro', art: '⚽', hue: clubHue(s), details: [{ label: 'Placar', value: score }, { label: 'Dia', value: fmtDate(m.at) }] });
  } else {
    v.apoio = clamp(v.apoio - 1.5);
  }
  vlog(v, s.now, res === 'V' ? '✅' : res === 'D' ? '❌' : '➖', `${classic ? 'Clássico: ' : ''}${score}`);
  notify(s, classic ? `Clássico do bairro: ${res === 'V' ? 'vitória!' : res === 'D' ? 'derrota' : 'empate'}` : `Várzea: ${res === 'V' ? 'vitória' : res === 'D' ? 'derrota' : 'empate'} do ${teamOf(v, v.mine).name}`, `${score}. ${m.note}`, 'social');
  // amigo comenta
  const friend = s.people.find((p) => p.role === 'amigo');
  if (friend && classic) { ensurePhone(s); pushMsg(s, chatForPerson(s, friend.id), friend.id, res === 'V' ? `GANHAMOS da rua de cima! Domingo que vem a cerveja é minha 🍻` : res === 'D' ? `Nem fala nada sobre ${opp.name}... eu vou dormir 😮‍💨` : 'Empate sofrido. Mas a resenha foi boa!'); }
  if (m.final) finalDone(s, v, m, true);
}

function openFinal(s: GameState, v: VarzeaState) {
  if (v.matches.some((m) => m.final)) return;
  const t = vzTable(v);
  v.matches.push({ id: `vz${v.season}-final`, round: LAST_ROUND, home: t[0].id, away: t[1].id, at: cupStart(v.season) + (LAST_ROUND - 1) * 7 * DAY, played: false, hg: 0, ag: 0, final: true });
  const involved = t[0].id === v.mine || t[1].id === v.mine;
  notify(s, 'Final da Copa da Várzea! 🏆', involved ? `${teamOf(v, v.mine).name} está na decisão. Bora pro campo!` : `${teamOf(v, t[0].id).name} x ${teamOf(v, t[1].id).name} na final. Seu time ficou de fora, mas dá para ir assistir.`, 'social');
}

function finalDone(s: GameState, v: VarzeaState, m: VzMatch, mine: boolean) {
  const champ = m.hg > m.ag ? m.home : m.away;
  const t = vzTable(v);
  const myPos = t.findIndex((r) => r.id === v.mine) + 1;
  const myPts = t.find((r) => r.id === v.mine)?.pts ?? 0;
  v.history.unshift({ season: v.season, champion: teamOf(v, champ).name, myPos: champ === v.mine ? 1 : myPos, myPts });
  if (v.history.length > 10) v.history.length = 10;
  if (champ === v.mine) {
    v.titles.push(`Copa da Várzea ${v.season}`);
    unlock(s, 'varzea-campeao');
    v.rep = clamp(v.rep + 15);
    s.needs.happiness = clamp(s.needs.happiness + 12);
    ensurePhone(s);
    if (m.attended) addMoment(s, 'social', `Campeão da várzea! ${teamOf(v, v.mine).name}`, 'Campinho do bairro', '🏆', clubHue(s), 1.4);
    recordMemory(s, { key: `varzea-titulo-${v.season}`, category: 'vida', title: `Campeão da Copa da Várzea ${v.season}`, desc: `O ${teamOf(v, v.mine).name} levantou a taça de latão e o bairro inteiro saiu para a rua. Você estava (ou queria estar) lá.`, place: 'Campinho do bairro', art: '🏆', hue: clubHue(s), details: [{ label: 'Final', value: `${teamOf(v, m.home).name} ${m.hg} x ${m.ag} ${teamOf(v, m.away).name}` }] });
    notify(s, 'É CAMPEÃO DA VÁRZEA! 🏆', `${teamOf(v, v.mine).name} ganhou a Copa da Várzea ${v.season}. A rua ficou de cabeça para baixo.`, 'sucesso');
  } else {
    notify(s, `Fim da Copa da Várzea ${v.season}`, `${teamOf(v, champ).name} é o campeão. ${mine ? 'Ano que vem tem revanche.' : ''}`, 'social');
  }
  vlog(v, s.now, champ === v.mine ? '🏆' : '🏁', `Final: ${teamOf(v, champ).name} campeão`);
}

/** A cada passo do relógio: chega a hora do jogo (marcar presença cumprida) e o apito final. */
export function varzeaStep(s: GameState, t0: number, t1: number) {
  const v = s.varzea;
  if (!v) return;
  for (const m of v.matches) {
    if (m.played) continue;
    if (m.going && !m.attended && !m.missed && m.at > t0 && m.at <= t1) tryAttend(s, v, m);
    if (m.at + 150 * MIN <= t1) settle(s, v, m);
  }
  // rodada 5 fechada: a final abre
  if (!v.matches.some((m) => m.final) && v.matches.filter((x) => x.round === 5).every((x) => x.played)) openFinal(s, v);
}

export function varzeaDaily(s: GameState) {
  const v = ensureVarzea(s);
  const next = nextMatch(s, v);
  if (next && !next.going && next.at - s.now > 0 && next.at - s.now < 2 * DAY && !v.reminded.includes(next.id)) {
    v.reminded.push(next.id);
    if (v.reminded.length > 20) v.reminded.shift();
    const opp = teamOf(v, next.home === v.mine ? next.away : next.home);
    notify(s, 'Tem várzea no fim de semana ⚽', `${teamOf(v, v.mine).name} x ${opp.name}, ${fmtDate(next.at)} às ${fmtTime(next.at)}. Dá para marcar presença.`, 'social');
  }
}
