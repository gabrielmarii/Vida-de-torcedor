import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { DAY, HOUR, dayKey, mk, startOfDay } from '../time';
import { shiftOn, workDaily } from '../work';
import {
  bookVisit, buyMed, callInSick, ensureHealth, getSick, goER, grantLeave, hasCond, healthDaily, joinGym, mentalScore, monthlyUnits,
  planPrice, setPlan, setRoutine, setSmoking, sleepAvg, takeMed, teleconsult, visitRoutes, workout,
} from '../health';
import { leisure } from '../actions';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Saúde', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'repositor',
  personality: 'equilibrado', education: 'superior',
};

function game(withJob = false) {
  const s = createGame(input);
  s.pendingEvents = [];
  s.activity = null;
  if (!withJob) s.job = null;
  s.now = mk(2027, 3, 9, 10); // terça
  s.lastProcessedDay = dayKey(s.now);
  s.needs = { energy: 90, sleep: 85, satiety: 70, health: 90, happiness: 65, stress: 25 };
  s.finance.balance = 10000;
  ensureHealth(s);
  return s;
}

describe('saúde e rotina', () => {
  it('saves antigos ganham estado de saúde', () => {
    const s = game();
    delete s.health;
    const h = ensureHealth(s);
    expect(h.plan).toBe('sus');
    expect(h.fitness).toBeGreaterThan(0);
    expect(h.weight).toBeGreaterThan(40);
  });

  it('treino sobe condicionamento; academia exige plano ou diária', () => {
    const s = game();
    const before = ensureHealth(s).fitness;
    expect(workout(s, 'musculacao').ok).toBe(false);
    expect(workout(s, 'musculacao', true).ok).toBe(true); // diária
    expect(ensureHealth(s).fitness).toBeGreaterThan(before);
    s.activity = null;
    expect(joinGym(s, 'bairro').ok).toBe(true);
    s.needs.energy = 90;
    expect(workout(s, 'musculacao').ok).toBe(true);
    expect(s.finance.transactions.some((t) => t.desc.includes('Diária de academia'))).toBe(true);
  });

  it('doença impede treino; lesão permite natação', () => {
    const s = game();
    getSick(s, 'gripe');
    expect(workout(s, 'corrida').ok).toBe(false);
    const s2 = game();
    getSick(s2, 'torcao');
    joinGym(s2, 'premium');
    expect(workout(s2, 'natacao').ok).toBe(true);
  });

  it('noite de sono é registrada com horas e qualidade', () => {
    const s = game();
    s.now = mk(2027, 3, 9, 22);
    s.lastProcessedDay = dayKey(s.now);
    advance(s, 10 * 60, false);
    const avg = sleepAvg(s);
    expect(avg).not.toBeNull();
    expect(avg!.hours).toBeGreaterThan(6);
    expect(avg!.quality).toBeGreaterThan(40);
  });

  it('álcool à noite piora a qualidade do sono', () => {
    const a = game();
    const b = game();
    for (const s of [a, b]) { s.now = mk(2027, 3, 9, 22); s.lastProcessedDay = dayKey(s.now); }
    ensureHealth(b).drinks[dayKey(b.now)] = 8;
    advance(a, 9.5 * 60, false);
    advance(b, 9.5 * 60, false);
    expect(sleepAvg(b)!.quality).toBeLessThan(sleepAvg(a)!.quality);
  });

  it('remédio alivia; anti-inflamatório na dengue piora', () => {
    const s = game();
    const c = getSick(s, 'gripe')!;
    expect(takeMed(s, 'dipirona').ok).toBe(true);
    expect(c.relief).toBeGreaterThan(s.now);
    const d = game();
    getSick(d, 'dengue');
    buyMed(d, 'ibuprofeno');
    const h0 = d.needs.health;
    expect(takeMed(d, 'ibuprofeno').ok).toBe(false);
    expect(d.needs.health).toBeLessThan(h0);
  });

  it('antibiótico só com receita; receita do SUS sai de graça', () => {
    const s = game();
    getSick(s, 'amigdalite');
    expect(buyMed(s, 'antibiotico').ok).toBe(false);
    const r = goER(s, 'sus');
    expect(r.ok).toBe(true);
    const bal = s.finance.balance;
    expect(buyMed(s, 'antibiotico').ok).toBe(true);
    expect(s.finance.balance).toBe(bal);
    expect(ensureHealth(s).conditions[0].diagnosed).toBe(true);
  });

  it('doença some depois do prazo', () => {
    const s = game();
    getSick(s, 'resfriado', { days: 1 });
    s.now += 2 * DAY;
    healthDaily(s);
    expect(hasCond(s, 'resfriado')).toBe(false);
    expect(ensureHealth(s).history[0].defId).toBe('resfriado');
  });

  it('atestado vira folga paga e passa ao INSS depois de 15 dias', () => {
    const s = game(true);
    s.now = startOfDay(s.now) + 6 * HOUR;
    s.job!.workedToday = 0;
    grantLeave(s, 20, 'Teste');
    const j = s.job!;
    expect(j.dayOffs.length).toBeGreaterThan(10);
    expect((j.paidOffs ?? []).length).toBeLessThan(j.dayOffs.length);
    const leave = ensureHealth(s).leaves[0];
    s.now = startOfDay(s.now) + 17 * DAY;
    // garante que o dia de ontem está depois do 15º
    expect(dayKey(s.now - DAY) > leave.paidTo).toBe(true);
    const bal = s.finance.balance;
    healthDaily(s);
    expect(s.finance.balance).toBeGreaterThan(bal);
    expect(s.finance.transactions.some((t) => t.desc.includes('INSS'))).toBe(true);
  });

  it('teleconsulta diagnostica e dá atestado; dia abonado no trabalho', () => {
    const s = game(true);
    s.now = startOfDay(s.now) + 6 * HOUR;
    getSick(s, 'gripe');
    const r = teleconsult(s);
    expect(r.ok).toBe(true);
    expect(r.msg).toContain('Atestado');
    const day = startOfDay(s.now);
    expect(shiftOn(s.job!, day)).toBeNull();
    s.now = day + DAY;
    const before = s.finance.pendingSalary;
    workDaily(s, day);
    expect(s.finance.pendingSalary).toBeGreaterThan(before);
  });

  it('consulta marcada acontece e diagnostica', () => {
    const s = game();
    getSick(s, 'lombalgia');
    const routes = visitRoutes(s, 'clinico');
    expect(routes.map((r) => r.via)).toEqual(['sus', 'particular']);
    expect(bookVisit(s, 'clinico', 'particular', 9).ok).toBe(true);
    const c = s.commitments.find((x) => x.payload?.healthVisit)!;
    s.now = c.start - 30 * 60000;
    s.lastProcessedDay = dayKey(s.now);
    advance(s, 60, false);
    expect(c.done).toBe(true);
    expect(ensureHealth(s).conditions.find((x) => x.defId === 'lombalgia')?.diagnosed).toBe(true);
  });

  it('plano tem carência e mensalidade por idade nas contas do dia 1º', () => {
    const s = game();
    expect(setPlan(s, 'basico').ok).toBe(true);
    expect(visitRoutes(s, 'clinico').find((r) => r.via === 'plano')!.ok).toBe(false);
    joinGym(s, 'rede');
    s.now = mk(2027, 4, 1, 0, 30);
    healthDaily(s);
    const names = s.finance.bills.map((b) => b.name);
    expect(names.some((n) => n.includes('Plano de saúde'))).toBe(true);
    expect(names.some((n) => n.includes('Academia'))).toBe(true);
    expect(planPrice(s, 'completo')).toBeGreaterThan(planPrice(s, 'basico'));
    expect(setPlan(s, 'empresa').ok).toBe(false); // desempregado
  });

  it('cigarro custa todo dia; parar dá abstinência', () => {
    const s = game();
    setSmoking(s, 20);
    const bal = s.finance.balance;
    healthDaily(s);
    expect(s.finance.balance).toBeLessThan(bal);
    setSmoking(s, 0);
    expect(hasCond(s, 'abstinencia')).toBe(true);
  });

  it('bar com a galera conta doses de bebida', () => {
    const s = game();
    ensureHealth(s).drink = 'social';
    s.people.push({ ...s.people[0], id: 'px', name: 'Amigo Bar' });
    s.lastProcessedDay = dayKey(s.now);
    // o bar começa uma atividade observada no passo seguinte
    s.activity = { kind: 'social', label: 'No bar com Amigo', start: s.now, until: s.now + 3 * HOUR };
    advance(s, 15, false);
    expect(monthlyUnits(ensureHealth(s), s.now)).toBeGreaterThan(0);
  });

  it('academia antiga do lazer conta como treino', () => {
    const s = game();
    const before = ensureHealth(s).workouts.length;
    leisure(s, 'academia');
    advance(s, 15, false);
    expect(ensureHealth(s).workouts.length).toBe(before + 1);
  });

  it('rotina de treino roda sozinha no horário', () => {
    const s = game();
    setRoutine(s, { days: [0, 1, 2, 3, 4, 5, 6], hour: 11, workout: 'corrida' });
    advance(s, 90, false);
    expect(ensureHealth(s).workouts.some((w) => w.id === 'corrida')).toBe(true);
  });

  it('avisar o chefe usa banco de horas', () => {
    const s = game(true);
    s.now = startOfDay(s.now) + 7 * HOUR;
    s.job!.hourBank = 12;
    getSick(s, 'resfriado');
    expect(callInSick(s).ok).toBe(true);
    expect(s.job!.hourBank).toBeLessThan(12);
  });

  it('estresse alto por dias seguidos derruba a saúde mental', () => {
    const s = game(true);
    const m0 = mentalScore(s);
    s.needs.stress = 95;
    s.needs.happiness = 20;
    expect(mentalScore(s)).toBeLessThan(m0);
    for (let i = 0; i < 25 && !hasCond(s, 'esgotamento'); i++) { s.now += DAY; s.needs.stress = 95; healthDaily(s); }
    expect(hasCond(s, 'esgotamento') || hasCond(s, 'ansiedade')).toBe(true);
  });
});
