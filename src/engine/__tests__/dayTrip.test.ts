import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { DAY, HOUR, mk, startOfDay } from '../time';
import { bookDayTrip, cancelDayTrip, checkDestinationAchievements, dayTripDestinations, ensureDayTrips, highlightEstimate, highlightStatus, highlightsProgress, nextDays, quoteDayTrip, suggestDaySpots, DAY_TRIP_MAX_KM } from '../dayTrip';
import { HIGHLIGHTS } from '../../data/highlights';
import { SPOTS, spotById } from '../../data/attractions';
import { CITIES, cityById } from '../../data/cities';
import { COUNTRIES } from '../../data/international';
import { searchBuses, searchFlights } from '../travel';
import { docCheck, ensureDocs } from '../abroad';
import { workFit } from '../travel';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

function fresh(over: Partial<NewGameInput> = {}) {
  const s = createGame({ ...input, ...over });
  s.pendingEvents = [];
  s.finance.balance = 100_000;
  s.rng = 4242;
  return s;
}

/** Primeiro dia (a partir de amanhã) sem expediente. */
function freeDay(s: GameState) {
  for (let i = 1; i < 14; i++) {
    const d = nextDays(s, 14)[i];
    if (!d.work) return d.day;
  }
  return startOfDay(s.now) + 3 * DAY;
}

describe('bate e volta', () => {
  it('lista só cidades próximas do Brasil, da mais perto para a mais longe', () => {
    const s = fresh();
    const list = dayTripDestinations(s);
    expect(list.length).toBeGreaterThan(3);
    expect(list.map((d) => d.cityId)).toContain('sorocaba');
    expect(list.map((d) => d.cityId)).toContain('sao-paulo');
    for (const d of list) {
      expect(d.km).toBeLessThanOrEqual(DAY_TRIP_MAX_KM);
      expect(cityById(d.cityId).country).toBe('Brasil');
    }
    expect(list.map((d) => d.km)).toEqual([...list.map((d) => d.km)].sort((a, b) => a - b));
    expect(list.some((d) => d.cityId === 'rio')).toBe(false);
  });

  it('cota ida de manhã e volta no mesmo dia, com custo, cansaço e passeios', () => {
    const s = fresh();
    const day = freeDay(s);
    const q = quoteDayTrip(s, { cityId: 'sao-paulo', date: day, mode: 'onibus', spots: suggestDaySpots('sao-paulo', 2), companions: [] });
    expect(q.blockers).toEqual([]);
    expect(q.go).toBeTruthy();
    expect(q.back).toBeTruthy();
    expect(q.go!.depart).toBeGreaterThanOrEqual(day + 4 * HOUR);
    expect(q.back!.depart).toBeGreaterThan(q.go!.arrive);
    expect(startOfDay(q.back!.depart - HOUR)).toBe(day);
    expect(q.minutesThere).toBeGreaterThan(120);
    expect(q.cost.total).toBe(q.cost.transport + q.cost.spots + q.cost.food);
    expect(q.energy).toBeGreaterThan(5);
    expect(['Leve', 'Cansativo', 'Puxado', 'Exaustivo']).toContain(q.fatigue.label);
    for (const p of q.plan) if (p.start) {
      expect(p.start).toBeGreaterThanOrEqual(q.arriveAt!);
      expect(p.start).toBeLessThan(q.leaveAt!);
    }
  });

  it('com trabalho, recomenda a volta que chega 9h antes do expediente', () => {
    const s = fresh({ jobId: 'vendedor' });
    expect(s.job).toBeTruthy();
    // a véspera de um dia de trabalho
    const days = nextDays(s, 14);
    const i = days.findIndex((d, k) => k > 0 && !d.work && days[k + 1]?.work);
    const day = i > 0 ? days[i].day : days[2].day;
    const q = quoteDayTrip(s, { cityId: 'sorocaba', date: day, mode: 'onibus', spots: [], companions: [] });
    expect(q.back).toBeTruthy();
    if (q.suggest.latestIdeal) {
      expect(q.back!.id).toBe(q.suggest.latestIdeal.o.id);
      expect(workFit(s, q.back!)!.level).toBe('ideal');
    }
  });

  it('avisa quando a ida cai no expediente', () => {
    const s = fresh({ jobId: 'vendedor' });
    const work = nextDays(s, 14).find((d, k) => k > 0 && d.work)!;
    const q = quoteDayTrip(s, { cityId: 'sao-paulo', date: work.day, mode: 'onibus', spots: [], companions: [] });
    expect(q.warnings.join(' ')).toMatch(/expediente|falta/);
  });

  it('carro sem carro próprio é bloqueado; longe demais também', () => {
    const s = fresh();
    s.car = null;
    const day = freeDay(s);
    expect(quoteDayTrip(s, { cityId: 'sorocaba', date: day, mode: 'carro', spots: [], companions: [] }).blockers.join(' ')).toMatch(/carro/);
    expect(quoteDayTrip(s, { cityId: 'rio', date: day, mode: 'onibus', spots: [], companions: [] }).blockers.join(' ')).toMatch(/longe demais/);
  });

  it('reserva ida e volta, agenda os passeios, viaja e fecha o bate e volta', () => {
    const s = fresh();
    const day = freeDay(s);
    const spots = suggestDaySpots('sorocaba', 1);
    const bal = s.finance.balance;
    const r = bookDayTrip(s, { cityId: 'sorocaba', date: day, mode: 'onibus', spots, companions: [] }, { type: 'saldo' });
    expect(r.ok, r.msg).toBe(true);
    const t = ensureDayTrips(s)[0];
    expect(t.status).toBe('marcado');
    expect(s.finance.balance).toBeLessThan(bal);
    const go = s.bookings.find((b) => b.id === t.goBookingId)!;
    const back = s.bookings.find((b) => b.id === t.backBookingId)!;
    expect(go.option.toCity).toBe('sorocaba');
    expect(back.option.toCity).toBe('itapetininga');
    expect(s.commitments.filter((c) => c.kind === 'passeio').length).toBe(t.spots.length);
    const until = back.option.arrive + 26 * 60_000 * 60;
    // eventos aleatórios pausam o relógio: descarta e segue até o fim
    for (let i = 0; i < 30 && s.now < until; i++) { s.pendingEvents = []; advance(s, (until - s.now) / 60_000); }
    expect(s.location.cityId).toBe('itapetininga');
    expect(ensureDayTrips(s)[0].status).toBe('concluido');
    expect(s.achievements['bate-volta-1']).toBeTruthy();
  });

  it('cancelar desfaz as passagens e os passeios', () => {
    const s = fresh();
    const day = freeDay(s) + 2 * DAY;
    const r = bookDayTrip(s, { cityId: 'sao-paulo', date: day, mode: 'onibus', spots: suggestDaySpots('sao-paulo', 1), companions: [] }, { type: 'saldo' });
    expect(r.ok, r.msg).toBe(true);
    const t = ensureDayTrips(s)[0];
    expect(cancelDayTrip(s, t.id).ok).toBe(true);
    expect(t.status).toBe('cancelado');
    expect(s.bookings.find((b) => b.id === t.goBookingId)!.status).toBe('cancelada');
    expect(s.commitments.some((c) => c.kind === 'passeio' && c.cityId === 'sao-paulo')).toBe(false);
  });
});

describe('imperdíveis', () => {
  it('todo imperdível aponta para um passeio real na cidade certa', () => {
    expect(new Set(HIGHLIGHTS.map((h) => h.id)).size).toBe(HIGHLIGHTS.length);
    for (const h of HIGHLIGHTS) {
      const sp = spotById(h.spotId);
      expect(sp, h.spotId).toBeTruthy();
      expect(sp!.cityId).toBe(h.cityId);
      expect(cityById(h.cityId)).toBeTruthy();
      expect(h.scope === 'brasil').toBe(cityById(h.cityId).country === 'Brasil');
    }
    expect(HIGHLIGHTS.filter((h) => h.scope === 'brasil').length).toBeGreaterThanOrEqual(15);
    expect(HIGHLIGHTS.filter((h) => h.scope === 'mundo').length).toBeGreaterThanOrEqual(8);
  });

  it('ids de passeios únicos e todas as cidades com país cadastrado', () => {
    expect(new Set(SPOTS.map((x) => x.id)).size).toBe(SPOTS.length);
    for (const c of CITIES) expect(COUNTRIES[c.country], c.country).toBeTruthy();
  });

  it('dá para voar para os destinos novos (Europa via hub, Cusco via Lima, Dubai)', () => {
    const s = fresh();
    const t = startOfDay(s.now) + 40 * DAY;
    for (const to of ['paris', 'roma', 'lisboa', 'londres', 'madri', 'barcelona-esp', 'dubai', 'cusco', 'foz-do-iguacu', 'bonito', 'jericoacoara', 'porto-seguro']) {
      expect(searchFlights('sao-paulo', to, t, s.now).length, to).toBeGreaterThan(0);
    }
    const tap = searchFlights('sao-paulo', 'paris', t, s.now).filter((o) => o.company === 'TAP Air Portugal');
    for (const o of tap) expect(o.legs[0].to).toBe('LIS');
    // nada de ônibus brasileiro na Europa (só trem e FlixBus)
    expect(searchBuses('madri', 'barcelona-esp', t, s.now).some((o) => /Gontijo|Cometa|1001|Águia/.test(o.company))).toBe(false);
    expect(searchBuses('itapetininga', 'gramado', t, s.now).length).toBeGreaterThan(0);
  });

  it('Europa exige passaporte; Peru aceita RG', () => {
    const s = fresh();
    const d = ensureDocs(s);
    d.rgIssued = s.now - 2 * 365 * DAY;
    d.passport = null;
    expect(docCheck(s, s.now + 30 * DAY, 'França').ok).toBe(false);
    expect(docCheck(s, s.now + 30 * DAY, 'França').msg).toMatch(/na França/);
    expect(docCheck(s, s.now + 30 * DAY, 'Peru').ok).toBe(true);
    const st = highlightStatus(s, HIGHLIGHTS.find((h) => h.id === 'torre-eiffel')!);
    expect(st.doc?.ok).toBe(false);
    expect(highlightStatus(s, HIGHLIGHTS.find((h) => h.id === 'cristo')!).doc).toBeNull();
  });

  it('estima o custo de conhecer e conta o progresso/conquistas', () => {
    const s = fresh();
    const e = highlightEstimate(s, HIGHLIGHTS.find((h) => h.id === 'cataratas')!);
    expect(e.total).toBeGreaterThan(500);
    expect(highlightsProgress(s).brasil.done).toBe(0);
    s.tourism = { visits: [{ spotId: 'rio:cristo', t: s.now, with: 0 }, { spotId: 'paris:torre-eiffel', t: s.now, with: 0 }] };
    checkDestinationAchievements(s);
    expect(highlightsProgress(s).brasil.done).toBe(1);
    expect(s.achievements['imperdivel-1']).toBeTruthy();
    expect(s.achievements['imperdivel-mundo']).toBeTruthy();
  });

  it('saves antigos sem dayTrips continuam funcionando', () => {
    const s = fresh();
    delete s.dayTrips;
    expect(() => advance(s, 26 * 60)).not.toThrow();
    expect(ensureDayTrips(s)).toEqual([]);
  });
});
