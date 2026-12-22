import { describe, expect, it } from 'vitest';
import { createGame } from '../newGame';
import { GOALS, ensureGoals } from '../goals';
import { checkLenda, ensureLenda, finishFinal, buildStatue, lendaCredits, lendaAnthem, lendaProgress, singAnthem, enterLegendMode, applyPlus, hallEntry, seeScene, anthemVerse, FINAL_BEATS } from '../lenda';
import { buildMuseum } from '../museum';

const mk = () => createGame({ firstName: 'Gabi', lastName: 'Silva', birth: 0, homeCityId: 'itapetininga', country: 'Brasil', avatar: { emoji: '🙂', skin: 1, hair: 0 }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: null, personality: 'equilibrado', education: 'medio' });

describe('Lenda do Torcedor', () => {
  it('só vira lenda com 100% das metas', () => {
    const s = mk();
    checkLenda(s);
    expect(ensureLenda(s).doneAt).toBeUndefined();
    const g = ensureGoals(s);
    for (const d of GOALS) g.done[d.id] = s.now;
    expect(lendaProgress(s).ready).toBe(true);
    checkLenda(s);
    expect(ensureLenda(s).doneAt).toBe(s.now);
  });
  it('final, hino, estátua, créditos e herança', () => {
    const s = mk();
    for (const d of GOALS) ensureGoals(s).done[d.id] = s.now;
    checkLenda(s);
    expect(seeScene(s).ok).toBe(true);
    const r = finishFinal(s, [], FINAL_BEATS.map(() => 1));
    expect(r.ok).toBe(true);
    expect(finishFinal(s, [], []).ok).toBe(false);
    expect(singAnthem(s).ok).toBe(true);
    expect(anthemVerse(s)).toContain('Gabi');
    expect(lendaAnthem(s).join(' ')).toContain('Gabi');
    expect(buildStatue(s, 'bandeira').ok).toBe(true);
    expect(lendaCredits(s).length).toBeGreaterThan(5);
    expect(enterLegendMode(s).ok).toBe(true);
    expect(buildMuseum(s).rooms.find((x) => x.id === 'marcos')!.exhibits.some((e) => e.id === 'lenda:estatua')).toBe(true);
    const heir = mk();
    const before = heir.finance.balance;
    applyPlus(heir, hallEntry(s));
    expect(ensureLenda(heir).gen).toBe(2);
    expect(heir.finance.balance).toBeGreaterThan(before);
  });
  it('lenda inativa não faz nada', () => {
    const s = mk();
    expect(buildStatue(s, 'bola').ok).toBe(false);
    expect(singAnthem(s).ok).toBe(false);
    expect(enterLegendMode(s).ok).toBe(false);
  });
});
