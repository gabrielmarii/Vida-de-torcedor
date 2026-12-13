// Fundo de cada jogo conforme o campeonato (cores inspiradas nas identidades de cada
// competição; só estilo simulado). As paletas ficam em ui/compBackdrop.css.
import type { Fixture } from '../engine/types';

export type BackdropId = 'estaduais' | 'paulistao' | 'brasileirao' | 'copa' | 'supercopa' | 'recopa' | 'libertadores' | 'sulamericana' | 'intercontinental' | 'mundial';

export function backdropIdFor(f: Pick<Fixture, 'comp' | 'group'>): BackdropId {
  switch (f.comp) {
    case 'estadual': return f.group === 'SP' ? 'paulistao' : 'estaduais';
    case 'brasileirao': case 'serie-b': return 'brasileirao';
    default: return f.comp as BackdropId;
  }
}

/** Props prontas para espalhar num container: classe + atributo que ativam o fundo. */
export function backdropProps(f: Pick<Fixture, 'comp' | 'group'>) {
  return { 'data-cb': backdropIdFor(f) } as const;
}
