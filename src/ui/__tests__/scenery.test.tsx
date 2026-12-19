import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { Scenery } from '../components/Scenery';
import { sceneFor, setScenery, getScenery } from '../scenery';
import type { TabId } from '../nav';

const TABS: TabId[] = ['inicio', 'calendario', 'time', 'trabalho', 'social', 'telefone', 'viagens', 'financas', 'compras', 'perfil'];

describe('Fundos ilustrados', () => {
  it('toda aba tem cena e renderiza SVG', () => {
    for (const t of TABS) {
      const html = renderToString(<Scenery tab={t} />);
      expect(html).toContain(`data-scene="${sceneFor(t)}"`);
      expect(html).toContain('<svg');
    }
  });
  it('liga por padrão e persiste o desligar', () => {
    expect(getScenery()).toBe(true);
    setScenery(false);
    expect(getScenery()).toBe(false);
    setScenery(true);
  });
});
