import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { searchBuses, searchFlights, workFit } from '../travel';
import { moveCity } from '../actions';
import { mk, DAY } from '../time';
import { CITIES, roadKm } from '../../data/cities';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};

describe('cidades e Itapetininga como casa', () => {
  it('ids de cidade são únicos e há todas as capitais menos Macapá', () => {
    expect(new Set(CITIES.map((c) => c.id)).size).toBe(CITIES.length);
    expect(new Set(CITIES.filter((c) => c.country === 'Brasil').map((c) => c.state)).size).toBe(26);
  });

  it('Itapetininga → São Paulo: sem voo, com ônibus (inclui linha regional)', () => {
    const s = createGame(input);
    const day = s.now + 10 * DAY;
    expect(searchFlights('itapetininga', 'sao-paulo', day, s.now)).toHaveLength(0);
    const buses = searchBuses('itapetininga', 'sao-paulo', day, s.now);
    expect(buses.length).toBeGreaterThan(0);
    expect(buses[0].fromTerminal).toBe('Terminal Rodoviário de Itapetininga');
    expect(roadKm('itapetininga', 'sao-paulo')).toBeGreaterThan(150);
    expect(roadKm('itapetininga', 'sao-paulo')).toBeLessThan(210);
    // linha regional não aparece em rota que não atende
    expect(searchBuses('rio', 'sao-paulo', day, s.now).some((o) => o.company === 'Transpen')).toBe(false);
  });

  it('voo saindo de Itapetininga usa aeroporto de fora e conta a estrada até ele', () => {
    const s = createGame(input);
    const fl = searchFlights('itapetininga', 'salvador', s.now + 10 * DAY, s.now);
    expect(fl.length).toBeGreaterThan(0);
    for (const o of fl) expect(o.fromTransferMin).toBeGreaterThanOrEqual(130);
    expect(fl[0].fromTerminal).toContain('Itapetininga');
    // volta de Salvador para casa: chegada em casa inclui a estrada do aeroporto
    const back = searchFlights('salvador', 'itapetininga', s.now + 12 * DAY, s.now)[0];
    const fit = workFit(s, back);
    if (fit) expect(fit.arriveHome).toBeGreaterThanOrEqual(back.arrive + back.transferMin * 60000);
  });

  it('muda de cidade (save antigo em São Paulo volta para Itapetininga)', () => {
    const s = createGame({ ...input, homeCityId: 'sao-paulo' });
    const r = moveCity(s, 'itapetininga');
    expect(r.ok).toBe(true);
    expect(s.character.homeCityId).toBe('itapetininga');
    expect(s.location.cityId).toBe('itapetininga');
    expect(moveCity(s, 'itapetininga').ok).toBe(false);
  });
});
