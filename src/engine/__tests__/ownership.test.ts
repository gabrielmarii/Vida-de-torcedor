import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { buyStake, clubValue, injectCash, ownershipMonthly, reinforce, sellStake, setTicketLvl, startWorks, stakePrice, signSponsor, listings } from '../ownership';
import { netWorth } from '../finance';
import { BUYABLE } from '../ownership';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const fresh = () => { const s = createGame(input); s.pendingEvents = []; s.finance.balance = 1e9; return s; };

describe('dono de clube', () => {
  it('preços crescem com a força e todos os clubes têm valor', () => {
    const s = fresh();
    const v = listings(s);
    expect(v.length).toBe(BUYABLE.length);
    expect(clubValue(s, 'flamengo')).toBeGreaterThan(clubValue(s, 'santos'));
    expect(clubValue(s, 'santos')).toBeGreaterThan(clubValue(s, 'madureira'));
    expect(stakePrice(s, 'santos', 51)).toBeGreaterThan((clubValue(s, 'santos') * 51) / 100);
  });
  it('compra, controle, decisões e venda', () => {
    const s = fresh();
    expect(buyStake(s, 'santos', 30).ok).toBe(true);
    expect(setTicketLvl(s, 2).ok).toBe(false);
    expect(buyStake(s, 'vasco', 10).ok).toBe(false);
    expect(buyStake(s, 'santos', 21).ok).toBe(true);
    expect(setTicketLvl(s, 2).ok).toBe(true);
    expect(s.achievements['dono-controle']).toBeTruthy();
    expect(injectCash(s, 200_000_000).ok).toBe(true);
    const before = s.league.strength.santos;
    expect(reinforce(s).ok).toBe(true);
    expect(s.league.strength.santos).toBeGreaterThan(before);
    expect(startWorks(s).ok).toBe(true);
    expect(signSponsor(s, 'banco').ok).toBe(true);
    expect(netWorth(s)).toBeGreaterThan(0);
    const bal = s.finance.balance;
    expect(sellStake(s).ok).toBe(true);
    expect(s.ownership).toBeUndefined();
    expect(s.finance.balance).toBeGreaterThan(bal);
  });
  it('sem saldo não compra', () => {
    const s = fresh(); s.finance.balance = 1000;
    expect(buyStake(s, 'flamengo', 10).ok).toBe(false);
  });
  it('um ano de economia: caixa e dividendos sensatos, sem NaN', () => {
    const s = fresh();
    buyStake(s, 'corinthians', 100);
    const v = clubValue(s, 'corinthians');
    for (let i = 0; i < 400; i++) { advance(s, 24 * 60, false); s.pendingEvents = []; s.finance.balance = 1e9; }
    const o = s.ownership!;
    expect(Number.isFinite(o.cash)).toBe(true);
    expect(o.reports.length).toBeGreaterThanOrEqual(10);
    const net = o.reports.reduce((a, r) => a + r.net, 0);
    console.log('valor', v, 'net/12m', net, 'div', o.divTotal, 'mood', o.mood, 'cash', o.cash);
    expect(Math.abs(net)).toBeLessThan(v * 0.5);
  }, 60_000);
  it('fechamento mensal manual roda', () => {
    const s = fresh(); buyStake(s, 'santos', 60); ownershipMonthly(s);
    expect(s.ownership!.lastMonth).toBeTruthy();
  });
});
