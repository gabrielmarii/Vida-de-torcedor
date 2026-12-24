import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDuel, duelCheck, duelPoints, scoreOption, type DuelAnswer, type DuelAnswers } from '../../engine/duel';
import { duelRecord } from '../../engine/duelLife';
import { createGame } from '../../engine/newGame';
import { mk } from '../../engine/time';
import { useGame } from '../../store/gameStore';
import type { Backend } from '../backend';
import { answer, challenge, closeDuel, duelPoll, duelTime, replyInvite, useDuel, type DuelRow } from '../duels';
import { attach, useOnline } from '../online';

const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> }).localStorage = {
  getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, v); }, removeItem: (k) => { mem.delete(k); },
};

/** Servidor de mentira com um amigo do outro lado; o relógio dele está 5 s adiantado em relação ao aparelho. */
let now = 1_900_000_000_000;
const AHEAD = 5_000;
let row: DuelRow | null = null;
let sent: Record<string, DuelAnswers> = {};
let online = true;
const script = () => buildDuel(row!);
const net = <T,>(f: () => T) => async () => { if (!online) throw new Error('Failed to fetch'); return f(); };
const fake = {
  onUser: (f: (u: { uid: string; email: string }) => void) => { f({ uid: 'eu', email: 'x@y.z' }); return () => undefined; },
  membership: async () => 'ABCD2345', listSaves: async () => [], listFriends: async () => [],
  myProfile: async () => ({ name: 'Ana', clubId: 'corinthians', cityId: '', season: 1, gameNow: 0, gameId: 'g', stats: {}, at: 0 }),
  serverNow: async () => now + AHEAD,
  createDuel: async (d: Pick<DuelRow, 'guest' | 'home' | 'away' | 'seed' | 'check'>) => (row = { ...d, id: 'd1', host: 'eu', hostName: 'Ana', guestName: 'Beto', status: 'convite', createdAt: now + AHEAD, startAt: null }),
  myDuels: async () => (row ? [row] : []),
  replyDuel: async (_: string, ok: boolean) => { row = { ...row!, status: ok ? 'marcado' : 'recusado', startAt: ok ? now + AHEAD + 8_000 : null }; },
  cancelDuel: async () => { row = { ...row!, status: 'cancelado' }; },
  sendAnswer: async (_: string, step: string, a: DuelAnswer) => { await net(() => undefined)(); (sent.eu ??= {})[step] ??= a; },
  duelAnswers: async () => net(() => structuredClone(sent))(),
} as unknown as Backend;
const poll = async (ms: number) => { now += ms; await duelPoll(now); };
const invite = (over: Partial<DuelRow> = {}): DuelRow => {
  const m = { seed: 77, home: 'palmeiras', away: 'corinthians' };
  return { ...m, id: 'd2', host: 'beto', guest: 'eu', hostName: 'Beto', guestName: 'Ana', check: duelCheck(buildDuel(m)), status: 'convite', createdAt: now + AHEAD, startAt: null, ...over };
};

beforeEach(async () => {
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  now += 3_600_000; row = null; sent = {}; online = true;
  useDuel.setState({ waiting: null, invite: null, active: null, open: false, error: '', busy: false });
  useGame.getState().setGame(createGame({
    firstName: 'Ana', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil', avatar: { skin: 1, hair: 1, emoji: '🧑' },
    gender: 'f', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm', personality: 'equilibrado', education: 'superior',
  }));
  attach(fake);
  await vi.waitFor(() => expect(useOnline.getState().status).toBe('dentro'));
});
afterEach(() => vi.restoreAllMocks());

describe('duelo ao vivo', () => {
  it('chamar, começar na hora do servidor, responder e guardar o resultado uma vez', async () => {
    useGame.getState().setSpeed(2);
    expect(await challenge('beto', 'palmeiras')).toBe(true);
    expect(useDuel.getState().waiting?.id).toBe('d1');
    await fake.replyDuel('d1', true); // o amigo aceitou
    await poll(2_000);
    const a = useDuel.getState().active!;
    expect(duelTime(a)).toBe(-6_000); // mesmo com o relógio do aparelho atrasado
    expect(useGame.getState().speed).toBe(0);
    answer('placar', 3);
    expect(useDuel.getState().active!.mine).toEqual({}); // ainda não começou
    now += 7_000;
    online = false; // caiu a internet: a resposta fica guardada
    answer('placar', scoreOption(...script().final));
    answer('placar', 0); // só a primeira vale
    await poll(2_000);
    expect(sent.eu).toBeUndefined();
    online = true;
    await poll(2_000);
    expect(sent.eu.placar).toEqual({ pick: scoreOption(...script().final), ms: 1_000 });
    sent.beto = { placar: { pick: scoreOption(...script().final) === 0 ? 1 : 0, ms: 5 } };
    closeDuel(); // minimizar não encerra
    expect(useDuel.getState()).toMatchObject({ open: false, active: { done: false } });
    await poll(script().end);
    const end = useDuel.getState().active!;
    expect(end.done).toBe(true);
    expect(duelPoints(end.script, end.mine)).toBe(30);
    const g = () => useGame.getState().game!;
    expect(duelRecord(g(), 'beto')).toEqual({ V: 1, E: 0, D: 0 });
    expect(g().duels![0]).toMatchObject({ foeName: 'Beto', mine: 30, score: script().final, result: 'V' });
    closeDuel();
    await poll(30_000);
    expect(useDuel.getState().active).toBeNull(); // não reabre
    expect(g().duels).toHaveLength(1);
    useGame.getState().act((s) => { s.duels = []; }); // outro save aberto
    await poll(30_000);
    expect(useDuel.getState().active).toBeNull();
  });

  it('dá para ir ao duelo com outro time; sem escolha, vai o do coração', async () => {
    await challenge('beto', 'palmeiras', 'santos');
    expect([row!.home, row!.away]).toEqual(['santos', 'palmeiras']);
    useDuel.setState({ waiting: null });
    await challenge('beto', 'palmeiras');
    expect([row!.home, row!.away]).toEqual(['corinthians', 'palmeiras']);
  });

  it('recusa e falta de resposta tiram a espera', async () => {
    await challenge('beto', 'palmeiras');
    await fake.replyDuel('d1', false);
    await poll(2_000);
    expect(useDuel.getState().waiting).toBeNull();
    await challenge('beto', 'palmeiras');
    await poll(121_000);
    expect(useDuel.getState().waiting).toBeNull();
    expect(row!.status).toBe('cancelado');
  });

  it('convite chega, aceitar começa, e reabrir o jogo no meio volta para a partida', async () => {
    row = invite();
    await poll(20_000);
    expect(useDuel.getState().invite?.hostName).toBe('Beto');
    await replyInvite(true);
    expect(useDuel.getState().active?.row.id).toBe('d2');
    sent = { eu: { placar: { pick: 6, ms: 10 } } };
    useDuel.setState({ active: null });
    await poll(40_000);
    expect(useDuel.getState().active?.mine).toEqual(sent.eu);
  });

  it('versões diferentes do jogo não começam uma partida torta', async () => {
    row = invite({ id: 'd3', check: 1 });
    await poll(20_000);
    await replyInvite(true);
    expect(useDuel.getState().active).toBeNull();
    expect(row!.status).toBe('recusado');
  });
});
