import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { mk, DAY } from '../time';
import { charge, setBudget, takeLoan, addGoal } from '../finance';
import { agenda } from '../calendar';
import { unlock } from '../achievements';
import {
  budgetForecast, catHistory, claimReward, debtSummary, ensureLifeUp, goalIdeas, goalPace, lifeUpDaily, monthKeys, monthTotal, pendingRewards, recapNow, renegotiateLoan,
  renegotiateQuote, resolveLifeUpEvent, settleOverdue, settleQuote, upcomingBirthdays, weekRoutine, weekStart,
} from '../lifeUp';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'repositor',
  personality: 'equilibrado', education: 'superior',
};
function game() {
  const s = createGame(input);
  s.pendingEvents = [];
  s.activity = null;
  s.now = mk(2027, 2, 9, 10);
  s.finance.balance = 9000;
  return s;
}

describe('vida e finanças melhores', () => {
  it('histórico por categoria e previsão do orçamento', () => {
    const s = game();
    const base = monthTotal(s, '2027-02');
    setBudget(s, 'lazer', 300);
    charge(s, 120, 'lazer', 'Cinema');
    charge(s, 80, 'alimentacao', 'Mercado');
    expect(monthTotal(s, '2027-02')).toBe(base + 200);
    const f = budgetForecast(s);
    expect(f.rows[0].cat).toBe('lazer');
    expect(f.rows[0].projected).toBeGreaterThan(300);
    expect(f.rows[0].state).toBe('estoura');
    expect(monthKeys(s.now, 3)).toEqual(['2026-12', '2027-01', '2027-02']);
    expect(catHistory(s, '2027-02').some((r) => r.cat === 'lazer')).toBe(true);
  });

  it('metas: ritmo e sugestões', () => {
    const s = game();
    expect(goalIdeas(s).length).toBeGreaterThan(2);
    addGoal(s, 'Reserva de emergência', '🐷', 6000, 12, 0);
    expect(goalIdeas(s).some((i) => i.key === 'reserva')).toBe(false);
    const p = goalPace(s, s.finance.goals![0].id)!;
    expect(p.need).toBeGreaterThan(400);
  });

  it('dívidas: renegociar empréstimo e acordo de contas atrasadas', () => {
    const s = game();
    takeLoan(s, 3000, 12);
    const id = s.finance.loans[0].id;
    const old = s.finance.loans[0].monthly;
    const q = renegotiateQuote(s, id, 36)!;
    expect(q.monthly).toBeLessThan(old);
    expect(renegotiateLoan(s, id, 36).ok).toBe(true);
    expect(s.finance.loans[0].remaining).toBe(36);
    expect(renegotiateLoan(s, id, 24).ok).toBe(false);
    s.finance.bills.push({ id: 'b1', kind: 'agua', name: 'Água', amount: 100, due: s.now - 20 * DAY, paid: false, overdueDays: 20, fine: 10 });
    expect(debtSummary(s).level).toBe('critico');
    expect(settleQuote(s).total).toBe(103);
    expect(settleOverdue(s).ok).toBe(true);
    expect(s.finance.bills.find((b) => b.id === 'b1')!.paid).toBe(true);
  });

  it('aviso de parcela chegando', () => {
    const s = game();
    takeLoan(s, 1000, 6);
    s.finance.loans[0].nextDue = s.now + 2 * DAY;
    lifeUpDaily(s);
    expect(s.notifications.some((n) => n.title.includes('Parcela do empréstimo'))).toBe(true);
  });

  it('conquista paga recompensa e antigas podem ser resgatadas', () => {
    const s = game();
    const b = s.finance.balance;
    unlock(s, 'primeiro-jogo');
    expect(s.finance.balance).toBe(b);
    lifeUpDaily(s);
    expect(s.finance.balance).toBe(b + 150);
    s.achievements['primeira-camisa'] = s.now; // save antigo
    expect(pendingRewards(s).map((a) => a.id)).toContain('primeira-camisa');
    expect(claimReward(s, 'primeira-camisa').ok).toBe(true);
    expect(claimReward(s, 'primeira-camisa').ok).toBe(false);
  });

  it('evento de trabalho mexe em desempenho e dinheiro', () => {
    const s = game();
    s.job!.performance = 50;
    const m = s.finance.balance;
    expect(resolveLifeUpEvent(s, 'wk:ficar')).toContain('Desempenho');
    expect(s.job!.performance).toBe(55);
    resolveLifeUpEvent(s, 'wk:plantao');
    expect(s.finance.balance).toBe(m + 220);
    expect(ensureLifeUp(s).work.count).toBe(2);
    expect(resolveLifeUpEvent(s, 'outra:coisa')).toBeNull();
  });

  it('aniversários próximos e lembrete', () => {
    const s = game();
    const p = s.people.find((x) => x.role === 'amigo')!;
    const d = new Date(s.now + 7 * DAY);
    p.birth = Date.UTC(1995, d.getUTCMonth(), d.getUTCDate());
    expect(upcomingBirthdays(s, 10).some((b) => b.id === p.id && b.days === 7)).toBe(true);
    lifeUpDaily(s);
    expect(s.notifications.some((n) => n.title.includes('Aniversário de') && n.title.includes('semana'))).toBe(true);
  });

  it('rotina da semana e calendário com finanças', () => {
    const s = game();
    s.finance.loans.length = 0;
    takeLoan(s, 1000, 6);
    s.finance.loans[0].nextDue = s.now + 3 * DAY;
    const w = weekRoutine(s, weekStart(s.now));
    expect(w.days).toHaveLength(7);
    expect(w.work).toBeGreaterThan(0);
    expect(agenda(s, s.now, s.now + 10 * DAY).some((i) => i.title.includes('Parcela do empréstimo'))).toBe(true);
  });

  it('resumo do ano fecha em 1º de janeiro', () => {
    const s = game();
    s.now = mk(2027, 12, 30, 12);
    lifeUpDaily(s);
    charge(s, 500, 'lazer', 'Festa');
    s.fan.gamesAttended += 3;
    expect(recapNow(s)!.games).toBe(3);
    s.now = mk(2028, 1, 1, 6);
    lifeUpDaily(s);
    const r = ensureLifeUp(s).recaps['2027'];
    expect(r.games).toBe(3);
    expect(r.expense).toBe(500);
    expect(ensureLifeUp(s).snap!.year).toBe(2028);
  });

  it('uma temporada simulada não quebra', () => {
    const s = game();
    advance(s, 40 * DAY / 60000);
    expect(ensureLifeUp(s).seeded).toBe(true);
  });
});
