import 'fake-indexeddb/auto';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame, type NewGameInput } from '../../engine/newGame';
import { mk } from '../../engine/time';
import { bootGame, saveNow, startNewSlot, switchSlot, useGame } from '../../store/gameStore';
import { activeSlotId, listSlots } from '../../store/saves';
import type { Backend, CloudSave, CloudSaveInfo, Profile } from '../backend';
import { attach, autoUpload, checkNewer, deleteCloudSave, downloadSave, linkOf, showThisGame, uploadSlot, useOnline } from '../online';
import { fanStats } from '../../engine/fanCard';
import { pack, unpack } from '../gzip';

const input = (firstName: string): NewGameInput => ({
  firstName, lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'superior',
});
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, String(v)); },
  removeItem: (k: string) => { mem.delete(k); }, clear: () => mem.clear(), key: (i: number) => [...mem.keys()][i] ?? null,
  get length() { return mem.size; },
} as Storage;

/** Servidor de mentira com a mesma regra do de verdade: só aceita a versão seguinte à que está lá. */
const cloud = new Map<string, { save: CloudSave; data: Uint8Array }>();
let profile: Profile;
const conflict = () => Object.assign(new Error('conflito'), { kind: 'conflito' });
const fake = {
  onUser: (f: (u: { uid: string; email: string }) => void) => { f({ uid: 'u1', email: 'x@y.z' }); return () => undefined; },
  membership: async () => 'ABCD2345',
  listFriends: async () => [],
  myProfile: async () => profile,
  publish: async (p: Omit<Profile, 'at'>) => { profile = { ...p, at: 1 }; },
  listSaves: async () => [...cloud.values()].map((c) => c.save),
  putSave: async (slot: string, known: CloudSave | null, info: CloudSaveInfo, data: Uint8Array) => {
    const rev = (known?.rev ?? 0) + 1;
    if (rev !== (cloud.get(slot)?.save.rev ?? 0) + 1) throw conflict();
    cloud.set(slot, { save: { ...info, slot, rev, size: data.length, at: 1 }, data });
    return rev;
  },
  getSave: async (s: CloudSave) => cloud.get(s.slot)!.data,
  deleteSave: async (s: CloudSave) => { cloud.delete(s.slot); },
} as unknown as Backend;

const play = async (n: number) => { useGame.getState().act((s) => { s.finance.balance = n; }); await saveNow(); };
const balance = () => useGame.getState().game!.finance.balance;
const inCloud = async (slot = '0') => (JSON.parse(await unpack(cloud.get(slot)!.data)) as { finance: { balance: number } }).finance.balance;
/** Outro aparelho grava por cima, partindo da versão atual. */
const otherDevice = async (n: number, slot = '0') => {
  const c = cloud.get(slot)!;
  const g = JSON.parse(await unpack(c.data));
  g.finance.balance = n;
  await fake.putSave(slot, c.save, { ...c.save, device: 'Computador' }, await pack(JSON.stringify(g)));
};

beforeAll(async () => {
  // o salvamento automático (600 ms depois de cada mudança) gravaria no meio dos testes: aqui só vale o saveNow de `play`
  const later = globalThis.setTimeout;
  vi.stubGlobal('setTimeout', (f: () => void, ms = 0) => (ms >= 600 ? 0 : later(f, ms)));
  await bootGame();
  useGame.getState().setGame(createGame(input('Ana')));
  await saveNow();
  profile = { name: 'Ana', clubId: '', cityId: '', season: 0, gameNow: 0, gameId: '', stats: {}, at: 0 };
  attach(fake);
  await vi.waitFor(() => expect(useOnline.getState().saves).not.toBeNull());
});
beforeEach(() => useOnline.setState({ conflict: null, error: '', auto: true, busy: false }));

describe('jogos na nuvem', () => {
  it('compressão volta igual', async () => {
    const t = JSON.stringify({ a: 'ção ⚽'.repeat(500) });
    expect(await unpack(await pack(t))).toBe(t);
  });

  it('envia o jogo aberto, publica o cartão e só reenvia quando algo mudou', async () => {
    await play(111);
    expect(await autoUpload(0)).toBe('ok');
    expect(await inCloud()).toBe(111);
    expect(profile).toMatchObject({ name: 'Ana', clubId: 'corinthians', gameId: activeSlotId(), stats: fanStats(useGame.getState().game!) });
    expect(await autoUpload(0)).toBeNull();
    await play(222);
    expect(await autoUpload(60_000)).toBeNull(); // cedo demais
    expect(await autoUpload(0)).toBe('ok');
    expect(await inCloud()).toBe(222);
    expect(cloud.size).toBe(1);
  });

  it('nunca passa por cima do que veio de outro aparelho', async () => {
    await otherDevice(999);
    await play(333);
    expect(await autoUpload(0)).toBe('conflito');
    expect(await inCloud()).toBe(999);
    expect(useOnline.getState().conflict?.save.rev).toBe(3);
    expect(await autoUpload(0)).toBeNull(); // espera a escolha
    expect(balance()).toBe(333);
  });

  it('baixar abre o da nuvem em um jogo novo e guarda o daqui como antigo', async () => {
    const old = activeSlotId()!;
    expect(await downloadSave(cloud.get('0')!.save)).toBe(true);
    expect(balance()).toBe(999);
    expect(activeSlotId()).not.toBe(old);
    expect(listSlots().find((s) => s.id === old)?.name).toMatch(/\(antigo\)$/);
    await play(1000);
    expect(await autoUpload(0)).toBe('ok'); // continua o mesmo jogo da nuvem
    expect([cloud.size, await inCloud()]).toEqual([1, 1000]);
    await switchSlot(old);
    expect(balance()).toBe(333);
    await play(334);
    expect(await autoUpload(0)).toBeNull(); // o antigo não vai sozinho…
    await uploadSlot(old);
    expect([cloud.size, await inCloud('0'), await inCloud('1')]).toEqual([2, 1000, 334]); // …e, se for, ocupa outro lugar
    await deleteCloudSave(cloud.get('1')!.save);
  });

  it('ficar com o do aparelho troca o da nuvem só quando o jogador manda', async () => {
    const cur = listSlots().find((s) => linkOf(s.id) && !linkOf(s.id)!.off)!.id;
    await switchSlot(cur);
    await otherDevice(5);
    useOnline.setState({ saves: await fake.listSaves() });
    checkNewer();
    expect(useOnline.getState().conflict?.slotId).toBe(cur);
    await uploadSlot(cur, true);
    expect(await inCloud()).toBe(1000);
    expect(useOnline.getState().conflict).toBeNull();
  });

  it('outro jogo ocupa outro lugar e não troca o cartão sozinho', async () => {
    const shown = profile.gameId;
    startNewSlot();
    useGame.getState().setGame(createGame(input('Bia')));
    await saveNow();
    expect(await autoUpload(0)).toBe('ok');
    expect([...cloud.values()].map((c) => c.save.player)).toEqual(['Ana Lima', 'Bia Lima']);
    expect(profile.gameId).toBe(shown);
    await showThisGame();
    expect(profile.gameId).toBe(activeSlotId());
  });

  it('lugar da nuvem reusado por outro jogo não é sobrescrito', async () => {
    const id = activeSlotId()!;
    const mine = cloud.get('1')!;
    cloud.set('1', { ...mine, save: { ...mine.save, gameId: 'intruso' } }); // mesma versão, outro jogo
    await play(77);
    expect(await autoUpload(0)).toBe('ok');
    expect(cloud.get('1')!.save.gameId).toBe('intruso');
    expect(cloud.get('2')!.save.gameId).toBe(id);
  });

  it('nuvem cheia avisa e não apaga nada', async () => {
    for (let i = 0; i < 10; i++) if (!cloud.has(String(i))) cloud.set(String(i), { ...cloud.get('0')!, save: { ...cloud.get('0')!.save, slot: String(i), gameId: `x${i}` } });
    const free = listSlots().find((s) => ![...cloud.values()].some((c) => c.save.gameId === (linkOf(s.id)?.gameId ?? s.id)))!;
    await uploadSlot(free.id);
    expect(useOnline.getState().error).toMatch(/10 jogos/);
    expect(cloud.size).toBe(10);
  });
});
