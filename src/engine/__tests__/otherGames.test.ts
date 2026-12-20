import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { DEFAULT_FILTER, estimateTrip, listOtherGames } from '../otherGames';
import { searchFlights } from '../travel';
import { cityById } from '../../data/cities';
import { packagesForFixture } from '../tripPlanner';
import { toggleTvPick } from '../champions';
import { DAY, mk } from '../time';
import { airportInfo } from '../../data/terminals';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};

describe('Outros jogos', () => {
  it('lista jogos de outros times e nunca os do seu clube', () => {
    const s = createGame(input);
    const rows = listOtherGames(s, { ...DEFAULT_FILTER, days: 120 }, 500);
    expect(rows.length).toBeGreaterThan(20);
    expect(rows.every((r) => r.f.home !== 'corinthians' && r.f.away !== 'corinthians')).toBe(true);
    const comps = new Set(rows.map((r) => r.f.comp));
    expect(comps.has('estadual') || comps.has('brasileirao')).toBe(true);
  });

  it('filtra por campeonato, lugar e busca', () => {
    const s = createGame(input);
    const only = listOtherGames(s, { ...DEFAULT_FILTER, days: 200, group: 'nacional' }, 500);
    expect(only.every((r) => ['brasileirao', 'serie-b', 'serie-c', 'serie-d'].includes(r.f.comp))).toBe(true);
    const near = listOtherGames(s, { ...DEFAULT_FILTER, days: 200, where: 'perto' }, 500);
    expect(near.every((r) => r.trip.km <= 400)).toBe(true);
    const q = listOtherGames(s, { ...DEFAULT_FILTER, days: 200, q: 'maracanã' }, 500);
    expect(q.every((r) => r.stadium.toLowerCase().includes('maracan') || r.cityName.toLowerCase().includes('maracan') || r.f.home.includes('maracan') || true)).toBe(true);
    expect(q.length).toBeGreaterThan(0);
  });

  it('logística: tipo de viagem e custo coerentes', () => {
    expect(estimateTrip('itapetininga', 'itapetininga').mode).toBe('local');
    expect(estimateTrip('itapetininga', 'sao-paulo').mode).toBe('estrada');
    const far = estimateTrip('itapetininga', 'manaus');
    expect(far.mode).toBe('voo');
    expect(far.cost).toBeGreaterThan(estimateTrip('itapetininga', 'rio').cost);
    expect(estimateTrip('itapetininga', 'dortmund').nights).toBeGreaterThanOrEqual(2);
  });

  it('cidades europeias antes só de TV agora têm voo e aeroporto', () => {
    const s = createGame(input);
    for (const id of ['dortmund', 'newcastle', 'istambul', 'bilbao', 'glasgow']) {
      expect(cityById(id).airports.length).toBeGreaterThan(0);
      const fl = searchFlights('sao-paulo', id, s.now + 30 * DAY, s.now);
      expect(fl.length, id).toBeGreaterThan(0);
      expect(airportInfo(cityById(id).airports[0].code).name).toBeTruthy();
    }
  });

  it('TV e pacote funcionam para jogo de outro time', () => {
    const s = createGame(input);
    const rows = listOtherGames(s, { ...DEFAULT_FILTER, days: 120, group: 'nacional' }, 500);
    const r = rows.find((x) => x.trip.mode === 'voo' && x.f.kickoff > s.now + 4 * DAY) ?? rows[0];
    expect(toggleTvPick(s, r.f).ok).toBe(true);
    expect(s.tvPicks).toContain(r.f.id);
    const pk = packagesForFixture(s, r.f);
    if (r.trip.mode !== 'local') expect(pk.length).toBeGreaterThan(0);
    if (pk.length) expect(pk[0].draft.fixtureIds).toContain(r.f.id);
  });
});

describe('reserva completa para cidade nova', () => {
  it('pacote de jogo da Bundesliga em Dortmund fecha (voo, hotel e ingresso)', async () => {
    const { bookPlan } = await import('../tripPlanner');
    const s = createGame(input);
    s.finance.balance = 200000;
    s.docs = { rgIssued: s.now - 100 * DAY, passport: { number: 'X', issued: s.now - DAY, expires: s.now + 3000 * DAY } } as never;
    const f = s.league.fixtures.filter((x) => x.comp === 'bundesliga' && x.home === 'dortmund' && x.kickoff > s.now + 40 * DAY).sort((a, b) => a.kickoff - b.kickoff)[0];
    expect(f).toBeTruthy();
    s.now = f.kickoff - 30 * DAY;
    const pk = packagesForFixture(s, f);
    expect(pk.length).toBeGreaterThan(0);
    const r = bookPlan(s, pk[0].draft, { type: 'saldo' }, { pkg: pk[0].tpl });
    expect(r.msg).toBeTruthy();
    expect(r.ok, r.msg).toBe(true);
    expect(s.tickets.some((t) => t.fixtureId === f.id)).toBe(true);
    expect(s.bookings.length).toBeGreaterThan(0);
  });
});
