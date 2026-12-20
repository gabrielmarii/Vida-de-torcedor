import type { Fixture } from './types';
import { isEuroComp } from '../data/euro';
import { hasGloboScore } from './globoClock';

/** Qual placar de TV aparece no canto do campo (null = só o placar antigo). */
export type TvScoreKind = 'paulista' | 'champions' | 'libertadores' | 'sulamericana' | 'recopa' | 'supercopa' | 'globo' | 'sportv' | 'band' | 'selecao' | 'euro';

export function tvScoreKind(f: Pick<Fixture, 'comp' | 'group' | 'broadcast'>): TvScoreKind | null {
  if (f.comp === 'estadual' && f.group === 'SP') return 'paulista';
  if (f.comp === 'champions') return 'champions';
  if (f.comp === 'selecoes') return 'selecao';
  if (f.comp === 'super-uefa') return 'champions';
  if (isEuroComp(f.comp)) return 'euro';
  if (f.comp === 'libertadores' || f.comp === 'sulamericana' || f.comp === 'recopa' || f.comp === 'supercopa') return f.comp;
  const b = f.broadcast ?? [];
  if (hasGloboScore(b)) return 'globo';
  if (b.includes('Band')) return 'band';
  if (b.includes('SporTV') || b.includes('Premiere')) return 'sportv'; // Premiere usa o modelo do SporTV
  return null;
}
