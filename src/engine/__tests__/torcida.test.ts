import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { advance } from '../sim';
import { bookTransport, buyTicket, ticketPrice } from '../actions';
import { monthlyBills } from '../finance';
import { caravansFor } from '../travel';
import { hasMemory } from '../memories';
import { TORCIDAS, torcidasOf } from '../../data/torcidas';
import { CLUBS, ALL_CLUBS } from '../../data/clubs';
import { doEvent, doEsquenta, ensureTorcida, joinTorcida, leaveTorcida, prepareMosaic, rankIndex, rivalries, torcidaActive, torcidaTicketOff, provokeRival } from '../torcida';
import { DAY, MIN } from '../time';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: 0, homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
const fresh = () => {
  const s = createGame(input);
  s.pendingEvents = [];
  s.finance.balance = 50000;
  return s;
};
const nextHome = (s: GameState) => s.league.fixtures.filter((f) => !f.played && f.home === 'corinthians' && f.kickoff > s.now + 3 * DAY).sort((a, b) => a.kickoff - b.kickoff)[0];

describe('dados das torcidas', () => {
  it('Corinthians tem Gaviões da Fiel, Camisa 12 e Pavilhão Nove (nomes reais)', () => {
    const names = torcidasOf('corinthians').map((t) => t.name);
    expect(names).toContain('Gaviões da Fiel');
    expect(names).toContain('Camisa 12');
    expect(names).toContain('Pavilhão Nove');
  });
  it('clubes citados têm suas organizadas reais e ids são únicos', () => {
    expect(torcidasOf('palmeiras').some((t) => t.name.startsWith('Mancha'))).toBe(true);
    expect(torcidasOf('santos').some((t) => t.name.includes('Jovem'))).toBe(true);
    expect(torcidasOf('cruzeiro').some((t) => t.name === 'Máfia Azul')).toBe(true);
    expect(new Set(TORCIDAS.map((t) => t.id)).size).toBe(TORCIDAS.length);
    for (const t of TORCIDAS) expect(ALL_CLUBS.some((c) => c.id === t.clubId)).toBe(true);
  });
  it('todo clube da Série A tem pelo menos uma torcida (real ou genérica)', () => {
    for (const c of CLUBS) expect(torcidasOf(c.id).length).toBeGreaterThan(0);
  });
});

describe('torcida organizada', () => {
  it('filia, cobra adesão, gera mensalidade, memória e desconto', () => {
    const s = fresh();
    const f = nextHome(s);
    const before = ticketPrice(s, f, 'arquibancada');
    const bal = s.finance.balance;
    expect(joinTorcida(s, 'gavioes').ok).toBe(true);
    expect(s.finance.balance).toBe(bal - 120);
    expect(s.fan.torcidaMember).toBe(true);
    expect(s.torcida?.number).toMatch(/^GAV-\d{5}$/);
    expect(hasMemory(s, 'torcida:gavioes')).toBe(true);
    expect(monthlyBills(s).some((b) => b.kind === 'torcida' && b.amount === 45 && b.name.includes('Gaviões'))).toBe(true);
    expect(ticketPrice(s, f, 'arquibancada')).toBeLessThan(before);
    expect(joinTorcida(s, 'camisa-12').ok).toBe(false);
  });

  it('rejeita torcida de outro clube e permite sair', () => {
    const s = fresh();
    expect(joinTorcida(s, 'mancha').ok).toBe(false);
    joinTorcida(s, 'camisa-12');
    expect(leaveTorcida(s).ok).toBe(true);
    expect(s.torcida).toBeNull();
    expect(s.fan.torcidaMember).toBe(false);
    expect(torcidaTicketOff(s)).toBe(0);
  });

  it('save antigo (torcidaMember) vira filiação sem cobrar', () => {
    const s = fresh();
    s.fan.torcidaMember = true;
    delete (s as unknown as Record<string, unknown>).torcida;
    const bal = s.finance.balance;
    expect(ensureTorcida(s)?.orgId).toBe('gavioes');
    expect(s.finance.balance).toBe(bal);
  });

  it('ensaio dá presença, tem intervalo e a patente sobe', () => {
    const s = fresh();
    joinTorcida(s, 'gavioes');
    expect(doEvent(s, 'ensaio').ok).toBe(true);
    expect(s.torcida!.presence).toBe(15);
    s.activity = null;
    expect(doEvent(s, 'ensaio').ok).toBe(false);
    s.torcida!.presence = 99;
    s.counters['torcida:oficina'] = 0;
    s.activity = null;
    doEvent(s, 'oficina');
    expect(rankIndex(s.torcida!.presence)).toBeGreaterThanOrEqual(1);
    expect(torcidaTicketOff(s)).toBeCloseTo(0.14, 5);
  });

  it('ala da bateria rende 50% a mais no ensaio', () => {
    const s = fresh();
    joinTorcida(s, 'gavioes');
    s.torcida!.ala = 'bateria';
    doEvent(s, 'ensaio');
    expect(s.torcida!.presence).toBe(23);
  });

  it('mosaico + jogo no estádio: presença, memória e check-in', () => {
    const s = fresh();
    joinTorcida(s, 'gavioes');
    const f = nextHome(s);
    s.now = f.kickoff - 10 * DAY;
    expect(buyTicket(s, f, 'arquibancada', 1, [], 'metro', { type: 'saldo' }).ok).toBe(true);
    expect(prepareMosaic(s, f.id).ok).toBe(true);
    expect(prepareMosaic(s, f.id).ok).toBe(false);
    for (let t = s.now; t < f.kickoff + 3 * 60 * MIN; t += 6 * 60 * MIN) { advance(s, 6 * 60, false); s.pendingEvents = []; }
    expect(f.played).toBe(true);
    expect(s.torcida!.games).toBe(1);
    expect(s.torcida!.presence).toBeGreaterThanOrEqual(50);
    expect(s.memories.some((m) => m.key.startsWith('torcida-mosaico'))).toBe(true);
  });

  it('esquenta só na janela antes do jogo em casa', () => {
    const s = fresh();
    joinTorcida(s, 'gavioes');
    const f = nextHome(s);
    s.now = f.kickoff - 30 * DAY;
    expect(doEsquenta(s, f.id).ok).toBe(false);
    s.now = f.kickoff - 6 * 60 * MIN;
    s.activity = null;
    s.location = { cityId: 'sao-paulo', transit: null };
    expect(doEsquenta(s, f.id).ok).toBe(true);
    expect(doEsquenta(s, f.id).ok).toBe(false);
  });

  it('mensalidade atrasada suspende os benefícios', () => {
    const s = fresh();
    joinTorcida(s, 'gavioes');
    expect(torcidaActive(s)).toBe(true);
    s.finance.bills.push({ id: 'b1', kind: 'torcida', name: 'Torcida', amount: 45, due: s.now - 20 * DAY, paid: false, overdueDays: 20, fine: 0 });
    expect(torcidaActive(s)).toBe(false);
    expect(torcidaTicketOff(s)).toBe(0);
    expect(doEvent(s, 'ensaio').ok).toBe(false);
  });

  it('caravana oficial: só para filiado, mais barata e dá presença', () => {
    const s = fresh();
    const away = s.league.fixtures.filter((f) => !f.played && f.away === 'corinthians' && f.kickoff > s.now + 4 * DAY && caravansFor(s, f).length).sort((a, b) => a.kickoff - b.kickoff)[0];
    expect(away).toBeTruthy();
    const generic = caravansFor(s, away)[0];
    expect(generic.orgId).toBeUndefined();
    joinTorcida(s, 'gavioes');
    const list = caravansFor(s, away);
    expect(list[0].orgId).toBe('gavioes');
    expect(list[0].company).toContain('Gaviões da Fiel');
    expect(list[0].price).toBeLessThan(generic.price);
    s.now = away.kickoff - 5 * DAY;
    const o = caravansFor(s, away)[0];
    const seats = Array.from({ length: o.seatsTotal }, (_, i) => i + 1).filter((n) => !o.seatsTaken.includes(n)).slice(0, 1);
    // não filiado não embarca
    const saved = s.torcida;
    s.torcida = null;
    s.fan.torcidaMember = false;
    expect(bookTransport(s, o, { passengers: 1, companions: [], seats, travelClass: '', baggage: '', pay: { type: 'saldo' }, tripTag: away.id }).ok).toBe(false);
    s.torcida = saved;
    s.fan.torcidaMember = true;
    expect(bookTransport(s, o, { passengers: 1, companions: [], seats, travelClass: '', baggage: '', pay: { type: 'saldo' }, tripTag: away.id }).ok).toBe(true);
    for (let t = 0; t < 10; t++) { advance(s, 12 * 60, false); s.pendingEvents = []; }
    expect(s.torcida!.caravans).toBe(1);
    expect(hasMemory(s, 'torcida-caravana-oficial')).toBe(true);
  });

  it('rivalidades listam os rivais com histórico e próximo clássico', () => {
    const s = fresh();
    const rows = rivalries(s);
    expect(rows.map((r) => r.clubId)).toEqual(expect.arrayContaining(['palmeiras', 'sao-paulo', 'santos']));
    for (const r of rows) expect(r.heat).toBeGreaterThan(0);
    s.people.push({ ...s.people[0], id: 'rv', clubId: 'palmeiras', role: 'amigo' });
    expect(provokeRival(s, 'palmeiras').ok).toBe(true);
    expect(provokeRival(s, 'palmeiras').ok).toBe(false);
    expect(provokeRival(s, 'flamengo').ok).toBe(false);
  });
});
