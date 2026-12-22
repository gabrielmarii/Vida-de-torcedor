import { describe, expect, it } from 'vitest';
import { createGame } from '../newGame';
import { mk, HOUR } from '../time';
import { buildReminders, nextGameWidget, realDelayMin, reminderId } from '../nativeReminders';
import { ensureAlarms } from '../roundAgenda';

const mkG = () => createGame({ firstName: 'D', lastName: 'T', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil', avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId: null, personality: 'equilibrado', education: 'medio' } as never);

describe('avisos nativos', () => {
  it('converte horas do jogo em minutos reais pelo ritmo', () => {
    expect(realDelayMin(24 * HOUR, 10)).toBe(240);
    expect(realDelayMin(0, 10)).toBe(1);
    expect(realDelayMin(1e12 * HOUR, 60)).toBe(14 * 24 * 60);
  });
  it('id é estável e inteiro positivo', () => {
    expect(reminderId('f:1@60')).toBe(reminderId('f:1@60'));
    expect(reminderId('f:1@60')).not.toBe(reminderId('f:1@180'));
    expect(reminderId('x')).toBeGreaterThan(0);
  });
  it('agenda no futuro, em ordem, e respeita alarmes desligados', () => {
    const g = mkG();
    const now = 1_000_000;
    const list = buildReminders(g, now, 10);
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((r) => r.at > now)).toBe(true);
    expect(list.map((r) => r.at)).toEqual([...list.map((r) => r.at)].sort((a, b) => a - b));
    expect(list[0].title).toContain('Corinthians');
    ensureAlarms(g).on = false;
    expect(buildReminders(g, now, 10)).toEqual([]);
  });
  it('widget mostra o próximo jogo do seu time', () => {
    const w = nextGameWidget(mkG());
    expect(w.title).toMatch(/ x /);
    expect(w.title).toContain('Corinthians');
    expect(w.when).toMatch(/falta/);
  });
});
