// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createGame } from '../newGame';
import { advance } from '../sim';
import { buyTicket, sectorsFor } from '../actions';
import { clubFixtures } from '../league';
import { ensureTicketStubs, stageLabel, stubOf, ticketThemeId } from '../ticketStub';
import { FINAL_THEMES } from '../../data/finalThemes';
import { TicketStub } from '../../ui/components/TicketStub';
import { mk, DAY } from '../time';

const input = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
} as Parameters<typeof createGame>[0];

describe('ingresso de lembrança', () => {
  it('todo campeonato tem tema e o ingresso renderiza em todos', () => {
    const s = createGame(input);
    const comps = new Set(s.league.fixtures.map((f) => f.comp));
    expect(comps.size).toBeGreaterThan(3);
    for (const comp of comps) {
      const f = s.league.fixtures.find((x) => x.comp === comp)!;
      const theme = ticketThemeId(f);
      expect(FINAL_THEMES[theme]).toBeTruthy();
      const html = renderToString(<TicketStub stub={stubOf(s, f)} />);
      expect(html).toContain(`data-theme="${theme}"`);
      expect(html).toContain(stageLabel(f).replace(/&/g, '&amp;'));
    }
    const finals = new Set<string>();
    for (const id of Object.keys(FINAL_THEMES)) finals.add(renderToString(<TicketStub stub={{ ...stubOf(s, s.league.fixtures[0]), theme: id }} />).length > 500 ? id : '');
    expect(finals.has('')).toBe(false);
  });

  it('o ingresso do jogo assistido vai para a coleção com o retrato do jogo', { timeout: 90000 }, () => {
    const s = createGame({ ...input, homeCityId: 'sao-paulo' });
    s.finance.balance = 1e9;
    for (let d = 0; d < 400 && !s.inventory.some((i) => i.category === 'ingresso'); d++) {
      s.pendingEvents = [];
      advance(s, 24 * 60, false);
      const f = clubFixtures(s.league, 'corinthians').find((x) => !x.played && x.kickoff > s.now && x.kickoff - s.now < 3 * DAY && x.home === 'corinthians');
      if (f && !s.tickets.some((t) => t.fixtureId === f.id)) buyTicket(s, f, sectorsFor(s, f)[0].id as never, 1, [], 'a-pe', { type: 'saldo' });
    }
    const item = s.inventory.find((i) => i.category === 'ingresso');
    expect(item).toBeTruthy();
    expect(item?.stub?.home).toBeTruthy();
    expect(item?.stub?.played).toBe(true);
    expect(item?.stub?.holder).toBe('Teste Silva');
    expect(item?.stub?.serial).toHaveLength(10);
  });

  it('save antigo ganha o retrato do ingresso', () => {
    const s = createGame(input);
    const f = s.league.fixtures.find((x) => x.home === 'corinthians')!;
    f.played = true; f.hg = 2; f.ag = 0;
    s.matchLog.push({ fixtureId: f.id, how: 'estadio', t: f.kickoff, result: 'V' } as never);
    s.inventory.push({ id: 'i1', itemId: 'ingresso', name: 'Ingresso: x', category: 'ingresso', acquiredAt: f.kickoff + 2 * 3600_000, note: '', displayed: true, value: 0 });
    ensureTicketStubs(s);
    expect(s.inventory[0].stub?.result).toBe('V');
  });
});
