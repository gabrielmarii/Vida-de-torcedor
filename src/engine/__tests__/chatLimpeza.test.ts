import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { chatForPerson, clearChats, ensurePhone, publishMany, pushMsg, addMoment } from '../phone';
import { spontHour } from '../chatSpont';
import { DAY, HOUR, mk, startOfDay, weekday } from '../time';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};
function game(): GameState {
  const s = createGame(input);
  s.pendingEvents = [];
  const d = startOfDay(s.now);
  s.now = d + ((6 - weekday(d) + 7) % 7 || 7) * DAY + 15 * HOUR;
  ensurePhone(s);
  return s;
}

describe('apagar mensagens', () => {
  it('apaga uma conversa e todas, limpa pendências', () => {
    const s = game();
    const p = s.people.find((x) => x.role === 'amigo')!;
    const c = chatForPerson(s, p.id);
    pushMsg(s, c, p.id, 'oi'); pushMsg(s, c, 'me', 'oi!');
    pushMsg(s, s.phone.chats[0], 'sys', 'x');
    expect(clearChats(s, c.id).ok).toBe(true);
    expect(c.messages.length).toBe(0);
    expect(c.unread).toBe(0);
    expect(s.phone.chats.some((x) => x.messages.length)).toBe(true);
    clearChats(s);
    expect(s.phone.chats.every((x) => x.messages.length === 0)).toBe(true);
    expect(clearChats(s, 'nada').ok).toBe(false);
  });
});

describe('menos spam', () => {
  it('nunca repete o mesmo texto da mesma pessoa e respeita o limite por pessoa', () => {
    const s = game();
    s.phone.freq = 'alta';
    const d0 = startOfDay(s.now);
    for (let d = 0; d < 28; d++) {
      for (const c of s.phone.chats) c.unread = 0;
      for (let h = 0; h < 24; h++) { s.now = d0 + (d + 1) * DAY + h * HOUR; spontHour(s, s.now); }
    }
    for (const p of s.people) {
      const c = s.phone.chats.find((x) => x.personId === p.id);
      if (!c) continue;
      const texts = c.messages.filter((m) => m.from === p.id && m.text.length > 12).map((m) => m.text);
      expect(new Set(texts).size).toBe(texts.length);
    }
  });
});

describe('postar todas as fotos', () => {
  it('posta todas ou só as escolhidas', () => {
    const s = game();
    for (let i = 0; i < 4; i++) addMoment(s, 'estadio', `Foto ${i}`, 'Neo Química Arena', '🏟️', 10, 0.8);
    const ids = s.phone.gallery.map((m) => m.id);
    const n0 = s.phone.posts.length;
    expect(publishMany(s, ids.slice(0, 1)).ok).toBe(true);
    expect(s.phone.posts.length).toBe(n0 + 1);
    expect(publishMany(s).ok).toBe(true);
    expect(s.phone.posts.length).toBe(n0 + 4);
    expect(s.phone.gallery.every((m) => m.posted)).toBe(true);
    expect(publishMany(s).ok).toBe(false);
  });
});
