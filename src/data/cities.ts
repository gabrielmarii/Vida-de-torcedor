// Cidades, aeroportos e rodoviárias reais. Coordenadas aproximadas,
// usadas para calcular distâncias (linha reta + fator de estrada).

import { CHAMPIONS_HOMES } from './champions';
import { NATION_HOMES, NATION_VENUE_HOMES } from './nations';
import { EURO_AIRPORTS, EURO_HOMES } from './euroClubs';
import { LIGAS_AIRPORTS, LIGAS_HOMES } from './ligasMundo';
import { EXTRA_CAPITAL_AIRPORTS } from './nationsExtra';
import { CUP_AIRPORTS, CUP_HOMES } from './copasClubs';
import { BR_EXTRA_CITIES } from './brasilClubs';

export interface Airport {
  code: string;
  name: string;
  transferMin: number; // tempo médio aeroporto -> centro/estádio
}

export interface City {
  id: string;
  name: string;
  state: string;
  country: string;
  lat: number;
  lon: number;
  airports: Airport[];
  busStation: string;
  metro: boolean; // tem metrô/trem urbano
  /** altitude em metros (só cidades altas: efeito no corpo e no jogo) */
  altitude?: number;
}

/** Estação de trem do centro (cidades da Europa com linhas ferroviárias). */
export const TRAIN_STATIONS: Record<string, string> = {
  lisboa: 'Estação Santa Apolónia', porto: 'Estação de São Bento', madri: 'Estación de Atocha', 'barcelona-esp': 'Barcelona Sants',
  paris: 'Gare du Nord', londres: 'St Pancras International', roma: 'Roma Termini', milao: 'Milano Centrale', florenca: 'Santa Maria Novella',
  veneza: 'Venezia Santa Lucia', amsterda: 'Amsterdam Centraal', bruxelas: 'Bruxelles-Midi', berlim: 'Berlin Hauptbahnhof',
  munique: 'München Hauptbahnhof', viena: 'Wien Hauptbahnhof', praga: 'Praha hlavní nádraží', manchester: 'Manchester Piccadilly',
};

export const CITIES: City[] = [
  { id: 'sao-paulo', name: 'São Paulo', state: 'SP', country: 'Brasil', lat: -23.55, lon: -46.63, airports: [{ code: 'GRU', name: 'Guarulhos', transferMin: 70 }, { code: 'CGH', name: 'Congonhas', transferMin: 40 }], busStation: 'Terminal Rodoviário Tietê', metro: true },
  { id: 'rio', name: 'Rio de Janeiro', state: 'RJ', country: 'Brasil', lat: -22.91, lon: -43.17, airports: [{ code: 'GIG', name: 'Galeão', transferMin: 50 }, { code: 'SDU', name: 'Santos Dumont', transferMin: 30 }], busStation: 'Rodoviária Novo Rio', metro: true },
  { id: 'belo-horizonte', name: 'Belo Horizonte', state: 'MG', country: 'Brasil', lat: -19.92, lon: -43.94, airports: [{ code: 'CNF', name: 'Confins', transferMin: 60 }, { code: 'PLU', name: 'Pampulha', transferMin: 25 }], busStation: 'Rodoviária de Belo Horizonte', metro: true },
  { id: 'mirassol', name: 'Mirassol', state: 'SP', country: 'Brasil', lat: -20.82, lon: -49.52, airports: [{ code: 'SJP', name: 'São José do Rio Preto', transferMin: 30 }], busStation: 'Rodoviária de Mirassol', metro: false },
  { id: 'salvador', name: 'Salvador', state: 'BA', country: 'Brasil', lat: -12.97, lon: -38.5, airports: [{ code: 'SSA', name: 'Dep. Luís Eduardo Magalhães', transferMin: 45 }], busStation: 'Rodoviária de Salvador', metro: true },
  { id: 'porto-alegre', name: 'Porto Alegre', state: 'RS', country: 'Brasil', lat: -30.03, lon: -51.23, airports: [{ code: 'POA', name: 'Salgado Filho', transferMin: 30 }], busStation: 'Rodoviária de Porto Alegre', metro: true },
  { id: 'braganca', name: 'Bragança Paulista', state: 'SP', country: 'Brasil', lat: -22.95, lon: -46.54, airports: [{ code: 'VCP', name: 'Viracopos (Campinas)', transferMin: 75 }, { code: 'GRU', name: 'Guarulhos', transferMin: 80 }], busStation: 'Rodoviária de Bragança Paulista', metro: false },
  { id: 'santos', name: 'Santos', state: 'SP', country: 'Brasil', lat: -23.96, lon: -46.33, airports: [{ code: 'GRU', name: 'Guarulhos', transferMin: 110 }, { code: 'CGH', name: 'Congonhas', transferMin: 90 }], busStation: 'Rodoviária de Santos', metro: false },
  { id: 'curitiba', name: 'Curitiba', state: 'PR', country: 'Brasil', lat: -25.43, lon: -49.27, airports: [{ code: 'CWB', name: 'Afonso Pena', transferMin: 40 }], busStation: 'Rodoferroviária de Curitiba', metro: false },
  { id: 'chapeco', name: 'Chapecó', state: 'SC', country: 'Brasil', lat: -27.1, lon: -52.62, airports: [{ code: 'XAP', name: 'Serafin Enoss Bertaso', transferMin: 20 }], busStation: 'Rodoviária de Chapecó', metro: false },
  { id: 'belem', name: 'Belém', state: 'PA', country: 'Brasil', lat: -1.45, lon: -48.49, airports: [{ code: 'BEL', name: 'Val-de-Cans', transferMin: 35 }], busStation: 'Rodoviária de Belém', metro: false },
  { id: 'brasilia', name: 'Brasília', state: 'DF', country: 'Brasil', lat: -15.79, lon: -47.88, airports: [{ code: 'BSB', name: 'Juscelino Kubitschek', transferMin: 30 }], busStation: 'Rodoviária Interestadual de Brasília', metro: true },
  { id: 'recife', name: 'Recife', state: 'PE', country: 'Brasil', lat: -8.05, lon: -34.88, airports: [{ code: 'REC', name: 'Guararapes', transferMin: 30 }], busStation: 'Terminal Integrado de Passageiros (TIP)', metro: true },
  { id: 'fortaleza', name: 'Fortaleza', state: 'CE', country: 'Brasil', lat: -3.73, lon: -38.52, airports: [{ code: 'FOR', name: 'Pinto Martins', transferMin: 30 }], busStation: 'Rodoviária Engenheiro João Thomé', metro: true },
  { id: 'goiania', name: 'Goiânia', state: 'GO', country: 'Brasil', lat: -16.68, lon: -49.25, airports: [{ code: 'GYN', name: 'Santa Genoveva', transferMin: 25 }], busStation: 'Rodoviária de Goiânia', metro: false },
  { id: 'florianopolis', name: 'Florianópolis', state: 'SC', country: 'Brasil', lat: -27.6, lon: -48.55, airports: [{ code: 'FLN', name: 'Hercílio Luz', transferMin: 30 }], busStation: 'Rodoviária Rita Maria', metro: false },
  { id: 'campinas', name: 'Campinas', state: 'SP', country: 'Brasil', lat: -22.91, lon: -47.06, airports: [{ code: 'VCP', name: 'Viracopos', transferMin: 35 }], busStation: 'Rodoviária de Campinas', metro: false },
  { id: 'vitoria-es', name: 'Vitória', state: 'ES', country: 'Brasil', lat: -20.32, lon: -40.34, airports: [{ code: 'VIX', name: 'Eurico de Aguiar Salles', transferMin: 25 }], busStation: 'Rodoviária de Vitória', metro: false },
  { id: 'manaus', name: 'Manaus', state: 'AM', country: 'Brasil', lat: -3.12, lon: -60.02, airports: [{ code: 'MAO', name: 'Eduardo Gomes', transferMin: 35 }], busStation: 'Rodoviária de Manaus', metro: false },
  { id: 'natal', name: 'Natal', state: 'RN', country: 'Brasil', lat: -5.79, lon: -35.21, airports: [{ code: 'NAT', name: 'São Gonçalo do Amarante', transferMin: 45 }], busStation: 'Rodoviária de Natal', metro: false },
  { id: 'cuiaba', name: 'Cuiabá', state: 'MT', country: 'Brasil', lat: -15.6, lon: -56.1, airports: [{ code: 'CGB', name: 'Marechal Rondon', transferMin: 25 }], busStation: 'Rodoviária de Cuiabá', metro: false },
  { id: 'juiz-de-fora', name: 'Juiz de Fora', state: 'MG', country: 'Brasil', lat: -21.76, lon: -43.35, airports: [{ code: 'IZA', name: 'Zona da Mata', transferMin: 50 }], busStation: 'Rodoviária de Juiz de Fora', metro: false },
  { id: 'ribeirao-preto', name: 'Ribeirão Preto', state: 'SP', country: 'Brasil', lat: -21.18, lon: -47.81, airports: [{ code: 'RAO', name: 'Leite Lopes', transferMin: 20 }], busStation: 'Rodoviária de Ribeirão Preto', metro: false },
  { id: 'londrina', name: 'Londrina', state: 'PR', country: 'Brasil', lat: -23.31, lon: -51.16, airports: [{ code: 'LDB', name: 'Gov. José Richa', transferMin: 20 }], busStation: 'Rodoviária de Londrina', metro: false },
  { id: 'uberlandia', name: 'Uberlândia', state: 'MG', country: 'Brasil', lat: -18.92, lon: -48.28, airports: [{ code: 'UDI', name: 'Ten. Cel. Aviador César Bombonato', transferMin: 20 }], busStation: 'Rodoviária de Uberlândia', metro: false },
  // Interior de SP: região de Itapetininga / Sorocaba. Não têm voos
  // comerciais regulares: usam Viracopos ou os aeroportos de São Paulo.
  { id: 'itapetininga', name: 'Itapetininga', state: 'SP', country: 'Brasil', lat: -23.59, lon: -48.05, airports: [{ code: 'VCP', name: 'Viracopos (Campinas)', transferMin: 130 }, { code: 'CGH', name: 'Congonhas', transferMin: 150 }, { code: 'GRU', name: 'Guarulhos', transferMin: 180 }], busStation: 'Terminal Rodoviário de Itapetininga', metro: false },
  { id: 'sorocaba', name: 'Sorocaba', state: 'SP', country: 'Brasil', lat: -23.5, lon: -47.46, airports: [{ code: 'VCP', name: 'Viracopos (Campinas)', transferMin: 80 }, { code: 'CGH', name: 'Congonhas', transferMin: 100 }, { code: 'GRU', name: 'Guarulhos', transferMin: 130 }], busStation: 'Rodoviária de Sorocaba', metro: false },
  { id: 'tatui', name: 'Tatuí', state: 'SP', country: 'Brasil', lat: -23.36, lon: -47.86, airports: [{ code: 'VCP', name: 'Viracopos (Campinas)', transferMin: 105 }, { code: 'CGH', name: 'Congonhas', transferMin: 130 }], busStation: 'Rodoviária de Tatuí', metro: false },
  { id: 'botucatu', name: 'Botucatu', state: 'SP', country: 'Brasil', lat: -22.89, lon: -48.44, airports: [{ code: 'VCP', name: 'Viracopos (Campinas)', transferMin: 140 }, { code: 'CGH', name: 'Congonhas', transferMin: 170 }], busStation: 'Rodoviária de Botucatu', metro: false },
  // Capitais que faltavam
  { id: 'sao-luis', name: 'São Luís', state: 'MA', country: 'Brasil', lat: -2.53, lon: -44.3, airports: [{ code: 'SLZ', name: 'Marechal Cunha Machado', transferMin: 30 }], busStation: 'Rodoviária de São Luís', metro: false },
  { id: 'teresina', name: 'Teresina', state: 'PI', country: 'Brasil', lat: -5.09, lon: -42.8, airports: [{ code: 'THE', name: 'Senador Petrônio Portella', transferMin: 20 }], busStation: 'Rodoviária de Teresina', metro: false },
  { id: 'joao-pessoa', name: 'João Pessoa', state: 'PB', country: 'Brasil', lat: -7.12, lon: -34.86, airports: [{ code: 'JPA', name: 'Presidente Castro Pinto', transferMin: 35 }], busStation: 'Rodoviária de João Pessoa', metro: false },
  { id: 'maceio', name: 'Maceió', state: 'AL', country: 'Brasil', lat: -9.67, lon: -35.74, airports: [{ code: 'MCZ', name: 'Zumbi dos Palmares', transferMin: 40 }], busStation: 'Rodoviária de Maceió', metro: false },
  { id: 'aracaju', name: 'Aracaju', state: 'SE', country: 'Brasil', lat: -10.91, lon: -37.07, airports: [{ code: 'AJU', name: 'Santa Maria', transferMin: 20 }], busStation: 'Rodoviária de Aracaju', metro: false },
  { id: 'campo-grande', name: 'Campo Grande', state: 'MS', country: 'Brasil', lat: -20.47, lon: -54.62, airports: [{ code: 'CGR', name: 'Campo Grande', transferMin: 20 }], busStation: 'Rodoviária de Campo Grande', metro: false },
  { id: 'palmas', name: 'Palmas', state: 'TO', country: 'Brasil', lat: -10.18, lon: -48.33, airports: [{ code: 'PMW', name: 'Brigadeiro Lysias Rodrigues', transferMin: 25 }], busStation: 'Rodoviária de Palmas', metro: false },
  { id: 'porto-velho', name: 'Porto Velho', state: 'RO', country: 'Brasil', lat: -8.76, lon: -63.9, airports: [{ code: 'PVH', name: 'Gov. Jorge Teixeira', transferMin: 20 }], busStation: 'Rodoviária de Porto Velho', metro: false },
  { id: 'rio-branco', name: 'Rio Branco', state: 'AC', country: 'Brasil', lat: -9.97, lon: -67.81, airports: [{ code: 'RBR', name: 'Plácido de Castro', transferMin: 30 }], busStation: 'Rodoviária de Rio Branco', metro: false },
  { id: 'boa-vista', name: 'Boa Vista', state: 'RR', country: 'Brasil', lat: 2.82, lon: -60.67, airports: [{ code: 'BVB', name: 'Atlas Brasil Cantanhede', transferMin: 15 }], busStation: 'Rodoviária de Boa Vista', metro: false },
  // cidades dos clubes da Série B e dos estaduais
  { id: 'caxias-do-sul', name: 'Caxias do Sul', state: 'RS', country: 'Brasil', lat: -29.17, lon: -51.18, airports: [{ code: 'CXJ', name: 'Hugo Cantergiani', transferMin: 20 }, { code: 'POA', name: 'Salgado Filho (Porto Alegre)', transferMin: 120 }], busStation: 'Rodoviária de Caxias do Sul', metro: false },
  { id: 'criciuma', name: 'Criciúma', state: 'SC', country: 'Brasil', lat: -28.68, lon: -49.37, airports: [{ code: 'JJG', name: 'Jaguaruna (Sul Catarinense)', transferMin: 50 }, { code: 'FLN', name: 'Hercílio Luz (Florianópolis)', transferMin: 160 }], busStation: 'Rodoviária de Criciúma', metro: false },
  { id: 'novo-horizonte', name: 'Novo Horizonte', state: 'SP', country: 'Brasil', lat: -21.47, lon: -49.22, airports: [{ code: 'SJP', name: 'São José do Rio Preto', transferMin: 100 }], busStation: 'Rodoviária de Novo Horizonte', metro: false },
  { id: 'ponta-grossa', name: 'Ponta Grossa', state: 'PR', country: 'Brasil', lat: -25.09, lon: -50.16, airports: [{ code: 'CWB', name: 'Afonso Pena (Curitiba)', transferMin: 120 }], busStation: 'Rodoviária de Ponta Grossa', metro: false },
  { id: 'sao-joao-del-rei', name: 'São João del-Rei', state: 'MG', country: 'Brasil', lat: -21.14, lon: -44.26, airports: [{ code: 'CNF', name: 'Confins (Belo Horizonte)', transferMin: 200 }, { code: 'IZA', name: 'Zona da Mata', transferMin: 150 }], busStation: 'Rodoviária de São João del-Rei', metro: false },
  { id: 'feira-de-santana', name: 'Feira de Santana', state: 'BA', country: 'Brasil', lat: -12.27, lon: -38.97, airports: [{ code: 'SSA', name: 'Dep. Luís Eduardo Magalhães (Salvador)', transferMin: 100 }], busStation: 'Rodoviária de Feira de Santana', metro: false },
  // Destinos turísticos imperdíveis (aba Viagens › Imperdíveis e Bate e volta)
  { id: 'foz-do-iguacu', name: 'Foz do Iguaçu', state: 'PR', country: 'Brasil', lat: -25.52, lon: -54.58, airports: [{ code: 'IGU', name: 'Cataratas', transferMin: 25 }], busStation: 'Rodoviária Internacional de Foz do Iguaçu', metro: false },
  { id: 'gramado', name: 'Gramado', state: 'RS', country: 'Brasil', lat: -29.38, lon: -50.88, airports: [{ code: 'CXJ', name: 'Hugo Cantergiani (Caxias do Sul)', transferMin: 70 }, { code: 'POA', name: 'Salgado Filho (Porto Alegre)', transferMin: 130 }], busStation: 'Rodoviária de Gramado', metro: false },
  { id: 'ouro-preto', name: 'Ouro Preto', state: 'MG', country: 'Brasil', lat: -20.39, lon: -43.5, airports: [{ code: 'CNF', name: 'Confins (Belo Horizonte)', transferMin: 150 }], busStation: 'Rodoviária de Ouro Preto', metro: false },
  { id: 'paraty', name: 'Paraty', state: 'RJ', country: 'Brasil', lat: -23.22, lon: -44.71, airports: [{ code: 'SDU', name: 'Santos Dumont (Rio de Janeiro)', transferMin: 240 }, { code: 'GIG', name: 'Galeão (Rio de Janeiro)', transferMin: 260 }], busStation: 'Rodoviária de Paraty', metro: false },
  { id: 'bonito', name: 'Bonito', state: 'MS', country: 'Brasil', lat: -21.13, lon: -56.48, airports: [{ code: 'BYO', name: 'Bonito', transferMin: 15 }, { code: 'CGR', name: 'Campo Grande', transferMin: 270 }], busStation: 'Rodoviária de Bonito', metro: false },
  { id: 'barreirinhas', name: 'Barreirinhas (Lençóis Maranhenses)', state: 'MA', country: 'Brasil', lat: -2.75, lon: -42.83, airports: [{ code: 'SLZ', name: 'Marechal Cunha Machado (São Luís)', transferMin: 270 }], busStation: 'Rodoviária de Barreirinhas', metro: false },
  { id: 'jericoacoara', name: 'Jericoacoara', state: 'CE', country: 'Brasil', lat: -2.79, lon: -40.51, airports: [{ code: 'JJD', name: 'Comandante Ariston Pessoa (Cruz)', transferMin: 45 }, { code: 'FOR', name: 'Pinto Martins (Fortaleza)', transferMin: 330 }], busStation: 'Terminal de Jijoca (jardineira até a vila)', metro: false },
  { id: 'porto-seguro', name: 'Porto Seguro', state: 'BA', country: 'Brasil', lat: -16.45, lon: -39.06, airports: [{ code: 'BPS', name: 'Porto Seguro', transferMin: 15 }], busStation: 'Rodoviária de Porto Seguro', metro: false },
  { id: 'campos-do-jordao', name: 'Campos do Jordão', state: 'SP', country: 'Brasil', lat: -22.74, lon: -45.59, airports: [{ code: 'GRU', name: 'Guarulhos (São Paulo)', transferMin: 170 }, { code: 'CGH', name: 'Congonhas (São Paulo)', transferMin: 185 }], busStation: 'Rodoviária de Campos do Jordão', metro: false },
  // América do Sul: cidades dos clubes da Libertadores e da Sul-Americana.
  // `state` guarda a sigla do país (não há UF fora do Brasil).
  { id: 'buenos-aires', name: 'Buenos Aires', state: 'ARG', country: 'Argentina', lat: -34.6, lon: -58.38, airports: [{ code: 'AEP', name: 'Aeroparque Jorge Newbery', transferMin: 25 }, { code: 'EZE', name: 'Ezeiza (Ministro Pistarini)', transferMin: 55 }], busStation: 'Terminal de Ómnibus de Retiro', metro: true },
  { id: 'montevideu', name: 'Montevidéu', state: 'URU', country: 'Uruguai', lat: -34.9, lon: -56.16, airports: [{ code: 'MVD', name: 'Carrasco', transferMin: 30 }], busStation: 'Terminal Tres Cruces', metro: false },
  { id: 'santiago', name: 'Santiago', state: 'CHI', country: 'Chile', lat: -33.45, lon: -70.66, airports: [{ code: 'SCL', name: 'Arturo Merino Benítez', transferMin: 35 }], busStation: 'Terminal Sur (Alameda)', metro: true },
  { id: 'assuncao', name: 'Assunção', state: 'PAR', country: 'Paraguai', lat: -25.26, lon: -57.58, airports: [{ code: 'ASU', name: 'Silvio Pettirossi', transferMin: 30 }], busStation: 'Terminal de Ómnibus de Asunción', metro: false },
  { id: 'medellin', name: 'Medellín', state: 'COL', country: 'Colômbia', lat: 6.25, lon: -75.56, airports: [{ code: 'MDE', name: 'José María Córdova (Rionegro)', transferMin: 50 }], busStation: 'Terminal del Norte', metro: true, altitude: 1495 },
  { id: 'bogota', name: 'Bogotá', state: 'COL', country: 'Colômbia', lat: 4.71, lon: -74.07, airports: [{ code: 'BOG', name: 'El Dorado', transferMin: 35 }], busStation: 'Terminal Salitre', metro: false, altitude: 2640 },
  { id: 'lima', name: 'Lima', state: 'PER', country: 'Peru', lat: -12.05, lon: -77.04, airports: [{ code: 'LIM', name: 'Jorge Chávez', transferMin: 45 }], busStation: 'Terminal Plaza Norte', metro: true },
  { id: 'quito', name: 'Quito', state: 'EQU', country: 'Equador', lat: -0.18, lon: -78.47, airports: [{ code: 'UIO', name: 'Mariscal Sucre', transferMin: 60 }], busStation: 'Terminal Quitumbe', metro: true, altitude: 2850 },
  { id: 'guayaquil', name: 'Guayaquil', state: 'EQU', country: 'Equador', lat: -2.19, lon: -79.89, airports: [{ code: 'GYE', name: 'José Joaquín de Olmedo', transferMin: 20 }], busStation: 'Terminal Terrestre de Guayaquil', metro: false },
  { id: 'santa-cruz-bol', name: 'Santa Cruz de la Sierra', state: 'BOL', country: 'Bolívia', lat: -17.78, lon: -63.18, airports: [{ code: 'VVI', name: 'Viru Viru', transferMin: 35 }], busStation: 'Terminal Bimodal de Santa Cruz', metro: false },
  { id: 'la-paz', name: 'La Paz', state: 'BOL', country: 'Bolívia', lat: -16.5, lon: -68.15, airports: [{ code: 'LPB', name: 'El Alto', transferMin: 35 }], busStation: 'Terminal de Buses de La Paz', metro: true, altitude: 3640 },
  // Sedes dos torneios da FIFA (Intercontinental no Catar; Mundial de Clubes nos EUA)
  { id: 'doha', name: 'Doha', state: 'QAT', country: 'Catar', lat: 25.29, lon: 51.53, airports: [{ code: 'DOH', name: 'Hamad International', transferMin: 25 }], busStation: 'Estação Al Ghanim (ônibus Karwa)', metro: true },
  { id: 'nova-york', name: 'Nova York', state: 'EUA', country: 'Estados Unidos', lat: 40.71, lon: -74.0, airports: [{ code: 'JFK', name: 'John F. Kennedy', transferMin: 60 }, { code: 'EWR', name: 'Newark Liberty', transferMin: 45 }], busStation: 'Port Authority Bus Terminal', metro: true },
  { id: 'miami', name: 'Miami', state: 'EUA', country: 'Estados Unidos', lat: 25.76, lon: -80.19, airports: [{ code: 'MIA', name: 'Miami International', transferMin: 25 }], busStation: 'Miami Intermodal Center', metro: true },
  { id: 'los-angeles', name: 'Los Angeles', state: 'EUA', country: 'Estados Unidos', lat: 34.05, lon: -118.24, airports: [{ code: 'LAX', name: 'Los Angeles International', transferMin: 40 }], busStation: 'Los Angeles Union Station', metro: true },
  { id: 'orlando', name: 'Orlando', state: 'EUA', country: 'Estados Unidos', lat: 28.54, lon: -81.38, airports: [{ code: 'MCO', name: 'Orlando International', transferMin: 25 }], busStation: 'Lynx Central Station', metro: false },
  // Imperdíveis do mundo (só de avião; Europa e Dubai exigem passaporte)
  { id: 'lisboa', name: 'Lisboa', state: 'POR', country: 'Portugal', lat: 38.72, lon: -9.14, airports: [{ code: 'LIS', name: 'Humberto Delgado', transferMin: 25 }], busStation: 'Terminal Rodoviário de Sete Rios', metro: true },
  { id: 'paris', name: 'Paris', state: 'FRA', country: 'França', lat: 48.86, lon: 2.35, airports: [{ code: 'CDG', name: 'Charles de Gaulle', transferMin: 50 }], busStation: 'Gare routière de Bercy-Seine', metro: true },
  { id: 'londres', name: 'Londres', state: 'ING', country: 'Inglaterra', lat: 51.51, lon: -0.13, airports: [{ code: 'LHR', name: 'Heathrow', transferMin: 50 }], busStation: 'Victoria Coach Station', metro: true },
  { id: 'roma', name: 'Roma', state: 'ITA', country: 'Itália', lat: 41.9, lon: 12.5, airports: [{ code: 'FCO', name: 'Fiumicino (Leonardo da Vinci)', transferMin: 45 }], busStation: 'Autostazione Tibus (Tiburtina)', metro: true },
  { id: 'madri', name: 'Madri', state: 'ESP', country: 'Espanha', lat: 40.42, lon: -3.7, airports: [{ code: 'MAD', name: 'Barajas', transferMin: 35 }], busStation: 'Estación Sur de Autobuses', metro: true },
  { id: 'barcelona-esp', name: 'Barcelona', state: 'ESP', country: 'Espanha', lat: 41.39, lon: 2.17, airports: [{ code: 'BCN', name: 'El Prat', transferMin: 35 }], busStation: 'Estació del Nord', metro: true },
  { id: 'cusco', name: 'Cusco (Machu Picchu)', state: 'PER', country: 'Peru', lat: -13.53, lon: -71.97, airports: [{ code: 'CUZ', name: 'Alejandro Velasco Astete', transferMin: 20 }], busStation: 'Terminal Terrestre de Cusco', metro: false, altitude: 3400 },
  { id: 'dubai', name: 'Dubai', state: 'EAU', country: 'Emirados Árabes', lat: 25.2, lon: 55.27, airports: [{ code: 'DXB', name: 'Dubai International', transferMin: 25 }], busStation: 'Estação Al Ghubaiba', metro: true },
  // Eurotrip: mais cidades europeias (só de avião, trem ou ônibus; passaporte)
  { id: 'porto', name: 'Porto', state: 'POR', country: 'Portugal', lat: 41.15, lon: -8.61, airports: [{ code: 'OPO', name: 'Francisco Sá Carneiro', transferMin: 30 }], busStation: 'Terminal de Campanhã', metro: true },
  { id: 'amsterda', name: 'Amsterdã', state: 'HOL', country: 'Holanda', lat: 52.37, lon: 4.9, airports: [{ code: 'AMS', name: 'Schiphol', transferMin: 30 }], busStation: 'Estação Sloterdijk (ônibus)', metro: true },
  { id: 'berlim', name: 'Berlim', state: 'ALE', country: 'Alemanha', lat: 52.52, lon: 13.4, airports: [{ code: 'BER', name: 'Brandemburgo', transferMin: 40 }], busStation: 'Terminal ZOB Berlin', metro: true },
  { id: 'munique', name: 'Munique', state: 'ALE', country: 'Alemanha', lat: 48.14, lon: 11.58, airports: [{ code: 'MUC', name: 'Franz Josef Strauß', transferMin: 45 }], busStation: 'Terminal ZOB München', metro: true },
  { id: 'milao', name: 'Milão', state: 'ITA', country: 'Itália', lat: 45.46, lon: 9.19, airports: [{ code: 'MXP', name: 'Malpensa', transferMin: 55 }], busStation: 'Terminal Lampugnano', metro: true },
  { id: 'florenca', name: 'Florença', state: 'ITA', country: 'Itália', lat: 43.77, lon: 11.26, airports: [{ code: 'FLR', name: 'Peretola (Amerigo Vespucci)', transferMin: 25 }], busStation: 'Autostazione di Firenze', metro: false },
  { id: 'veneza', name: 'Veneza', state: 'ITA', country: 'Itália', lat: 45.44, lon: 12.32, airports: [{ code: 'VCE', name: 'Marco Polo', transferMin: 40 }], busStation: 'Piazzale Roma', metro: false },
  { id: 'viena', name: 'Viena', state: 'AUT', country: 'Áustria', lat: 48.21, lon: 16.37, airports: [{ code: 'VIE', name: 'Schwechat', transferMin: 35 }], busStation: 'Vienna International Busterminal', metro: true },
  { id: 'praga', name: 'Praga', state: 'TCH', country: 'Tchéquia', lat: 50.08, lon: 14.44, airports: [{ code: 'PRG', name: 'Václav Havel', transferMin: 35 }], busStation: 'Terminal Florenc', metro: true },
  { id: 'bruxelas', name: 'Bruxelas', state: 'BEL', country: 'Bélgica', lat: 50.85, lon: 4.35, airports: [{ code: 'BRU', name: 'Zaventem', transferMin: 30 }], busStation: 'Terminal Bruxelles-Nord', metro: true },
  { id: 'manchester', name: 'Manchester', state: 'ING', country: 'Inglaterra', lat: 53.48, lon: -2.24, airports: [{ code: 'MAN', name: 'Manchester Airport', transferMin: 30 }], busStation: 'Chorlton Street Coach Station', metro: true },
];

/**
 * Aeroportos (reais, tempos de transfer simulados) das cidades-sede que antes eram só cadastro: com eles dá
 * para comprar voo, ingresso e hospedagem para qualquer jogo da Champions e das seleções.
 */
const HOME_AIRPORTS: Record<string, Airport[]> = {
  ...LIGAS_AIRPORTS,
  ...Object.fromEntries(['khobar', 'dublin', 'cardiff', 'nairobi', 'dar-es-salaam', 'kampala'].map((k) => [k, EXTRA_CAPITAL_AIRPORTS[k]])),
  dortmund: [{ code: 'DTM', name: 'Dortmund', transferMin: 30 }, { code: 'DUS', name: 'Düsseldorf', transferMin: 70 }],
  'liverpool-ing': [{ code: 'LPL', name: 'John Lennon', transferMin: 35 }],
  turim: [{ code: 'TRN', name: 'Turim-Caselle', transferMin: 35 }],
  napoles: [{ code: 'NAP', name: 'Capodichino', transferMin: 25 }],
  bergamo: [{ code: 'BGY', name: 'Orio al Serio', transferMin: 25 }],
  leverkusen: [{ code: 'CGN', name: 'Colônia/Bonn', transferMin: 40 }],
  leipzig: [{ code: 'LEJ', name: 'Leipzig/Halle', transferMin: 40 }],
  frankfurt: [{ code: 'FRA', name: 'Frankfurt', transferMin: 30 }],
  eindhoven: [{ code: 'EIN', name: 'Eindhoven', transferMin: 20 }],
  glasgow: [{ code: 'GLA', name: 'Glasgow', transferMin: 30 }],
  newcastle: [{ code: 'NCL', name: 'Newcastle', transferMin: 30 }],
  birmingham: [{ code: 'BHX', name: 'Birmingham', transferMin: 30 }],
  marselha: [{ code: 'MRS', name: 'Marselha Provença', transferMin: 40 }],
  monaco: [{ code: 'NCE', name: 'Nice Côte d\'Azur', transferMin: 45 }],
  villarreal: [{ code: 'CDT', name: 'Castellón', transferMin: 35 }, { code: 'VLC', name: 'Valência', transferMin: 70 }],
  bilbao: [{ code: 'BIO', name: 'Bilbao', transferMin: 35 }],
  // Liga argentina: cidades-sede fora de Buenos Aires (voo via Aeroparque)
  rosario: [{ code: 'ROS', name: 'Islas Malvinas', transferMin: 30 }],
  'cordoba-ar': [{ code: 'COR', name: 'Ingeniero Taravella', transferMin: 40 }],
  mendoza: [{ code: 'MDZ', name: 'El Plumerillo', transferMin: 30 }],
  tucuman: [{ code: 'TUC', name: 'Benjamín Matienzo', transferMin: 30 }],
  'santa-fe-ar': [{ code: 'SFN', name: 'Sauce Viejo', transferMin: 35 }],
  'santiago-del-estero': [{ code: 'SDE', name: 'Madre de Ciudades', transferMin: 20 }],
  bruges: [{ code: 'OST', name: 'Ostende-Bruges', transferMin: 35 }],
  istambul: [{ code: 'IST', name: 'Istambul', transferMin: 60 }],
  casablanca: [{ code: 'CMN', name: 'Mohammed V', transferMin: 50 }],
  rabat: [{ code: 'RBA', name: 'Rabat-Salé', transferMin: 25 }],
  marrakech: [{ code: 'RAK', name: 'Menara', transferMin: 20 }],
  columbus: [{ code: 'CMH', name: 'John Glenn', transferMin: 25 }],
  nashville: [{ code: 'BNA', name: 'Nashville', transferMin: 25 }],
  'st-louis': [{ code: 'STL', name: 'Lambert', transferMin: 30 }],
  'san-jose': [{ code: 'SJC', name: 'Norman Y. Mineta', transferMin: 20 }],
  'san-diego': [{ code: 'SAN', name: 'San Diego International', transferMin: 15 }],
  brisbane: [{ code: 'BNE', name: 'Brisbane', transferMin: 30 }],
  riad: [{ code: 'RUH', name: 'Rei Khalid', transferMin: 45 }],
  jeddah: [{ code: 'JED', name: 'Rei Abdulaziz', transferMin: 45 }],
  toluca: [{ code: 'TLC', name: 'Adolfo López Mateos', transferMin: 25 }, { code: 'MEX', name: 'Benito Juárez (Cidade do México)', transferMin: 80 }],
  'cidade-do-mexico': [{ code: 'MEX', name: 'Benito Juárez', transferMin: 40 }],
  monterrey: [{ code: 'MTY', name: 'General Mariano Escobedo', transferMin: 40 }],
  seattle: [{ code: 'SEA', name: 'Seattle-Tacoma', transferMin: 35 }],
  cairo: [{ code: 'CAI', name: 'Cairo International', transferMin: 50 }],
  pretoria: [{ code: 'JNB', name: 'O. R. Tambo (Joanesburgo)', transferMin: 55 }],
  tunis: [{ code: 'TUN', name: 'Túnis-Cartago', transferMin: 25 }],
  saitama: [{ code: 'HND', name: 'Tóquio-Haneda', transferMin: 75 }, { code: 'NRT', name: 'Tóquio-Narita', transferMin: 110 }],
  ulsan: [{ code: 'USN', name: 'Ulsan', transferMin: 30 }, { code: 'PUS', name: 'Busan-Gimhae', transferMin: 80 }],
  auckland: [{ code: 'AKL', name: 'Auckland', transferMin: 35 }],
  barranquilla: [{ code: 'BAQ', name: 'Ernesto Cortissoz', transferMin: 20 }],
};

/** Aeroportos reais das capitais das seleções (por código da seleção; tempos de transfer simulados). */
const CAPITAL_AIRPORTS: Record<string, Airport[]> = {
  ...EXTRA_CAPITAL_AIRPORTS,
  bra: [{ code: 'BSB', name: 'Presidente Juscelino Kubitschek', transferMin: 25 }], arg: [{ code: 'EZE', name: 'Ministro Pistarini (Ezeiza)', transferMin: 55 }, { code: 'AEP', name: 'Jorge Newbery', transferMin: 20 }],
  uru: [{ code: 'MVD', name: 'Carrasco', transferMin: 30 }], col: [{ code: 'BOG', name: 'El Dorado', transferMin: 35 }], ecu: [{ code: 'UIO', name: 'Mariscal Sucre', transferMin: 55 }],
  par: [{ code: 'ASU', name: 'Silvio Pettirossi', transferMin: 35 }], per: [{ code: 'LIM', name: 'Jorge Chávez', transferMin: 45 }], chi: [{ code: 'SCL', name: 'Arturo Merino Benítez', transferMin: 40 }],
  ven: [{ code: 'CCS', name: 'Simón Bolívar (Maiquetía)', transferMin: 60 }], bol: [{ code: 'LPB', name: 'El Alto', transferMin: 40 }],
  esp: [{ code: 'MAD', name: 'Adolfo Suárez Madrid-Barajas', transferMin: 30 }], por: [{ code: 'LIS', name: 'Humberto Delgado', transferMin: 25 }], fra: [{ code: 'CDG', name: 'Charles de Gaulle', transferMin: 50 }, { code: 'ORY', name: 'Orly', transferMin: 40 }],
  eng: [{ code: 'LHR', name: 'Heathrow', transferMin: 50 }, { code: 'LGW', name: 'Gatwick', transferMin: 70 }], ned: [{ code: 'AMS', name: 'Schiphol', transferMin: 30 }], ger: [{ code: 'BER', name: 'Brandemburgo', transferMin: 40 }],
  bel: [{ code: 'BRU', name: 'Zaventem', transferMin: 30 }], cro: [{ code: 'ZAG', name: 'Franjo Tuđman', transferMin: 30 }], ita: [{ code: 'FCO', name: 'Fiumicino', transferMin: 50 }],
  sui: [{ code: 'BRN', name: 'Berna-Belp', transferMin: 25 }, { code: 'ZRH', name: 'Zurique', transferMin: 70 }], den: [{ code: 'CPH', name: 'Kastrup', transferMin: 25 }], aut: [{ code: 'VIE', name: 'Schwechat', transferMin: 35 }],
  nor: [{ code: 'OSL', name: 'Gardermoen', transferMin: 45 }], tur: [{ code: 'ESB', name: 'Esenboğa', transferMin: 45 }], swe: [{ code: 'ARN', name: 'Arlanda', transferMin: 40 }],
  pol: [{ code: 'WAW', name: 'Chopin', transferMin: 30 }], sco: [{ code: 'EDI', name: 'Edimburgo', transferMin: 35 }], isl: [{ code: 'KEF', name: 'Keflavík', transferMin: 50 }],
  mar: [{ code: 'RBA', name: 'Rabat-Salé', transferMin: 25 }], sen: [{ code: 'DSS', name: 'Blaise Diagne', transferMin: 60 }], egy: [{ code: 'CAI', name: 'Cairo International', transferMin: 50 }],
  nga: [{ code: 'ABV', name: 'Nnamdi Azikiwe', transferMin: 40 }], alg: [{ code: 'ALG', name: 'Houari Boumediene', transferMin: 35 }], civ: [{ code: 'ABJ', name: 'Félix-Houphouët-Boigny (Abidjan)', transferMin: 200 }],
  tun: [{ code: 'TUN', name: 'Túnis-Cartago', transferMin: 25 }], gha: [{ code: 'ACC', name: 'Kotoka', transferMin: 30 }], rsa: [{ code: 'JNB', name: 'O. R. Tambo (Joanesburgo)', transferMin: 55 }],
  cod: [{ code: 'FIH', name: "N'djili", transferMin: 40 }], zam: [{ code: 'LUN', name: 'Kenneth Kaunda', transferMin: 30 }],
  jpn: [{ code: 'HND', name: 'Haneda', transferMin: 50 }, { code: 'NRT', name: 'Narita', transferMin: 90 }], kor: [{ code: 'ICN', name: 'Incheon', transferMin: 60 }], aus: [{ code: 'CBR', name: 'Camberra', transferMin: 20 }],
  irn: [{ code: 'IKA', name: 'Imam Khomeini', transferMin: 55 }], ksa: [{ code: 'RUH', name: 'Rei Khalid', transferMin: 45 }], uzb: [{ code: 'TAS', name: 'Islam Karimov', transferMin: 25 }],
  jor: [{ code: 'AMM', name: 'Rainha Alia', transferMin: 45 }], qat: [{ code: 'DOH', name: 'Hamad', transferMin: 25 }], chn: [{ code: 'PEK', name: 'Pequim Capital', transferMin: 55 }, { code: 'PKX', name: 'Pequim Daxing', transferMin: 70 }],
  usa: [{ code: 'DCA', name: 'Ronald Reagan', transferMin: 25 }, { code: 'IAD', name: 'Dulles', transferMin: 50 }], mex: [{ code: 'MEX', name: 'Benito Juárez', transferMin: 40 }], can: [{ code: 'YOW', name: 'Ottawa Macdonald-Cartier', transferMin: 25 }],
  pan: [{ code: 'PTY', name: 'Tocumen', transferMin: 40 }], crc: [{ code: 'SJO', name: 'Juan Santamaría', transferMin: 35 }], jam: [{ code: 'KIN', name: 'Norman Manley', transferMin: 35 }],
  hai: [{ code: 'PAP', name: 'Toussaint Louverture', transferMin: 30 }], nzl: [{ code: 'WLG', name: 'Wellington', transferMin: 20 }],
};

/** Cidades-sede dos clubes de fora da América do Sul: só para o cadastro dos clubes (não há viagem para lá). */
const WORLD_HOMES_BASE: City[] = ([
  ['dortmund', 'Dortmund', 'Alemanha', 51.51, 7.47],
  ['liverpool-ing', 'Liverpool', 'Inglaterra', 53.41, -2.98],
  ['turim', 'Turim', 'Itália', 45.07, 7.69], ['toluca', 'Toluca', 'México', 19.29, -99.66], ['cidade-do-mexico', 'Cidade do México', 'México', 19.43, -99.13],
  ['monterrey', 'Monterrey', 'México', 25.69, -100.32], ['seattle', 'Seattle', 'Estados Unidos', 47.61, -122.33], ['cairo', 'Cairo', 'Egito', 30.04, 31.24],
  ['pretoria', 'Pretória', 'África do Sul', -25.75, 28.19], ['tunis', 'Túnis', 'Tunísia', 36.81, 10.18], ['riad', 'Riad', 'Arábia Saudita', 24.71, 46.68],
  ['jeddah', 'Jidá', 'Arábia Saudita', 21.49, 39.19], ['saitama', 'Saitama', 'Japão', 35.86, 139.65], ['ulsan', 'Ulsan', 'Coreia do Sul', 35.54, 129.31],
  ['auckland', 'Auckland', 'Nova Zelândia', -36.85, 174.76], ['barranquilla', 'Barranquilla', 'Colômbia', 10.96, -74.8],
  ['rosario', 'Rosário', 'Argentina', -32.95, -60.64], ['cordoba-ar', 'Córdoba (ARG)', 'Argentina', -31.42, -64.18], ['mendoza', 'Mendoza', 'Argentina', -32.89, -68.84],
  ['tucuman', 'Tucumán', 'Argentina', -26.81, -65.22], ['santa-fe-ar', 'Santa Fé (ARG)', 'Argentina', -31.63, -60.7], ['santiago-del-estero', 'Santiago del Estero', 'Argentina', -27.78, -64.26],
] as const).concat(CHAMPIONS_HOMES as never).concat(NATION_VENUE_HOMES as never).concat(EURO_HOMES as never).concat(CUP_HOMES as never).concat(LIGAS_HOMES as never).map(([id, name, country, lat, lon]) => ({ id, name, state: '', country, lat, lon, airports: HOME_AIRPORTS[id] ?? EURO_AIRPORTS[id] ?? CUP_AIRPORTS[id] ?? [], busStation: (HOME_AIRPORTS[id] ?? EURO_AIRPORTS[id] ?? CUP_AIRPORTS[id]) ? `Estação rodoviária de ${name}` : '', metro: false }));
export const WORLD_HOMES: City[] = [...WORLD_HOMES_BASE, ...NATION_HOMES.map((c) => {
  const airports = CAPITAL_AIRPORTS[c.id.slice(4)] ?? [];
  return airports.length ? { ...c, airports, busStation: `Estação rodoviária de ${c.name}` } : c;
})];

const CITY_MAP = new Map([...CITIES, ...WORLD_HOMES, ...BR_EXTRA_CITIES].map((c) => [c.id, c]));
export const cityById = (id: string) => CITY_MAP.get(id)!;
/** Cidades do Brasil (onde o personagem pode morar). */
export const BR_CITIES = CITIES.filter((c) => c.country === 'Brasil');
export const STATES = Array.from(new Set(BR_CITIES.map((c) => c.state))).sort();
export const isForeign = (cityId: string) => cityById(cityId).country !== 'Brasil';
/** Trecho que cruza fronteira (exige documento e passa pela imigração). */
export const crossesBorder = (a: string, b: string) => cityById(a).country !== cityById(b).country;

/** Distância em linha reta (km) */
export function haversineKm(a: City, b: City): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Distância rodoviária estimada (km) */
export function roadKm(aId: string, bId: string): number {
  if (aId === bId) return 0;
  return Math.round(haversineKm(cityById(aId), cityById(bId)) * 1.25);
}
