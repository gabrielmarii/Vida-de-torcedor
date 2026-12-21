import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { DAY } from '../time';
import { canPickFlag, chantBoost, chantReadyIn, pickFlag, singChant, standBonus } from '../stand';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
function setup() {
  const s = createGame(input);
  s.pendingEvents = [];
  s.finance.balance = 50000;
  const f = s.league.fixtures.filter((x) => !x.played && x.home === 'corinthians' && x.kickoff > s.now + 3 * DAY)[0];
  s.tickets.push({ id: 't1', fixtureId: f.id, sector: 'arquibancada', qty: 1, companions: [], price: 50, boughtAt: s.now, urbanMode: 'metro', status: 'valido' } as never);
  return { s, f };
}

describe('torcida no estádio', () => {
  it('escolhe bandeirão uma vez e cobra', () => {
    const { s, f } = setup();
    expect(canPickFlag(s, f)).toBe(true);
    const before = s.finance.balance;
    expect(pickFlag(s, f.id, 'bandeirao').ok).toBe(false);
    s.arena = { plaques: [], photos: {}, vend: {}, half: {}, late: {}, permits: { [`${f.id}:bandeirao`]: 'aprovada' }, guards: {}, tours: {}, night: {} };
    expect(pickFlag(s, f.id, 'bandeirao').ok).toBe(true);
    expect(s.finance.balance).toBe(before - 40);
    expect(pickFlag(s, f.id, 'faixas').ok).toBe(false);
    expect(standBonus(s, f.id, 0)).toBeGreaterThanOrEqual(2);
  });
  it('canto encaixado rende mais, tem descanso e decai', () => {
    const { s, f } = setup();
    s.matchLog.push({ fixtureId: f.id, how: 'estadio' } as never);
    expect(singChant(s, f.id, 'apoio', 0, -1).ok).toBe(false);
    expect(singChant(s, f.id, 'apoio', 10, -1).ok).toBe(true);
    const fit = chantBoost(s, f.id, 10);
    expect(fit).toBe(16);
    expect(chantReadyIn(s, f.id, 12)).toBe(6);
    expect(singChant(s, f.id, 'hino', 12, -1).ok).toBe(false);
    expect(chantBoost(s, f.id, 40)).toBe(0);
    expect(chantBoost(s, f.id, 30)).toBe(2);
    const e = s.needs.energy;
    expect(singChant(s, f.id, 'ole', 30, -1).ok).toBe(true);
    expect(chantBoost(s, f.id, 30)).toBe(8);
    expect(s.needs.energy).toBe(e - 2);
  });
  it('sem estar no estádio não canta', () => {
    const { s, f } = setup();
    expect(singChant(s, f.id, 'hino', 10, 0).ok).toBe(false);
  });
});
