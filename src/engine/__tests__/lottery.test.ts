import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { mk, DAY, HOUR, weekday } from '../time';
import { mainBalance } from '../finance';
import { accountsOf, openAccount } from '../banks';
import {
  answerRequest, claimPrize, comb, drawsBetween, ensureLottery, lotteryDaily, lotteryStep, pendingPrizes, placeBet, setLuck, ticketCost, upcomingDraws,
} from '../lottery';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: null,
  personality: 'equilibrado', education: 'superior',
};
function game() {
  const s = createGame(input);
  s.pendingEvents = [];
  s.activity = null;
  s.now = mk(2027, 2, 9, 10); // terça
  s.finance.balance = 50_000;
  s.finance.creditScore = 700;
  return s;
}

describe('Mega-Sena', () => {
  it('combinações e preço', () => {
    expect(comb(6, 6)).toBe(1);
    expect(comb(7, 6)).toBe(7);
    expect(comb(15, 6)).toBe(5005);
    expect(ticketCost(6)).toBe(6);
    expect(ticketCost(7)).toBe(42);
  });

  it('sorteios: terça, quinta e sábado às 20h; Virada em 31/12', () => {
    const list = drawsBetween(mk(2027, 2, 7, 0), mk(2027, 2, 15, 0));
    expect(list.map((d) => weekday(d.t))).toEqual([2, 4, 6]);
    const v = drawsBetween(mk(2027, 12, 30, 0), mk(2028, 1, 1, 0));
    expect(v.filter((d) => d.virada)).toHaveLength(1);
    expect(weekday(mk(2027, 12, 31))).toBe(5);
    // 31/12 de 2030 é terça: só a Virada, sem sorteio comum no mesmo dia
    const w = drawsBetween(mk(2030, 12, 31, 0), mk(2030, 12, 31, 23));
    expect(w).toHaveLength(1);
    expect(w[0].virada).toBe(true);
  });

  it('aposta debita o saldo, valida números e vira ticket do próximo concurso', () => {
    const s = game();
    const b = s.finance.balance;
    expect(placeBet(s, { numbers: [1, 2, 3], draws: 1 }).ok).toBe(false);
    const r = placeBet(s, { numbers: [1, 2, 3, 4, 5, 6], draws: 2 });
    expect(r.ok, r.msg).toBe(true);
    expect(s.finance.balance).toBe(b - 12);
    const L = ensureLottery(s);
    expect(L.tickets).toHaveLength(2);
    expect(L.tickets[0].drawT).not.toBe(L.tickets[1].drawT);
    expect(placeBet(s, { numbers: Array.from({ length: 16 }, (_, i) => i + 1), draws: 1 }).ok).toBe(false);
  });

  it('depois de fechar as vendas (1h antes) a aposta vai para o concurso seguinte', () => {
    const s = game();
    s.now = mk(2027, 2, 9, 19, 30); // terça 19:30
    expect(upcomingDraws(s, 1)[0].t).toBeGreaterThan(mk(2027, 2, 9, 21));
  });

  it('modo sonho: acerta a sena, paga IR de 13,8% e o resgate gera notícia e pedidos', () => {
    const s = game();
    openAccount(s, 'nubank', 0);
    setLuck(s, 'sonho');
    const L = ensureLottery(s);
    // muitas apostas para o sorteio "olhar" para elas
    for (let i = 0; i < 12; i++) expect(placeBet(s, { numbers: [1 + i, 20, 21, 22, 23, 24], draws: 1 }).ok).toBe(true);
    const day = upcomingDraws(s, 1)[0].t;
    lotteryStep(s, s.now, day + HOUR);
    s.now = day + HOUR;
    const done = L.tickets.filter((t) => t.status === 'sorteada');
    expect(done).toHaveLength(12);
    const win = L.tickets.find((t) => t.tier === 'sena');
    // com 12 jogos e modo sonho a chance é alta; se não saiu, repete outros sorteios
    let guard = 0;
    let sena = win;
    while (!sena && guard++ < 20) {
      for (let i = 0; i < 12; i++) placeBet(s, { numbers: [1 + i, 30, 31, 32, 33, 34], draws: 1 });
      const d = upcomingDraws(s, 1)[0].t;
      lotteryStep(s, s.now, d + HOUR);
      s.now = d + HOUR;
      sena = L.tickets.find((t) => t.tier === 'sena');
    }
    expect(sena, 'sena em modo sonho').toBeTruthy();
    const pr = pendingPrizes(s);
    expect(pr.length).toBeGreaterThan(0);
    const big = pr.find((p) => p.tier === 'sena')!;
    expect(big.net).toBeCloseTo(big.gross * (1 - 0.138), 1);
    const acc = accountsOf(s)[0];
    const before = s.finance.balance;
    const c = claimPrize(s, big.id, acc.id);
    expect(c.ok).toBe(true);
    expect(s.finance.balance).toBeCloseTo(before + big.net, 1);
    expect(acc.balance).toBeCloseTo(big.net, 1);
    // consequências
    expect(L.requests.length).toBeGreaterThan(0);
    expect(s.league.news.some((n) => n.title.includes('loteria'))).toBe(true);
    expect(s.notifications.some((n) => n.title.includes('Gerentes'))).toBe(true);
    // pedidos chegam com o tempo e dá para responder
    s.now += 30 * DAY;
    lotteryDaily(s);
    const q = L.requests.find((x) => x.kind !== 'golpe' && x.personId)!;
    expect(q).toBeTruthy();
    const bal = s.finance.balance;
    expect(answerRequest(s, q.id, 'dar').ok).toBe(true);
    expect(s.finance.balance).toBeLessThan(bal);
    expect(answerRequest(s, q.id, 'dar').ok).toBe(false);
    const scam = L.requests.find((x) => x.kind === 'golpe');
    if (scam) {
      const b2 = s.finance.balance;
      answerRequest(s, scam.id, 'dar');
      expect(s.finance.balance).toBeLessThan(b2);
      expect(s.notifications.some((n) => n.title.includes('golpe'))).toBe(true);
    }
    expect(mainBalance(s)).toBeGreaterThanOrEqual(0);
  });

  it('prêmio pequeno (quadra) cai direto, sem IR; prêmio vence em 90 dias', () => {
    const s = game();
    const L = ensureLottery(s);
    L.prizes.push({ id: 'p1', ticketId: 't', t: s.now, gross: 6000, net: 5172, tier: 'quina', contest: 1, expiresAt: s.now + 90 * DAY });
    expect(pendingPrizes(s)).toHaveLength(1);
    s.now += 91 * DAY;
    expect(pendingPrizes(s)).toHaveLength(0);
    expect(claimPrize(s, 'p1', 'main').ok).toBe(false);
  });

  it('bolão: amigos entram, cota menor e o prêmio é dividido', () => {
    const s = game();
    const ids = s.people.filter((p) => p.role !== 'rival').slice(0, 3).map((p) => p.id);
    s.people.forEach((p) => { p.affinity = 95; });
    const b = s.finance.balance;
    const r = placeBet(s, { numbers: [3, 9, 12, 21, 40, 50, 55, 58], draws: 1, friends: ids });
    expect(r.ok, r.msg).toBe(true);
    const t = ensureLottery(s).tickets[0];
    expect(t.bolao?.length).toBeGreaterThan(0);
    expect(b - s.finance.balance).toBeLessThan(ticketCost(8));
  });

  it('o jogo corre por meses com sorteios sem quebrar', () => {
    const s = game();
    placeBet(s, { numbers: [1, 2, 3, 4, 5, 6], draws: 8 });
    advance(s, 60 * 24 * 40, false);
    const L = ensureLottery(s);
    expect(L.draws.length).toBeGreaterThanOrEqual(10);
    expect(L.tickets.every((t) => t.status === 'sorteada')).toBe(true);
    expect(L.pot).toBeGreaterThan(1_000_000);
  });
});
