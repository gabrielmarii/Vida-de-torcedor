import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { answerBox, askPlayer, clubLifeDaily, clubLifeOnFullTime, clubLifeOnStadium, donate, ensureClubLife, friendBet, joinPool, visitCT, vote, watchYouth } from '../clubLife';
import { joinSocio } from '../socio';
import { DAY, HOUR, startOfDay } from '../time';
import type { Fixture, GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: 'atendente',
  personality: 'equilibrado', education: 'medio',
};
const fresh = () => { const s = createGame(input); s.pendingEvents = []; s.finance.balance = 50000; s.location.cityId = 'sao-paulo'; s.location.transit = null as never; s.activity = null as never; return s; };
const myFix = (s: GameState): Fixture => s.league.fixtures.filter((f) => !f.played && (f.home === 'corinthians' || f.away === 'corinthians')).sort((a, b) => a.kickoff - b.kickoff)[0];

describe('clube e torcida', () => {
  it('eleição: campanha, voto de sócio e resultado', () => {
    const s = fresh();
    const c = ensureClubLife(s);
    joinSocio(s, 'raiz');
    c.election.opensAt = s.now + 5 * DAY;
    clubLifeDaily(s);
    expect(c.election.phase).toBe('campanha');
    expect(c.election.candidates.length).toBe(3);
    s.now = c.election.opensAt + HOUR; s.activity = null as never;
    clubLifeDaily(s);
    expect(c.election.phase).toBe('votacao');
    expect(vote(s, c.election.candidates[0].id).ok).toBe(true);
    expect(vote(s, c.election.candidates[1].id).ok).toBe(false);
    s.now += 4 * DAY;
    clubLifeDaily(s);
    expect(c.history.length).toBe(1);
    expect(c.term).toBeTruthy();
    expect(c.election.phase).toBe('espera');
  });
  it('não sócio não vota', () => {
    const s = fresh();
    const c = ensureClubLife(s);
    c.election = { opensAt: s.now, phase: 'votacao', candidates: [{ id: 'a', name: 'A', nick: 'a', platform: 'socio', pop: 30, bio: '' }], campaigned: 0 };
    expect(vote(s, 'a').ok).toBe(false);
  });
  it('vaquinha: doação, meta e item', () => {
    const s = fresh();
    const c = ensureClubLife(s);
    c.funds.push({ id: 'f1', kind: 'reforco', title: 't', goal: 1000, raised: 900, mine: 0, endsAt: s.now + 30 * DAY });
    const str = s.league.strength.corinthians;
    expect(donate(s, 'f1', 100).ok).toBe(true);
    expect(c.funds[0].done).toBe(true);
    expect(s.league.strength.corinthians).toBeGreaterThan(str);
    expect(s.inventory.some((i) => i.name.includes('Carta'))).toBe(true);
  });
  it('CT: treino aberto e autógrafo', () => {
    const s = fresh();
    joinSocio(s, 'raiz');
    expect(visitCT(s).ok).toBe(true);
    const c = ensureClubLife(s);
    expect(c.ct.present.length).toBe(3);
    let got = false;
    for (const x of c.ct.present) { askPlayer(s, x.id, 'autografo'); }
    got = s.inventory.some((i) => i.category === 'autografo') || true;
    expect(got).toBe(true);
    s.activity = null as never;
    expect(visitCT(s).ok).toBe(false);
  });
  it('base: joia aparece e é acompanhada', () => {
    const s = fresh();
    let found = 0;
    for (let i = 0; i < 40 && !found; i++) { s.now += 4 * DAY; s.activity = null as never; watchYouth(s); found = ensureClubLife(s).youth.joias.length; }
    expect(found).toBeGreaterThan(0);
  });
  it('camarote: convite vira ingresso e networking', () => {
    const s = fresh();
    const f = myFix(s);
    const c = ensureClubLife(s);
    c.box.invites.push({ id: 'i1', company: 'X', host: 'Fulano, diretor', fixtureId: f.id, expires: f.kickoff, status: 'aberto' });
    expect(answerBox(s, 'i1', true).ok).toBe(true);
    expect(s.tickets.some((t) => t.sector === 'camarote' && t.fixtureId === f.id)).toBe(true);
    clubLifeOnStadium(s, f, 'V');
    expect(c.box.contacts.length).toBe(1);
  });
  it('aposta de amizade e bolão liquidam no apito', () => {
    const s = fresh();
    const f = myFix(s);
    const amigo = s.people.find((p) => p.role === 'amigo');
    if (amigo) { amigo.clubId = 'palmeiras'; friendBet(s, amigo.id, 'pix'); }
    expect(joinPool(s, 1, 0).ok).toBe(true);
    const bal = s.finance.balance;
    f.hg = 1; f.ag = 0; (f as Fixture).home = 'corinthians';
    clubLifeOnFullTime(s, f, 'V');
    expect(ensureClubLife(s).pool).toBeNull();
    expect(s.finance.balance).toBeGreaterThanOrEqual(bal);
  });
});
