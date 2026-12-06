import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { resolveEvent } from '../events';
import { deliverDue, sendText } from '../conversa';
import { chatForPerson, chooseReply, phoneOnMatch } from '../phone';
import { hangoutNow } from '../actions';
import { DAY, HOUR, mk, startOfDay, weekday } from '../time';
import {
  addIOwe, addOwesMe, bondOf, callCrew, collectDebt, ensureFriends, friendDebts, friendLevel, friendsDaily, friendsOnArrive, loanLimit, makeUp, payDebt, peekBond, recordShared,
  taunt, zoeiraOnMatch, betNext,
} from '../friends';
import { CRISIS, answerCrisis, openCrisis } from '../friendsCrises';
import { resolveFriendEvent, roleEvent, tripEvent } from '../friendsEvents';
import type { GameState, Person } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};

function game(): GameState {
  const s = createGame(input);
  s.rng = 4242;
  s.pendingEvents = [];
  s.job = null;
  s.finance.balance = 10000;
  const d = startOfDay(s.now);
  s.now = d + ((6 - weekday(d) + 7) % 7 || 7) * DAY + 15 * HOUR;
  ensureFriends(s);
  return s;
}
const friend = (s: GameState): Person => s.people.find((p) => p.role === 'amigo')!;
const rival = (s: GameState): Person => {
  const p = friend(s);
  p.clubId = 'palmeiras';
  return p;
};

describe('amizades profundas', () => {
  it('rolês e jogos juntos sobem o nível; a afinidade segura o teto', () => {
    const s = game();
    const p = friend(s);
    p.affinity = 80;
    const b = bondOf(s, p);
    b.depth = 0;
    const lv0 = friendLevel(s, p);
    for (let i = 0; i < 30; i++) recordShared(s, [p.id], i % 3 === 0 ? 'jogo' : 'role', 6);
    expect(friendLevel(s, p)).toBeGreaterThan(lv0);
    expect(peekBond(s, p).hangouts).toBeGreaterThan(5);
    expect(peekBond(s, p).games).toBeGreaterThan(3);
    expect(loanLimit(s, p)).toBeGreaterThan(0);
    // sem afinidade, a amizade não passa de colega
    p.affinity = 20;
    expect(friendLevel(s, p)).toBe(1);
    p.affinity = 45;
    expect(friendLevel(s, p)).toBeLessThanOrEqual(3);
    expect(s.notifications.some((n) => n.title.includes('Amizade subiu'))).toBe(true);
  });

  it('ir ao rolê com um amigo registra a amizade e pode gerar um evento com escolha', () => {
    const s = game();
    const p = friend(s);
    p.affinity = 60;
    const before = peekBond(s, p).hangouts;
    expect(hangoutNow(s, 'bar', [p.id]).ok).toBe(true);
    expect(peekBond(s, p).hangouts).toBe(before + 1);
    // força eventos de todas as famílias e resolve cada opção sem erro
    const kinds = ['bar', 'pelada', 'cinema', 'jogo-casa'] as const;
    let seen = 0;
    for (let i = 0; i < 40 && seen < 6; i++) {
      s.counters['fr-role-day'] = -1;
      roleEvent(s, kinds[i % kinds.length], [p.id]);
      for (const ev of [...s.pendingEvents]) {
        seen++;
        const opt = ev.options[i % ev.options.length];
        s.finance.balance = 5000;
        const msg = resolveEvent(s, ev.id, opt.action, () => undefined);
        expect(typeof msg).toBe('string');
        expect(msg.length).toBeGreaterThan(0);
      }
      s.pendingEvents = [];
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('conta esquecida: pagar deixa o amigo devendo; fingir que não viu gera mágoa', () => {
    const s = game();
    const p = friend(s);
    const bal = s.finance.balance;
    expect(resolveFriendEvent(s, 'fr:conta:pagar', { personId: p.id })).toContain('devendo');
    expect(s.finance.balance).toBeLessThan(bal);
    expect(peekBond(s, p).owesMe).toBe(60);
    const g0 = peekBond(s, p).grudge;
    resolveFriendEvent(s, 'fr:conta:fingir', { personId: p.id });
    expect(peekBond(s, p).grudge).toBeGreaterThan(g0);
    // segredo vazado machuca muito mais que guardado
    const t0 = peekBond(s, p).trust;
    resolveFriendEvent(s, 'fr:segredo:contar', { personId: p.id });
    expect(peekBond(s, p).trust).toBeLessThan(t0 - 10);
  });

  it('crise de grana: emprestar vira dívida e é paga com o tempo (ou vira calote); ignorar custa a amizade', () => {
    const s = game();
    const p = friend(s);
    p.affinity = 75;
    bondOf(s, p).depth = 50;
    const c = openCrisis(s, p, 'grana');
    expect(c.amount).toBeGreaterThanOrEqual(80);
    expect(s.phone.chats.find((x) => x.id === c.chatId)!.messages.at(-1)!.replies!.length).toBe(CRISIS.grana.opts.length);
    const bal = s.finance.balance;
    expect(answerCrisis(s, c.id, 'emprestar').ok).toBe(true);
    expect(s.finance.balance).toBe(bal - c.amount);
    expect(peekBond(s, p).owesMe).toBe(c.amount);
    expect(answerCrisis(s, c.id, 'emprestar').ok).toBe(false); // já resolvida
    // 90 dias depois: pagou ou deu calote (os dois fecham a conta emocional)
    for (let i = 0; i < 90; i++) { s.now += DAY; friendsDaily(s); s.pendingEvents = []; }
    const b = peekBond(s, p);
    expect(b.owesMe === 0 || b.defaulted).toBe(true);
    // ignorar vence em 48h
    const q = openCrisis(s, p, 'desabafo');
    const d0 = peekBond(s, p).depth;
    s.now += 3 * DAY;
    friendsDaily(s);
    expect(s.friends!.crises.find((x) => x.id === q.id)!.status).toBe('ignorada');
    expect(peekBond(s, p).depth).toBeLessThan(d0);
  });

  it('crise: carona de madrugada custa sono; mudança e desabafo consomem tempo e aproximam', () => {
    const s = game();
    const p = friend(s);
    p.affinity = 70;
    const sleep0 = s.needs.sleep;
    const c1 = openCrisis(s, p, 'carona');
    expect(answerCrisis(s, c1.id, 'buscar').ok).toBe(true);
    expect(s.needs.sleep).toBeLessThan(sleep0);
    expect(peekBond(s, p).helped).toBe(1);
    const c2 = openCrisis(s, p, 'mudanca');
    expect(answerCrisis(s, c2.id, 'ajudar').ok).toBe(true);
    expect(s.activity?.label).toContain('mudança');
    expect(peekBond(s, p).jokes.length).toBeGreaterThan(0);
  });

  it('dívida: pagar em dia sobe a confiança; passar de 45 dias vira calote', () => {
    const s = game();
    const p = friend(s);
    addIOwe(s, p, 200);
    expect(friendDebts(s)[0].iOwe).toBe(200);
    const t0 = peekBond(s, p).trust;
    expect(payDebt(s, p.id).ok).toBe(true);
    expect(peekBond(s, p).trust).toBeGreaterThan(t0);
    expect(payDebt(s, p.id).ok).toBe(false);
    addIOwe(s, p, 300);
    for (let i = 0; i < 50; i++) { s.now += DAY; friendsDaily(s); s.pendingEvents = []; }
    expect(peekBond(s, p).defaulted).toBe(true);
    expect(peekBond(s, p).grudge).toBeGreaterThan(10);
    expect(s.phone.chats.some((c) => c.messages.some((m) => m.text.includes('lembra dos')))).toBe(true);
  });

  it('cobrar cedo demais irrita; cobrar depois de semanas costuma funcionar', () => {
    const s = game();
    const p = friend(s);
    addOwesMe(s, p, 150);
    expect(collectDebt(s, p.id).msg).toContain('Cedo demais');
    s.now += 40 * DAY;
    s.counters['cobrou-' + p.id] = 0;
    const bal = s.finance.balance;
    let got = false;
    for (let i = 0; i < 6 && !got; i++) { collectDebt(s, p.id); got = s.finance.balance > bal; s.now += 6 * DAY; }
    expect(got).toBe(true);
  });

  it('chat livre: nível 1 não empresta; amigo próximo empresta e a dívida entra no controle', () => {
    const s = game();
    const p = friend(s);
    const chat = chatForPerson(s, p.id);
    p.affinity = 30;
    bondOf(s, p).depth = 0;
    expect(loanLimit(s, p)).toBe(0);
    sendText(s, chat.id, 'me empresta 150 reais?', 0);
    deliverDue(s, 1e15);
    expect(peekBond(s, p).iOwe).toBe(0);
    expect(chat.messages.at(-1)!.text.toLowerCase()).toMatch(/mal se conhece|intimidade/);
    // amigo de fé: chance alta, no máximo o limite
    p.affinity = 90;
    bondOf(s, p).depth = 70;
    let ok = false;
    for (let i = 0; i < 12 && !ok; i++) {
      s.counters[`emprestimo-${p.id}-${Math.floor(s.now / (7 * DAY))}`] = 0;
      sendText(s, chat.id, 'me empresta 150 reais?', 0);
      deliverDue(s, 1e15);
      ok = peekBond(s, p).iOwe > 0;
      s.now += 8 * DAY;
    }
    expect(ok).toBe(true);
    // pagando pelo chat
    sendText(s, chat.id, 'te devolvo tudo, toma o pix', 0);
    deliverDue(s, 1e15);
    expect(peekBond(s, p).iOwe).toBe(0);
  });

  it('zoeira: placar por jogo, provocação 1x ao dia e briga quando esquenta demais', () => {
    const s = game();
    const p = rival(s);
    const f = s.league.fixtures.find((x) => x.home === 'corinthians' || x.away === 'corinthians')!;
    f.home = 'corinthians'; f.away = 'palmeiras';
    zoeiraOnMatch(s, f, 'V');
    zoeiraOnMatch(s, f, 'D');
    expect(peekBond(s, p).z).toMatchObject({ w: 1, l: 1 });
    expect(peekBond(s, p).z.heat).toBeGreaterThan(0);
    expect(taunt(s, p.id, 'leve').ok).toBe(true);
    expect(taunt(s, p.id, 'leve').ok).toBe(false); // uma por dia
    const mine = s.people.find((x) => x.clubId === s.character.clubId)!;
    expect(taunt(s, mine.id, 'leve').ok).toBe(false); // do mesmo time
    // esquenta ao máximo e abusa: vira briga em algum momento
    let fight = false;
    for (let i = 0; i < 40 && !fight; i++) {
      s.now += DAY;
      peekBond(s, p);
      bondOf(s, p).z.heat = 90;
      bondOf(s, p).grudge = 0;
      const r = taunt(s, p.id, 'pesada');
      fight = r.msg.includes('estressou') || bondOf(s, p).grudge >= 20;
    }
    expect(fight).toBe(true);
    // pazes
    s.counters['pazes-' + p.id] = 0;
    bondOf(s, p).grudge = 60;
    let ok = false;
    for (let i = 0; i < 10 && !ok; i++) { s.counters['pazes-' + p.id] = 0; makeUp(s, p.id); ok = peekBond(s, p).grudge < 40; }
    expect(ok).toBe(true);
  });

  it('aposta com amigo de outro time vale para o próximo jogo e é cobrada no apito final', () => {
    const s = game();
    const p = rival(s);
    const bal = s.finance.balance;
    expect(betNext(s, p.id, 50).ok).toBe(true);
    expect(betNext(s, p.id, 50).ok).toBe(false);
    const key = Object.keys(s.counters).find((k) => k.startsWith(`aposta-${p.id}-`))!;
    expect(key).toBeTruthy();
    expect(s.finance.balance).toBe(bal);
    const f = s.league.fixtures.find((x) => key.endsWith(x.id))!;
    phoneOnMatch(s, f, 'V', 'tv');
    expect(s.finance.balance).toBe(bal + 50);
    expect(s.counters[key]).toBeUndefined();
  });

  it('viagem com a galera: aceitam por afinidade, a chegada soma amizade e pode gerar perrengue', () => {
    const s = game();
    const a = friend(s);
    a.affinity = 90; bondOf(s, a).depth = 60;
    const f = s.league.fixtures.find((x) => x.away === 'corinthians' && !x.played)!;
    const res = callCrew(s, f.id, [a.id]);
    expect(res.ok).toBe(true);
    const t0 = peekBond(s, a).trips;
    friendsOnArrive(s, [a.id], 'Santos', 'tk1');
    expect(peekBond(s, a).trips).toBe(t0 + 1);
    let ev = false;
    for (let i = 0; i < 20 && !ev; i++) { tripEvent(s, [a.id], 'Santos'); ev = s.pendingEvents.length > 0; }
    expect(ev).toBe(true);
    for (const e of s.pendingEvents) for (const o of e.options) {
      s.finance.balance = 5000;
      expect(resolveFriendEvent(s, o.action, e.data)).not.toBeNull();
    }
  });

  it('sumir esfria a amizade e a solidão pesa no humor; resposta rápida do chat resolve crise', () => {
    const s = game();
    const p = friend(s);
    p.affinity = 85;
    const b = bondOf(s, p);
    b.depth = 62;
    b.last = s.now - 40 * DAY;
    for (const x of s.people) x.lastContact = s.now - 40 * DAY;
    const h0 = s.needs.happiness;
    const d0 = b.depth;
    for (let i = 0; i < 20; i++) { s.now += DAY; friendsDaily(s); s.pendingEvents = []; }
    expect(peekBond(s, p).depth).toBeLessThan(d0);
    expect(s.needs.happiness).toBeLessThan(h0);
    expect(s.notifications.some((n) => n.title.includes('sumido'))).toBe(true);
    // crise respondida pelo botão do Resenha
    const c = openCrisis(s, p, 'desabafo');
    const chat = s.phone.chats.find((x) => x.id === c.chatId)!;
    const msg = chat.messages.find((m) => m.id === c.msgId)!;
    const res = chooseReply(s, chat.id, msg.id, msg.replies![1].action);
    expect(res.ok).toBe(true);
    expect(s.friends!.crises.find((x) => x.id === c.id)!.status).toBe('ajudou');
  });

  it('migra dívidas antigas do chat e simula um mês sem quebrar', () => {
    const s = game();
    const p = friend(s);
    s.counters[`divida-${p.id}`] = 120;
    delete s.friends;
    ensureFriends(s);
    expect(peekBond(s, p).iOwe).toBe(120);
    expect(s.counters[`divida-${p.id}`]).toBeUndefined();
    for (let i = 0; i < 60; i++) { advance(s, 24 * 60, false); s.pendingEvents = []; s.finance.balance = Math.max(s.finance.balance, 3000); }
    expect(s.friends!.log.length).toBeGreaterThanOrEqual(0);
  });
});
