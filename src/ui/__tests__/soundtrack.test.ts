import { describe, expect, it } from 'vitest';
import { trackFor, loadPrefs } from '../../audio/soundtrack';

describe('trilha sonora', () => {
  it('mapeia campeonato → áudio', () => {
    expect(trackFor('paulistao')).toBe('paulistao');
    expect(trackFor('estaduais', 'RJ')).toMatch(/^estadual[1-6]$/);
    expect(trackFor('estaduais', 'RJ')).toBe(trackFor('estaduais', 'RJ'));
    for (const c of ['brasileirao', 'copa', 'supercopa'] as const) expect(trackFor(c)).toBe('brasil');
    for (const c of ['libertadores', 'sulamericana', 'recopa', 'intercontinental', 'mundial'] as const) expect(trackFor(c)).toBe(c);
    expect(trackFor(undefined)).toBeUndefined();
  });
  it('padrão desligado', () => { expect(loadPrefs().on).toBe(false); });
});
