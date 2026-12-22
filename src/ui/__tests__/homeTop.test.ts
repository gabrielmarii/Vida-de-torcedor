import { describe, expect, it } from 'vitest';
import { sceneOf, whenLabel } from '../components/HomeTop';
import { DAY, HOUR, mk } from '../../engine/time';

describe('Início (visual Quarto)', () => {
  it('a cena acompanha o que o personagem está fazendo', () => {
    expect(sceneOf('sono', 150, 'corinthians')?.id).toBe('dormindo');
    expect(sceneOf('livre', 9 * 60, 'corinthians')?.id).toBe('dia');
    expect(sceneOf('livre', 21 * 60, 'corinthians')?.id).toBe('noite');
    expect(sceneOf('viagem', 600, 'palmeiras')?.id).toBe('viagem');
    expect(sceneOf('jogo', 1200, 'corinthians', true)?.id).toBe('arquibancada');
    expect(sceneOf('jogo', 1200, 'corinthians')?.id).toBe('noite'); // vendo pela TV
  });
  it('outros clubes nunca veem o quarto do Corinthians', () => {
    for (const k of ['sono', 'livre', 'jogo']) expect(sceneOf(k, 600, 'palmeiras', k === 'jogo')).toBeNull();
  });
  it('data do jogo: hoje, amanhã ou dia da semana', () => {
    const now = mk(2027, 1, 11) + 9 * HOUR;
    expect(whenLabel(now + 2 * HOUR, now)).toMatch(/^Hoje • 11/);
    expect(whenLabel(now + DAY, now)).toMatch(/^Amanhã • /);
    expect(whenLabel(now + 5 * DAY, now)).toMatch(/16\/01 • /);
  });
});
