// Perguntas do Quiz do intervalo. Só fatos conhecidos do futebol; as perguntas sobre clubes
// (estádio e cidade) saem dos próprios dados do jogo.
export interface QuizQ { q: string; a: string; wrong: [string, string, string]; fun?: string }

export const QUIZ: QuizQ[] = [
  { q: 'Quantas Copas do Mundo masculinas o Brasil ganhou?', a: '5', wrong: ['4', '6', '3'], fun: '1958, 1962, 1970, 1994 e 2002.' },
  { q: 'Em que ano o Brasil foi campeão mundial pela primeira vez?', a: '1958', wrong: ['1950', '1962', '1970'] },
  { q: 'Quem é o maior artilheiro da história das Copas do Mundo masculinas?', a: 'Miroslav Klose', wrong: ['Ronaldo', 'Pelé', 'Gerd Müller'], fun: 'Klose fez 16 gols em Copas.' },
  { q: 'Quem venceu a Copa do Mundo de 2022?', a: 'Argentina', wrong: ['França', 'Brasil', 'Croácia'] },
  { q: 'Quem venceu a Copa do Mundo de 2010?', a: 'Espanha', wrong: ['Holanda', 'Alemanha', 'Uruguai'] },
  { q: 'Onde foi a Copa do Mundo de 2002?', a: 'Japão e Coreia do Sul', wrong: ['Alemanha', 'França', 'Estados Unidos'] },
  { q: 'Qual estádio recebeu as finais da Copa de 1950 e de 2014?', a: 'Maracanã', wrong: ['Morumbi', 'Mineirão', 'Pacaembu'] },
  { q: 'Em que ano aconteceu o "Maracanazo"?', a: '1950', wrong: ['1954', '1958', '1946'] },
  { q: 'Em que cidade nasceu o Pelé?', a: 'Três Corações (MG)', wrong: ['Santos (SP)', 'Rio de Janeiro (RJ)', 'Bauru (SP)'] },
  { q: 'Qual clube Pelé defendeu durante a maior parte da carreira?', a: 'Santos', wrong: ['Corinthians', 'Flamengo', 'Cruzeiro'] },
  { q: 'Quantas Copas do Mundo o Pelé ganhou como jogador?', a: '3', wrong: ['2', '4', '1'] },
  { q: 'Quantas vezes o Corinthians foi campeão mundial de clubes da FIFA?', a: '2', wrong: ['1', '3', '0'], fun: 'Em 2000 e em 2012.' },
  { q: 'Em que ano o Corinthians ganhou a Libertadores?', a: '2012', wrong: ['2010', '2000', '2015'] },
  { q: 'Qual seleção Maradona levou ao título mundial em 1986?', a: 'Argentina', wrong: ['Itália', 'Uruguai', 'Brasil'] },
  { q: 'Quem foi o adversário do Brasil na final da Copa de 1994?', a: 'Itália', wrong: ['Suécia', 'Alemanha', 'Argentina'], fun: 'O Brasil venceu nos pênaltis.' },
  { q: 'Quem organiza a Libertadores?', a: 'CONMEBOL', wrong: ['CBF', 'FIFA', 'UEFA'] },
  { q: 'Quantos clubes disputam a Série A do Brasileirão?', a: '20', wrong: ['18', '22', '24'] },
  { q: 'Quantos pontos vale uma vitória no Brasileirão?', a: '3', wrong: ['2', '1', '4'] },
  { q: 'Quantos jogadores cada time coloca em campo (com o goleiro)?', a: '11', wrong: ['10', '12', '9'] },
  { q: 'A que distância da linha do gol fica a marca do pênalti?', a: '11 metros', wrong: ['9 metros', '12 metros', '10 metros'] },
  { q: 'Qual cartão significa expulsão?', a: 'Vermelho', wrong: ['Amarelo', 'Azul', 'Branco'] },
  { q: 'O que significa a sigla VAR?', a: 'Árbitro assistente de vídeo', wrong: ['Voto de arbitragem rápida', 'Validação de atletas registrados', 'Visão aérea do regulamento'] },
  { q: 'Quantos minutos tem o tempo normal de uma partida?', a: '90', wrong: ['80', '100', '120'] },
  { q: 'Qual seleção tem mais Copas do Mundo masculinas?', a: 'Brasil', wrong: ['Alemanha', 'Itália', 'Argentina'] },
  { q: 'Que apelido ficou famoso para o Ronaldo Nazário?', a: 'Fenômeno', wrong: ['Rei', 'Galinho', 'Imperador do Sul'] },
  { q: 'Em que ano a seleção brasileira ganhou a Copa de Japão e Coreia?', a: '2002', wrong: ['1998', '2006', '1994'] },
  { q: 'Qual país sediou a Copa do Mundo de 2014?', a: 'Brasil', wrong: ['África do Sul', 'Rússia', 'Alemanha'] },
];

export const DYN_KINDS = ['stadium', 'city'] as const;
