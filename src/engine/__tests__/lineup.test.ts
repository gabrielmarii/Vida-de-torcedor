import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { liveFixture, liveView, nextMyKickoff, FULL_TIME } from '../live';
import { applyFeed, buildSheet, fitnessOf, FORMATIONS, kitFor, refereeOf } from '../lineup';
import { frameAt, PITCH_H, PITCH_W } from '../pitch';
import { mk, MIN } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

function liveGame() {
  const s = createGame(input);
  s.pendingEvents = [];
  advance(s, (nextMyKickoff(s)! - s.now) / MIN, false);
  return { s, f: liveFixture(s)! };
}

describe('escalações', () => {
  it('11 titulares únicos, 7 reservas e capitão', () => {
    const { s, f } = liveGame();
    for (const id of [f.home, f.away]) {
      const sh = buildSheet(id, s.league.squads[id], f.id);
      expect(sh.starters).toHaveLength(11);
      expect(new Set(sh.starters.map((p) => p.id)).size).toBe(11);
      expect(sh.starters[0].pos).toBe('GOL');
      expect(sh.bench).toHaveLength(7);
      expect(sh.bench.some((b) => sh.starters.some((p) => p.id === b.id))).toBe(false);
      expect(sh.starters.some((p) => p.id === sh.captainId)).toBe(true);
    }
    // determinístico
    expect(buildSheet(f.home, s.league.squads[f.home], f.id)).toEqual(buildSheet(f.home, s.league.squads[f.home], f.id));
    for (const slots of Object.values(FORMATIONS)) expect(slots).toHaveLength(11);
    expect(refereeOf(f)).toBe(refereeOf(f));
  });

  it('substituições e cartões do feed batem com quem está em campo', () => {
    for (let n = 0; n < 6; n++) {
      const { s, f } = liveGame();
      void n;
      const end = liveView(f, f.kickoff + 112 * MIN)!;
      for (const side of ['home', 'away'] as const) {
        const id = side === 'home' ? f.home : f.away;
        const sheet = buildSheet(id, s.league.squads[id], f.id);
        const fs = applyFeed(sheet, s.league.squads[id], end.feed, side);
        const subs = end.feed.filter((i) => i.kind === 'substituicao' && i.side === side);
        expect(fs.subs).toBe(subs.length);
        expect(new Set(fs.field.map((p) => p.player.id)).size).toBe(11);
        // quem faz gol ou leva cartão estava em campo naquele lance
        for (const i of end.feed) {
          if (i.side !== side || !i.player || !['gol', 'penalti', 'amarelo', 'vermelho'].includes(i.kind)) continue;
          const stillOrWas = fs.field.some((p) => p.player.name === i.player) || fs.out.some((id2) => s.league.squads[id].find((p) => p.id === id2)?.name === i.player);
          expect(stillOrWas).toBe(true);
        }
      }
      advance(s, FULL_TIME, false);
    }
  });

  it('resultado do jogo continua o mesmo sorteado', () => {
    const { s, f } = liveGame();
    const o = f.live!.outcome;
    advance(s, FULL_TIME, false);
    const done = s.league.fixtures.find((x) => x.id === f.id)!;
    expect([done.hg, done.ag]).toEqual([o.hg, o.ag]);
  });

  it('condição cai com o tempo e quem entra começa descansado', () => {
    const { s, f } = liveGame();
    const p = s.league.squads[f.home][5];
    expect(fitnessOf(p, 0, 0)).toBeGreaterThan(90);
    expect(fitnessOf(p, 0, 100)).toBeLessThan(fitnessOf(p, 0, 20));
    expect(fitnessOf(p, 70, 80)).toBeGreaterThan(fitnessOf(p, 0, 80));
  });

  it('uniformes do visitante não confundem com o mandante', () => {
    const k = kitFor(['#c4161c', '#111111'], ['#c4161c', '#111111'], true);
    expect(k.main).not.toBe('#c4161c');
  });
});

describe('campo animado', () => {
  it('22 jogadores dentro do campo, bola dentro da área de jogo, gol leva a bola ao gol', () => {
    const { s, f } = liveGame();
    const v = liveView(f, f.kickoff + 30 * MIN)!;
    const mkSide = (id: string, side: 'home' | 'away') => applyFeed(buildSheet(id, s.league.squads[id], f.id), s.league.squads[id], v.feed, side);
    const home = mkSide(f.home, 'home');
    const away = mkSide(f.away, 'away');
    for (let a = 0; a < 40; a += 0.37) {
      const fr = frameAt({ fixtureId: f.id, home, away, possHome: 55, live: true, a, moment: null });
      expect(fr.dots.length).toBeGreaterThanOrEqual(20); // 22, menos expulsos até os 30'
      expect(fr.dots.length).toBeLessThanOrEqual(22);
      for (const d of fr.dots) { expect(d.x).toBeGreaterThan(0); expect(d.x).toBeLessThan(PITCH_W); expect(d.y).toBeGreaterThan(0); expect(d.y).toBeLessThan(PITCH_H); }
      expect(fr.ball.x).toBeGreaterThanOrEqual(-1); expect(fr.ball.x).toBeLessThanOrEqual(PITCH_W + 1);
    }
    const shooter = home.field.find((p) => p.slot.pos === 'ATA')!.player.name;
    const goal = frameAt({ fixtureId: f.id, home, away, possHome: 55, live: true, a: 10, moment: { kind: 'gol', side: 'home', player: shooter, t: 2.4 } });
    expect(goal.ball.x).toBeGreaterThan(PITCH_W - 3);
    expect(goal.dots.find((d) => d.name === shooter)?.hot).toBe('gol');
    const goalAway = frameAt({ fixtureId: f.id, home, away, possHome: 55, live: true, a: 10, moment: { kind: 'gol', side: 'away', t: 2.4 } });
    expect(goalAway.ball.x).toBeLessThan(3);
  });

  it('expulso sai do campo', () => {
    const { s, f } = liveGame();
    const sheet = buildSheet(f.home, s.league.squads[f.home], f.id);
    const fs = applyFeed(sheet, s.league.squads[f.home], [], 'home');
    fs.field[4].red = true;
    const away = applyFeed(buildSheet(f.away, s.league.squads[f.away], f.id), s.league.squads[f.away], [], 'away');
    const fr = frameAt({ fixtureId: f.id, home: fs, away, possHome: 50, live: true, a: 5, moment: null });
    expect(fr.dots.filter((d) => d.side === 'home')).toHaveLength(10);
  });
});
