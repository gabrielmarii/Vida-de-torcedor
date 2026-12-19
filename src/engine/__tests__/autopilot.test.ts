import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { AUTO_OPTS, autoReport, autoSnap, autopilotAdvance, autopilotPrep } from '../autopilot';
import { DAY, dayKey, mk } from '../time';
import { advance } from '../sim';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: 'dev',
  personality: 'equilibrado', education: 'superior',
};
const game = () => {
  const s = createGame(input);
  s.pendingEvents = [];
  s.activity = null;
  s.now = mk(2027, 3, 9, 8);
  s.lastProcessedDay = dayKey(s.now);
  s.needs = { energy: 90, sleep: 90, satiety: 80, health: 95, happiness: 70, stress: 20 };
  s.finance.balance = 30000;
  return s;
};

describe('piloto automático', () => {
  it('7 dias: não deixa o personagem desabar e gera resumo', () => {
    const s = game();
    autopilotPrep(s);
    const snap = autoSnap(s);
    const target = s.now + 7 * DAY;
    let stop = null;
    let guard = 0;
    while (s.now < target && guard++ < 200) {
      stop = autopilotAdvance(s, target, { ...AUTO_OPTS, games: 'simular' }, snap, 1000);
      if (stop?.reason === 'evento') s.pendingEvents = [];
      else if (stop) break;
    }
    expect(s.now).toBeGreaterThanOrEqual(target);
    expect(s.needs.health).toBeGreaterThan(40);
    expect(s.needs.satiety).toBeGreaterThan(15);
    expect(s.finance.bills.filter((b) => !b.paid && b.overdueDays > 0)).toHaveLength(0);
    const r = autoReport(s, snap, null);
    expect(r.days).toBe(7);
    expect(r.needs).toHaveLength(6);
  });

  it('paga contas que o modo manual deixaria atrasar', () => {
    const a = game();
    const b = game();
    advance(a, 40 * 24 * 60, false);
    autopilotPrep(b);
    const snap = autoSnap(b);
    const target = b.now + 40 * DAY;
    let g = 0;
    while (b.now < target && g++ < 400) {
      const st = autopilotAdvance(b, target, { ...AUTO_OPTS, games: 'simular' }, snap, 1000);
      if (st?.reason === 'evento') b.pendingEvents = [];
    }
    const late = (s: typeof a) => s.finance.bills.filter((x) => !x.paid && x.overdueDays > 0).length;
    expect(late(b)).toBeLessThanOrEqual(late(a));
    expect(late(b)).toBe(0);
  });

  it('para no apito do jogo quando pedido', () => {
    const s = game();
    const snap = autoSnap(s);
    let stop = null;
    let g = 0;
    while (!stop && g++ < 400) {
      stop = autopilotAdvance(s, s.now + 30 * DAY, { ...AUTO_OPTS, games: 'parar' }, snap, 1000);
      if (stop?.reason === 'evento') { s.pendingEvents = []; stop = null; }
    }
    expect(stop?.reason).toBe('jogo');
  });

  it('para quando surge um evento', () => {
    const s = game();
    s.pendingEvents.push({ id: 'x', t: s.now, title: 'Convite', emoji: '🎉', body: 'Vem?', options: [{ label: 'Ok', action: 'ok' }] } as never);
    const stop = autopilotAdvance(s, s.now + DAY, AUTO_OPTS, autoSnap(s));
    expect(stop?.reason).toBe('evento');
  });
});

describe('piloto automático: viagens e jogos', () => {
  it('faz check-in, pede folga e não perde o voo marcado', async () => {
    const { searchFlights } = await import('../travel');
    const { bookTransport } = await import('../actions');
    const { shiftOn } = await import('../work');
    const { HOUR } = await import('../time');
    const s = game();
    s.finance.balance = 100000;
    autopilotPrep(s);
    let day = s.now - (s.now % DAY) + 3 * DAY;
    expect(s.job).toBeTruthy();
    for (let i = 0; i < 14 && !shiftOn(s.job!, day); i++) day += DAY;
    const opts = searchFlights('sao-paulo', 'rio', day, s.now);
    const o = opts.find((x) => x.depart > day + 8 * HOUR) ?? opts[0];
    const free = Array.from({ length: 174 }, (_, i) => i + 1).find((n) => !o.seatsTaken.includes(n))!;
    expect(bookTransport(s, o, { passengers: 1, companions: [], seats: [free], travelClass: 'Econômica', baggage: 'mochila', pay: { type: 'saldo' } }).ok).toBe(true);
    const b = s.bookings.find((x) => x.status === 'confirmada')!;
    const snap = autoSnap(s);
    const target = o.arrive + 2 * HOUR;
    let g = 0;
    while (s.now < target && g++ < 400) {
      const st = autopilotAdvance(s, target, { ...AUTO_OPTS, games: 'simular' }, snap, 1000);
      if (st?.reason === 'evento') s.pendingEvents = [];
    }
    expect(b.status).not.toBe('perdida');
    expect(b.checkedIn).toBe(true);
    expect(['concluida', 'em-andamento']).toContain(b.status);
  });
});
