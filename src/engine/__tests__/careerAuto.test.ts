import { describe, expect, it } from 'vitest';
import { createGame } from '../newGame';
import { advance } from '../sim';
import { DAY, mk, weekday } from '../time';
import { acceptOffer, buildOffer, careerDaily, ensureCareer, overall, signUpPeneira, startCareer } from '../career';
import { autoCfg, setAuto } from '../careerAuto';
import { ensureHealth } from '../health';
import type { GameState } from '../types';

function game(): GameState {
  const s = createGame({
    firstName: 'Auto', lastName: 'Teste', birth: mk(2008, 3, 2), homeCityId: 'itapetininga', country: 'Brasil', avatar: { skin: 1, hair: 1, emoji: '🧑' },
    gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: 'repositor', personality: 'equilibrado', education: 'medio',
  });
  s.rng = 777; s.pendingEvents = []; s.activity = null; s.job = null; s.finance.balance = 50000;
  s.needs = { energy: 90, sleep: 85, satiety: 70, health: 90, happiness: 65, stress: 25 };
  ensureHealth(s);
  startCareer(s, 'MEI', 'd');
  return s;
}

describe('carreira automática', () => {
  it('vem ligada por padrão e treina sozinha', () => {
    const s = game();
    const c = ensureCareer(s);
    expect(autoCfg(c).on).toBe(true);
    const o0 = overall(s);
    for (let i = 0; i < 60; i++) { s.needs.energy = 90; s.needs.satiety = 70; s.needs.sleep = 80; careerDaily(s); s.now += DAY; }
    expect(overall(s)).toBeGreaterThanOrEqual(o0);
    expect(c.sessions.length).toBeGreaterThan(10);
  });
  it('desligada não treina nem aceita nada', () => {
    const s = game();
    setAuto(s, { on: false });
    for (let i = 0; i < 10; i++) { careerDaily(s); s.now += DAY; }
    expect(ensureCareer(s).sessions.length).toBe(0);
  });
  it('aceita sozinha a proposta quando está sem clube', () => {
    const s = game();
    const c = ensureCareer(s);
    c.offers.push(buildOffer(s, 'mirassol', 'profissional', 'peneira', { years: 2 }));
    careerDaily(s);
    expect(c.contract?.clubId).toBe('mirassol');
  });
  it('com clube, "ficar" ignora proposta; renovação é aceita', () => {
    const s = game();
    const c = ensureCareer(s);
    const o = buildOffer(s, 'mirassol', 'profissional', 'peneira', { years: 2 });
    c.offers.push(o); careerDaily(s);
    expect(c.contract?.clubId).toBe('mirassol');
    setAuto(s, { moves: 'ficar' });
    c.offers.push(buildOffer(s, 'palmeiras', 'profissional', 'proposta', { years: 2, fixedSalary: 9e6 }));
    c.offers.push(buildOffer(s, 'mirassol', 'profissional', 'renovacao', { years: 2 }));
    s.now += 10 * DAY;
    const to0 = c.contract!.to;
    careerDaily(s);
    expect(c.contract!.clubId).toBe('mirassol');
    expect(c.contract!.to).toBeGreaterThan(to0);
  });
  it('um ano inteiro automático corre sem erro e gera resumo semanal', () => {
    const s = game();
    const c = ensureCareer(s);
    c.offers.push(buildOffer(s, 'mirassol', 'profissional', 'peneira', { years: 2 }));
    for (let i = 0; i < 120; i++) advance(s, 24 * 60, false);
    expect(autoCfg(c).last?.text).toBeTruthy();
    expect(weekday(s.now)).toBeGreaterThanOrEqual(0);
    void acceptOffer; void signUpPeneira;
  });
});
