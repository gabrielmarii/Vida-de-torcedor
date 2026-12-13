import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { DAY, mk } from '../time';
import { inviteTripCrew, tripCandidates, tripCrewDaily, tripOdds, type TripCtx } from '../tripCrew';
import { chatForPerson } from '../phone';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};

describe('viagem com amigos', () => {
  const s = createGame(input);
  s.rng = 99;
  const ctx = (o: Partial<TripCtx> = {}): TripCtx => ({ start: s.now + 10 * DAY, end: s.now + 12 * DAY, cityId: 'rio', perHead: 300, split: true, ...o });
  it('lista candidatos com chance entre 4% e 95%', () => {
    const c = tripCandidates(s, ctx());
    expect(c.length).toBeGreaterThan(0);
    for (const x of c) { expect(x.chance).toBeGreaterThanOrEqual(0.04); expect(x.chance).toBeLessThanOrEqual(0.95); }
  });
  it('aviso em cima da hora e racha caro reduzem a chance', () => {
    const p = tripCandidates(s, ctx())[0].p;
    const good = tripOdds(s, p, ctx()).chance;
    const bad = tripOdds(s, p, ctx({ start: s.now + DAY / 2, perHead: 2500 })).chance;
    expect(bad).toBeLessThan(good);
  });
  it('convite responde no Resenha e quem topa vira lista', () => {
    const ids = tripCandidates(s, ctx()).slice(0, 3).map((c) => c.p.id);
    const r = inviteTripCrew(s, ids, ctx({ fixtureId: 'fx-teste' }));
    expect(r.yes.length + r.no.length).toBe(3);
    expect(chatForPerson(s, ids[0]).messages.length).toBeGreaterThan(1);
  });
  it('rotina diária não quebra sem viagens', () => { tripCrewDaily(s); expect(true).toBe(true); });
});
