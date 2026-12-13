import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { DAY, HOUR, ageAt, mk, startOfDay, weekday } from '../time';
import {
  acceptOffer, askLeave, buildOffer, careerDaily, counterOffer, declineOffer, enroll, ensureCareer, hireAgent, injure, marketScore, overall, overallOf,
  peneiraScore, refreshPeneiras, retire, roleOf, signUpPeneira, startCareer, terminateContract, trainSolo, transferWindowOpen, totals,
  requestTransfer, ageGrowth, attrCap, scheduleWeek,
} from '../career';
import { playVarzea, resolveCareerEvent } from '../careerPlay';
import { clubById } from '../../data/clubs';
import { ensureHealth, hasCond } from '../health';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Craque', lastName: 'Teste', birth: mk(2010, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: 'repositor',
  personality: 'equilibrado', education: 'medio',
};

function game(o: Partial<NewGameInput> = {}, noJob = true): GameState {
  const s = createGame({ ...input, ...o });
  s.rng = 4242;
  s.pendingEvents = [];
  s.activity = null;
  if (noJob) s.job = null;
  s.finance.balance = 50000;
  s.needs = { energy: 90, sleep: 85, satiety: 70, health: 90, happiness: 65, stress: 25 };
  ensureHealth(s);
  ensureCareer(s).auto = { on: false, focus: 'equilibrado', moves: 'melhor', peneiras: false }; // testes antigos: modo manual
  return s;
}

/** Faz a carreira andar até ter uma proposta de clube e assina. */
function signWith(s: GameState, clubId: string, kind: 'base' | 'profissional' = 'profissional', salary?: number) {
  const c = ensureCareer(s);
  const o = buildOffer(s, clubId, kind, 'peneira', { years: 2, fixedSalary: salary });
  c.offers.push(o);
  return acceptOffer(s, o.id);
}

describe('carreira — começo', () => {
  it('cria o jogador com atributos coerentes com a posição', () => {
    const s = game();
    const r = startCareer(s, 'ATA', 'd');
    expect(r.ok).toBe(true);
    const c = ensureCareer(s);
    expect(c.stage).toBe('amador');
    expect(c.attrs.chute).toBeGreaterThan(c.attrs.defesa);
    expect(overall(s)).toBeGreaterThan(25);
    expect(overall(s)).toBeLessThan(60);
    expect(s.achievements['carreira-inicio']).toBeDefined();
  });

  it('goleiro nasce com reflexo alto e linha com reflexo baixo', () => {
    const a = game(); startCareer(a, 'GOL', 'd');
    const b = game(); startCareer(b, 'ATA', 'd');
    expect(ensureCareer(a).attrs.goleiro).toBeGreaterThan(20);
    expect(ensureCareer(b).attrs.goleiro).toBeLessThan(20);
  });

  it('impede começar novamente, muito novo ou velho demais', () => {
    const s = game();
    expect(startCareer(s, 'MEI', 'd').ok).toBe(true);
    expect(startCareer(s, 'MEI', 'd').ok).toBe(false);
    expect(startCareer(game({ birth: mk(2018, 1, 1) }), 'MEI', 'd').ok).toBe(false);
    const old = startCareer(game({ birth: mk(1985, 1, 1) }), 'MEI', 'd');
    expect(old.ok).toBe(false);
  });

  it('save antigo sem carreira ganha estado vazio sem quebrar', () => {
    const s = game();
    delete s.career;
    expect(ensureCareer(s).stage).toBe('nenhum');
    expect(() => careerDaily(s)).not.toThrow();
    expect(() => advance(s, 3 * 24 * 60, false)).not.toThrow();
  });

  it('potencial cai com a idade de quem começa', () => {
    let young = 0; let old = 0;
    for (let i = 0; i < 12; i++) {
      const a = game(); a.rng = 1000 + i; startCareer(a, 'MEI', 'd'); young += ensureCareer(a).pot;
      const b = game({ birth: mk(1999, 5, 5) }); b.rng = 1000 + i; startCareer(b, 'MEI', 'd'); old += ensureCareer(b).pot;
    }
    expect(young).toBeGreaterThan(old);
  });
});

describe('carreira — treino', () => {
  it('treinar melhora a nota, gasta energia e tempo', () => {
    const s = game();
    startCareer(s, 'MEI', 'd');
    s.now = mk(2027, 1, 12, 10);
    const before = overall(s);
    const e = s.needs.energy;
    let gained = 0;
    for (let i = 0; i < 12; i++) {
      s.now = mk(2027, 1, 12 + i, 10);
      s.activity = null;
      s.needs.energy = 90; s.needs.satiety = 70;
      const r = trainSolo(s, 'tecnica', 'rua');
      expect(r.ok).toBe(true);
      gained++;
    }
    expect(gained).toBe(12);
    expect(overall(s)).toBeGreaterThanOrEqual(before);
    expect(ensureCareer(s).attrs.passe).toBeGreaterThan(0);
    expect(s.needs.energy).toBeLessThan(e);
    expect(s.activity?.kind).toBe('treino');
  });

  it('máximo de três treinos por dia e exige matrícula para escolinha', () => {
    const s = game();
    startCareer(s, 'ATA', 'd');
    s.now = mk(2027, 1, 12, 8);
    expect(trainSolo(s, 'finalizacao', 'escolinha').ok).toBe(false);
    expect(enroll(s, 'escolinha').ok).toBe(true);
    let n = 0;
    for (let i = 0; i < 4; i++) { s.activity = null; s.needs.energy = 90; s.health!.conditions = []; if (trainSolo(s, 'finalizacao', 'escolinha').ok) n++; }
    expect(n).toBe(3);
  });

  it('treino de goleiro só para goleiro e lesão impede treinar', () => {
    const s = game();
    startCareer(s, 'ATA', 'd');
    s.now = mk(2027, 1, 12, 10);
    expect(trainSolo(s, 'goleiro', 'rua').ok).toBe(false);
    injure(s, 0, 'teste');
    expect(trainSolo(s, 'tecnica', 'rua').ok).toBe(false);
  });

  it('escolinha cobra mensalidade no dia 1º e CT premium só em cidade grande', () => {
    const s = game();
    startCareer(s, 'MEI', 'd');
    expect(enroll(s, 'ct-premium').ok).toBe(false);
    expect(enroll(s, 'academia-futebol').ok).toBe(true);
    s.now = mk(2027, 2, 1, 0, 5);
    const n = s.finance.bills.length;
    careerDaily(s);
    expect(s.finance.bills.length).toBe(n + 1);
    expect(s.finance.bills[s.finance.bills.length - 1].amount).toBe(650);
  });

  it('a curva de idade reduz o ganho e o teto limita o atributo', () => {
    expect(ageGrowth(17, 'ritmo')).toBeGreaterThan(ageGrowth(30, 'ritmo'));
    const s = game();
    startCareer(s, 'ATA', 'd');
    const c = ensureCareer(s);
    expect(attrCap(c, 'chute')).toBeGreaterThan(attrCap(c, 'goleiro'));
  });

  it('um ano de treino diário leva um jovem de ~40 a uma nota bem maior', () => {
    const s = game();
    startCareer(s, 'MEI', 'd');
    const c = ensureCareer(s);
    c.pot = 85;
    const start = overall(s);
    for (let i = 0; i < 365; i++) {
      s.now = mk(2027, 1, 12) + i * DAY + 10 * HOUR;
      s.activity = null;
      s.needs = { energy: 90, sleep: 85, satiety: 70, health: 90, happiness: 65, stress: 25 };
      for (const d of ['tecnica', 'tatico']) { s.activity = null; s.needs.energy = 90; trainSolo(s, d, 'rua'); }
      s.health!.conditions = [];
    }
    const end = overall(s);
    expect(end - start).toBeGreaterThanOrEqual(5);
    expect(end - start).toBeLessThan(40);
  });
});

describe('carreira — várzea', () => {
  it('jogar várzea gera nota, cansa e limita 3 por semana', () => {
    const s = game();
    startCareer(s, 'ATA', 'd');
    s.now = mk(2027, 1, 12, 10);
    let n = 0;
    for (let i = 0; i < 4; i++) { s.activity = null; s.needs.energy = 90; s.health!.conditions = []; if (playVarzea(s).ok) n++; }
    expect(n).toBe(3);
    const rows = ensureCareer(s).matches;
    expect(rows[0].kind).toBe('varzea');
    expect(rows[0].rating).toBeGreaterThan(2);
  });
});

describe('carreira — peneiras', () => {
  it('lista peneiras reais, permite inscrever e cria compromisso', () => {
    const s = game();
    startCareer(s, 'MEI', 'd');
    refreshPeneiras(s);
    const c = ensureCareer(s);
    expect(c.peneiras.length).toBeGreaterThanOrEqual(3);
    const p = c.peneiras[0];
    expect(clubById(p.clubId)).toBeDefined();
    const r = signUpPeneira(s, p.id);
    expect(r.ok).toBe(true);
    expect(s.commitments.some((x) => x.payload?.peneiraId === p.id)).toBe(true);
    expect(signUpPeneira(s, p.id).ok).toBe(false);
  });

  it('faltar à peneira não gera proposta e jogador forte é aprovado', () => {
    const s = game();
    startCareer(s, 'MEI', 'd');
    const c = ensureCareer(s);
    refreshPeneiras(s);
    const weak = c.peneiras[0];
    signUpPeneira(s, weak.id);
    s.now = weak.date - 2 * HOUR;
    advance(s, 3 * 60, false);
    expect(c.offers.length).toBe(0);
    expect(c.peneiras.some((x) => x.id === weak.id)).toBe(false);

    // jogador pronto, no lugar certo
    const s2 = game();
    startCareer(s2, 'MEI', 'd');
    const c2 = ensureCareer(s2);
    for (const k of Object.keys(c2.attrs) as (keyof typeof c2.attrs)[]) if (k !== 'goleiro') c2.attrs[k] = 78;
    c2.fame = 40; c2.forma = 80;
    refreshPeneiras(s2);
    const p2 = c2.peneiras.find((x) => x.cost === 0) ?? c2.peneiras[0];
    s2.finance.balance = 5000;
    signUpPeneira(s2, p2.id);
    s2.now = p2.date - 3 * HOUR;
    s2.location.cityId = clubById(p2.clubId).cityId;
    s2.needs = { energy: 95, sleep: 90, satiety: 80, health: 95, happiness: 70, stress: 10 };
    ensureHealth(s2).fitness = 70;
    expect(peneiraScore(s2, p2)).toBeGreaterThan(70);
    advance(s2, 4 * 60, false);
    expect(c2.offers.length).toBe(1);
    expect(c2.offers[0].clubId).toBe(p2.clubId);
    expect(s2.achievements['carreira-peneira']).toBeDefined();
  });

  it('chegar sem preparo é reprovado com motivo', () => {
    const s = game();
    startCareer(s, 'MEI', 'd');
    const c = ensureCareer(s);
    refreshPeneiras(s);
    const p = c.peneiras.find((x) => x.cost === 0) ?? c.peneiras[0];
    s.finance.balance = 5000;
    signUpPeneira(s, p.id);
    for (const k of Object.keys(c.attrs) as (keyof typeof c.attrs)[]) c.attrs[k] = 14;
    c.pot = 40;
    s.now = p.date - 3 * HOUR;
    s.location.cityId = clubById(p.clubId).cityId;
    advance(s, 4 * 60, false);
    expect(c.offers.length).toBe(0);
    expect(s.notifications.some((n) => n.title.includes('Reprovado'))).toBe(true);
    expect(c.cooldown[p.clubId]).toBeGreaterThan(s.now);
  });
});

describe('carreira — contrato', () => {
  it('assinar tira do emprego, muda de cidade e agenda treinos', () => {
    const s = game({}, false);
    startCareer(s, 'ATA', 'd');
    expect(s.job).not.toBeNull();
    const r = signWith(s, 'santos', 'base');
    expect(r.ok).toBe(true);
    const c = ensureCareer(s);
    expect(c.stage).toBe('base');
    expect(s.job).toBeNull();
    expect(s.character.homeCityId).toBe('santos');
    expect(s.commitments.some((x) => x.payload?.career === 'treino')).toBe(true);
    expect(c.contract!.salary).toBeGreaterThan(0);
  });

  it('não assina com viagem comprada pendente', () => {
    const s = game();
    startCareer(s, 'ATA', 'd');
    s.bookings.push({ status: 'confirmada' } as never);
    const r = signWith(s, 'santos', 'base');
    expect(r.ok).toBe(false);
    expect(ensureCareer(s).contract).toBeNull();
  });

  it('salário líquido cai na conta no dia 5 com imposto', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'ATA', 'd');
    expect(signWith(s, 'mirassol', 'profissional', 8000).ok).toBe(true);
    s.now = mk(2027, 2, 5, 0, 5);
    s.lastProcessedDay = undefined as never;
    const b = s.finance.balance;
    careerDaily(s);
    expect(s.finance.balance - b).toBeGreaterThan(5000);
    expect(s.finance.balance - b).toBeLessThan(8000);
  });

  it('papel no elenco depende da nota e da confiança', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'ZAG', 'd');
    signWith(s, 'palmeiras', 'profissional', 20000);
    const c = ensureCareer(s);
    for (const k of Object.keys(c.attrs) as (keyof typeof c.attrs)[]) c.attrs[k] = 30;
    expect(['fora', 'reserva']).toContain(roleOf(s));
    for (const k of Object.keys(c.attrs) as (keyof typeof c.attrs)[]) c.attrs[k] = 95;
    expect(roleOf(s)).toBe('titular');
    c.trust = 10;
    expect(roleOf(s)).toBe('rotacao');
  });

  it('rescisão cobra multa e deixa o jogador livre', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'MEI', 'd');
    signWith(s, 'mirassol', 'profissional', 8000);
    s.finance.balance = 400000;
    const b = s.finance.balance;
    expect(terminateContract(s).ok).toBe(true);
    expect(s.finance.balance).toBeLessThan(b);
    expect(ensureCareer(s).stage).toBe('livre');
    expect(ensureCareer(s).contract).toBeNull();
    expect(s.commitments.some((x) => !x.done && x.payload?.career === 'treino')).toBe(false);
  });

  it('proposta de outro clube só vira contrato na janela de transferências', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'MEI', 'd');
    signWith(s, 'mirassol', 'profissional', 8000);
    const c = ensureCareer(s);
    s.now = mk(2027, 4, 10, 10);
    const o = buildOffer(s, 'santos', 'profissional', 'proposta', { years: 2 });
    c.offers.push(o);
    expect(transferWindowOpen(s)).toBe(false);
    expect(acceptOffer(s, o.id).ok).toBe(false);
    s.now = mk(2027, 7, 10, 10);
    s.rng = 7;
    c.offers = [];
    let done = false;
    for (let i = 0; i < 8 && !done; i++) {
      const o2 = buildOffer(s, 'santos', 'profissional', 'proposta', { years: 2 });
      c.offers = [o2];
      done = acceptOffer(s, o2.id).ok;
    }
    expect(done).toBe(true);
    expect(c.contract!.clubId).toBe('santos');
    expect(c.history.some((h) => h.clubId === 'mirassol')).toBe(true);
  });

  it('negociar pode melhorar o salário uma única vez e recusar tira a proposta', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'MEI', 'd');
    const c = ensureCareer(s);
    const o = buildOffer(s, 'mirassol', 'profissional', 'proposta', { years: 2 });
    c.offers.push(o);
    counterOffer(s, o.id);
    expect(counterOffer(s, o.id).ok).toBe(false);
    const o2 = buildOffer(s, 'santos', 'profissional', 'proposta', { years: 2 });
    c.offers.push(o2);
    expect(declineOffer(s, o2.id).ok).toBe(true);
    expect(c.offers.some((x) => x.id === o2.id)).toBe(false);
  });

  it('empréstimo volta ao clube de origem no fim', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'MEI', 'd');
    signWith(s, 'mirassol', 'profissional', 8000);
    const c = ensureCareer(s);
    s.now = mk(2027, 1, 20, 10);
    const o = buildOffer(s, 'londrina', 'emprestimo', 'emprestimo', { years: 1 });
    o.years = 0.25;
    c.offers.push(o);
    let ok = false;
    for (let i = 0; i < 6 && !ok; i++) { if (!c.offers.some((x) => x.id === o.id)) c.offers.push(o); ok = acceptOffer(s, o.id).ok; }
    expect(ok).toBe(true);
    expect(c.contract!.kind).toBe('emprestimo');
    expect(c.contract!.parent?.clubId).toBe('mirassol');
    c.contract!.to = s.now + 5 * DAY;
    s.now = c.contract!.to + 1 * DAY;
    careerDaily(s);
    expect(c.contract!.clubId).toBe('mirassol');
    expect(c.stage).toBe('pro');
  });

  it('contrato que acaba vira agente livre; base promove ou dispensa', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'MEI', 'd');
    signWith(s, 'mirassol', 'profissional', 8000);
    const c = ensureCareer(s);
    c.contract!.to = s.now + 5 * DAY;
    s.now += 6 * DAY;
    careerDaily(s);
    expect(c.stage).toBe('livre');
    expect(c.history[0].reason).toContain('Fim');
  });

  it('base: perto do fim vem a proposta de profissional, válida até o contrato acabar', () => {
    const s = game({ birth: mk(2007, 3, 2) });
    startCareer(s, 'ATA', 'd');
    const c = ensureCareer(s);
    for (const k of Object.keys(c.attrs) as (keyof typeof c.attrs)[]) if (k !== 'goleiro') c.attrs[k] = 70;
    expect(signWith(s, 'corinthians', 'base').ok).toBe(true);
    c.contract!.to = s.now + 80 * DAY;
    careerDaily(s);
    const o = c.offers.find((x) => x.source === 'promocao');
    expect(o).toBeDefined();
    expect(o!.expires).toBeGreaterThanOrEqual(c.contract!.to);
    s.now = c.contract!.to + DAY;
    careerDaily(s);
    expect(c.stage).toBe('amador');
    expect(c.offers.some((x) => x.source === 'promocao')).toBe(true);
    expect(acceptOffer(s, o!.id).ok).toBe(true);
    expect(c.stage).toBe('pro');
    expect(c.contract!.kind).toBe('profissional');
    expect(s.achievements['carreira-profissional']).toBeDefined();
  });

  it('renovação troca o contrato sem passar por agente livre', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'MEI', 'd');
    signWith(s, 'mirassol', 'profissional', 8000);
    const c = ensureCareer(s);
    const o = buildOffer(s, 'mirassol', 'profissional', 'renovacao', { years: 3, until: s.now + 60 * DAY });
    c.offers.push(o);
    expect(acceptOffer(s, o.id).ok).toBe(true);
    expect(c.stage).toBe('pro');
    expect(c.history.length).toBe(0);
    expect(c.contract!.to).toBeGreaterThan(s.now + 2.9 * 365 * DAY);
  });

  it('empresário exige fama para os grandes e aumenta o valor de mercado', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'MEI', 'd');
    expect(hireAgent(s, 'elite').ok).toBe(false);
    const m0 = marketScore(s);
    expect(hireAgent(s, 'indicado').ok).toBe(true);
    expect(marketScore(s)).toBeGreaterThan(m0);
  });

  it('pedir para sair derruba a confiança e dispensa evita falta', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'MEI', 'd');
    signWith(s, 'mirassol', 'profissional', 8000);
    const c = ensureCareer(s);
    const t = c.trust;
    expect(requestTransfer(s).ok).toBe(true);
    expect(c.trust).toBeLessThan(t);
    c.trust = 95;
    s.rng = 11;
    const r = askLeave(s, 2);
    if (r.ok) expect(c.leaveUntil).toBeGreaterThan(s.now);
  });
});

describe('carreira — rotina do profissional', () => {
  it('treino marcado melhora atributos; faltar custa confiança', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'MEI', 'd');
    signWith(s, 'mirassol', 'profissional', 8000);
    const c = ensureCareer(s);
    s.now = mk(2027, 1, 12, 8, 0);
    s.location.cityId = s.character.homeCityId;
    s.commitments = s.commitments.filter((x) => !x.payload?.career);
    c.leaveUntil = undefined;
    scheduleWeek(s);
    const trainings = s.commitments.filter((x) => x.payload?.career === 'treino' && !x.done);
    expect(trainings.length).toBeGreaterThan(2);
    const first = trainings.sort((a, b) => a.start - b.start)[0];
    const t0 = c.trust;
    s.now = first.start - HOUR;
    advance(s, 2 * 60, false);
    expect(c.trust).toBeGreaterThanOrEqual(t0);
    // faltou
    const second = s.commitments.filter((x) => x.payload?.career === 'treino' && !x.done).sort((a, b) => a.start - b.start)[0];
    s.location.cityId = 'rio';
    const t1 = c.trust;
    s.now = second.start - HOUR;
    s.activity = null;
    advance(s, 2 * 60, false);
    expect(c.trust).toBeLessThan(t1);
    expect(c.missed).toBeGreaterThan(0);
  });

  it('jogo do clube vira linha com nota; gols nunca passam dos gols do time', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'ATA', 'd');
    signWith(s, 'mirassol', 'profissional', 8000);
    const c = ensureCareer(s);
    for (const k of Object.keys(c.attrs) as (keyof typeof c.attrs)[]) c.attrs[k] = 90;
    c.trust = 90;
    s.location.cityId = s.character.homeCityId;
    const fx = s.league.fixtures.filter((f) => (f.home === 'mirassol' || f.away === 'mirassol') && !f.played).sort((a, b) => a.kickoff - b.kickoff).slice(0, 12);
    for (const f of fx) {
      s.now = f.kickoff - 4 * HOUR;
      s.activity = null;
      s.needs.energy = 95;
      ensureHealth(s).conditions = [];
      advance(s, 8 * 60, false);
      s.pendingEvents = [];
    }
    const rows = c.matches.filter((m) => m.kind === 'oficial');
    expect(rows.length).toBeGreaterThanOrEqual(5);
    for (const m of rows) {
      const team = m.clubId === 'mirassol' ? (m.home ? m.hg : m.ag) : 0;
      expect(m.goals).toBeLessThanOrEqual(team);
      if (m.min > 0) { expect(m.rating).toBeGreaterThanOrEqual(3); expect(m.rating).toBeLessThanOrEqual(10); }
    }
    const t = totals(c);
    expect(t.apps).toBeGreaterThan(0);
    expect(t.apps).toBeLessThanOrEqual(rows.length);
  });

  it('lesão grave dispara a escolha de cirurgia e pode deixar sequela', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'ATA', 'd');
    signWith(s, 'mirassol', 'profissional', 8000);
    const c = ensureCareer(s);
    let id: string | null = null;
    for (let i = 0; i < 40 && id !== 'ligamento'; i++) { s.health!.conditions = []; s.pendingEvents = []; id = injure(s, 1, 'teste'); }
    expect(id).toBe('ligamento');
    expect(s.pendingEvents.some((e) => e.title.includes('joelho'))).toBe(true);
    const ev = s.pendingEvents[0];
    const before = c.attrs.ritmo;
    const msg = resolveCareerEvent(s, 'car-cirurgia:clube', ev.data);
    expect(msg).toBeTruthy();
    expect(c.attrs.ritmo).toBeLessThanOrEqual(before);
    expect(hasCond(s, 'ligamento')).toBe(true);
  });

  it('lesionado não joga e fica no departamento médico', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'ATA', 'd');
    signWith(s, 'mirassol', 'profissional', 8000);
    const c = ensureCareer(s);
    injure(s, 0, 'teste');
    const f = s.league.fixtures.filter((x) => (x.home === 'mirassol' || x.away === 'mirassol') && !x.played).sort((a, b) => a.kickoff - b.kickoff)[0];
    s.now = f.kickoff - 4 * HOUR;
    s.location.cityId = s.character.homeCityId;
    for (const cond of s.health!.conditions) cond.until = s.now + 30 * DAY;
    advance(s, 8 * 60, false);
    const row = c.matches.find((m) => m.fixtureId === f.id);
    expect(row?.role).toBe('dm');
    expect(row?.min).toBe(0);
  });

  it('balada na véspera custa rendimento e escolha de dormir cedo dá confiança', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'MEI', 'd');
    signWith(s, 'mirassol', 'profissional', 8000);
    const c = ensureCareer(s);
    const t = c.trust;
    resolveCareerEvent(s, 'car-balada:recusar', {});
    expect(c.trust).toBeGreaterThan(t);
    resolveCareerEvent(s, 'car-balada:ir', { kickoff: s.now + DAY });
    expect(c.hangoverUntil).toBeGreaterThan(s.now);
  });

  it('proposta de aposta: aceitar marca o risco, denunciar dá fama', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'MEI', 'd');
    signWith(s, 'mirassol', 'profissional', 8000);
    const c = ensureCareer(s);
    const f = c.fame;
    resolveCareerEvent(s, 'car-aposta:denunciar', {});
    expect(c.fame).toBeGreaterThan(f);
    const b = s.finance.balance;
    resolveCareerEvent(s, 'car-aposta:aceitar', {});
    expect(c.marks['fix']).toBeGreaterThan(0);
    expect(s.finance.balance).toBeGreaterThan(b);
  });
});

describe('carreira — fim e integração', () => {
  it('aposentar encerra contrato, pago, e vira memória', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'MEI', 'd');
    signWith(s, 'mirassol', 'profissional', 8000);
    const c = ensureCareer(s);
    expect(retire(s).ok).toBe(true);
    expect(c.stage).toBe('aposentado');
    expect(c.contract).toBeNull();
    expect(s.memories?.some((m) => m.key === 'carreira-fim')).toBe(true);
    expect(retire(s).ok).toBe(false);
    expect(() => advance(s, 5 * 24 * 60, false)).not.toThrow();
  });

  it('um ano inteiro de profissional corre sem erro e gera jogos, salário e agenda', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'MEI', 'd');
    signWith(s, 'mirassol', 'profissional', 9000);
    const c = ensureCareer(s);
    c.trust = 80;
    for (let d = 0; d < 330; d++) {
      s.pendingEvents = [];
      s.needs.energy = Math.max(s.needs.energy, 60);
      advance(s, 24 * 60, false);
    }
    expect(c.matches.filter((m) => m.kind === 'oficial').length).toBeGreaterThan(10);
    expect(c.earned).toBeGreaterThan(30000);
    expect(ageAt(s.character.birth, s.now)).toBeGreaterThanOrEqual(23);
    const ovr = overallOf(c.attrs, c.pos);
    expect(ovr).toBeGreaterThan(25);
    expect(ovr).toBeLessThan(100);
  }, 120000);

  it('calendário não permite apagar compromissos da carreira', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'MEI', 'd');
    signWith(s, 'mirassol', 'profissional', 8000);
    expect(s.commitments.filter((x) => x.payload?.career).every((x) => x.kind === 'pessoal')).toBe(true);
  });

  it('dia de semana de treino é de terça a sexta para profissional', () => {
    const s = game({ birth: mk(2003, 3, 2) });
    startCareer(s, 'MEI', 'd');
    signWith(s, 'mirassol', 'profissional', 8000);
    const wds = s.commitments.filter((x) => x.payload?.career === 'treino').map((x) => weekday(startOfDay(x.start)));
    expect(wds.length).toBeGreaterThan(0);
    expect(wds.every((d) => d >= 2 && d <= 5)).toBe(true);
  });
});
