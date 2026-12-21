import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { DAY } from '../time';
import { arenaOnLate, buySeat, ensureArena, filmMoment, guardOf, orderVendor, passSeat, permitOk, renewSeat, requestPermit, seatTicketDiscount, setHeir, talkToGuard, useInterval } from '../arena';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
function setup() {
  const s = createGame(input);
  s.pendingEvents = [];
  s.finance.balance = 90000;
  const f = s.league.fixtures.filter((x) => !x.played && x.home === 'corinthians' && x.kickoff > s.now + 3 * DAY)[0];
  return { s, f };
}

describe('vida no estádio', () => {
  it('cadeira cativa: compra, desconto, renova e passa para herdeiro', () => {
    const { s, f } = setup();
    expect(buySeat(s, 'cadeira', 'Aqui é nosso lugar').ok).toBe(true);
    expect(buySeat(s, 'cadeira', 'x').ok).toBe(false);
    expect(seatTicketDiscount(s, f, 100)).toBe(35);
    expect(renewSeat(s).ok).toBe(true);
    expect(passSeat(s).ok).toBe(false);
    const kin = s.people[0];
    expect(setHeir(s, kin.id).ok).toBe(true);
    expect(passSeat(s).ok).toBe(true);
    expect(s.arena!.seat!.owners).toHaveLength(2);
  });
  it('autorização de bandeira e segurança', () => {
    const { s, f } = setup();
    expect(permitOk(s, f.id, 'bandeirao')).toBe(false);
    ensureArena(s).permits[`${f.id}:bandeirao`] = 'aprovada';
    expect(permitOk(s, f.id, 'bandeirao')).toBe(true);
    expect(requestPermit(s, f.id, 'bandeirao').ok).toBe(false);
    s.location.cityId = 'sao-paulo';
    expect(talkToGuard(s, f, 'gorjeta').ok).toBe(true);
    expect(guardOf(s, f.home).rapport).toBeGreaterThan(0);
    expect(talkToGuard(s, f, 'resenha').ok).toBe(false);
  });
  it('ambulante, câmera e intervalo só no estádio', () => {
    const { s, f } = setup();
    expect(orderVendor(s, f.id, 'agua').ok).toBe(false);
    expect(filmMoment(s, f.id, 10).ok).toBe(false);
    expect(useInterval(s, f.id, 'ficar', 50).ok).toBe(false);
    s.matchLog.push({ fixtureId: f.id, how: 'estadio', t: s.now } as never);
    const b = s.finance.balance;
    expect(orderVendor(s, f.id, 'pastel').ok).toBe(true);
    expect(s.finance.balance).toBeLessThan(b);
  });
  it('atraso conta gols ouvidos de fora', () => {
    const { s, f } = setup();
    arenaOnLate(s, f, 15);
    expect(s.arena?.late[f.id]).toBeUndefined();
  });
});
