import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '../../data/progression';
import { allGoals, checkGoals, ensureGoals, nearestGoals } from '../goals';
import { buildRecap, ensureLifeUp } from '../lifeUp';
import { createGame } from '../newGame';
import { dropMoments } from '../removedMoments';
import { mk } from '../time';
import type { GameState } from '../types';

/** Save que jogou os lances de torcedor (PR 203) antes da retirada. */
function played(): GameState {
  const s = createGame({ firstName: 'Gabriel', lastName: 'T', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil', avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'repositor', personality: 'equilibrado', education: 'medio' });
  Object.assign(s, { moments: { done: { f1: ['x'] }, stats: { infiltrado: { n: 4, w: 3 } }, cover: {}, blown: { f1: true }, bossIn: {}, pending: { fixtureId: 'f1', kind: 'infiltrado' }, cleanGames: 3 } });
  s.achievements = { 'primeiro-jogo': s.now, 'agente-duplo': s.now, 'bola-na-mao': s.now, 'chefe-convertido': s.now };
  const g = ensureGoals(s);
  g.done['infiltrado-3'] = s.now; g.done['lances-15'] = s.now; g.claimed['infiltrado-3'] = 1500; g.pinned.push('lances-15');
  s.inventory.push({ id: 'bola', itemId: 'bola-jogo:f1', name: 'Bola do jogo', category: 'lembranca', acquiredAt: s.now, displayed: true, value: 320 } as GameState['inventory'][number]);
  const L = ensureLifeUp(s);
  L.rewards['agente-duplo'] = 40;
  L.snap = { year: 2027, net: 0, games: 0, trips: 0, stadiums: 0, xp: 0, friends: 0, ach: 0, rewards: 0, workEvents: 0 } as typeof L.snap;
  L.recaps['2027'] = { ...buildRecap(s, 2027)!, achievements: ['primeiro-jogo', 'agente-duplo', 'chefe-convertido'] };
  return JSON.parse(JSON.stringify(s)) as GameState;
}

describe('retirada dos lances de torcedor', () => {
  it('save que jogou os lances perde só o que não existe mais', () => {
    const s = played();
    const money = s.finance.balance; const xp = s.fan.xp;
    dropMoments(s);
    expect('moments' in s).toBe(false);
    expect(Object.keys(s.achievements)).toEqual(['primeiro-jogo']);
    // o resumo do ano procura cada conquista na lista: id sem dono travava a tela
    for (const r of Object.values(s.lifeUp!.recaps)) for (const id of r.achievements) expect(ACHIEVEMENTS.some((a) => a.id === id)).toBe(true);
    expect(s.lifeUp!.recaps['2027'].achievements).toEqual(['primeiro-jogo']);
    expect(s.goals!.pinned).toEqual([]);
    expect(Object.keys({ ...s.goals!.done, ...s.goals!.claimed })).toEqual([]);
    // o que foi ganho fica
    expect(s.inventory.some((i) => i.id === 'bola')).toBe(true);
    expect([s.finance.balance, s.fan.xp]).toEqual([money, xp]);
    expect(s.lifeUp!.rewards['agente-duplo']).toBe(40);
    expect(() => { checkGoals(s, true); allGoals(s); nearestGoals(s, 3); }).not.toThrow();
  });

  it('save sem nada disso não muda', () => {
    const s = played(); dropMoments(s);
    const before = JSON.stringify(s);
    dropMoments(s);
    expect(JSON.stringify(s)).toBe(before);
  });
});
