import { describe, expect, it } from 'vitest';
import { JOBS, jobDef } from '../../data/jobs';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { DAY, dayKey, mk, startOfDay, weekday } from '../time';
import { applySchedule, hourlyRate, isFlex, shiftHours, shiftOn } from '../work';
import { ensureWorkJob, quotaView, requestWorkMode, resolveWorkEvent, runReview, setAutoWork, startHomeOffice, workFlexDaily } from '../workFlex';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: 'dev',
  personality: 'equilibrado', education: 'superior',
};

const game = (jobId = 'dev') => {
  const s = createGame({ ...input, jobId });
  s.pendingEvents = [];
  s.activity = null;
  s.now = mk(2027, 3, 9, 8); // terça 8h
  s.lastProcessedDay = dayKey(s.now);
  s.needs = { energy: 95, sleep: 90, satiety: 80, health: 95, happiness: 70, stress: 20 };
  s.finance.balance = 20000;
  return s;
};

describe('jornada reduzida', () => {
  it('nenhum cargo passa de 6h por dia (8h no plantão) nem de 5 dias', () => {
    for (const d of JOBS) {
      const h = d.end > d.start ? d.end - d.start : d.end + 24 - d.start;
      expect(h).toBeLessThanOrEqual(['enfermeiro', 'policial', 'medico'].includes(d.id) ? 8 : 6);
      expect(d.days.length).toBeLessThanOrEqual(5);
    }
  });

  it('save antigo é convertido: modelo, nível e jornada menor', () => {
    const s = game('aux-adm');
    const j = s.job!;
    // simula o save antigo: 9h por dia, sem campos novos
    j.sched = undefined; j.mode = undefined; j.level = undefined; j.raises = undefined;
    j.days = [1, 2, 3, 4, 5]; j.start = 8; j.end = 17;
    const n = s.notifications.length;
    ensureWorkJob(s);
    expect(j.sched).toBe(2);
    expect(j.mode).toBe('hibrido');
    expect(j.level).toBe(0);
    expect(shiftHours(j)).toBeLessThanOrEqual(6);
    expect(j.days).toEqual([2, 4]);
    expect(s.notifications.length).toBe(n + 1);
    ensureWorkJob(s); // idempotente
    expect(s.notifications.length).toBe(n + 1);
  });
});

describe('home office e meta mensal', () => {
  it('trabalha de casa na hora que quiser, soma na meta e paga proporcional', () => {
    const s = game();
    expect(s.job!.mode).toBe('remoto');
    expect(s.job!.days).toEqual([]);
    expect(shiftOn(s.job!, s.now)).toBeNull();
    const pay0 = s.finance.pendingSalary;
    expect(startHomeOffice(s, 4).ok).toBe(true);
    advance(s, 4 * 60, false);
    const v = quotaView(s)!;
    expect(v.done).toBeCloseTo(4, 0);
    expect(s.finance.pendingSalary - pay0).toBeCloseTo(hourlyRate(s.job!) * 4, 0);
    expect(s.needs.energy).toBeLessThan(95);
  });

  it('em viagem de ônibus rende 70% e de carro não dá', () => {
    const s = game();
    s.bookings.push({ id: 'b1', option: { mode: 'onibus' } } as never);
    s.location.transit = 'b1';
    startHomeOffice(s, 2);
    advance(s, 60, false);
    expect(s.job!.quota!.done).toBeGreaterThan(0.5);
    expect(s.job!.quota!.done).toBeLessThan(0.8);
    const c = game();
    c.bookings.push({ id: 'b2', option: { mode: 'carro' } } as never);
    c.location.transit = 'b2';
    expect(startHomeOffice(c, 2).ok).toBe(false);
  });

  it('presencial não faz home office; híbrido só tem 2 dias fixos', () => {
    const s = game('repositor');
    expect(isFlex(s.job!)).toBe(false);
    expect(startHomeOffice(s, 2).ok).toBe(false);
    expect(requestWorkMode(s, 'remoto').ok).toBe(false); // cargo não permite
    const h = game('aux-adm');
    expect(h.job!.mode).toBe('hibrido');
    expect([...Array(7)].filter((_, i) => shiftOn(h.job!, h.now + i * DAY)).map((_, i) => i).length).toBe(2);
  });

  it('piloto automático começa o trabalho no horário em dia útil', () => {
    const s = game();
    s.now = mk(2027, 3, 9, 8, 45);
    setAutoWork(s, { hours: 3, start: 9 });
    advance(s, 30, false);
    expect(s.activity?.kind === 'homeoffice' || s.job!.quota!.done > 0).toBe(true);
    advance(s, 4 * 60, false);
    expect(s.job!.quota!.done).toBeGreaterThanOrEqual(2.5);
  });

  it('meta batida sobe desempenho; meta ignorada cai e demite se repetir', () => {
    const s = game();
    const j = s.job!;
    j.performance = 60;
    j.quota = { key: '2027-02', done: 112, credit: 0 };
    s.now = mk(2027, 3, 1, 1);
    workFlexDaily(s, s.now - DAY);
    expect(j.performance).toBeGreaterThan(60);
    expect(j.quota!.key).toBe('2027-03');
    j.quota = { key: '2027-03', done: 5, credit: 0, lastPct: 0.3 };
    s.now = mk(2027, 4, 1, 1);
    workFlexDaily(s, s.now - DAY);
    expect(s.job).toBeNull(); // 2 meses seguidos abaixo de 40%
  });

  it('férias reduzem a meta e pagam o dia', () => {
    const s = game();
    s.job!.vacation = { from: '2027-03-01', to: '2027-03-15' };
    const v = quotaView(s)!;
    expect(v.target).toBeLessThan(70);
  });
});

describe('aumento e promoção automáticos', () => {
  it('avaliação boa dá aumento e novo nível sem pedir', () => {
    const s = game();
    const j = s.job!;
    j.hiredAt = s.now - 200 * DAY;
    j.roleSince = j.hiredAt;
    j.performance = 80;
    j.lastReview = s.now - 61 * DAY;
    j.lastAdjust = s.now - 10 * DAY;
    j.quota = { key: '2027-03', done: 0, credit: 0, lastPct: 1 };
    const sal = j.salary;
    s.education.level = 'pos'; // coordenador exige pós
    workFlexDaily(s, s.now - DAY);
    expect(s.job!.defId === 'coordenador' || s.job!.salary > sal).toBe(true);
    expect(s.pendingEvents.some((e) => e.options.some((o) => o.action === 'trabalho:galera'))).toBe(true);
    expect((s.job!.raises ?? []).length).toBeGreaterThan(0);
  });

  it('sem escolaridade vira nível interno com aumento, e avisa o que falta', () => {
    const s = game('aux-adm');
    const j = s.job!;
    j.hiredAt = s.now - 300 * DAY;
    j.roleSince = j.hiredAt;
    j.performance = 82;
    j.lastReview = s.now - 61 * DAY;
    j.lastAdjust = s.now - 5 * DAY;
    s.education.level = 'medio';
    const sal = j.salary;
    runReview(s);
    expect(j.defId).toBe('aux-adm'); // analista exige superior
    expect(j.level).toBe(1);
    expect(j.salary).toBeGreaterThan(sal);
    expect(s.notifications.some((n) => n.title.includes('Rumo à promoção'))).toBe(true);
  });

  it('desempenho ruim não ganha aumento', () => {
    const s = game('aux-adm');
    const j = s.job!;
    j.performance = 55;
    j.roleSince = s.now - 400 * DAY;
    const sal = j.salary;
    runReview(s);
    expect(j.salary).toBe(sal);
  });

  it('reajuste anual vem sozinho', () => {
    const s = game('aux-adm');
    const j = s.job!;
    j.lastAdjust = s.now - 366 * DAY;
    j.lastReview = s.now;
    const sal = j.salary;
    workFlexDaily(s, s.now - DAY);
    expect(j.salary).toBeGreaterThan(sal);
  });

  it('comemoração gasta dinheiro e melhora o humor', () => {
    const s = game();
    const b = s.finance.balance;
    const msg = resolveWorkEvent(s, 'trabalho:familia', () => undefined);
    expect(msg).toContain('Jantar');
    expect(s.finance.balance).toBeLessThan(b);
    expect(resolveWorkEvent(s, 'outra', () => undefined)).toBeNull();
  });

  it('mudar para híbrido volta a ter escala', () => {
    const s = game();
    s.job!.hiredAt = s.now - 200 * DAY;
    s.job!.performance = 80;
    const r = requestWorkMode(s, 'hibrido');
    expect(r.ok).toBe(true);
    applySchedule(s.job!, jobDef('dev'));
    expect(s.job!.days.length).toBe(2);
    expect(weekday(startOfDay(s.now))).toBe(2);
  });
});
