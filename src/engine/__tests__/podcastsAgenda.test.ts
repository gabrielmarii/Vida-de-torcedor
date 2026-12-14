import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { BOOKS, allEpisodes, buyBook, ensurePodcasts, enqueue, listenNow, knowledgeTotal, freshCount, podcastsStep } from '../podcasts';
import { alarmsStep, ensureAlarms, toggleCat, toggleGameBell, toggleLead, upcomingAlarms, targets, roundGroups, bellState } from '../roundAgenda';
import { DAY, HOUR, MIN } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const fresh = () => { const s = createGame(input); s.pendingEvents = []; s.finance.balance = 20000; return s; };
const myNext = (s: ReturnType<typeof fresh>) => s.league.fixtures.filter((f) => !f.played && f.kickoff > s.now && (f.home === 'corinthians' || f.away === 'corinthians')).sort((a, b) => a.kickoff - b.kickoff)[0];

describe('podcasts', () => {
  it('lista episódios do time, incluindo prévia do próximo jogo', () => {
    const s = fresh();
    const eps = allEpisodes(s);
    expect(eps.some((e) => e.id.startsWith('pre-'))).toBe(true);
    expect(eps.some((e) => e.id.startsWith('riv-'))).toBe(true);
    expect(freshCount(s)).toBeGreaterThan(0);
  });
  it('ouvir agora gasta tempo, dá humor e conhecimento uma vez só', () => {
    const s = fresh();
    s.needs.happiness = 50;
    expect(listenNow(s, 'mem-1950').ok).toBe(true);
    expect(s.needs.happiness).toBeGreaterThan(50);
    expect(knowledgeTotal(s)).toBe(1);
    expect(s.activity?.kind).toBe('podcast');
    advance(s, 60, false);
    listenNow(s, 'mem-1950');
    expect(knowledgeTotal(s)).toBe(1);
  });
  it('livro exige compra e cobra', () => {
    const s = fresh();
    expect(listenNow(s, 'lv1-c1').ok).toBe(false);
    const before = s.finance.balance;
    expect(buyBook(s, 'lv1').ok).toBe(true);
    expect(s.finance.balance).toBeCloseTo(before - BOOKS[0].price, 1);
    expect(buyBook(s, 'lv1').ok).toBe(false);
    expect(listenNow(s, 'lv1-c1').ok).toBe(true);
  });
  it('a fila toca sozinha em viagem', () => {
    const s = fresh();
    expect(enqueue(s, 'mem-lib').ok).toBe(true);
    s.location.transit = 'x';
    podcastsStep(s, s.now, s.now + 10 * MIN);
    expect(ensurePodcasts(s).playing?.left).toBeLessThan(17);
    podcastsStep(s, s.now, s.now + 60 * MIN);
    expect(ensurePodcasts(s).heard['mem-lib']).toBeTruthy();
    expect(ensurePodcasts(s).queue).toHaveLength(0);
  });
});

describe('agenda de rodada', () => {
  it('dispara o alarme do jogo do time uma vez, na antecedência', () => {
    const s = fresh();
    const f = myNext(s);
    s.now = f.kickoff - 61 * MIN - 2 * HOUR;
    const n0 = s.notifications.length;
    alarmsStep(s, f.kickoff - 61 * MIN, f.kickoff - 59 * MIN);
    expect(s.notifications.length).toBe(n0 + 1);
    expect(s.notifications[0].title).toContain('1 h');
    alarmsStep(s, f.kickoff - 61 * MIN, f.kickoff - 59 * MIN);
    expect(s.notifications.length).toBe(n0 + 1);
  });
  it('respeita desligar categoria, silenciar jogo e antecedência', () => {
    const s = fresh();
    const f = myNext(s);
    const at = f.kickoff - 60 * MIN;
    toggleCat(s, 'meu-jogo');
    toggleCat(s, 'mata-mata');
    alarmsStep(s, at - MIN, at + MIN);
    expect(s.notifications.filter((n) => n.title.includes('Em 1 h')).length).toBe(0);
    toggleCat(s, 'meu-jogo'); toggleCat(s, 'mata-mata');
    expect(toggleGameBell(s, f.id).ok).toBe(true);
    expect(bellState(s, f)).toBe('off');
    alarmsStep(s, at - MIN, at + MIN);
    expect(s.notifications.filter((n) => n.title.includes('Em 1 h')).length).toBe(0);
    toggleGameBell(s, f.id);
    toggleLead(s, 'meu-jogo', 10);
    alarmsStep(s, f.kickoff - 11 * MIN, f.kickoff - 9 * MIN);
    expect(s.notifications.some((n) => n.title.includes('Em 10 min'))).toBe(true);
  });
  it('marca jogo de outro time com o sino e lista os próximos alarmes', () => {
    const s = fresh();
    const other = s.league.fixtures.find((f) => !f.played && f.kickoff > s.now && f.home !== 'corinthians' && f.away !== 'corinthians')!;
    expect(bellState(s, other)).toBe('off');
    toggleGameBell(s, other.id);
    expect(bellState(s, other)).toBe('on');
    expect(targets(s, s.now, other.kickoff + 1).some((t) => t.cat === 'tv' && t.fixtureId === other.id)).toBe(true);
    expect(ensureAlarms(s).pins).toContain(other.id);
    expect(upcomingAlarms(s, 5).length).toBeGreaterThan(0);
    expect(roundGroups(s, 30).length).toBeGreaterThan(0);
  });
  it('avança o relógio disparando alarmes pelo sim', () => {
    const s = fresh();
    const f = myNext(s);
    const n0 = s.notifications.length;
    advance(s, (f.kickoff - s.now) / MIN + 5, false);
    expect(s.notifications.length).toBeGreaterThan(n0);
    expect(s.notifications.some((n) => n.title.startsWith('⏰'))).toBe(true);
  });
  it('avisa ingresso e viagem', () => {
    const s = fresh();
    const f = myNext(s);
    s.tickets.push({ id: 'tk1', fixtureId: f.id, status: 'valido' } as never);
    expect(targets(s, s.now, f.kickoff + DAY).some((t) => t.cat === 'ingresso')).toBe(true);
  });
});
