import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { applyOutcome, closeSeason, compLabel, ensureSupercopa, matchWinner, ofComp, progressCompetitions, rollOutcome, standings, supercopaPair } from '../league';
import { finalInfo, supercopaDay } from '../finals';
import { decisionCalendar, finalsAhead } from '../decisions';
import { finalThemeId } from '../finalDay';
import { sectorsFor, buyTicket } from '../actions';
import { clubTitles, parseGameTitle } from '../titles';
import { venueOf } from '../world';
import { DAY, HOUR, mk, weekday } from '../time';
import { advance } from '../sim';
import { finalDayStep } from '../finalDay';
import { resolveEvent } from '../events';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

const sc = (s: ReturnType<typeof createGame>) => s.league.fixtures.find((f) => f.comp === 'supercopa')!;

function playAll(s: ReturnType<typeof createGame>) {
  for (let guard = 0; guard < 80; guard++) {
    const left = s.league.fixtures.filter((f) => !f.played).sort((a, b) => a.kickoff - b.kickoff);
    if (!left.length) return;
    for (const f of left) applyOutcome(s, f, rollOutcome(s, f));
    progressCompetitions(s);
  }
}

describe('Supercopa do Brasil', () => {
  it('2027: Flamengo x Palmeiras no domingo 24/01, jogo único em campo neutro', () => {
    const s = createGame(input);
    const f = sc(s);
    expect(f.home).toBe('flamengo');
    expect(f.away).toBe('palmeiras');
    expect(f.stage).toBe('Final');
    expect(f.kickoff).toBe(mk(2027, 1, 24, 16));
    expect(weekday(f.kickoff)).toBe(0);
    expect(f.venue).toBeTruthy();
    expect(venueOf(f).neutral).toBe(true);
    expect(f.venue).toBe(finalInfo('supercopa', 2027, s.createdAt).venue.id);
    expect(s.league.fixtures.filter((x) => x.comp === 'supercopa')).toHaveLength(1);
    expect(compLabel(f)).toBe('Supercopa do Brasil • Final');
    expect(ofComp(f)).toBe('da Supercopa do Brasil');
  });

  it('abre a temporada: vem antes da 1ª rodada do Brasileirão e ninguém joga a menos de 40h dela', () => {
    for (let y = 2027; y < 2035; y++) {
      expect(weekday(supercopaDay(y))).toBe(0);
    }
    const s = createGame(input);
    const f = sc(s);
    const first = Math.min(...s.league.fixtures.filter((x) => x.comp === 'brasileirao').map((x) => x.kickoff));
    expect(f.kickoff).toBeLessThan(first);
    for (const club of [f.home, f.away]) {
      for (const x of s.league.fixtures) {
        if (x === f || (x.home !== club && x.away !== club)) continue;
        expect(Math.abs(x.kickoff - f.kickoff), `${club} ${x.id}`).toBeGreaterThanOrEqual(40 * HOUR);
      }
    }
  });

  it('quem joga: campeão do Brasileirão x campeão da Copa; se for o mesmo clube, o vice', () => {
    expect(supercopaPair('flamengo', 'palmeiras', 'cruzeiro')).toEqual(['flamengo', 'palmeiras']);
    expect(supercopaPair('flamengo', 'flamengo', 'cruzeiro')).toEqual(['flamengo', 'cruzeiro']);
    expect(supercopaPair('flamengo', null, 'cruzeiro')).toEqual(['flamengo', 'cruzeiro']);
  });

  it('fim da temporada: campeão ganha o título (Estante), histórico e a Supercopa seguinte é montada', () => {
    const s = createGame(input);
    playAll(s);
    const L = s.league;
    const f = sc(s);
    expect(f.played).toBe(true);
    const winner = matchWinner(f)!;
    expect(winner).toBeTruthy();
    const table = standings(L);
    const cup = L.fixtures.find((x) => x.comp === 'copa' && x.stage === 'Final')!;
    closeSeason(s, 0);
    expect(L.history[0].supercopa).toBe(winner);
    expect(L.titles[winner]).toContain('Supercopa do Brasil 2027');
    expect(parseGameTitle('Supercopa do Brasil 2027')).toEqual({ key: 'supercopa', year: 2027 });
    expect(clubTitles(s, winner).some((t) => t.key === 'supercopa' && t.game.includes(2027))).toBe(true);
    // 2028
    const next = sc(s);
    expect(L.season).toBe(2028);
    expect(next.id).toBe('SC2028');
    expect(next.home).toBe(table[0].clubId);
    expect(next.away).toBe(matchWinner(cup) !== table[0].clubId ? matchWinner(cup) : table[1].clubId);
    expect(next.home).not.toBe(next.away);
    expect(weekday(next.kickoff)).toBe(0);
    expect(L.supercopa).toEqual([next.home, next.away]);
  });

  it('save antigo sem a Supercopa ganha o jogo (e o resultado, se já passou)', () => {
    const s = createGame(input);
    s.league.fixtures = s.league.fixtures.filter((x) => x.comp !== 'supercopa');
    delete s.league.supercopa;
    ensureSupercopa(s);
    expect(sc(s).home).toBe('flamengo');
    expect(sc(s).played).toBe(false);
    ensureSupercopa(s);
    expect(s.league.fixtures.filter((x) => x.comp === 'supercopa')).toHaveLength(1);
    s.league.fixtures = s.league.fixtures.filter((x) => x.comp !== 'supercopa');
    s.now = mk(2027, 3, 1);
    ensureSupercopa(s);
    expect(sc(s).played).toBe(true);
  });

  it('aparece em Decisões (calendário e sedes) e tem o tema próprio de final', () => {
    const s = createGame(input);
    const cal = decisionCalendar(s).find((c) => c.id === 'supercopa')!;
    expect(cal.mine).toBe(true);
    expect(cal.phases[0].games[0].id).toBe(sc(s).id);
    const [now, next] = finalsAhead(s);
    expect(now.some((i) => i.comp === 'supercopa' && i.kickoff === sc(s).kickoff)).toBe(true);
    expect(next.some((i) => i.comp === 'supercopa')).toBe(true);
    expect(finalThemeId(s, sc(s))).toBe('supercopa');
  });

  it('dá para comprar ingresso da Supercopa (final em campo neutro, mais cara)', () => {
    const s = createGame(input);
    s.finance.balance = 1e6;
    const f = sc(s);
    s.now = f.kickoff - 20 * DAY;
    const secs = sectorsFor(s, f);
    expect(secs.length).toBeGreaterThan(0);
    const r = buyTicket(s, f, secs[0].id as never, 1, [], 'a-pe', { type: 'saldo' });
    expect(r.ok, JSON.stringify(r)).toBe(true);
  });

  it('eventos da semana da final (ingresso, viagem, véspera) e do pós-jogo usam o tema da Supercopa', () => {
    const s = createGame(input);
    s.job = null;
    s.pendingEvents = [];
    s.finance.balance = 50000;
    const f = sc(s);
    const seen: string[] = [];
    let guard = 0;
    while (s.now < f.kickoff - 2 * HOUR && guard++ < 400) {
      advance(s, 60, false);
      for (const e of [...s.pendingEvents]) {
        if (!e.id.startsWith('ev-fd-')) { s.pendingEvents = s.pendingEvents.filter((x) => x !== e); continue; }
        seen.push(e.id.split('-')[2]);
        expect(e.data?.themeId).toBe('supercopa');
        expect(resolveEvent(s, e.id, e.options[0].action, () => {}).length).toBeGreaterThan(0);
      }
    }
    expect(seen).toContain('semana');
    expect(seen).toContain('vespera');
    // pós-jogo: palmeiras campeão
    f.kickoff = s.now - 3 * HOUR; f.played = true; f.hg = 0; f.ag = 2; f.events = [];
    finalDayStep(s, s.now - 1, s.now);
    const run = s.finalDay!.runs.find((r) => r.fixtureId === f.id)!;
    expect(run.themeId).toBe('supercopa');
    expect(run.outcome).toBe('campeao');
    expect(s.inventory.some((i) => i.itemId === 'poster-final')).toBe(true);
  });
});
