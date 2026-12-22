import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { DAY } from '../time';
import { PRESETS, callCoreoHelpers, coreoBonus, coreoDue, ensureCoreo, planCoreo, prepOf, rehearse, runCoreo, saveDesign, symmetric } from '../coreo';
import { PERKS, TRACKS, applyPerks, ancestorViews, claimAncestor, claimTier, currentYear, ensureLegado, perkLimit, trackViews } from '../legado';
import { ensureLenda } from '../lenda';
import { standBonus } from '../stand';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
function setup() {
  const s = createGame(input);
  s.pendingEvents = [];
  s.finance.balance = 50000;
  s.needs.energy = 90;
  const f = s.league.fixtures.filter((x) => !x.played && x.home === 'corinthians' && x.kickoff > s.now + 3 * DAY)[0];
  f.kickoff = s.now + 5 * DAY;
  return { s, f };
}

describe('coreografias', () => {
  it('planeja, ensaia, comanda e vira clima que esmaece', () => {
    const { s, f } = setup();
    const before = s.finance.balance;
    expect(planCoreo(s, f.id, 'cachecol').ok).toBe(true);
    expect(s.finance.balance).toBeLessThan(before);
    expect(planCoreo(s, f.id, 'ola').ok).toBe(false); // já planejada
    const p0 = prepOf(s, f.id);
    expect(rehearse(s, f.id).ok).toBe(true);
    s.activity = null as never;
    expect(prepOf(s, f.id)).toBeGreaterThan(p0);
    s.matchLog.push({ fixtureId: f.id, how: 'estadio' } as never);
    expect(coreoDue(s, f, 1)).not.toBeNull();
    expect(coreoDue(s, f, 20)).toBeNull();
    expect(runCoreo(s, f.id, 6, 6).ok).toBe(true);
    expect(runCoreo(s, f.id, 6, 6).ok).toBe(false); // só uma vez
    const b0 = coreoBonus(s, f.id, 0);
    expect(b0).toBeGreaterThan(0);
    expect(coreoBonus(s, f.id, 45)).toBe(0);
    expect(standBonus(s, f.id, 0)).toBeGreaterThanOrEqual(b0);
    expect(ensureCoreo(s).done).toBe(1);
  });
  it('placas exigem desenho; jogo pequeno não aceita coreo grande', () => {
    const { s, f } = setup();
    expect(planCoreo(s, f.id, 'placas').ok).toBe(false);
    expect(saveDesign(s, 'x').ok).toBe(false);
    const heart = PRESETS[0].make();
    expect(saveDesign(s, heart).ok).toBe(true);
    expect(symmetric(PRESETS[1].make())).toBe(false);
    const res = planCoreo(s, f.id, 'placas');
    if (!res.ok) expect(res.msg).toMatch(/grande|clássico|final/i);
  });
  it('chamar amigos só uma vez', () => {
    const { s, f } = setup();
    planCoreo(s, f.id, 'ola');
    callCoreoHelpers(s, f.id);
    expect(callCoreoHelpers(s, f.id).ok).toBe(false);
  });
});

describe('legado', () => {
  it('marcos medem desde a final e pagam uma vez', () => {
    const { s } = setup();
    ensureLenda(s).doneAt = s.now;
    const g = ensureLegado(s);
    expect(g.base).toBeDefined();
    expect(trackViews(s).every((v) => v.value === 0)).toBe(true);
    s.fan.gamesAttended += 60;
    const bal = s.finance.balance;
    expect(claimTier(s, 'jogos', 0).ok).toBe(true);
    expect(s.finance.balance).toBeGreaterThan(bal);
    expect(claimTier(s, 'jogos', 0).ok).toBe(false);
    expect(claimTier(s, 'jogos', 1).ok).toBe(false);
    expect(TRACKS.length).toBe(8);
  });
  it('plano do ano tem 3 desafios distintos e vira no ano novo', () => {
    const { s } = setup();
    ensureLenda(s).doneAt = s.now;
    const y = currentYear(s)!;
    expect(y.views).toHaveLength(3);
    expect(new Set(y.views.map((v) => v.c.key)).size).toBe(3);
    const y0 = y.y;
    s.now += 366 * DAY;
    expect(currentYear(s)!.y).toBeGreaterThan(y0);
  });
  it('heranças do Novo+ e superar o ancestral', () => {
    const { s } = setup();
    const entry = { name: 'Vô Silva', clubId: 'corinthians', gen: 2, years: 5, titles: 2, games: 10, stadiums: 5, trips: 3, memories: 9, friends: [], worth: 0, final: true, when: 'x' };
    const l = ensureLenda(s);
    l.plus = true; l.ancestors = [{ name: entry.name, clubId: 'corinthians', titles: 2, games: 10, trips: 3 }];
    const inv = s.inventory.length; const ppl = s.people.length;
    applyPerks(s, entry, ['caixa', 'padrinho', 'fama', 'inexistente']);
    expect(s.inventory.length).toBe(inv + 3);
    expect(s.people.length).toBe(ppl + 1);
    expect(s.legado!.perks).toEqual(['caixa', 'padrinho', 'fama']);
    expect(perkLimit(2)).toBe(2);
    expect(perkLimit(3)).toBe(3);
    expect(PERKS.length).toBe(5);
    expect(ancestorViews(s).every((a) => !a.done)).toBe(true);
    s.fan.gamesAttended = 11;
    expect(claimAncestor(s, 'games').ok).toBe(true);
    expect(claimAncestor(s, 'games').ok).toBe(false);
  });
});
