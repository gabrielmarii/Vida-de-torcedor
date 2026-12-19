// Fundos ilustrados atrás das telas (SVG inline, sem imagens). Preferência guardada no aparelho (não entra no save).
import type { TabId } from './nav';

const KEY = 'minha-vida-meu-futebol:fundos';

export type SceneId = 'estadio' | 'gramado' | 'escritorio' | 'cidade' | 'viagem' | 'financas' | 'loja' | 'perfil';

/** Cena de cada tela principal. */
export function sceneFor(tab: TabId): SceneId {
  switch (tab) {
    case 'inicio': case 'calendario': return 'estadio';
    case 'time': return 'gramado';
    case 'trabalho': return 'escritorio';
    case 'social': case 'telefone': return 'cidade';
    case 'viagens': return 'viagem';
    case 'financas': return 'financas';
    case 'compras': return 'loja';
    default: return 'perfil';
  }
}

export function getScenery(): boolean {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}

export function applyScenery(on: boolean = getScenery()) {
  if (typeof document === 'undefined') return;
  const r = document.documentElement;
  if (on) r.dataset.fundos = '1'; else delete r.dataset.fundos;
}

export function setScenery(on: boolean) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* vale só nesta sessão */ }
  applyScenery(on);
}
