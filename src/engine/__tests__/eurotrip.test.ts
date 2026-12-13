import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { DAY, mk, startOfDay } from '../time';
import { bookEuro, ensureEuro, estimateEuro, euroLegs, euroMatches, eurotripDaily, newEuroDraft, removeEuro, resolveMode, saveEuro } from '../eurotrip';
import { EURO_CITIES, EURO_PRESETS } from '../../data/euroTrip';
import { CITIES, cityById } from '../../data/cities';
import { searchBuses, searchFlights } from '../travel';
import { ensureDocs } from '../abroad';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

function fresh() {
  const s = createGame(input);
  s.pendingEvents = [];
  s.finance.balance = 400_000;
  s.rng = 777;
  const d = ensureDocs(s);
  d.passport = { number: 'X', issued: s.now - 100 * DAY, expires: s.now + 5 * 365 * DAY };
  return s;
}

describe('eurotrip', () => {
  it('todas as cidades da Eurotrip existem e têm estação ou aeroporto', () => {
    for (const c of EURO_CITIES) {
      const city = cityById(c.id);
      expect(city, c.id).toBeTruthy();
      expect(city.airports.length, c.id).toBeGreaterThan(0);
    }
    for (const p of EURO_PRESETS) for (const st of p.stops) expect(CITIES.some((c) => c.id === st.cityId)).toBe(true);
  });

  it('há trem entre Paris e Londres, FlixBus em Berlim-Praga e voo de baixo custo Lisboa-Madri', () => {
    const s = fresh();
    const t = startOfDay(s.now) + 30 * DAY;
    expect(searchBuses('paris', 'londres', t, s.now).some((o) => o.category.startsWith('Trem'))).toBe(true);
    expect(searchBuses('berlim', 'praga', t, s.now).some((o) => o.company.startsWith('FlixBus'))).toBe(true);
    const f = searchFlights('lisboa', 'madri', t, s.now);
    expect(f.length).toBeGreaterThan(0);
    expect(Math.min(...f.map((o) => o.price))).toBeLessThan(700);
    expect(resolveMode(s, 'paris', 'londres', t, 'auto')).toBe('trem');
  });

  it('estima o roteiro clássico com todas as linhas e jogos opcionais', () => {
    const s = fresh();
    const p = EURO_PRESETS[0];
    const d = newEuroDraft(s, { stops: p.stops });
    const e = estimateEuro(s, d);
    expect(e.blockers).toEqual([]);
    expect(e.legs).toHaveLength(5);
    expect(e.legs[0].draft.fromCityId).toBe('itapetininga');
    expect(e.legs[4].draft.returnTo).toBe('itapetininga');
    expect(e.legs[4].draft.backGo).toBe('aviao');
    expect(e.total).toBe(e.lines.reduce((a, l) => a + l.amount, 0));
    expect(e.days).toBe(15);
    expect(e.fx.map((x) => x.currency)).toEqual(expect.arrayContaining(['EUR', 'GBP']));
    const legsB = euroLegs(s, d);
    expect(legsB[1].start).toBe(legsB[0].end);
  });

  it('jogos: determinísticos e só nos dias inteiros da estadia', () => {
    const s = fresh();
    const d = newEuroDraft(s, { start: mk(2027, 3, 1), stops: [{ cityId: 'madri', nights: 14 }, { cityId: 'londres', nights: 14 }] });
    const a = euroMatches(s, d);
    expect(a.length).toBeGreaterThan(0);
    expect(euroMatches(s, d).map((m) => m.key)).toEqual(a.map((m) => m.key));
    for (const m of a) expect(m.unit).toBeGreaterThan(0);
  });

  it('reserva, cobra, guarda ingressos e fecha a viagem', () => {
    const s = fresh();
    const d0 = newEuroDraft(s, { start: mk(2027, 3, 1), stops: [{ cityId: 'madri', nights: 6 }, { cityId: 'barcelona-esp', nights: 5 }] });
    s.now = mk(2027, 1, 20, 9);
    const d = { ...d0, matches: euroMatches(s, d0).slice(0, 2).map((m) => m.key), leave: false };
    const before = s.finance.balance;
    const r = bookEuro(s, d, { type: 'saldo' });
    expect(r.ok, r.msg).toBe(true);
    const plan = ensureEuro(s)[0];
    expect(plan.status).toBe('reservado');
    expect(plan.planIds).toHaveLength(2);
    expect(plan.tickets.length).toBe(d.matches.length);
    expect(s.finance.balance).toBeLessThan(before);
    // passa o tempo: jogo visto e viagem concluída
    for (let i = 0; i < 80; i++) { advance(s, 24 * 60); eurotripDaily(s); s.pendingEvents = []; }
    expect(['em-viagem', 'concluido']).toContain(plan.status);
    expect(plan.tickets.every((t) => t.status !== 'comprado')).toBe(true);
    expect(removeEuro(s, plan.id).ok).toBe(true);
  });

  it('salva rascunho e bloqueia cidade repetida', () => {
    const s = fresh();
    const d = newEuroDraft(s, { stops: [{ cityId: 'paris', nights: 2 }, { cityId: 'paris', nights: 2 }] });
    expect(estimateEuro(s, d).blockers.some((b) => b.includes('duas vezes'))).toBe(true);
    const ok = newEuroDraft(s);
    expect(saveEuro(s, ok).ok).toBe(true);
    expect(ensureEuro(s)[0].status).toBe('rascunho');
  });
});
