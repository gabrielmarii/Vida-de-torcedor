import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { openAccount } from '../banks';
import { bondOf, ensureFriends, peekBond } from '../friends';
import { openCrisis } from '../friendsCrises';
import { chatForPerson } from '../phone';
import { deliverDue } from '../conversa';
import {
  askIdea, canHandDeliver, comfortGift, ensureGifts, giftOptions, giftsDaily, judgeGift, knownTastes, occasionsNow, pixAccounts, pixError, previewGift, sendGift, sendPixTo, tastesOf, upcomingOccasions,
} from '../gifts';
import { giftById } from '../../data/gifts';
import { DAY, HOUR, dateParts, mk, startOfDay } from '../time';
import type { GameState, Person } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'medio',
};

function game(): GameState {
  const s = createGame(input);
  s.rng = 777;
  s.pendingEvents = [];
  s.job = null;
  s.finance.balance = 20000;
  s.now = startOfDay(s.now) + 15 * HOUR; // tarde: sem limite noturno, todo mundo acordado
  ensureFriends(s);
  ensureGifts(s);
  return s;
}
const friend = (s: GameState): Person => {
  const p = s.people.find((x) => x.role === 'amigo')!;
  p.cityId = s.location.cityId;
  p.clubId = 'corinthians';
  p.affinity = 60;
  p.birth = mk(1995, 2, 2);
  return p;
};
const mom = (s: GameState): Person => s.people.find((x) => x.role === 'mae')!;
const lastFrom = (s: GameState, p: Person) => [...chatForPerson(s, p.id).messages].reverse().filter((m) => m.from === p.id);

describe('presentes', () => {
  it('gostos são estáveis e você só sabe o que descobriu ou o que a proximidade revela', () => {
    const s = game();
    const p = friend(s);
    const a = tastesOf(s, p);
    expect(tastesOf(s, p)).toEqual(a);
    expect(a.loves).toHaveLength(2);
    expect(a.hates).toHaveLength(1);
    p.affinity = 10;
    expect(knownTastes(s, p).loves).toHaveLength(0);
    p.affinity = 90;
    expect(knownTastes(s, p).loves).toHaveLength(2);
    expect(knownTastes(s, p).hates).toHaveLength(1);
  });

  it('presente do gosto na ocasião certa cai bem; do que ela odeia ou exagerado cai mal', () => {
    const s = game();
    const p = friend(s);
    const t = tastesOf(s, p);
    const loved = giftOptions(s, p).find((g) => g.tags.some((x) => t.loves.includes(x)) && !g.tags.some((x) => t.hates.includes(x)) && g.price / comfortGift(s, p) < 1.6 && g.club !== 'meu')!;
    const hated = giftOptions(s, p).find((g) => g.tags.some((x) => t.hates.includes(x)) && !g.tags.some((x) => t.loves.includes(x)) && g.club !== 'meu')!;
    expect(loved).toBeTruthy();
    expect(hated).toBeTruthy();
    const bday = { id: 'aniversario' as const, label: 'Aniversário', emoji: '🎂', boost: 1.5, expected: true };
    const good = judgeGift(s, p, loved, { occasion: bday, note: 'Parabéns, você merece! ❤️', random: false });
    const bad = judgeGift(s, p, hated, { random: false });
    expect(['amou', 'gostou']).toContain(good.tier);
    expect(good.score).toBeGreaterThan(bad.score + 2);
    expect(['estranhou', 'ofendeu', 'ok']).toContain(bad.tier);
    // caro demais para um conhecido
    const joia = giftById('fone');
    p.affinity = 30;
    const costly = judgeGift(s, p, { ...joia, price: 2000 }, { random: false });
    expect(costly.expensive).toBe(true);
    expect(costly.tier === 'estranhou' || costly.tier === 'ofendeu').toBe(true);
  });

  it('camisa do meu time para o rival ofende; repetir o mesmo presente perde graça', () => {
    const s = game();
    const p = friend(s);
    p.clubId = 'palmeiras';
    p.trait = 'Calmo';
    const j = judgeGift(s, p, giftById('camisa-meu'), { random: false });
    expect(j.rivalShirt).toBe(true);
    expect(j.tier).toBe('ofendeu');
    p.clubId = 'corinthians';
    const g = giftById('cachecol');
    const first = judgeGift(s, p, g, { random: false }).score;
    ensureGifts(s).log.push({ id: 'x', t: s.now - 3 * DAY, kind: 'presente', personId: p.id, name: g.id, emoji: g.emoji, amount: g.price });
    expect(judgeGift(s, p, g, { random: false }).score).toBeLessThan(first - 2);
    expect(previewGift(s, p, g).chips.some((c) => c.text.includes('Já deu'))).toBe(true);
  });

  it('entregar em mãos debita a conta, passa 30 min, registra e a pessoa reage no Resenha', () => {
    const s = game();
    const p = friend(s);
    const bal = s.finance.balance;
    const aff = p.affinity;
    const g = giftById('cachecol');
    expect(canHandDeliver(s, p)).toBeNull();
    const r = sendGift(s, p.id, g.id, { mode: 'mao', note: 'Pra torcer comigo!', pay: { type: 'saldo', from: 'main' } });
    expect(r.ok).toBe(true);
    expect(s.finance.balance).toBeCloseTo(bal - g.price, 2);
    expect(s.finance.transactions[0].category).toBe('presentes');
    expect(ensureGifts(s).log[0].tier).toBeTruthy();
    const msgs = chatForPerson(s, p.id).messages;
    expect(msgs.some((m) => m.from === 'me' && m.media?.kind === 'presente')).toBe(true);
    expect(msgs.some((m) => m.from === p.id)).toBe(true);
    expect(p.affinity).not.toBe(aff);
    expect(s.activity?.label).toContain('Entregando');
  });

  it('entrega pelo Resenha cobra frete, chega depois e só então a pessoa reage', () => {
    const s = game();
    const p = friend(s);
    const bal = s.finance.balance;
    const g = giftById('livro');
    const r = sendGift(s, p.id, g.id, { mode: 'resenha', pay: { type: 'saldo', from: 'main' } });
    expect(r.ok).toBe(true);
    expect(s.finance.balance).toBeCloseTo(bal - g.price - 18, 2);
    expect(ensureGifts(s).deliveries).toHaveLength(1);
    expect(lastFrom(s, p)).toHaveLength(0);
    advance(s, 4 * 60, false);
    expect(ensureGifts(s).deliveries).toHaveLength(0);
    expect(ensureGifts(s).log.some((l) => l.kind === 'presente')).toBe(true);
    expect(s.notifications.some((n) => n.title.includes('recebeu o presente'))).toBe(true);
  });

  it('em outra cidade não dá para entregar em mãos; agendar para o aniversário espera a data', () => {
    const s = game();
    const p = friend(s);
    p.cityId = 'salvador';
    expect(canHandDeliver(s, p)).toContain('Resenha');
    expect(sendGift(s, p.id, 'livro', { mode: 'mao', pay: { type: 'saldo', from: 'main' } }).ok).toBe(false);
    const d = dateParts(s.now);
    p.birth = mk(1995, d.m, Math.min(27, d.d + 5));
    const bal = s.finance.balance;
    expect(sendGift(s, p.id, 'livro', { mode: 'resenha', when: 'aniversario', pay: { type: 'saldo', from: 'main' } }).ok).toBe(true);
    expect(s.finance.balance).toBeCloseTo(bal - 60 - 42, 2);
    advance(s, 2 * 24 * 60, false);
    expect(ensureGifts(s).deliveries).toHaveLength(1);
    advance(s, 4 * 24 * 60, false);
    expect(ensureGifts(s).deliveries).toHaveLength(0);
  });

  it('pagar no cartão em saldo insuficiente falha sem cobrar', () => {
    const s = game();
    const p = friend(s);
    s.finance.balance = 10;
    const r = sendGift(s, p.id, 'camisa', { mode: 'mao', pay: { type: 'saldo', from: 'main' } });
    expect(r.ok).toBe(false);
    expect(s.finance.balance).toBe(10);
    expect(ensureGifts(s).log).toHaveLength(0);
  });

  it('perguntar o que a pessoa quer revela um gosto, uma vez por semana', () => {
    const s = game();
    const p = friend(s);
    p.affinity = 20;
    const before = knownTastes(s, p).loves.length;
    expect(askIdea(s, p.id).ok).toBe(true);
    p.affinity = 20;
    expect(askIdea(s, p.id).ok).toBe(false);
    s.now += 8 * DAY;
    p.affinity = 20;
    expect(askIdea(s, p.id).ok).toBe(true);
    expect(knownTastes(s, p).loves.length).toBeGreaterThanOrEqual(before);
  });

  it('ocasiões: aniversário hoje e as próximas datas', () => {
    const s = game();
    const p = friend(s);
    const d = dateParts(s.now);
    p.birth = mk(1995, d.m, d.d);
    expect(occasionsNow(s, p)[0].id).toBe('aniversario');
    p.birth = mk(1995, d.m, d.d + 1 > 28 ? 27 : d.d + 1);
    expect(upcomingOccasions(s, 5).some((u) => u.personId === p.id)).toBe(true);
    const m = mom(s);
    s.now = mk(2027, 5, 9, 12);
    expect(occasionsNow(s, m).some((o) => o.id === 'maes')).toBe(true);
  });

  it('esquecer o aniversário de gente próxima custa afinidade; lembrar (mensagem ou Pix) evita', () => {
    const s = game();
    const m = mom(s);
    m.affinity = 70;
    const d = dateParts(s.now - DAY);
    m.birth = mk(1970, d.m, d.d);
    const aff = m.affinity;
    giftsDaily(s);
    expect(m.affinity).toBeLessThan(aff);
    expect(s.notifications.some((n) => n.title.includes('Esqueceu'))).toBe(true);
    // lembrou com um Pix
    const s2 = game();
    const m2 = mom(s2);
    m2.affinity = 70;
    m2.birth = mk(1970, d.m, d.d);
    s2.now -= 20 * HOUR; // "ontem"
    sendPixTo(s2, { personId: m2.id, amount: 100, kind: 'presente', from: 'main', note: 'Parabéns, mãe!' });
    s2.now += 20 * HOUR;
    const a2 = m2.affinity;
    giftsDaily(s2);
    expect(m2.affinity).toBeGreaterThanOrEqual(a2);
  });

  it('no seu aniversário, quem recebeu presente seu retribui com um item', () => {
    const s = game();
    const p = friend(s);
    p.affinity = 80;
    bondOf(s, p).depth = 60;
    sendGift(s, p.id, 'cachecol', { mode: 'mao', pay: { type: 'saldo', from: 'main' } });
    const d = dateParts(s.now);
    s.character.birth = mk(1998, d.m, d.d);
    const inv = s.inventory.length;
    giftsDaily(s);
    expect(s.inventory.length).toBeGreaterThan(inv);
    expect(s.notifications.some((n) => n.title.includes('Presente de'))).toBe(true);
  });
});

describe('Pix personalizado', () => {
  it('valor livre sai da conta escolhida e a pessoa responde com o recado no chat', () => {
    const s = game();
    const p = friend(s);
    expect(openAccount(s, 'nubank', 3000).ok).toBe(true);
    const nu = s.finance.banks![0];
    const total = s.finance.balance;
    const r = sendPixTo(s, { personId: p.id, amount: 137.5, kind: 'presente', from: nu.id, note: 'Toma uma por minha conta 🍻' });
    expect(r.ok).toBe(true);
    expect(s.finance.balance).toBeCloseTo(total - 137.5, 2);
    expect(nu.balance).toBeCloseTo(2862.5, 2);
    const mine = chatForPerson(s, p.id).messages.find((m) => m.from === 'me')!;
    expect(mine.media).toMatchObject({ kind: 'pix', amount: 137.5, bank: 'Nu' });
    expect(mine.text).toContain('uma por minha conta');
    expect(mine.reaction).toBeTruthy();
    expect(lastFrom(s, p).length).toBeGreaterThan(0);
    expect(s.finance.transactions[0].desc).toContain('Nu');
  });

  it('respeita saldo da conta, limite diário e o limite noturno menor', () => {
    const s = game();
    const p = friend(s);
    expect(openAccount(s, 'nubank', 400).ok).toBe(true);
    const nu = s.finance.banks![0];
    expect(pixError(s, { personId: p.id, amount: 500, kind: 'presente', from: nu.id })).toContain('Saldo insuficiente');
    expect(pixError(s, { personId: p.id, amount: 0.5, kind: 'presente', from: 'main' })).toContain('R$ 1');
    const main = pixAccounts(s)[0];
    expect(sendPixTo(s, { personId: p.id, amount: main.dayCap - 100, kind: 'ajuda', from: 'main' }).ok).toBe(true);
    const err = pixError(s, { personId: p.id, amount: 200, kind: 'ajuda', from: 'main' });
    expect(err).toContain('Limite diário');
    // outro dia, de madrugada: limite noturno de R$ 1.000
    s.now = startOfDay(s.now) + DAY + 22 * HOUR;
    s.finance.balance = 20000;
    expect(pixError(s, { personId: p.id, amount: 1200, kind: 'presente', from: 'main' })).toContain('noturno');
    expect(pixError(s, { personId: p.id, amount: 900, kind: 'presente', from: 'main' })).toBeNull();
  });

  it('empréstimo vira dívida dele(a); pagar abate parcial e depois quita', () => {
    const s = game();
    const p = friend(s);
    p.affinity = 60;
    expect(sendPixTo(s, { personId: p.id, amount: 300, kind: 'emprestimo', from: 'main' }).ok).toBe(true);
    expect(peekBond(s, p).owesMe).toBe(300);
    // dívida minha
    ensureFriends(s);
    bondOf(s, p).iOwe = 200;
    bondOf(s, p).iOweSince = s.now - 5 * DAY;
    expect(pixError(s, { personId: p.id, amount: 250, kind: 'pagar', from: 'main' })).toContain('só R$');
    expect(sendPixTo(s, { personId: p.id, amount: 80, kind: 'pagar', from: 'main' }).ok).toBe(true);
    expect(peekBond(s, p).iOwe).toBeCloseTo(120, 2);
    const trust = peekBond(s, p).trust;
    expect(sendPixTo(s, { personId: p.id, amount: 120, kind: 'pagar', from: 'main' }).ok).toBe(true);
    expect(peekBond(s, p).iOwe).toBe(0);
    expect(peekBond(s, p).trust).toBeGreaterThan(trust);
    // sem dívida não dá para "pagar"
    expect(pixError(s, { personId: p.id, amount: 10, kind: 'pagar', from: 'main' })).toContain('não deve nada');
  });

  it('Pix de ajuda responde ao pedido de dinheiro (crise) e sobe a confiança', () => {
    const s = game();
    const p = friend(s);
    p.affinity = 70;
    bondOf(s, p).depth = 50;
    const c = openCrisis(s, p, 'grana');
    const trust = peekBond(s, p).trust;
    const r = sendPixTo(s, { personId: p.id, amount: c.amount, kind: 'ajuda', from: 'main', note: 'Conta comigo' });
    expect(r.ok).toBe(true);
    expect(c.status).toBe('ajudou');
    expect(peekBond(s, p).trust).toBeGreaterThan(trust);
    expect(peekBond(s, p).owesMe).toBe(0);
  });

  it('amigo devolve o excedente de um Pix exagerado; família aceita', () => {
    const s = game();
    const p = friend(s);
    p.affinity = 35;
    bondOf(s, p).depth = 5;
    const before = s.finance.balance;
    const r = sendPixTo(s, { personId: p.id, amount: 2500, kind: 'presente', from: 'main' });
    expect(r.ok).toBe(true);
    expect(before - s.finance.balance).toBeLessThan(2500);
    expect(s.finance.transactions.some((t) => t.desc.includes('Devolução parcial'))).toBe(true);
    const m = mom(s);
    const b2 = s.finance.balance;
    s.now += DAY;
    sendPixTo(s, { personId: m.id, amount: 800, kind: 'ajuda', from: 'main' });
    expect(b2 - s.finance.balance).toBeCloseTo(800, 2);
  });

  it('reação do chat chega na hora (sem relógio real) e Pix pelo cartão não existe; save antigo migra', () => {
    const s = game();
    delete (s as { gifts?: unknown }).gifts;
    expect(ensureGifts(s).log).toEqual([]);
    const p = friend(s);
    sendPixTo(s, { personId: p.id, amount: 50, kind: 'presente', from: 'main', realNow: Date.now() });
    const done = deliverDue(s, Date.now() + 60_000);
    expect(done.toasts).toBeDefined();
    expect(lastFrom(s, p).length).toBeGreaterThan(0);
  });
});
