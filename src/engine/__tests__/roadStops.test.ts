import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { bookTransport } from '../actions';
import { advance } from '../sim';
import { resolveEvent } from '../events';
import { carTrip, searchBuses } from '../travel';
import { busStopCount, carRoadStops, carStopSlotCount, longestStretchMin, TIRING_STRETCH_MIN } from '../roadStops';
import { roadKm } from '../../data/cities';
import { DAY, HOUR, MIN, mk, startOfDay } from '../time';
import type { TransportOption } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const seat = (o: { seatsTotal: number; seatsTaken: number[] }) => Array.from({ length: o.seatsTotal }, (_, i) => i + 1).find((n) => !o.seatsTaken.includes(n))!;

describe('paradas de estrada', () => {
  it('ônibus: curta sem parada; longa tem 1, 2 ou 3 conforme a distância', () => {
    expect(busStopCount(100)).toBe(0);
    expect(busStopCount(300)).toBe(1);
    expect(busStopCount(600)).toBe(2);
    expect(busStopCount(1500)).toBe(3);
    const s = createGame(input);
    const day = startOfDay(s.now) + 3 * DAY;
    const short = searchBuses('sao-paulo', 'campinas', day, s.now);
    expect(short.length).toBeGreaterThan(0);
    expect(short.every((o) => (o.roadStops ?? []).length === 0)).toBe(true);
    const long = searchBuses('sao-paulo', 'salvador', day, s.now);
    expect(long.length).toBeGreaterThan(0);
    for (const o of long) {
      expect(o.roadStops!.length).toBe(busStopCount(roadKm('sao-paulo', 'salvador')));
      expect(o.roadStops!.every((x) => x.minutes >= 15 && x.minutes <= 30)).toBe(true);
      expect(o.stops.length).toBe(o.roadStops!.length);
    }
  });

  it('o tempo parado entra na chegada do ônibus', () => {
    const s = createGame(input);
    const day = startOfDay(s.now) + 3 * DAY;
    const o = searchBuses('sao-paulo', 'rio', day, s.now)[0];
    const km = roadKm('sao-paulo', 'rio');
    const parked = o.roadStops!.reduce((a, x) => a + x.minutes, 0);
    expect(Math.abs((o.arrive - o.depart) / MIN - ((km / 68) * 60 + parked))).toBeLessThanOrEqual(3);
  });

  it('carro: viagem curta não tem ponto de parada; longa tem e o tempo entra', () => {
    expect(carStopSlotCount(120)).toBe(0);
    expect(carStopSlotCount(1000)).toBeGreaterThanOrEqual(3);
    const s = createGame(input);
    const day = startOfDay(s.now) + 3 * DAY;
    const direto = carTrip(s, 'sao-paulo', 'salvador', day, undefined, Array(8).fill(null));
    const todas = carTrip(s, 'sao-paulo', 'salvador', day, undefined, Array(8).fill('cidade'));
    expect(direto.option.roadStops).toHaveLength(0);
    expect(todas.option.roadStops!.length).toBeGreaterThan(0);
    expect(todas.durationMin).toBeGreaterThan(direto.durationMin + 60);
    expect(todas.option.arrive).toBeGreaterThan(direto.option.arrive);
    // sem escolha: o jogo sugere um posto por ponto
    const auto = carRoadStops('sao-paulo', 'salvador', roadKm('sao-paulo', 'salvador'));
    expect(auto.every((x) => x.kind === 'posto' && x.auto)).toBe(true);
  });

  it('carro sem parada em viagem longa deixa o motorista cansado', () => {
    const km = roadKm('sao-paulo', 'salvador');
    expect(longestStretchMin(km, [])).toBeGreaterThan(TIRING_STRETCH_MIN);
    expect(longestStretchMin(km, carRoadStops('sao-paulo', 'salvador', km, Array(8).fill('posto')))).toBeLessThan(TIRING_STRETCH_MIN);
  });

  function bookBus() {
    const s = createGame(input);
    const day = startOfDay(s.now) + 3 * DAY;
    const o = searchBuses('sao-paulo', 'rio', day, s.now).find((x) => x.roadStops!.length >= 2) as TransportOption;
    const r = bookTransport(s, o, { passengers: 1, companions: [], seats: [seat(o)], travelClass: '', baggage: '', pay: { type: 'saldo' } });
    expect(r.ok).toBe(true);
    return { s, o };
  }

  it('ônibus: cada parada abre uma escolha; lanche gasta dinheiro e mata a fome', () => {
    const { s, o } = bookBus();
    advance(s, ((o.depart - s.now) / MIN) + 1, false);
    s.needs.satiety = 30;
    s.needs.energy = 60;
    const b = s.bookings[s.bookings.length - 1];
    expect(b.status).toBe('em-andamento');
    // anda até a primeira parada (para quando abre a escolha)
    const first = o.roadStops![0];
    s.pendingEvents = [];
    advance(s, first.atMin + 30, false);
    const ev = s.pendingEvents.find((e) => e.data?.stopId === first.id)!;
    expect(ev.options.map((x) => x.action)).toEqual(['parada:wc', 'parada:lanche', 'parada:refeicao', 'parada:ficar']);
    expect(b.stopsDone).toBeGreaterThanOrEqual(1);
    const bal = s.finance.balance;
    const sat = s.needs.satiety;
    const msg = resolveEvent(s, ev.id, 'parada:refeicao', () => {});
    expect(msg).toContain('Prato feito');
    expect(s.finance.balance).toBeLessThan(bal);
    expect(s.needs.satiety).toBeGreaterThan(sat + 30);
    expect(b.stopLog).toHaveLength(1);
    // as outras paradas e a chegada
    advance(s, 24 * 60, false);
    expect(b.status).toBe('concluida');
    expect(b.stopsDone).toBe(o.roadStops!.length);
  });

  it('carro: paradas escolhidas acontecem sozinhas, cobram comida e dão descanso', () => {
    const s = createGame(input);
    s.car = { id: 'x', name: 'Carro', kmPerL: 12, tank: 50, fuel: 50, condition: 90, km: 1000, price: 0 } as never;
    const day = startOfDay(s.now) + 2 * DAY;
    const t = carTrip(s, 'sao-paulo', 'rio', day + 8 * HOUR, undefined, ['restaurante']);
    expect(t.option.roadStops!.length).toBe(carStopSlotCountOf(t.km));
    const r = bookTransport(s, t.option, { passengers: 1, companions: [], seats: [], travelClass: '', baggage: '', pay: { type: 'saldo' } });
    expect(r.ok).toBe(true);
    advance(s, ((t.option.depart - s.now) / MIN) + 5, false);
    s.needs.satiety = 20;
    advance(s, 24 * 60, false);
    const b = s.bookings[s.bookings.length - 1];
    expect(b.status).toBe('concluida');
    expect(b.stopLog!.length).toBe(t.option.roadStops!.length);
    expect((s.food?.log ?? []).some((l) => l.desc.includes('Restaurante') && l.cost > 0)).toBe(true);
  });
});

const carStopSlotCountOf = (km: number) => carStopSlotCount(km);
