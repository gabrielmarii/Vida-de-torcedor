import { describe, expect, it } from 'vitest';
import { NAV_INDEX, entryByKey, entryKey, searchNav } from '../navIndex';
import { DEFAULTS, HOME_CARDS, sanitize, useMenuPrefs } from '../menuPrefs';
import { groupNotifications } from '../components/NotificationsPanel';
import type { Notification } from '../../engine/types';
import { DAY } from '../../engine/time';

describe('busca global', () => {
  it('acha sem acento e por palavra-chave', () => {
    expect(searchNav('calendario').some((e) => e.tab === 'calendario')).toBe(true);
    expect(searchNav('hotel')[0].sub).toBe('hospedagem');
    expect(searchNav('pix').some((e) => e.sub === 'banco')).toBe(true);
    expect(searchNav('xyzxyz')).toEqual([]);
    expect(searchNav('   ')).toEqual([]);
  });
  it('chaves são únicas e voltam à entrada', () => {
    const keys = NAV_INDEX.map(entryKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(entryByKey('viagens/aluguel')?.label).toBe('Aluguel de carro');
  });
});

describe('preferências do menu', () => {
  it('sanitize completa ordem e ignora lixo', () => {
    const p = sanitize({ home: { order: ['rotina', 'inexistente'], hidden: ['estado', 'x'] }, a11y: { scale: 999 }, favs: [1, 'a/b'] });
    expect(p.home.order[0]).toBe('rotina');
    expect(p.home.order.length).toBe(HOME_CARDS.length);
    expect(p.home.hidden).toEqual(['estado']);
    expect(p.a11y.scale).toBe(100);
    expect(p.favs).toEqual(['a/b']);
    expect(sanitize(null)).toEqual(DEFAULTS);
  });
  it('favoritos, esconder e reordenar dentro da coluna', () => {
    const s = useMenuPrefs.getState();
    s.toggleFav('time/ingressos');
    expect(useMenuPrefs.getState().favs).toContain('time/ingressos');
    s.toggleFav('time/ingressos');
    expect(useMenuPrefs.getState().favs).not.toContain('time/ingressos');
    s.setHidden('rotina', true);
    expect(useMenuPrefs.getState().home.hidden).toContain('rotina');
    s.resetHome();
    s.moveCard('rotina', -1);
    const o = useMenuPrefs.getState().home.order;
    expect(o.indexOf('rotina')).toBeLessThan(o.indexOf('atalhos'));
    expect(o.indexOf('diadejogo')).toBe(0); // coluna principal intacta
    s.resetHome();
  });
});

describe('notificações agrupadas', () => {
  const n = (id: string, t: number, title: string): Notification => ({ id, t, title, body: 'b', kind: 'info', read: false });
  it('agrupa por dia e junta repetidas', () => {
    const now = 100 * DAY + 12 * 3600_000;
    const g = groupNotifications([n('1', now, 'A'), n('2', now - 1000, 'A'), n('3', now - 2000, 'B'), n('4', now - DAY, 'C')], now);
    expect(g.map((x) => x.label)).toEqual(['Hoje', 'Ontem']);
    expect(g[0].items.map((i) => i.count)).toEqual([2, 1]);
  });
});
