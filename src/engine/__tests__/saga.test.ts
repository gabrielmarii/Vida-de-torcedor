import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { mk, DAY } from '../time';
import { ensureSaga, resolveSagaEvent, rollStoryEvent, sagaDaily, STORY_EVENTS, PLOTS } from '../saga';
import { resolveEvent } from '../events';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'repositor',
  personality: 'equilibrado', education: 'superior',
};
function game() {
  const s = createGame(input);
  s.pendingEvents = [];
  s.activity = null;
  s.finance.balance = 9000;
  return s;
}
const noop = () => {};

describe('enredo', () => {
  it('cria estado e primeiro capítulo da temporada', () => {
    const s = game();
    expect(s.saga).toBeUndefined();
    sagaDaily(s);
    s.now += 5 * DAY;
    sagaDaily(s);
    const g = ensureSaga(s);
    expect(g.season?.year).toBe(s.league.season);
    expect(Object.keys(PLOTS)).toContain(g.season!.plot);
    expect(g.season!.chapters.length).toBe(1);
    expect(s.pendingEvents.some((e) => e.title.includes('Capítulo 1'))).toBe(true);
    const ev = s.pendingEvents.find((e) => e.title.includes('Capítulo 1'))!;
    const msg = resolveEvent(s, ev.id, 'saga:cap:fe', noop);
    expect(msg).toBeTruthy();
    expect(g.season!.fervor).toBe(2);
  });

  it('eventos não repetem dentro do cooldown', () => {
    const s = game();
    const ids = new Set<string>();
    for (let i = 0; i < 40; i++) {
      s.pendingEvents = [];
      if (rollStoryEvent(s)) {
        const g = ensureSaga(s);
        for (const e of STORY_EVENTS) if (g.last[e.id] === s.now) ids.add(e.id);
      }
    }
    // no mesmo instante, cada evento só dispara uma vez
    const fired = Object.keys(ensureSaga(s).last).filter((k) => !k.includes(':'));
    expect(fired.length).toBeLessThanOrEqual(STORY_EVENTS.length);
    expect(ids.size).toBe(fired.length);
  });

  it('empréstimo volta depois e promessa furada esfria a amizade', () => {
    const s = game();
    const fr = s.people.find((p) => p.role === 'amigo')!;
    const aff = fr.affinity;
    const bal = s.finance.balance;
    expect(resolveSagaEvent(s, 'saga:emp:sim', { personId: fr.id, amount: 200 }, noop)).toMatch(/emprestou/);
    expect(s.finance.balance).toBe(bal - 200);
    const g = ensureSaga(s);
    expect(g.queue.length).toBe(1);
    expect(g.queue[0].at).toBeGreaterThan(s.now + 14 * DAY);
    resolveSagaEvent(s, 'saga:pro:sim', { personId: fr.id, what: 'o churrasco' }, noop);
    expect(g.queue.length).toBe(2);
    const before = fr.affinity;
    resolveSagaEvent(s, 'saga:prof:furar', { personId: fr.id }, noop);
    expect(fr.affinity).toBeLessThan(before);
    expect(g.stats.broken).toBe(1);
    expect(aff).toBeDefined();
    // avança 60 dias: fila é processada
    s.now += 60 * DAY;
    sagaDaily(s);
    expect(g.queue.filter((d) => d.kind === 'emprestimo').length).toBe(0);
    expect(s.pendingEvents.length + s.notifications.length).toBeGreaterThan(0);
  });

  it('ação desconhecida retorna null e save antigo migra', () => {
    const s = game();
    expect(resolveSagaEvent(s, 'outra:coisa', undefined, noop)).toBeNull();
    delete (s as { saga?: unknown }).saga;
    expect(ensureSaga(s).stats.kept).toBe(0);
  });

  it('simula 120 dias sem erro e gera eventos variados', () => {
    const s = game();
    s.now = mk(2027, 1, 2, 8);
    const seen = new Set<string>();
    for (let d = 0; d < 120; d++) {
      advance(s, 24 * 60);
      for (const e of s.pendingEvents) seen.add(e.title);
      s.pendingEvents = [];
      s.finance.balance = Math.max(s.finance.balance, 5000);
    }
    expect(seen.size).toBeGreaterThan(8);
    expect(ensureSaga(s).season!.chapters.length).toBeGreaterThanOrEqual(2);
  });
});
