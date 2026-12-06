import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { cancelVisit, ensureTourism, favSpots, isFavCity, isFavSpot, isOpenAt, scheduleVisit, scheduledVisits, toggleFavCity, toggleFavSpot, visitNow } from '../tourism';
import { resolveTourEvent, tourCandidates, taste } from '../tourCrew';
import { resolveFriendEvent } from '../friendsEvents';
import { bondOf } from '../friends';
import { ensureVoyage } from '../voyage';
import { SPOTS, KIND_META, spotById, spotsIn } from '../../data/attractions';
import { CITIES } from '../../data/cities';
import { DAY, HOUR, MIN, mk, startOfDay, weekday } from '../time';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

function game(seed = 1): GameState {
  const s = createGame(input);
  s.rng = seed * 7919 + 13;
  s.pendingEvents = [];
  s.needs.energy = 90;
  s.finance.balance = 50_000;
  advance(s, 1, false);
  return s;
}

/** Sábado às 11h (evita trabalho dos amigos), com a agenda limpa. */
function saturday11(s: GameState) {
  let d = startOfDay(s.now) + DAY;
  while (weekday(d) !== 6) d += DAY;
  return d + 14 * HOUR; // 11h local
}

describe('mais passeios', () => {
  it('tem muito mais lugares, categorias novas e dados coerentes', () => {
    expect(SPOTS.length).toBeGreaterThan(250);
    expect(new Set(SPOTS.map((x) => x.id)).size).toBe(SPOTS.length);
    for (const c of CITIES) expect(spotsIn(c.id).length).toBeGreaterThanOrEqual(1);
    for (const sp of SPOTS) {
      expect(KIND_META[sp.kind]).toBeTruthy();
      expect(sp.close).toBeGreaterThan(sp.open);
      expect(sp.minutes).toBeGreaterThan(0);
      expect(sp.price).toBeGreaterThanOrEqual(0);
      expect(CITIES.some((c) => c.id === sp.cityId)).toBe(true);
      if (sp.months) for (const m of sp.months) expect(m >= 1 && m <= 12).toBe(true);
    }
    for (const k of ['natureza', 'aventura', 'show', 'esporte'] as const) expect(SPOTS.some((x) => x.kind === k)).toBe(true);
  });

  it('eventos de época só abrem no mês certo', () => {
    const carnaval = spotById('rio:carnaval-sambodromo')!;
    expect(isOpenAt(carnaval, mk(2027, 2, 6, 21))).toBe(true);
    expect(isOpenAt(carnaval, mk(2027, 8, 7, 21))).toBe(false);
  });
});

describe('favoritos', () => {
  it('favorita e desfavorita lugares e cidades, e migra save antigo', () => {
    const s = game();
    delete (s.tourism as { favorites?: string[] }).favorites;
    expect(toggleFavSpot(s, 'rio:cristo').ok).toBe(true);
    expect(isFavSpot(s, 'rio:cristo')).toBe(true);
    expect(favSpots(s).map((x) => x.id)).toEqual(['rio:cristo']);
    expect(toggleFavSpot(s, 'rio:cristo').ok).toBe(true);
    expect(isFavSpot(s, 'rio:cristo')).toBe(false);
    toggleFavCity(s, 'rio');
    expect(isFavCity(s, 'rio')).toBe(true);
    toggleFavCity(s, 'rio');
    expect(isFavCity(s, 'rio')).toBe(false);
    expect(toggleFavSpot(s, 'nao-existe').ok).toBe(false);
    for (const sp of SPOTS.slice(0, 10)) toggleFavSpot(s, sp.id);
    expect(s.achievements['favoritos-10']).toBeTruthy();
  });

  it('save sem tourism.favorites continua funcionando', () => {
    const s = game();
    s.tourism = { visits: [] };
    expect(ensureTourism(s).visits).toEqual([]);
    expect(favSpots(s)).toEqual([]);
  });
});

describe('passeio com amigos', () => {
  it('lista quem mora na cidade e dá chance de aceitar', () => {
    const s = game();
    const sp = spotById('sao-paulo:ibirapuera')!;
    const list = tourCandidates(s, sp, saturday11(s));
    expect(list.length).toBeGreaterThan(0);
    for (const c of list) { expect(c.chance).toBeGreaterThan(0); expect(c.chance).toBeLessThanOrEqual(0.97); }
    // quem mora em outra cidade não aparece
    const p = s.people[0];
    p.cityId = 'rio';
    expect(tourCandidates(s, sp).some((c) => c.p.id === p.id)).toBe(false);
    expect(['ama', 'ok', 'enjoa']).toContain(taste(s.people[1], 'bar'));
  });

  it('convida pelo Resenha, amigo aceita, vai junto e a amizade cresce', () => {
    let done = false;
    for (let seed = 1; seed <= 40 && !done; seed++) {
      const s = game(seed);
      const f = s.people.find((p) => p.role === 'amigo')!;
      f.affinity = 100;
      const bond = bondOf(s, f);
      bond.depth = 60;
      s.location.cityId = 'sao-paulo';
      advance(s, (saturday11(s) - s.now) / MIN, false);
      bond.depth = 60;
      const before = bond.depth;
      const res = visitNow(s, 'sao-paulo:ibirapuera', { invite: [f.id] });
      expect(res.ok).toBe(true);
      const v = s.tourism.visits.at(-1)!;
      if (!v.ids?.includes(f.id)) continue;
      done = true;
      expect(v.with).toBeGreaterThan(0);
      expect(s.activity?.with).toContain(f.id);
      expect(bondOf(s, f).depth).toBeGreaterThan(before);
      expect(s.phone.chats.find((c) => c.id === 'p-' + f.id)!.messages.length).toBeGreaterThanOrEqual(3);
      expect(s.tourism.together?.[f.id]?.n).toBe(1);
      expect(s.achievements['passeio-com-amigo']).toBeTruthy();
    }
    expect(done).toBe(true);
  });

  it('racha por Pix gera dívida dos convidados', () => {
    let done = false;
    for (let seed = 1; seed <= 40 && !done; seed++) {
      const s = game(seed);
      const f = s.people.find((p) => p.role === 'amigo')!;
      f.affinity = 100;
      advance(s, (saturday11(s) - s.now) / MIN, false);
      const bal = s.finance.balance;
      const res = visitNow(s, 'sao-paulo:paulista-masp', { invite: [f.id], split: true });
      if (!res.ok) continue;
      if (!s.tourism.visits.at(-1)?.ids?.includes(f.id)) continue;
      done = true;
      expect(s.finance.balance).toBeLessThan(bal);
      expect(ensureVoyage(s).splits.some((d) => d.personId === f.id)).toBe(true);
    }
    expect(done).toBe(true);
  });

  it('agenda com convidados, mostra no compromisso e cancelar avisa o amigo', () => {
    let done = false;
    for (let seed = 1; seed <= 40 && !done; seed++) {
      const s = game(seed);
      const f = s.people.find((p) => p.role === 'amigo')!;
      f.affinity = 100;
      const t = saturday11(s);
      const res = scheduleVisit(s, 'sao-paulo:ibirapuera', t, { invite: [f.id] });
      expect(res.ok).toBe(true);
      const c = scheduledVisits(s)[0];
      if (!c.payload?.guests) continue;
      done = true;
      expect(String(c.payload.guests)).toContain(f.id);
      const n = s.phone.chats.find((x) => x.id === 'p-' + f.id)!.messages.length;
      cancelVisit(s, c.id);
      expect(s.phone.chats.find((x) => x.id === 'p-' + f.id)!.messages.length).toBe(n + 1);
      expect(scheduledVisits(s).length).toBe(0);
    }
    expect(done).toBe(true);
  });

  it('o passeio agendado com amigo acontece sozinho na hora', () => {
    let done = false;
    for (let seed = 1; seed <= 40 && !done; seed++) {
      const s = game(seed);
      const f = s.people.find((p) => p.role === 'amigo')!;
      f.affinity = 100;
      const t = saturday11(s);
      scheduleVisit(s, 'sao-paulo:ibirapuera', t, { invite: [f.id] });
      if (!scheduledVisits(s)[0]?.payload?.guests) continue;
      advance(s, (t + 30 * MIN - s.now) / MIN, false);
      expect(s.tourism.visits.some((v) => v.spotId === 'sao-paulo:ibirapuera')).toBe(true);
      done = true;
    }
    expect(done).toBe(true);
  });

  it('eventos do passeio aplicam as escolhas', () => {
    const s = game();
    const f = s.people.find((p) => p.role === 'amigo')!;
    const before = bondOf(s, f).depth;
    const msg = resolveFriendEvent(s, 'fr:tour:ouvir', { personId: f.id, city: 'São Paulo' });
    expect(msg).toBeTruthy();
    expect(bondOf(s, f).depth).toBeGreaterThan(before);
    expect(resolveTourEvent(s, 'fr:tour:nada', f)).toBeNull();
    for (const a of ['sobremesa', 'dividir', 'conta', 'piada', 'mudar', 'palpite', 'placa', 'zoar', 'hino', 'lembranca', 'quieto', 'presente', 'negociar', 'deixar', 'topar', 'filmar', 'recusar']) {
      expect(typeof resolveTourEvent(s, 'fr:tour:' + a, f)).toBe('string');
    }
  });
});
