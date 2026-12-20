import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { applyOutcome, closeSeason, progressCompetitions, rollOutcome } from '../league';
import { championsPackageDraft, championsPackageOk, championsChampion, championsFinalInfo, championsTable, toggleTvPick } from '../champions';
import { EU_CLUB, EU_UEFA } from '../../data/euroSeason';

const CHAMPIONS_FIELD = EU_UEFA.champions.map((i) => EU_CLUB[i]);
import { tvScoreKind } from '../tvScore';
import { hasAnthem } from '../../audio/soundtrack';
import { DAY, mk } from '../time';
import { ensureDocs } from '../abroad';
import { bookEuro, estimateEuro, ensureEuro } from '../eurotrip';
import { venueOf } from '../world';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

function playAll(s: ReturnType<typeof createGame>) {
  for (let guard = 0; guard < 80; guard++) {
    const left = s.league.fixtures.filter((f) => !f.played).sort((a, b) => a.kickoff - b.kickoff);
    if (!left.length) return;
    for (const f of left) applyOutcome(s, f, rollOutcome(s, f));
    progressCompetitions(s);
  }
}

describe('Champions League', () => {
  it('fase de liga real: 36 clubes, 144 jogos, 8 por clube (4 em casa), 1 por rodada', () => {
    const s = createGame(input);
    const L = s.league;
    expect(L.euro?.clubs.champions).toHaveLength(36);
    expect(new Set(CHAMPIONS_FIELD).size).toBe(36);
    const g = L.fixtures.filter((f) => f.comp === 'champions');
    expect(g).toHaveLength(144);
    for (const c of CHAMPIONS_FIELD) {
      const mine = g.filter((f) => f.home === c || f.away === c);
      expect(mine).toHaveLength(8);
      expect(mine.filter((f) => f.home === c)).toHaveLength(4);
      expect(new Set(mine.map((f) => f.round)).size).toBe(8);
      expect(new Set(mine.map((f) => (f.home === c ? f.away : f.home))).size).toBe(8);
    }
    expect(g.some((f) => f.home === 'corinthians' || f.away === 'corinthians')).toBe(false);
  });

  it('mata-mata até a final única; campeão alimenta a Intercontinental; título e histórico', () => {
    const s = createGame(input);
    playAll(s);
    const L = s.league;
    const stages = ['Playoff', 'Oitavas', 'Quartas', 'Semifinal', 'Final'];
    const counts = stages.map((st) => L.fixtures.filter((f) => f.comp === 'champions' && f.stage === st).length);
    expect(counts).toEqual([16, 16, 8, 4, 1]);
    const fin = L.fixtures.find((f) => f.comp === 'champions' && f.stage === 'Final')!;
    expect(fin.venue).toBe('metropolitano');
    expect(fin.venue).toBe(championsFinalInfo(2026, s.createdAt).venue.id);
    expect(new Date(fin.kickoff).getUTCDay()).toBe(6);
    const champ = championsChampion(L)!;
    expect(champ).toBeTruthy();
    // (o campeão só entra na Intercontinental quando a final da Champions sai antes da final da Libertadores, o que o calendário garante)
    expect(L.intercontinental!.uefa).toBeTruthy();
    expect(championsTable(L)).toHaveLength(36);
    const season = L.season;
    closeSeason(s, 0);
    expect(L.history[0].champions).toBe(champ);
    expect(L.titles[champ]).toContain(`Champions League ${season}`);
    expect(L.season).toBe(season + 1);
    expect(L.fixtures.filter((f) => f.comp === 'champions').length).toBeGreaterThanOrEqual(144);
  });

  it('marcar jogo para a TV, placar e hino', () => {
    const s = createGame(input);
    const f = s.league.fixtures.find((x) => x.comp === 'champions' && !x.played)!;
    expect(toggleTvPick(s, f).ok).toBe(true);
    expect(s.tvPicks).toContain(f.id);
    expect(toggleTvPick(s, f).ok).toBe(true);
    expect(s.tvPicks).not.toContain(f.id);
    expect(tvScoreKind(f)).toBe('champions');
    expect(hasAnthem(f)).toBe(false); // rodada da liga: sem hino
    expect(hasAnthem({ comp: 'champions', stage: 'Oitavas' })).toBe(true);
  });

  it('pacote completo de um jogo: voo, hotel e o ingresso real da Champions', () => {
    const s = createGame(input);
    s.finance.balance = 400_000;
    s.pendingEvents = [];
    ensureDocs(s).passport = { number: 'X', issued: s.now - 100 * DAY, expires: s.now + 5 * 365 * DAY };
    const f = s.league.fixtures.find((x) => x.comp === 'champions' && x.home === 'arsenal' && championsPackageOk(x, s.now))!;
    expect(venueOf(f).cityId).toBe('londres');
    const d = championsPackageDraft(s, f);
    const est = estimateEuro(s, d);
    expect(est.chosen).toHaveLength(1);
    expect(est.chosen[0].comp).toContain('Champions');
    const r = bookEuro(s, d, { type: 'saldo' });
    expect(r.ok, r.msg).toBe(true);
    expect(ensureEuro(s)[0].tickets).toHaveLength(1);
    expect(s.finance.balance).toBeLessThan(400_000);
  });
});
