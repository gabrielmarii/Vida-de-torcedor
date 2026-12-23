import { beforeEach, describe, expect, it } from 'vitest';
import { createGame } from '../newGame';
import { mk } from '../time';
import { activeSlotId, listSlots, readSlot, writeActive } from '../../store/saves';

const mem = new Map<string, string>();
const LIMIT = 600_000; // cota pequena (em caracteres) para forçar o fallback
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => {
    let total = v.length; for (const [kk, vv] of mem) if (kk !== k) total += vv.length;
    if (total > LIMIT) throw new Error('QuotaExceededError');
    mem.set(k, String(v));
  },
  removeItem: (k: string) => { mem.delete(k); },
  clear: () => mem.clear(), key: () => null, get length() { return mem.size; },
} as Storage;

describe('save com cota estourada', () => {
  beforeEach(() => mem.clear());
  it('comprime em vez de falhar e lê de volta igual; dois slots cabem', async () => {
    const g = createGame({ firstName: 'T', lastName: 'L', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil', avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm', personality: 'equilibrado', education: 'superior' } as never);
    expect(await writeActive(g)).toBe(true);
    const id = activeSlotId()!;
    const back = JSON.parse((await readSlot(id))!);
    expect(back.character.firstName).toBe('T');
    g.now += 60;
    expect(await writeActive(g)).toBe(true);
    expect(JSON.parse((await readSlot(id))!).now).toBe(g.now);
    expect(listSlots()).toHaveLength(1);
  });
});
