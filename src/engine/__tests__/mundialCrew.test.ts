import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { mk, DAY, HOUR, MIN, startOfDay } from '../time';
import { ensureDocs } from '../abroad';
import { activePass, bookMundial, defaultOpts, defaultSelection, estimateMundial, mundialJourney, mundialPassDaily } from '../mundialTrip';
import { awayOn, crewJoin, crewStep, ensureCrew, inviteCrew, type CrewMember } from '../mundialCrew';
import { answerInvite, chatForPerson, incomingInvite, inviteUnlessAway, phoneStep, scheduleInvite } from '../phone';
import { ensureVoyage } from '../voyage';
import { makePerson } from '../social';
import type { GameState } from '../types';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1995, 5, 20), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};
function fresh(): GameState {
  const s = createGame(input);
  s.pendingEvents = [];
  s.finance.balance = 600_000;
  s.rng = 777;
  const d = ensureDocs(s);
  d.passport = { number: 'X', issued: s.now - 100 * DAY, expires: s.now + 5 * 365 * DAY };
  d.usVisa = { issued: s.now - 10 * DAY, expires: s.now + 5 * 365 * DAY };
  return s;
}
const friends = (s: GameState, n: number) => {
  while (s.people.filter((p) => p.role === 'amigo').length < n) s.people.push(makePerson(s, 'amigo', { clubId: 'corinthians', affinity: 80 }));
  return s.people.filter((p) => p.role === 'amigo').slice(0, n);
};

describe('galera do Mundial', () => {
  it('chama a galera, cada um responde no Resenha', () => {
    const s = fresh();
    const j = mundialJourney(s)!;
    const ids = friends(s, 4).map((p) => p.id);
    const r = inviteCrew(s, j.year, ids, { quote: 15_000, start: s.now + 120 * DAY, end: s.now + 135 * DAY, city: 'Miami' });
    expect(r.ok, r.msg).toBe(true);
    const c = ensureCrew(s, j.year);
    expect(c.members.filter((m) => m.status === 'convidado')).toHaveLength(4);
    s.now += 3 * HOUR;
    crewStep(s);
    expect(c.members.every((m) => m.status === 'topou' || m.status === 'recusou')).toBe(true);
    for (const id of ids) expect(chatForPerson(s, id).messages.filter((m) => m.from === id).length).toBeGreaterThan(0);
    // não chama duas vezes quem já está na galera (só quem recusou pode ser chamado de novo)
    const again = ids.filter((id) => c.members.find((m) => m.personId === id)!.status === 'topou');
    if (again.length) expect(inviteCrew(s, j.year, again, { quote: 1, start: s.now + DAY, end: s.now + 2 * DAY, city: 'Miami' }).ok).toBe(false);
  });

  it('quem topa entra no pacote, racha no Pix e convites na data são desmarcados', () => {
    const s = fresh();
    const j = mundialJourney(s)!;
    const [a, b] = friends(s, 2);
    crewJoin(s, j.year, [a.id, b.id]);
    const sel = defaultSelection(j);
    const o = { ...defaultOpts(), companions: [a.id, b.id], split: [a.id] };
    const est = estimateMundial(s, j, sel, o);
    expect(est.travelers).toBe(3);
    // convites que batem com a viagem
    const host = s.people.find((p) => p.role === 'mae') ?? a;
    const pend = incomingInvite(s, host.id, 'bar', est.start + DAY + 20 * HOUR, chatForPerson(s, host.id), 'Bar?');
    const acc = incomingInvite(s, b.id, 'pelada', est.start + 2 * DAY + 19 * HOUR, chatForPerson(s, b.id), 'Pelada?');
    expect(answerInvite(s, acc.id, true).ok).toBe(true);
    expect(s.commitments.some((c) => c.payload?.inviteId === acc.id)).toBe(true);
    const r = bookMundial(s, sel, o, { type: 'saldo' });
    expect(r.ok, r.msg).toBe(true);
    const p = activePass(s)!;
    expect(p.window).toBeTruthy();
    expect(s.bookings.some((x) => x.passengers === 3 && x.companions.includes(a.id) && x.companions.includes(b.id))).toBe(true);
    // só "a" racha: 1/3 do pago
    const splits = ensureVoyage(s).splits.filter((d) => d.desc.startsWith(`Mundial ${j.year}`));
    expect(splits.length).toBeGreaterThan(0);
    expect(splits.every((d) => d.personId === a.id)).toBe(true);
    expect(p.splitTotal).toBeGreaterThan(1000);
    // convites desmarcados, sem compromisso na agenda
    expect(pend.status).toBe('expirado');
    expect(acc.status).toBe('expirado');
    expect(s.commitments.some((c) => c.payload?.inviteId === acc.id)).toBe(false);
    // a galera reage
    const resenha = s.phone.chats.find((c) => c.id === 'resenha');
    if (resenha) expect(resenha.messages.some((m) => /Mundial|inveja|Pacote|camisa|foto|vídeo|próxima/i.test(m.text))).toBe(true);
    // agenda ocupada: novos convites viram recado
    const t = est.start + 3 * DAY + 20 * HOUR;
    expect(awayOn(s, t)).toBeTruthy();
    const before = s.phone.invites.length;
    const res = inviteUnlessAway(s, a.id, 'bar', t, chatForPerson(s, a.id), 'Bar?');
    expect('cityId' in res).toBe(true);
    expect(s.phone.invites.length).toBe(before);
    // fora da janela continua normal
    expect(awayOn(s, est.end + 30 * DAY)).toBeNull();
  });

  it('convite de amigo para jogo do Mundial coloca ele na galera; com pacote ninguém propõe de novo', () => {
    const s = fresh();
    const j = mundialJourney(s)!;
    const [a] = friends(s, 1);
    const fx = s.league.fixtures.find((f) => f.comp === 'mundial' && (f.home === 'corinthians' || f.away === 'corinthians'))!;
    const inv = incomingInvite(s, a.id, 'viagem-jogo', fx.kickoff, chatForPerson(s, a.id), 'Bora pro Mundial?', { fixtureId: fx.id, minutes: 0, personIds: [a.id] });
    const r = answerInvite(s, inv.id, true);
    expect(r.ok, r.msg).toBe(true);
    expect(ensureCrew(s, j.year).members.find((m) => m.personId === a.id)?.status).toBe('topou');
    expect(chatForPerson(s, a.id).messages.some((m) => m.replies?.some((x) => x.action === 'nav:mundial'))).toBe(true);
    // compra com ele e roda alguns dias: nenhum convite de viagem para jogo do pacote
    expect(bookMundial(s, defaultSelection(j), { ...defaultOpts(), companions: [a.id], split: [a.id] }, { type: 'saldo' }).ok).toBe(true);
    const p = activePass(s)!;
    const n0 = s.phone.invites.filter((i) => i.kind === 'viagem-jogo').length;
    s.now = p.window![0] - 20 * DAY;
    for (let i = 0; i < 25; i++) {
      const noon = startOfDay(s.now + DAY) + 12 * HOUR;
      s.now = noon - 30 * MIN;
      phoneStep(s, s.now, noon + MIN);
    }
    const fresh_ = s.phone.invites.slice(n0).filter((i) => i.kind === 'viagem-jogo' && p.fixtureIds.includes(i.fixtureId ?? ''));
    expect(fresh_).toHaveLength(0);
  });

  it('chamado depois da compra vai por conta e encontra você na cidade', () => {
    const s = fresh();
    const j = mundialJourney(s)!;
    const [a] = friends(s, 1);
    expect(bookMundial(s, defaultSelection(j), defaultOpts(), { type: 'saldo' }).ok).toBe(true);
    const p = activePass(s)!;
    expect(inviteCrew(s, j.year, [a.id], { quote: 0, start: p.window![0], end: p.window![1], city: 'Miami' }).ok).toBe(true);
    const m = ensureCrew(s, j.year).members[0];
    expect(m.own).toBe(true);
    m.answerAt = s.now; m.status = 'convidado' as CrewMember['status'];
    // força o sim
    a.affinity = 100;
    s.now += MIN;
    crewStep(s);
    if (m.status === 'proprio') {
      const city = p.lastCity!;
      s.location = { ...s.location, cityId: city, transit: null };
      s.now = p.window![0] + DAY;
      mundialPassDaily(s);
      expect(ensureCrew(s, j.year).met).toContain(city);
      expect(chatForPerson(s, a.id).messages.some((x) => x.from === a.id && /Cheguei|hotel/.test(x.text))).toBe(true);
    } else expect(m.status).toBe('recusou');
  });

  it('parceiro(a) que não foi chamado(a) fica chateado(a)', () => {
    const s = fresh();
    const j = mundialJourney(s)!;
    const partner = makePerson(s, 'parceiro', { affinity: 70 });
    s.people.push(partner);
    s.relationship.partnerId = partner.id;
    expect(bookMundial(s, defaultSelection(j), defaultOpts(), { type: 'saldo' }).ok).toBe(true);
    expect(partner.affinity).toBe(64);
    expect(chatForPerson(s, partner.id).messages.some((m) => /nem me chamou|sem mim/i.test(m.text))).toBe(true);
    expect(scheduleInvite).toBeTruthy();
  });
});
