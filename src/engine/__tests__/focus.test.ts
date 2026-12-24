import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';

import { applyOutcome, progressCompetitions, rollOutcome } from '../league';
import { clubById } from '../../data/clubs';
import { focusCatalog, focusDef } from '../focusCatalog';
import { focusChampion, focusDaily, focusName, focusRun, focusTables, nextEdition } from '../focus';
import { DAY, HOUR, mk } from '../time';
import type { GameState } from '../types';

export const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const start = (key: string, clubId: string, season = focusDef(key).editions[0]) => createGame({ ...input, clubId, focus: { key, season } });

/** Joga a edição inteira sem passar pela vida diária (só os jogos e a rotina do campeonato). */
function playEdition(s: GameState) {
  for (let guard = 0; guard < 400 && !s.focus!.closedAt; guard++) {
    const left = s.league.fixtures.filter((f) => !f.played).sort((a, b) => a.kickoff - b.kickoff);
    if (left.length) {
      // um dia de jogos por vez, como no jogo
      const day = left[0].kickoff + 12 * HOUR;
      s.now = Math.max(s.now, day);
      for (const f of left) if (f.kickoff < day) applyOutcome(s, f, rollOutcome(s, f));
      progressCompetitions(s);
    } else s.now += DAY;
    focusDaily(s);
  }
}

function checkCalendar(s: GameState, key: string) {
  const { comp, uf } = focusDef(key);
  const L = s.league;
  expect(L.fixtures.length, key).toBeGreaterThan(0);
  expect(L.fixtures.every((f) => f.comp === comp && (!uf || f.group === uf)), `${key}: só jogos do campeonato`).toBe(true);
  expect(Math.min(...L.fixtures.map((f) => f.kickoff)), `${key}: começa no futuro`).toBeGreaterThan(s.now);
  expect(L.fixtures.some((f) => f.played), `${key}: nada jogado antes`).toBe(false);
  expect(s.focus!.clubs, `${key}: seu time participa`).toContain(s.character.clubId);
  expect(L.squads[s.character.clubId]?.length ?? 0, `${key}: elenco`).toBeGreaterThan(10);
}

describe('save de um campeonato só', () => {
  const all = focusCatalog();
  it('catálogo cobre todos os campeonatos, sem chave repetida e com clubes que existem', () => {
    expect(new Set(all.map((d) => d.key)).size).toBe(all.length);
    expect(all.length).toBeGreaterThan(90);
    for (const d of all) for (const ed of d.editions) {
      const l = d.clubs(ed);
      expect(l.length, d.key).toBeGreaterThan(1);
      expect(new Set(l).size, `${d.key}: repetidos`).toBe(l.length);
      for (const id of l) expect(clubById(id)?.id, `${d.key}: ${id}`).toBe(id);
    }
  });

  it.each(all.map((d) => [d.key] as const))('%s: do sorteio ao campeão, duas edições', (key) => {
    const d = focusDef(key);
    const list = d.clubs(d.editions[0]);
    const s = start(key, list[Math.floor(list.length * 0.6)]);
    checkCalendar(s, key);
    expect(focusChampion(s)).toBeNull();
    for (let ed = 0; ed < 2; ed++) {
      const name = focusName(s);
      playEdition(s);
      const F = s.focus!;
      expect(F.closedAt, `${name}: terminou`).toBeTruthy();
      expect(F.history[0].champion, name).toBeTruthy();
      expect(F.clubs, `${name}: campeão jogou`).toContain(F.history[0].champion);
      expect(focusRun(s), name).toBeTruthy();
      focusTables(s);
      expect(nextEdition(s).ok, name).toBe(true);
      checkCalendar(s, F.key);
    }
  });

  it('todas as edições das seleções têm campeão', () => {
    for (const d of all.filter((x) => x.cup)) for (const ed of d.editions.slice(1)) {
      const s = start(d.key, d.clubs(ed)[1], ed);
      checkCalendar(s, d.key);
      playEdition(s);
      expect(s.focus!.closedAt, `${d.key} ${ed}`).toBeTruthy();
    }
  });
});

