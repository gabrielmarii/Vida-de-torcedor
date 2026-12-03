// Clubes reais (nomes, cidades, estádios e cores).
// Força, elenco, treinador e diretoria são SIMULADOS pelo jogo.
// Composição baseada na Série A do Brasileirão 2026.

export interface ClubDef {
  id: string;
  name: string;
  short: string; // sigla de 3 letras
  cityId: string;
  stadium: string;
  capacity: number;
  colors: [string, string]; // primária, secundária
  strength: number; // 0-100, simulado
  rivals: string[];
}

export const CLUBS: ClubDef[] = [
  { id: 'flamengo', name: 'Flamengo', short: 'FLA', cityId: 'rio', stadium: 'Maracanã', capacity: 78838, colors: ['#c4161c', '#111111'], strength: 86, rivals: ['vasco', 'fluminense', 'botafogo'] },
  { id: 'palmeiras', name: 'Palmeiras', short: 'PAL', cityId: 'sao-paulo', stadium: 'Allianz Parque', capacity: 43713, colors: ['#006437', '#ffffff'], strength: 85, rivals: ['corinthians', 'sao-paulo', 'santos'] },
  { id: 'cruzeiro', name: 'Cruzeiro', short: 'CRU', cityId: 'belo-horizonte', stadium: 'Mineirão', capacity: 61846, colors: ['#1a3e8c', '#ffffff'], strength: 80, rivals: ['atletico-mg'] },
  { id: 'mirassol', name: 'Mirassol', short: 'MIR', cityId: 'mirassol', stadium: 'Maião', capacity: 15000, colors: ['#f6c400', '#0f6b3a'], strength: 72, rivals: [] },
  { id: 'fluminense', name: 'Fluminense', short: 'FLU', cityId: 'rio', stadium: 'Maracanã', capacity: 78838, colors: ['#7a1f3d', '#0d6b3d'], strength: 76, rivals: ['flamengo', 'vasco', 'botafogo'] },
  { id: 'botafogo', name: 'Botafogo', short: 'BOT', cityId: 'rio', stadium: 'Nilton Santos', capacity: 44661, colors: ['#111111', '#ffffff'], strength: 78, rivals: ['flamengo', 'fluminense', 'vasco'] },
  { id: 'bahia', name: 'Bahia', short: 'BAH', cityId: 'salvador', stadium: 'Arena Fonte Nova', capacity: 47907, colors: ['#1d4fa3', '#d8232a'], strength: 75, rivals: ['vitoria'] },
  { id: 'sao-paulo', name: 'São Paulo', short: 'SAO', cityId: 'sao-paulo', stadium: 'MorumBIS', capacity: 66795, colors: ['#d8232a', '#111111'], strength: 76, rivals: ['corinthians', 'palmeiras', 'santos'] },
  { id: 'gremio', name: 'Grêmio', short: 'GRE', cityId: 'porto-alegre', stadium: 'Arena do Grêmio', capacity: 55662, colors: ['#0d80c4', '#111111'], strength: 73, rivals: ['internacional'] },
  { id: 'bragantino', name: 'Red Bull Bragantino', short: 'RBB', cityId: 'braganca', stadium: 'Nabi Abi Chedid', capacity: 17022, colors: ['#e30613', '#ffffff'], strength: 73, rivals: [] },
  { id: 'atletico-mg', name: 'Atlético-MG', short: 'CAM', cityId: 'belo-horizonte', stadium: 'Arena MRV', capacity: 46000, colors: ['#111111', '#ffffff'], strength: 77, rivals: ['cruzeiro'] },
  { id: 'santos', name: 'Santos', short: 'SAN', cityId: 'santos', stadium: 'Vila Belmiro', capacity: 16068, colors: ['#ffffff', '#111111'], strength: 72, rivals: ['corinthians', 'palmeiras', 'sao-paulo'] },
  { id: 'corinthians', name: 'Corinthians', short: 'COR', cityId: 'sao-paulo', stadium: 'Neo Química Arena', capacity: 49205, colors: ['#111111', '#ffffff'], strength: 75, rivals: ['palmeiras', 'sao-paulo', 'santos'] },
  { id: 'vasco', name: 'Vasco da Gama', short: 'VAS', cityId: 'rio', stadium: 'São Januário', capacity: 21880, colors: ['#111111', '#ffffff'], strength: 72, rivals: ['flamengo', 'fluminense', 'botafogo'] },
  { id: 'vitoria', name: 'Vitória', short: 'VIT', cityId: 'salvador', stadium: 'Barradão', capacity: 30618, colors: ['#d8232a', '#111111'], strength: 67, rivals: ['bahia'] },
  { id: 'internacional', name: 'Internacional', short: 'INT', cityId: 'porto-alegre', stadium: 'Beira-Rio', capacity: 50128, colors: ['#d8232a', '#ffffff'], strength: 75, rivals: ['gremio'] },
  { id: 'coritiba', name: 'Coritiba', short: 'CFC', cityId: 'curitiba', stadium: 'Couto Pereira', capacity: 40502, colors: ['#0b6b3a', '#ffffff'], strength: 67, rivals: ['athletico-pr'] },
  { id: 'athletico-pr', name: 'Athletico-PR', short: 'CAP', cityId: 'curitiba', stadium: 'Ligga Arena', capacity: 42372, colors: ['#c4161c', '#111111'], strength: 70, rivals: ['coritiba'] },
  { id: 'chapecoense', name: 'Chapecoense', short: 'CHA', cityId: 'chapeco', stadium: 'Arena Condá', capacity: 20089, colors: ['#0b8a3a', '#ffffff'], strength: 64, rivals: [] },
  { id: 'remo', name: 'Remo', short: 'REM', cityId: 'belem', stadium: 'Mangueirão', capacity: 53635, colors: ['#0b2a6b', '#ffffff'], strength: 65, rivals: [] },
];

export const clubById = (id: string) => CLUBS.find((c) => c.id === id)!;
export const isRival = (a: string, b: string) => clubById(a).rivals.includes(b) || clubById(b).rivals.includes(a);
