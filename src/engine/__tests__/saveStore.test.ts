import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame } from '../newGame';
import { mk } from '../time';

const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, String(v)); }, removeItem: (k: string) => { mem.delete(k); },
  clear: () => mem.clear(), key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size; },
} as Storage;

const mkGame = (firstName: string) => createGame({ firstName, lastName: 'T', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil', avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm', personality: 'equilibrado', education: 'superior' } as never);

/** App aberto antes: fechar de verdade para o salvamento automático dele não gravar por cima do próximo. */
let close = () => {};
async function openApp() {
  close();
  vi.resetModules();
  const store = await import('../../store/gameStore');
  const saves = await import('../../store/saves');
  close = () => store.useGame.setState({ game: null });
  await store.bootGame();
  return { ...store, saves, name: () => store.useGame.getState().game?.character.firstName };
}

describe('jogo aberto com o save no banco', () => {
  beforeEach(() => { close(); mem.clear(); globalThis.indexedDB = new IDBFactory(); });

  it('reabre o app no jogo em que parou', async () => {
    const a = await openApp();
    expect(a.name()).toBeUndefined();
    a.useGame.getState().setGame(mkGame('Ana'));
    expect(await a.saveNow()).toBe(true);
    expect((await openApp()).name()).toBe('Ana');
  });

  it('troca de jogo guardando o atual, e começa outro sem misturar', async () => {
    const a = await openApp();
    a.useGame.getState().setGame(mkGame('Ana'));
    await a.saveNow();
    const ana = a.saves.activeSlotId()!;
    a.startNewSlot();
    a.useGame.getState().setGame(mkGame('Bia'));
    await a.saveNow();
    a.useGame.getState().act((s) => { s.finance.balance = 4321; });
    expect(await a.switchSlot(ana)).toBe(true);
    expect(a.name()).toBe('Ana');
    const bia = a.saves.listSlots().find((s) => s.id !== ana)!;
    expect(JSON.parse((await a.saves.readSlot(bia.id))!).finance.balance).toBe(4321);
  });

  it('restaurar o backup não é desfeito por um salvamento automático no meio', async () => {
    const a = await openApp();
    a.useGame.getState().setGame(mkGame('Ana'));
    a.useGame.getState().act((s) => { s.finance.balance = 111; });
    await a.saveNow();
    a.useGame.getState().act((s) => { s.finance.balance = 222; });
    await a.saveNow(); // o backup guarda a versão com 111
    const restoring = a.restoreSlot(a.saves.activeSlotId()!);
    void a.saveNow(); // autosave disparado durante a restauração
    expect(await restoring).toBe(true);
    expect(a.useGame.getState().game!.finance.balance).toBe(111);
    expect((await openApp()).useGame.getState().game!.finance.balance).toBe(111);
  });

  it('importa como jogo novo e abre', async () => {
    const a = await openApp();
    a.useGame.getState().setGame(mkGame('Ana'));
    const txt = a.exportSave();
    expect(await a.importSave(txt)).toBe(true);
    expect(a.saves.listSlots()).toHaveLength(2);
    expect(await a.importSave('lixo')).toBe(false);
  });
});
