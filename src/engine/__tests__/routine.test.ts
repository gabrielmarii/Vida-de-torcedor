import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { DAY, dayKey, mk } from '../time';
import { setRoutine, nextMilestone } from '../routine';
import { setQuiet, unseenDigests } from '../digest';
import { notify } from '../util';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: 'dev',
  personality: 'equilibrado', education: 'superior',
};
const game = () => {
  const s = createGame(input);
  s.pendingEvents = [];
  s.activity = null;
  s.now = mk(2027, 3, 8, 8); // segunda
  s.lastProcessedDay = dayKey(s.now);
  s.needs = { energy: 90, sleep: 90, satiety: 80, health: 95, happiness: 70, stress: 20 };
  s.finance.balance = 30000;
  return s;
};
const run = (s: ReturnType<typeof game>, days: number) => {
  const end = s.now + days * DAY;
  while (s.now < end) { advance(s, 60, false); s.pendingEvents = []; }
};

describe('rotina automática e resumos', () => {
  it('rotina desligada não age; ligada faz tarefas e conta no resumo', () => {
    const off = game();
    run(off, 10);
    expect(off.routine?.on ?? false).toBe(false);
    const s = game();
    setRoutine(s, { on: true });
    run(s, 16);
    expect(s.routine!.on).toBe(true);
    expect(s.digest!.weeks.length).toBeGreaterThanOrEqual(1);
    const w = s.digest!.weeks[0].report;
    expect(w.days).toBeGreaterThanOrEqual(3);
    const did = [...s.digest!.week!.log && Object.keys(s.digest!.month!.log)];
    expect(did.length).toBeGreaterThan(0);
    expect(s.needs.health).toBeGreaterThan(35);
  });
  it('modo resumo silencia avisos leves e mantém os importantes', () => {
    const s = game();
    setQuiet(s, true);
    notify(s, 'a', 'b', 'social');
    notify(s, 'c', 'd', 'perigo');
    expect(s.notifications.find((n) => n.title === 'a')!.read).toBe(true);
    expect(s.notifications.find((n) => n.title === 'c')!.read).toBe(false);
    expect(s.digest!.silenced).toBe(1);
  });
  it('resumo semanal sai na segunda e fica não visto', () => {
    const s = game();
    run(s, 8);
    expect(unseenDigests(s)).toBeGreaterThanOrEqual(1);
  });
  it('marco: dentro de 14 dias e depois de 2h', () => {
    const s = game();
    const m = nextMilestone(s);
    if (m) { expect(m.at).toBeGreaterThanOrEqual(s.now + 2 * 3600e3); expect(m.at).toBeLessThanOrEqual(s.now + 14 * DAY); }
  });
});
