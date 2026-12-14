import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { resolveEvent } from '../events';
import { advance } from '../sim';
import { caravansFor } from '../travel';
import { bookTransport } from '../actions';
import { ensureFanTrip, passengerTick, resolveStayEvent, stadiumsHere, stayCheckIn, takeTour, tourBlock, TOUR_KINDS } from '../fanTrip';
import { DAY, HOUR, startOfDay } from '../time';
import type { GameState, Stay } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const fresh = () => { const s = createGame(input); s.pendingEvents = []; s.finance.balance = 90000; return s; };
const noop = () => undefined;

describe('passageiro de caravana', () => {
  it('dispara eventos no corredor e eles resolvem com consequências', () => {
    const s = fresh();
    const f = s.league.fixtures.find((x) => !x.played && x.away === 'corinthians' && caravansFor(s, x).length) ?? s.league.fixtures.find((x) => !x.played && caravansFor(s, x).length);
    expect(f).toBeTruthy();
    const o = caravansFor(s, f!)[0];
    const res = bookTransport(s, o, { passengers: 1, companions: [], seats: [o.seatsTotal ? 47 : 1], travelClass: '', baggage: '', pay: { type: 'saldo' } });
    if (!res.ok) throw new Error(res.msg);
    const b = s.bookings.find((x) => x.option.id.endsWith('-ida'))!;
    s.now = b.option.depart;
    b.status = 'em-andamento'; b.actualDepart = b.option.depart; b.actualArrive = b.option.arrive;
    passengerTick(s, b, b.actualArrive);
    expect(b.stopsDone).toBe(2);
    expect(s.pendingEvents.length).toBe(2);
    for (const ev of [...s.pendingEvents]) {
      const first = ev.options![0].action;
      const msg = resolveEvent(s, ev.id, first, noop);
      expect(msg.length).toBeGreaterThan(0);
    }
    expect(s.pendingEvents.length).toBe(0);
  });
  it('contato na estrada vira pessoa na lista social', () => {
    const s = fresh();
    s.rng = 12345 as never;
    const n = s.people.length;
    for (let i = 0; i < 12 && s.people.length === n; i++) {
      s.pendingEvents = [{ id: 'e1', t: s.now, title: 'x', emoji: 'x', body: '', options: [], data: {} } as never];
      resolveEvent(s, 'e1', 'passag:lanche', noop);
    }
    expect(s.people.length).toBeGreaterThan(n);
    expect(ensureFanTrip(s).friends.length).toBeGreaterThan(0);
  });
});

describe('perrengue de hospedagem', () => {
  const mkStay = (kind: Stay['kind']): Stay => ({ id: 'st1', cityId: 'rio', name: 'Hotel X — Rio de Janeiro', kind, neighborhood: 'Centro', distanceKm: 5, checkIn: 0, checkOut: 0, guests: 1, nightly: 200, total: 400, rating: 3.5, status: 'ativa' });
  it('só rola fora de casa e todas as escolhas resolvem', () => {
    const s = fresh();
    const st = mkStay('hotel'); s.stays.push(st);
    stayCheckIn(s, st);
    expect(s.pendingEvents.length).toBe(0); // está em casa
    s.location.cityId = 'rio';
    let got = 0;
    for (let i = 0; i < 40 && !got; i++) { stayCheckIn(s, st); got = s.pendingEvents.length; s.now += DAY; }
    expect(got).toBeGreaterThan(0);
    const ev = s.pendingEvents[0];
    for (const o of ev.options!) {
      const t = fresh(); t.location.cityId = 'rio'; t.stays.push({ ...st });
      const msg = resolveStayEvent(t, o.action, ev.data);
      expect(typeof msg).toBe('string');
    }
  });
  it('overbooking: hostel de emergência reembolsa e troca a reserva', () => {
    const s = fresh(); s.location.cityId = 'rio';
    const st = mkStay('hotel'); st.checkIn = startOfDay(s.now); st.checkOut = st.checkIn + DAY * 2; s.stays.push(st);
    const bal = s.finance.balance;
    resolveStayEvent(s, 'hosp:hostel', { stayId: 'st1' });
    expect(s.stays[0].kind).toBe('hostel');
    expect(s.finance.balance).not.toBe(bal);
    expect(ensureFanTrip(s).mishaps).toBe(1);
  });
});

describe('estádios com história', () => {
  const toSP = (s: GameState) => { s.location.cityId = 'sao-paulo'; s.now = startOfDay(s.now) + 10 * HOUR; s.activity = null; };
  it('lista estádios da cidade e faz o tour, cobrando e criando memória', () => {
    const s = fresh(); toSP(s);
    s.league.fixtures.forEach((f) => { f.kickoff = s.now + 40 * DAY; });
    const list = stadiumsHere(s);
    expect(list.map((x) => x.name)).toContain('Neo Química Arena');
    const bal = s.finance.balance;
    const r = takeTour(s, 'Neo Química Arena', 'completo', 2);
    expect(r.ok).toBe(true);
    expect(s.finance.balance).toBeLessThan(bal);
    expect(s.activity?.until).toBeGreaterThan(s.now);
    expect(ensureFanTrip(s).tours['Neo Química Arena'].count).toBe(1);
    expect(s.memories?.some((m) => m.key === 'tour:Neo Química Arena')).toBe(true);
    const q = s.pendingEvents.find((e) => e.options?.[0].action.startsWith('tour:resp'));
    expect(q).toBeTruthy();
    const right = q!.options!.find((o) => o.action.endsWith(':1'))!;
    resolveEvent(s, q!.id, right.action, noop);
    expect(ensureFanTrip(s).tours['Neo Química Arena'].trivia).toBe(1);
  });
  it('bloqueia em dia de jogo, fora do horário e longe da cidade', () => {
    const s = fresh(); toSP(s);
    const f = s.league.fixtures.find((x) => !x.played && x.home === 'corinthians')!;
    f.kickoff = s.now + 5 * HOUR;
    const info = stadiumsHere(s).find((x) => x.name === 'Neo Química Arena')!;
    expect(tourBlock(s, info, 'visita')).toMatch(/jogo/);
    f.kickoff = s.now + 30 * DAY;
    s.now = startOfDay(s.now) + 19 * HOUR;
    expect(tourBlock(s, info, 'visita')).toMatch(/9h/);
    s.now = startOfDay(s.now) + 10 * HOUR; s.location.cityId = 'rio';
    expect(takeTour(s, 'Neo Química Arena', 'visita').ok).toBe(false);
    expect(Object.keys(TOUR_KINDS).length).toBe(3);
  });
  it('avança o relógio sem quebrar durante o tour', () => {
    const s = fresh(); toSP(s);
    s.league.fixtures.forEach((f) => { f.kickoff = s.now + 40 * DAY; });
    takeTour(s, 'Neo Química Arena', 'visita');
    advance(s, 120, false);
    expect(s.activity === null || s.activity.until <= s.now).toBe(true);
  });
});
