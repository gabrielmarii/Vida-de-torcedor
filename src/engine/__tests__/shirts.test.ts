import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { buyShirt, mySize, nowYear, shirtCost, shirtSummary, shirtsMonthly, shirtsOf, wearShirt } from '../shirts';
import { rarityOf, shirtPrice, shirtTeams } from '../../data/shirts';
import { shopPrice } from '../socio';
import { HOUR } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const mk = () => { const s = createGame(input); s.pendingEvents = []; s.finance.balance = 100000; return s; };

describe('camisaria', () => {
  it('catálogo tem clubes e seleções, preços positivos', () => {
    const t = shirtTeams();
    expect(t.some((x) => x.id === 'sel-brasil')).toBe(true);
    expect(t.some((x) => x.id === 'sel-bra-fem')).toBe(true);
    for (const x of t) expect(shirtPrice(x.id, 2000, 'retro', 2027)).toBeGreaterThan(0);
  });
  it('compra titular, entra no inventário, cobra e vira memória', () => {
    const s = mk();
    const y = nowYear(s);
    const b = s.finance.balance;
    expect(buyShirt(s, 'corinthians', y, 'titular', 'M', { type: 'saldo' }).ok).toBe(true);
    expect(s.finance.balance).toBeLessThan(b);
    expect(shirtsOf(s)).toHaveLength(1);
    expect(s.memories?.some((m) => m.key === 'primeira-camisa')).toBe(true);
    expect(shirtCost(s, 'corinthians', y, 'titular')).toBeLessThanOrEqual(shopPrice(s, 399, true) * 1.2);
  });
  it('retrô raro e autografada são únicos; temporada errada falha', () => {
    const s = mk();
    const y = nowYear(s);
    let season = 1960;
    while (rarityOf('santos', season, 'retro') === 'comum') season++;
    expect(buyShirt(s, 'santos', season, 'retro', 'G', { type: 'saldo' }).ok).toBe(true);
    expect(buyShirt(s, 'santos', season, 'retro', 'G', { type: 'saldo' }).ok).toBe(false);
    expect(buyShirt(s, 'corinthians', y, 'autografada', 'G', { type: 'saldo' }).ok).toBe(true);
    expect(shirtsOf(s).find((i) => i.shirt.kind === 'autografada')!.shirt.signedBy).toBeTruthy();
    expect(buyShirt(s, 'corinthians', y, 'autografada', 'G', { type: 'saldo' }).ok).toBe(false);
    expect(buyShirt(s, 'corinthians', y - 5, 'titular', 'M', { type: 'saldo' }).ok).toBe(false);
    expect(buyShirt(s, 'sel-brasil', y, 'autografada', 'M', { type: 'saldo' }).ok).toBe(false);
    expect(shirtSummary(s).rare).toBeGreaterThanOrEqual(2);
  });
  it('vestir: tamanho certo gasta estado; errado não rende; recarga de 12h; valorização mensal', () => {
    const s = mk();
    const y = nowYear(s);
    const right = mySize(s);
    const wrong = right === 'P' ? 'GG' : 'P';
    buyShirt(s, 'sel-brasil', y, 'titular', right, { type: 'saldo' });
    buyShirt(s, 'sel-franca', y, 'titular', wrong, { type: 'saldo' });
    const [a, b] = shirtsOf(s);
    expect(wearShirt(s, a.id).ok).toBe(true);
    expect(a.shirt.condition).toBeLessThan(100);
    expect(wearShirt(s, a.id).ok).toBe(false);
    s.now += 13 * HOUR;
    expect(wearShirt(s, a.id).ok).toBe(true);
    wearShirt(s, b.id);
    expect(b.shirt.condition).toBe(100);
    let season = 1960;
    while (rarityOf('flamengo', season, 'retro') !== 'rara' && season < 2020) season++;
    buyShirt(s, 'flamengo', season, 'retro', right, { type: 'saldo' });
    const r = shirtsOf(s).find((i) => i.shirt.teamId === 'flamengo')!;
    const v = r.value;
    shirtsMonthly(s);
    expect(r.value).toBeGreaterThan(v);
  });
  it('sem saldo não compra', () => {
    const s = mk();
    s.finance.balance = 10;
    expect(buyShirt(s, 'corinthians', nowYear(s), 'titular', 'M', { type: 'saldo' }).ok).toBe(false);
    expect(shirtsOf(s)).toHaveLength(0);
  });
});
