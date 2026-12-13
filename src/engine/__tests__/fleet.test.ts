import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { mk } from '../time';
import { rentSpot as rent, buyUsedCar, ensureGarage, fleetSize, rentSpot, spotCapacity, spotsUsed, switchVehicle, usedListings, carEquity, forEachStored } from '../car';
import { carModel, CAR_MODELS } from '../../data/cars';
import { carDaily } from '../carUse';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Mariano', birth: mk(1996, 4, 10), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'superior',
};

function game() {
  const s = createGame(input);
  s.pendingEvents = []; s.activity = null;
  s.now = mk(2027, 3, 3, 10); s.lastProcessedDay = '2027-03-03';
  s.garage = undefined;
  s.finance.balance = 900000; s.finance.creditScore = 720; s.rng = 12345;
  return s;
}

const buy = (s: GameState, i: number, seller: 'loja' | 'particular' = 'loja') => {
  const l = usedListings(s).filter((x) => x.seller === seller)[i];
  return buyUsedCar(s, l.id, { kind: 'avista', down: 0, months: 0, pay: { type: 'saldo' }, tradeIn: false });
};

describe('frota: vários veículos', () => {
  it('compra um segundo veículo sem vender o primeiro', () => {
    const s = game();
    rent(s);
    expect(buy(s, 0).ok).toBe(true);
    const first = s.car!.plate;
    expect(buy(s, 1).ok).toBe(true);
    expect(fleetSize(s)).toBe(2);
    expect(s.garage!.stash![0].car.plate).toBe(first);
    expect(s.car!.plate).not.toBe(first);
  });

  it('respeita o limite de vagas e permite alugar mais', () => {
    const s = game();
    const cap = spotCapacity(s);
    const cars = usedListings(s).filter((l) => l.seller === 'loja' && carModel(l.modelId)!.segment !== 'moto');
    let n = 0;
    for (const l of cars) {
      const r = buyUsedCar(s, l.id, { kind: 'avista', down: 0, months: 0, pay: { type: 'saldo' }, tradeIn: false });
      if (!r.ok) { expect(r.msg).toMatch(/Sem vaga/); break; }
      n++;
    }
    expect(n).toBe(cap);
    expect(spotsUsed(s)).toBe(cap);
    expect(rentSpot(s).ok).toBe(true);
    expect(spotCapacity(s)).toBe(cap + 1);
  });

  it('troca de veículo e guarda o financiamento/seguro com cada um', () => {
    const s = game();
    rent(s);
    buy(s, 0);
    const g = ensureGarage(s);
    g.loan = { id: 'x', plate: s.car!.plate!, bank: 'B', principal: 1000, monthly: 100, months: 12, remaining: 12, rate: 0.02, nextDue: s.now + 86400000 * 9, late: 0 };
    buy(s, 1);
    expect(g.loan).toBeNull();
    expect(g.stash![0].loan?.remaining).toBe(12);
    const plateA = g.stash![0].car.plate;
    expect(switchVehicle(s, 0).ok).toBe(true);
    expect(s.car!.plate).toBe(plateA);
    expect(g.loan?.remaining).toBe(12);
    expect(carEquity(s)).toBeGreaterThan(0);
  });

  it('veículo parado continua pagando parcela nas rotinas diárias', () => {
    const s = game();
    rent(s);
    buy(s, 0);
    const g = ensureGarage(s);
    g.loan = { id: 'x', plate: s.car!.plate!, bank: 'B', principal: 1000, monthly: 100, months: 12, remaining: 12, rate: 0.02, nextDue: s.now - 1000, late: 0 };
    buy(s, 1);
    const act = s.car!.plate;
    carDaily(s);
    expect(s.car!.plate).toBe(act);
    expect(g.stash![0].loan!.remaining).toBe(11);
    forEachStored(s, () => {});
    expect(s.car!.plate).toBe(act);
  });

  it('catálogo tem mais variedade', () => {
    expect(CAR_MODELS.length).toBeGreaterThan(65);
    for (const seg of ['moto', 'classico', 'van', 'esportivo', 'picape', 'suv']) expect(CAR_MODELS.some((m) => m.segment === seg)).toBe(true);
    expect(CAR_MODELS.filter((m) => m.fuel === 'eletrico').length).toBeGreaterThanOrEqual(5);
  });
});
