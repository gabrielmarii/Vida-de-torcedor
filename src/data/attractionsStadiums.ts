// Tours de estádios usados pelo "Estádio dos sonhos" (Viagens › Estádios).
// Os ESTÁDIOS são reais; horários, preços, duração e deslocamento são SIMULADOS.

import type { Spot } from './attractions';

const MON = [1];

type Row = [id: string, name: string, emoji: string, price: number, minutes: number, travelMin: number, star: 1 | 2 | 3, desc: string, fact: string, souvenir: string, closed?: number[]];

const C = (cityId: string, rows: Row[]): Spot[] =>
  rows.map(([id, name, emoji, price, minutes, travelMin, star, desc, fact, souvenir, closed]) => ({
    id: `${cityId}:${id}`, cityId, name, kind: 'futebol', emoji, open: 9, close: 17, price, minutes, travelMin, star, desc, fact, souvenir, ...(closed ? { closed } : {}),
  }));

export const STADIUM_SPOTS: Spot[] = [
  ...C('curitiba', [['couto-pereira', 'Couto Pereira (Coritiba)', '💚', 30, 75, 20, 1, 'A casa do Coxa, com a arquibancada mais barulhenta do Paraná.', 'A torcida do Coxa Branca ocupa as cadeiras como um muro verde.', 'Cachecol do Coxa', MON]]),
  ...C('rio', [
    ['sao-januario', 'São Januário (Vasco)', '⚫', 35, 80, 25, 2, 'O gigante da Colina, estádio histórico e tombado.', 'Foi o maior estádio do país na década de 1930.', 'Flâmula de São Januário'],
    ['nilton-santos', 'Estádio Nilton Santos (Botafogo)', '⭐', 40, 80, 25, 1, 'O Engenhão, casa do Glorioso e sede da Olimpíada de 2016.', 'O nome homenageia a Enciclopédia do Futebol.', 'Chaveiro do Engenhão'],
  ]),
  ...C('salvador', [['barradao', 'Barradão (Vitória)', '🔴', 30, 70, 30, 1, 'O estádio do Leão da Barra, com a Fonte Nova do outro lado da cidade.', 'O Barradão tem um dos gramados mais elogiados do Nordeste.', 'Ímã do Barradão']]),
  ...C('natal', [['arena-dunas', 'Arena das Dunas', '🏟️', 30, 75, 25, 1, 'Estádio da Copa de 2014 com cobertura que lembra as dunas.', 'O desenho da cobertura copia as dunas de Natal.', 'Ímã da Arena das Dunas']]),
  ...C('recife', [['arena-pe-copa', 'Arena Pernambuco (Copa de 2014)', '🏟️', 30, 75, 45, 1, 'O estádio da Copa de 2014 em São Lourenço da Mata.', 'Fica a mais de 20 km do centro, num polo novo da região.', 'Chaveiro da Arena Pernambuco']]),
  ...C('buenos-aires', [['monumental-nunez', 'Estadio Más Monumental (River Plate)', '🔴', 90, 110, 30, 3, 'O monumental do River, onde a Argentina ganhou a Copa de 1978.', 'Tem capacidade para mais de 85 mil pessoas, a maior da Argentina.', 'Cachecol do River']]),
  ...C('santiago', [['nacional-santiago', 'Estadio Nacional (Santiago)', '🇨🇱', 25, 80, 25, 2, 'O estádio-símbolo do Chile, com 70 anos de história.', 'Foi sede da final da Copa do Mundo de 1962.', 'Ímã do Estadio Nacional']]),
  ...C('lima', [['monumental-lima', 'Estadio Monumental (Universitario)', '🟤', 35, 80, 30, 2, 'O maior estádio do Peru, casa da U.', 'Já sediou finais de Libertadores e fica lotado de torcida crema.', 'Cachecol da U']]),
  ...C('bogota', [['el-campin', 'Estadio El Campín', '🇨🇴', 30, 80, 25, 2, 'Casa de Millonarios e Santa Fe, no coração de Bogotá.', 'O gramado fica a 2.600 metros de altitude.', 'Ímã do El Campín']]),
  ...C('medellin', [['atanasio-girardot', 'Estadio Atanasio Girardot', '🟢', 30, 80, 25, 1, 'A casa de Atlético Nacional e Independiente Medellín.', 'Os dois clubes dividem o estádio e a torcida lota as noites de dérbi.', 'Cachecol do Atanasio']]),
  ...C('nova-york', [['metlife', 'MetLife Stadium', '🏟️', 85, 90, 50, 2, 'Estádio de Giants e Jets, palco da final do Mundial de Clubes de 2025.', 'É a casa de duas equipes de futebol americano ao mesmo tempo.', 'Boné do MetLife']]),
];
