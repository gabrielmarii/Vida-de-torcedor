import { describe, expect, it } from 'vitest';
import { JOBS, jobDef } from '../../data/jobs';
import { financeDaily } from '../finance';
import { createGame, type NewGameInput } from '../newGame';
import { DAY, HOUR, mk, startOfDay, weekday } from '../time';
import { applySchedule, askPromotion, careerInfo, matchClashes, requestDayOff, requestVacation, severance, shiftHours, shiftOn, thirteenth, workDaily } from '../work';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};

const presencial = (s: ReturnType<typeof createGame>) => {
  s.job!.mode = 'presencial';
  applySchedule(s.job!, jobDef(s.job!.defId));
  return s;
};

const nextWorkday = (s: ReturnType<typeof createGame>, from: number) => {
  let d = startOfDay(from) + DAY;
  while (!shiftOn(s.job!, d)) d += DAY;
  return d;
};

describe('sistema de trabalho', () => {
  it('banco de horas garante folga paga', () => {
    const s = presencial(createGame(input));
    const j = s.job!;
    j.hourBank = 10;
    const day = nextWorkday(s, s.now + 2 * DAY);
    const r = requestDayOff(s, day + 12 * HOUR);
    expect(r.ok).toBe(true);
    expect(j.hourBank).toBe(10 - shiftHours(j));
    expect(j.paidOffs).toHaveLength(1);
    // no dia seguinte à folga o dia entra como pago
    s.now = day + DAY;
    const before = s.finance.pendingSalary;
    workDaily(s, day);
    expect(s.finance.pendingSalary).toBeGreaterThan(before);
  });

  it('falta sem atestado desconta e conta; com consulta é abonada', () => {
    const s = presencial(createGame(input));
    const j = s.job!;
    const day = nextWorkday(s, s.now);
    s.now = day + DAY;
    s.finance.pendingSalary = 1000;
    j.absentToday = 9;
    workDaily(s, day);
    expect(j.absences).toHaveLength(1);
    expect(s.finance.pendingSalary).toBeLessThan(1000);

    const day2 = nextWorkday(s, s.now);
    const shift = shiftOn(j, day2)!;
    s.commitments.push({ id: 'c1', kind: 'consulta', title: 'Dentista', start: shift[0] + HOUR, end: shift[0] + 3 * HOUR, cityId: 'sao-paulo', done: true, blocking: true });
    s.now = day2 + DAY;
    j.absentToday = 9;
    workDaily(s, day2);
    expect(j.absences).toHaveLength(1);
  });

  it('férias pagam o terço e respeitam o saldo de 30 dias', () => {
    const s = presencial(createGame(input));
    s.job!.hiredAt = s.now - 200 * DAY;
    const bal = s.finance.balance;
    expect(requestVacation(s, s.now + 10 * DAY, 20).ok).toBe(true);
    expect(s.finance.balance).toBeGreaterThan(bal);
    s.job!.vacation = undefined;
    expect(requestVacation(s, s.now + 40 * DAY, 15).ok).toBe(false);
  });

  it('promoção exige requisitos e escolaridade', () => {
    const s = presencial(createGame(input));
    const j = s.job!;
    j.hiredAt = s.now - 200 * DAY;
    j.roleSince = j.hiredAt;
    j.performance = 95;
    const c = careerInfo(s)!;
    expect(c.next.id).toBe('analista');
    expect(c.ready).toBe(false); // analista exige ensino superior
    expect(askPromotion(s).ok).toBe(false);
    s.education.level = 'superior';
    expect(careerInfo(s)!.ready).toBe(true);
  });

  it('13º proporcional e rescisão', () => {
    const s = presencial(createGame(input));
    s.job!.hiredAt = Date.UTC(2020, 0, 1);
    s.now = Date.UTC(2026, 10, 30);
    const bal = s.finance.balance;
    thirteenth(s);
    expect(s.finance.balance - bal).toBeCloseTo(s.job!.salary * 11 / 12 / 2, -1);
    expect(severance(s.job!, s.now).total).toBeGreaterThan(s.job!.salary);
  });

  it('lista jogos que batem com o expediente', () => {
    const s = presencial(createGame(input));
    const list = matchClashes(s, 60);
    for (const c of list) expect(weekday(c.shiftDay)).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(list)).toBe(true);
  });
});

describe('profissões e saldo inicial', () => {
  it('saldo e banco escolhidos valem; limites aplicados', () => {
    const s = createGame({ ...input, balance: 7000, savings: 1230, bankId: 'nubank' });
    expect(s.finance.balance).toBe(7000);
    expect(s.finance.savings).toBe(1230);
    expect(s.finance.mainBank).toBe('nubank');
    const t = createGame({ ...input, balance: 9e9, savings: -5, bankId: 'inexistente' });
    expect(t.finance.balance).toBe(100000);
    expect(t.finance.savings).toBe(0);
    expect(t.finance.mainBank).toBe('caixa');
    expect(createGame(input).finance.balance).toBe(3500);
  });
  it('novas profissões existem e promoções apontam para cargos reais', () => {
    for (const id of ['bancario', 'medico', 'designer', 'cozinheiro', 'policial']) expect(jobDef(id)).toBeTruthy();
    for (const j of JOBS) if (j.promotesTo) expect(jobDef(j.promotesTo)).toBeTruthy();
  });
  it('vale-refeição cai com o salário', () => {
    const s = createGame({ ...input, jobId: 'bancario', education: 'medio' });
    s.finance.pendingSalary = 1000;
    s.now = mk(2027, 2, 5, 9);
    financeDaily(s);
    expect(s.finance.transactions.some((x) => x.amount === jobDef('bancario').vr && /Vale-refeição/.test(x.desc))).toBe(true);
  });
});
