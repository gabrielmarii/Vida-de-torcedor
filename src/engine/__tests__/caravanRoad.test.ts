import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { bookTransport } from '../actions';
import { advance } from '../sim';
import { caravansFor } from '../travel';
import { resolveEvent } from '../events';
import { SCENES, arrivalBonus, beatsFor, caravanBonus, caravanRoadOnArrive, caravanRoadOnFullTime, ensureRoad, kickoffSlack, pickScene, poolPrize, resolveRoadEvent, rideNow, rideView, roadSing, roadTalk, roadTripOf, vibeOf } from '../caravanRoad';
import { standBonus } from '../stand';
import { DAY, HOUR, MIN } from '../time';
import { CHARTS, notesOf } from '../../audio/road';
import { SONGS } from '../preAfter';
import type { GameState, TravelBooking } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

/** Jogo novo já embarcado como passageiro, no primeiro passo da viagem. */
function ride(tries = 0): { s: GameState; b: TravelBooking } {
  const s = createGame(input);
  s.pendingEvents = []; s.finance.balance = 50000; s.rng = 4242 + tries * 977;
  const f = s.league.fixtures.filter((x) => !x.played && (x.home === 'corinthians' || x.away === 'corinthians') && x.kickoff > s.now + 2 * DAY && caravansFor(s, x).length).sort((a, b) => a.kickoff - b.kickoff)[0];
  const o = caravansFor(s, f)[0];
  const seat = Array.from({ length: 46 }, (_, i) => i + 1).find((n) => !o.seatsTaken.includes(n))!;
  const r = bookTransport(s, o, { passengers: 1, companions: [], seats: [seat], travelClass: '', baggage: '', pay: { type: 'saldo' }, tripTag: f.id });
  expect(r.ok, r.msg).toBe(true);
  s.now = o.depart - 30 * MIN;
  for (let i = 0; i < 12 && !roadTripOf(s, s.location.transit ?? '')?.beats; i++) { s.pendingEvents = []; advance(s, 15, false); }
  // a empresa cancela 2% das saídas: nesse caso embarca de novo
  if (!rideNow(s) && tries < 5) return ride(tries + 1);
  return { s, b: rideNow(s)! };
}
const data = (b: TravelBooking) => ({ bookingId: b.id });

describe('caravana jogável', () => {
  it('na saída pergunta o lugar e o lugar escolhido vale na viagem', () => {
    const { s, b } = ride();
    const ev = s.pendingEvents.find((e) => e.options.some((o) => o.action === 'estrada:lugar:copiloto'))!;
    expect(ev, JSON.stringify([s.pendingEvents, roadTripOf(s, b.id)])).toBeTruthy();
    resolveEvent(s, ev.id, 'estrada:lugar:copiloto', () => {});
    expect(roadTripOf(s, b.id)!.role).toBe('copiloto');
    const before = b.actualArrive;
    resolveRoadEvent(s, 'estrada:chuva:devagar', data(b));
    expect((b.actualArrive - before) / MIN).toBe(12); // 20 min com 40% a menos
  });

  it('dispara os momentos da viagem e chega com o clima registrado', () => {
    const { s, b } = ride();
    let scenes = 0;
    for (let i = 0; i < 400 && b.status === 'em-andamento'; i++) {
      const ev = s.pendingEvents[0];
      if (ev) { if (ev.options[0].action.startsWith('estrada:')) scenes++; resolveEvent(s, ev.id, ev.options[0].action, () => {}); } else advance(s, 15, false);
    }
    expect(b.status).toBe('concluida');
    expect(scenes).toBeGreaterThanOrEqual(2);
    expect(scenes).toBeLessThanOrEqual(beatsFor(b.option.distanceKm, false).length);
    expect(s.caravanRoad!.arrivals[b.tripTag!].vibe).toBeGreaterThan(0);
  });

  it('todas as escolhas de todas as cenas funcionam sem quebrar', () => {
    for (const sc of SCENES) for (const ch of sc.choices) {
      const { s, b } = ride();
      expect(resolveRoadEvent(s, `estrada:${sc.id}:${ch.id}`, data(b)), `${sc.id}:${ch.id}`).toBeTruthy();
      expect(vibeOf(s, b)).toBeGreaterThanOrEqual(0);
      expect(vibeOf(s, b)).toBeLessThanOrEqual(100);
      expect(Number.isFinite(b.actualArrive)).toBe(true);
    }
  }, 60000);

  it('ajudar uma caravana rende um favor que volta quando o seu motor ferve', () => {
    const { s, b } = ride();
    const motor = SCENES.find((x) => x.id === 'motor')!;
    const favor = motor.choices.find((c) => c.id === 'favor')!;
    expect(favor.when!({ s } as never)).toBe(false);
    resolveRoadEvent(s, 'estrada:quebrada:ajudar', data(b));
    expect(favor.when!({ s } as never)).toBe(true);
    resolveRoadEvent(s, 'estrada:motor:favor', data(b));
    expect(ensureRoad(s).favors).toBe(0);
  });

  it('não repete cena na mesma viagem', () => {
    const { s, b } = ride();
    const t = roadTripOf(s, b.id)!;
    t.seen = SCENES.map((x) => x.id);
    expect(pickScene(s, b)).toBeNull();
  });

  it('cantar no ritmo sobe o clima, errar desce, e há descanso e limite', () => {
    const { s, b } = ride();
    const v0 = vibeOf(s, b);
    expect(roadSing(s, b.id, 'hino', 1).ok).toBe(true);
    const v1 = vibeOf(s, b);
    expect(v1).toBeGreaterThan(v0);
    expect(roadSing(s, b.id, 'vamos', 1).ok).toBe(false);
    s.now += 25 * MIN;
    roadSing(s, b.id, 'vamos', 0.1);
    expect(vibeOf(s, b)).toBeLessThan(v1);
    s.now += 25 * MIN; roadSing(s, b.id, 'pagode', 0.8);
    s.now += 25 * MIN;
    expect(roadSing(s, b.id, 'hino', 1).ok).toBe(false);
    expect(s.achievements['maestro-da-estrada']).toBeTruthy();
  });

  it('conversa uma vez por pessoa a bordo', () => {
    const { s, b } = ride();
    const p = s.people[0];
    expect(roadTalk(s, b.id, p.id).ok).toBe(false);
    b.companions = [p.id];
    expect(roadTalk(s, b.id, p.id).ok).toBe(true);
    expect(roadTalk(s, b.id, p.id).ok).toBe(false);
  });

  it('o clima da chegada vale na arquibancada e some com o tempo', () => {
    const { s, b } = ride();
    const id = b.tripTag!;
    const t = roadTripOf(s, b.id)!;
    t.vibe = 90; t.banner = true;
    caravanRoadOnArrive(s, b);
    expect(caravanBonus(s, id, 0)).toBe(0); // só para quem está no estádio
    const base = standBonus(s, id, 0);
    s.matchLog.unshift({ fixtureId: id, how: 'estadio', t: s.now });
    expect(caravanBonus(s, id, 0)).toBe(arrivalBonus(s.caravanRoad!.arrivals[id]));
    expect(standBonus(s, id, 0)).toBeGreaterThan(base);
    expect(caravanBonus(s, id, 45)).toBe(0);
  });

  it('o bolão paga só quem acertou', () => {
    for (const [hg, ag, wins] of [[2, 0, true], [0, 1, false]] as const) {
      const { s, b } = ride();
      resolveRoadEvent(s, 'estrada:bolao:V', data(b));
      const f = s.league.fixtures.find((x) => x.id === b.tripTag)!;
      const mine = f.home === 'corinthians';
      f.played = true; f.hg = mine ? hg : ag; f.ag = mine ? ag : hg;
      const prize = poolPrize(ensureRoad(s).pool!);
      const bal = s.finance.balance;
      caravanRoadOnFullTime(s, f);
      expect(s.finance.balance - bal).toBeCloseTo(wins ? prize : 0, 2);
      expect(ensureRoad(s).pool).toBeUndefined();
    }
  });

  it('a tela lê um save congelado e sem dados antigos da estrada', () => {
    const { s, b } = ride();
    s.caravanRoad = undefined; s.preAfter = undefined;
    Object.freeze(s);
    const v = rideView(s, b);
    expect(v.sing.left).toBe(3);
    expect(v.slack).toBe(kickoffSlack(s, b));
    expect(b.actualArrive - s.now).toBeLessThan(72 * HOUR);
  });

  it('toda música tem partitura válida', () => {
    for (const x of SONGS) {
      expect(CHARTS[x.id].beat).toHaveLength(32);
      expect(CHARTS[x.id].tune).toHaveLength(32);
      const { notes, total } = notesOf(x.id);
      expect(notes.length).toBeGreaterThan(9);
      expect(notes[notes.length - 1].t).toBeLessThan(total);
    }
  });
});
