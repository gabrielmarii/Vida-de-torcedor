import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { mk, DAY } from '../time';
import { publishPost } from '../phone';
import { adEstimate, ensureIncome, monetizeNow, incomeDaily } from '../income';
import {
  audience, audienceQuality, boostPrice, buyFollowers, cleanFakeFollowers, ensureBoost, expose, fakeTotal, followersDaily, realFollowers, strike,
} from '../followers';
import { ensureMemories } from '../memories';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'superior',
};

function game(seed = 12345): GameState {
  const s = createGame(input);
  s.pendingEvents = [];
  s.activity = null;
  s.now = mk(2027, 2, 9, 10);
  s.rng = seed;
  s.finance.balance = 20000;
  s.phone.followers = 300;
  return s;
}

describe('seguidores comprados', () => {
  it('save antigo sem boost é migrado', () => {
    const s = game();
    delete s.phone.boost;
    const b = ensureBoost(s);
    expect(b.fake).toEqual({ robo: 0, nacional: 0, premium: 0 });
    expect(fakeTotal(s)).toBe(0);
    expect(realFollowers(s)).toBe(300);
  });

  it('preço com desconto nos pacotes grandes', () => {
    expect(boostPrice('robo', 1000)).toBe(9);
    expect(boostPrice('premium', 1000)).toBe(119);
    expect(boostPrice('robo', 50000)).toBeLessThan(9 * 50);
  });

  it('compra cobra, infla o perfil e derruba a qualidade da audiência', () => {
    // procura uma semente em que o robô não é golpe
    let s = game();
    for (let seed = 1; seed < 50; seed++) {
      s = game(seed);
      buyFollowers(s, 'robo', 5000);
      if (s.phone.boost!.orders[0].status === 'entregue') break;
    }
    expect(s.phone.followers).toBe(5300);
    expect(s.phone.boost!.fake.robo).toBe(5000);
    expect(s.finance.balance).toBeCloseTo(20000 - boostPrice('robo', 5000));
    expect(s.finance.transactions[0].desc).toContain('ROBOFÃ EXPRESS');
    expect(audience(s)).toBe(300);
    expect(audienceQuality(s)).toBeLessThan(0.1);
    expect(s.phone.boost!.heat).toBeGreaterThan(30);
  });

  it('saldo insuficiente não compra', () => {
    const s = game();
    s.finance.balance = 5;
    const r = buyFollowers(s, 'premium', 10000);
    expect(r.ok).toBe(false);
    expect(s.phone.followers).toBe(300);
  });

  it('premium chega aos poucos e com menos suspeita', () => {
    const s = game();
    buyFollowers(s, 'premium', 5000);
    expect(s.phone.followers).toBe(300);
    for (let i = 0; i < 6; i++) {
      s.now += DAY;
      s.phone.boost!.heat = 0; // isola a entrega da detecção
      followersDaily(s);
    }
    const o = s.phone.boost!.orders[0];
    expect(o.status).toBe('entregue');
    expect(o.delivered).toBe(5000);
    expect(s.phone.boost!.fake.premium).toBeGreaterThan(4900); // alguns somem sozinhos
    expect(audience(s)).toBeGreaterThan(300 + 1500);
  });

  it('posts com seguidores comprados rendem bem menos curtidas por seguidor', () => {
    const a = game(7);
    const b = structuredClone(a);
    b.phone.followers += 10000;
    ensureBoost(b).fake.robo = 10000;
    publishPost(a, null, 'Vai Corinthians');
    publishPost(b, null, 'Vai Corinthians');
    const ra = a.phone.posts[0].likes / a.phone.followers;
    const rb = b.phone.posts[0].likes / b.phone.followers;
    expect(rb).toBeLessThan(ra / 5);
  });

  it('monetização não é afetada: anúncios contam todos os seguidores', () => {
    const s = game();
    const before = adEstimate(s);
    s.phone.followers += 20000;
    ensureBoost(s).fake.robo = 20000;
    expect(adEstimate(s)).toBeGreaterThan(before * 10);
    s.phone.followers = 1500;
    expect(monetizeNow(s).ok).toBe(true);
    strike(s); strike(s); strike(s);
    expect(ensureIncome(s).monetized).toBe(true);
  });

  it('punição escalonada: limpeza, limite de alcance e suspensão', () => {
    const s = game();
    s.phone.followers += 10000;
    ensureBoost(s).fake.robo = 10000;
    strike(s);
    expect(s.phone.boost!.fake.robo).toBeLessThan(2000);
    expect(s.phone.boost!.shadowbanUntil).toBeGreaterThan(s.now);
    strike(s);
    expect(s.phone.boost!.fake.robo).toBe(0);
    expect(s.league.news[0].personal).toBe(true);
    s.phone.followers += 3000;
    ensureBoost(s).fake.nacional = 3000;
    strike(s);
    expect(fakeTotal(s)).toBe(0);
    expect(publishPost(s, null, 'oi').ok).toBe(false);
    const r = buyFollowers(s, 'robo', 1000);
    expect(r.ok).toBe(false);
  });

  it('ser desmascarado: notícia, reputação, marcas, pessoas e memória (monetização intacta)', () => {
    const s = game();
    const inc = ensureIncome(s);
    s.phone.followers = 5000;
    ensureBoost(s).fake.robo = 4000;
    inc.monetized = true;
    inc.deals.push({ id: 'd1', brand: 'Marca X', pay: 900, expires: s.now + 5 * DAY, status: 'oferta' });
    inc.log.unshift({ t: s.now - 3 * DAY, source: 'redes', desc: 'Publi Marca Y', value: 1000 });
    const rep = s.fan.reputation;
    const bal = s.finance.balance;
    expose(s, 'fiscal');
    expect(s.league.news[0].title).toContain('seguidores comprados');
    expect(s.fan.reputation).toBeLessThan(rep);
    expect(inc.deals[0].status).toBe('perdida');
    expect(inc.monetized).toBe(true);
    expect(s.finance.balance).toBe(bal - 500);
    expect(ensureMemories(s).some((m) => m.category === 'redes')).toBe(true);
    // sem propostas de publi durante a suspensão das marcas
    s.now = mk(2027, 3, 8, 10);
    incomeDaily(s);
    expect(inc.deals.filter((d) => d.status === 'oferta').length).toBe(0);
  });

  it('faxina remove os falsos e reduz a suspeita', () => {
    const s = game();
    s.phone.followers += 3000;
    const b = ensureBoost(s);
    b.fake.robo = 2000;
    b.fake.nacional = 1000;
    b.heat = 60;
    expect(cleanFakeFollowers(s).ok).toBe(true);
    expect(b.fake.robo).toBe(0);
    expect(b.fake.nacional).toBe(150);
    expect(b.heat).toBe(25);
    expect(s.phone.followers).toBe(450);
  });
});
