import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { DAY } from '../time';
import { bigGames, callHelpers, carriedFlag, carryFlag, festaBonus, festaOnFullTime, mosaicInfo, orderFlag, planMosaic } from '../festa';
import { isBigGame } from '../festa';
import { ensureArena } from '../arena';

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
  s.tickets.push({ id: 't1', fixtureId: f.id, sector: 'arquibancada', qty: 1, companions: ['a', 'b'], price: 50, boughtAt: s.now, urbanMode: 'metro', status: 'valido' } as never);
  return { s, f };
}

describe('festa da torcida', () => {
  it('encomenda bandeirão, cobra e só leva quando pronto', () => {
    const { s, f } = setup();
    ensureArena(s).permits[`${f.id}:custom`] = 'aprovada';
    const before = s.finance.balance;
    expect(orderFlag(s, { pattern: 'listras', size: 'm', msg: 'ab', invert: false }).ok).toBe(false);
    expect(orderFlag(s, { pattern: 'listras', size: 'm', msg: 'Até o fim, juntos' }).ok).toBe(true);
    expect(s.finance.balance).toBe(before - 180);
    const fl = s.festa!.flags[0];
    expect(carryFlag(s, f.id, fl.id).ok).toBe(false); // ainda em confecção
    s.now += 4 * DAY;
    f.kickoff = Math.max(f.kickoff, s.now + DAY);
    expect(carryFlag(s, f.id, fl.id).ok).toBe(true);
    expect(carryFlag(s, f.id, fl.id).ok).toBe(false);
    expect(festaBonus(s, f.id, 10)).toBe(7);
  });
  it('gigante pede gente; desgasta e some no fim', () => {
    const { s, f } = setup();
    ensureArena(s).permits[`${f.id}:custom`] = 'aprovada';
    s.tickets[0].companions = [];
    orderFlag(s, { pattern: 'xadrez', size: 'g', msg: 'Todo jogo é final' });
    s.now += 8 * DAY;
    f.kickoff = s.now + DAY;
    const fl = s.festa!.flags[0];
    expect(carryFlag(s, f.id, fl.id).ok).toBe(false);
    s.tickets[0].companions = ['a', 'b'];
    expect(carryFlag(s, f.id, fl.id).ok).toBe(true);
    fl.uses = 1;
    festaOnFullTime(s, f);
    expect(s.festa!.flags.length).toBe(0);
    expect(carriedFlag(s, f.id)).toBeUndefined();
  });
  it('mosaico em jogo grande: cobra, bônus decai, memória no fim', () => {
    const { s } = setup();
    const f = s.league.fixtures.find((x) => !x.played && isBigGame(s, x) && x.kickoff > s.now + 2 * DAY)!;
    expect(f).toBeTruthy();
    f.kickoff = s.now + 5 * DAY;
    s.location.cityId = 'sao-paulo'; s.location.transit = undefined as never;
    s.activity = null as never;
    const before = s.finance.balance;
    const r = planMosaic(s, f.id, 'escudo', 'papel');
    expect(r.ok).toBe(true);
    expect(s.finance.balance).toBeLessThan(before);
    expect(planMosaic(s, f.id, 'frase', 'nenhuma').ok).toBe(false);
    const info = mosaicInfo(s, f.id)!;
    expect(festaBonus(s, f.id, 0)).toBe(info.clima);
    expect(festaBonus(s, f.id, 60)).toBe(0);
    callHelpers(s, f.id);
    festaOnFullTime(s, f);
    expect(s.memories.some((m) => m.key === `festa-mosaico:${f.id}`)).toBe(true);
  });
  it('lista só jogos grandes em casa', () => {
    const { s } = setup();
    for (const f of bigGames(s, 400)) expect(f.home).toBe('corinthians');
  });
});
