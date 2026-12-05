// Competições do calendário. Participantes reais; tabela, datas e
// resultados são SIMULADOS pelo jogo.

export interface EstadualDef {
  uf: string;
  name: string;
  clubs: string[];
}

export const ESTADUAIS: EstadualDef[] = [
  { uf: 'SP', name: 'Paulistão', clubs: ['palmeiras', 'corinthians', 'sao-paulo', 'santos', 'bragantino', 'mirassol', 'novorizontino', 'botafogo-sp', 'ponte-preta', 'guarani', 'sao-bernardo', 'portuguesa'] },
  { uf: 'RJ', name: 'Carioca', clubs: ['flamengo', 'fluminense', 'botafogo', 'vasco', 'bangu', 'madureira'] },
  { uf: 'MG', name: 'Mineiro', clubs: ['cruzeiro', 'atletico-mg', 'america-mg', 'athletic'] },
  { uf: 'RS', name: 'Gauchão', clubs: ['gremio', 'internacional', 'juventude', 'caxias'] },
  { uf: 'PR', name: 'Paranaense', clubs: ['athletico-pr', 'coritiba', 'londrina', 'operario-pr'] },
  { uf: 'SC', name: 'Catarinense', clubs: ['chapecoense', 'criciuma', 'avai', 'figueirense'] },
  { uf: 'BA', name: 'Baiano', clubs: ['bahia', 'vitoria', 'bahia-de-feira', 'fluminense-de-feira'] },
  { uf: 'PE', name: 'Pernambucano', clubs: ['sport', 'nautico', 'santa-cruz'] },
  { uf: 'CE', name: 'Cearense', clubs: ['fortaleza', 'ceara', 'ferroviario'] },
  { uf: 'GO', name: 'Goiano', clubs: ['goias', 'atletico-go', 'vila-nova'] },
  { uf: 'PA', name: 'Parazão', clubs: ['remo', 'paysandu', 'tuna-luso'] },
  { uf: 'AL', name: 'Alagoano', clubs: ['crb', 'csa'] },
];

export const estadualByUf = (uf: string) => ESTADUAIS.find((e) => e.uf === uf);
export const estadualOf = (clubId: string) => ESTADUAIS.find((e) => e.clubs.includes(clubId));

/** Até quantas rodadas a fase única tem (Paulistão: 8, como no formato real). */
export const ESTADUAL_MAX_ROUNDS = 8;

export const COMP_NAMES = {
  brasileirao: 'Brasileirão',
  'serie-b': 'Série B',
  copa: 'Copa do Brasil',
  estadual: 'Estadual',
} as const;
