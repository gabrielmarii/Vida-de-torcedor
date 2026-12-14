import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { isClassic } from '../league';
import { chooseReply, chatForPerson } from '../phone';
import { derbyLine, derbyOnFullTime, derbyWeek, ensureDerby, h2hOf, streakOf } from '../derby';
import { hasMemory } from '../memories';
import { HOUR } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const fresh = () => { const s = createGame(input); s.pendingEvents = []; s.finance.balance = 50000; return s; };
const nextClassic = (s: ReturnType<typeof fresh>) => s.league.fixtures.filter((f) => !f.played && isClassic(f) && (f.home === 'corinthians' || f.away === 'corinthians') && f.kickoff > s.now).sort((a, b) => a.kickoff - b.kickoff)[0];

describe('rivalidade viva', () => {
  it('semana do clássico: rival provoca com chips e a postura vale no apito', () => {
    const s = fresh();
    const f = nextClassic(s);
    expect(f).toBeTruthy();
    derbyWeek(s, f.kickoff - 30 * HOUR);
    const opp = f.home === 'corinthians' ? f.away : f.home;
    const rival = s.people.find((p) => p.clubId === opp)!;
    const chat = chatForPerson(s, rival.id);
    const msg = chat.messages.find((m) => m.replies?.some((r) => r.action.startsWith('derby:rebater')))!;
    expect(msg).toBeTruthy();
    // não duplica
    derbyWeek(s, f.kickoff - 29 * HOUR);
    expect(chat.messages.filter((m) => m.replies?.some((r) => r.action.startsWith('derby:'))).length).toBe(1);
    const res = chooseReply(s, chat.id, msg.id, `derby:rebater:${f.id}`);
    expect(res.ok).toBe(true);
    expect(ensureDerby(s).banter[f.id].stance).toBe('rebater');
    // vitória: reputação sobe e vira memória
    f.played = true; f.hg = f.home === 'corinthians' ? 3 : 0; f.ag = f.home === 'corinthians' ? 0 : 3;
    const rep = s.fan.reputation;
    derbyOnFullTime(s, f, 'tv');
    expect(s.fan.reputation).toBeGreaterThan(rep);
    expect(hasMemory(s, `derby:${f.id}`)).toBe(true);
    expect(h2hOf(s, opp).v).toBe(1);
    expect(ensureDerby(s).banter[f.id]).toBeUndefined();
    // não conta duas vezes
    derbyOnFullTime(s, f, 'tv');
    expect(h2hOf(s, opp).v).toBe(1);
    expect(derbyLine(s, f)).toContain('1V');
  });
  it('rebater e perder custa reputação e stress', () => {
    const s = fresh();
    const f = nextClassic(s);
    const opp = f.home === 'corinthians' ? f.away : f.home;
    derbyWeek(s, f.kickoff - 30 * HOUR);
    const rival = s.people.find((p) => p.clubId === opp)!;
    const chat = chatForPerson(s, rival.id);
    const msg = chat.messages.find((m) => m.replies?.some((r) => r.action.startsWith('derby:')))!;
    chooseReply(s, chat.id, msg.id, `derby:rebater:${f.id}`);
    f.played = true; f.hg = f.home === 'corinthians' ? 0 : 2; f.ag = f.home === 'corinthians' ? 2 : 0;
    const rep = s.fan.reputation, st = s.needs.stress;
    derbyOnFullTime(s, f, 'estadio');
    expect(s.fan.reputation).toBeLessThan(rep);
    expect(s.needs.stress).toBeGreaterThan(st);
    expect(h2hOf(s, opp).d).toBe(1);
    expect(streakOf(h2hOf(s, opp))).toBeNull();
  });
  it('simulação longa mantém histórico coerente', () => {
    const s = fresh();
    advance(s, 60 * 24 * 60);
    const d = ensureDerby(s);
    for (const r of Object.values(d.h2h)) expect(r.last.length).toBeLessThanOrEqual(8);
  });
});
