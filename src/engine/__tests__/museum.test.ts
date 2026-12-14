import { describe, expect, it } from 'vitest';
import { MUSEUM } from '../../data/museum';
import { buildTimeline, clockLabel, scoreAt, museumList, ALL, minuteText } from '../museum';
import { CLUBS } from '../../data/clubs';

describe('Museu', () => {
  it('ids únicos e clubes existentes', () => {
    expect(new Set(MUSEUM.map((m) => m.id)).size).toBe(MUSEUM.length);
    for (const m of MUSEUM) for (const c of m.clubs) expect(CLUBS.some((x) => x.id === c)).toBe(true);
  });
  it('gols dos eventos batem com o placar final e linha do tempo é crescente', () => {
    for (const m of MUSEUM) {
      const t = buildTimeline(m);
      const gols = t.events.filter((e) => e.kind === 'gol');
      expect([gols.filter((e) => e.side === 'home').length, gols.filter((e) => e.side === 'away').length]).toEqual(m.score);
      expect(scoreAt(t, t.total)).toEqual(m.score);
      for (let i = 1; i < t.events.length; i++) expect(t.events[i].u).toBeGreaterThanOrEqual(t.events[i - 1].u);
      for (const e of t.events) expect(e.u).toBeLessThanOrEqual(t.total);
    }
  });
  it('relógio mostra acréscimos e prorrogação', () => {
    const fla = MUSEUM.find((m) => m.id === 'fla-cap-2022')!;
    const t = buildTimeline(fla);
    const g = t.events.find((e) => e.kind === 'gol')!;
    expect(clockLabel(t, g.u)).toBe('45+4\'');
    expect(minuteText(g)).toBe('45+4\'');
    const pal = buildTimeline(MUSEUM.find((m) => m.id === 'pal-fla-2021')!);
    expect(clockLabel(pal, pal.events[2].u)).toBe('95\'');
    expect(clockLabel(buildTimeline(MUSEUM.find((m) => m.id === 'pal-santos-2020')!), 1000)).toBe('90+9\'');
  });
  it('filtra por clube e põe o seu time primeiro', () => {
    const l = museumList({ club: ALL, comp: ALL, decade: ALL }, 'corinthians');
    expect(l[0].clubs).toContain('corinthians');
    expect(museumList({ club: 'corinthians', comp: 'mundial', decade: ALL }).length).toBe(2);
  });
});
