import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { FULL_TIME, liveFixture } from '../live';
import { MIN, mk } from '../time';
import { ensurePreAfter } from '../preAfter';
import {
  ANTENNA_GOOD, BALL_SECS, ROUND_PRICE, antennaSignal, antennaSpot, ballCaught, ballX, decideBall, ensureMoments, finishAntenna, finishBall, finishStealth,
  lookingAt, momentDue, momentsFor, peekingAtWork, pendingChoices, resolvePending, skipMoment, stealthCfg, stealthStart, stealthStep, undercover, warningAt,
  type Moment, type StealthCfg, type StealthMode,
} from '../playMoments';
import type { Fixture, GameState, LiveItem, MatchLogEntry, SeatSector } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'repositor',
  personality: 'equilibrado', education: 'medio',
};
/** Põe o jogador num jogo ao vivo montado: fora de casa ou em casa, do jeito `how`. */
function scene(how: MatchLogEntry['how'], o: { away?: boolean; sector?: SeatSector; feed?: LiveItem[]} = {}) {
  const s = createGame(input);
  s.pendingEvents = [];
  const f = s.league.fixtures.find((x) => !x.played && !x.venue && (o.away ? x.away : x.home) === 'corinthians')!;
  const feed: LiveItem[] = o.feed ?? [
    { minute: 20, at: 20, kind: 'gol', text: 'Gol!', side: 'away', score: [0, 1] },
    { minute: 30, at: 30, kind: 'chance', text: 'Para fora!', side: 'home' },
    { minute: 60, at: 77, kind: 'gol', text: 'Gol!', side: 'home', score: [1, 1] },
  ];
  f.live = { feed, outcome: {}, stats: {} } as unknown as Fixture['live'];
  s.matchLog.unshift({ fixtureId: f.id, how, t: s.now });
  if (o.sector) s.tickets.push({ id: 't1', fixtureId: f.id, sector: o.sector, qty: 1, companions: [], price: 1, boughtAt: 0, urbanMode: 'a-pe', status: 'usado' } as GameState['tickets'][number]);
  return { s, f };
}
type Bot = (c: StealthCfg, t: number) => boolean;
function play(c: StealthCfg, bot: Bot) {
  let a = stealthStart();
  for (let i = 0; i < 2000 && !a.end; i++) a = stealthStep(c, a, 1 / 60, bot(c, a.t));
  return a;
}
/** Jogador atento, com 0,2 s de reação. */
const good = (mode: StealthMode): Bot => (c, t) => {
  const danger = warningAt(c, t - 0.2) && c.looks.some((l) => t >= l.from - 0.25 && t < l.from) || lookingAt(c, t - 0.2) || lookingAt(c, t);
  return mode === 'chefe' ? !danger : danger;
};

describe('física dos lances', () => {
  it('quem reage vence; segurar sempre, soltar sempre e apertar à toa perdem', () => {
    for (const mode of ['segurar', 'fingir', 'chefe'] as const) for (const lvl of [1, 2, 3]) for (let i = 0; i < 25; i++) {
      const c = stealthCfg(mode, lvl, `s${i}`);
      expect(c.looks.length).toBeGreaterThan(1);
      expect(play(c, good(mode)).end, `${mode} ${lvl} ${i}`).toBe('ok');
      expect(play(c, () => true).end).toBe(mode === 'chefe' ? 'pego' : 'grito');
      expect(play(c, () => false).end).toBe(mode === 'chefe' ? 'pouco' : 'pego');
    }
  });
  it('antena e bola são determinísticas, dentro da tela e alcançáveis', () => {
    for (let i = 0; i < 40; i++) for (const lvl of [1, 2, 3]) {
      for (let t = 0; t <= 9; t += 0.5) {
        const spot = antennaSpot(`a${i}`, lvl, t);
        expect(spot).toBeGreaterThanOrEqual(2); expect(spot).toBeLessThanOrEqual(98);
        expect(antennaSignal(spot, spot)).toBeGreaterThan(ANTENNA_GOOD);
      }
      const end = ballX(`b${i}`, lvl, BALL_SECS);
      expect(end).toBe(ballX(`b${i}`, lvl, BALL_SECS));
      expect(ballCaught(end, `b${i}`, lvl)).toBe(true);
      expect(ballCaught(end > 50 ? 0 : 100, `b${i}`, lvl)).toBe(false);
    }
  });
});

describe('infiltrado', () => {
  it('só vale fora de casa em setor da torcida deles ou no bar dos rivais', () => {
    const a = scene('estadio', { away: true, sector: 'cadeira' });
    expect(undercover(a.s, a.f)).toBe('estadio');
    expect(momentsFor(a.s, a.f).map((m) => m.mode)).toEqual(['segurar', 'fingir']);
    const b = scene('estadio', { away: true, sector: 'visitante' });
    expect(undercover(b.s, b.f)).toBeNull();
    const c = scene('estadio', { sector: 'cadeira' });
    expect(undercover(c.s, c.f)).toBeNull();
    const d = scene('bar');
    expect(undercover(d.s, d.f)).toBeNull();
    ensurePreAfter(d.s).barPick[d.f.id] = 'rivais';
    expect(undercover(d.s, d.f)).toBe('bar');
  });
  it('passar limpo o jogo inteiro rende conquista e memória uma vez', () => {
    const { s, f } = scene('estadio', { away: true, sector: 'cadeira' });
    const m = momentDue(s, f, 20)!;
    expect(m.kind).toBe('infiltrado');
    expect(finishStealth(s, f, m, { end: 'ok', heat: 10 }).win).toBe(true);
    expect(momentDue(s, f, 20)).toBeNull();
    expect(finishStealth(s, f, m, { end: 'ok', heat: 10 }).ok).toBe(false);
    momentsEnd(s, f);
    expect(s.achievements['agente-duplo']).toBeDefined();
    expect(s.moments!.cleanGames).toBe(1);
    expect(s.moments!.cover[f.id]).toBeUndefined();
  });
  it('ser pego abre decisão com consequência em cada escolha', () => {
    const caught = () => {
      const x = scene('estadio', { away: true, sector: 'cadeira' });
      const o = finishStealth(x.s, x.f, momentDue(x.s, x.f, 20)!, { end: 'grito', heat: 0 });
      expect(o.choices!.length).toBe(3);
      return x;
    };
    const a = caught();
    expect(resolvePending(a.s, 'sair').ok).toBe(true);
    expect(undercover(a.s, a.f)).toBeNull();
    expect(momentsFor(a.s, a.f).every((m) => m.kind !== 'infiltrado')).toBe(true);
    expect(resolvePending(a.s, 'sair').ok).toBe(false);
    const b = caught();
    const bal = b.s.finance.balance;
    expect(resolvePending(b.s, 'rodada').ok).toBe(true);
    expect(b.s.finance.balance).toBe(bal - ROUND_PRICE);
    expect(undercover(b.s, b.f)).toBe('estadio');
    const c = caught();
    c.s.finance.balance = 0;
    expect(resolvePending(c.s, 'rodada').ok).toBe(false);
    expect(pendingChoices(c.s).length).toBe(3); // sem dinheiro, continua podendo escolher outra
    expect(resolvePending(c.s, 'humor').ok).toBe(true);
    expect(pendingChoices(c.s).length).toBe(0);
  });
});

describe('chefe, antena e bola', () => {
  it('escondido do chefe só no expediente; pego mexe no desempenho e o convite libera o jogo', () => {
    const { s, f } = scene('radio');
    s.now = mk(2027, 1, 13, 10); // quarta de manhã, no turno
    expect(peekingAtWork(s, f)).toBe(true);
    const m = momentsFor(s, f);
    expect(m.map((x) => x.kind)).toEqual(['chefe', 'chefe', 'chefe']);
    expect(momentDue(s, f, m[0].at)?.key).toBe(m[0].key);
    const before = s.job!.performance;
    expect(finishStealth(s, f, m[0], { end: 'ok', heat: 0 }).win).toBe(true);
    expect(s.job!.performance).toBe(before);
    expect(finishStealth(s, f, m[1], { end: 'pego', heat: 100 }).choices!.length).toBe(3);
    resolvePending(s, 'desculpa');
    expect(s.job!.performance).toBe(before - 3);
    s.phone.boss!.clubId = 'corinthians'; s.phone.boss!.mood = 50;
    finishStealth(s, f, m[2], { end: 'pego', heat: 100 });
    const r = resolvePending(s, 'convite');
    expect(peekingAtWork(s, f)).toBe(!r.won);
    s.job = null;
    expect(peekingAtWork(s, f)).toBe(false);
  });
  it('antena aparece só na TV e a bola só no estádio, no máximo uma vez por jogo', () => {
    const kinds = { tv: 0, estadio: 0 };
    const tv = scene('tv'); const est = scene('estadio', { sector: 'arquibancada' });
    const rename = (x: { s: GameState; f: Fixture }, id: string) => {
      x.s.matchLog[0].fixtureId = id; x.f.id = id;
      for (const t of x.s.tickets) t.fixtureId = id;
    };
    for (let i = 0; i < 40; i++) {
      rename(tv, `tv${i}`); rename(est, `es${i}`);
      const a = momentsFor(tv.s, tv.f); const b = momentsFor(est.s, est.f);
      expect(a.every((m) => m.kind === 'antena')).toBe(true); expect(b.every((m) => m.kind === 'bola')).toBe(true);
      expect(Math.max(a.length, b.length)).toBeLessThanOrEqual(1);
      kinds.tv += a.length; kinds.estadio += b.length;
    }
    expect(kinds.tv).toBeGreaterThan(12); expect(kinds.tv).toBeLessThan(36);
    expect(kinds.estadio).toBeGreaterThan(6); expect(kinds.estadio).toBeLessThan(28);
  });
  it('bola agarrada vira escolha única', () => {
    const { s, f } = scene('estadio', { sector: 'arquibancada' });
    const m: Moment = { key: `${f.id}:bola:30.0`, kind: 'bola', at: 30, level: 1, seed: 'x' };
    expect(decideBall(s, f, m, 'guardar').ok).toBe(false);
    expect(finishBall(s, f, m, true).choices!.length).toBe(2);
    const inv = s.inventory.length;
    const r = decideBall(s, f, m, 'guardar');
    expect(s.inventory.length).toBe(inv + (r.won ? 1 : 0));
    expect(decideBall(s, f, m, 'devolver').ok).toBe(false);
    const t = scene('tv');
    expect(finishAntenna(t.s, t.f, { ...m, key: 'k', kind: 'antena' }, false).ok).toBe(true);
    skipMoment(t.s, { ...m, key: 'k2' });
    expect(t.s.moments!.stats.bola.n).toBe(0); // só assistir não conta nas estatísticas
  });
});

function momentsEnd(s: GameState, f: Fixture) {
  // apito final de verdade, pelo motor
  delete f.live;
  f.kickoff = s.now + MIN;
  s.league.fixtures = s.league.fixtures.filter((x) => x === f || x.kickoff > s.now + 400 * MIN);
  const log = s.matchLog.find((e) => e.fixtureId === f.id)!;
  const tk = s.tickets.find((t) => t.fixtureId === f.id)!;
  advance(s, 2, false);
  expect(liveFixture(s)?.id).toBe(f.id);
  s.matchLog = s.matchLog.filter((e) => e.fixtureId !== f.id || e === log);
  log.how = 'estadio'; tk.status = 'usado';
  s.matchLog = [log, ...s.matchLog.filter((e) => e !== log)];
  ensureMoments(s);
  advance(s, FULL_TIME + 5, false);
}
