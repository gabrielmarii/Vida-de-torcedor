import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { charge } from '../finance';
import { searchFlights, searchBuses, checkArrival, recommendModes } from '../travel';
import { bookTransport, buyTicket } from '../actions';
import { standings } from '../league';
import { mk, DAY, HOUR } from '../time';
import { clubById } from '../../data/clubs';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};

describe('motor do jogo', () => {
  it('cria um jogo válido', () => {
    const s = createGame(input);
    expect(s.league.fixtures.filter((f) => f.comp === 'brasileirao')).toHaveLength(380);
    expect(s.job?.title).toBeTruthy();
    expect(s.people.length).toBeGreaterThan(2);
  });

  it('não permite compra sem saldo nem crédito', () => {
    const s = createGame(input);
    const r = charge(s, 1e9, 'compras', 'iate');
    expect(r.ok).toBe(false);
    const r2 = charge(s, 1e9, 'compras', 'iate', { type: 'credito', installments: 1 });
    expect(r2.ok).toBe(false);
  });

  it('avança 60 dias: paga salário, simula jogos e mantém necessidades no intervalo', () => {
    const s = createGame(input);
    s.pendingEvents = [];
    const t0 = performance.now();
    for (let i = 0; i < 60; i++) { advance(s, 24 * 60, false); s.pendingEvents = []; }
    const ms = performance.now() - t0;
    expect(s.league.fixtures.some((f) => f.played)).toBe(true);
    expect(s.finance.transactions.some((t) => t.category === 'salario')).toBe(true);
    for (const v of Object.values(s.needs)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(100); }
    expect(standings(s.league)[0].p).toBeGreaterThan(0);
    expect(ms).toBeLessThan(8000);
  });

  it('gera voos e ônibus com empresas reais e detecta chegada atrasada', () => {
    const s = createGame(input);
    const date = s.now + 10 * DAY;
    const flights = searchFlights('sao-paulo', 'porto-alegre', date, s.now);
    expect(flights.length).toBeGreaterThan(0);
    expect(flights.every((f) => ['LATAM Airlines', 'GOL Linhas Aéreas', 'Azul Linhas Aéreas'].includes(f.company))).toBe(true);
    const buses = searchBuses('sao-paulo', 'rio', date, s.now);
    expect(buses.length).toBeGreaterThan(0);
    const fx = s.league.fixtures[0];
    const late = checkArrival(fx.kickoff - 10 * 60000, 40, fx);
    expect(late.ok).toBe(false);
    expect(recommendModes('sao-paulo', 'santos').primary).toBe('carro');
    expect(recommendModes('sao-paulo', 'belem').primary).toBe('aviao');
  });

  it('viagem + ingresso: o personagem vai ao estádio fora de casa', () => {
    const s = createGame({ ...input, jobId: null, financial: 'confortavel' });
    s.pendingEvents = [];
    const my = s.character.clubId;
    const f = s.league.fixtures.filter((x) => x.comp === 'brasileirao' && x.away === my && clubById(x.home).cityId !== 'sao-paulo').sort((a, b) => a.kickoff - b.kickoff)[0];
    // avança até 10 dias antes
    advance(s, (f.kickoff - s.now - 10 * DAY) / 60000, false);
    s.pendingEvents = [];
    const city = clubById(f.home).cityId;
    const opts = searchFlights('sao-paulo', city, f.kickoff - DAY, s.now).filter((o) => o.arrive < f.kickoff - 6 * HOUR);
    expect(opts.length).toBeGreaterThan(0);
    const o = opts[0];
    const free = Array.from({ length: 174 }, (_, i) => i + 1).find((n) => !o.seatsTaken.includes(n))!;
    expect(bookTransport(s, o, { passengers: 1, companions: [], seats: [free], travelClass: 'Econômica', baggage: 'mochila', pay: { type: 'saldo' } }).ok).toBe(true);
    s.bookings[0].checkedIn = true;
    expect(buyTicket(s, f, 'visitante', 1, [], 'uber', { type: 'saldo' }).ok).toBe(true);
    advance(s, (f.kickoff + 3 * HOUR - s.now) / 60000, false);
    const log = s.matchLog.find((e) => e.fixtureId === f.id);
    // pode haver cancelamento/atraso aleatório; na maioria dos casos o jogador vai ao estádio
    expect(log).toBeTruthy();
    if (s.bookings[0].status === 'concluida' && s.bookings[0].delayMin < 120) expect(log!.how).toBe('estadio');
  });
});

describe('temporada completa', () => {
  it('fecha a temporada e gera a próxima', () => {
    const s = createGame(input);
    for (let i = 0; i < 370; i++) { advance(s, 24 * 60, false); s.pendingEvents = []; }
    expect(s.league.season).toBe(2028);
    expect(s.league.history[0].champion).toBeTruthy();
    expect(s.league.history[0].cupChampion).toBeTruthy();
  });
});
