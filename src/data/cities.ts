// Cidades, aeroportos e rodoviárias reais. Coordenadas aproximadas,
// usadas para calcular distâncias (linha reta + fator de estrada).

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
}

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
];

export const cityById = (id: string) => CITIES.find((c) => c.id === id)!;
export const STATES = Array.from(new Set(CITIES.map((c) => c.state))).sort();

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
