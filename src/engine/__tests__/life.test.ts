import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { DAY, HOUR, ageAt, mk, startOfDay } from '../time';
import {
  aidOptions, buyLayette, divorce, enrollDegree, ensureLife, lifeBills, lifeDaily, planWedding, resolveLifeEvent, runLifeCommitment,
  scheduleClasses, setSchool, startPregnancy, startTrying, takeExam, prepExam, earliestWedding, weddingCost,
} from '../life';
import { degreeById } from '../../data/lifeEvents';
import { makePerson } from '../social';
import { monthlyBills } from '../finance';
import { advanceRelationship } from '../actions';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};

function withPartner(s: GameState, status: GameState['relationship']['status'] = 'noivo') {
  const p = makePerson(s, 'parceiro', { gender: 'f', affinity: 80 });
  p.romance = 90;
  s.people.push(p);
  s.relationship = { status, partnerId: p.id, since: s.now - 200 * DAY };
  return p;
}

describe('eventos da vida — estudos', () => {
  it('faculdade particular cobra mensalidade, cria aulas na agenda e reprova com faltas', () => {
    const s = createGame(input);
    s.finance.balance = 20000;
    const def = degreeById('jornalismo')!;
    const r = enrollDegree(s, def.id);
    expect(r.ok).toBe(true);
    const L = ensureLife(s);
    expect(L.studies).toHaveLength(1);
    expect(monthlyBills(s).some((b) => b.kind === 'curso' && b.amount === def.monthly)).toBe(true);
    scheduleClasses(s);
    const classes = s.commitments.filter((c) => c.payload?.life === 'aula');
    expect(classes.length).toBeGreaterThan(2);
    // longe de casa: falta
    const e = L.studies[0];
    s.location.cityId = 'rio';
    for (let i = 0; i < 10; i++) { s.now = classes[0].start; runLifeCommitment(s, classes[0]); }
    expect(e.missed).toBe(10);
    s.location.cityId = 'itapetininga';
    s.now = e.semStart + 183 * DAY;
    lifeDaily(s);
    expect(e.dps).toBe(1);
    expect(e.semester).toBe(1);
  });

  it('vestibular libera pública e FIES; diploma sobe escolaridade e dá aumento na área', () => {
    const s = createGame(input);
    const L = ensureLife(s);
    for (let i = 0; i < 60; i++) { s.needs.energy = 100; prepExam(s); }
    s.activity = null;
    s.needs.energy = 100;
    s.needs.sleep = 100;
    expect(takeExam(s).ok).toBe(true);
    expect(L.exam!.score).toBeGreaterThan(450);
    expect(aidOptions(s, degreeById('direito')!).find((a) => a.id === 'fies')!.ok).toBe(true);
    // Gestão Empresarial (setor Escritório, mesmo do auxiliar administrativo)
    L.exam!.score = 900;
    expect(enrollDegree(s, 'fatec-gestao').ok).toBe(true);
    const e = L.studies[0];
    e.semester = 6;
    e.studyHours = 80;
    e.grades = [8, 8, 8, 8, 8];
    const salary = s.job!.salary;
    s.now = e.semStart + 183 * DAY;
    lifeDaily(s);
    expect(L.diplomas.some((d) => d.degreeId === 'fatec-gestao')).toBe(true);
    expect(s.education.level).toBe('superior');
    expect(s.job!.salary).toBeGreaterThan(salary);
    expect(s.memories.some((m) => m.key === 'diploma:fatec-gestao' && m.category === 'vida')).toBe(true);
    expect(s.pendingEvents.some((ev) => ev.options.some((o) => o.action === 'formatura:baile'))).toBe(true);
  });
});

describe('eventos da vida — casamento', () => {
  it('planeja com sinal, casa no dia com presentes e licença-gala; quem não foi convidado se chateia', () => {
    const s = createGame(input);
    s.finance.balance = 60000;
    const p = withPartner(s);
    expect(advanceRelationship(s, p.id).ok).toBe(false); // casar agora é pelo planejamento
    const friend = makePerson(s, 'amigo', { affinity: 85 });
    s.people.push(friend);
    const mom = s.people.find((x) => x.role === 'mae')!;
    const date = earliestWedding(s) + 10 * DAY;
    const input2 = { style: 'classico' as const, date, buffet: 'completo' as const, guests: [mom.id], extraGuests: 30, godparents: [mom.id], honeymoon: 'campos', nights: 4 };
    const before = s.finance.balance;
    expect(planWedding(s, input2).ok).toBe(true);
    const cost = weddingCost(input2);
    expect(before - s.finance.balance).toBeCloseTo(Math.round(cost.total * 0.3), 0);
    const c = s.commitments.find((x) => x.payload?.life === 'casamento')!;
    s.now = c.start;
    runLifeCommitment(s, c);
    expect(s.relationship.status).toBe('casado');
    expect(ensureLife(s).spouse).toBeTruthy();
    expect(friend.affinity).toBe(75);
    expect(s.job!.paidOffs!.length).toBeGreaterThanOrEqual(3);
    expect(s.memories.some((m) => m.key === 'casamento')).toBe(true);
    expect(s.finance.transactions.some((t) => t.desc.includes('Presentes de casamento'))).toBe(true);
  });

  it('faltar ao próprio casamento cancela tudo', () => {
    const s = createGame(input);
    s.finance.balance = 60000;
    const p = withPartner(s);
    planWedding(s, { style: 'mini', date: earliestWedding(s), buffet: 'simples', guests: [], extraGuests: 10, godparents: [], honeymoon: 'nenhuma', nights: 0 });
    const c = s.commitments.find((x) => x.payload?.life === 'casamento')!;
    s.now = c.start;
    s.location.cityId = 'rio';
    runLifeCommitment(s, c);
    expect(s.relationship.status).toBe('noivo');
    expect(ensureLife(s).wedding!.status).toBe('cancelado');
    expect(p.romance).toBeLessThan(50);
  });

  it('divórcio divide a poupança e cria pensão com filhos', () => {
    const s = createGame(input);
    withPartner(s, 'casado');
    s.finance.savings = 10000;
    const kid = makePerson(s, 'filho', { birth: s.now - 3 * 365 * DAY });
    s.people.push(kid);
    ensureLife(s);
    expect(divorce(s).ok).toBe(true);
    expect(s.finance.savings).toBe(5000);
    expect(lifeBills(s).some((b) => b.name === 'Pensão alimentícia')).toBe(true);
  });
});

describe('eventos da vida — filhos', () => {
  it('gravidez com pré-natal, enxoval, parto, licença e custos mensais', () => {
    const s = createGame(input);
    s.finance.balance = 30000;
    const p = withPartner(s, 'casado');
    expect(startTrying(s).ok).toBe(true);
    startPregnancy(s, 'parceiro');
    const L = ensureLife(s);
    expect(L.pregnancy).toBeTruthy();
    expect(resolveLifeEvent(s, 'gravidez:particular', undefined, () => {})).toContain('particular');
    const pre = s.commitments.find((c) => c.payload?.life === 'prenatal')!;
    s.now = pre.start;
    p.romance = 70;
    const romance = p.romance;
    runLifeCommitment(s, pre);
    expect(L.pregnancy!.checkups).toBe(1);
    expect(p.romance).toBeGreaterThan(romance);
    for (const id of ['berco', 'conforto', 'roupas', 'fraldas', 'body-time']) expect(buyLayette(s, id).ok).toBe(true);
    s.now = startOfDay(L.pregnancy!.birthAt) + HOUR;
    s.activity = null;
    lifeDaily(s);
    const kid = s.people.find((x) => x.role === 'filho')!;
    expect(kid).toBeTruthy();
    expect(L.pregnancy).toBeNull();
    expect(L.kids[kid.id].loyalty).toBeGreaterThan(40);
    expect(s.job!.paidOffs!.length).toBeGreaterThanOrEqual(5);
    expect(lifeBills(s).some((b) => b.kind === 'filhos')).toBe(true);
    expect(s.memories.some((m) => m.key === `nascimento:${kid.id}`)).toBe(true);
  });

  it('escola é obrigatória aos 4 anos e particular entra nas contas', () => {
    const s = createGame(input);
    const kid = makePerson(s, 'filho', { birth: s.now - 4.2 * 365 * DAY });
    s.people.push(kid);
    const L = ensureLife(s);
    expect(setSchool(s, kid.id, 'nenhuma').ok).toBe(false);
    expect(setSchool(s, kid.id, 'particular').ok).toBe(true);
    expect(lifeBills(s).some((b) => b.name.startsWith('Escola particular'))).toBe(true);
    expect(L.kids[kid.id].school).toBe('particular');
  });

  it('aos 6 anos a criança escolhe o time', () => {
    const s = createGame(input);
    const kid = makePerson(s, 'filho', { birth: s.now - 6.1 * 365 * DAY, clubId: 'corinthians' });
    s.people.push(kid);
    const L = ensureLife(s);
    delete L.kids[kid.id].decided;
    L.kids[kid.id].loyalty = 97;
    L.kids[kid.id].games = 5;
    lifeDaily(s);
    expect(L.kids[kid.id].decided).toBeTruthy();
    expect(ageAt(kid.birth, s.now)).toBe(6);
  });
});

describe('eventos da vida — marcos', () => {
  it('aniversário vira evento com festa; perda de parente gera luto, memória e licença', () => {
    const s = createGame(input);
    const L = ensureLife(s);
    s.now = Date.UTC(2027, 4, 20, 8);
    lifeDaily(s);
    const ev = s.pendingEvents.find((e) => e.options.some((o) => o.action === 'aniv:churrasco'));
    expect(ev).toBeTruthy();
    s.finance.balance = 5000;
    expect(resolveLifeEvent(s, 'aniv:churrasco', ev!.data, () => {})).toContain('pessoa');
    // avó muito idosa: alta chance de partir em algum momento
    const avo = makePerson(s, 'avo', { birth: mk(1925, 1, 1), affinity: 90 });
    s.people.push(avo);
    L.sick[avo.id] = s.now - 1;
    for (let i = 0; i < 40 && s.people.includes(avo); i++) { L.sick[avo.id] = s.now - 1; lifeDaily(s); }
    expect(L.lost.some((x) => x.id === avo.id)).toBe(true);
    expect(s.memories.some((m) => m.key === `luto:${avo.id}`)).toBe(true);
    expect(L.grief).toBeTruthy();
  });

  it('migra bebê a caminho de saves antigos', () => {
    const s = createGame(input);
    withPartner(s, 'casado');
    delete s.life;
    s.counters['bebe'] = s.now + 100 * DAY;
    const L = ensureLife(s);
    expect(L.pregnancy?.due).toBe(s.now + 100 * DAY);
    expect(s.counters['bebe']).toBeUndefined();
  });
});
