// Clubes e cidades do futebol brasileiro além das Séries A e B: participantes dos
// estaduais, da Série C, da Série D, da Copa do Nordeste e da Copa Verde.
// Nomes, cidades e estádios são reais (capacidades aproximadas); a força é SIMULADA.
// Os clubes daqui não têm viagem pelo planejador: entram como cidades "só cadastro",
// com o aeroporto comercial mais próximo (como as sedes do exterior).

import type { City } from './cities';
import type { ClubDef } from './clubs';

const WHITE = '#ffffff';
const BLACK = '#111111';
const RED = '#d8232a';
const BLUE = '#1d4fa3';
const NAVY = '#0b2a6b';
const GREEN = '#0b8a3a';
const YELLOW = '#f6c400';
const ORANGE = '#f26b1d';

type Ap = [string, string, number];
// id, nome, UF, lat, lon, aeroporto mais próximo [código, nome, minutos até o centro]
type CityRow = [string, string, string, number, number, Ap];

const CITY_ROWS: CityRow[] = [
  // SP
  ['rio-claro', 'Rio Claro', 'SP', -22.41, -47.56, ['VCP', 'Viracopos (Campinas)', 85]],
  ['capivari', 'Capivari', 'SP', -22.99, -47.51, ['VCP', 'Viracopos (Campinas)', 45]],
  ['limeira', 'Limeira', 'SP', -22.56, -47.4, ['VCP', 'Viracopos (Campinas)', 60]],
  ['bauru', 'Bauru', 'SP', -22.31, -49.06, ['JTC', 'Bauru/Arealva', 40]],
  // RJ
  ['volta-redonda', 'Volta Redonda', 'RJ', -22.52, -44.1, ['GIG', 'Galeão (Rio)', 130]],
  ['nova-iguacu', 'Nova Iguaçu', 'RJ', -22.76, -43.45, ['GIG', 'Galeão (Rio)', 50]],
  ['saquarema', 'Saquarema', 'RJ', -22.92, -42.51, ['GIG', 'Galeão (Rio)', 100]],
  ['campos-goytacazes', 'Campos dos Goytacazes', 'RJ', -21.75, -41.32, ['CAW', 'Bartolomeu Lysandro', 15]],
  // MG
  ['muriae', 'Muriaé', 'MG', -21.13, -42.37, ['IZA', 'Zona da Mata (Juiz de Fora)', 120]],
  ['pouso-alegre', 'Pouso Alegre', 'MG', -22.23, -45.94, ['CGH', 'Guarulhos/Congonhas (SP)', 200]],
  ['nova-lima', 'Nova Lima', 'MG', -19.99, -43.85, ['CNF', 'Confins (BH)', 60]],
  ['pocos-de-caldas', 'Poços de Caldas', 'MG', -21.79, -46.56, ['CPQ', 'Viracopos (Campinas)', 150]],
  ['governador-valadares', 'Governador Valadares', 'MG', -18.85, -41.95, ['GVR', 'Governador Valadares', 15]],
  ['ipatinga', 'Ipatinga', 'MG', -19.47, -42.54, ['IPN', 'Usiminas (Ipatinga)', 20]],
  ['betim', 'Betim', 'MG', -19.97, -44.2, ['CNF', 'Confins (BH)', 50]],
  // RS
  ['erechim', 'Erechim', 'RS', -27.63, -52.27, ['ERM', 'Erechim', 15]],
  ['novo-hamburgo', 'Novo Hamburgo', 'RS', -29.69, -51.13, ['POA', 'Salgado Filho (Porto Alegre)', 40]],
  ['santa-cruz-do-sul', 'Santa Cruz do Sul', 'RS', -29.72, -52.43, ['POA', 'Salgado Filho (Porto Alegre)', 110]],
  ['pelotas', 'Pelotas', 'RS', -31.77, -52.34, ['PET', 'Federal de Pelotas', 20]],
  ['bage', 'Bagé', 'RS', -31.33, -54.1, ['BGX', 'Comandante Gustavo Kraemer', 15]],
  ['bento-goncalves', 'Bento Gonçalves', 'RS', -29.17, -51.52, ['CXJ', 'Hugo Cantergiani (Caxias)', 60]],
  ['sao-leopoldo', 'São Leopoldo', 'RS', -29.76, -51.15, ['POA', 'Salgado Filho (Porto Alegre)', 35]],
  ['passo-fundo', 'Passo Fundo', 'RS', -28.26, -52.41, ['PFB', 'Lauro Kurtz', 15]],
  // PR
  ['maringa', 'Maringá', 'PR', -23.42, -51.93, ['MGF', 'Regional de Maringá', 20]],
  ['cianorte', 'Cianorte', 'PR', -23.66, -52.6, ['MGF', 'Regional de Maringá', 70]],
  ['cascavel', 'Cascavel', 'PR', -24.96, -53.46, ['CAC', 'Coronel Adalberto Mendes da Silva', 15]],
  ['pato-branco', 'Pato Branco', 'PR', -26.23, -52.67, ['PTO', 'Juvenal Loureiro Cardoso', 10]],
  ['paranagua', 'Paranaguá', 'PR', -25.52, -48.51, ['CWB', 'Afonso Pena (Curitiba)', 90]],
  ['toledo', 'Toledo', 'PR', -24.72, -53.74, ['TOW', 'Luiz Dalcanalle Filho', 10]],
  // SC
  ['joinville', 'Joinville', 'SC', -26.3, -48.85, ['JOI', 'Lauro Carneiro de Loyola', 15]],
  ['brusque', 'Brusque', 'SC', -27.1, -48.92, ['NVT', 'Navegantes', 30]],
  ['itajai', 'Itajaí', 'SC', -26.91, -48.66, ['NVT', 'Navegantes', 15]],
  ['tubarao', 'Tubarão', 'SC', -28.47, -49.01, ['SSZ', 'Jaguaruna (Sul Catarinense)', 40]],
  ['concordia', 'Concórdia', 'SC', -27.23, -52.03, ['CCI', 'Concórdia', 10]],
  ['balneario-camboriu', 'Balneário Camboriú', 'SC', -26.99, -48.63, ['NVT', 'Navegantes', 30]],
  ['lages', 'Lages', 'SC', -27.82, -50.33, ['LAJ', 'Antônio Correia Pinto', 10]],
  // BA
  ['riachao-do-jacuipe', 'Riachão do Jacuípe', 'BA', -11.81, -39.38, ['FEC', 'Feira de Santana', 80]],
  ['juazeiro', 'Juazeiro', 'BA', -9.42, -40.5, ['PNZ', 'Petrolina', 25]],
  ['alagoinhas', 'Alagoinhas', 'BA', -12.13, -38.42, ['SSA', 'Luís Eduardo Magalhães (Salvador)', 90]],
  ['vitoria-da-conquista', 'Vitória da Conquista', 'BA', -14.86, -40.84, ['VDC', 'Pedro Otacílio Figueiredo', 15]],
  ['jequie', 'Jequié', 'BA', -13.86, -40.08, ['JEQ', 'Jequié', 10]],
  ['ilheus', 'Ilhéus', 'BA', -14.79, -39.05, ['IOS', 'Jorge Amado', 15]],
  ['camacari', 'Camaçari', 'BA', -12.7, -38.32, ['SSA', 'Luís Eduardo Magalhães (Salvador)', 40]],
  // PE
  ['camaragibe', 'Camaragibe', 'PE', -8.02, -34.98, ['REC', 'Guararapes (Recife)', 30]],
  ['caruaru', 'Caruaru', 'PE', -8.28, -35.97, ['CAU', 'Oscar Laranjeiras', 10]],
  ['petrolina', 'Petrolina', 'PE', -9.39, -40.5, ['PNZ', 'Petrolina', 10]],
  ['afogados-da-ingazeira', 'Afogados da Ingazeira', 'PE', -7.75, -37.64, ['PNZ', 'Petrolina', 270]],
  ['salgueiro', 'Salgueiro', 'PE', -8.07, -39.12, ['SLZ', 'Salgueiro', 10]],
  ['vitoria-de-santo-antao', 'Vitória de Santo Antão', 'PE', -8.12, -35.29, ['REC', 'Guararapes (Recife)', 70]],
  // CE
  ['iguatu', 'Iguatu', 'CE', -6.36, -39.29, ['JDO', 'Orlando Bezerra de Menezes (Juazeiro do Norte)', 150]],
  ['maracanau', 'Maracanaú', 'CE', -3.87, -38.63, ['FOR', 'Pinto Martins (Fortaleza)', 30]],
  ['horizonte', 'Horizonte', 'CE', -4.1, -38.49, ['FOR', 'Pinto Martins (Fortaleza)', 40]],
  ['caucaia', 'Caucaia', 'CE', -3.73, -38.66, ['FOR', 'Pinto Martins (Fortaleza)', 30]],
  ['juazeiro-do-norte', 'Juazeiro do Norte', 'CE', -7.21, -39.32, ['JDO', 'Orlando Bezerra de Menezes', 10]],
  // GO
  ['anapolis', 'Anápolis', 'GO', -16.33, -48.95, ['GYN', 'Santa Genoveva (Goiânia)', 70]],
  ['aparecida-de-goiania', 'Aparecida de Goiânia', 'GO', -16.82, -49.25, ['GYN', 'Santa Genoveva (Goiânia)', 30]],
  ['itumbiara', 'Itumbiara', 'GO', -18.41, -49.22, ['UDI', 'Ten. Cel. Aviador César Bombonato (Uberlândia)', 130]],
  ['inhumas', 'Inhumas', 'GO', -16.36, -49.5, ['GYN', 'Santa Genoveva (Goiânia)', 60]],
  ['jatai', 'Jataí', 'GO', -17.88, -51.72, ['JTI', 'Jataí', 10]],
  ['trindade', 'Trindade', 'GO', -16.65, -49.49, ['GYN', 'Santa Genoveva (Goiânia)', 35]],
  // PA
  ['maraba', 'Marabá', 'PA', -5.37, -49.12, ['MAB', 'João Correa da Rocha', 15]],
  ['cameta', 'Cametá', 'PA', -2.24, -49.5, ['BEL', 'Val-de-Cans (Belém)', 240]],
  ['santarem', 'Santarém', 'PA', -2.44, -54.7, ['STM', 'Maestro Wilson Fonseca', 20]],
  ['castanhal', 'Castanhal', 'PA', -1.3, -47.92, ['BEL', 'Val-de-Cans (Belém)', 80]],
  ['parauapebas', 'Parauapebas', 'PA', -6.07, -49.9, ['CKS', 'Carajás', 20]],
  // AL
  ['arapiraca', 'Arapiraca', 'AL', -9.75, -36.66, ['MCZ', 'Zumbi dos Palmares (Maceió)', 120]],
  ['murici', 'Murici', 'AL', -9.31, -35.94, ['MCZ', 'Zumbi dos Palmares (Maceió)', 60]],
  ['coruripe', 'Coruripe', 'AL', -10.13, -36.18, ['MCZ', 'Zumbi dos Palmares (Maceió)', 110]],
  // AC
  ['cruzeiro-do-sul', 'Cruzeiro do Sul', 'AC', -7.63, -72.67, ['CZS', 'Cruzeiro do Sul', 10]],
  // AP
  ['macapa', 'Macapá', 'AP', 0.03, -51.07, ['MCP', 'Alberto Alcolumbre', 15]],
  // AM
  ['parintins', 'Parintins', 'AM', -2.63, -56.74, ['PIN', 'Júlio Belém', 10]],
  ['tefe', 'Tefé', 'AM', -3.37, -64.72, ['TFF', 'Tefé', 10]],
  // DF
  ['ceilandia', 'Ceilândia', 'DF', -15.82, -48.11, ['BSB', 'Juscelino Kubitschek (Brasília)', 45]],
  ['gama', 'Gama', 'DF', -16.02, -48.06, ['BSB', 'Juscelino Kubitschek (Brasília)', 40]],
  ['sobradinho', 'Sobradinho', 'DF', -15.65, -47.79, ['BSB', 'Juscelino Kubitschek (Brasília)', 50]],
  ['taguatinga', 'Taguatinga', 'DF', -15.83, -48.06, ['BSB', 'Juscelino Kubitschek (Brasília)', 35]],
  // ES
  ['vila-velha', 'Vila Velha', 'ES', -20.33, -40.29, ['VIX', 'Eurico de Aguiar Salles (Vitória)', 30]],
  ['serra-es', 'Serra', 'ES', -20.13, -40.31, ['VIX', 'Eurico de Aguiar Salles (Vitória)', 25]],
  ['linhares', 'Linhares', 'ES', -19.39, -40.07, ['VIX', 'Eurico de Aguiar Salles (Vitória)', 150]],
  ['cachoeiro', 'Cachoeiro de Itapemirim', 'ES', -20.85, -41.11, ['VIX', 'Eurico de Aguiar Salles (Vitória)', 130]],
  ['nova-venecia', 'Nova Venécia', 'ES', -18.71, -40.4, ['VIX', 'Eurico de Aguiar Salles (Vitória)', 200]],
  // MA
  ['imperatriz', 'Imperatriz', 'MA', -5.53, -47.49, ['IMP', 'Prefeito Renato Moreira', 10]],
  ['sao-jose-de-ribamar', 'São José de Ribamar', 'MA', -2.55, -44.06, ['SLZ', 'Marechal Cunha Machado (São Luís)', 40]],
  ['pinheiro', 'Pinheiro', 'MA', -2.52, -45.08, ['SLZ', 'Marechal Cunha Machado (São Luís)', 180]],
  // MT
  ['varzea-grande', 'Várzea Grande', 'MT', -15.65, -56.13, ['CGB', 'Marechal Rondon (Cuiabá)', 15]],
  ['rondonopolis', 'Rondonópolis', 'MT', -16.47, -54.64, ['ROO', 'Maestro Marinho Franco', 10]],
  ['lucas-do-rio-verde', 'Lucas do Rio Verde', 'MT', -13.05, -55.91, ['LVR', 'Lucas do Rio Verde', 10]],
  ['sinop', 'Sinop', 'MT', -11.86, -55.5, ['OPS', 'Presidente João Batista Figueiredo', 10]],
  ['tangara-da-serra', 'Tangará da Serra', 'MT', -14.62, -57.49, ['CGB', 'Marechal Rondon (Cuiabá)', 200]],
  // MS
  ['dourados', 'Dourados', 'MS', -22.22, -54.81, ['DOU', 'Dourados', 10]],
  ['corumba', 'Corumbá', 'MS', -19.01, -57.65, ['CMG', 'Internacional de Corumbá', 15]],
  ['tres-lagoas', 'Três Lagoas', 'MS', -20.75, -51.68, ['TJL', 'Plínio Alarcom', 10]],
  ['aquidauana', 'Aquidauana', 'MS', -20.47, -55.79, ['CGR', 'Campo Grande', 130]],
  ['costa-rica', 'Costa Rica', 'MS', -18.54, -53.13, ['CGR', 'Campo Grande', 300]],
  // PB
  ['campina-grande', 'Campina Grande', 'PB', -7.23, -35.88, ['CPV', 'Presidente João Suassuna', 10]],
  ['sousa', 'Sousa', 'PB', -6.76, -38.23, ['JDO', 'Orlando Bezerra de Menezes (Juazeiro do Norte)', 150]],
  ['patos', 'Patos', 'PB', -7.02, -37.28, ['CPV', 'Presidente João Suassuna (Campina Grande)', 150]],
  ['cajazeiras', 'Cajazeiras', 'PB', -6.89, -38.56, ['JDO', 'Orlando Bezerra de Menezes (Juazeiro do Norte)', 120]],
  ['santa-rita-pb', 'Santa Rita', 'PB', -7.11, -34.98, ['JPA', 'Castro Pinto (João Pessoa)', 25]],
  // PI
  ['altos', 'Altos', 'PI', -5.04, -42.46, ['THE', 'Senador Petrônio Portella (Teresina)', 30]],
  ['parnaiba', 'Parnaíba', 'PI', -2.9, -41.78, ['PHB', 'Prefeito Doutor João Silva Filho', 10]],
  ['picos', 'Picos', 'PI', -7.08, -41.47, ['THE', 'Senador Petrônio Portella (Teresina)', 300]],
  ['piripiri', 'Piripiri', 'PI', -4.27, -41.78, ['THE', 'Senador Petrônio Portella (Teresina)', 170]],
  ['floriano', 'Floriano', 'PI', -6.77, -43.02, ['THE', 'Senador Petrônio Portella (Teresina)', 200]],
  // RN
  ['mossoro', 'Mossoró', 'RN', -5.19, -37.34, ['MVF', 'Dix-Sept Rosado', 10]],
  ['assu', 'Assu', 'RN', -5.58, -36.91, ['MVF', 'Dix-Sept Rosado (Mossoró)', 70]],
  ['parnamirim', 'Parnamirim', 'RN', -5.92, -35.26, ['NAT', 'Aluízio Alves (São Gonçalo do Amarante)', 50]],
  ['caico', 'Caicó', 'RN', -6.46, -37.1, ['NAT', 'Aluízio Alves (São Gonçalo do Amarante)', 260]],
  // RO
  ['ariquemes', 'Ariquemes', 'RO', -9.91, -63.04, ['PVH', 'Governador Jorge Teixeira (Porto Velho)', 190]],
  ['vilhena', 'Vilhena', 'RO', -12.74, -60.15, ['BVH', 'Brigadeiro Camarão', 10]],
  ['ji-parana', 'Ji-Paraná', 'RO', -10.88, -61.95, ['JPR', 'José Coleto', 10]],
  ['cacoal', 'Cacoal', 'RO', -11.44, -61.45, ['OAL', 'Capital do Café', 10]],
  // RR
  // SE
  ['itabaiana', 'Itabaiana', 'SE', -10.69, -37.43, ['AJU', 'Santa Maria (Aracaju)', 60]],
  ['lagarto', 'Lagarto', 'SE', -10.92, -37.67, ['AJU', 'Santa Maria (Aracaju)', 80]],
  ['nossa-senhora-do-socorro', 'Nossa Senhora do Socorro', 'SE', -10.85, -37.12, ['AJU', 'Santa Maria (Aracaju)', 25]],
  ['estancia', 'Estância', 'SE', -11.27, -37.44, ['AJU', 'Santa Maria (Aracaju)', 70]],
  // TO
  ['araguaina', 'Araguaína', 'TO', -7.19, -48.21, ['AUX', 'Araguaína', 10]],
  ['gurupi', 'Gurupi', 'TO', -11.73, -49.07, ['PMW', 'Brigadeiro Lysias Rodrigues (Palmas)', 190]],
  ['tocantinopolis', 'Tocantinópolis', 'TO', -6.32, -47.42, ['IMP', 'Prefeito Renato Moreira (Imperatriz)', 80]],
];

/** Cidades brasileiras dos clubes menores (só cadastro: sem viagem pelo planejador, só "Outros jogos"). */
export const BR_EXTRA_CITIES: City[] = CITY_ROWS.map(([id, name, state, lat, lon, [code, apName, transferMin]]) => ({
  id, name, state, country: 'Brasil', lat, lon, airports: [{ code, name: apName, transferMin }], busStation: `Rodoviária de ${name}`, metro: false,
}));

const c = (id: string, name: string, short: string, cityId: string, stadium: string, capacity: number, c1: string, c2: string, strength: number, rivals: string[] = []): ClubDef =>
  ({ id, name, short, cityId, stadium, capacity, colors: [c1, c2], strength, rivals });

/** Clubes que disputam estaduais (e, os mais fortes, as Séries C e D e as copas regionais). */
export const REGIONAL_CLUBS: ClubDef[] = [
  // ---- SP
  c('velo-clube', 'Velo Clube', 'VEL', 'rio-claro', 'Benito Agnelo Castellano (Rio Claro)', 21000, BLUE, WHITE, 50),
  c('capivariano', 'Capivariano', 'CAP', 'capivari', 'Arena Capivari', 9000, RED, WHITE, 48),
  c('inter-de-limeira', 'Inter de Limeira', 'ILI', 'limeira', 'Major José Levy Sobrinho', 20000, BLACK, WHITE, 57, []),
  c('noroeste', 'Noroeste', 'NOR', 'bauru', 'Alfredo de Castilho', 15000, RED, WHITE, 50),
  // ---- RJ
  c('volta-redonda', 'Volta Redonda', 'VRE', 'volta-redonda', 'Raulino de Oliveira', 17000, YELLOW, BLACK, 58),
  c('nova-iguacu', 'Nova Iguaçu', 'NIG', 'nova-iguacu', 'Laranjão', 8000, ORANGE, BLACK, 52),
  c('portuguesa-rj', 'Portuguesa-RJ', 'PRJ', 'rio', 'Luso-Brasileiro', 5000, RED, GREEN, 49),
  c('boavista-rj', 'Boavista', 'BOA', 'saquarema', 'Elcyr Resende de Mendonça', 4000, BLACK, WHITE, 50),
  c('goytacaz', 'Goytacaz', 'GOY', 'campos-goytacazes', 'Godofredo Cruz', 10000, YELLOW, RED, 47),
  // ---- MG
  c('tombense', 'Tombense', 'TOM', 'muriae', 'Soares de Azevedo', 12000, YELLOW, RED, 58),
  c('pouso-alegre', 'Pouso Alegre', 'POU', 'pouso-alegre', 'Manduzão', 6500, GREEN, WHITE, 51),
  c('uberlandia-ec', 'Uberlândia', 'UBE', 'uberlandia', 'Parque do Sabiá', 53000, GREEN, YELLOW, 50),
  c('villa-nova', 'Villa Nova', 'VIL', 'nova-lima', 'Castor Cifuentes', 8000, RED, WHITE, 52),
  c('caldense', 'Caldense', 'CAL', 'pocos-de-caldas', 'Ronaldão', 12000, BLACK, WHITE, 48),
  c('democrata-gv', 'Democrata-GV', 'DGV', 'governador-valadares', 'Mamudão', 11000, GREEN, WHITE, 49),
  c('ipatinga', 'Ipatinga', 'IPA', 'ipatinga', 'Ipatingão', 22000, YELLOW, BLUE, 49),
  c('betim', 'Betim', 'BET', 'betim', 'Estádio Municipal Jair Dias', 7000, RED, WHITE, 45),
  // ---- RS
  c('ypiranga-rs', 'Ypiranga-RS', 'YPI', 'erechim', 'Colosso da Lagoa', 22000, YELLOW, GREEN, 58, ['juventude']),
  c('sao-jose-rs', 'São José-RS', 'SJO', 'porto-alegre', 'Passo d\'Areia', 15000, WHITE, RED, 52),
  c('novo-hamburgo', 'Novo Hamburgo', 'NHA', 'novo-hamburgo', 'Estádio do Vale', 22000, YELLOW, RED, 51),
  c('avenida', 'Avenida', 'AVE', 'santa-cruz-do-sul', 'Plátanos', 9000, BLUE, WHITE, 49),
  c('brasil-pelotas', 'Brasil de Pelotas', 'BPE', 'pelotas', 'Bento Freitas', 18000, RED, BLACK, 55),
  c('guarany-bage', 'Guarany de Bagé', 'GBA', 'bage', 'Estádio Pedra Moura', 16000, BLUE, WHITE, 45),
  c('esportivo-rs', 'Esportivo', 'ESP', 'bento-goncalves', 'Montanha dos Vinhedos', 15000, RED, BLUE, 47),
  c('aimore', 'Aimoré', 'AIM', 'sao-leopoldo', 'Cristo Rei', 12000, GREEN, YELLOW, 45),
  // ---- PR
  c('maringa', 'Maringá', 'MAR', 'maringa', 'Willie Davids', 21000, YELLOW, BLACK, 57),
  c('cianorte', 'Cianorte', 'CIA', 'cianorte', 'Albino Turbay', 6000, YELLOW, BLACK, 51),
  c('fc-cascavel', 'FC Cascavel', 'FCC', 'cascavel', 'Olímpico Regional', 40000, YELLOW, BLACK, 52),
  c('azuriz', 'Azuriz', 'AZU', 'pato-branco', 'Estádio Municipal de Pato Branco', 5000, BLUE, WHITE, 48),
  c('parana-clube', 'Paraná Clube', 'PAR', 'curitiba', 'Vila Capanema', 20000, NAVY, RED, 54),
  c('rio-branco-pr', 'Rio Branco-PR', 'RBP', 'paranagua', 'Estádio Gilberto Costa', 6000, BLACK, WHITE, 44),
  c('toledo', 'Toledo', 'TOL', 'toledo', 'Estádio 14 de Dezembro', 15000, BLUE, WHITE, 47),
  // ---- SC
  c('joinville', 'Joinville', 'JOI', 'joinville', 'Arena Joinville', 22000, BLACK, WHITE, 55),
  c('brusque', 'Brusque', 'BRU', 'brusque', 'Augusto Bauer', 5000, YELLOW, RED, 58),
  c('marcilio-dias', 'Marcílio Dias', 'MDI', 'itajai', 'Hercílio Luz', 8000, RED, WHITE, 52),
  c('hercilio-luz', 'Hercílio Luz', 'HLU', 'tubarao', 'Aníbal Torres Costa', 7000, RED, BLACK, 45),
  c('concordia', 'Concórdia', 'CON', 'concordia', 'Domingos Machado de Lima', 8000, BLUE, WHITE, 44),
  c('barra-fc', 'Barra FC', 'BFC', 'balneario-camboriu', 'Estádio Municipal de Balneário Camboriú', 6000, BLUE, WHITE, 43),
  c('inter-de-lages', 'Inter de Lages', 'IDL', 'lages', 'Vidal Ramos Júnior', 9000, RED, WHITE, 42),
  // ---- BA
  c('jacuipense', 'Jacuipense', 'JAC', 'riachao-do-jacuipe', 'Estádio Municipal de Riachão do Jacuípe', 6000, BLUE, YELLOW, 49),
  c('juazeirense', 'Juazeirense', 'JUA', 'juazeiro', 'Adauto Moraes', 15000, BLUE, WHITE, 52),
  c('atletico-alagoinhas', 'Atlético de Alagoinhas', 'AAL', 'alagoinhas', 'Carneirão', 15000, RED, WHITE, 47),
  c('vitoria-da-conquista', 'Vitória da Conquista', 'VCO', 'vitoria-da-conquista', 'Lomanto Júnior', 15000, RED, BLACK, 46),
  c('jequie', 'Jequié', 'JEQ', 'jequie', 'Waldomiro Borges', 10000, GREEN, YELLOW, 43),
  c('barcelona-ilheus', 'Barcelona de Ilhéus', 'BIL', 'ilheus', 'Mário Pessoa', 10000, RED, BLUE, 44),
  c('camacari-fc', 'Camaçari', 'CMC', 'camacari', 'Armando Oliveira', 6000, BLUE, WHITE, 42),
  // ---- PE
  c('retro', 'Retrô', 'RET', 'camaragibe', 'Arena Retrô', 4000, ORANGE, BLACK, 50),
  c('central-caruaru', 'Central', 'CEN', 'caruaru', 'Lacerdão', 19000, YELLOW, BLACK, 52, ['sport']),
  c('petrolina', 'Petrolina', 'PET', 'petrolina', 'Paulo Coelho', 18000, YELLOW, GREEN, 48),
  c('afogados', 'Afogados', 'AFO', 'afogados-da-ingazeira', 'Vianão', 6000, YELLOW, BLACK, 47),
  c('salgueiro', 'Salgueiro', 'SAL', 'salgueiro', 'Cornélio de Barros', 10000, RED, WHITE, 46),
  c('decisao', 'Decisão', 'DEC', 'vitoria-de-santo-antao', 'Estádio Carneirão (Vitória de Santo Antão)', 6000, BLUE, WHITE, 42),
  // ---- CE
  c('iguatu', 'Iguatu', 'IGU', 'iguatu', 'Morenão', 20000, BLUE, WHITE, 48),
  c('maracana-ce', 'Maracanã', 'MCA', 'maracanau', 'Estádio Municipal Júlio César', 5000, BLUE, WHITE, 46),
  c('floresta-ce', 'Floresta', 'FLO', 'horizonte', 'Estádio Municipal de Horizonte', 8000, YELLOW, BLUE, 56),
  c('caucaia', 'Caucaia', 'CAU', 'caucaia', 'Mirandão', 6000, BLUE, WHITE, 44),
  c('horizonte', 'Horizonte', 'HOR', 'horizonte', 'Domingão', 7000, RED, WHITE, 43),
  c('atletico-cearense', 'Atlético Cearense', 'ACE', 'fortaleza', 'Presidente Vargas', 20268, BLACK, WHITE, 43),
  // ---- GO
  c('anapolis', 'Anápolis', 'ANA', 'anapolis', 'Jonas Duarte', 14000, YELLOW, BLACK, 52),
  c('aparecidense', 'Aparecidense', 'APA', 'aparecida-de-goiania', 'Annibal Batista de Toledo', 10000, RED, WHITE, 52),
  c('itumbiara', 'Itumbiara', 'ITU', 'itumbiara', 'Juscelino Kubitschek', 10000, BLUE, WHITE, 44),
  c('inhumas', 'Inhumas', 'INH', 'inhumas', 'Estádio Municipal de Inhumas', 5000, RED, WHITE, 43),
  c('jataiense', 'Jataiense', 'JAT', 'jatai', 'Estádio Municipal Genervino da Fonseca', 7000, YELLOW, GREEN, 42),
  c('trindade-ac', 'Trindade', 'TRI', 'trindade', 'Estádio Municipal de Trindade', 5000, RED, WHITE, 41),
  // ---- PA
  c('aguia-de-maraba', 'Águia de Marabá', 'AGM', 'maraba', 'Zinho Oliveira', 12000, YELLOW, BLACK, 52),
  c('cameta', 'Cametá', 'CAM', 'cameta', 'Estádio Municipal Mário Couto', 6000, RED, WHITE, 49),
  c('sao-raimundo-pa', 'São Raimundo-PA', 'SRP', 'santarem', 'Colosso do Tapajós', 14000, YELLOW, BLACK, 47),
  c('castanhal-ec', 'Castanhal', 'CAS', 'castanhal', 'Modelão', 7000, BLUE, WHITE, 44),
  c('bragantino-pa', 'Bragantino-PA', 'BRP', 'belem', 'Diogão', 6000, RED, WHITE, 42),
  c('parauapebas-fc', 'Parauapebas', 'PAU', 'parauapebas', 'Rosenão', 6000, GREEN, WHITE, 43),
  // ---- AL
  c('asa', 'ASA', 'ASA', 'arapiraca', 'Coaracy da Mata Fonseca', 17000, YELLOW, BLACK, 52),
  c('murici', 'Murici', 'MUR', 'murici', 'Estádio Municipal José Gomes da Costa', 5000, RED, WHITE, 43),
  c('coruripe', 'Coruripe', 'COR', 'coruripe', 'Gerson Amaral', 6000, BLUE, WHITE, 45),
  c('cse', 'CSE', 'CSE', 'maceio', 'Juca Sampaio (Palmeira dos Índios)', 5000, YELLOW, GREEN, 40),
  // ---- AC
  c('rio-branco-ac', 'Rio Branco-AC', 'RBA', 'rio-branco', 'Arena da Floresta', 20000, WHITE, BLACK, 50),
  c('galvez', 'Galvez', 'GAL', 'rio-branco', 'Arena da Floresta', 20000, GREEN, WHITE, 47),
  c('humaita', 'Humaitá', 'HUM', 'rio-branco', 'Arena da Floresta', 20000, RED, WHITE, 43),
  c('independencia-ac', 'Independência', 'IND', 'rio-branco', 'Arena da Floresta', 20000, BLACK, RED, 42),
  c('atletico-ac', 'Atlético-AC', 'ATC', 'rio-branco', 'Arena da Floresta', 20000, RED, BLACK, 42),
  c('sao-francisco-ac', 'São Francisco-AC', 'SFA', 'rio-branco', 'Arena da Floresta', 20000, WHITE, BLACK, 41),
  // ---- AP
  c('trem', 'Trem', 'TRE', 'macapa', 'Zerão', 13680, YELLOW, BLACK, 45),
  c('sao-paulo-ap', 'São Paulo-AP', 'SPA', 'macapa', 'Zerão', 13680, RED, WHITE, 42),
  c('santos-ap', 'Santos-AP', 'SAP', 'macapa', 'Zerão', 13680, WHITE, BLACK, 43),
  c('oratorio', 'Oratório', 'ORA', 'macapa', 'Zerão', 13680, BLUE, WHITE, 40),
  c('ypiranga-ap', 'Ypiranga-AP', 'YAP', 'macapa', 'Zerão', 13680, BLUE, WHITE, 40),
  c('cristal-ap', 'Cristal', 'CRS', 'macapa', 'Zerão', 13680, BLUE, WHITE, 38),
  // ---- AM
  c('manaus-fc', 'Manaus FC', 'MFC', 'manaus', 'Carlos Zamith', 5000, YELLOW, BLUE, 53),
  c('amazonas-fc', 'Amazonas FC', 'AMZ', 'manaus', 'Arena da Amazônia', 44000, YELLOW, BLACK, 55),
  c('nacional-am', 'Nacional-AM', 'NAM', 'manaus', 'Carlos Zamith', 5000, WHITE, BLUE, 46),
  c('princesa-do-solimoes', 'Princesa do Solimões', 'PSO', 'manaus', 'Carlos Zamith', 5000, BLUE, WHITE, 46),
  c('sao-raimundo-am', 'São Raimundo-AM', 'SRM', 'manaus', 'Carlos Zamith', 5000, BLUE, YELLOW, 43),
  c('fast-clube', 'Fast Clube', 'FAS', 'manaus', 'Carlos Zamith', 5000, BLUE, WHITE, 43),
  c('rio-negro-am', 'Rio Negro-AM', 'RNE', 'manaus', 'Carlos Zamith', 5000, RED, BLACK, 42),
  c('manauara', 'Manauara', 'MNA', 'manaus', 'Carlos Zamith', 5000, BLUE, YELLOW, 40),
  // ---- DF
  c('brasiliense', 'Brasiliense', 'BRA', 'brasilia', 'Estádio Bezerrão (Gama)', 20000, YELLOW, BLUE, 54),
  c('gama-fc', 'Gama', 'GAM', 'gama', 'Bezerrão', 20000, GREEN, WHITE, 50),
  c('ceilandia-ec', 'Ceilândia', 'CEI', 'ceilandia', 'Abadião', 8000, RED, WHITE, 50),
  c('capital-df', 'Capital', 'CAP', 'brasilia', 'Estádio Mané Garrincha', 72000, BLACK, WHITE, 46),
  c('real-brasilia', 'Real Brasília', 'REA', 'brasilia', 'Estádio Mané Garrincha', 72000, BLUE, WHITE, 47),
  c('sobradinho-ec', 'Sobradinho', 'SOB', 'sobradinho', 'Augustinho Lima', 6000, GREEN, YELLOW, 43),
  c('paranoa', 'Paranoá', 'PRN', 'brasilia', 'Estádio Mané Garrincha', 72000, RED, WHITE, 41),
  c('brasilia-fc', 'Brasília FC', 'BFC', 'brasilia', 'Estádio Mané Garrincha', 72000, BLUE, RED, 42),
  c('samambaia', 'Samambaia', 'SAM', 'brasilia', 'Estádio Mané Garrincha', 72000, YELLOW, GREEN, 40),
  c('taguatinga-ec', 'Taguatinga', 'TAG', 'taguatinga', 'Serejão', 27000, RED, WHITE, 42),
  // ---- ES
  c('rio-branco-es', 'Rio Branco-ES', 'RBE', 'vila-velha', 'Kleber Andrade', 21000, BLACK, WHITE, 52),
  c('capixaba', 'Capixaba', 'CPX', 'vitoria-es', 'Salvador Costa', 6000, BLUE, WHITE, 45),
  c('real-noroeste', 'Real Noroeste', 'RNO', 'nova-venecia', 'Estádio Municipal de Nova Venécia', 5000, BLUE, RED, 48),
  c('porto-vitoria', 'Porto Vitória', 'PVI', 'vitoria-es', 'Estádio Engenheiro Araripe', 3000, WHITE, BLUE, 48),
  c('desportiva-ferroviaria', 'Desportiva Ferroviária', 'DES', 'cachoeiro', 'Engenheiro Araripe', 8000, BLACK, WHITE, 52),
  c('vitoria-es', 'Vitória-ES', 'VES', 'vitoria-es', 'Salvador Costa', 6000, RED, BLACK, 47),
  c('serra-fc', 'Serra FC', 'SER', 'serra-es', 'Estádio Municipal Robertão', 7000, YELLOW, BLACK, 45),
  c('linhares-fc', 'Linhares', 'LIN', 'linhares', 'Estádio Municipal Joaquim Calmon', 6000, BLUE, YELLOW, 42),
  // ---- MA
  c('sampaio-correa', 'Sampaio Corrêa', 'SCO', 'sao-luis', 'Castelão (Maranhão)', 40000, RED, YELLOW, 59, ['moto-club']),
  c('moto-club', 'Moto Club', 'MOT', 'sao-luis', 'Nhozinho Santos', 15000, RED, WHITE, 52, ['sampaio-correa']),
  c('maranhao-ac', 'Maranhão', 'MAN', 'sao-luis', 'Castelão (Maranhão)', 40000, YELLOW, RED, 50),
  c('imperatriz-ma', 'Imperatriz', 'IMP', 'imperatriz', 'Frei Epifânio D\'Abadia', 12000, WHITE, BLUE, 47),
  c('juventude-ma', 'Juventude-MA', 'JMA', 'sao-luis', 'Nhozinho Santos', 15000, BLUE, YELLOW, 43),
  c('pinheiro-ma', 'Pinheiro', 'PIN', 'pinheiro', 'Estádio Municipal de Pinheiro', 6000, GREEN, WHITE, 42),
  c('ribamar', 'Ribamar', 'RIB', 'sao-jose-de-ribamar', 'Estádio Municipal de Ribamar', 5000, RED, WHITE, 40),
  // ---- MT
  c('mixto', 'Mixto', 'MIX', 'cuiaba', 'Arena Pantanal', 44000, BLACK, WHITE, 49),
  c('operario-vg', 'Operário-VG', 'OVG', 'varzea-grande', 'Louro Veiga', 10000, BLACK, WHITE, 47),
  c('uniao-rondonopolis', 'União Rondonópolis', 'URO', 'rondonopolis', 'Luthero Lopes', 15000, RED, WHITE, 48),
  c('luverdense', 'Luverdense', 'LUV', 'lucas-do-rio-verde', 'Passo das Emas', 12000, GREEN, WHITE, 54),
  c('sinop-fc', 'Sinop', 'SIN', 'sinop', 'Gigante do Norte', 10000, YELLOW, GREEN, 46),
  c('primavera-mt', 'Primavera', 'PRM', 'cuiaba', 'Arena Pantanal', 44000, BLUE, WHITE, 43),
  c('dom-bosco', 'Dom Bosco', 'DBO', 'cuiaba', 'Arena Pantanal', 44000, BLUE, WHITE, 40),
  c('araguaia', 'Araguaia', 'ARA', 'tangara-da-serra', 'Estádio Municipal de Tangará da Serra', 8000, GREEN, WHITE, 40),
  // ---- MS
  c('operario-ms', 'Operário-MS', 'OMS', 'campo-grande', 'Morenão', 36000, BLACK, WHITE, 52),
  c('costa-rica-ec', 'Costa Rica', 'CRC', 'costa-rica', 'Estádio Municipal de Costa Rica', 5000, GREEN, WHITE, 47),
  c('aguia-negra', 'Águia Negra', 'AGN', 'campo-grande', 'Morenão', 36000, BLACK, WHITE, 46),
  c('aquidauanense', 'Aquidauanense', 'AQU', 'aquidauana', 'Estádio Municipal de Aquidauana', 6000, BLUE, WHITE, 42),
  c('corumbaense', 'Corumbaense', 'CRB', 'corumba', 'Arthur Marinho', 6000, YELLOW, BLACK, 43),
  c('comercial-ms', 'Comercial-MS', 'COM', 'campo-grande', 'Morenão', 36000, RED, WHITE, 44),
  c('ivinhema', 'Ivinhema', 'IVI', 'dourados', 'Estádio Douradão', 10000, BLUE, WHITE, 42),
  c('dourados-ac', 'Dourados', 'DOU', 'dourados', 'Douradão', 10000, GREEN, WHITE, 43),
  // ---- PB
  c('botafogo-pb', 'Botafogo-PB', 'BPB', 'joao-pessoa', 'Almeidão', 25000, BLACK, WHITE, 59, ['treze', 'campinense']),
  c('treze', 'Treze', 'TRZ', 'campina-grande', 'Amigão', 35000, BLACK, WHITE, 53, ['campinense', 'botafogo-pb']),
  c('campinense', 'Campinense', 'CMP', 'campina-grande', 'Amigão', 35000, RED, BLACK, 55, ['treze']),
  c('sousa-ec', 'Sousa', 'SOU', 'sousa', 'Marizão', 10000, BLUE, WHITE, 49),
  c('nacional-patos', 'Nacional de Patos', 'NPA', 'patos', 'José Cavalcanti', 8000, RED, WHITE, 43),
  c('atletico-cajazeirense', 'Atlético de Cajazeiras', 'ACJ', 'cajazeiras', 'Perpetão', 12000, RED, BLACK, 42),
  c('auto-esporte', 'Auto Esporte', 'AUE', 'joao-pessoa', 'Almeidão', 25000, WHITE, BLACK, 42),
  c('sport-pb', 'Sport Club (PB)', 'SPB', 'santa-rita-pb', 'Estádio Municipal de Santa Rita', 6000, RED, WHITE, 39),
  // ---- PI
  c('altos-pi', 'Altos', 'ALT', 'altos', 'Elzir Cabral', 12000, YELLOW, BLACK, 54),
  c('parnahyba', 'Parnahyba', 'PAR', 'parnaiba', 'Pedro Alelaf', 10000, BLUE, WHITE, 46),
  c('river-pi', 'River-PI', 'RIV', 'teresina', 'Albertão', 45000, RED, WHITE, 52, ['flamengo-pi']),
  c('flamengo-pi', 'Flamengo-PI', 'FPI', 'teresina', 'Albertão', 45000, RED, BLACK, 48, ['river-pi']),
  c('4-de-julho', '4 de Julho', 'QDJ', 'piripiri', 'Pedro Alelaf', 12000, RED, WHITE, 44),
  c('fluminense-pi', 'Fluminense-PI', 'FPI', 'teresina', 'Albertão', 45000, RED, GREEN, 40),
  c('picos-ec', 'Picos', 'PIC', 'picos', 'Helvídio Nunes', 10000, YELLOW, BLUE, 42),
  c('oeirense', 'Oeirense', 'OEI', 'floriano', 'Estádio Municipal de Oeiras', 5000, WHITE, GREEN, 40),
  // ---- RN
  c('abc', 'ABC', 'ABC', 'natal', 'Frasqueirão', 18000, BLACK, WHITE, 56, ['america-rn']),
  c('america-rn', 'América-RN', 'AME', 'natal', 'Arena das Dunas', 31000, RED, WHITE, 52, ['abc']),
  c('potiguar', 'Potiguar', 'POT', 'mossoro', 'Nogueirão', 14000, RED, BLUE, 46),
  c('globo-fc', 'Globo FC', 'GLO', 'natal', 'Barretão', 10000, RED, WHITE, 43),
  c('santa-cruz-rn', 'Santa Cruz-RN', 'SCR', 'natal', 'Estádio Municipal Ney Alves', 6000, BLUE, WHITE, 44),
  c('baraunas', 'Baraúnas', 'BAR', 'mossoro', 'Nogueirão', 14000, RED, BLACK, 45),
  c('forca-e-luz', 'Força e Luz', 'FEL', 'natal', 'Arena das Dunas', 31000, BLUE, WHITE, 38),
  c('assu-ac', 'Assu', 'ASS', 'assu', 'Estádio Municipal de Assu', 4000, RED, WHITE, 38),
  // ---- RO
  c('real-ariquemes', 'Real Ariquemes', 'RAR', 'ariquemes', 'Gentil Valério', 5000, BLUE, WHITE, 44),
  c('porto-velho-ec', 'Porto Velho', 'PVE', 'porto-velho', 'Aluízio Ferreira', 8000, BLUE, YELLOW, 43),
  c('vilhena-ec', 'Vilhena', 'VLH', 'vilhena', 'Portal da Amazônia', 6000, RED, WHITE, 42),
  c('ji-parana-fc', 'Ji-Paraná', 'JIP', 'ji-parana', 'Biancão', 8000, GREEN, WHITE, 41),
  c('genus', 'Genus', 'GEN', 'porto-velho', 'Aluízio Ferreira', 8000, BLACK, YELLOW, 42),
  c('guajara', 'Guajará', 'GUJ', 'porto-velho', 'Aluízio Ferreira', 8000, GREEN, WHITE, 38),
  c('cacoal-ec', 'Cacoal', 'CAC', 'cacoal', 'Estádio Municipal Cacoalense', 5000, BLUE, WHITE, 38),
  // ---- RR
  c('sao-raimundo-rr', 'São Raimundo-RR', 'SRR', 'boa-vista', 'Canarinho', 10000, YELLOW, BLUE, 44),
  c('bare', 'Baré', 'BRE', 'boa-vista', 'Canarinho', 10000, RED, WHITE, 44),
  c('gas-rr', 'GAS', 'GAS', 'boa-vista', 'Canarinho', 10000, BLUE, WHITE, 40),
  c('roraima-fc', 'Roraima', 'ROR', 'boa-vista', 'Canarinho', 10000, GREEN, WHITE, 39),
  c('nautico-rr', 'Náutico-RR', 'NRR', 'boa-vista', 'Canarinho', 10000, RED, WHITE, 38),
  c('operario-rr', 'Operário-RR', 'ORR', 'boa-vista', 'Canarinho', 10000, BLACK, WHITE, 38),
  // ---- SE
  c('confianca', 'Confiança', 'CNF', 'aracaju', 'Batistão', 15000, BLUE, WHITE, 58, ['sergipe']),
  c('sergipe', 'Sergipe', 'SER', 'aracaju', 'Batistão', 15000, RED, BLUE, 49, ['confianca']),
  c('itabaiana-ec', 'Itabaiana', 'ITB', 'itabaiana', 'Etelvino Mendonça', 12000, BLUE, WHITE, 55),
  c('lagarto-fc', 'Lagarto', 'LAG', 'lagarto', 'Estádio Municipal de Lagarto', 8000, RED, WHITE, 45),
  c('falcon', 'Falcon', 'FAL', 'nossa-senhora-do-socorro', 'Estádio Municipal de N. S. do Socorro', 6000, BLACK, WHITE, 41),
  c('freipaulistano', 'Freipaulistano', 'FRE', 'itabaiana', 'Etelvino Mendonça', 12000, RED, WHITE, 40),
  c('estanciano', 'Estanciano', 'EST', 'estancia', 'Estádio Municipal de Estância', 5000, YELLOW, GREEN, 40),
  c('dorense', 'Dorense', 'DOR', 'aracaju', 'Batistão', 15000, GREEN, WHITE, 38),
  // ---- TO
  c('palmas-fc', 'Palmas', 'PAL', 'palmas', 'Nilton Santos (Palmas)', 8000, BLUE, YELLOW, 47),
  c('tocantinopolis-ec', 'Tocantinópolis', 'TOC', 'tocantinopolis', 'Estádio Municipal Tocantinópolis', 5000, GREEN, WHITE, 43),
  c('capital-to', 'Capital-TO', 'CTO', 'palmas', 'Nilton Santos (Palmas)', 8000, RED, WHITE, 42),
  c('interporto', 'Interporto', 'INT', 'gurupi', 'Estádio Municipal Mirandão', 5000, BLUE, WHITE, 43),
  c('gurupi-ec', 'Gurupi', 'GUR', 'gurupi', 'Estádio Municipal Mirandão', 5000, YELLOW, GREEN, 41),
  c('araguaina-fc', 'Araguaína', 'ARG', 'araguaina', 'Mirandão (Araguaína)', 8000, BLUE, WHITE, 44),
];
