import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { mk } from '../time';
import { DIFFICULTIES, difficultyOf, scaleNeedsDrop, setDifficulty } from '../difficulty';
import { GOALS, allGoals, checkGoals, claimAllGoals, claimGoal, ensureGoals, goalReward, togglePin } from '../goals';
import { answerShout, finishQuiz, quizFor, quizPrize, shoutDue } from '../liveGames';
import { financeDaily, generateMonthBills } from '../finance';
import { CLUBS } from '../../data/clubs';
import { QUIZ } from '../../data/quiz';
import type { Fixture } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'repositor',
  personality: 'equilibrado', education: 'superior',
};
const fx = (id = 'fx1'): Fixture => ({ id, home: 'corinthians', away: 'palmeiras', kickoff: 0 } as unknown as Fixture);

describe('modos de dificuldade', () => {
  it('padrão é realista e não muda nada', () => {
    const s = createGame(input);
    expect(s.difficulty).toBeUndefined();
    expect(difficultyOf(s).id).toBe('realista');
    const base = createGame({ ...input, difficulty: 'realista' });
    expect(base.finance.balance).toBe(s.finance.balance);
  });
  it('saldo inicial segue o modo', () => {
    const r = createGame(input).finance.balance;
    expect(createGame({ ...input, difficulty: 'relaxado' }).finance.balance).toBeGreaterThan(r);
    expect(createGame({ ...input, difficulty: 'hardcore' }).finance.balance).toBeLessThan(r);
  });
  it('contas e salário mudam com o modo; contrato não', () => {
    const mk1 = (d?: 'relaxado' | 'hardcore') => {
      const s = createGame({ ...input, difficulty: d });
      s.now = mk(2027, 3, 1, 8); s.finance.bills = [];
      generateMonthBills(s);
      return s.finance.bills.reduce((a, b) => a + b.amount, 0);
    };
    const normal = mk1(); 
    expect(mk1('hardcore')).toBeGreaterThan(normal);
    expect(mk1('relaxado')).toBeLessThan(normal);
    const pay = (d?: 'relaxado' | 'hardcore') => {
      const s = createGame({ ...input, difficulty: d });
      s.now = mk(2027, 3, 5, 8); s.finance.pendingSalary = 1000; const b = s.finance.balance;
      financeDaily(s);
      return s.finance.balance - b;
    };
    expect(pay('hardcore')).toBeLessThan(pay());
    expect(pay('relaxado')).toBeGreaterThan(pay());
  });
  it('necessidades descem mais rápido no hardcore', () => {
    const s = createGame({ ...input, difficulty: 'hardcore' });
    const before = { sleep: 80, satiety: 80, energy: 80 };
    s.needs.sleep = 70; s.needs.satiety = 70; s.needs.energy = 70;
    scaleNeedsDrop(s, before);
    expect(s.needs.sleep).toBeCloseTo(80 - 10 * DIFFICULTIES.hardcore.needs);
    s.needs.sleep = 90; scaleNeedsDrop(s, before);
    expect(s.needs.sleep).toBe(90); // subir não é afetado
  });
  it('trocar de modo no meio do jogo', () => {
    const s = createGame(input);
    expect(setDifficulty(s, 'hardcore').ok).toBe(true);
    expect(difficultyOf(s).id).toBe('hardcore');
  });
});

describe('metas de longo prazo', () => {
  it('save antigo conta o que já foi feito e recompensa uma vez', () => {
    const s = createGame(input);
    s.now = mk(2027, 5, 5, 10);
    s.fan.gamesAttended = 60;
    s.fan.stadiums = CLUBS.slice(0, 14).map((c) => c.stadium);
    checkGoals(s, true);
    const g = ensureGoals(s);
    expect(g.done['jogos-50']).toBeDefined();
    expect(g.done['tour-a-10']).toBeDefined();
    expect(g.done['tour-a']).toBeUndefined();
    const b = s.finance.balance;
    expect(claimGoal(s, 'jogos-50').ok).toBe(true);
    expect(s.finance.balance).toBe(b + goalReward(s, GOALS.find((x) => x.id === 'jogos-50')!));
    expect(claimGoal(s, 'jogos-50').ok).toBe(false);
    expect(claimGoal(s, 'jogos-200').ok).toBe(false);
  });
  it('hardcore paga mais, e resgatar 5 metas libera a conquista', () => {
    const a = createGame(input); const h = createGame({ ...input, difficulty: 'hardcore' });
    const def = GOALS[0];
    expect(goalReward(h, def)).toBeGreaterThan(goalReward(a, def));
    a.fan.gamesAttended = 300; a.fan.awayGames = 20; a.fan.classicsAttended = 9; a.fan.finalsAttended = 5; a.fan.trips = 40;
    a.now = mk(2027, 5, 5, 10);
    checkGoals(a, true);
    expect(claimAllGoals(a).ok).toBe(true);
    expect(a.achievements['metas-5']).toBeDefined();
  });
  it('fixar até 3 e lista completa', () => {
    const s = createGame(input);
    for (const id of ['tour-a', 'tour-b', 'fora-10']) expect(togglePin(s, id).ok).toBe(true);
    expect(togglePin(s, 'jogos-50').ok).toBe(false);
    expect(allGoals(s).length).toBe(GOALS.length);
  });
});

describe('jogos ao vivo: grito e quiz', () => {
  it('grito paga pontos por nível e não repete', () => {
    const s = createGame(input);
    s.liveBoost = undefined;
    s.league.season = s.league.season ?? 2027;
    const h0 = s.needs.happiness;
    expect(answerShout(s, 'fx1:ini', 25).ok).toBe(true);
    expect(s.liveBoost!.games!.shout.great).toBe(1);
    expect(s.needs.happiness).toBeGreaterThanOrEqual(h0);
    expect(answerShout(s, 'fx1:ini', 25).ok).toBe(false);
    expect(shoutDue(s, fx('fx2'), 22)?.key).toBe('ini');
    expect(shoutDue(s, fx('fx2'), 22.0)?.fullKey).toBe('fx2:ini');
  });
  it('quiz tem 3 perguntas válidas e prêmio por acerto', () => {
    const s = createGame(input);
    for (let i = 0; i < 40; i++) {
      const qs = quizFor(s, fx(`f${i}`));
      expect(qs).toHaveLength(3);
      for (const q of qs) {
        expect(new Set(q.options).size).toBe(q.options.length);
        expect(q.options.length).toBe(4);
        expect(q.correct).toBeGreaterThanOrEqual(0);
        expect(q.correct).toBeLessThan(4);
      }
    }
    expect(quizFor(s, fx('a'))).toEqual(quizFor(s, fx('a')));
    expect(new Set(QUIZ.map((q) => q.q)).size).toBe(QUIZ.length);
    const b = s.finance.balance;
    expect(finishQuiz(s, fx('z'), 3).ok).toBe(true);
    expect(s.finance.balance).toBe(b + quizPrize(s, 3));
    expect(s.achievements['quiz-gabarito']).toBeDefined();
    expect(finishQuiz(s, fx('z'), 3).ok).toBe(false);
  });
});
