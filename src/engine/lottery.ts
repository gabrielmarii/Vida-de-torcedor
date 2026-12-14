// Mega-Sena (e Mega da Virada): apostas, sorteios às terças, quintas e sábados,
// prêmios com imposto, bolão com amigos e as consequências de ganhar muito:
// notícia, pedidos de dinheiro (família, amigos, golpistas, torcida), pressão
// e gerentes de banco. Valores simulados; nada de integração real.
import { clubById } from '../data/clubs';
import { addNews } from './league';
import { bondGain, isFriendly } from './friends';
import { charge, earn, cardHolders } from './finance';
import { transferMoney } from './banks';
import { chatForPerson, ensurePhone, pushMsg } from './phone';
import { isFamily, shortName } from './people';
import { DAY, HOUR, dateParts, fmtDate, startOfDay, weekday } from './time';
import type { GameState } from './types';
import { R, brl, clamp, notify, uid } from './util';

export const TICKET_PRICE = 6;
export const MIN_PICKS = 6;
export const MAX_PICKS = 15;
/** Prêmios acima disso pagam 13,8% de IR na fonte. */
export const IR_FREE_LIMIT = 2259.2;
export const IR_RATE = 0.138;
export const CLAIM_DAYS = 90;
const DRAW_HOUR = 20;
const BASE_POT = [3_000_000, 4_500_000, 6_000_000, 8_000_000];

export type Luck = 'real' | 'sonho';
export type TicketStatus = 'aberta' | 'sorteada';
export type Tier = 'sena' | 'quina' | 'quadra';

export interface LotteryTicket {
  id: string;
  /** hora do sorteio (identifica o concurso) */
  drawT: number;
  virada: boolean;
  numbers: number[];
  /** quanto VOCÊ pagou */
  cost: number;
  /** amigos que entraram no bolão (e a sua cota = 1 + eles) */
  bolao?: string[];
  status: TicketStatus;
  hits?: number;
  tier?: Tier | null;
  /** seu prêmio bruto (já dividido no bolão) */
  prize?: number;
  /** quantas apostas simples (combinações) essa cartela tem */
  combos: number;
}

export interface LotteryDraw {
  contest: number;
  t: number;
  virada: boolean;
  numbers: number[];
  pot: number;
  /** alguém (outro apostador) levou a sena */
  others: number;
  youWon?: boolean;
}

export interface LotteryPrize {
  id: string;
  ticketId: string;
  t: number;
  gross: number;
  net: number;
  tier: Tier;
  contest: number;
  expiresAt: number;
  claimed?: boolean;
}

export type RequestKind = 'familia' | 'amigo' | 'golpe' | 'torcida' | 'conhecido';
export interface MoneyRequest {
  id: string;
  kind: RequestKind;
  personId?: string;
  name: string;
  amount: number;
  text: string;
  /** quando a mensagem chega */
  at: number;
  delivered?: boolean;
  status: 'pendente' | 'atendido' | 'recusado';
  result?: string;
}

export interface LotteryState {
  contest: number;
  /** prêmio acumulado estimado da sena do próximo sorteio comum */
  pot: number;
  luck: Luck;
  draws: LotteryDraw[];
  tickets: LotteryTicket[];
  prizes: LotteryPrize[];
  requests: MoneyRequest[];
  spent: number;
  won: number;
  /** quando foi o maior prêmio resgatado (para as consequências) */
  windfallAt?: number;
  windfall?: number;
  /** último sorteio processado */
  lastDrawT: number;
}

export function ensureLottery(s: GameState): LotteryState {
  if (!s.lottery) s.lottery = { contest: 2910, pot: BASE_POT[1], luck: 'real', draws: [], tickets: [], prizes: [], requests: [], spent: 0, won: 0, lastDrawT: s.now };
  const L = s.lottery;
  L.draws ??= []; L.tickets ??= []; L.prizes ??= []; L.requests ??= [];
  return L;
}

// ---------- Combinatória e calendário ----------

export function comb(n: number, k: number) {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}
export const ticketCost = (picks: number) => comb(picks, 6) * TICKET_PRICE;

export function viradaPot(year: number) { return 600_000_000 + (year % 10) * 9_000_000; }

/** Sorteios entre `from` (exclusive) e `to`: terça, quinta e sábado; 31/12 é a Mega da Virada. */
export function drawsBetween(from: number, to: number): { t: number; virada: boolean }[] {
  const out: { t: number; virada: boolean }[] = [];
  for (let day = startOfDay(from); day <= to; day += DAY) {
    const { m, d } = dateParts(day);
    const virada = m === 12 && d === 31;
    const wd = weekday(day);
    if (!virada && ![2, 4, 6].includes(wd)) continue;
    const t = day + (virada ? 22 : DRAW_HOUR) * HOUR;
    if (t > from && t <= to) out.push({ t, virada });
  }
  return out;
}

/** Próximos concursos que ainda aceitam aposta (vendas fecham 1h antes). */
export function upcomingDraws(s: GameState, count = 6): { t: number; virada: boolean; pot: number }[] {
  const L = ensureLottery(s);
  const out: { t: number; virada: boolean; pot: number }[] = [];
  const list = drawsBetween(s.now + HOUR, s.now + 40 * DAY);
  for (const d of list) {
    if (d.t - HOUR < s.now) continue;
    out.push({ ...d, pot: d.virada ? viradaPot(dateParts(d.t).y) : L.pot });
    if (out.length >= count) break;
  }
  return out;
}

// ---------- Apostar ----------

export interface BetOpts {
  numbers: number[];
  /** quantos concursos seguidos (teimosinha) */
  draws: number;
  /** amigos convidados para o bolão */
  friends?: string[];
}

export interface Res { ok: boolean; msg: string }
const fail = (msg: string): Res => ({ ok: false, msg });

export function surpresinha(s: GameState, picks = 6): number[] {
  const r = R(s);
  const pool = Array.from({ length: 60 }, (_, i) => i + 1);
  const out: number[] = [];
  while (out.length < picks) out.push(pool.splice(r.int(0, pool.length - 1), 1)[0]);
  return out.sort((a, b) => a - b);
}

/** Convida os amigos para o bolão; cada um decide pelo bolso e pela amizade. */
function bolaoCrew(s: GameState, ids: string[], perShare: number): { yes: string[]; no: string[] } {
  const r = R(s);
  const yes: string[] = [];
  const no: string[] = [];
  for (const id of ids) {
    const p = s.people.find((x) => x.id === id);
    if (!p) continue;
    const chance = clamp(0.35 + p.affinity / 160 + (perShare < 40 ? 0.2 : 0) + (isFamily(p) ? 0.1 : 0), 0.1, 0.95);
    if (r.chance(chance)) yes.push(id); else no.push(id);
  }
  return { yes, no };
}

export function placeBet(s: GameState, o: BetOpts): Res {
  const L = ensureLottery(s);
  const nums = [...new Set(o.numbers)].filter((n) => n >= 1 && n <= 60).sort((a, b) => a - b);
  if (nums.length < MIN_PICKS) return fail(`Escolha pelo menos ${MIN_PICKS} números.`);
  if (nums.length > MAX_PICKS) return fail(`No máximo ${MAX_PICKS} números por aposta.`);
  const slots = upcomingDraws(s, 12);
  const n = clamp(Math.round(o.draws), 1, 8);
  const chosen = slots.slice(0, n);
  if (!chosen.length) return fail('Sem concurso aberto agora.');
  const total = ticketCost(nums.length);
  let crew: string[] = [];
  let share = total;
  let msgExtra = '';
  if (o.friends?.length) {
    const guess = (total * 1.1) / (o.friends.length + 1);
    const c = bolaoCrew(s, o.friends, guess);
    crew = c.yes;
    for (const id of c.no) {
      const p = s.people.find((x) => x.id === id);
      if (p) pushMsg(s, chatForPerson(s, id), id, R(s).pick(['Dessa vez tô sem grana pro bolão 😅', 'Passo, mas me avisa se ganhar! 😂', 'Não confio em sorte, mas boa! 🍀']));
    }
    if (!crew.length) return fail('Ninguém topou o bolão desta vez. Tente com amigos mais próximos ou menos números.');
    share = Math.round(((total * 1.1) / (crew.length + 1)) * 100) / 100; // 10% de taxa do bolão
    msgExtra = ` Bolão com ${crew.map((i) => shortName(s.people.find((p) => p.id === i))).join(', ')}: sua cota é ${brl(share, true)}.`;
    for (const id of crew) {
      const p = s.people.find((x) => x.id === id);
      if (p) { pushMsg(s, chatForPerson(s, id), id, R(s).pick(['Fechou! Mando o Pix da cota agora 🍀', 'Topo! Se ganhar, vamos de viagem 😎']));
        if (isFriendly(p)) bondGain(s, p, 0.8); p.lastContact = s.now; }
    }
  }
  const pay = Math.round(share * chosen.length * 100) / 100;
  const res = charge(s, pay, 'loteria', `Mega-Sena: ${nums.length} números${chosen.length > 1 ? `, ${chosen.length} concursos` : ''}${crew.length ? ' (bolão)' : ''}`);
  if (!res.ok) return fail(res.error ?? 'Saldo insuficiente.');
  for (const d of chosen) {
    L.tickets.unshift({ id: uid(s, 'lt'), drawT: d.t, virada: d.virada, numbers: nums, cost: share, ...(crew.length ? { bolao: crew } : {}), status: 'aberta', combos: comb(nums.length, 6) });
  }
  if (L.tickets.length > 120) L.tickets.length = 120;
  L.spent += pay;
  return { ok: true, msg: `Aposta feita (${brl(pay, true)}): ${nums.join('-')}. Sorteio ${fmtDate(chosen[0].t)}.${msgExtra}` };
}

// ---------- Sorteio ----------

function drawNumbers(s: GameState, open: LotteryTicket[]): number[] {
  const r = R(s);
  if (ensureLottery(s).luck === 'sonho' && open.length && r.chance(Math.min(0.6, 0.05 * open.length))) {
    const t = r.pick(open);
    const pool = [...t.numbers];
    const six: number[] = [];
    while (six.length < 6) six.push(pool.splice(r.int(0, pool.length - 1), 1)[0]);
    return six.sort((a, b) => a - b);
  }
  return surpresinha(s, 6);
}

function runDraw(s: GameState, T: number, virada: boolean) {
  const lot = ensureLottery(s);
  const r = R(s);
  const open = lot.tickets.filter((t) => t.drawT === T && t.status === 'aberta');
  const numbers = drawNumbers(s, open);
  lot.contest += 1;
  const year = dateParts(T).y;
  const pot = virada ? viradaPot(year) : lot.pot;
  const quina = Math.round(clamp(pot * 0.008, 35_000, 140_000) / 100) * 100 + r.int(0, 20) * 100;
  const quadra = 900 + r.int(0, 9) * 50;
  // outros apostadores levam a sena?
  let others = virada ? r.int(0, 2) : r.chance(0.17) ? 1 : 0;
  let youWon = false;
  const results: { t: LotteryTicket; prize: number; tier: Tier | null; hits: number }[] = [];
  for (const t of open) {
    const hits = t.numbers.filter((n) => numbers.includes(n)).length;
    const sena = comb(hits, 6);
    const nPick = t.numbers.length;
    const qn = comb(hits, 5) * comb(nPick - hits, 1);
    const qd = comb(hits, 4) * comb(nPick - hits, 2);
    results.push({ t, prize: 0, tier: sena ? 'sena' : qn ? 'quina' : qd ? 'quadra' : null, hits });
  }
  const senaTickets = results.filter((x) => x.tier === 'sena');
  if (senaTickets.length) { youWon = true; if (!virada && others === 0 && r.chance(0.08)) others = 1; }
  const senaWinners = Math.max(1, others + (youWon ? 1 : 0));
  const senaShare = Math.round((pot / senaWinners) * 100) / 100;
  for (const x of results) {
    const nPick = x.t.numbers.length;
    const sena = comb(x.hits, 6);
    const qn = comb(x.hits, 5) * comb(nPick - x.hits, 1);
    const qd = comb(x.hits, 4) * comb(nPick - x.hits, 2);
    const total = sena * senaShare + qn * quina + qd * quadra;
    const shares = 1 + (x.t.bolao?.length ?? 0);
    x.prize = Math.round((total / shares) * 100) / 100;
    x.t.status = 'sorteada';
    x.t.hits = x.hits;
    x.t.tier = x.tier;
    x.t.prize = x.prize;
  }
  for (const t of open) if (t.status === 'aberta') { t.status = 'sorteada'; t.hits = t.numbers.filter((n) => numbers.includes(n)).length; t.tier = null; t.prize = 0; }
  // acumulou ou saiu?
  if (!virada) {
    if (youWon || others > 0) lot.pot = BASE_POT[r.int(0, BASE_POT.length - 1)];
    else lot.pot = Math.round(lot.pot * 1.1 + r.int(900, 2400) * 1000 - 0);
  }
  const rec: LotteryDraw = { contest: lot.contest, t: T, virada, numbers, pot, others, ...(youWon ? { youWon } : {}) };
  lot.draws.unshift(rec);
  if (lot.draws.length > 24) lot.draws.length = 24;
  lot.lastDrawT = T;

  const label = virada ? 'Mega da Virada' : `Mega-Sena ${lot.contest}`;
  const winners = results.filter((x) => x.prize > 0).sort((a, b) => b.prize - a.prize);
  if (winners.length) {
    let gross = 0;
    for (const w of winners) {
      const net = w.prize > IR_FREE_LIMIT ? Math.round(w.prize * (1 - IR_RATE) * 100) / 100 : w.prize;
      lot.prizes.unshift({ id: uid(s, 'lp'), ticketId: w.t.id, t: T, gross: w.prize, net, tier: w.tier!, contest: lot.contest, expiresAt: T + CLAIM_DAYS * DAY });
      gross += w.prize;
    }
    const top = winners[0];
    const big = top.tier === 'sena';
    notify(s, big ? `🍀 VOCÊ GANHOU NA ${label.toUpperCase()}!` : `Prêmio na ${label} 🎉`, `${top.hits} acertos: ${brl(gross, true)} brutos. Resgate em Finanças › Mega-Sena (prazo de ${CLAIM_DAYS} dias).`, 'dinheiro');
    if (!big && gross <= IR_FREE_LIMIT) autoClaimSmall(s);
  } else if (open.length) {
    const best = Math.max(...open.map((t) => t.hits ?? 0));
    notify(s, `${label}: sem prêmio`, `Sorteados ${numbers.join('-')}. Seu melhor jogo fez ${best} acerto(s).${best >= 3 ? ' Faltou pouco!' : ''}`, 'info');
  }
  for (const w of winners) {
    for (const id of w.t.bolao ?? []) {
      const p = s.people.find((x) => x.id === id);
      if (p) { p.affinity = clamp(p.affinity + 4); pushMsg(s, chatForPerson(s, id), id, `Ganhamos no bolão!!! 🎉🎉 Minha cota vem aí, valeu por lembrar de mim!`); }
    }
  }
  if (youWon) addNews(s, null, `${label}: aposta premiada!`, `Sena sorteada (${numbers.join('-')}). Cada ganhador leva ${brl(senaShare)} brutos.`, 'geral');
}

/** Prêmios pequenos (até o limite do IR) caem direto na conta. */
function autoClaimSmall(s: GameState) {
  const lot = ensureLottery(s);
  for (const p of lot.prizes) if (!p.claimed && p.gross <= IR_FREE_LIMIT && p.tier !== 'sena') claimPrize(s, p.id, 'main', true);
}

// ---------- Resgate e consequências ----------

export function pendingPrizes(s: GameState) { return ensureLottery(s).prizes.filter((p) => !p.claimed && p.expiresAt > s.now); }

export function claimPrize(s: GameState, id: string, toAccount: string, quiet = false): Res {
  const lot = ensureLottery(s);
  const p = lot.prizes.find((x) => x.id === id);
  if (!p || p.claimed) return fail('Prêmio indisponível.');
  if (p.expiresAt <= s.now) return fail('Prazo de 90 dias vencido: o prêmio prescreveu.');
  p.claimed = true;
  earn(s, p.net, 'loteria', `Prêmio Mega-Sena (concurso ${p.contest})${p.gross > IR_FREE_LIMIT ? ` — IR retido ${brl(p.gross - p.net, true)}` : ''}`);
  lot.won += p.net;
  if (toAccount !== 'main') transferMoney(s, 'main', toAccount, Math.min(p.net, p.net));
  if (!quiet || p.net >= 30_000) windfall(s, p);
  return { ok: true, msg: `${brl(p.net, true)} na sua conta${p.gross > IR_FREE_LIMIT ? ` (já descontado o IR de ${brl(p.gross - p.net, true)})` : ''}.` };
}

const ASK_FAMILY = ['Filho, vi na TV... será que você consegue me ajudar com uma reforma aqui em casa? 🙏', 'Soube da notícia! Estou com umas contas apertadas, dá pra ajudar a família?', 'Parabéns, orgulho de você! Preciso trocar o carro, pode me dar uma força?'];
const ASK_FRIEND = ['Mano, vi que ganhou na Mega!! Me empresta um dinheiro pra abrir um negócio? Juro que devolvo 😅', 'Irmão, tô devendo no cartão... consegue me ajudar? Te pago quando der 🙏', 'Rico agora, hein! Dá pra bancar uma viagem pra galera? Seria demais! 🏖️'];

/** Chuva de pedidos depois de um prêmio grande: família, amigos, golpistas e a torcida. */
function windfall(s: GameState, p: LotteryPrize) {
  const lot = ensureLottery(s);
  const r = R(s);
  const net = p.net;
  if (net < 30_000) return;
  lot.windfall = Math.max(lot.windfall ?? 0, net);
  lot.windfallAt = s.now;
  const big = net >= 1_000_000;
  const mid = net >= 200_000;
  // notícia e fama
  addNews(s, s.character.clubId, `Torcedor do ${clubShort(s)} fatura ${brl(p.gross)} na loteria`, `Segundo a Caixa, o ganhador é torcedor apaixonado e já virou assunto nas redes.`, 'geral');
  ensurePhone(s);
  s.phone.followers += Math.round(Math.min(5_000, net / (big ? 4000 : 12000)));
  s.fan.reputation = clamp(s.fan.reputation + (big ? 8 : 3));
  s.needs.happiness = clamp(s.needs.happiness + (big ? 30 : 15));
  s.needs.stress = clamp(s.needs.stress + (big ? 12 : 5));
  // bancos ligando: libera pedir aumento de limite em todos os cartões
  for (const h of cardHolders(s)) h.lastLimitAsk = undefined;
  notify(s, 'Gerentes de banco ligando 📞', 'Com o prêmio, os bancos querem você de cliente: peça aumento de limite em Finanças › Bancos.', 'dinheiro');
  // pedidos
  const fam = s.people.filter((x) => isFamily(x) && x.role !== 'filho');
  const fri = s.people.filter((x) => (x.role === 'amigo' || x.role === 'conhecido' || x.role === 'colega') && x.affinity >= 20);
  const nFam = big ? Math.min(4, fam.length) : mid ? Math.min(2, fam.length) : Math.min(1, fam.length);
  const nFri = big ? Math.min(5, fri.length) : mid ? Math.min(3, fri.length) : Math.min(1, fri.length);
  const mkReq = (kind: RequestKind, name: string, amount: number, text: string, personId?: string) => {
    lot.requests.push({ id: uid(s, 'rq'), kind, personId, name, amount: Math.max(200, Math.round(amount / 100) * 100), text, at: s.now + r.int(1, 24) * DAY + r.int(8, 21) * HOUR, status: 'pendente' });
  };
  for (const x of [...fam].sort(() => r.next() - 0.5).slice(0, nFam)) mkReq('familia', shortName(x), net * (0.01 + r.next() * 0.025), r.pick(ASK_FAMILY), x.id);
  for (const x of [...fri].sort(() => r.next() - 0.5).slice(0, nFri)) mkReq(x.role === 'amigo' ? 'amigo' : 'conhecido', shortName(x), net * (0.004 + r.next() * 0.012), r.pick(ASK_FRIEND), x.id);
  for (let i = 0; i < (big ? 2 : mid ? 1 : 0); i++) {
    const who = r.pick(['Gerente de investimentos "Rodrigo"', 'Consultoria Fortuna Garantida', 'Dr. Almeida, advogado do prêmio']);
    mkReq('golpe', who, net * (0.03 + r.next() * 0.04), r.pick([`Olá! Sei do seu prêmio. Invisto seu dinheiro com retorno de 30% ao mês garantido. Entrada de ${brl(net * 0.04)}.`, 'URGENTE: há uma taxa de liberação pendente no seu prêmio. Pague por Pix hoje para evitar bloqueio.', 'Oportunidade única: cripto que só sobe. Só hoje!']));
  }
  if (mid) mkReq('torcida', s.torcida ? 'Sua torcida organizada' : 'Diretoria do clube', net * 0.01, `Um torcedor rico no meio da gente! A torcida está fazendo uma vaquinha para o mosaico da próxima final. Pode colaborar?`);
  notify(s, 'Você virou assunto 📰', `A notícia do prêmio vazou. Prepare-se: vão aparecer pedidos de dinheiro nos próximos dias (Finanças › Mega-Sena).`, 'alerta');
}

const clubShort = (s: GameState) => clubById(s.character.clubId).short;

/** Responde a um pedido: ajudar (valor cheio), ajudar com metade ou recusar. */
export function answerRequest(s: GameState, id: string, mode: 'dar' | 'metade' | 'recusar'): Res {
  const lot = ensureLottery(s);
  const q = lot.requests.find((x) => x.id === id);
  if (!q || q.status !== 'pendente') return fail('Pedido já respondido.');
  const person = q.personId ? s.people.find((x) => x.id === q.personId) : undefined;
  if (mode === 'recusar') {
    q.status = 'recusado';
    if (person) {
      const fam = isFamily(person);
      person.affinity = clamp(person.affinity - (fam ? 12 : 8));
      if (isFriendly(person)) bondGain(s, person, -2, { grudge: 8 });
      pushMsg(s, chatForPerson(s, person.id), person.id, fam ? 'Entendo... achei que a família viesse em primeiro lugar. 😔' : 'Tá bom, cara... esperava mais de você.');
      if (fam) s.needs.happiness = clamp(s.needs.happiness - 4);
    }
    q.result = q.kind === 'golpe' ? 'Você ignorou. Era golpe mesmo.' : 'Você disse não.';
    return { ok: true, msg: q.result };
  }
  const amount = mode === 'metade' ? Math.round(q.amount / 2 / 50) * 50 : q.amount;
  const res = charge(s, amount, q.kind === 'familia' ? 'familia' : 'outros', `Pedido de ${q.name}`);
  if (!res.ok) return fail(res.error ?? 'Saldo insuficiente.');
  q.status = 'atendido';
  if (q.kind === 'golpe') {
    s.needs.stress = clamp(s.needs.stress + 8);
    s.needs.happiness = clamp(s.needs.happiness - 8);
    q.result = `Era golpe! Você perdeu ${brl(amount)}.`;
    notify(s, 'Caiu em golpe 😡', `${q.name} sumiu com ${brl(amount)}. Registre um B.O. e desconfie de pedidos urgentes.`, 'perigo');
    return { ok: true, msg: q.result };
  }
  if (q.kind === 'torcida') {
    s.fan.reputation = clamp(s.fan.reputation + 3);
    q.result = `Você colaborou com ${brl(amount)}. A torcida te aplaudiu.`;
    return { ok: true, msg: q.result };
  }
  if (person) {
    const k = mode === 'metade' ? 0.6 : 1;
    person.affinity = clamp(person.affinity + (q.kind === 'familia' ? 9 : 7) * k);
    if (isFriendly(person)) bondGain(s, person, 2.5 * k, { trust: 2 });
    pushMsg(s, chatForPerson(s, person.id), person.id, mode === 'metade' ? 'Já ajuda muito, valeu demais! 🙏' : 'Nem sei como agradecer!! Deus abençoe 🙏❤️');
    s.needs.happiness = clamp(s.needs.happiness + 3);
  }
  q.result = `Você ajudou com ${brl(amount)}.`;
  return { ok: true, msg: q.result };
}

export function setLuck(s: GameState, luck: Luck): Res {
  ensureLottery(s).luck = luck;
  return { ok: true, msg: luck === 'sonho' ? 'Modo sonho: a sorte te acompanha (chances bem maiores).' : 'Modo realista: 1 chance em 50 milhões por jogo simples.' };
}

// ---------- Ciclo ----------

/** Roda os sorteios do intervalo (chamado a cada passo do relógio). */
export function lotteryStep(s: GameState, t0: number, t1: number) {
  if (!s.lottery) return;
  const lot = ensureLottery(s);
  for (const d of drawsBetween(t0, t1)) if (d.t > lot.lastDrawT) runDraw(s, d.t, d.virada);
}

/** Diário: entrega pedidos de dinheiro e avisa prêmios perto de vencer. */
export function lotteryDaily(s: GameState) {
  if (!s.lottery) return;
  const lot = ensureLottery(s);
  for (const q of lot.requests) {
    if (q.delivered || q.at > s.now) continue;
    q.delivered = true;
    ensurePhone(s);
    const person = q.personId ? s.people.find((x) => x.id === q.personId) : undefined;
    if (person) pushMsg(s, chatForPerson(s, person.id), person.id, `${q.text} (uns ${brl(q.amount)})`);
    notify(s, q.kind === 'golpe' ? `Mensagem estranha: ${q.name}` : `${q.name} pediu ajuda 💸`, `${brl(q.amount)}. Responda em Finanças › Mega-Sena.`, q.kind === 'golpe' ? 'alerta' : 'social');
  }
  for (const p of lot.prizes) {
    if (p.claimed) continue;
    const left = Math.round((p.expiresAt - s.now) / DAY);
    if (left === 10 || left === 2) notify(s, 'Prêmio da Mega-Sena vencendo ⏳', `Faltam ${left} dia(s) para resgatar ${brl(p.net, true)}.`, 'alerta');
  }
}
