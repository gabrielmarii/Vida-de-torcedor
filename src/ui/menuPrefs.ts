import { create } from 'zustand';

/**
 * Preferências de menu e tela. Ficam no aparelho (não fazem parte do save do jogo),
 * como o tema: favoritos, cartões do Início, acessibilidade e tutorial visto.
 */
const KEY = 'minha-vida-meu-futebol:menu';

export type FontScale = 100 | 115 | 130;
export interface HomeLayout { order: string[]; hidden: string[] }
export interface A11y { scale: FontScale; contrast: boolean; motion: boolean }
export interface MenuPrefs {
  favs: string[]; // chaves "tab/sub"
  home: HomeLayout;
  a11y: A11y;
  tutorialSeen: boolean;
  gameStrip: boolean; // faixa "Ir ao jogo" em todas as telas
  tips: boolean; // explicações à vista (o "?" liga e desliga)
  homeV: number; // versão do Início padrão já aplicada
}

export const HOME_CARDS: { id: string; label: string; col: 'main' | 'side' }[] = [
  { id: 'hoje', label: 'Próximo passo', col: 'main' },
  { id: 'diadejogo', label: 'Dia de jogo', col: 'main' },
  { id: 'clima', label: 'Clima do clube', col: 'main' },
  { id: 'crises', label: 'Avisos de amizades', col: 'main' },
  { id: 'proximo', label: 'Próximo jogo', col: 'main' },
  { id: 'atalhos', label: 'Atalhos (ingressos, viagens, tabela)', col: 'side' },
  { id: 'rotina', label: 'Rotina rápida', col: 'side' },
  { id: 'metas', label: 'Metas de longo prazo', col: 'side' },
  { id: 'carreira', label: 'Carreira', col: 'side' },
  { id: 'estado', label: 'Como você está', col: 'side' },
];

/** Início enxuto: estes repetem o que já está em outra tela. Voltam em "Personalizar". */
const HIDDEN_BY_DEFAULT = ['metas', 'carreira', 'estado'];
const HOME_VERSION = 2;

export const DEFAULTS: MenuPrefs = {
  favs: [],
  home: { order: HOME_CARDS.map((c) => c.id), hidden: HIDDEN_BY_DEFAULT },
  a11y: { scale: 100, contrast: false, motion: false },
  tutorialSeen: false,
  gameStrip: true,
  tips: false,
  homeV: HOME_VERSION,
};

export function sanitize(raw: unknown): MenuPrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<MenuPrefs>;
  const ids = HOME_CARDS.map((c) => c.id);
  const order = Array.isArray(r.home?.order) ? r.home!.order.filter((x) => ids.includes(x)) : [];
  for (const id of ids) if (!order.includes(id)) order.push(id);
  const hidden = Array.isArray(r.home?.hidden) ? r.home!.hidden.filter((x) => ids.includes(x)) : [];
  // quem nunca escolheu cartões recebe o Início enxuto uma vez; quem escolheu fica com a escolha
  const untouched = r.homeV !== HOME_VERSION && !hidden.length;
  const scale = r.a11y?.scale === 115 || r.a11y?.scale === 130 ? r.a11y.scale : 100;
  return {
    favs: Array.isArray(r.favs) ? r.favs.filter((x) => typeof x === 'string').slice(0, 24) : [],
    home: { order, hidden: untouched ? HIDDEN_BY_DEFAULT : hidden },
    a11y: { scale, contrast: !!r.a11y?.contrast, motion: !!r.a11y?.motion },
    tutorialSeen: !!r.tutorialSeen,
    gameStrip: r.gameStrip !== false,
    tips: !!r.tips,
    homeV: HOME_VERSION,
  };
}

function load(): MenuPrefs {
  try { return sanitize(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return sanitize(null); }
}
function save(p: MenuPrefs) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* sem armazenamento */ } }

interface Store extends MenuPrefs {
  toggleFav: (key: string) => void;
  setHidden: (id: string, hidden: boolean) => void;
  moveCard: (id: string, dir: -1 | 1) => void;
  resetHome: () => void;
  setA11y: (a: Partial<A11y>) => void;
  setTutorialSeen: (v: boolean) => void;
  setGameStrip: (v: boolean) => void;
  setTips: (v: boolean) => void;
}

const pick = (s: Store): MenuPrefs => ({ favs: s.favs, home: s.home, a11y: s.a11y, tutorialSeen: s.tutorialSeen, gameStrip: s.gameStrip, tips: s.tips, homeV: s.homeV });

export const useMenuPrefs = create<Store>((set, get) => {
  const commit = (patch: Partial<MenuPrefs>) => { set(patch); save(pick(get())); applyA11y(get().a11y); };
  return {
    ...load(),
    toggleFav: (key) => { const f = get().favs; commit({ favs: f.includes(key) ? f.filter((x) => x !== key) : [...f, key].slice(-24) }); },
    setHidden: (id, hidden) => { const h = get().home; commit({ home: { ...h, hidden: hidden ? [...new Set([...h.hidden, id])] : h.hidden.filter((x) => x !== id) } }); },
    moveCard: (id, dir) => {
      const h = get().home;
      const col = HOME_CARDS.find((c) => c.id === id)?.col;
      const same = h.order.filter((x) => HOME_CARDS.find((c) => c.id === x)?.col === col);
      const i = same.indexOf(id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= same.length) return;
      [same[i], same[j]] = [same[j], same[i]];
      let k = 0;
      commit({ home: { ...h, order: h.order.map((x) => (HOME_CARDS.find((c) => c.id === x)?.col === col ? same[k++] : x)) } });
    },
    resetHome: () => commit({ home: DEFAULTS.home }),
    setA11y: (a) => commit({ a11y: { ...get().a11y, ...a } }),
    setTutorialSeen: (v) => commit({ tutorialSeen: v }),
    setGameStrip: (v) => commit({ gameStrip: v }),
    setTips: (v) => commit({ tips: v }),
  };
});

/** Aplica fonte maior, alto contraste e menos movimento no documento. */
export function applyA11y(a: A11y = useMenuPrefs.getState().a11y) {
  if (typeof document === 'undefined') return;
  const el = document.documentElement;
  el.dataset.fs = String(a.scale);
  el.style.setProperty('--ui-zoom', String(a.scale / 100));
  if (a.contrast) el.dataset.contrast = 'high'; else delete el.dataset.contrast;
  if (a.motion) el.dataset.motion = 'reduce'; else delete el.dataset.motion;
}
