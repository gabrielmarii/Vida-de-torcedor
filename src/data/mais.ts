// Mais campeonatos: Brasileirão Feminino, Libertadores Feminina, Brasileiro Sub-20 e as ligas da
// Argentina e do Uruguai. Clubes, cidades e estádios reais (os menores, aproximados); força,
// tabelas e resultados SIMULADOS. As datas seguem o calendário aproximado de cada campeonato.

import type { ClubDef } from './clubs';

const c = (id: string, name: string, short: string, cityId: string, stadium: string, capacity: number, colors: [string, string], strength: number, rivals: string[] = []): ClubDef =>
  ({ id, name, short, cityId, stadium, capacity, colors, strength, rivals });
const W = '#ffffff';
const K = '#111111';
const RED = '#d8232a';
const BLUE = '#1d4fa3';
const SKY = '#6cace4';
const GRN = '#0b8a3a';
const YEL = '#f6c400';

/** Clubes argentinos novos (Boca, River, Racing, Estudiantes e Vélez já existem). */
export const ARG_NEW: ClubDef[] = [
  c('independiente', 'Independiente', 'IND', 'buenos-aires', 'Libertadores de América (Avellaneda)', 52364, [RED, W], 73, ['racing']),
  c('san-lorenzo', 'San Lorenzo', 'SLO', 'buenos-aires', 'Pedro Bidegain (Nuevo Gasómetro)', 47964, [BLUE, RED], 72, ['huracan']),
  c('huracan', 'Huracán', 'HUR', 'buenos-aires', 'Tomás Adolfo Ducó', 48314, [W, RED], 68, ['san-lorenzo']),
  c('lanus', 'Lanús', 'LAN', 'buenos-aires', 'Ciudad de Lanús', 47027, ['#7a1f3d', W], 71, ['banfield']),
  c('banfield', 'Banfield', 'BAN', 'buenos-aires', 'Florencio Sola', 33351, [GRN, W], 66, ['lanus']),
  c('argentinos', 'Argentinos Juniors', 'ARJ', 'buenos-aires', 'Diego Armando Maradona', 26000, [RED, W], 67),
  c('gimnasia-lp', 'Gimnasia La Plata', 'GLP', 'buenos-aires', 'Juan Carmelo Zerillo (La Plata)', 21000, [BLUE, W], 65, ['estudiantes']),
  c('platense', 'Platense', 'PLA', 'buenos-aires', 'Ciudad de Vicente López', 28530, ['#7a4a1d', W], 64),
  c('tigre', 'Tigre', 'TIG', 'buenos-aires', 'José Dellagiovanna', 26000, [BLUE, RED], 63),
  c('defensa-y-justicia', 'Defensa y Justicia', 'DYJ', 'buenos-aires', 'Norberto Tomaghello (Florencio Varela)', 15000, [YEL, GRN], 63),
  c('barracas-central', 'Barracas Central', 'BAR', 'buenos-aires', 'Claudio Chiqui Tapia', 4800, [RED, W], 60),
  c('riestra', 'Deportivo Riestra', 'RIE', 'buenos-aires', 'Guillermo Laza', 3000, [K, W], 58),
  c('sarmiento-junin', 'Sarmiento (Junín)', 'SAR', 'buenos-aires', 'Eva Perón (Junín)', 22000, [GRN, W], 60),
  c('rosario-central', 'Rosario Central', 'ROC', 'rosario', 'Gigante de Arroyito', 41654, [YEL, BLUE], 72, ['newells']),
  c('newells', "Newell's Old Boys", 'NOB', 'rosario', 'Marcelo Bielsa', 42000, [RED, K], 69, ['rosario-central']),
  c('talleres', 'Talleres', 'TAL', 'cordoba-ar', 'Mario Alberto Kempes', 57000, [BLUE, W], 71, ['belgrano']),
  c('belgrano', 'Belgrano', 'BEL', 'cordoba-ar', 'Julio César Villagra', 28000, [SKY, W], 69, ['talleres']),
  c('instituto', 'Instituto', 'INS', 'cordoba-ar', 'Presidente Perón (Alta Córdoba)', 26000, [RED, W], 62),
  c('godoy-cruz', 'Godoy Cruz', 'GOD', 'mendoza', 'Malvinas Argentinas', 40268, [BLUE, W], 66),
  c('independiente-rivadavia', 'Independiente Rivadavia', 'IRV', 'mendoza', 'Bautista Gargantini', 24000, [BLUE, W], 65),
  c('atletico-tucuman', 'Atlético Tucumán', 'ATU', 'tucuman', 'Monumental José Fierro', 35000, [SKY, W], 66),
  c('union-santa-fe', 'Unión de Santa Fe', 'UNS', 'santa-fe-ar', '15 de Abril', 22852, [RED, W], 66),
  c('central-cordoba', 'Central Córdoba (SdE)', 'CCS', 'santiago-del-estero', 'Alfredo Terrera', 28000, [K, W], 62),
];

/** Clubes uruguaios novos (Peñarol e Nacional já existem). */
export const URU_NEW: ClubDef[] = [
  c('defensor-sporting', 'Defensor Sporting', 'DEF', 'montevideu', 'Luis Franzini', 18000, ['#6a1b9a', W], 64),
  c('danubio', 'Danubio', 'DAN', 'montevideu', 'Jardines del Hipódromo', 17000, [W, K], 62),
  c('liverpool-uy', 'Liverpool (URU)', 'LVU', 'montevideu', 'Belvedere', 10000, [K, BLUE], 60),
  c('wanderers', 'Montevideo Wanderers', 'MWA', 'montevideu', 'Parque Alfredo Víctor Viera', 10000, [K, W], 61),
  c('cerro', 'Cerro', 'CER', 'montevideu', 'Luis Tróccoli', 25000, [SKY, W], 58),
  c('racing-uy', 'Racing (URU)', 'RCU', 'montevideu', 'Osvaldo Roberto', 8000, [BLUE, W], 56),
  c('progreso', 'Progreso', 'PRO', 'montevideu', 'Abraham Paladino', 8000, [RED, YEL], 55),
  c('juventud-uy', 'Juventud (Las Piedras)', 'JUV', 'montevideu', 'Parque Artigas (Las Piedras)', 8000, [BLUE, RED], 56),
  c('cerro-largo', 'Cerro Largo', 'CLA', 'montevideu', 'Antonio Ubilla (Melo)', 9000, [BLUE, W], 58),
  c('deportivo-maldonado', 'Deportivo Maldonado', 'DMA', 'montevideu', 'Domingo Burgueño Miguel (Maldonado)', 15000, [BLUE, W], 55),
  c('montevideo-city-torque', 'Montevideo City Torque', 'MCT', 'montevideu', 'Charrúa', 10000, [SKY, W], 60),
  c('albion', 'Albion', 'ALB', 'montevideu', 'Parque Roberto', 6000, [BLUE, W], 55),
  c('central-espanol', 'Central Español', 'CES', 'montevideu', 'Parque Palermo', 6000, [RED, BLUE], 54),
  c('boston-river', 'Boston River', 'BOS', 'montevideu', 'Parque Artigas', 6000, [GRN, W], 54),
];

/** Argentina: 28 clubes em 2 zonas de 14. */
export const ARG_IDS = [
  'river', 'boca', 'racing', 'estudiantes', 'velez', ...ARG_NEW.map((x) => x.id),
];
/** Uruguai: 16 clubes. */
export const URU_IDS = ['penarol', 'nacional-uru', ...URU_NEW.map((x) => x.id).slice(0, 14)].slice(0, 16);

/** Brasileirão Feminino: 16 clubes (sem rebaixamento neste jogo). */
export const FEM_A1 = [
  'corinthians', 'palmeiras', 'sao-paulo', 'santos', 'flamengo', 'cruzeiro', 'internacional', 'gremio',
  'fluminense', 'botafogo', 'bahia', 'bragantino', 'atletico-mg', 'vasco', 'sport', 'athletico-pr',
];
/** Libertadores Feminina: clubes de fora. Os 4 do Brasil vêm do Brasileirão Feminino anterior. */
export const FEM_LIB_FOREIGN = [
  'boca', 'river', 'colo-colo', 'u-chile', 'olimpia', 'cerro-porteno', 'atletico-nacional', 'millonarios', 'nacional-uru', 'independiente-del-valle', 'universitario', 'bolivar',
];
/** Brasileirão Feminino A2: 16 clubes. Os 2 últimos da A1 caem e os 2 primeiros da A2 sobem. */
export const FEM_A2 = [
  'vitoria', 'coritiba', 'mirassol', 'chapecoense', 'remo', 'fortaleza', 'ceara', 'juventude',
  'goias', 'atletico-go', 'america-mg', 'criciuma', 'avai', 'nautico', 'ponte-preta', 'vila-nova',
];
export const FEM_LIB_BR_INITIAL = ['corinthians', 'palmeiras', 'sao-paulo', 'cruzeiro'];
/** Ajuste de força das equipes femininas (as melhores de verdade ficam mais fortes que a base do clube). */
export const FEM_ADJ: Record<string, number> = {
  corinthians: 14, palmeiras: 9, 'sao-paulo': 8, cruzeiro: 8, santos: 6, internacional: 6, gremio: 4, flamengo: 4, bragantino: 7,
  'colo-colo': 13, boca: 9, river: 6, olimpia: 8, 'atletico-nacional': 8, 'cerro-porteno': 6, 'u-chile': 6, millonarios: 5, 'nacional-uru': 4,
};
export const FEM_SUFFIX = '-fem';
export const femBases = () => Array.from(new Set([...FEM_A1, ...FEM_A2, ...FEM_LIB_FOREIGN]));

/** Estádios neutros da Libertadores Feminina (sede rotativa, simulada). */
export const FEM_LIB_HOSTS = ['defensores-del-chaco', 'nacional-santiago', 'centenario', 'monumental-lima'];

/** Libertadores Sub-20: clubes de fora (os 4 do Brasil vêm do Brasileiro Sub-20 anterior). */
export const LIB_SUB20_FOREIGN = [
  'boca', 'river', 'penarol', 'nacional-uru', 'colo-colo', 'olimpia', 'cerro-porteno', 'atletico-nacional', 'universitario', 'ldu', 'barcelona-sc', 'bolivar',
];
export const SUB17_SUFFIX = '-sub17';
