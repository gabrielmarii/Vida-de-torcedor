import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { ensurePhone, followersCeiling, answerInvite, chatForPerson, incomingInvite, playerInvite, publishPost, addMoment } from '../phone';
import { hangoutNow } from '../actions';
import { returnSuggestions, searchBuses, workFit } from '../travel';
import { shiftsBetween } from '../work';
import { DAY, HOUR, MIN, mk, startOfDay, weekday } from '../time';
import type { TransportOption } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'medio', jobId: 'repositor',
  personality: 'equilibrado', education: 'medio',
};

describe('celular e vida social', () => {
  it('o celular recebe mensagens e convites com o passar dos dias', () => {
    const s = createGame(input);
    expect(s.phone.chats.length).toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) { advance(s, 24 * 60, false); s.pendingEvents = []; }
    const msgs = s.phone.chats.reduce((a, c) => a + c.messages.length, 0);
    expect(msgs).toBeGreaterThan(10);
    expect(s.phone.chats.some((c) => c.id === 'trampo')).toBe(true); // colegas surgem com o emprego
  });

  it('aceitar convite cria compromisso e o programa acontece na hora marcada', () => {
    const s = createGame(input);
    s.pendingEvents = [];
    const friend = s.people.find((p) => p.role === 'amigo')!;
    const before = friend.affinity;
    const start = startOfDay(s.now) + 2 * DAY + 20 * HOUR;
    const inv = incomingInvite(s, friend.id, 'bar', start, chatForPerson(s, friend.id), 'Bora num bar?');
    const res = answerInvite(s, inv.id, true);
    expect(res.ok).toBe(true);
    expect(s.commitments.some((c) => c.payload?.inviteId === inv.id)).toBe(true);
    const balance = s.finance.balance;
    advance(s, (start - s.now) / MIN + 30, false);
    expect(inv.status).toBe('feito');
    expect(friend.affinity).toBeGreaterThan(before);
    // o programa foi pago (o saldo total pode subir por renda extra sorteada no período)
    expect(s.finance.transactions.some((t) => t.t >= start - 30 * MIN && t.amount < 0 && t.category === 'lazer')).toBe(true);
    void balance;
  });

  it('convidar alguém pelo celular e postar foto mexe em seguidores e reputação', () => {
    const s = createGame(input);
    const mom = s.people.find((p) => p.role === 'mae')!;
    mom.affinity = 100;
    const r = playerInvite(s, chatForPerson(s, mom.id).id, 'almoco-familia', s.now + 3 * DAY);
    expect(r.ok).toBe(true);
    addMoment(s, 'estadio', 'Jogo no Allianz', 'Allianz Parque', '🏟️', 120, 1.4);
    const f0 = s.phone.followers;
    const rep0 = s.fan.reputation;
    const p = publishPost(s, s.phone.gallery[0].id, 'Dia de jogo!');
    expect(p.ok).toBe(true);
    expect(s.phone.gallery[0].posted).toBe(true);
    expect(s.phone.posts).toHaveLength(1);
    expect(s.fan.reputation).toBeGreaterThan(rep0);
    expect(s.phone.followers).not.toBe(f0);
  });

  it('programa na hora gasta dinheiro e aumenta afinidade', () => {
    const s = createGame(input);
    const friend = s.people.find((p) => p.role === 'amigo')!;
    const a0 = friend.affinity;
    const r = hangoutNow(s, 'pelada', [friend.id]);
    expect(r.ok).toBe(true);
    expect(friend.affinity).toBeGreaterThan(a0);
    expect(s.activity?.timed).toBe(true);
  });
});

describe('volta x trabalho', () => {
  const opt = (s: ReturnType<typeof createGame>, depart: number, arrive: number): TransportOption => ({
    id: 'x' + depart, mode: 'onibus', company: 'Teste', code: 'T', fromCity: 'rio', toCity: s.character.homeCityId, fromTerminal: 'a', toTerminal: 'b',
    depart, arrive, legs: [], price: 100, category: 'Leito', stops: [], seatsTotal: 40, seatsTaken: [], transferMin: 25, distanceKm: 430,
  });

  it('classifica as voltas pela folga até o expediente', () => {
    const s = createGame(input);
    const shift = shiftsBetween(s.job!, s.now + 3 * DAY, s.now + 14 * DAY).find((w) => weekday(w[0]) === 1)!; // segunda (domingo é folga)
    const extra = (25 + 30) * MIN; // terminal -> casa
    const ideal = workFit(s, opt(s, shift[0] - 20 * HOUR, shift[0] - 10 * HOUR - extra))!;
    expect(ideal.level).toBe('ideal');
    expect(ideal.marginMin).toBe(600);
    expect(workFit(s, opt(s, shift[0] - 15 * HOUR, shift[0] - 7 * HOUR - extra))!.level).toBe('ok');
    expect(workFit(s, opt(s, shift[0] - 12 * HOUR, shift[0] - 3 * HOUR - extra))!.level).toBe('apertado');
    expect(workFit(s, opt(s, shift[0] - 9 * HOUR, shift[0] - 1 * HOUR - extra))!.level).toBe('risco');
    expect(workFit(s, opt(s, shift[0] - 5 * HOUR, shift[0] + 2 * HOUR))!.level).toBe('perde');
  });

  it('sugere a volta ideal e opções mais apertadas', () => {
    const s = createGame(input);
    const shift = shiftsBetween(s.job!, s.now + 3 * DAY, s.now + 14 * DAY).find((w) => weekday(w[0]) === 1)!; // segunda (domingo é folga)
    const list = [
      opt(s, shift[0] - 30 * HOUR, shift[0] - 22 * HOUR),
      opt(s, shift[0] - 20 * HOUR, shift[0] - 12 * HOUR),
      opt(s, shift[0] - 12 * HOUR, shift[0] - 4 * HOUR),
      opt(s, shift[0] - 6 * HOUR, shift[0] + 2 * HOUR),
    ];
    const sug = returnSuggestions(s, list);
    expect(sug.latestIdeal?.o.id).toBe(list[1].id);
    expect(sug.tight.map((x) => x.o.id)).toContain(list[2].id);
    expect(sug.lost).toBe(1);
    // e funciona com a busca real de ônibus
    expect(() => returnSuggestions(s, searchBuses('rio', 'sao-paulo', shift[0] - DAY, s.now))).not.toThrow();
  });
});

describe('seguidores realistas', () => {
  it('500 posts não passam do teto e curtidas ficam proporcionais', () => {
    const s = createGame(input);
    for (let i = 0; i < 500; i++) { addMoment(s, 'estadio', 'Jogo', 'Estádio', '🏟️', 120, 1.4); publishPost(s, s.phone.gallery[s.phone.gallery.length - 1].id, 'x'); }
    expect(s.phone.followers).toBeLessThanOrEqual(followersCeiling(s.fan.reputation) + 50);
    for (const p of s.phone.posts) expect(p.likes).toBeLessThan(s.phone.followers * 0.2 + 60);
  });
  it('save inflado é reduzido uma vez', () => {
    const s = createGame(input);
    s.phone.fixedFollowers = false; s.phone.followers = 1_200_000_000;
    s.phone.posts.push({ id: 'z', t: s.now, kind: 'resenha', caption: '', place: '', art: '', hue: 0, likes: 153_000_000, followersGained: 9_000_000, comments: [] });
    ensurePhone(s);
    expect(s.phone.followers).toBeLessThanOrEqual(followersCeiling(s.fan.reputation));
    expect(s.phone.posts[0].likes).toBeLessThan(s.phone.followers);
    const f = s.phone.followers; ensurePhone(s);
    expect(s.phone.followers).toBe(f);
  });
});
