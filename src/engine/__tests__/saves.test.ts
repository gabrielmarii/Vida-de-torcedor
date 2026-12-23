import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { mk } from '../time';
import { LEGACY_KEY, MAX_SLOTS, activeSlotId, deleteSlot, duplicateSlot, listSlots, migrateLegacy, readSlot, renameSlot, setActiveSlot, writeActive } from '../../store/saves';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Lima', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm',
  personality: 'equilibrado', education: 'superior',
};

const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => { mem.set(k, String(v)); },
  removeItem: (k: string) => { mem.delete(k); },
  clear: () => mem.clear(),
  key: () => null,
  get length() { return mem.size; },
} as Storage;

describe('vários saves', () => {
  beforeEach(() => localStorage.clear());

  it('migra o save único antigo para o slot Jogo 1 sem perder nada', async () => {
    const g = createGame(input);
    const raw = JSON.stringify(g);
    localStorage.setItem(LEGACY_KEY, raw);
    await migrateLegacy();
    expect(localStorage.getItem(LEGACY_KEY)).toBeNull();
    const [s] = listSlots();
    expect(s.name).toBe('Jogo 1');
    expect(activeSlotId()).toBe(s.id);
    expect(await readSlot(s.id)).toBe(raw);
    await migrateLegacy(); // idempotente
    expect(listSlots()).toHaveLength(1);
  });

  it('autosave cria slot e grava no slot ativo; trocar de slot não mistura jogos', async () => {
    const a = createGame(input);
    expect(await writeActive(a)).toBe(true);
    const idA = activeSlotId()!;
    setActiveSlot(null);
    const b = createGame({ ...input, firstName: 'Outro', clubId: 'palmeiras' });
    expect(await writeActive(b)).toBe(true);
    const idB = activeSlotId()!;
    expect(idB).not.toBe(idA);
    b.finance.balance = 123;
    await writeActive(b);
    expect(JSON.parse((await readSlot(idA))!).character.firstName).toBe('Teste');
    expect(JSON.parse((await readSlot(idB))!).finance.balance).toBe(123);
    expect(listSlots().find((s) => s.id === idB)!.balance).toBe(123);
  });

  it('renomear, duplicar, excluir e limite de slots', async () => {
    await writeActive(createGame(input));
    const id = activeSlotId()!;
    renameSlot(id, '  Minha vida  ');
    expect(listSlots()[0].name).toBe('Minha vida');
    const copy = (await duplicateSlot(id))!;
    expect(await readSlot(copy)).toBe(await readSlot(id));
    deleteSlot(id);
    expect(activeSlotId()).toBeNull();
    expect(await readSlot(id)).toBeNull();
    expect(listSlots().map((s) => s.id)).toEqual([copy]);
    for (let i = listSlots().length; i < MAX_SLOTS; i++) await duplicateSlot(copy);
    expect(listSlots()).toHaveLength(MAX_SLOTS);
    expect(await duplicateSlot(copy)).toBeNull();
  });
});
