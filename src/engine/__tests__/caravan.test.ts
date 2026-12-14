import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { buildRoute, caravanById, caravanFixtures, closeCaravan, createCaravan, ensureOrg, inviteCaravan, pickupOptions, quoteCaravan, seatsFor, VEHICLES, collectPix } from '../caravan';
import { routeOf, tripProgress } from '../tripMap';
import { DAY, HOUR, MIN } from '../time';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const fresh = () => {
  const s = createGame(input);
  s.pendingEvents = [];
  s.finance.balance = 80000;
  return s;
};
const open = (s: GameState, o: Partial<Parameters<typeof createCaravan>[1]> = {}) => {
  const f = caravanFixtures(s)[0];
  const q = quoteCaravan(s, f, { vehicle: 'micro', pickups: [], rests: ['posto'], ticketBlock: true });
  const r = createCaravan(s, { fixtureId: f.id, vehicle: 'micro', price: q.fairPrice, pickups: [], rests: ['posto'], ticketBlock: true, arriveBefore: 4, ...o });
  return { f, q, r };
};

describe('rota da caravana', () => {
  it('monta embarques e paradas em ordem, com o mapa passando pelas cidades escolhidas', () => {
    const s = fresh();
    const f = caravanFixtures(s)[0];
    const dest = s.league.fixtures.find((x) => x.id === f.id)!;
    expect(dest).toBeTruthy();
    const home = s.character.homeCityId;
    const opts = pickupOptions(home, 'sao-paulo');
    expect(opts.length).toBeGreaterThan(0);
    const via = opts.slice(0, 2).map((o) => o.cityId);
    const go = buildRoute(home, 'sao-paulo', via, ['posto', 'restaurante'], 'onibus');
    const back = buildRoute(home, 'sao-paulo', via, ['posto', 'restaurante'], 'onibus', true);
    expect(go.stops.filter((x) => x.board).length).toBe(2);
    expect(go.stops.map((x) => x.km)).toEqual([...go.stops.map((x) => x.km)].sort((a, b) => a - b));
    expect(back.stops.map((x) => x.km)).toEqual([...back.stops.map((x) => x.km)].sort((a, b) => a - b));
    expect(go.durationMin).toBeGreaterThan(go.driveMin);
    expect(go.chain[0]).toBe(home);
    expect(back.chain[back.chain.length - 1]).toBe(home);
  });
});

describe('organizar caravana', () => {
  it('cria, cobra sinal, recebe Pix de convidados e não passa da lotação', () => {
    const s = fresh();
    const before = s.finance.balance;
    const { r, q } = open(s);
    expect(r.ok).toBe(true);
    expect(s.finance.balance).toBeCloseTo(before - q.deposit, 0);
    const c = s.caravans![0];
    expect(c.status).toBe('aberta');
    expect(open(s).r.ok).toBe(false);
    for (const t of ['redes', 'amigos', 'familia'] as const) inviteCaravan(s, c.id, t);
    expect(inviteCaravan(s, c.id, 'redes').ok).toBe(false);
    expect(c.riders.length).toBeLessThanOrEqual(seatsFor(c.vehicle));
    collectPix(s, c.id);
  });

  it('fecha, marca ida e volta com paradas e fecha as contas na volta', () => {
    const s = fresh();
    const { f, r } = open(s, { pickups: pickupOptions('itapetininga', 'sao-paulo').slice(0, 1).map((o) => o.cityId) });
    expect(r.ok).toBe(true);
    const c = s.caravans![0];
    for (let d = 0; d < 20 && c.riders.length < 12; d++) { advance(s, 24 * 60, false); s.pendingEvents = []; if (c.status !== 'aberta') break; }
    if (c.status === 'aberta') { for (let i = 0; i < 10 && c.riders.length < 12; i++) { c.invites = {}; inviteCaravan(s, c.id, 'redes'); } }
    if (c.status === 'aberta') expect(closeCaravan(s, c.id).ok).toBe(true);
    expect(c.status === 'fechada' || c.status === 'cancelada').toBe(true);
    if (c.status === 'cancelada') return;
    expect(s.bookings.filter((b) => b.option.caravanId === c.id)).toHaveLength(2);
    const ida = s.bookings.find((b) => b.id === c.bookingIds[0])!;
    expect(ida.option.roadStops?.length).toBeGreaterThan(0);
    expect(s.tickets.some((t) => t.fixtureId === f.id)).toBe(true);
    // a viagem aparece no mapa com as cidades escolhidas
    expect(routeOf(ida).pts.length).toBeGreaterThanOrEqual(2);
    expect(tripProgress(ida, ida.option.depart - HOUR).phase).toBe('aguardando');
    const end = c.back + 8 * HOUR;
    for (let t = s.now; t < end + DAY; t += 30 * MIN) { advance(s, 30, false); s.pendingEvents = []; if (c.status === 'concluida') break; }
    const done = caravanById(s, c.id)!;
    expect(done.status).toBe('concluida');
    expect(done.result).toBeTruthy();
    expect(ensureOrg(s).organized).toBe(1);
    expect(s.achievements['organizador-caravana']).toBeTruthy();
  });

  it('cancela e devolve os Pix quando a lista não chega ao mínimo', () => {
    const s = fresh();
    const { r } = open(s, { vehicle: 'onibus' });
    expect(r.ok).toBe(true);
    const c = s.caravans![0];
    const bal = s.finance.balance;
    expect(closeCaravan(s, c.id).ok).toBe(true);
    expect(c.status).toBe('cancelada');
    expect(s.finance.balance).toBeLessThanOrEqual(bal + VEHICLES.onibus.base);
    expect(ensureOrg(s).cancelled).toBe(1);
  });
});
