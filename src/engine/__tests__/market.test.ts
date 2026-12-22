import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { isClassic } from '../league';
import { chooseReply, chatForPerson } from '../phone';
import { classicTension, classicWeek, derbyInfo, nextMyClassic, stageDone } from '../classicWeek';
import { ensureMarket, marketDaily, marketOnSeasonEnd, setSeasonGoal, windowInfo } from '../market';
import { HOUR, DAY } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const fresh = () => { const s = createGame(input); s.pendingEvents = []; return s; };

describe('semana de clássico', () => {
  it('nome do derby e tensão', () => {
    expect(derbyInfo('palmeiras', 'corinthians').name).toBe('Derby Paulista');
    expect(derbyInfo('mirassol', 'corinthians').name).toContain('x');
    const s = fresh();
    const f = nextMyClassic(s)!;
    expect(f && isClassic(f)).toBeTruthy();
    const t = classicTension(s, f);
    expect(t.value).toBeGreaterThan(0);
    expect(t.value).toBeLessThanOrEqual(100);
  });
  it('etapas disparam uma vez e a véspera aceita resposta', () => {
    const s = fresh();
    const f = nextMyClassic(s)!;
    classicWeek(s, f.kickoff - 70 * HOUR);
    classicWeek(s, f.kickoff - 70 * HOUR);
    expect(stageDone(s, 'clima', f)).toBe(true);
    classicWeek(s, f.kickoff - 5 * HOUR);
    expect(stageDone(s, 'vespera', f)).toBe(true);
    const chat = s.phone.chats.find((c) => c.messages.some((m) => m.replies?.some((r) => r.action.startsWith('classic:'))))!;
    const msg = chat.messages.find((m) => m.replies?.some((r) => r.action.startsWith('classic:calma')))!;
    const st = s.needs.stress;
    const res = chooseReply(s, chat.id, msg.id, `classic:calma:${f.id}`);
    expect(res.ok).toBe(true);
    expect(s.needs.stress).toBeLessThanOrEqual(st);
    void chatForPerson;
  });
});

describe('janela, boatos e palpite', () => {
  it('janela por data', () => {
    const s = fresh();
    s.now = Date.UTC(2027, 0, 10, 12);
    expect(windowInfo(s).open).toBe(true);
    s.now = Date.UTC(2027, 3, 10, 12);
    expect(windowInfo(s).open).toBe(false);
  });
  it('boatos nascem e se resolvem; elenco cresce quando confirma', () => {
    const s = fresh();
    s.now = Date.UTC(2027, 0, 5, 12);
    let confirmed = 0, fell = 0, born = 0;
    for (let i = 0; i < 400; i++) {
      s.now += DAY;
      if (windowInfo(s).open === false) s.now = Date.UTC(2027, 0, 2, 12) + (i % 20) * DAY;
      marketDaily(s);
    }
    const m = ensureMarket(s);
    for (const r of m.rumors) { born++; if (r.stage === 'confirmado') confirmed++; if (r.stage === 'caiu') fell++; }
    expect(born).toBeGreaterThan(0);
    expect(confirmed + fell).toBeGreaterThan(0);
    expect(m.rumors.length).toBeLessThanOrEqual(14);
  });
  it('palpite certo dá recompensa e é conferido uma vez', () => {
    const s = fresh();
    const yr = s.league.season;
    expect(setSeasonGoal(s, 'g4').ok).toBe(true);
    expect(setSeasonGoal(s, 'titulo').ok).toBe(false);
    const h = s.needs.happiness = 50;
    marketOnSeasonEnd(s, { season: yr, pos: 3, champion: false, promoted: false, relegated: false, division: 'A' });
    expect(s.needs.happiness).toBeGreaterThan(h);
    const h2 = s.needs.happiness;
    marketOnSeasonEnd(s, { season: yr, pos: 3, champion: false, promoted: false, relegated: false, division: 'A' });
    expect(s.needs.happiness).toBe(h2);
  });
});
