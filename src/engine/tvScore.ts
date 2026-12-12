import type { Fixture } from './types';
import { hasGloboScore } from './globoClock';

/** Qual placar de TV aparece no canto do campo (null = só o placar antigo). */
export type TvScoreKind = 'paulista' | 'libertadores' | 'sulamericana' | 'recopa' | 'supercopa' | 'globo' | 'sportv' | 'band';
export type GloboLook = '2015' | '2018' | '2025';
export const GLOBO_LOOKS: GloboLook[] = ['2015', '2018', '2025'];

export function tvScoreKind(f: Pick<Fixture, 'comp' | 'group' | 'broadcast'>): TvScoreKind | null {
  if (f.comp === 'estadual' && f.group === 'SP') return 'paulista';
  if (f.comp === 'libertadores' || f.comp === 'sulamericana' || f.comp === 'recopa' || f.comp === 'supercopa') return f.comp;
  const b = f.broadcast ?? [];
  if (hasGloboScore(b)) return 'globo';
  if (b.includes('Band')) return 'band';
  if (b.includes('SporTV') || b.includes('Premiere')) return 'sportv'; // Premiere usa o modelo do SporTV
  return null;
}

/** Cor do placar da Globo 2015 por competição (paleta do pacote). */
const COMP_COLOR: Record<string, string> = {
  brasileirao: '#009ddc', copa: '#12a64a', libertadores: '#e8b52f', sulamericana: '#ff7a14',
  mundial: '#03379b', intercontinental: '#a22c97', supercopa: '#a22c97', estadual: '#f00038',
};
export const globo2015Color = (comp: string) => COMP_COLOR[comp] ?? '#f00038';

const KEY = 'minha-vida-meu-futebol:placar-globo';
export function getGloboLook(): GloboLook {
  try { const v = localStorage.getItem(KEY); return v === '2015' || v === '2018' ? v : '2025'; } catch { return '2025'; }
}
export function setGloboLook(v: GloboLook) {
  try { localStorage.setItem(KEY, v); } catch { /* vale só nesta sessão */ }
}
