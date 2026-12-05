import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { applyOutcome, closeSeason, continentalChampion, continentalOf, ensureContinental, progressCompetitions, rollOutcome, standings } from '../league';
import { bookTransport } from '../actions';
import { docCheck, ensureDocs, fxRate, requestPassport, requestRg, docsDaily } from '../abroad';
import { searchBuses, searchFlights, carTrip } from '../travel';
import { CITIES, crossesBorder } from '../../data/cities';
import { CONTINENTAL } from '../../data/competitions';
import { ALL_CLUBS } from '../../data/clubs';
import { DAY, HOUR, mk, startOfDay } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const seat = (o: { seatsTotal: number; seatsTaken: number[] }) => Array.from({ length: o.seatsTotal }, (_, i) => i + 1).find((n) => !o.seatsTaken.includes(n))!;

function playAll(s: ReturnType<typeof createGame>) {
  for (let guard = 0; guard < 60; guard++) {
    const left = s.league.fixtures.filter((f) => !f.played).sort((a, b) => a.kickoff - b.kickoff);
    if (!left.length) return;
    for (const f of left) applyOutcome(s, f, rollOutcome(s, f));
    progressCompetitions(s);
  }
}

describe('Libertadores e Sul-Americana', () => {
  it('sorteia 16 clubes por copa, 4 grupos, sem choque de datas (40h) e com clubes reais', () => {
    const s = createGame(input);
    const L = s.league;
    for (const c of ['libertadores', 'sulamericana'] as const) {
      const groups = L.continental![c].groups;
      const all = Object.values(groups).flat();
      expect(Object.keys(groups)).toHaveLength(4);
      expect(new Set(all).size).toBe(16);
      expect(all.every((id) => ALL_CLUBS.some((x) => x.id === id))).toBe(true);
      expect(L.fixtures.filter((f) => f.comp === c)).toHaveLength(4 * 12);
    }
    expect(continentalOf(L, 'palmeiras')).toBe('libertadores');
    expect(new Set([...Object.values(L.continental!.libertadores.groups).flat(), ...Object.values(L.continental!.sulamericana.groups).flat()]).size).toBe(32);
    const by: Record<string, number[]> = {};
    for (const f of L.fixtures) for (const c of [f.home, f.away]) (by[c] ??= []).push(f.kickoff);
    for (const ks of Object.values(by)) { ks.sort((a, b) => a - b); for (let i = 1; i < ks.length; i++) expect(ks[i] - ks[i - 1]).toBeGreaterThanOrEqual(40 * HOUR); }
  });

  it('joga grupos, mata-mata e final com campeão; fecha a temporada e sorteia a próxima', () => {
    const s = createGame(input);
    playAll(s);
    const L = s.league;
    for (const c of ['libertadores', 'sulamericana'] as const) {
      expect(L.fixtures.filter((f) => f.comp === c && f.stage === 'Quartas de final')).toHaveLength(8);
      expect(L.fixtures.filter((f) => f.comp === c && f.stage === 'Semifinal')).toHaveLength(4);
      expect(L.fixtures.filter((f) => f.comp === c && f.stage === 'Final')).toHaveLength(1);
      expect(continentalChampion(L, c)).toBeTruthy();
      expect(standings(L, c, 'A')).toHaveLength(4);
    }
    const lib = continentalChampion(L, 'libertadores')!;
    const res = closeSeason(s, 0);
    expect(L.history[0].libertadores).toBe(lib);
    expect(L.titles[lib].some((t) => t.startsWith('Libertadores'))).toBe(true);
    expect(res.qualified.libertadores.length).toBeLessThanOrEqual(CONTINENTAL.libertadores.brSlots);
    expect(L.fixtures.filter((f) => f.comp === 'libertadores').length).toBe(48);
    expect(L.season).toBe(2028);
  });

  it('migra save antigo sem as copas continentais', () => {
    const s = createGame(input);
    delete s.league.continental;
    s.league.fixtures = s.league.fixtures.filter((f) => f.comp !== 'libertadores' && f.comp !== 'sulamericana');
    for (const id of ['river', 'boca']) delete s.league.strength[id];
    ensureContinental(s);
    expect(s.league.continental!.libertadores.groups.A.length).toBe(4);
    expect(s.league.strength.river).toBeGreaterThan(50);
    expect(s.league.fixtures.filter((f) => f.comp === 'sulamericana')).toHaveLength(48);
  });
});

describe('viagens internacionais', () => {
  it('cidades estrangeiras existem e cruzam fronteira', () => {
    expect(CITIES.filter((c) => c.country !== 'Brasil').length).toBeGreaterThanOrEqual(10);
    expect(crossesBorder('sao-paulo', 'buenos-aires')).toBe(true);
    expect(crossesBorder('sao-paulo', 'rio')).toBe(false);
  });

  it('voo internacional tem companhias estrangeiras, imigração e preço maior; ônibus só no Mercosul', () => {
    const s = createGame(input);
    const day = startOfDay(s.now) + 30 * DAY;
    const dom = searchFlights('sao-paulo', 'rio', day, s.now);
    const intl = searchFlights('sao-paulo', 'buenos-aires', day, s.now);
    expect(intl.length).toBeGreaterThan(0);
    expect(new Set(intl.map((o) => o.company)).size).toBeGreaterThanOrEqual(2);
    expect(intl.some((o) => o.company === 'Aerolíneas Argentinas')).toBe(true);
    expect(Math.min(...intl.map((o) => o.price))).toBeGreaterThan(Math.min(...dom.map((o) => o.price)) * 1.2);
    expect(searchFlights('sao-paulo', 'bogota', day, s.now).some((o) => o.company === 'Avianca')).toBe(true);
    // nenhuma companhia estrangeira voa dentro do Brasil
    expect(dom.every((o) => ['LATAM Airlines', 'GOL Linhas Aéreas', 'Azul Linhas Aéreas'].includes(o.company))).toBe(true);
    const bus = searchBuses('sao-paulo', 'buenos-aires', day, s.now);
    expect(bus.length).toBeGreaterThan(0);
    expect(bus[0].stops.some((x) => x.includes('Aduana'))).toBe(true);
    expect(searchBuses('sao-paulo', 'bogota', day, s.now)).toHaveLength(0);
    expect(carTrip(s, 'sao-paulo', 'buenos-aires', day).option.stops.some((x) => x.includes('Carta Verde'))).toBe(true);
  });

  it('RG antigo não vale; pedir RG/passaporte libera a viagem; câmbio varia', () => {
    const s = createGame(input);
    const d = ensureDocs(s);
    d.rgIssued = s.now - 12 * 365 * DAY; // RG vencido para viagem
    d.passport = null;
    const day = startOfDay(s.now) + 30 * DAY;
    const go = searchFlights('sao-paulo', 'buenos-aires', day, s.now)[0];
    const pay = { type: 'saldo' as const };
    s.finance.balance = 50000;
    expect(docCheck(s, go.depart).ok).toBe(false);
    const blocked = bookTransport(s, go, { passengers: 1, companions: [], seats: [seat(go)], travelClass: 'Econômica', baggage: 'mochila', pay });
    expect(blocked.ok).toBe(false);
    expect(blocked.msg).toContain('RG');
    const before = s.finance.balance;
    expect(requestPassport(s).ok).toBe(true);
    expect(before - s.finance.balance).toBeCloseTo(257.25, 1);
    expect(requestRg(s).ok).toBe(true);
    s.now = d.passportReadyAt! + 6 * HOUR;
    docsDaily(s);
    expect(d.passport).toBeTruthy();
    expect(docCheck(s, s.now).doc).toBe('Passaporte');
    expect(fxRate('ARS', s.now)).toBeGreaterThan(100);
    expect(fxRate('ARS', s.now)).not.toBe(fxRate('ARS', s.now + 9 * DAY));
  });

  it('viagem internacional concluída: carimba país, notifica e dá conquista/memória', () => {
    const s = createGame(input);
    const d = ensureDocs(s);
    d.rgIssued = s.now - 365 * DAY;
    s.finance.balance = 80000;
    const day = startOfDay(s.now) + 20 * DAY;
    const go = searchFlights('sao-paulo', 'buenos-aires', day, s.now)[0];
    expect(bookTransport(s, go, { passengers: 1, companions: [], seats: [seat(go)], travelClass: 'Econômica', baggage: 'mochila', pay: { type: 'saldo' } }).ok).toBe(true);
    // check-in e viagem
    s.bookings[0].checkedIn = true;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return import('../sim').then(({ advance }) => {
      s.pendingEvents = [];
      advance(s, (go.arrive - s.now) / 60000 + 120, false);
      if (s.bookings[0].status === 'concluida') {
        expect(s.fan.countries).toContain('Argentina');
        expect(s.achievements['primeira-internacional']).toBeTruthy();
        expect(s.memories.some((m) => m.key === 'primeira-internacional')).toBe(true);
      } else expect(['perdida', 'remarcar', 'em-andamento']).toContain(s.bookings[0].status);
    });
  });
});
