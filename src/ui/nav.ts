import { create } from 'zustand';

export type TabId = 'inicio' | 'calendario' | 'time' | 'trabalho' | 'social' | 'telefone' | 'viagens' | 'financas' | 'compras' | 'perfil';

interface Nav {
  tab: TabId;
  sub: string | null; // sub-aba
  params: Record<string, string>;
  go: (tab: TabId, sub?: string | null, params?: Record<string, string>) => void;
}

export const useNav = create<Nav>((set) => ({
  tab: 'inicio',
  sub: null,
  params: {},
  go: (tab, sub = null, params = {}) => {
    set({ tab, sub, params });
    window.scrollTo({ top: 0 });
  },
}));
