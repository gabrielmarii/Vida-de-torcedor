import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { bookTransport } from '../actions';
import { advance } from '../sim';
import { resolveEvent } from '../events';
import { carTrip } from '../travel';
import { DAY, HOUR, MIN, mk, startOfDay } from '../time';
import { buyUsedCar, carEquity, carValue, ensureGarage, financeQuote, loanPayoff, orderNewCar, sellToStore, usedListings, tableValue } from '../car';
import {
  addFine, appealFine, buyInsurance, cnhPoints, cnhSuspended, driveBlock, finePrice, insuranceQuote, ipvaStatus, launchIpva, licenseCar, licensingBlockers, payFine, recycleCourse,
} from '../carCosts';
import { carCityAt, carDaily, chosenFuel, fuelPrice, refuelCar, serviceCar } from '../carUse';
import { carModel } from '../../data/cars';
import { netWorth } from '../finance';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Mariano', birth: mk(1996, 4, 10), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'superior',
};

function game(balance = 200000) {
  const s = createGame(input);
  s.pendingEvents = [];
  s.activity = null;
  s.now = mk(2027, 3, 3, 10);
  s.lastProcessedDay = '2027-03-03';
  s.finance.balance = balance;
  s.finance.creditScore = 720;
  s.rng = 12345;
  return s;
}

function giveUsed(s: GameState, seller: 'loja' | 'particular' = 'loja') {
  const l = usedListings(s).find((x) => x.seller === seller && carModel(x.modelId)!.segment !== 'moto')!;
  const r = buyUsedCar(s, l.id, { kind: 'avista', down: 0, months: 0, pay: { type: 'saldo' }, tradeIn: false });
  expect(r.ok).toBe(true);
  return l;
}

describe('garagem: compra e venda', () => {
  it('usado à vista: paga carro + transferência, ganha placa e garantia de loja', () => {
    const s = game();
    const bal = s.finance.balance;
    const l = giveUsed(s, 'loja');
    expect(s.car!.plate).toMatch(/^[A-Z]{3}\d[A-Z]\d{2}$/);
    expect(s.finance.balance).toBeCloseTo(bal - l.price - 400, 0);
    expect(s.car!.warrantyUntil).toBeGreaterThan(s.now);
    expect(usedListings(s).some((x) => x.id === l.id)).toBe(false);
    // usado já vem com IPVA e licenciamento do ano pagos
    expect(ipvaStatus(s)).toBe('pago');
  });

  it('tabela desvaloriza com idade e km', () => {
    const m = carModel('chevrolet-onix')!;
    const t = mk(2027, 1, 1);
    const novo = tableValue(m, t, 0, 100, 100, t);
    const umAno = tableValue(m, t, 12000, 97, 100, t + 365 * DAY);
    const cincoAnos = tableValue(m, t, 60000, 80, 100, t + 5 * 365 * DAY);
    expect(novo).toBe(m.price);
    expect(umAno).toBeLessThan(novo * 0.92);
    expect(cincoAnos).toBeLessThan(umAno * 0.8);
  });

  it('0 km financiado: banco avalia renda; entrega em dias, IPVA proporcional e parcelas debitadas', () => {
    const s = game(60000);
    s.job!.salary = 8000;
    const mdl = carModel('fiat-argo')!;
    expect(financeQuote(s, mdl.price, 1000, 48, false).ok).toBe(false); // entrada baixa
    const q = financeQuote(s, mdl.price, 30000, 48, false, 'Fiat');
    expect(q.ok).toBe(true);
    const r = orderNewCar(s, mdl.id, 'Prata', { kind: 'financiado', down: 30000, months: 48, pay: { type: 'saldo' }, tradeIn: false });
    expect(r.ok).toBe(true);
    expect(s.car).toBeNull();
    const g = ensureGarage(s);
    advance(s, 10 * 24 * 60, false);
    expect(s.car?.zeroKm).toBe(true);
    expect(g.order).toBeNull();
    expect(g.loan?.monthly).toBeCloseTo(q.monthly, 1);
    expect(s.finance.bills.some((b) => b.kind === 'carro' && b.name.includes('IPVA') && b.name.includes('proporcional'))).toBe(true);
    const left = g.loan!.remaining;
    s.finance.balance = 50000;
    advance(s, 35 * 24 * 60, false);
    expect(g.loan!.remaining).toBe(left - 1);
    expect(loanPayoff(s)).toBeGreaterThan(0);
    expect(carEquity(s)).toBeLessThan(carValue(s));
  });

  it('sem renda o financiamento é negado', () => {
    const s = game();
    s.job = null;
    s.finance.monthlyIncomeHistory = [];
    expect(financeQuote(s, 90000, 30000, 36, false).ok).toBe(false);
  });

  it('vender para a loja quita o financiamento e o patrimônio conta o carro', () => {
    const s = game();
    giveUsed(s);
    const nw = netWorth(s);
    expect(nw).toBeGreaterThan(s.finance.balance);
    const bal = s.finance.balance;
    const r = sellToStore(s);
    expect(r.ok).toBe(true);
    expect(s.car).toBeNull();
    expect(s.finance.balance).toBeGreaterThan(bal);
  });
});

describe('garagem: impostos, seguro e multas', () => {
  it('IPVA de janeiro em 3 parcelas e licenciamento travado por IPVA', () => {
    const s = game();
    giveUsed(s);
    launchIpva(s, 2028);
    const bills = s.finance.bills.filter((b) => b.name.includes('IPVA 2028'));
    expect(bills).toHaveLength(3);
    const total = bills.reduce((a, b) => a + b.amount, 0);
    expect(total).toBeGreaterThan(carValue(s, s.car, mk(2028, 1, 1)) * 0.039);
    s.now = mk(2028, 1, 25);
    expect(ipvaStatus(s, 2028)).toBe('atrasado');
    expect(licensingBlockers(s)).toContain('IPVA do ano em aberto');
    for (const b of bills) b.paid = true;
    expect(licenseCar(s).ok).toBe(true);
  });

  it('seguro: cotação muda com cobertura e gera 12 parcelas', () => {
    const s = game();
    giveUsed(s);
    const full = insuranceQuote(s, 'porto', 'completo')!;
    const theft = insuranceQuote(s, 'porto', 'roubo')!;
    expect(full.premium).toBeGreaterThan(theft.premium);
    expect(full.franquia).toBeGreaterThan(0);
    expect(buyInsurance(s, 'azul', 'completo', 'mensal').ok).toBe(true);
    expect(s.finance.bills.filter((b) => b.name.startsWith('Seguro Azul'))).toHaveLength(12);
  });

  it('multa chega depois, tem 40% off no app e pontos suspendem a CNH', () => {
    const s = game();
    giveUsed(s);
    const f = addFine(s, 'sinal', 'itapetininga');
    expect(f.status).toBe('a-caminho');
    s.now = f.notifiedAt + HOUR;
    carDaily(s);
    expect(f.status).toBe('aberta');
    expect(finePrice(s, f)).toBeCloseTo(293.47 * 0.6, 1);
    expect(payFine(s, f.id).ok).toBe(true);
    expect(cnhPoints(s).points).toBe(7);
    // mais 3 gravíssimas: passa do limite de 20 pontos
    for (let i = 0; i < 3; i++) addFine(s, 'celular', 'itapetininga');
    s.now += 30 * DAY;
    carDaily(s);
    expect(cnhSuspended(s)).toBe(true);
    expect(driveBlock(s)).toContain('suspensa');
    const t = carTrip(s, 'itapetininga', 'sao-paulo', s.now + DAY);
    expect(bookTransport(s, t.option, { passengers: 1, companions: [], seats: [], travelClass: '', baggage: '', pay: { type: 'saldo' } }).ok).toBe(false);
    expect(recycleCourse(s).ok).toBe(false); // ainda suspensa
    s.now += 200 * DAY;
    expect(recycleCourse(s).ok).toBe(true);
    expect(driveBlock(s)).toBeNull();
  });

  it('recurso perde o desconto de 40%', () => {
    const s = game();
    giveUsed(s);
    const f = addFine(s, 'estacionar', 'itapetininga');
    s.now = f.notifiedAt + HOUR;
    carDaily(s);
    expect(appealFine(s, f.id).ok).toBe(true);
    s.now = f.appealUntil! + HOUR;
    carDaily(s);
    expect(['cancelada', 'aberta']).toContain(f.status);
    if (f.status === 'aberta') expect(finePrice(s, f)).toBeCloseTo(130.16 * 0.8, 1);
  });
});

describe('garagem: uso e viagens', () => {
  it('viagem com o carro próprio: cobra só pedágio, abastece na estrada e o carro muda de cidade', () => {
    const s = game();
    s.job = null;
    giveUsed(s);
    s.car!.fuel = 5;
    const day = startOfDay(s.now) + 2 * DAY;
    const t = carTrip(s, 'itapetininga', 'rio', day + 7 * HOUR, undefined, []);
    const bal = s.finance.balance;
    const r = bookTransport(s, t.option, { passengers: 1, companions: [], seats: [], travelClass: '', baggage: '', pay: { type: 'saldo' } });
    expect(r.ok).toBe(true);
    expect(bal - s.finance.balance).toBeCloseTo(t.tolls, 0);
    expect(carCityAt(s, t.option.arrive + HOUR)).toBe('rio');
    // de volta do Rio antes de ir: o carro ainda estará no Rio
    const t2 = carTrip(s, 'itapetininga', 'sao-paulo', t.option.arrive + DAY);
    expect(bookTransport(s, t2.option, { passengers: 1, companions: [], seats: [], travelClass: '', baggage: '', pay: { type: 'saldo' } }).ok).toBe(false);
    const km0 = s.car!.km;
    advance(s, (t.option.depart - s.now) / MIN + 18 * 60, false);
    const b = s.bookings.find((x) => x.option.id === t.option.id)!;
    expect(b.status).toBe('concluida');
    expect(s.car!.km).toBeGreaterThan(km0 + t.km - 1);
    expect(ensureGarage(s).cityId).toBe('rio');
    expect(s.finance.transactions.some((x) => x.desc.startsWith('Posto'))).toBe(true);
  });

  it('posto: regra dos 70% escolhe o combustível e só abastece onde o carro está', () => {
    const s = game();
    giveUsed(s);
    const k = chosenFuel(s, 'itapetininga');
    const eta = fuelPrice('itapetininga', 'etanol', s.now);
    const gas = fuelPrice('itapetininga', 'gasolina', s.now);
    expect(k).toBe(eta <= gas * 0.7 ? 'etanol' : 'gasolina');
    s.car!.fuel = 2;
    expect(refuelCar(s, null).ok).toBe(true);
    expect(s.car!.fuel).toBe(s.car!.tank);
    ensureGarage(s).cityId = 'rio';
    expect(refuelCar(s, 10).ok).toBe(false);
  });

  it('ir ao trabalho de carro gasta combustível e roda km', () => {
    const s = game();
    giveUsed(s);
    s.car!.fuel = s.car!.tank;
    const fuel = s.car!.fuel;
    const km = s.car!.km;
    advance(s, 7 * 24 * 60, false);
    expect(s.car!.km).toBeGreaterThan(km);
    expect(s.car!.fuel).toBeLessThan(fuel);
  });

  it('revisão restaura o estado; batida sem seguro dá opções', () => {
    const s = game();
    giveUsed(s);
    s.car!.condition = 40;
    expect(serviceCar(s, 'revisao', 'oficina').ok).toBe(true);
    expect(s.car!.condition).toBeGreaterThan(55);
    s.activity = null;
    s.pendingEvents.push({ id: 'e1', t: s.now, title: 'x', body: '', emoji: '', options: [], data: { damage: 3000, third: 2000 } });
    const msg = resolveEvent(s, 'e1', 'carro:batida:deixar', () => {});
    expect(msg).toContain('amassado');
    expect(s.finance.bills.some((b) => b.name.includes('outro carro'))).toBe(true);
  });

  it('saves antigos: carro genérico vira modelo real com placa', () => {
    const s = game();
    s.car = { modelId: 'popular', name: 'Hatch 1.0 seminovo (2021)', kmPerL: 13.5, condition: 85, km: 0, fuel: 20, tank: 47, boughtAt: s.now - 100 * DAY };
    s.garage = undefined;
    ensureGarage(s);
    expect(s.car.modelId).toBe('hyundai-hb20');
    expect(s.car.plate).toBeTruthy();
    expect(carValue(s)).toBeGreaterThan(30000);
  });
});
