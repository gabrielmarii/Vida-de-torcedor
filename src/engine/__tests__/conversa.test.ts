import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { chatForPerson, incomingInvite } from '../phone';
import { BOSS, analyze, deliverDue, ensureConversa, parseWhen, presence, sendText, typingWho } from '../conversa';
import { DAY, HOUR, MIN, mk, startOfDay, weekday } from '../time';
import type { GameState, Person } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};

/** Sábado às 15h: todo mundo acordado e livre. */
function game(): GameState {
  const s = createGame(input);
  s.pendingEvents = [];
  const d = startOfDay(s.now);
  s.now = d + ((6 - weekday(d) + 7) % 7 || 7) * DAY + 15 * HOUR;
  return s;
}
const friendOf = (s: GameState): Person => s.people.find((p) => p.role === 'amigo')!;
const FAR = 1e15;

function talk(s: GameState, chatId: string, text: string) {
  send(s, chatId, text, 0);
  return deliverDue(s, FAR);
}
const lastFrom = (s: GameState, chatId: string, who: string) => [...s.phone.chats.find((c) => c.id === chatId)!.messages].reverse().find((m) => m.from === who);


/** Testes não querem o sorteio de "viu e respondeu depois". */
function unlate(s: GameState) {
  for (const e of s.phone.pending ?? []) if (e.late) { e.late = false; delete e.dueGame; e.readAt = 0; e.typingAt = 0; e.due = 0; }
}
function send(s: GameState, chatId: string, text: string, t: number) {
  const r = sendText(s, chatId, text, t);
  unlate(s);
  return r;
}

describe('chat livre do Resenha', () => {
  it('entende intenções e datas digitadas', () => {
    const s = game();
    expect(analyze(s, 'Bora num bar sábado às 20h?').intents.has('convite')).toBe(true);
    expect(analyze(s, 'Bora num bar sábado às 20h?').kind).toBe('bar');
    expect(analyze(s, 'oiii, tudo bem?').intents.has('saudacao')).toBe(true);
    expect(analyze(s, 'oiii, tudo bem?').intents.has('comovai')).toBe(true);
    expect(analyze(s, 'seu idiota').intents.has('insulto')).toBe(true);
    expect(analyze(s, 'porra que golaço').intents.has('insulto')).toBe(false);
    expect(analyze(s, 'me empresta 150 reais?').amount).toBe(150);
    expect(analyze(s, 'quando o timão joga?').intents.has('proximo')).toBe(true);
    const w = parseWhen(s, 'amanha as 21h')!;
    expect(w.start).toBe(startOfDay(s.now) + DAY + 21 * HOUR);
    const w2 = parseWhen(s, 'domingo 8 da noite')!;
    expect(new Date(w2.start).getUTCHours()).toBe(20);
    expect(weekday(w2.start)).toBe(0);
  });

  it('mostra enviada, entregue, lida, digitando e a resposta chega sozinha', () => {
    const s = game();
    const f = friendOf(s);
    const chat = chatForPerson(s, f.id);
    send(s, chat.id, 'E aí, tudo certo?', 1000);
    const mine = chat.messages[chat.messages.length - 1];
    expect(mine.status).toBe('enviada');
    const e = s.phone.pending![0];
    // sem sorteio de "viu e respondeu depois" neste teste
    delete e.dueGame; e.late = false; e.ignore = false; e.readAt = 1900; e.typingAt = 2500; e.due = 4000;
    deliverDue(s, 1600);
    expect(mine.status).toBe('entregue');
    deliverDue(s, e.readAt);
    expect(mine.status).toBe('lida');
    expect(typingWho(s, chat.id, e.typingAt)).toEqual([f.id]);
    expect(presence(s, chat, e.typingAt)).toBe('digitando…');
    const before = chat.messages.length;
    deliverDue(s, e.due);
    expect(chat.messages.length).toBeGreaterThan(before);
    expect(lastFrom(s, chat.id, f.id)).toBeTruthy();
    expect(s.phone.pending!.filter((x) => x.text === undefined).length).toBe(0);
  });

  it('convite digitado vira compromisso na agenda', () => {
    const s = game();
    const f = friendOf(s);
    f.affinity = 100;
    const chat = chatForPerson(s, f.id);
    let ok = false;
    for (let i = 0; i < 6 && !ok; i++) {
      talk(s, chat.id, `Bora num bar amanhã às ${19 + (i % 3)}h?`);
      ok = s.phone.invites.some((x) => x.status === 'aceito' && x.personIds.includes(f.id));
    }
    expect(ok).toBe(true);
    const inv = s.phone.invites.find((x) => x.status === 'aceito' && x.personIds.includes(f.id))!;
    expect(s.commitments.some((c) => c.id === inv.commitmentId)).toBe(true);
    expect(inv.kind).toBe('bar');
  });

  it('convite sem dia: a pessoa pergunta e você completa depois', () => {
    const s = game();
    const f = friendOf(s);
    f.affinity = 100;
    const chat = chatForPerson(s, f.id);
    talk(s, chat.id, 'bora num cinema?');
    expect(s.phone.talk![f.id].askedPlan?.kind).toBe('cinema');
    let ok = false;
    for (let i = 0; i < 6 && !ok; i++) {
      talk(s, chat.id, `domingo às ${17 + i}h`);
      ok = s.phone.invites.some((x) => x.kind === 'cinema' && x.status === 'aceito');
      if (!ok) talk(s, chat.id, 'bora num cinema?');
    }
    expect(ok).toBe(true);
  });

  it('responder "bora" aceita o convite que a pessoa mandou', () => {
    const s = game();
    const f = friendOf(s);
    const chat = chatForPerson(s, f.id);
    const inv = incomingInvite(s, f.id, 'pelada', s.now + DAY, chat, 'Pelada amanhã?');
    talk(s, chat.id, 'bora!!');
    expect(inv.status).toBe('aceito');
    expect(s.commitments.some((c) => c.payload?.inviteId === inv.id)).toBe(true);
  });

  it('ofensa gera briga; desculpa pode resolver', () => {
    const s = game();
    const f = friendOf(s);
    f.affinity = 60;
    const chat = chatForPerson(s, f.id);
    talk(s, chat.id, 'você é um idiota');
    expect(f.affinity).toBeLessThan(60);
    expect(s.phone.talk![f.id].angryUntil!).toBeGreaterThan(s.now);
    for (let i = 0; i < 12 && (s.phone.talk![f.id].angryUntil ?? 0) > s.now; i++) talk(s, chat.id, 'desculpa, foi mal');
    expect(s.phone.talk![f.id].angryUntil ?? 0).toBeLessThanOrEqual(s.now);
  });

  it('quem está dormindo responde de manhã, no relógio do jogo', () => {
    const s = game();
    s.now = startOfDay(s.now) + 3 * HOUR;
    const f = friendOf(s);
    const chat = chatForPerson(s, f.id);
    send(s, chat.id, 'Acordado?', 0);
    deliverDue(s, FAR);
    expect(lastFrom(s, chat.id, f.id)).toBeUndefined();
    expect(s.phone.pending![0].dueGame).toBeGreaterThan(s.now);
    advance(s, 6 * 60, false);
    expect(lastFrom(s, chat.id, f.id)).toBeTruthy();
  });

  it('pedido de namoro por mensagem usa a regra do jogo', () => {
    const s = game();
    const crush = s.people.find((p) => p.role === 'amigo')!;
    crush.romance = 95;
    crush.affinity = 80;
    const chat = chatForPerson(s, crush.id);
    for (let i = 0; i < 5 && s.relationship.status === 'solteiro'; i++) talk(s, chat.id, 'quer namorar comigo?');
    expect(s.relationship.status).toBe('namorando');
    expect(s.relationship.partnerId).toBe(crush.id);
    // terminar só depois de confirmar
    talk(s, chat.id, 'quero terminar');
    expect(s.relationship.status).toBe('namorando');
    talk(s, chat.id, 'sim');
    expect(s.relationship.status).toBe('solteiro');
  });

  it('chefe tem conversa própria e responde pedidos de trabalho', () => {
    const s = game();
    ensureConversa(s);
    expect(s.job).toBeTruthy();
    const chat = s.phone.chats.find((c) => c.id === BOSS)!;
    expect(chat).toBeTruthy();
    s.now = startOfDay(s.now) + 2 * DAY + 10 * HOUR; // segunda de manhã
    send(s, chat.id, 'Posso folgar amanhã?', 0);
    deliverDue(s, FAR);
    advance(s, 3 * 60, false);
    expect(lastFrom(s, BOSS, BOSS)!.text.length).toBeGreaterThan(3);
  });

  it('ofender o chefe duas vezes dá demissão', () => {
    const s = game();
    ensureConversa(s);
    s.now = startOfDay(s.now) + 2 * DAY + 10 * HOUR;
    for (let i = 0; i < 2; i++) { send(s, BOSS, 'seu idiota', 0); deliverDue(s, FAR); advance(s, 3 * 60, false); }
    expect(s.job).toBeNull();
  });

  it('save antigo ganha o chat livre sem perder nada', () => {
    const s = game();
    delete s.phone.pending;
    delete s.phone.talk;
    ensureConversa(s);
    expect(Array.isArray(s.phone.pending)).toBe(true);
    expect(s.phone.talk).toEqual({});
    expect(MIN).toBe(60000);
  });
});
