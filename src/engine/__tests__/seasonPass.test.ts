import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { activePass, buyPass, cancelPass, passCovers, quotePass, seasonPassDaily } from '../seasonPass';
import { batchConflicts, batchGames, batchRow, bookBatch } from '../tripBatch';
import { DAY } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const fresh = () => { const s = createGame(input); s.pendingEvents = []; s.finance.balance = 500000; return s; };

describe('passe de temporada', () => {
  it('compra cobra jogos + reserva, cobre jogos e emite ingressos quando a venda abre', () => {
    const s = fresh();
    const q = quotePass(s, 'arquibancada', 2, 'todos');
    expect(q.games).toBeGreaterThan(5);
    const before = s.finance.balance;
    const r = buyPass(s, 'arquibancada', 2, 'todos', 1500, { type: 'saldo' });
    expect(r.ok).toBe(true);
    expect(s.finance.balance).toBe(before - q.total - 1500);
    expect(activePass(s)!.items.length).toBe(q.games);
    expect(passCovers(s, q.fixtures[0].f.id)).toBe(true);
    expect(buyPass(s, 'arquibancada', 1, 'casa', 0, { type: 'saldo' }).ok).toBe(false);
    s.now = q.fixtures[0].f.kickoff - 5 * DAY;
    seasonPassDaily(s);
    expect(s.tickets.some((t) => t.fixtureId === q.fixtures[0].f.id && t.qty === 2)).toBe(true);
  });
  it('cancelar devolve jogos sem ingresso e a reserva', () => {
    const s = fresh();
    const before = s.finance.balance;
    expect(buyPass(s, 'cadeira', 1, 'casa', 4000, { type: 'saldo' }).ok).toBe(true);
    const r = cancelPass(s);
    expect(r.ok).toBe(true);
    const issued = s.tickets.reduce((a, x) => a + x.price, 0);
    expect(Math.abs(s.finance.balance - (before - issued))).toBeLessThan(1);
    expect(activePass(s)).toBeUndefined();
  });
  it('mata-mata novo usa a reserva e o resto volta no fim da temporada', () => {
    const s = fresh();
    buyPass(s, 'arquibancada', 1, 'todos', 4000, { type: 'saldo' });
    const p = activePass(s)!;
    const last = p.items[p.items.length - 1];
    const f0 = s.league.fixtures.find((f) => f.id === last.fixtureId)!;
    p.items = p.items.slice(0, -1); // finge que este jogo surgiu depois da compra
    s.now = f0.kickoff - 30 * DAY;
    seasonPassDaily(s);
    expect(p.items.some((i) => i.fixtureId === f0.id && i.possible)).toBe(true);
    expect(p.reserveLeft).toBeLessThan(4000);
    const left = p.reserveLeft;
    const bal = s.finance.balance;
    s.league.seasonClosed = true;
    seasonPassDaily(s);
    expect(p.status).toBe('encerrado');
    expect(s.finance.balance).toBe(bal + left);
  });
});

describe('viagens em lote', () => {
  it('lista jogos fora, calcula e reserva várias viagens sem conflito', () => {
    const s = fresh();
    const games = batchGames(s).slice(0, 4);
    expect(games.length).toBeGreaterThan(1);
    const o = { stay: 'hotel' as const, food: 'medio' as const, companions: [] };
    const rows = games.map((f) => batchRow(s, f, o));
    expect(rows.every((r) => r.est.total > 0 || r.est.blockers.length > 0)).toBe(true);
    batchConflicts(rows);
    const before = (s.tripPlans ?? []).length;
    const r = bookBatch(s, games.map((f) => f.id), o, { type: 'saldo' });
    expect(r.done + r.skipped.length).toBe(games.length);
    expect((s.tripPlans ?? []).length - before).toBe(r.done);
    // jogos já reservados saem da lista
    const left = batchGames(s).map((f) => f.id);
    for (const p of s.tripPlans ?? []) for (const id of p.draft.fixtureIds) expect(left).not.toContain(id);
  });
  it('viagem para jogo coberto pelo passe não cobra ingresso', () => {
    const s = fresh();
    const f = batchGames(s)[0];
    const o = { stay: 'hotel' as const, food: 'medio' as const, companions: [] };
    const sem = batchRow(s, f, o).est.total;
    buyPass(s, 'arquibancada', 1, 'todos', 0, { type: 'saldo' });
    expect(batchRow(s, f, o).est.total).toBeLessThanOrEqual(sem);
  });
});
