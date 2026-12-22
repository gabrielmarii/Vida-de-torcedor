// Clubes reais (nomes, cidades, estádios e cores).
// Força, elenco, treinador e diretoria são SIMULADOS pelo jogo.
// Composição baseada na Série A do Brasileirão 2026.

import { WORLD_CLUBS } from './world';
import { CHAMPIONS_CLUBS } from './champions';
import { NATION_CLUBS } from './nations';
import { EURO_CLUBS } from './euroClubs';
import { CUP_CLUBS } from './copasClubs';
import { REGIONAL_CLUBS } from './brasilClubs';
import { ESTADUAIS } from './competitions';
import { LIGAS_NEW } from './ligasMundo';
import { ARG_NEW, URU_NEW, FEM_ADJ, FEM_SUFFIX, LIB_SUB20_FOREIGN, SUB17_SUFFIX, femBases } from './mais';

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
  { id: 'remo', name: 'Remo', short: 'REM', cityId: 'belem', stadium: 'Mangueirão', capacity: 53635, colors: ['#0b2a6b', '#ffffff'], strength: 65, rivals: ['paysandu'] },
];

/** Série B 2026 (participantes reais). */
export const SERIE_B_CLUBS: ClubDef[] = [
  { id: 'sport', name: 'Sport', short: 'SPT', cityId: 'recife', stadium: 'Ilha do Retiro', capacity: 26418, colors: ['#d8232a', '#111111'], strength: 66, rivals: ['nautico', 'santa-cruz'] },
  { id: 'fortaleza', name: 'Fortaleza', short: 'FOR', cityId: 'fortaleza', stadium: 'Arena Castelão', capacity: 63903, colors: ['#1d4fa3', '#d8232a'], strength: 68, rivals: ['ceara'] },
  { id: 'ceara', name: 'Ceará', short: 'CEA', cityId: 'fortaleza', stadium: 'Arena Castelão', capacity: 63903, colors: ['#111111', '#ffffff'], strength: 66, rivals: ['fortaleza'] },
  { id: 'juventude', name: 'Juventude', short: 'JUV', cityId: 'caxias-do-sul', stadium: 'Alfredo Jaconi', capacity: 19924, colors: ['#0b8a3a', '#ffffff'], strength: 63, rivals: ['caxias'] },
  { id: 'goias', name: 'Goiás', short: 'GOI', cityId: 'goiania', stadium: 'Estádio da Serrinha', capacity: 14450, colors: ['#0b6b3a', '#ffffff'], strength: 64, rivals: ['vila-nova', 'atletico-go'] },
  { id: 'novorizontino', name: 'Novorizontino', short: 'NOV', cityId: 'novo-horizonte', stadium: 'Jorge Ismael de Biasi', capacity: 16000, colors: ['#f6c400', '#111111'], strength: 64, rivals: [] },
  { id: 'atletico-go', name: 'Atlético-GO', short: 'ACG', cityId: 'goiania', stadium: 'Antônio Accioly', capacity: 12500, colors: ['#d8232a', '#111111'], strength: 63, rivals: ['goias', 'vila-nova'] },
  { id: 'america-mg', name: 'América-MG', short: 'AME', cityId: 'belo-horizonte', stadium: 'Independência', capacity: 23018, colors: ['#0b8a3a', '#111111'], strength: 63, rivals: [] },
  { id: 'criciuma', name: 'Criciúma', short: 'CRI', cityId: 'criciuma', stadium: 'Heriberto Hülse', capacity: 19225, colors: ['#f6c400', '#111111'], strength: 62, rivals: [] },
  { id: 'avai', name: 'Avaí', short: 'AVA', cityId: 'florianopolis', stadium: 'Ressacada', capacity: 17800, colors: ['#1d4fa3', '#ffffff'], strength: 62, rivals: ['figueirense'] },
  { id: 'cuiaba', name: 'Cuiabá', short: 'CUI', cityId: 'cuiaba', stadium: 'Arena Pantanal', capacity: 44097, colors: ['#0b8a3a', '#f6c400'], strength: 62, rivals: [] },
  { id: 'vila-nova', name: 'Vila Nova', short: 'VIL', cityId: 'goiania', stadium: 'Onésio Brasileiro Alvarenga', capacity: 11788, colors: ['#d8232a', '#ffffff'], strength: 61, rivals: ['goias', 'atletico-go'] },
  { id: 'nautico', name: 'Náutico', short: 'NAU', cityId: 'recife', stadium: 'Aflitos', capacity: 22856, colors: ['#d8232a', '#ffffff'], strength: 61, rivals: ['sport', 'santa-cruz'] },
  { id: 'ponte-preta', name: 'Ponte Preta', short: 'PON', cityId: 'campinas', stadium: 'Moisés Lucarelli', capacity: 19728, colors: ['#111111', '#ffffff'], strength: 61, rivals: ['guarani'] },
  { id: 'crb', name: 'CRB', short: 'CRB', cityId: 'maceio', stadium: 'Rei Pelé', capacity: 17126, colors: ['#d8232a', '#ffffff'], strength: 60, rivals: ['csa'] },
  { id: 'operario-pr', name: 'Operário-PR', short: 'OPE', cityId: 'ponta-grossa', stadium: 'Germano Krüger', capacity: 10632, colors: ['#111111', '#ffffff'], strength: 60, rivals: [] },
  { id: 'londrina', name: 'Londrina', short: 'LEC', cityId: 'londrina', stadium: 'Estádio do Café', capacity: 31000, colors: ['#6cace4', '#ffffff'], strength: 60, rivals: [] },
  { id: 'botafogo-sp', name: 'Botafogo-SP', short: 'BSP', cityId: 'ribeirao-preto', stadium: 'Santa Cruz', capacity: 29292, colors: ['#d8232a', '#111111'], strength: 59, rivals: [] },
  { id: 'sao-bernardo', name: 'São Bernardo', short: 'SBE', cityId: 'sao-paulo', stadium: 'Estádio 1º de Maio (São Bernardo do Campo)', capacity: 15159, colors: ['#f6c400', '#111111'], strength: 59, rivals: [] },
  { id: 'athletic', name: 'Athletic', short: 'ATH', cityId: 'sao-joao-del-rei', stadium: 'Joaquim Portugal', capacity: 6000, colors: ['#111111', '#ffffff'], strength: 57, rivals: [] },
];

/** Clubes da Série C e dos estaduais (entram nos estaduais e sobem para a Série B). */
export const LOWER_CLUBS: ClubDef[] = [
  { id: 'paysandu', name: 'Paysandu', short: 'PAY', cityId: 'belem', stadium: 'Curuzu', capacity: 16200, colors: ['#6cace4', '#ffffff'], strength: 59, rivals: ['remo'] },
  { id: 'guarani', name: 'Guarani', short: 'GUA', cityId: 'campinas', stadium: 'Brinco de Ouro', capacity: 29130, colors: ['#0b8a3a', '#ffffff'], strength: 57, rivals: ['ponte-preta'] },
  { id: 'santa-cruz', name: 'Santa Cruz', short: 'SCZ', cityId: 'recife', stadium: 'Arruda', capacity: 60044, colors: ['#111111', '#d8232a'], strength: 56, rivals: ['sport', 'nautico'] },
  { id: 'figueirense', name: 'Figueirense', short: 'FIG', cityId: 'florianopolis', stadium: 'Orlando Scarpelli', capacity: 19584, colors: ['#111111', '#ffffff'], strength: 56, rivals: ['avai'] },
  { id: 'portuguesa', name: 'Portuguesa', short: 'POR', cityId: 'sao-paulo', stadium: 'Canindé', capacity: 21004, colors: ['#d8232a', '#0b8a3a'], strength: 56, rivals: [] },
  { id: 'caxias', name: 'Caxias', short: 'CAX', cityId: 'caxias-do-sul', stadium: 'Centenário', capacity: 22132, colors: ['#7a1f3d', '#ffffff'], strength: 55, rivals: ['juventude'] },
  { id: 'csa', name: 'CSA', short: 'CSA', cityId: 'maceio', stadium: 'Rei Pelé', capacity: 17126, colors: ['#1d4fa3', '#ffffff'], strength: 55, rivals: ['crb'] },
  { id: 'ferroviario', name: 'Ferroviário', short: 'FER', cityId: 'fortaleza', stadium: 'Presidente Vargas', capacity: 20268, colors: ['#111111', '#d8232a'], strength: 53, rivals: [] },
  { id: 'bangu', name: 'Bangu', short: 'BAN', cityId: 'rio', stadium: 'Moça Bonita', capacity: 9024, colors: ['#d8232a', '#ffffff'], strength: 52, rivals: [] },
  { id: 'madureira', name: 'Madureira', short: 'MAD', cityId: 'rio', stadium: 'Conselheiro Galvão', capacity: 4000, colors: ['#f6c400', '#1d4fa3'], strength: 51, rivals: [] },
  { id: 'bahia-de-feira', name: 'Bahia de Feira', short: 'BDF', cityId: 'feira-de-santana', stadium: 'Joia da Princesa', capacity: 16274, colors: ['#1d4fa3', '#d8232a'], strength: 51, rivals: ['fluminense-de-feira'] },
  { id: 'fluminense-de-feira', name: 'Fluminense de Feira', short: 'FDF', cityId: 'feira-de-santana', stadium: 'Joia da Princesa', capacity: 16274, colors: ['#0b8a3a', '#ffffff'], strength: 50, rivals: ['bahia-de-feira'] },
  { id: 'tuna-luso', name: 'Tuna Luso', short: 'TUN', cityId: 'belem', stadium: 'Francisco Vasques', capacity: 5000, colors: ['#0b8a3a', '#ffffff'], strength: 48, rivals: [] },
];

/** Clubes que podem subir da Série C (os rebaixados da B entram nesta lista). */
export const SERIE_C_POOL = ['paysandu', 'guarani', 'santa-cruz', 'figueirense', 'portuguesa', 'caxias', 'csa', 'ferroviario'];

/** Clubes sul-americanos da Libertadores e da Sul-Americana (nomes, cidades e estádios reais; força simulada). */
export const FOREIGN_CLUBS: ClubDef[] = [
  { id: 'river', name: 'River Plate', short: 'RIV', cityId: 'buenos-aires', stadium: 'Mâs Monumental', capacity: 85018, colors: ['#ffffff', '#d8232a'], strength: 81, rivals: ['boca'] },
  { id: 'boca', name: 'Boca Juniors', short: 'BOC', cityId: 'buenos-aires', stadium: 'La Bombonera', capacity: 57200, colors: ['#0b2a6b', '#f6c400'], strength: 79, rivals: ['river'] },
  { id: 'racing', name: 'Racing', short: 'RAC', cityId: 'buenos-aires', stadium: 'El Cilindro (Avellaneda)', capacity: 51389, colors: ['#6cace4', '#ffffff'], strength: 77, rivals: [] },
  { id: 'estudiantes', name: 'Estudiantes', short: 'EST', cityId: 'buenos-aires', stadium: 'Estadio UNO (La Plata)', capacity: 30018, colors: ['#d8232a', '#ffffff'], strength: 75, rivals: [] },
  { id: 'velez', name: 'Vélez Sarsfield', short: 'VEL', cityId: 'buenos-aires', stadium: 'José Amalfitani', capacity: 49540, colors: ['#ffffff', '#1d4fa3'], strength: 74, rivals: [] },
  { id: 'penarol', name: 'Peñarol', short: 'PEN', cityId: 'montevideu', stadium: 'Campeón del Siglo', capacity: 40005, colors: ['#f6c400', '#111111'], strength: 74, rivals: ['nacional-uru'] },
  { id: 'nacional-uru', name: 'Nacional (URU)', short: 'NAC', cityId: 'montevideu', stadium: 'Gran Parque Central', capacity: 34000, colors: ['#ffffff', '#1d4fa3'], strength: 73, rivals: ['penarol'] },
  { id: 'colo-colo', name: 'Colo-Colo', short: 'CCO', cityId: 'santiago', stadium: 'Monumental David Arellano', capacity: 43000, colors: ['#ffffff', '#111111'], strength: 72, rivals: ['u-chile'] },
  { id: 'u-chile', name: 'Universidad de Chile', short: 'UCH', cityId: 'santiago', stadium: 'Estadio Nacional (Santiago)', capacity: 46190, colors: ['#1d4fa3', '#d8232a'], strength: 72, rivals: ['colo-colo'] },
  { id: 'olimpia', name: 'Olimpia', short: 'OLI', cityId: 'assuncao', stadium: 'Defensores del Chaco', capacity: 42354, colors: ['#111111', '#ffffff'], strength: 71, rivals: ['cerro-porteno'] },
  { id: 'cerro-porteno', name: 'Cerro Porteño', short: 'CCP', cityId: 'assuncao', stadium: 'La Nueva Olla', capacity: 45000, colors: ['#1d4fa3', '#d8232a'], strength: 71, rivals: ['olimpia'] },
  { id: 'atletico-nacional', name: 'Atlético Nacional', short: 'ANA', cityId: 'medellin', stadium: 'Atanasio Girardot', capacity: 40043, colors: ['#0b8a3a', '#ffffff'], strength: 73, rivals: [] },
  { id: 'millonarios', name: 'Millonarios', short: 'MIL', cityId: 'bogota', stadium: 'El Campín', capacity: 36343, colors: ['#1d4fa3', '#ffffff'], strength: 70, rivals: [] },
  { id: 'universitario', name: 'Universitario', short: 'UNI', cityId: 'lima', stadium: 'Monumental (Lima)', capacity: 80093, colors: ['#f2ead3', '#7a1f3d'], strength: 71, rivals: [] },
  { id: 'ldu', name: 'LDU Quito', short: 'LDU', cityId: 'quito', stadium: 'Rodrigo Paz Delgado', capacity: 41575, colors: ['#ffffff', '#d8232a'], strength: 75, rivals: [] },
  { id: 'independiente-del-valle', name: 'Independiente del Valle', short: 'IDV', cityId: 'quito', stadium: 'Banco Guayaquil (Sangolquí)', capacity: 12000, colors: ['#111111', '#1d4fa3'], strength: 74, rivals: [] },
  { id: 'barcelona-sc', name: 'Barcelona SC', short: 'BSC', cityId: 'guayaquil', stadium: 'Monumental Isidro Romero Carbo', capacity: 57267, colors: ['#f6c400', '#111111'], strength: 70, rivals: [] },
  { id: 'bolivar', name: 'Bolívar', short: 'BOL', cityId: 'la-paz', stadium: 'Hernando Siles', capacity: 41143, colors: ['#6cace4', '#ffffff'], strength: 70, rivals: [] },
];

export const ALL_CLUBS: ClubDef[] = [...CLUBS, ...SERIE_B_CLUBS, ...LOWER_CLUBS, ...FOREIGN_CLUBS, ...REGIONAL_CLUBS, ...WORLD_CLUBS, ...CHAMPIONS_CLUBS, ...EURO_CLUBS, ...CUP_CLUBS, ...ARG_NEW, ...URU_NEW, ...LIGAS_NEW];
/** Equipes sub-20 da Copinha: id "<clube>-sub20", mesmo escudo e cidade do clube principal (não entram em ALL_CLUBS). */
export const SUB20_SUFFIX = '-sub20';
export const baseClubId = (id: string) => id.replace(/-(sub20|sub17|fem)$/, '');
const BR_YOUTH_IDS = (base: Map<string, ClubDef>) => ESTADUAIS.flatMap((e) => e.clubs).filter((id, i, a) => a.indexOf(id) === i && base.has(id));
const SUB20_CLUBS: ClubDef[] = (() => {
  const base = new Map(ALL_CLUBS.map((c) => [c.id, c]));
  // Brasil (Copinha, Brasileiro e Copa Sub-20) + clubes de fora da Libertadores Sub-20
  return [...BR_YOUTH_IDS(base), ...LIB_SUB20_FOREIGN.filter((id) => base.has(id))].map((id) => {
    const c = base.get(id)!;
    return { ...c, id: id + SUB20_SUFFIX, name: `${c.name} Sub-20`, capacity: Math.min(c.capacity, 8000), strength: c.strength - 8, rivals: [] };
  });
})();
/** Equipes sub-17 (Brasileiro Sub-17): id "<clube>-sub17". */
const SUB17_CLUBS: ClubDef[] = (() => {
  const base = new Map(ALL_CLUBS.map((c) => [c.id, c]));
  return BR_YOUTH_IDS(base).map((id) => {
    const c = base.get(id)!;
    return { ...c, id: id + SUB17_SUFFIX, name: `${c.name} Sub-17`, capacity: Math.min(c.capacity, 5000), strength: c.strength - 12, rivals: [] };
  });
})();
/** Equipes femininas: id "<clube>-fem", mesmo escudo e cidade do clube principal (não entram em ALL_CLUBS). */
const FEM_CLUBS: ClubDef[] = (() => {
  const base = new Map(ALL_CLUBS.map((x) => [x.id, x]));
  const ids = femBases().filter((id) => base.has(id));
  return ids.map((id) => {
    const x = base.get(id)!;
    return { ...x, id: id + FEM_SUFFIX, name: `${x.name} Feminino`, capacity: Math.min(x.capacity, 20000), strength: Math.min(92, x.strength - 12 + (FEM_ADJ[id] ?? 0)), rivals: x.rivals.filter((r) => ids.includes(r)).map((r) => r + FEM_SUFFIX) };
  });
})();
// seleções e equipes sub-20 ficam fora de ALL_CLUBS (não são times do jogador), mas clubById as acha
const BY_ID = new Map([...ALL_CLUBS, ...NATION_CLUBS, ...SUB20_CLUBS, ...SUB17_CLUBS, ...FEM_CLUBS].map((c) => [c.id, c]));
export const clubById = (id: string) => BY_ID.get(id)!;
export const isRival = (a: string, b: string) => clubById(a).rivals.includes(b) || clubById(b).rivals.includes(a);
