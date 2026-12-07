import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { chatForPerson, ensurePhone, pushMsg } from '../phone';
import { deliverDue, ensureTalk, presence, sendText, typingWho } from '../conversa';
import { liveFixture, nextMyKickoff } from '../live';
import { liveReactions, spontHour } from '../chatSpont';
import { shape, stylize, styleOf, withTypo, type Style } from '../chatStyle';
import { createRng } from '../rng';
import { DAY, HOUR, MIN, hourOf, mk, startOfDay, weekday } from '../time';
import type { GameState, Person } from '../types';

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
const friendOf = (s: GameState): Person => s.people.find((p) => p.role === 'amigo')!;
const FAR = 1e15;
const base: Style = { lower: false, abbr: false, noAccent: false, typo: 0, laugh: 'kkkk', emoji: 0.5, burst: 0, audio: 0, sticker: 0, formal: false, shout: false };


/** Testes não querem o sorteio de "viu e respondeu depois". */
function unlate(s: GameState) {
  for (const e of s.phone.pending ?? []) if (e.late) { e.late = false; delete e.dueGame; e.readAt = 0; e.typingAt = 0; e.due = 0; }
}
function send(s: GameState, chatId: string, text: string, t: number) {
  const r = sendText(s, chatId, text, t);
  unlate(s);
  return r;
}

describe('chats humanizados', () => {
  it('cada pessoa tem um jeito fixo de digitar', () => {
    const s = game();
    const a = friendOf(s);
    expect(styleOf(s, a)).toEqual(styleOf(s, a));
    const mom = s.people.find((p) => p.role === 'mae')!;
    const ms = styleOf(s, mom);
    expect(ms.formal).toBe(true);
    expect(ms.audio).toBeGreaterThan(0.2);
    expect(ms.abbr).toBe(false);
  });

  it('abreviações, risada própria e erro de digitação com correção', () => {
    const r = createRng(7);
    const t = stylize('Você também vai? Kkkkk muito bom', { ...base, abbr: true, laugh: 'rsrs', lower: true }, r);
    expect(t).toMatch(/vc/i);
    expect(t).toMatch(/rsrs/);
    expect(t.startsWith('v')).toBe(true);
    const ty = withTypo('Amanhã eu passo aí tranquilo', r)!;
    expect(ty.text).not.toBe('Amanhã eu passo aí tranquilo');
    expect(ty.fix.startsWith('*')).toBe(true);
    const out = shape(['Amanhã eu passo aí com calma pra gente conversar'], { ...base, typo: 1 }, r, { mood: 0, canAudio: false });
    expect(out.length).toBe(2);
    expect(out[1].text.startsWith('*')).toBe(true);
  });

  it('quebra em várias mensagens, manda áudio e figurinha', () => {
    const r = createRng(3);
    const burst = shape(['Fui ver o jogo ontem. Foi muito bom demais. Queria repetir logo.'], { ...base, burst: 1 }, r, { mood: 0, canAudio: false });
    expect(burst.length).toBeGreaterThanOrEqual(3);
    const au = shape(['Filho, passa aqui em casa no domingo que eu vou fazer aquele almoço que você gosta, tá bom?'], { ...base, audio: 1 }, r, { mood: 0, canAudio: true, sticker: '❤️' });
    expect(au[0].media?.kind).toBe('audio');
    expect(au[au.length - 1].media?.kind).toBe('sticker');
  });

  it('resposta longa chega em sequência com "digitando…"', () => {
    const s = game();
    const p = friendOf(s);
    p.affinity = 80;
    const chat = chatForPerson(s, p.id);
    send(s, chat.id, 'oi, tudo bem?', 1000);
    deliverDue(s, FAR);
    const n = chat.messages.length;
    expect(n).toBeGreaterThanOrEqual(1);
    // o que sobrou da sequência ainda está a caminho
    const rest = (s.phone.pending ?? []).filter((e) => e.text !== undefined);
    if (rest.length) {
      expect(typingWho(s, chat.id, rest[0].typingAt + 1)).toContain(p.id);
      deliverDue(s, FAR * 2);
      expect(chat.messages.length).toBeGreaterThan(n);
    }
  });

  it('lembra do que você contou e pergunta depois', () => {
    const s = game();
    const p = friendOf(s);
    p.affinity = 80;
    const chat = chatForPerson(s, p.id);
    send(s, chat.id, 'tô com uma gripe horrível', 1000);
    deliverDue(s, FAR);
    expect(ensureTalk(s, p.id).topics?.[0].k).toBe('saude');
    s.now += 20 * HOUR;
    delete ensureTalk(s, p.id).angryUntil;
    s.phone.talk![p.id].mood = 0;
    send(s, chat.id, 'oi!', 2000);
    deliverDue(s, FAR);
    deliverDue(s, FAR * 2);
    const txt = chat.messages.filter((m) => m.from === p.id).map((m) => m.text.toLowerCase()).join(' | ');
    expect(txt).toMatch(/melhor|saúde|saude|descans|cuida/);
    expect(ensureTalk(s, p.id).topics?.[0].done).toBe(true);
  });

  it('puxa assunto pouco: baixa = até 2 por dia; desligada = nenhuma', () => {
    const s = game();
    for (const p of s.people) p.affinity = Math.max(p.affinity, 60);
    const d0 = startOfDay(s.now) + DAY;
    expect(s.phone.freq ?? 'baixa').toBe('baixa');
    let total = 0;
    for (let d = 0; d < 30; d++) {
      const day = d0 + (d + 1) * DAY;
      for (const c of s.phone.chats) c.unread = 0;
      for (let h = 0; h < 24; h++) { s.now = day + h * HOUR; spontHour(s, s.now); }
      expect(s.phone.spont!.n).toBeLessThanOrEqual(2);
      total += s.phone.spont!.n;
    }
    expect(total).toBeGreaterThan(8);
    expect(total).toBeLessThanOrEqual(60);
    s.phone.freq = 'off';
    const before = s.phone.chats.reduce((a, c) => a + c.messages.length, 0);
    for (let d = 0; d < 10; d++) for (let h = 0; h < 24; h++) { s.now = d0 + (40 + d) * DAY + h * HOUR; spontHour(s, s.now); }
    expect(s.phone.chats.reduce((a, c) => a + c.messages.length, 0)).toBe(before);
  });

  it('cobrança de resposta é rara: só gente próxima, 1 por vez, intervalo de dias, nunca de madrugada', () => {
    const s = game();
    s.phone.freq = 'alta';
    const p = friendOf(s);
    const chat = chatForPerson(s, p.id);
    const sent: number[] = [];
    let base = startOfDay(s.now) + DAY;
    // amigo comum (afinidade baixa): nunca cobra
    p.affinity = 50;
    pushMsg(s, chat, p.id, 'oi, tudo bem?');
    const t0 = chat.messages[chat.messages.length - 1];
    t0.t = base;
    for (let h = 0; h < 24 * 20; h++) { s.now = base + h * HOUR; chat.unread = 0; spontHour(s, s.now); }
    expect(chat.messages.some((m) => /sumiu 🙏|quando puder me responde|sem pressa/.test(m.text))).toBe(false);
    // amigo muito próximo: no máximo 1 cobrança por mensagem sem resposta e nunca de madrugada
    p.affinity = 90;
    base += 40 * DAY;
    pushMsg(s, chat, p.id, 'e aí, vamos marcar?').t = base;
    for (let h = 0; h < 24 * 30; h++) {
      s.now = base + h * HOUR;
      const n = chat.messages.length;
      spontHour(s, s.now);
      if (chat.messages.length > n) sent.push(hourOf(s.now));
    }
    expect(sent.every((h) => h >= 9 && h <= 21)).toBe(true);
    const nudges = chat.messages.filter((m) => /tá tudo bem\? sumiu|quando puder me responde|tá vivo\? kkk sem pressa/.test(m.text));
    expect(nudges.length).toBeLessThanOrEqual(1);
  });

  it('visto sem resposta: mostra lida e responde atrasado', () => {
    const s = game();
    const p = friendOf(s);
    const chat = chatForPerson(s, p.id);
    const m = send(s, chat.id, 'e aí, beleza?', 1000);
    expect(m.ok).toBe(true);
    const e = s.phone.pending![0];
    // força o caso "viu e respondeu depois"
    e.late = true; e.typingAt = e.due = Number.MAX_SAFE_INTEGER; e.dueGame = s.now + 60 * MIN; e.readAt = 2000; e.read = false;
    deliverDue(s, 3000);
    expect(chat.messages.find((x) => x.from === 'me')!.status).toBe('lida');
    advance(s, 90, false);
    const reply = chat.messages.filter((x) => x.from === p.id);
    expect(reply.length).toBeGreaterThan(0);
    expect(presence(s, chat, 4000)).not.toBe('digitando…');
  });

  it('a galera reage aos gols do jogo ao vivo', () => {
    const s = game();
    s.job = null;
    for (const p of s.people) p.affinity = 70;
    const k = nextMyKickoff(s)!;
    advance(s, (k - s.now) / MIN, false);
    const f = liveFixture(s)!;
    expect(f).toBeTruthy();
    const total = () => s.phone.chats.reduce((a, c) => a + c.messages.length, 0);
    const n0 = total();
    // varre o jogo inteiro em passos de 15 min chamando a reação
    const goals = f.live!.feed.filter((i) => i.kind === 'gol' || i.kind === 'penalti').length;
    for (let m = 0; m < 115; m += 15) liveReactions(s, f.kickoff + m * MIN, f.kickoff + (m + 15) * MIN);
    if (goals > 0) expect(total()).toBeGreaterThan(n0);
    expect(s.counters[`live-msgs-${f.id}`] ?? 0).toBeLessThanOrEqual(10);
  });
});
