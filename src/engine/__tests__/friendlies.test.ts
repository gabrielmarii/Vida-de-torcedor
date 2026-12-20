import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { friendliesSetup, friendlyName, progressFriendlies } from '../friendlies';
import { simulateFixture } from '../league';
import { DEFAULT_FILTER, listOtherGames } from '../otherGames';
import { venueOf } from '../world';
import { cityById, WORLD_HOMES } from '../../data/cities';
import { searchFlights } from '../travel';
import { AIRLINES } from '../../data/companies';
import { FIFA_WINDOWS, TOURS } from '../../data/friendlies';
import { NATION_HOMES } from '../../data/nations';
import { DAY, mk } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};

describe('Torneios de verão, supercopas e Datas FIFA', () => {
  it('monta jogos reais com estádio que tem cidade, aeroporto e nome do torneio', () => {
    const s = createGame(input);
    s.now = mk(s.league.season, 1, 1);
    friendliesSetup(s);
    const am = s.league.fixtures.filter((f) => f.comp === 'amistoso');
    expect(am.length).toBeGreaterThan(30);
    const names = new Set(am.map((f) => friendlyName(f)));
    for (const n of ['Supercopa da Espanha', 'Supercopa da Itália', 'Community Shield', 'Troféu Joan Gamper']) expect(names.has(n)).toBe(true);
    for (const f of am) {
      const v = venueOf(f);
      expect(cityById(v.cityId).airports.length, `${f.id} ${v.stadium}`).toBeGreaterThan(0);
      expect(f.home).not.toBe(f.away);
    }
    expect(new Set(am.map((f) => f.id)).size).toBe(am.length);
  });

  it('final da supercopa nasce depois das duas semifinais', () => {
    const s = createGame(input);
    s.now = mk(s.league.season, 1, 1);
    friendliesSetup(s);
    const semis = s.league.fixtures.filter((f) => f.group === 'supercopa-italia');
    expect(semis.length).toBe(2);
    expect(semis.every((f) => f.stage === 'Semifinal')).toBe(true);
  });

  it('depois das semifinais joga a final com os dois vencedores', () => {
    const s = createGame(input);
    s.now = mk(s.league.season, 1, 1);
    friendliesSetup(s);
    const semis = s.league.fixtures.filter((f) => f.group === 'supercopa-italia');
    for (const f of semis) simulateFixture(s, f);
    progressFriendlies(s);
    const fin = s.league.fixtures.find((f) => f.group === 'supercopa-italia' && f.stage === 'Final')!;
    expect(fin).toBeTruthy();
    expect(fin.kickoff).toBeGreaterThan(Math.max(...semis.map((f) => f.kickoff)));
    expect(new Set([fin.home, fin.away]).size).toBe(2);
  });

  it('aparece em Outros jogos no grupo Supercopas, verão e Datas FIFA', () => {
    const s = createGame(input);
    s.now = mk(s.league.season, 1, 1);
    friendliesSetup(s);
    const rows = listOtherGames(s, { ...DEFAULT_FILTER, group: 'amistosos', days: 365 }, 500);
    expect(rows.length).toBeGreaterThan(20);
  });

  it('toda capital de seleção e cidade-sede tem aeroporto e dá para voar do Brasil', () => {
    const caps = WORLD_HOMES.filter((c) => NATION_HOMES.some((n) => n.id === c.id));
    const missing = caps.filter((c) => !c.airports.length).map((c) => c.id);
    expect(missing).toEqual([]);
    const venues = new Set(['toluca', 'cidade-do-mexico', 'monterrey', 'seattle', 'cairo', 'pretoria', 'tunis', 'saitama', 'ulsan', 'auckland', 'barranquilla']);
    for (const id of venues) expect(cityById(id).airports.length).toBeGreaterThan(0);
    const date = mk(2027, 9, 10);
    const unreachable = [...caps, ...[...venues].map(cityById)].filter((c) => !searchFlights('sao-paulo', c.id, date, date - 40 * DAY).length).map((c) => c.id);
    expect(unreachable).toEqual([]);
    expect(AIRLINES.length).toBeGreaterThan(5);
  });

  it('catálogo tem todos os torneios e Datas FIFA', () => {
    expect(TOURS.length).toBeGreaterThanOrEqual(8);
    expect(FIFA_WINDOWS.length).toBeGreaterThanOrEqual(8);
  });
});
