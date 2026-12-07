// Sedes das finais em jogo único: Copa do Brasil (desde 2026), Libertadores e
// Sul-Americana. Sedes já anunciadas são REAIS; as outras o jogo sorteia entre
// estádios candidatos (SIMULADO), sempre de forma fixa para cada temporada,
// então a sede já aparece na abertura do ano.

export type FinalComp = 'copa' | 'libertadores' | 'sulamericana' | 'supercopa';

export interface KnownFinal {
  /** sem ela, o jogo sorteia a sede entre as candidatas */
  venue?: string;
  /** data real (mês, dia, hora de Brasília); sem ela, o jogo usa o calendário próprio */
  date?: [number, number, number];
  /** de onde vem a informação */
  note: string;
}

/** Sedes oficiais (anunciadas pela CBF e pela Conmebol até dez/2026). */
export const KNOWN_FINALS: Record<FinalComp, Record<number, KnownFinal>> = {
  copa: {
    2026: { venue: 'mane-garrincha', date: [12, 6, 16], note: 'CBF: primeira final única da história' },
  },
  libertadores: {
    2026: { venue: 'centenario', date: [11, 28, 17], note: 'Conmebol' },
  },
  sulamericana: {
    2026: { venue: 'metropolitano-barranquilla', date: [11, 21, 17], note: 'Conmebol' },
    2027: { venue: 'tahuichi', note: 'Conmebol confirmou Santa Cruz de la Sierra; estádio provável' },
  },
  supercopa: {
    2027: { date: [1, 24, 16], note: 'CBF: Supercopa em 24/01; sede ainda não definida (sorteada pelo jogo)' },
  },
};

/**
 * Candidatas usadas no sorteio quando a sede não é oficial. Para a
 * Libertadores 2027, as candidatas reais (Rio, Brasília e Assunção; La Plata e
 * Barranquilla também se candidataram).
 */
export const FINAL_CANDIDATES: Record<FinalComp, { default: string[]; bySeason?: Record<number, string[]> }> = {
  copa: { default: ['mane-garrincha', 'maracana', 'mineirao', 'fonte-nova', 'castelao', 'arena-amazonia'] },
  libertadores: {
    default: ['maracana', 'mane-garrincha', 'mas-monumental', 'centenario', 'monumental-lima', 'defensores-del-chaco', 'nacional-santiago'],
    bySeason: { 2027: ['maracana', 'mane-garrincha', 'defensores-del-chaco'] },
  },
  sulamericana: { default: ['defensores-del-chaco', 'centenario', 'monumental-lima', 'tahuichi', 'mane-garrincha', 'nacional-santiago', 'castelao'] },
  supercopa: { default: ['mane-garrincha', 'maracana', 'mineirao', 'fonte-nova', 'castelao'] },
};

export const FINAL_COMPS: FinalComp[] = ['supercopa', 'copa', 'libertadores', 'sulamericana'];

/** Última sede real antes do jogo começar (só para informação). */
export const LAST_REAL_FINAL: Record<FinalComp, { season: number; venue: string; when: string }> = {
  copa: { season: 2026, venue: 'mane-garrincha', when: '06/12/2026' },
  libertadores: { season: 2026, venue: 'centenario', when: '28/11/2026' },
  sulamericana: { season: 2026, venue: 'metropolitano-barranquilla', when: '21/11/2026' },
  supercopa: { season: 2026, venue: 'mane-garrincha', when: '01/02/2026' },
};
