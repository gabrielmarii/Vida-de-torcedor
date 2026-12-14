import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { makePerson } from '../social';
import { ensureLife } from '../life';
import { buyShirt, shirtsOf, shirtWorth } from '../shirts';
import { kidMatchReaction } from '../miniFan';
import { checkPrint } from '../../data/shirts';
import { DAY } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const mk = () => { const s = createGame(input); s.pendingEvents = []; s.finance.balance = 100000; return s; };
const year = (s: ReturnType<typeof mk>) => new Date(s.now).getUTCFullYear();

describe('camisa personalizada', () => {
  it('valida nome e número', () => {
    expect(checkPrint('A', 10).error).toBeTruthy();
    expect(checkPrint('Gabriel', 100).error).toBeTruthy();
    expect(checkPrint('Gabriel', 9).error).toBeUndefined();
    expect(checkPrint('x1y', 9).error).toBeTruthy();
  });
  it('compra para mim com taxa e vira item personalizado', () => {
    const s = mk();
    const plain = mk();
    buyShirt(plain, 'corinthians', year(plain), 'titular', 'M', { type: 'saldo' });
    const r = buyShirt(s, 'corinthians', year(s), 'titular', 'M', { type: 'saldo' }, { print: { name: 'gabriel', number: 9 } });
    expect(r.ok).toBe(true);
    const it = shirtsOf(s)[0];
    expect(it.shirt.printName).toBe('GABRIEL');
    expect(it.shirt.printNumber).toBe(9);
    expect(plain.finance.balance - s.finance.balance).toBeCloseTo(90, 0);
    expect(shirtWorth(it)).toBeLessThan(it.value);
  });
  it('não personaliza retrô e rejeita nome inválido', () => {
    const s = mk();
    expect(buyShirt(s, 'corinthians', 1990, 'retro', 'M', { type: 'saldo' }, { print: { name: 'Zé', number: 9 } }).ok).toBe(false);
    expect(buyShirt(s, 'corinthians', year(s), 'titular', 'M', { type: 'saldo' }, { print: { name: '', number: 9 } }).ok).toBe(false);
    expect(shirtsOf(s)).toHaveLength(0);
  });
});

describe('torcedor mirim', () => {
  it('presentear filho: não entra no inventário, puxa lealdade e vira momento', () => {
    const s = mk();
    const kid = makePerson(s, 'filho', { birth: s.now - 4 * 365 * DAY, clubId: 'corinthians' });
    s.people.push(kid);
    const k = ensureLife(s).kids[kid.id];
    const l0 = k.loyalty;
    const b = s.finance.balance;
    const r = buyShirt(s, 'corinthians', year(s), 'titular', 'M', { type: 'saldo' }, { print: { name: 'Théo', number: 7 }, forId: kid.id });
    expect(r.ok).toBe(true);
    expect(s.finance.balance).toBeLessThan(b);
    expect(shirtsOf(s)).toHaveLength(0);
    expect(k.shirt?.number).toBe(7);
    expect(k.loyalty).toBeGreaterThan(l0);
    expect(k.moments?.length).toBe(1);
  });
  it('reage uma vez por jogo; vitória no estádio com camisa marca a estreia', () => {
    const s = mk();
    const kid = makePerson(s, 'filho', { birth: s.now - 5 * 365 * DAY, clubId: 'corinthians' });
    s.people.push(kid);
    const k = ensureLife(s).kids[kid.id];
    k.shirt = { name: 'THEO', number: 7, teamId: 'corinthians', at: s.now };
    k.games = 1;
    const e = { fixtureId: 'x', how: 'estadio' as const, t: s.now - 3600_000, result: 'V' as const };
    const l0 = k.loyalty;
    kidMatchReaction(s, kid, k, e, true);
    kidMatchReaction(s, kid, k, e, true);
    expect(k.moments).toHaveLength(1);
    expect(k.loyalty).toBeGreaterThan(l0);
    expect(s.memories?.some((m) => m.key === `primeiro-jogo-vitoria:${kid.id}`)).toBe(true);
  });
  it('derrota no estádio não derruba o apego do filho', () => {
    const s = mk();
    const kid = makePerson(s, 'filho', { birth: s.now - 5 * 365 * DAY, clubId: 'corinthians' });
    s.people.push(kid);
    const k = ensureLife(s).kids[kid.id];
    const a0 = kid.affinity;
    kidMatchReaction(s, kid, k, { fixtureId: 'y', how: 'tv', t: s.now, result: 'D' }, false);
    expect(kid.affinity).toBeGreaterThanOrEqual(a0);
    expect(k.moments![0].text).toMatch(/chorou/);
  });
});
