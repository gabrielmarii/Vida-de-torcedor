import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { bookTransport } from '../actions';
import { advance } from '../sim';
import { carTrip, searchBuses, searchFlights } from '../travel';
import { pointAt, projectionFor, routeOf, tripProgress } from '../tripMap';
import { DAY, MIN, mk, startOfDay } from '../time';
import type { TransportOption } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const seat = (o: { seatsTotal: number; seatsTaken: number[] }) => Array.from({ length: o.seatsTotal }, (_, i) => i + 1).find((n) => !o.seatsTaken.includes(n))!;
const book = (s: ReturnType<typeof createGame>, o: TransportOption) =>
  bookTransport(s, o, { passengers: 1, companions: [], seats: o.mode === 'carro' ? [] : [seat(o)], travelClass: 'Econômica', baggage: 'mochila', pay: { type: 'saldo' } });

describe('mapa da viagem', () => {
  it('rota de estrada passa por cidades do caminho e termina no destino', () => {
    const s = createGame(input);
    const o = searchBuses('sao-paulo', 'salvador', startOfDay(s.now) + 3 * DAY, s.now)[0];
    expect(book(s, o).ok).toBe(true);
    const r = routeOf(s.bookings[0]);
    expect(r.air).toBe(false);
    expect(r.pts[0].name).toBe('São Paulo');
    expect(r.pts[r.pts.length - 1].name).toBe('Salvador');
    expect(r.pts.length).toBeGreaterThan(2);
    expect(r.pts.every((p, i) => i === 0 || p.at >= r.pts[i - 1].at)).toBe(true);
    const mid = pointAt(r, 0.5);
    expect(mid.lat).toBeLessThan(-12);
    const { project } = projectionFor(r, 340, 200);
    for (const p of r.pts) { const q = project(p.lat, p.lon); expect(q.x).toBeGreaterThanOrEqual(0); expect(q.x).toBeLessThanOrEqual(340); expect(q.y).toBeGreaterThanOrEqual(0); expect(q.y).toBeLessThanOrEqual(200); }
  });

  it('avança com o relógio, para nas paradas e chega em 100%', () => {
    const s = createGame(input);
    const o = searchBuses('sao-paulo', 'rio', startOfDay(s.now) + 3 * DAY, s.now).find((x) => x.roadStops!.length >= 2)!;
    expect(book(s, o).ok).toBe(true);
    const b = s.bookings[0];
    expect(tripProgress(b, s.now).phase).toBe('aguardando');
    advance(s, (o.depart - s.now) / MIN + 1, false);
    s.pendingEvents = [];
    if (b.status !== 'em-andamento') return; // 2% de chance de a empresa cancelar a viagem (sorteio)
    const st = o.roadStops![0];
    let last = 0;
    let sawStop = false;
    let sawMoving = false;
    for (let i = 0; i < 400 && b.status === 'em-andamento'; i++) {
      advance(s, 15, false);
      s.pendingEvents = [];
      const p = tripProgress(b, s.now);
      expect(p.frac).toBeGreaterThanOrEqual(last - 1e-9);
      last = p.frac;
      if (p.phase === 'parado') { sawStop = true; expect(p.stopped!.stop.id).toBeDefined(); expect(Math.abs(p.km - st.km)).toBeLessThan(o.distanceKm * 0.6); expect(p.where).toContain('Parado'); }
      if (p.phase === 'andando') { sawMoving = true; expect(p.speedKmh).toBeGreaterThan(30); expect(p.kmLeft).toBeLessThanOrEqual(o.distanceKm); }
    }
    expect(sawStop && sawMoving).toBe(true);
    const end = tripProgress(b, s.now);
    expect(end.phase).toBe('chegou');
    expect(end.frac).toBe(1);
    expect(end.kmLeft).toBe(0);
  });

  it('parado, a fração fica na posição da parada', () => {
    const s = createGame(input);
    const o = searchBuses('sao-paulo', 'rio', startOfDay(s.now) + 3 * DAY, s.now).find((x) => x.roadStops!.length >= 1)!;
    book(s, o);
    advance(s, (o.depart - s.now) / MIN + 1, false);
    const b = s.bookings[0];
    if (b.status !== 'em-andamento') return; // viagem cancelada pelo sorteio
    const st = o.roadStops![0];
    const mid = b.actualDepart + (st.atMin + 5) * MIN;
    const p = tripProgress(b, mid);
    expect(p.phase).toBe('parado');
    expect(p.frac).toBeCloseTo(st.km / o.distanceKm, 5);
    expect(p.stopped!.minutesLeft).toBeLessThanOrEqual(st.minutes);
    expect(p.next?.stop.id).not.toBe(st.id);
  });

  it('avião: arco, sem paradas de estrada, chega em 100%', () => {
    const s = createGame(input);
    const o = searchFlights('sao-paulo', 'recife', startOfDay(s.now) + 3 * DAY, s.now)[0];
    expect(book(s, o).ok).toBe(true);
    const b = s.bookings[0];
    expect(routeOf(b).air).toBe(true);
    advance(s, (o.depart - s.now) / MIN + 1, false);
    s.pendingEvents = [];
    advance(s, 60, false);
    const p = tripProgress(b, s.now);
    // voo pode sair atrasado (atraso sorteado)
    expect(['aguardando', 'andando', 'parado', 'chegou']).toContain(p.phase);
    expect(p.kmLeft).toBeLessThanOrEqual(o.distanceKm);
    advance(s, 20 * 60, false);
    expect(tripProgress(b, s.now).phase).toBe('chegou');
  });

  it('carro: progresso passa pelas paradas planejadas', () => {
    const s = createGame(input);
    s.car = { id: 'x', name: 'Carro', kmPerL: 12, tank: 50, fuel: 50, condition: 90, km: 1000, price: 0 } as never;
    const t = carTrip(s, 'sao-paulo', 'rio', startOfDay(s.now) + 2 * DAY + 8 * 3600000, undefined, ['descanso']);
    expect(book(s, t.option).ok).toBe(true);
    advance(s, (t.option.depart - s.now) / MIN + 5, false);
    const b = s.bookings[0];
    const p = tripProgress(b, b.actualDepart + 30 * MIN);
    expect(p.phase).toBe('andando');
    expect(p.minutesLeft).toBeGreaterThan(0);
  });
});
