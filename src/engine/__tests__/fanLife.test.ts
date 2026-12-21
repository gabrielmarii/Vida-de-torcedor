import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { DAY, HOUR, mk } from '../time';
import { charge } from '../finance';
import { BAG_IDS, breakCharm, budgetNow, buyBagItem, fanLifeDaily, fanLifeOnFullTime, packBag, setFanBudget, toggleCharm, withdrawPiggy, ensureFanLife } from '../fanLife';
import { fam, fanFamilyDaily, fanFamilyOnStadium, passHeirloom, planFirstGame, resolveFamilyEvent } from '../fanFamily';
import { ensureLife } from '../life';
import { fanCelebrateDaily, fanCelebrateOnBra, planStreet, resolveCelebrateEvent, streetOf, titleAnniversaries } from '../fanCelebrate';
import { ensureClubMood } from '../clubMood';
import { makePerson } from '../social';
import { BRA_M } from '../../data/nations';
import type { Fixture } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 6, 10), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
function setup() {
  const s = createGame(input);
  s.pendingEvents = [];
  s.finance.balance = 100000;
  const f = s.league.fixtures.filter((x) => !x.played && x.home === 'corinthians' && x.kickoff > s.now + 3 * DAY)[0];
  return { s, f };
}
const stub = () => undefined;

describe('orçamento do torcedor', () => {
  it('alerta em 80% e 100%, e fecha o mês no azul com cofrinho', () => {
    const { s } = setup();
    s.now = mk(2027, 3, 10, 12);
    setFanBudget(s, { on: true, limit: 1000 });
    charge(s, 850, 'futebol', 'Ingresso X');
    expect(s.notifications.some((n) => n.title.includes('80%'))).toBe(true);
    charge(s, 200, 'viagens', 'Viagem');
    expect(s.notifications.some((n) => n.title.includes('estourou'))).toBe(true);
    expect(budgetNow(s).tone).toBe('bad');
    // mês seguinte: sem gastos novos => fecha o mês anterior estourado (streak zero)
    s.now = mk(2027, 4, 1, 9);
    fanLifeDaily(s);
    expect(ensureFanLife(s).budget.closed[0].ok).toBe(false);
  });
  it('mês dentro do limite guarda a sobra e permite resgatar', () => {
    const { s } = setup();
    s.now = mk(2027, 3, 10, 12);
    setFanBudget(s, { on: true, limit: 1000 });
    charge(s, 400, 'futebol', 'Ingresso Y');
    s.now = mk(2027, 4, 1, 9);
    const before = s.finance.balance;
    fanLifeDaily(s);
    const b = ensureFanLife(s).budget;
    expect(b.streak).toBe(1);
    expect(b.piggy).toBe(600);
    expect(s.finance.balance).toBe(before - 600);
    expect(withdrawPiggy(s, 600).ok).toBe(true);
    expect(s.finance.balance).toBe(before);
  });
});

describe('mala e superstições', () => {
  it('quem tem o item e esquece sofre; quem leva ganha humor', () => {
    const { s, f } = setup();
    expect(buyBagItem(s, 'fone').ok).toBe(true);
    expect(BAG_IDS.length).toBeGreaterThan(5);
    // jogo grande pede fone: força clássico via estágio de final
    f.stage = 'Final';
    s.fanLife!.bag.auto = false;
    const base = s.needs.stress;
    f.played = true; f.hg = 0; f.ag = 1;
    s.matchLog.push({ fixtureId: f.id, how: 'estadio', t: f.kickoff });
    fanLifeOnFullTime(s, f, 'D', 'estadio');
    expect(s.needs.stress).toBeGreaterThan(base); // esqueceu o fone
    expect(s.fanLife!.log[0].text).toMatch(/fone/);
  });
  it('empacotar só aceita o que você tem', () => {
    const { s, f } = setup();
    buyBagItem(s, 'bone');
    expect(packBag(s, f.id, ['bone', 'fone']).ok).toBe(true);
    expect(s.fanLife!.bag.packed[f.id]).toEqual(['bone']);
  });
  it('ritual: lenda com 5 vitórias e culpa ao quebrar e perder', () => {
    const { s, f } = setup();
    expect(toggleCharm(s, 'meia').ok).toBe(true);
    for (let i = 0; i < 5; i++) fanLifeOnFullTime(s, { ...f, id: `g${i}` } as Fixture, 'V', 'tv');
    expect(s.fanLife!.charms.rec.meia!.legend).toBe(true);
    expect(s.memories.some((m) => m.key === 'lenda:meia')).toBe(true);
    breakCharm(s, f.id, 'meia');
    const st = s.needs.stress;
    fanLifeOnFullTime(s, f, 'D', 'tv');
    expect(s.needs.stress).toBeGreaterThanOrEqual(st + 4);
    expect(toggleCharm(s, 'amuleto').ok).toBe(false);
  });
});

describe('família torcedora', () => {
  it('primeiro jogo do filho: preparo bom vira memória e escolha de time', () => {
    const { s, f } = setup();
    const kid = makePerson(s, 'filho', { birth: s.now - 7 * 365 * DAY, name: 'Silva' });
    s.people.push(kid);
    ensureLife(s).kids[kid.id] = { school: 'nenhuma', loyalty: 60, games: 0, plan: false } as never;
    f.kickoff = s.now + 5 * DAY;
    const r = planFirstGame(s, kid.id, f.id, { abafador: true, lanche: true, camisa: true, cedo: true });
    expect(r.ok).toBe(true);
    const t = s.tickets.find((x) => x.fixtureId === f.id)!;
    expect(t.companions).toContain(kid.id);
    t.status = 'usado';
    f.played = true; f.hg = 2; f.ag = 0;
    s.rng = 7;
    fanFamilyOnStadium(s, f, 'V');
    const plan = fam(s).plans[0];
    expect(plan.status).toBe('feito');
    expect(plan.joy!).toBeGreaterThanOrEqual(75);
    expect(s.memories.some((m) => m.key === `primeiro-jogo-mirim:${kid.id}`)).toBe(true);
    expect(planFirstGame(s, kid.id, f.id, { abafador: true, lanche: true, camisa: true, cedo: true }).ok).toBe(false);
  });
  it('avô conta histórias, passa o amuleto e ele pode ir para o neto', () => {
    const { s } = setup();
    const avo = makePerson(s, 'avo', { gender: 'm', name: 'Silva' });
    avo.affinity = 70;
    s.people.push(avo);
    const kid = makePerson(s, 'filho', { birth: s.now - 6 * 365 * DAY, name: 'Silva' });
    s.people.push(kid);
    ensureLife(s).kids[kid.id] = { school: 'nenhuma', loyalty: 20, games: 0, plan: false } as never;
    for (let i = 0; i < 3; i++) expect(resolveFamilyEvent(s, 'fl:story:ouvir', { personId: avo.id }, stub)).toBeTruthy();
    expect(fam(s).stories).toBe(3);
    resolveFamilyEvent(s, 'fl:heir:aceitar', { personId: avo.id }, stub);
    expect(fam(s).heirloom).toBeTruthy();
    expect(s.inventory.some((i) => i.itemId.startsWith('heranca:'))).toBe(true);
    expect(toggleCharm(s, 'amuleto').ok).toBe(true);
    expect(passHeirloom(s, kid.id).ok).toBe(true);
    expect(s.inventory.some((i) => i.itemId.startsWith('heranca:'))).toBe(false);
    expect(ensureLife(s).kids[kid.id].loyalty).toBe(45);
  });
  it('no seu aniversário, gente próxima dá presente de torcedor', () => {
    const { s } = setup();
    s.now = mk(2027, 6, 10, 9);
    for (const p of s.people) p.affinity = 90;
    s.rng = 3;
    fanFamilyDaily(s);
    expect(fam(s).giftYears).toContain(2027);
    expect(fam(s).givenLog.length).toBeGreaterThan(0);
  });
});

describe('celebrar', () => {
  it('aniversário de título dispara evento e churrasco gasta e anima', () => {
    const { s } = setup();
    ensureClubMood(s).fests.push({ key: 'brasileirao-2027', name: 'Brasileirão 2027', trophy: 'Taça', tier: 'major', t: mk(2027, 12, 8, 21), sent: [] });
    s.now = mk(2029, 12, 8, 9);
    expect(titleAnniversaries(s)[0].years).toBe(2);
    fanCelebrateDaily(s);
    const ev = s.pendingEvents.find((e) => e.id.startsWith('ev-fl-anv'))!;
    expect(ev).toBeTruthy();
    fanCelebrateDaily(s);
    expect(s.pendingEvents.filter((e) => e.id.startsWith('ev-fl-anv')).length).toBe(1);
    const b = s.finance.balance;
    const msg = resolveCelebrateEvent(s, 'fl:anv:churrasco', ev.data, stub);
    expect(msg).toMatch(/Churrasco feito/);
    expect(s.finance.balance).toBeLessThan(b);
  });
  it('rua pintada: monta, faz festa no jogo do Brasil e desmonta na eliminação', () => {
    const { s } = setup();
    s.now = mk(2027, 6, 1, 10);
    const r = planStreet(s, 'copa-feminina', 2027, ['pintura', 'bandeirinhas'], 10);
    expect(r.ok).toBe(true);
    expect(planStreet(s, 'copa-feminina', 2027, ['pintura'], 3).ok).toBe(false);
    s.now = mk(2027, 6, 20, 10);
    fanCelebrateDaily(s);
    expect(streetOf(s, 'copa-feminina', 2027)!.status).toBe('pronta');
    const fx = (stage: string | undefined, hg: number, ag: number, day: number): Fixture => ({ id: `br${day}`, comp: 'selecoes', cup: 'copa-feminina', round: 1, stage, home: 'sel-bra-f', away: 'sel-x', kickoff: mk(2027, 6, day, 20), played: true, hg, ag } as unknown as Fixture);
    void BRA_M;
    const h = s.needs.happiness;
    fanCelebrateOnBra(s, fx(undefined, 2, 0, 25), true);
    expect(s.needs.happiness).toBeGreaterThan(h);
    expect(streetOf(s, 'copa-feminina', 2027)!.games).toBe(1);
    fanCelebrateOnBra(s, fx('Oitavas', 0, 1, 40 - 10), true);
    expect(streetOf(s, 'copa-feminina', 2027)!.status).toBe('desmontada');
    void HOUR;
  });
});
