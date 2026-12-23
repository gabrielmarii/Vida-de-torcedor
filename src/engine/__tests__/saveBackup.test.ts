import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame } from '../newGame';
import { mk } from '../time';
import { BACKUP_EVERY_MS, addSlotFromJson, activeSlotId, compactStorage, hasBackup, packText, readBackup, readSlot, restoreBackup, storageUsage, unpackText, writeActive } from '../../store/saves';
import { clearErrors, errorReport, logError, readErrors } from '../../store/errorLog';

const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => { mem.set(k, String(v)); },
  removeItem: (k: string) => { mem.delete(k); },
  clear: () => mem.clear(),
  key: (i: number) => [...mem.keys()][i] ?? null,
  get length() { return mem.size; },
} as Storage;

const mkGame = () => createGame({ firstName: 'B', lastName: 'K', birth: mk(1997, 3, 2), homeCityId: 'itapetininga', country: 'Brasil', avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: 'aux-adm', personality: 'equilibrado', education: 'superior' } as never);

describe('backup automático e uso do armazenamento', () => {
  beforeEach(() => { mem.clear(); clearErrors(); });

  it('faz backup do save anterior só a cada 10 min e restaura sem perder o atual', async () => {
    const g = mkGame();
    expect(await writeActive(g)).toBe(true);
    const id = activeSlotId()!;
    expect(hasBackup(id)).toBe(false);
    g.now += 100;
    expect(await writeActive(g)).toBe(true); // 1º backup: guarda a versão anterior
    expect(hasBackup(id)).toBe(true);
    const nowAtBackup = JSON.parse((await readBackup(id))!).now;
    expect(nowAtBackup).toBe(g.now - 100);
    g.now += 100;
    expect(await writeActive(g)).toBe(true); // dentro dos 10 min: backup não muda
    expect(JSON.parse((await readBackup(id))!).now).toBe(nowAtBackup);
    expect(await restoreBackup(id)).toBe(true);
    expect(JSON.parse((await readSlot(id))!).now).toBe(nowAtBackup);
    expect(JSON.parse((await readBackup(id))!).now).toBe(g.now); // o save que estava aberto virou backup
    void BACKUP_EVERY_MS;
  });

  it('renova o backup depois de 10 min', async () => {
    vi.useFakeTimers();
    try {
      const g = mkGame();
      await writeActive(g);
      const id = activeSlotId()!;
      g.now += 1; await writeActive(g);
      g.now += 1; vi.setSystemTime(Date.now() + BACKUP_EVERY_MS + 1000); await writeActive(g);
      expect(JSON.parse((await readBackup(id))!).now).toBe(g.now - 1);
    } finally { vi.useRealTimers(); }
  });

  it('mede o uso e compacta o que está em JSON puro', async () => {
    const g = mkGame();
    await writeActive(g);
    const id = activeSlotId()!;
    const other = (await addSlotFromJson((await readSlot(id))!, g))!; // slot inativo, JSON puro
    const before = storageUsage();
    expect(before.pct).toBeGreaterThan(0);
    expect(await compactStorage()).toBeGreaterThan(0);
    expect(storageUsage().used).toBeLessThan(before.used);
    expect(mem.get(`minha-vida-meu-futebol:slot:${other}`)!.startsWith('lz1:')).toBe(true);
  });

  it('exporta comprimido e importa os dois formatos', () => {
    const json = JSON.stringify({ a: 1, texto: 'x'.repeat(5000) });
    const packed = packText(json);
    expect(packed.length).toBeLessThan(json.length / 4);
    expect(unpackText(packed)).toBe(json);
    expect(unpackText(`  ${json}\n`)).toBe(json);
  });
});

describe('relatório de erros', () => {
  beforeEach(() => { mem.clear(); });
  it('guarda os últimos 30, junta rajadas e monta o relatório', () => {
    logError('tela', new Error('boom'));
    logError('tela', new Error('boom')); // rajada: ignorado
    expect(readErrors()).toHaveLength(1);
    for (let i = 0; i < 40; i++) logError('janela', `erro ${i}`);
    expect(readErrors().length).toBeLessThanOrEqual(30);
    expect(errorReport(['x'])).toContain('erro 39');
    clearErrors();
    expect(errorReport()).toContain('Nenhum erro registrado.');
  });
});
