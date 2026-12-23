import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LZ from 'lz-string';
import { createGame } from '../newGame';
import { mk } from '../time';

/** localStorage com a cota real do celular (~5 M caracteres); o banco (IndexedDB) não tem essa cota. */
const mem = new Map<string, string>();
let limit = 5_000_000;
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => {
    let total = v.length; for (const [kk, vv] of mem) if (kk !== k) total += vv.length;
    if (total > limit) throw new Error('QuotaExceededError');
    mem.set(k, String(v));
  },
  removeItem: (k: string) => { mem.delete(k); },
  clear: () => mem.clear(), key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size; },
} as Storage;

const P = 'minha-vida-meu-futebol';
const mkGame = (firstName = 'V') => createGame({ firstName, lastName: 'T', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil', avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm', personality: 'equilibrado', education: 'superior' } as never);

/** Abre o app do zero: módulos novos, mesmo aparelho (localStorage e IndexedDB continuam). */
async function openApp() {
  vi.resetModules();
  const s = await import('../../store/saves');
  await s.openSaves();
  return s;
}

/** O sistema mata o app: as transações pedidas daqui em diante nunca chegam ao disco nem respondem. */
const appKilled = () => vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(() => ({ objectStore: () => ({ get: () => ({}), put: () => ({}) }) }) as never);

describe('save no banco de dados do aparelho', () => {
  beforeEach(() => { mem.clear(); limit = 5_000_000; globalThis.indexedDB = new IDBFactory(); });

  it('grava fora do localStorage e lê igual depois de reabrir', async () => {
    const a = await openApp();
    const g = mkGame();
    expect(await a.writeActive(g)).toBe(true);
    const id = a.activeSlotId()!;
    expect(mem.has(`${P}:slot:${id}`)).toBe(false);
    const b = await openApp();
    expect(b.activeSlotId()).toBe(id);
    expect(await b.readSlot(id)).toBe(b.serializeGame(g));
  });

  it('guarda muito mais que os 5 MB antigos, sem comprimir nem perder nenhum', async () => {
    const a = await openApp();
    const g = mkGame();
    const big = JSON.stringify({ ...JSON.parse(a.serializeGame(g)), lixo: 'x'.repeat(4_000_000) });
    const ids: string[] = [];
    for (let i = 0; i < 6; i++) ids.push((await a.addSlotFromJson(big, g))!);
    const b = await openApp();
    for (const id of ids) expect((await b.readSlot(id))?.length).toBe(big.length);
    expect(b.storageUsage().used).toBeGreaterThan(5_000_000);
  });

  it('move os saves antigos (puro e comprimido) para o banco e libera o localStorage', async () => {
    const raw = JSON.stringify(mkGame());
    const slot = (id: string) => ({ id, name: id, createdAt: 1, updatedAt: 1, player: 'x', clubId: 'corinthians', cityId: 'itapetininga', now: 1, balance: 1, season: 2026 });
    mem.set(`${P}:slot:a`, raw);
    mem.set(`${P}:slot:b`, 'lz1:' + LZ.compressToUTF16(raw));
    mem.set(`${P}:slots`, JSON.stringify({ active: 'a', slots: [slot('a'), slot('b')] }));
    const s = await openApp();
    expect(await s.readSlot('a')).toBe(raw);
    expect(await s.readSlot('b')).toBe(raw);
    expect(mem.has(`${P}:slot:a`)).toBe(false);
    expect(mem.has(`${P}:slot:b`)).toBe(false);
    expect(s.listSlots().map((x) => x.name)).toEqual(['a', 'b']);
  });

  it('se o app fecha antes do banco terminar, a cópia de saída salva o progresso', async () => {
    const a = await openApp();
    const g = mkGame();
    await a.writeActive(g);
    const id = a.activeSlotId()!;
    const killed = appKilled();
    g.now += 500;
    void a.writeExitSave(g);
    killed.mockRestore();
    const b = await openApp();
    expect(JSON.parse((await b.readSlot(id))!).now).toBe(g.now);
  });

  it('a cópia de saída some quando o banco confirma, e nunca vence um save mais novo', async () => {
    const a = await openApp();
    const g = mkGame();
    await a.writeActive(g);
    const id = a.activeSlotId()!;
    g.now += 10;
    await a.writeExitSave(g);
    expect([...mem.keys()].some((k) => k.includes(':saida:'))).toBe(false);
    // sobra velha (seq baixo) não pode voltar o jogo no tempo
    mem.set(`${P}:saida:${id}`, 'j1:1|' + JSON.stringify({ velho: true }));
    const b = await openApp();
    expect(JSON.parse((await b.readSlot(id))!).now).toBe(g.now);
  });

  it('save maior que o localStorage cabe na cópia de saída compactada', async () => {
    const a = await openApp();
    const g = mkGame();
    await a.writeActive(g);
    const id = a.activeSlotId()!;
    (g as unknown as { extra: string }).extra = 'é🧑x'.repeat(700_000); // JSON passa de 5 M caracteres
    expect(a.serializeGame(g).length).toBeGreaterThan(limit);
    const killed = appKilled();
    void a.writeExitSave(g);
    killed.mockRestore();
    const b = await openApp();
    const back = JSON.parse((await b.readSlot(id))!);
    expect(back.extra).toBe((g as unknown as { extra: string }).extra);
  });

  it('banco cheio: grava no espaço antigo e a versão mais nova vence ao reabrir', async () => {
    const a = await openApp();
    const g = mkGame();
    await a.writeActive(g);
    const id = a.activeSlotId()!;
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('cheio', 'QuotaExceededError'); });
    g.now += 77;
    expect(await a.writeActive(g)).toBe(true);
    put.mockRestore();
    const b = await openApp();
    expect(JSON.parse((await b.readSlot(id))!).now).toBe(g.now);
    expect(mem.has(`${P}:slot:${id}`)).toBe(false); // voltou para o banco
  });

  it('se o sistema apagar o banco, o jogo volta do backup', async () => {
    const a = await openApp();
    const g = mkGame();
    await a.writeActive(g);
    const id = a.activeSlotId()!;
    const t = g.now;
    g.now += 5; await a.writeActive(g);
    await a.readBackup(id);
    globalThis.indexedDB = new IDBFactory();
    const b = await openApp();
    expect(JSON.parse((await b.readSlot(id))!).now).toBe(t);
  });

  it('sem banco disponível o jogo continua salvando do jeito antigo', async () => {
    (globalThis as { indexedDB?: unknown }).indexedDB = undefined;
    const a = await openApp();
    const g = mkGame();
    expect(await a.writeActive(g)).toBe(true);
    expect(mem.has(`${P}:slot:${a.activeSlotId()}`)).toBe(true);
    expect(a.savesBlocked()).toBe(false);
  });

  it('banco que já tinha saves e não abriu: avisa em vez de abrir versão velha', async () => {
    const a = await openApp();
    const g = mkGame();
    await a.writeActive(g);
    g.now += 5; await a.writeActive(g);
    const id = a.activeSlotId()!;
    await a.readBackup(id);
    (globalThis as { indexedDB?: unknown }).indexedDB = undefined;
    const b = await openApp();
    expect(b.savesBlocked()).toBe(true);
    expect(await b.readSlot(id)).toBeNull();
    expect(b.listSlots()).toHaveLength(1);
  });

  it('excluir apaga o save e o backup do banco', async () => {
    const a = await openApp();
    await a.writeActive(mkGame());
    const id = a.activeSlotId()!;
    const other = (await a.duplicateSlot(id))!;
    a.deleteSlot(id);
    const b = await openApp();
    expect(await b.readSlot(id)).toBeNull();
    expect(b.hasBackup(id)).toBe(false);
    expect(await b.readSlot(other)).not.toBeNull();
  });
});
