import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { bookStay, bookTransport } from '../actions';
import { searchFlights, searchBuses } from '../travel';
import { searchHouses, searchStays } from '../lodging';
import { DAY, HOUR, mk, startOfDay } from '../time';
import { joinSocio, stayOff } from '../socio';
import { clubById } from '../../data/clubs';
import { airportInfo, accessOptions, busStationInfo, allAirportCodes } from '../../data/terminals';
import { LOYALTY_PROGRAMS } from '../../data/loyalty';
import { CITIES } from '../../data/cities';
import { AIRLINES } from '../../data/companies';
import {
  addSplit, awardQuote, bagOnArrive, buyMiles, connectionInfo, createPlan, ensureVoyage, joinProgram, loyaltyOnArrive, passportStats, planProgress, processPlans,
  rateStadium, resolveBagEvent, settlePlan, stadiumRanking, tierIndex, voyageDaily, voyageOnStadium, accountOf,
} from '../voyage';
import type { GameState, TravelBooking } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'palmeiras', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

function fresh() {
  const s = createGame(input);
  s.pendingEvents = [];
  s.league.fixtures = s.league.fixtures.filter(() => false);
  s.finance.balance = 200_000;
  s.rng = 12345;
  return s;
}

const flightFor = (s: GameState, airline: string, from = 'sao-paulo', to = 'rio', day = 5) => {
  const date = startOfDay(s.now) + day * DAY;
  return searchFlights(from, to, date, s.now).find((o) => o.company === airline)!;
};

describe('milhas e fidelidade', () => {
  it('há um programa para cada companhia aérea', () => {
    for (const a of AIRLINES) expect(LOYALTY_PROGRAMS.some((p) => p.airlines.includes(a.id)), a.id).toBe(true);
  });

  it('voar credita milhas, conta trechos e cadastra no programa', () => {
    const s = fresh();
    const o = flightFor(s, 'LATAM Airlines');
    expect(bookTransport(s, o, { passengers: 1, companions: [], seats: [1], travelClass: 'Econômica', baggage: 'mochila', pay: { type: 'saldo' } }).ok).toBe(true);
    s.location.cityId = 'sao-paulo';
    s.bookings.forEach((b) => { b.checkedIn = true; });
    advance(s, 5 * 24 * 60 + 12 * 60, false);
    const acc = accountOf(s, 'latam-pass');
    expect(acc).toBeTruthy();
    expect(acc!.segments).toBeGreaterThanOrEqual(1);
    expect(acc!.miles).toBeGreaterThan(500);
    expect(s.bookings[0].milesEarned).toBeGreaterThan(0);
  });

  it('emite passagem com milhas pagando só as taxas; sem saldo, recusa', () => {
    const s = fresh();
    const o = flightFor(s, 'GOL Linhas Aéreas');
    const q = awardQuote(s, o, 1, o.price)!;
    expect(q.enough).toBe(false);
    const base = { passengers: 1, companions: [], seats: [100], travelClass: 'Econômica', baggage: 'mochila', pay: { type: 'saldo' as const }, useMiles: true };
    expect(bookTransport(s, o, base).ok).toBe(false);
    expect(buyMiles(s, 'smiles', 100_000, { type: 'saldo' }).ok).toBe(true);
    const bal = s.finance.balance;
    const before = accountOf(s, 'smiles')!.miles;
    const r = bookTransport(s, o, base);
    expect(r.ok, r.msg).toBe(true);
    expect(before - accountOf(s, 'smiles')!.miles).toBe(q.miles);
    expect(bal - s.finance.balance).toBe(Math.round(q.tax));
    expect(s.bookings[0].paidMiles).toBe(q.miles);
  });

  it('categoria sobe com trechos e dá mala grátis (Platinum)', () => {
    const s = fresh();
    joinProgram(s, 'latam-pass');
    const acc = accountOf(s, 'latam-pass')!;
    acc.segments = 16;
    const p = LOYALTY_PROGRAMS.find((x) => x.id === 'latam-pass')!;
    expect(tierIndex(p, acc)).toBe(2);
    const o = flightFor(s, 'LATAM Airlines');
    const bal = s.finance.balance;
    bookTransport(s, o, { passengers: 1, companions: [], seats: [100], travelClass: 'Econômica', baggage: 'mala23', pay: { type: 'saldo' } });
    expect(bal - s.finance.balance).toBe(o.price);
  });

  it('viação dá voucher a cada 8 viagens', () => {
    const s = fresh();
    const date = startOfDay(s.now) + 5 * DAY;
    const bus = searchBuses('sao-paulo', 'rio', date, s.now)[0];
    const make = (): TravelBooking => ({ id: 'x' + Math.random(), option: bus, passengers: 1, companions: [], seats: [1], category: bus.category, baggage: '', price: 100, boughtAt: s.now, status: 'concluida', checkedIn: false, delayMin: 0, incidents: [], actualDepart: bus.depart, actualArrive: bus.arrive });
    for (let i = 0; i < 8; i++) loyaltyOnArrive(s, make());
    expect(Object.values(ensureVoyage(s).bus)[0].vouchers).toBe(1);
  });
});

describe('conexões e bagagem', () => {
  it('conexão curta tem risco maior que a folgada', () => {
    const s = fresh();
    const date = startOfDay(s.now) + 5 * DAY;
    const withConn = [] as ReturnType<typeof connectionInfo>[];
    for (let d = 0; d < 6; d++) for (const o of searchFlights('itapetininga', 'manaus', date + d * DAY, s.now)) withConn.push(connectionInfo(o));
    const infos = withConn.filter(Boolean);
    expect(infos.length).toBeGreaterThan(0);
    for (const i of infos) {
      expect(i!.missChance).toBeLessThanOrEqual(i!.layoverMin < 60 ? 0.2 : i!.layoverMin < 80 ? 0.06 : 0.01);
    }
  });

  it('mala extraviada: evento, compra de emergência e entrega com reembolso; só mala despachada tem risco', () => {
    const s = fresh();
    const o = flightFor(s, 'LATAM Airlines');
    const mk = (baggage: string): TravelBooking => ({ id: 'b' + baggage, option: { ...o, legs: [o.legs[0], o.legs[0]] }, passengers: 1, companions: [], seats: [1], category: 'Econômica', baggage, price: 300, boughtAt: s.now, status: 'concluida', checkedIn: true, delayMin: 0, incidents: ['Perda de conexão em GRU'], actualDepart: o.depart, actualArrive: o.arrive });
    for (let i = 0; i < 200; i++) bagOnArrive(s, mk('mochila'));
    expect(ensureVoyage(s).bags.length).toBe(0);
    for (let i = 0; i < 600 && !ensureVoyage(s).bags.some((c) => c.kind === 'extraviada'); i++) bagOnArrive(s, mk('mala23'));
    const claim = ensureVoyage(s).bags.find((c) => c.kind === 'extraviada')!;
    expect(claim).toBeTruthy();
    expect(s.pendingEvents.length).toBeGreaterThan(0);
    const bal = s.finance.balance;
    expect(resolveBagEvent(s, 'mala:emergencia', { claimId: claim.id })).toMatch(/notas/);
    expect(bal - s.finance.balance).toBe(220);
    s.now = claim.readyAt + 1;
    s.rng = 7;
    for (let i = 0; i < 4 && claim.status === 'aberta'; i++) { claim.readyAt = s.now - 1; voyageDaily(s); }
    expect(['entregue', 'perdida']).toContain(claim.status);
    claim.readyAt = s.now - 1;
    voyageDaily(s);
    expect(s.finance.balance).toBeGreaterThan(bal - 220);
  });
});

describe('terminais', () => {
  it('todo aeroporto e rodoviária do jogo tem ficha e opções de acesso', () => {
    for (const code of allAirportCodes()) {
      const t = airportInfo(code);
      expect(t.name).toBeTruthy();
      expect(accessOptions(t, 40).length).toBeGreaterThanOrEqual(2);
    }
    for (const c of CITIES) expect(busStationInfo(c.id).name).toBeTruthy();
  });

  it('acesso escolhido é cobrado na saída e fica no cartão de embarque', () => {
    const s = fresh();
    s.location.cityId = 'sao-paulo';
    const o = flightFor(s, 'LATAM Airlines');
    const r = bookTransport(s, o, { passengers: 1, companions: [], seats: [1], travelClass: 'Econômica', baggage: 'mochila', pay: { type: 'saldo' }, accessFrom: 'taxi', accessTo: 'app' });
    expect(r.ok).toBe(true);
    expect(s.bookings[0].accessFrom).toBe('taxi');
    const bal = s.finance.balance;
    advance(s, 5 * 24 * 60 + 30, false);
    expect(s.finance.balance).toBeLessThan(bal);
  });
});

describe('passaporte e ranking de estádios', () => {
  it('chegar em outra cidade carimba o passaporte', () => {
    const s = fresh();
    s.location.cityId = 'sao-paulo';
    const o = flightFor(s, 'GOL Linhas Aéreas');
    bookTransport(s, o, { passengers: 1, companions: [], seats: [1], travelClass: 'Econômica', baggage: 'mochila', pay: { type: 'saldo' } });
    s.bookings.forEach((b) => { b.checkedIn = true; });
    advance(s, 5 * 24 * 60 + 14 * 60, false);
    expect(ensureVoyage(s).cities['rio']?.visits).toBe(1);
    expect(passportStats(s).flights).toBe(1);
  });

  it('ranking ordena pela nota e permite avaliar', () => {
    const s = fresh();
    const g = (home: string) => ({ home, hg: 2, ag: 0 });
    voyageOnStadium(s, g('palmeiras'), 'V');
    voyageOnStadium(s, g('flamengo'), 'D');
    voyageOnStadium(s, g('palmeiras'), 'V');
    const v = ensureVoyage(s);
    expect(v.stadiums['Allianz Parque'].visits).toBe(2);
    expect(v.stadiums['Maracanã'].l).toBe(1);
    expect(stadiumRanking(s)[0].stadium).toBe('Allianz Parque');
    expect(rateStadium(s, 'Maracanã', 5).ok).toBe(true);
    expect(stadiumRanking(s)[0].stadium).toBe('Maracanã');
    expect(rateStadium(s, 'Estádio Inventado', 4).ok).toBe(false);
  });

  it('save antigo (sem voyage) é migrado com cidades e estádios do histórico', () => {
    const s = fresh();
    s.fan.stadiums = ['Maracanã'];
    delete (s as { voyage?: unknown }).voyage;
    const v = ensureVoyage(s);
    expect(v.stadiums['Maracanã']).toBeTruthy();
  });
});

describe('casas para grupos, rachas e planos', () => {
  it('casa cabe o grupo; hotel some quando são mais de 4 pessoas', () => {
    const s = fresh();
    const inn = startOfDay(s.now) + 5 * DAY;
    const houses = searchHouses('rio', inn, inn + 2 * DAY, 10);
    expect(houses.length).toBeGreaterThan(0);
    for (const h of houses) { expect(h.kind).toBe('casa'); expect(h.capacity!).toBeGreaterThanOrEqual(10); }
    expect(searchStays('rio', inn, inn + 2 * DAY, 10, 'hotel').every((x) => x.kind === 'casa')).toBe(true);
    expect(searchStays('rio', inn, inn + 2 * DAY, 2, 'hotel').every((x) => x.kind === 'hotel')).toBe(true);
  });

  it('reservar casa com racha: amigos pagam por Pix depois (ou dão calote)', () => {
    const s = fresh();
    const friends = s.people.filter((p) => p.role === 'amigo').slice(0, 3);
    expect(friends.length).toBeGreaterThan(0);
    friends.forEach((f) => { f.affinity = 95; });
    const inn = startOfDay(s.now) + 5 * DAY;
    const house = searchHouses('rio', inn, inn + 2 * DAY, 4)[0];
    const bal = s.finance.balance;
    const r = bookStay(s, house, { type: 'saldo' }, friends.map((f) => f.id));
    expect(r.ok, r.msg).toBe(true);
    expect(bal - s.finance.balance).toBe(house.total);
    expect(ensureVoyage(s).splits.length).toBe(friends.length);
    for (let i = 0; i < 12; i++) { s.now += DAY; voyageDaily(s); }
    const paid = ensureVoyage(s).splits.filter((d) => d.status === 'pago').length;
    const lost = ensureVoyage(s).splits.filter((d) => d.status === 'calote').length;
    expect(paid + lost).toBe(friends.length);
    expect(paid).toBeGreaterThan(0);
  });

  it('plano de viagem: convidados respondem, divide no Pix e conclui com memória', () => {
    const s = fresh();
    const friends = s.people.filter((p) => p.role === 'amigo').slice(0, 3);
    friends.forEach((f) => { f.affinity = 100; });
    const start = startOfDay(s.now) + 6 * DAY + 8 * HOUR;
    const end = start + 2 * DAY;
    expect(createPlan(s, { title: 'Rio', cityId: 'rio', start: s.now - 1, end, personIds: friends.map((f) => f.id), split: true }).ok).toBe(false);
    const res = createPlan(s, { title: 'Rio com a galera', cityId: 'rio', start, end, personIds: friends.map((f) => f.id), split: true });
    expect(res.ok).toBe(true);
    s.now += 12 * HOUR;
    processPlans(s);
    const plan = ensureVoyage(s).plans[0];
    expect(plan.members.every((m) => m.status !== 'convidado')).toBe(true);
    // força todos a topar e faz uma reserva para dividir
    plan.members.forEach((m) => { m.status = 'topou'; });
    const inn = start;
    const house = searchHouses('rio', inn, end, 4)[0];
    bookStay(s, house, { type: 'saldo' });
    expect(planProgress(s, plan).stay).toBeTruthy();
    const before = ensureVoyage(s).splits.length;
    expect(settlePlan(s, plan.id).ok).toBe(true);
    expect(ensureVoyage(s).splits.length).toBe(before + friends.length);
    expect(settlePlan(s, plan.id).ok).toBe(false); // nada novo
    // o jogador vai: chega em Rio na janela
    ensureVoyage(s).cities['rio'] = { first: start + HOUR, last: start + HOUR, visits: 1, nights: 2 };
    s.now = end + HOUR;
    const aff = friends[0].affinity;
    processPlans(s);
    expect(plan.status).toBe('concluido');
    expect(s.memories.some((m) => m.key === `grupo:${plan.id}`)).toBe(true);
    expect(friends[0].affinity).toBeGreaterThanOrEqual(aff);
  });

  it('addSplit divide por n+1 pessoas', () => {
    const s = fresh();
    const ids = s.people.filter((p) => p.role === 'amigo').slice(0, 2).map((p) => p.id);
    const out = addSplit(s, ids, 300, 'teste');
    expect(out.length).toBe(ids.length);
    expect(out[0].amount).toBe(300 / (ids.length + 1));
  });
});

describe('sócio-torcedor em viagens', () => {
  it('Paixão dá desconto de hospedagem na cidade de um jogo do seu time e +20% de milhas', () => {
    const s = createGame(input);
    s.pendingEvents = [];
    s.finance.balance = 200_000;
    const away = s.league.fixtures.filter((f) => !f.played && f.away === 'palmeiras' && f.kickoff > s.now + 5 * DAY).sort((a, b) => a.kickoff - b.kickoff)[0];
    const city = clubById(away.home).cityId;
    expect(joinSocio(s, 'paixao').ok).toBe(true);
    const inn = startOfDay(away.kickoff) - DAY;
    expect(stayOff(s, city, inn, inn + 3 * DAY)).toBe(0.05);
    expect(stayOff(s, city, inn + 200 * DAY, inn + 202 * DAY)).toBe(0);
    const house = searchHouses(city, inn, inn + 3 * DAY, 4)[0];
    const bal = s.finance.balance;
    expect(bookStay(s, house, { type: 'saldo' }).ok).toBe(true);
    expect(bal - s.finance.balance).toBe(Math.round(house.total * 0.95));
  });
});
