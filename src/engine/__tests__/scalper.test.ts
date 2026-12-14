import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { buyFromScalper, ensureScalper, inspect, negotiate, scalperDeal, scalperReason } from '../scalper';
import { resolveEvent } from '../events';
import { DAY, HOUR } from '../time';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const fresh = () => { const s = createGame(input); s.pendingEvents = []; s.finance.balance = 90000; return s; };
const nextHome = (s: GameState) => s.league.fixtures.filter((f) => !f.played && f.home === 'palmeiras' && f.kickoff > s.now + 3 * DAY).sort((a, b) => a.kickoff - b.kickoff)[0];

/** coloca o relógio a `h` horas do jogo, na cidade do estádio */
function setup(h: number) {
  const s = fresh();
  const f = nextHome(s);
  s.now = f.kickoff - h * HOUR;
  s.location = { ...s.location, cityId: 'sao-paulo', transit: null };
  return { s, f };
}

describe('cambista', () => {
  it('não aparece longe do jogo; aparece na porta com ágio', () => {
    const { s, f } = setup(60);
    expect(scalperReason(s, f)).toBe(null);
    s.now = f.kickoff - 2 * HOUR;
    const d = scalperDeal(s, f)!;
    expect(d.reason).toBe('porta');
    expect(d.ask).toBeGreaterThan(d.base);
  });

  it('negociar baixa o preço (nunca abaixo de 115%) e conferir é limitado', () => {
    const { s, f } = setup(2);
    for (let i = 0; i < 3; i++) negotiate(s, f);
    const d = s.scalper!.deals[f.id];
    expect(d.ask).toBeGreaterThanOrEqual(Math.round(d.base * 1.15));
    expect(d.tries).toBeLessThanOrEqual(3);
    if (!d.gone) { expect(inspect(s, f).ok).toBe(true); expect(d.inspected).toBeTruthy(); }
  });

  it('compra cobra o Pix e cria ingresso; sem saldo falha', () => {
    const { s, f } = setup(2);
    const d = scalperDeal(s, f)!;
    const before = s.finance.balance;
    expect(buyFromScalper(s, f, 2, [], 'a-pe').ok).toBe(true);
    expect(s.finance.balance).toBeCloseTo(before - d.ask * 2, 2);
    const t = s.tickets.at(-1)!;
    expect(t.scalper?.base).toBe(d.base);
    expect(buyFromScalper(s, f, 1, [], 'a-pe').ok).toBe(false);
    const p = setup(2);
    p.s.finance.balance = 1;
    expect(buyFromScalper(p.s, p.f, 1, [], 'a-pe').ok).toBe(false);
    expect(p.s.tickets.length).toBe(0);
  });

  it('ingresso falso é barrado no apito, gera evento e denúncia', () => {
    const { s, f } = setup(2);
    scalperDeal(s, f);
    const d = { ...scalperDeal(s, f)!, fake: true };
    ensureScalper(s).deals[f.id] = d;
    expect(buyFromScalper(s, f, 1, [], 'a-pe').ok).toBe(true);
    advance(s, 180, false);
    const t = s.tickets.find((x) => x.fixtureId === f.id)!;
    expect(t.status).toBe('perdido');
    expect(t.lostReason).toContain('falso');
    expect(s.scalper!.scammed).toBe(1);
    const ev = s.pendingEvents.find((e) => e.options.some((o) => o.action === 'cambista:denunciar'))!;
    expect(ev).toBeTruthy();
    const msg = resolveEvent(s, ev.id, "cambista:denunciar", () => {});
    expect(msg).toBeTruthy();
    expect(t.scalper?.reported).toBe(true);
  });

  it('ingresso legítimo de cambista entra no estádio', () => {
    const { s, f } = setup(2);
    ensureScalper(s).deals[f.id] = { ...scalperDeal(s, f)!, fake: false };
    buyFromScalper(s, f, 1, [], 'a-pe');
    advance(s, 180, false);
    expect(s.tickets.find((x) => x.fixtureId === f.id)!.status).toBe('usado');
  });
});
