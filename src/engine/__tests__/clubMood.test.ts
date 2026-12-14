import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { clubMoodOnCoach, clubMoodOnFullTime, clubMoodOnSeason, clubMoodStep, ensureClubMood, moodSummary, resolveClubMoodEvent, titleFestStart } from '../clubMood';
import { hasMemory } from '../memories';
import { DAY, HOUR, dayKey, startOfDay } from '../time';
import type { Fixture } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: 'atendente',
  personality: 'equilibrado', education: 'medio',
};
const fresh = () => { const s = createGame(input); s.pendingEvents = []; s.finance.balance = 50000; return s; };
const fx = (s: ReturnType<typeof fresh>): Fixture => s.league.fixtures.find((f) => f.home === 'corinthians' || f.away === 'corinthians')!;
const start = () => {};

describe('festa de título', () => {
  it('feriado, carreata, churrasco e memória', () => {
    const s = fresh();
    s.job = s.job ?? null;
    titleFestStart(s, { key: 'x1', name: 'Copa do Brasil 2027', trophy: 'Copa do Brasil', major: true, score: 'A 2 x 0 B' });
    titleFestStart(s, { key: 'x1', name: 'dup', trophy: 't', major: true });
    const m = ensureClubMood(s);
    expect(m.fests.length).toBe(1);
    expect(m.euphoria).toBe(100);
    const t0 = s.now;
    clubMoodStep(s, t0, t0 + 3 * HOUR);
    expect(m.fests[0].sent).toContain('feriado');
    const d0 = startOfDay(t0);
    clubMoodStep(s, t0, d0 + DAY + 18 * HOUR);
    const ev = s.pendingEvents.find((e) => e.id.startsWith('ev-cm-carreata'))!;
    expect(ev).toBeTruthy();
    expect(resolveClubMoodEvent(s, 'cm:carreata', ev.data, start)).toMatch(/Buzina|carona|Carreata|avenida/i);
    clubMoodStep(s, t0, d0 + 2 * DAY + 13 * HOUR);
    const ch = s.pendingEvents.find((e) => e.id.startsWith('ev-cm-churrasco'))!;
    expect(ch).toBeTruthy();
    resolveClubMoodEvent(s, 'cm:ch-galera', ch.data, start);
    clubMoodStep(s, t0, d0 + 4 * DAY + HOUR);
    expect(m.fests[0].done).toBe(true);
    expect(hasMemory(s, 'festa-x1')).toBe(true);
    expect(moodSummary(s).fest).toBeTruthy();
  });
  it('ponto facultativo libera o trabalho do dia seguinte', () => {
    const s = fresh();
    if (!s.job) return;
    titleFestStart(s, { key: 'x2', name: 'Libertadores', trophy: 'Libertadores', major: true });
    clubMoodStep(s, s.now, s.now + 3 * HOUR);
    const next = startOfDay(s.now) + DAY;
    expect(s.job.dayOffs.includes(dayKey(next)) || !s.job.days.includes(new Date(next).getUTCDay())).toBeTruthy();
  });
});

describe('crise do clube', () => {
  it('sequência ruim sobe de nível, gera evento e protesto/boicote funcionam', () => {
    const s = fresh();
    const f = fx(s);
    for (let i = 0; i < 4; i++) clubMoodOnFullTime(s, f, 'D');
    const m = ensureClubMood(s);
    expect(m.level).toBeGreaterThanOrEqual(1);
    expect(s.pendingEvents.some((e) => e.id.startsWith('ev-cm-crise'))).toBe(true);
    for (let i = 0; i < 3; i++) clubMoodOnFullTime(s, f, 'E');
    expect(m.level).toBeGreaterThanOrEqual(2);
    const rep = s.fan.reputation;
    resolveClubMoodEvent(s, 'cm:protesto', {}, start);
    expect(s.fan.reputation).toBeGreaterThan(rep);
    resolveClubMoodEvent(s, 'cm:boicote', {}, start);
    expect(m.boycottUntil).toBeGreaterThan(s.now);
    clubMoodOnFullTime(s, f, 'V');
    expect(s.pendingEvents.some((e) => e.id.startsWith('ev-cm-volta'))).toBe(true);
    expect(m.level).toBeLessThan(3);
    resolveClubMoodEvent(s, 'cm:volta', {}, start);
    expect(m.boycottUntil).toBeUndefined();
  });
  it('troca de técnico e rebaixamento geram evento', () => {
    const s = fresh();
    clubMoodOnCoach(s, 'Fulano', 'Beltrano');
    expect(s.pendingEvents.some((e) => e.id.startsWith('ev-cm-tecnico'))).toBe(true);
    expect(moodSummary(s).crisis?.honeymoon).toBe(true);
    clubMoodOnSeason(s, { season: 2027, champion: false, serieBChampion: false, promoted: false, relegated: true });
    expect(s.pendingEvents.some((e) => e.id === 'ev-cm-queda-2027')).toBe(true);
    expect(ensureClubMood(s).level).toBe(3);
    clubMoodOnSeason(s, { season: 2028, champion: true, serieBChampion: false, promoted: false, relegated: false });
    expect(ensureClubMood(s).level).toBe(0);
    expect(ensureClubMood(s).fests.some((x) => x.key === 'brasileirao-2028')).toBe(true);
  });
});
