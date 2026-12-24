import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { splitIcon, visibleTabs } from '../components/ui';
import { DEFAULTS, sanitize, useMenuPrefs } from '../menuPrefs';
import { Tip } from '../tips';

describe('abas enxutas', () => {
  it('separa o emoji do nome', () => {
    expect(splitIcon('⚽ Jogos')).toEqual(['⚽', 'Jogos']);
    expect(splitIcon('🎟️ Ingressos')).toEqual(['🎟️', 'Ingressos']);
    expect(splitIcon('👩‍🦰 Feminino, Sub-20')).toEqual(['👩‍🦰', 'Feminino, Sub-20']);
    expect(splitIcon('🇧🇷 Seleções')).toEqual(['🇧🇷', 'Seleções']);
    expect(splitIcon('Vida pessoal')).toEqual([null, 'Vida pessoal']);
    expect(splitIcon('1º turno')).toEqual([null, '1º turno']);
  });
  it('a aba ativa nunca fica escondida e "Mais" nunca guarda uma só', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];
    expect(visibleTabs(ids, 'a', 3)).toEqual(['a', 'b', 'c']);
    expect(visibleTabs(ids, 'e', 3)).toEqual(['a', 'b', 'e']);
    expect(visibleTabs(ids.slice(0, 4), 'a', 3)).toHaveLength(4);
  });
});

describe('Início enxuto', () => {
  it('chega uma vez a quem nunca mexeu e respeita quem escolheu', () => {
    const old = { home: { order: DEFAULTS.home.order, hidden: [] } };
    expect(sanitize(old).home.hidden).toEqual(DEFAULTS.home.hidden);
    expect(sanitize({ ...old, home: { ...old.home, hidden: ['rotina'] } }).home.hidden).toEqual(['rotina']);
    // depois de aplicado, mostrar tudo de novo continua valendo
    expect(sanitize({ ...old, homeV: DEFAULTS.homeV }).home.hidden).toEqual([]);
  });
});

describe('explicações sob demanda', () => {
  it('ficam escondidas até ligar o "?"', () => {
    expect(renderToStaticMarkup(<Tip>explica</Tip>)).toBe('');
    // renderToStaticMarkup lê o estado inicial da store
    Object.assign(useMenuPrefs.getInitialState(), { tips: true });
    expect(renderToStaticMarkup(<Tip className="tiny">explica</Tip>)).toContain('explica');
    Object.assign(useMenuPrefs.getInitialState(), { tips: false });
  });
});
