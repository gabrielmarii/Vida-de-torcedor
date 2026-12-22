import { describe, expect, it, vi, beforeEach } from 'vitest';

const store: Record<string, string> = {};
vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } });
const vib = vi.fn();
vi.stubGlobal('navigator', { vibrate: vib });
vi.stubGlobal('document', { hidden: false });

const { buzz, getTouchPrefs, setTouchPrefs, _resetTouchForTests } = await import('../../audio/haptics');
const { neighborTab, swipeDir } = await import('../touch');

const fake = (on: boolean) => ({ classList: { contains: (c: string) => on && c === 'on' }, getAttribute: () => null }) as unknown as HTMLElement;

describe('toque e vibração', () => {
  beforeEach(() => { for (const k of Object.keys(store)) delete store[k]; _resetTouchForTests(); vib.mockClear(); });
  it('vibra e respeita a opção de desligar', () => {
    buzz('gol');
    expect(vib).toHaveBeenCalledTimes(1);
    setTouchPrefs({ vibrate: false });
    vib.mockClear();
    buzz('gol');
    expect(vib).not.toHaveBeenCalled();
    expect(getTouchPrefs().vibrate).toBe(false);
    expect(JSON.parse(store['minha-vida-meu-futebol:toque']).vibrate).toBe(false);
  });
  it('só aceita deslize lateral rápido e decidido', () => {
    expect(swipeDir(-140, 10, 200)).toBe(1);
    expect(swipeDir(140, -20, 200)).toBe(-1);
    expect(swipeDir(-140, 120, 200)).toBe(0); // rolando a tela
    expect(swipeDir(-50, 0, 100)).toBe(0);
    expect(swipeDir(-200, 0, 1500)).toBe(0);
  });
  it('acha a aba vizinha', () => {
    const l = [fake(false), fake(true), fake(false)];
    expect(neighborTab(l, 1)).toBe(l[2]);
    expect(neighborTab(l, -1)).toBe(l[0]);
    expect(neighborTab([fake(true)], 1)).toBeUndefined();
  });
});
