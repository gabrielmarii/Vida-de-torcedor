import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { mk, DAY, HOUR } from '../time';
import { ensureDocs } from '../abroad';
import { applyOutcome, progressCompetitions, rollOutcome } from '../league';
import { activePass, addPassCrew, bookMundial, defaultOpts, defaultSelection, ensurePasses, estimateMundial, extendPass, mundialJourney, mundialPassDaily } from '../mundialTrip';
import { advance } from '../sim';
import { buyTicket, sectorsFor } from '../actions';
import { ensureTrips } from '../tripPlanner';
import type { GameState } from '../types';
import { ensureVoyage } from '../voyage';
import { fixtureCovered } from '../phone';
import { ensureFriends } from '../friends';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
function fresh(club = 'corinthians') {
  const s = createGame({ ...input, clubId: club });
  s.pendingEvents = [];
  s.finance.balance = 400_000;
  s.rng = 4242;
  const d = ensureDocs(s);
  d.passport = { number: 'X', issued: s.now - 100 * DAY, expires: s.now + 5 * 365 * DAY };
  d.usVisa = { issued: s.now - 10 * DAY, expires: s.now + 5 * 365 * DAY };
  return s;
}
/** joga as partidas do Mundial de uma fase (decide o resultado do seu time, se pedido) */
function playStage(s: GameState, filter: (f: GameState['league']['fixtures'][number]) => boolean, myResult?: 'win' | 'lose') {
  const my = s.character.clubId;
  for (const f of s.league.fixtures.filter((x) => x.comp === 'mundial' && !x.played && filter(x))) {
    const o = rollOutcome(s, f);
    if (myResult && (f.home === my || f.away === my)) {
      const mine = f.home === my ? 'hg' : 'ag';
      const other = mine === 'hg' ? 'ag' : 'hg';
      o[mine] = myResult === 'win' ? 2 : 0; o[other] = myResult === 'win' ? 0 : 2; o.pens = undefined;
    }
    applyOutcome(s, f, o);
  }
  progressCompetitions(s);
}

describe('pacote Mundial de Clubes', () => {
  it('lista todas as datas, estima e reserva o que já está definido', () => {
    const s = fresh();
    const j = mundialJourney(s)!;
    expect(j.qualified && !j.fan).toBe(true);
    expect(j.matches.map((m) => m.key)).toEqual(['g1', 'g2', 'g3', 'ko:Oitavas', 'ko:Quartas de final', 'ko:Semifinal', 'ko:Final']);
    expect(j.matches.filter((m) => m.status === 'definido')).toHaveLength(3);
    const o = defaultOpts();
    const e = estimateMundial(s, j, defaultSelection(j), o);
    expect(e.blockers).toEqual([]);
    for (const id of ['voos', 'hospedagem', 'locomocao', 'comida', 'jogos']) expect(e.lines.map((l) => l.id)).toContain(id);
    expect(e.total).toBe(e.lines.reduce((a, l) => a + l.amount, 0));
    const before = s.finance.balance;
    const r = bookMundial(s, defaultSelection(j), o, { type: 'saldo' });
    expect(r.ok, r.msg).toBe(true);
    const p = activePass(s)!;
    expect(p.covered).toEqual(['g1', 'g2', 'g3']);
    expect(p.returnBooked).toBe(false);
    expect(s.finance.balance).toBeLessThan(before);
    expect(p.discount).toBeGreaterThan(0);
    expect(ensureTrips(s).filter((t) => t.groupId === p.id)).toHaveLength(p.planIds.length);
    expect(s.bookings.length).toBeGreaterThanOrEqual(2);
    // nova compra bloqueada
    expect(bookMundial(s, defaultSelection(j), o, { type: 'saldo' }).ok).toBe(false);
  });

  it('sem visto não deixa comprar', () => {
    const s = fresh();
    delete ensureDocs(s).usVisa;
    const j = mundialJourney(s)!;
    const e = estimateMundial(s, j, defaultSelection(j), defaultOpts());
    expect(e.blockers.join(' ')).toMatch(/visto/i);
    expect(bookMundial(s, defaultSelection(j), defaultOpts(), { type: 'saldo' }).ok).toBe(false);
  });

  it('vai estendendo as fases, compra ingresso e volta para casa quando o time cai', () => {
    const s = fresh();
    const j = mundialJourney(s)!;
    expect(bookMundial(s, defaultSelection(j), defaultOpts(), { type: 'saldo' }).ok).toBe(true);
    const p = activePass(s)!;
    // joga os grupos
    playStage(s, (f) => !f.stage, 'win');
    const my = s.character.clubId;
    const ko = s.league.fixtures.find((f) => f.stage === 'Oitavas' && (f.home === my || f.away === my))!;
    expect(ko).toBeTruthy();
    s.now = mk(2027, 6, 29);
    mundialPassDaily(s);
    expect(p.covered).toContain('ko:Oitavas');
    expect(p.fixtureIds).toContain(ko.id);
    expect(s.tickets.some((t) => t.fixtureId === ko.id)).toBe(true);
    // perde as oitavas: segue até a final como torcedor
    playStage(s, (f) => f.stage === 'Oitavas', 'lose');
    s.now += 3 * DAY;
    mundialPassDaily(s);
    expect(p.mode).toBe('torcedor');
    expect(p.selected).toContain('ko:Final');
    // semifinais e final definidas: reserva a final
    playStage(s, (f) => f.stage === 'Quartas de final');
    playStage(s, (f) => f.stage === 'Semifinal');
    s.now = mk(2027, 7, 2);
    mundialPassDaily(s);
    expect(p.covered).toContain('ko:Final');
    expect(p.returnBooked).toBe(true);
  });

  it('time fora do Mundial: pacote de torcedor só com a final', () => {
    const s = fresh('internacional');
    const j = mundialJourney(s)!;
    expect(j.qualified).toBe(false);
    expect(j.fan).toBe(true);
    expect(defaultSelection(j)).toEqual(['ko:Final']);
    const r = bookMundial(s, ['ko:Final'], defaultOpts(), { type: 'saldo' });
    expect(r.ok, r.msg).toBe(true);
    const p = activePass(s)!;
    expect(p.covered).toEqual(['ko:Final']);
    expect(p.returnBooked).toBe(true);
    expect(ensurePasses(s)).toHaveLength(1);
  });

  it('torcedor com ingresso vê a final no estádio', () => {
    const s = fresh('internacional');
    playStage(s, (f) => !f.stage);
    playStage(s, (f) => f.stage === 'Oitavas');
    playStage(s, (f) => f.stage === 'Quartas de final');
    playStage(s, (f) => f.stage === 'Semifinal');
    const fin = s.league.fixtures.find((f) => f.comp === 'mundial' && f.stage === 'Final')!;
    s.now = fin.kickoff - 3 * DAY;
    const sec = sectorsFor(s, fin).sort((a, b) => a.price - b.price)[0];
    expect(buyTicket(s, fin, sec.id, 1, [], 'uber', { type: 'saldo' }).ok).toBe(true);
    s.location = { ...s.location, cityId: 'nova-york', transit: null };
    const g0 = s.fan.gamesAttended;
    advance(s, (fin.kickoff + 4 * HOUR - s.now) / 60000, false);
    expect(s.fan.gamesAttended).toBe(g0 + 1);
    expect(extendPass).toBeTruthy();
  });

  it('amigos: topam, entram no pacote e dividem os custos por Pix', () => {
    const s = fresh();
    s.people.forEach((p) => { p.affinity = 98; });
    const ids = s.people.filter((p) => p.role !== 'rival').slice(0, 3).map((p) => p.id);
    expect(ids.length).toBeGreaterThan(1);
    const j = mundialJourney(s)!;
    const o = { ...defaultOpts(), companions: ids, split: true };
    const before = s.finance.balance;
    const r = bookMundial(s, defaultSelection(j), o, { type: 'saldo' });
    expect(r.ok, r.msg).toBe(true);
    const p = activePass(s)!;
    expect(p.opts.companions.length).toBeGreaterThan(0);
    expect(p.opts.companions.every((id) => ids.includes(id))).toBe(true);
    const splits = ensureVoyage(s).splits.filter((x) => x.desc.includes('Mundial'));
    expect(splits.length).toBeGreaterThanOrEqual(p.opts.companions.length);
    // cada amigo deve uma parte igual do total, que volta por Pix com o tempo
    const per = splits[0].amount;
    expect(per).toBeGreaterThan(0);
    expect(s.finance.balance).toBeLessThan(before);
    // os jogos viram "galera" para o convite de viagem
    expect(Object.keys(ensureFriends(s).crews).length).toBeGreaterThan(0);
    // chat avisa o convite
    expect(s.phone.chats.some((c) => c.messages.some((m) => m.text.includes('Mundial')))).toBe(true);
  });

  it('sem dividir, a conta é toda sua; amigo sem afinidade pode recusar', () => {
    const s = fresh();
    s.people.forEach((p) => { p.affinity = 5; });
    const ids = s.people.filter((p) => p.role !== 'rival').slice(0, 3).map((p) => p.id);
    const j = mundialJourney(s)!;
    const r = bookMundial(s, defaultSelection(j), { ...defaultOpts(), companions: ids, split: false }, { type: 'saldo' });
    expect(r.ok, r.msg).toBe(true);
    expect(ensureVoyage(s).splits.filter((x) => x.desc.includes('Mundial'))).toHaveLength(0);
  });

  it('chamar amigos depois da compra e convite repetido de jogo coberto', () => {
    const s = fresh();
    s.people.forEach((p) => { p.affinity = 98; });
    const j = mundialJourney(s)!;
    expect(bookMundial(s, defaultSelection(j), defaultOpts(), { type: 'saldo' }).ok).toBe(true);
    const p = activePass(s)!;
    const ids = s.people.filter((x) => x.role !== 'rival').slice(0, 2).map((x) => x.id);
    const r = addPassCrew(s, p.id, ids);
    expect(r.ok || /Ninguém/.test(r.msg)).toBe(true);
    // os jogos já reservados no pacote contam como cobertos: amigos não convidam de novo
    const fx = s.league.fixtures.find((f) => p.fixtureIds.includes(f.id))!;
    expect(fx).toBeTruthy();
    expect(fixtureCovered(s, fx)).toBe(true);
  });
});
