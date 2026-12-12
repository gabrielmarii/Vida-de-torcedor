import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { mk } from '../time';
import { buildPlaces, matchesFilter, placeStats, COUNTRY_GEO } from '../placesMap';
import { ensureVoyage, voyageOnStadium } from '../voyage';
import { ensureTourism } from '../tourism';
import { ensureMemories } from '../memories';
import { SPOTS } from '../../data/attractions';
import { CITIES } from '../../data/cities';
import { BRAZIL_STATES, WORLD_PATHS } from '../../data/geoPaths';
import type { TravelBooking } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

describe('mapa dos lugares visitados', () => {
  it('jogo novo: só a casa no mapa', () => {
    const s = createGame(input);
    const { places, routes } = buildPlaces(s);
    expect(places.map((p) => p.cityId)).toEqual(['itapetininga']);
    expect(places[0].home).toBe(true);
    expect(routes).toEqual([]);
    expect(placeStats(s, places).brStates).toEqual(['SP']);
  });

  it('junta estádio, passeio, viagem e memória na mesma cidade', () => {
    const s = createGame(input);
    voyageOnStadium(s, { home: 'palmeiras', hg: 1, ag: 0 }, 'D');
    const spot = SPOTS.find((x) => x.cityId === 'rio')!;
    ensureTourism(s).visits.push({ spotId: spot.id, t: s.now, with: 1 });
    ensureVoyage(s).cities['rio'] = { first: s.now, last: s.now, visits: 1, nights: 2 };
    s.bookings.push({ id: 'b1', status: 'concluida', price: 300, boughtAt: s.now, actualArrive: s.now, actualDepart: s.now, option: { mode: 'aviao', fromCity: 'itapetininga', toCity: 'rio', distanceKm: 600 } } as unknown as TravelBooking);
    ensureMemories(s).push({ id: 'm1', key: 'x', t: s.now, category: 'viagem', title: 'Dia no Rio', desc: '', place: 'Rio de Janeiro', art: '🏖️', hue: 1, details: [] });
    const { places, routes } = buildPlaces(s);
    const rio = places.find((p) => p.cityId === 'rio')!;
    expect(rio.spots).toHaveLength(1);
    expect(rio.trips).toHaveLength(1);
    expect(rio.memories).toHaveLength(1);
    expect(rio.nights).toBe(2);
    expect(rio.spent).toBeGreaterThanOrEqual(300);
    expect(matchesFilter(rio, 'passeio')).toBe(true);
    expect(matchesFilter(rio, 'estadio')).toBe(false);
    expect(routes).toHaveLength(1);
    const sp = places.find((p) => p.stadiums.length)!;
    expect(sp.stadiums[0].visits).toBe(1);
    const st = placeStats(s, places);
    expect(st.km).toBe(600);
    expect(st.brStates).toContain('RJ');
  });

  it('save antigo com ids desconhecidos não quebra', () => {
    const s = createGame(input);
    ensureVoyage(s).cities['nao-existe'] = { first: 0, last: 0, visits: 1, nights: 0 };
    ensureTourism(s).visits.push({ spotId: 'nada:nada', t: 0, with: 0 });
    expect(() => buildPlaces(s)).not.toThrow();
  });

  it('todo país do jogo tem forma no mapa-múndi e todo estado brasileiro tem desenho', () => {
    const names = new Set(WORLD_PATHS.map((c) => c.name));
    for (const c of new Set(CITIES.map((x) => x.country))) expect(names.has(COUNTRY_GEO[c]), c).toBe(true);
    const siglas = new Set(BRAZIL_STATES.map((x) => x.sigla));
    for (const c of CITIES.filter((x) => x.country === 'Brasil')) expect(siglas.has(c.state), c.state).toBe(true);
  });
});
