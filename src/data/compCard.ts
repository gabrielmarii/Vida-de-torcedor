// Cor do cartão de cada jogo na tela inicial nova: fundo vivo e tarja, por campeonato.
// Parte das mesmas identidades de compBackdrop.ts, em tons mais vivos (lá o fundo é a tela toda).
import type { Fixture } from '../engine/types';
import { backdropIdFor, type BackdropId } from './compBackdrop';

export interface CompCard {
  /** fundo do cartão, com texto branco */
  bg: string;
  /** tarja com o nome do campeonato e botão principal, com texto escuro */
  tag: string;
}

export const COMP_CARD: Record<BackdropId, CompCard> = {
  brasileirao: { bg: '#2a3bb0', tag: '#c8f23a' },
  libertadores: { bg: '#96600a', tag: '#f7c64f' },
  copa: { bg: '#157a3a', tag: '#ffc93a' },
  sulamericana: { bg: '#0b6bc4', tag: '#f4cf58' },
  estaduais: { bg: '#0f7a52', tag: '#7be08a' },
  paulistao: { bg: '#1c2fc4', tag: '#ff8a3d' },
  supercopa: { bg: '#6b5210', tag: '#e8c874' },
  recopa: { bg: '#0a5fa8', tag: '#c9d4e2' },
  intercontinental: { bg: '#0e6f67', tag: '#e0bf6a' },
  mundial: { bg: '#7d5a08', tag: '#f5cf6a' },
  champions: { bg: '#3a1fa0', tag: '#d79aff' },
  europa: { bg: '#a84400', tag: '#ffa04a' },
  conference: { bg: '#0c7a3c', tag: '#3de08a' },
  premier: { bg: '#5a1a99', tag: '#00ff85' },
  laliga: { bg: '#a32a16', tag: '#ff9473' },
  calcio: { bg: '#0a5ca8', tag: '#2ec4ff' },
  bundesliga: { bg: '#a80d20', tag: '#ff8f99' },
  ligue1: { bg: '#163f96', tag: '#e0f23a' },
  'liga-pt': { bg: '#0a7040', tag: '#ff8a80' },
  'copa-mundo': { bg: '#154cb0', tag: '#f4c430' },
  'copa-feminina': { bg: '#7b2cbf', tag: '#ffd23f' },
  'copa-america': { bg: '#0c705c', tag: '#ffcf3a' },
  olimpiadas: { bg: '#2144a8', tag: '#f2c14e' },
};

/** Amistoso não é de campeonato nenhum: cinza neutro. */
const FRIENDLY: CompCard = { bg: '#4d5868', tag: '#c3ccd8' };

export const compCard = (f: Pick<Fixture, 'comp' | 'group' | 'cup'>): CompCard => (f.comp === 'amistoso' ? FRIENDLY : COMP_CARD[backdropIdFor(f)] ?? FRIENDLY);
