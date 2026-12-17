import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { describeNow } from '../narration';
import { bookTransport } from '../actions';
import { searchFlights } from '../travel';
import { clashesFor, fitsHours, isOpenAt, scheduleVisit, scheduledVisits, tourismStats, tripWindows, visitNow, freeSlots } from '../tourism';
import { spotById, SPOTS } from '../../data/attractions';
import { CITIES } from '../../data/cities';
import { DAY, HOUR, MIN, mk, startOfDay, weekday } from '../time';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

/** Próxima terça às 10h (museus abertos). */
function tuesday10(s: GameState) {
  let d = startOfDay(s.now) + DAY;
  while (weekday(d) !== 2) d += DAY;
  return d + 10 * HOUR;
}

const seat = (o: { seatsTotal: number; seatsTaken: number[] }) => Array.from({ length: o.seatsTotal }, (_, i) => i + 1).find((n) => !o.seatsTaken.includes(n))!;

describe('pontos turísticos', () => {
  it('tem passeios em todas as cidades do jogo, com ids únicos', () => {
    for (const c of CITIES) expect(SPOTS.some((sp) => sp.cityId === c.id)).toBe(true);
    expect(new Set(SPOTS.map((x) => x.id)).size).toBe(SPOTS.length);
  });

  it('respeita horário de funcionamento e dia fechado', () => {
    const masp = spotById('sao-paulo:paulista-masp')!;
    const tue = mk(2027, 2, 2, 12); // terça
    expect(isOpenAt(masp, tue)).toBe(true);
    expect(isOpenAt(masp, tue - DAY)).toBe(false); // segunda
    expect(fitsHours(masp, mk(2027, 2, 2, 17))).toBe(false); // fecha antes de terminar
    const lapa = spotById('rio:lapa-bar')!;
    expect(isOpenAt(lapa, mk(2027, 2, 3, 1))).toBe(true); // madrugada
  });

  it('passeio agora: cobra, cansa, dá foto, lembrança, XP e conquista', () => {
    const s = createGame(input);
    s.pendingEvents = [];
    advance(s, (tuesday10(s) - s.now) / MIN, false);
    s.location.cityId = 'rio';
    s.needs.energy = 80;
    const bal = s.finance.balance;
    const xp = s.fan.xp;
    const res = visitNow(s, 'rio:cristo');
    expect(res.ok).toBe(true);
    expect(s.finance.balance).toBeLessThan(bal);
    expect(s.needs.energy).toBeLessThan(80);
    expect(s.fan.xp).toBeGreaterThan(xp);
    expect(s.phone.gallery[0].kind).toBe('turismo');
    expect(s.inventory.some((i) => i.category === 'lembranca')).toBe(true);
    expect(s.achievements['primeiro-passeio']).toBeTruthy();
    expect(s.activity?.kind).toBe('passeio');
    advance(s, 60, false);
    expect(describeNow(s).kind).toBe('passeio');
    expect(tourismStats(s).cities).toContain('rio');
  });

  it('não deixa passear em outra cidade nem agendar fora da viagem', () => {
    const s = createGame(input);
    s.pendingEvents = [];
    expect(visitNow(s, 'rio:cristo').ok).toBe(false);
    const t = tuesday10(s);
    expect(scheduleVisit(s, 'rio:cristo', t).ok).toBe(false);
  });

  it('agenda passeio na janela da viagem e detecta conflito com o voo', () => {
    const s = createGame(input);
    s.pendingEvents = [];
    const day = startOfDay(tuesday10(s));
    const go = searchFlights('sao-paulo', 'rio', day, s.now)[0];
    expect(go).toBeTruthy();
    expect(bookTransport(s, go, { passengers: 1, companions: [], seats: [seat(go)], travelClass: 'Econômica', baggage: 'mochila', pay: { type: 'saldo' } }).ok).toBe(true);
    const flights = searchFlights('rio', 'sao-paulo', day + 2 * DAY, s.now);
    const back = flights.find((o) => o.depart > day + 2 * DAY + 14 * HOUR) ?? flights[flights.length - 1];
    expect(bookTransport(s, back, { passengers: 1, companions: [], seats: [seat(back)], travelClass: 'Econômica', baggage: 'mochila', pay: { type: 'saldo' } }).ok).toBe(true);
    s.bookings.forEach((b) => { b.checkedIn = true; }); // sem sorteio de fila no balcão
    const w = tripWindows(s).find((x) => x.cityId === 'rio')!;
    expect(w).toBeTruthy();
    expect(w.leave?.option.id).toBe(back.id);
    expect(freeSlots(s, w).length).toBeGreaterThan(0);
    // um passeio que termina depois da saída para o aeroporto bate com o voo
    const sp = spotById('rio:copacabana')!;
    const late = back.depart - 60 * MIN;
    expect(clashesFor(s, sp, late).some((c) => c.hard)).toBe(true);
    // na manhã seguinte à chegada está livre
    const ok = scheduleVisit(s, 'rio:copacabana', day + DAY + 9 * HOUR);
    expect(ok.ok).toBe(true);
    expect(scheduledVisits(s).length).toBe(1);
    // e outro passeio por cima dele é recusado
    expect(scheduleVisit(s, 'rio:selaron', day + DAY + 10 * HOUR).ok).toBe(false);
    // o passeio acontece sozinho na hora marcada
    advance(s, (day + DAY + 9 * HOUR + 30 * MIN - s.now) / MIN, false);
    expect(s.location.cityId).toBe('rio');
    expect(s.tourism.visits.some((v) => v.spotId === 'rio:copacabana')).toBe(true);
  });
});
