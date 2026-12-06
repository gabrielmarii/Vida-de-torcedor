import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance, doTimedAction } from '../sim';
import { resolveEvent } from '../events';
import { mk, HOUR, MIN, DAY } from '../time';
import { climaOf, costEstimate, ensureMatchDay, matchDayFixture, planOf, routeProgress, savePlan, schedule, shirtLuck } from '../matchDay';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};

function setup(choice = 'md:comemorar') {
  const s = createGame(input);
  s.rng = 12345;
  s.pendingEvents = [];
  s.job = null;
  s.finance.balance = 5000;
  const f = s.league.fixtures.find((x) => x.home === 'palmeiras' && !x.venue && x.kickoff - s.now > 3 * DAY && x.kickoff - s.now < 60 * DAY && new Date(x.kickoff).getUTCHours() >= 18)
    ?? s.league.fixtures.find((x) => x.home === 'palmeiras' && !x.venue && x.kickoff - s.now > 3 * DAY)!;
  const friend = s.people.find((p) => p.role === 'amigo')!;
  s.inventory.push({ id: 'camisa-x', itemId: 'camisa-1', name: 'Camisa 1', category: 'camisa', acquiredAt: s.now, note: '', displayed: true, value: 399 });
  s.tickets.push({ id: 'tk-md', fixtureId: f.id, sector: 'arquibancada', qty: 2, companions: [friend.id], price: 200, boughtAt: s.now, urbanMode: 'metro', status: 'valido' });
  // chega perto do jogo, resolvendo eventos aleatórios que não são do dia de jogo
  const run = (minutes: number) => {
    const end = s.now + minutes * MIN;
    while (s.now < end) {
      advance(s, Math.min(15, (end - s.now) / MIN), false);
      for (const ev of [...s.pendingEvents]) {
        if (ev.id.startsWith('ev-md-')) {
          let pending: [string, string, number] | null = null;
          resolveEvent(s, ev.id, choice, (k, l, m) => (pending = [k, l, m]));
          if (pending) doTimedAction(s, ...(pending as [string, string, number]));
        } else s.pendingEvents = s.pendingEvents.filter((e) => e !== ev);
      }
    }
  };
  return { s, f, friend, run };
}

const goTo = (s: GameState, t: number, run: (m: number) => void) => run(Math.max(0, (t - s.now) / MIN));

describe('dia de jogo completo', () => {
  it('cria o plano automático e monta a agenda do dia', () => {
    const { s, f, run } = setup();
    goTo(s, f.kickoff - 26 * HOUR, run);
    const p = planOf(s, f.id)!;
    expect(p).toBeTruthy();
    expect(p.watch).toBe('estadio');
    expect(p.shirtId).toBe('camisa-x');
    expect(p.meetup).toBe('portao');
    expect(matchDayFixture(s)?.id).toBe(f.id);
    const rows = schedule(s, f, p);
    expect(rows.some((r) => r.key === 'fila')).toBe(true);
    expect(rows.some((r) => r.key === 'apito')).toBe(true);
    expect(costEstimate(s, f, p).urban).toBeGreaterThan(0);
    expect(climaOf(s, f)).toBeGreaterThan(30);
  });

  it('valida o plano: torcida só para filiado, carro só com carro, estádio só com ingresso', () => {
    const { s, f } = setup();
    expect(savePlan(s, f.id, { meetup: 'torcida' }).ok).toBe(false);
    s.car = null;
    expect(savePlan(s, f.id, { route: 'carro' }).ok).toBe(false);
    expect(savePlan(s, f.id, { meetup: 'bar', drinkLevel: 2, food: 'lanche', route: 'uber' }).ok).toBe(true);
    expect(s.tickets[s.tickets.length - 1].urbanMode).toBe('uber');
    s.tickets = [];
    expect(savePlan(s, f.id, { watch: 'estadio' }).ok).toBe(false);
  });

  it('roda o dia inteiro: ritual, encontro, fila, jogo, comemoração, volta e ressaca', () => {
    const { s, f, friend, run } = setup('md:comemorar');
    const aff = friend.affinity;
    expect(savePlan(s, f.id, { meetup: 'bar', withIds: [friend.id], drinkLevel: 3, food: 'lanche', route: 'metro', rituals: ['camisa', 'cafe', 'reza'] }).ok).toBe(true);
    goTo(s, f.kickoff - 1 * MIN, run);
    const p = planOf(s, f.id)!;
    const titles = p.log.map((l) => l.title);
    expect(titles).toContain('Acordou em dia de jogo');
    expect(titles.some((t) => t.startsWith('Saiu'))).toBe(true);
    expect(titles).toContain('Boteco perto do estádio');
    expect(titles).toContain('Fila e revista');
    expect(p.drinks).toBeGreaterThanOrEqual(7);
    goTo(s, f.kickoff + 2 * MIN, run);
    expect(s.matchLog.find((e) => e.fixtureId === f.id)?.how).toBe('estadio');
    // jogo inteiro + pós-jogo + volta + dia seguinte
    goTo(s, f.kickoff + 36 * HOUR, run);
    const md = ensureMatchDay(s);
    expect(planOf(s, f.id)).toBeUndefined();
    const d = md.diaries.find((x) => x.fixtureId === f.id)!;
    expect(d).toBeTruthy();
    const all = d.log.map((l) => l.title);
    expect(all).toContain('Apito final');
    expect(all.some((t) => t.startsWith('Voltando'))).toBe(true);
    expect(all).toContain('Chegou em casa');
    expect(all).toContain('Dia seguinte');
    expect(d.spent).toBeGreaterThan(50);
    expect(d.mood).toMatch(/Ressaca/);
    expect(friend.affinity).toBeGreaterThan(aff);
    const luck = shirtLuck(s, 'camisa-x');
    expect(luck.v + luck.e + luck.d).toBe(1);
    expect(s.memories.some((m) => m.key === 'dia-de-jogo-completo')).toBe(true);
    // a ida não foi cobrada duas vezes
    const rides = s.finance.transactions.filter((t) => t.category === 'transporte' && /até o/.test(t.desc));
    expect(rides.length).toBe(1);
  });

  it('ir direto para casa: sem bar, volta logo e dorme', () => {
    const { s, f, run } = setup('md:casa');
    goTo(s, f.kickoff + 30 * HOUR, run);
    const d = ensureMatchDay(s).diaries.find((x) => x.fixtureId === f.id)!;
    expect(d).toBeTruthy();
    expect(d.log.map((l) => l.title)).toContain('Foi embora');
    expect(d.drinks).toBeLessThan(4);
  });

  it('mini-mapa do caminho anda de 0 a 1', () => {
    const { s, f, run } = setup();
    goTo(s, f.kickoff - 26 * HOUR, run);
    const p = planOf(s, f.id)!;
    const rp = routeProgress(s, p, f);
    expect(rp.pts[0].emoji).toBe('🏠');
    expect(rp.pts[rp.pts.length - 1].emoji).toBe('🏟️');
    expect(rp.pos).toBe(0);
  });
});
