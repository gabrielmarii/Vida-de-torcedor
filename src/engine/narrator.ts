// Narrador do jogo ao vivo: muitas variações de frase por tipo de lance,
// tom que muda conforme a competição e contexto (virada, abertura, drama).
// Sem nomes reais de narradores. Determinístico por semente.

import type { Competition } from './types';

export type Tone = 'normal' | 'decisao' | 'continental' | 'classico' | 'estadual';

export function toneOf(comp: Competition, stage?: string): Tone {
  if (comp === 'libertadores' || comp === 'sulamericana' || comp === 'champions' || comp === 'europa' || comp === 'conference' || comp === 'super-uefa' || comp === 'intercontinental' || comp === 'mundial') return 'continental';
  if (comp === 'supercopa' || comp === 'recopa' || comp.startsWith('super-') || (stage && /final|semi|quartas|oitavas/i.test(stage))) return 'decisao';
  if (comp === 'estadual') return 'estadual';
  return 'normal';
}

const pick = <T,>(arr: readonly T[], n: number) => arr[Math.abs(n) % arr.length];

export const GOAL_HOW = [
  'bate cruzado, no canto do goleiro', 'sobe mais que todo mundo e testa para o fundo da rede', 'aproveita o rebote e empurra para dentro',
  'tabela pelo meio e toca na saída do goleiro', 'solta uma bomba de fora da área', 'dribla o zagueiro e finaliza com categoria',
  'completa de primeira o cruzamento rasteiro', 'acerta uma cobrança de falta no ângulo', 'cobre o goleiro com um toque sutil',
  'chega batendo de primeira, sem deixar cair', 'escora de peito e chuta no contrapé do goleiro', 'recebe na entrada da área e bate colocado',
  'sai na cara do gol e finaliza com frieza', 'aparece no segundo pau e só empurra', 'dá um belo chapéu no goleiro e vê a bola morrer na rede',
  'cabeceia no canto, sem chance de defesa', 'bate de trivela e a bola faz a curva certa', 'aproveita o erro na saída de bola e não perdoa',
  'arranca desde o meio-campo e finaliza na saída', 'tira do goleiro de cobertura num lance genial',
];
const GOL_BUILD: Record<Tone, string[]> = {
  normal: ['GOOOOOL DO {C}!', 'É GOOOL! {C} balança a rede!', 'GOL! GOL! GOL do {C}!', 'Pra dentro! GOOOL do {C}!', 'Olha o gol! {C} abre o grito!'],
  decisao: ['GOOOOL! GOOOL DO {C}! Num jogo que vale taça!', 'É DO {C}! O estádio vem abaixo numa decisão!', 'GOL NA PARTIDA DECISIVA! {C} faz!', 'EXPLODE A TORCIDA! É do {C}!'],
  continental: ['GOOOL DO {C}! Noite de gala pela América!', 'É GOL! {C} faz e o continente inteiro vê!', 'GOOOOL! {C} cala o estádio e vira assunto no mundo!', 'GOL INTERNACIONAL! {C} balança a rede!'],
  classico: ['É CLÁSSICO E É GOL DO {C}!', 'GOOOL! Na rivalidade, quem vibra é o {C}!'],
  estadual: ['GOL! O {C} balança a rede no estadual!', 'É GOOOL do {C}! Campeonato pegando fogo!', 'Gol do {C}, e a torcida do interior canta alto!'],
};
const GOL_CTX = {
  abertura: ['Abre o placar!', 'Quem marca primeiro sai na frente!', 'Quebra o zero a zero!'],
  empate: ['Empata o jogo!', 'Está tudo igual de novo!', 'Gol de empate, a partida recomeça!'],
  frente: ['Passa à frente no placar!', 'Coloca o time na frente!', 'Desempata e a torcida vai ao delírio!'],
  virada: ['É A VIRADA! Reviravolta incrível!', 'VIRA O JOGO! Que loucura!', 'Vira a partida e o estádio chacoalha!'],
  ampliar: ['Amplia a vantagem!', 'Aumenta o placar e esfria o rival!', 'Tá tranquilo agora, vantagem maior!'],
  descontar: ['Diminui! Ainda tem jogo!', 'Desconta, e a esperança volta!', 'Reage no placar e o jogo esquenta!'],
  tarde: ['No finalzinho! Que drama!', 'Gol nos acréscimos, coração na mão!', 'Aos 45 do segundo tempo, loucura total!'],
  goleada: ['Goleada se desenhando!', 'Passeio em campo!', 'É show de bola!'],
};
export type GoalCtx = keyof typeof GOL_CTX | 'normal';

/** Contexto do gol: placar ANTES do gol do ponto de vista de quem marcou. */
export function goalContext(minute: number, mine: number, theirs: number, trailedBefore = false): GoalCtx {
  if (minute >= 88) return 'tarde';
  if (mine === 0 && theirs === 0) return 'abertura';
  if (mine + 1 === theirs) return 'empate';
  if (mine === theirs) return trailedBefore ? 'virada' : 'frente';
  if (mine - theirs >= 3) return 'goleada';
  if (mine > theirs) return 'ampliar';
  return 'descontar';
}

export function goalText(clubName: string, player: string, tone: Tone, ctx: GoalCtx, seed: number, penalty = false) {
  const head = pick(GOL_BUILD[tone], seed).replaceAll('{C}', clubName.toUpperCase());
  const tail = ctx === 'normal' ? '' : ' ' + pick(GOL_CTX[ctx], seed >> 3);
  if (penalty) return `${head} ${player} bate o pênalti ${pick(['no canto, sem chance para o goleiro', 'forte, no meio do gol', 'de cavadinha, com muita coragem', 'rasteiro, de pé direito'], seed >> 2)}!${tail}`;
  return `${head} ${player} ${pick(GOAL_HOW, seed >> 1)}!${tail}`;
}

export const PEN_FOR = [
  'PÊNALTI para o {c}! {p} cai na área após o toque do zagueiro. O árbitro não hesita!',
  'Marcou! Pênalti para o {c}, e {p} pega a bola.',
  'Mão na bola dentro da área! Pênalti para o {c}!',
  'O VAR chama o árbitro… é pênalti para o {c}! {p} vai para a cobrança.',
];

export const CHANCE = [
  '{p} arrisca de fora da área e manda por cima do gol.', '{p} recebe na cara do gol e chuta para fora! Que chance perdida!',
  'Cruzamento perigoso do {c}, e a zaga afasta no susto.', '{p} cabeceia com perigo, a bola passa raspando a trave.',
  'Contra-ataque rápido do {c}! {p} demora a finalizar e é desarmado.', '{p} invade a área, corta o marcador e chuta travado.',
  'Triangulação bonita do {c}, {p} fica no meio do caminho e perde o tempo da bola.', '{p} bate de primeira e o chute sai torto, longe do gol.',
  'Bola enfiada para {p}, mas o goleiro sai bem e fecha o ângulo.', 'Pressão do {c}! A bola sobra para {p}, que chuta na rebatida e manda para fora.',
  'Que lançamento! {p} domina, mas o zagueiro chega para o corte providencial.', '{p} tenta o chapéu e a bola passa por cima do travessão.',
  'O {c} chega com perigo pela esquerda e {p} finaliza em cima do marcador.', 'Bate-rebate na área, ninguém acerta o chute! {p} quase aproveita.',
];

/** Variações extras de lances (mais jogadas diferentes: bola aérea, contra-ataque, drible, finalização de longe). */
export const CHANCE_EXTRA = [
  'Jogada de linha de fundo do {c}! {p} cruza rasteiro e ninguém chega para completar.', '{p} dá um drible desconcertante no lateral e cruza para a área, a zaga limpa.',
  'Lançamento de trinta metros do {c}: {p} cabeceia, mas sem direção.', '{p} ganha na corrida, entra na área e é travado no último instante.',
  'Chute colocado de {p} de fora da área, a bola sai rente à trave!', 'Boa troca de passes do {c} pelo meio, {p} finaliza e a bola bate na zaga.',
  'Bola alçada na área, {p} sobe mais alto que todos, mas cabeceia para fora.', 'Passe açucarado para {p}, que domina mal e desperdiça a oportunidade.',
  'Saída de bola errada do {o} e {p} aproveita! Finaliza forte, pra fora por pouco.', '{p} vira o jogo para a ponta, o ataque do {c} respira e cria perigo.',
  'Sequência de toques de calcanhar, {p} quase surpreende a defesa!', 'Pressão alta do {c} funciona: {p} rouba a bola e chuta, bloqueado.',
  'Cobrança rápida, {p} acha o companheiro livre, mas a bandeira cancela.', 'Bola longa nas costas da defesa, {p} corre sozinho e chuta em cima do goleiro!',
  '{p} tenta de bicicleta na área e a bola explode no zagueiro. Que ousadia!', 'Passe de letra de {p}, que quase libera o companheiro na cara do gol.',
];
export const FALTA_EXTRA = [
  'Jogo truncado no meio-campo, muita marcação e pouca bola rolando.', 'O árbitro conversa com {p} depois de falta forte. Cartão está perto.',
  'Falta do {o} em {p} perto da lateral. O {c} cobra com a bola no alto.', 'Banco de reservas do {c} reclama muito da marcação do árbitro.',
];
/** Frases por momento do jogo (começo, pressão final, jogo morno). */
export const SITUACIONAL = {
  inicio: ['O {c} começa a partida mais agressivo, marcando alto.', 'Os times se estudam nos primeiros minutos, sem pressa.', 'Primeiros minutos de muita disputa de bola no meio-campo.'],
  fim_perdendo: ['O {c} joga tudo no ataque, só pensa no empate!', 'Pressão total do {c}, a bola não sai do campo do {o}.', 'O banco do {c} pede velocidade, falta pouco!'],
  fim_ganhando: ['O {c} segura a bola no campo de ataque, o relógio é aliado.', 'Cera no {c}: o time administra a vantagem no canto da bandeira.', 'O {c} fecha os espaços e joga pelo erro do {o}.'],
  fim_empate: ['Jogo aberto no fim! Os dois times arriscam por uma vitória de última hora.', 'Os minutos finais são de nervos à flor da pele no estádio.'],
  morno: ['O jogo esfria e a torcida pede mais velocidade do time.', 'Muitos passes sem objetivo e a partida perde ritmo.'],
};

export const TRAVE = [
  'NA TRAVE! {p} acerta o poste e o estádio inteiro leva a mão à cabeça!', 'Uhhh! {p} carimba o travessão!', 'No pé da trave! {p} quase marca um golaço.',
  'BATEU E VOLTOU! {p} explode no poste e a bola não quer entrar!', 'Que azar! {p} chuta com categoria, trave! O goleiro estava vencido!',
  'O travessão salva o {o}! {p} bate de fora da área e a bola treme o gol.',
];
export const DEFESA = [
  'Que defesa! O goleiro do {o} voa e espalma o chute de {p}.', '{p} finaliza firme, mas o goleiro do {o} segura sem dar rebote.',
  'Milagre! Defesa à queima-roupa no chute de {p}.', 'O goleiro do {o} salva o time! {p} já ia comemorar.',
  'Defesaça! {p} bate no canto e o goleiro faz o impossível.', 'Duelo individual: {p} contra o goleiro do {o}, e o goleiro vence.',
  'Chute colocado de {p}, mas a mão firme do goleiro do {o} tira para escanteio.',
];
export const ESCANTEIO = [
  'Escanteio para o {c}. {p} vai para a cobrança…', 'A bola desvia na zaga: escanteio para o {c}.', 'Pressão do {c}, e a zaga manda para a linha de fundo. Escanteio!',
  'Todo mundo na área! {p} levanta a bola do escanteio.', 'Escanteio curto do {c}, tabelinha pela lateral…',
];
export const FALTA = [
  'Falta perigosa para o {c} na entrada da área. {p} cobra na barreira.', 'Falta dura em {p}. O jogo fica quente!', 'Árbitro marca falta e o jogo para um instante. {p} reclama.',
  'Entrada forte em {p}, os jogadores se estranham. O árbitro pede calma.', 'Falta no meio-campo, o {c} prefere tocar curto e manter a posse.',
];
export const IMPEDIMENTO = [
  '{p} manda para a rede, mas a bandeira sobe: impedimento!', 'Lançamento longo para {p}… impedido.', 'O auxiliar levanta a bandeira: {p} estava adiantado.',
  'Linha de impedimento bem montada pelo {o}. {p} cai na armadilha.',
];
export const AMARELO = [
  'Cartão amarelo para {p} ({c}) depois de uma entrada atrasada.', 'O árbitro mostra o amarelo para {p}, que reclamou demais.', '{p} para o contra-ataque com falta: amarelo.',
  'Amarelo para {p}. Está pendurado e precisa de cuidado agora.', 'O árbitro saca o cartão para {p} depois de falta tática.',
];
export const VERMELHO = [
  'EXPULSO! {p} recebe o vermelho e o {c} fica com um a menos!', 'Vermelho direto para {p}! Entrada violenta e o {c} perde um jogador.',
  'Segundo amarelo e rua! {p} deixa o {c} com dez em campo!', 'O VAR chama, o árbitro revisa e expulsa {p}! Ninguém acredita no estádio.',
];
export const VAR_OK = [
  'O VAR revisa o lance… gol confirmado!', 'Silêncio no estádio: o VAR checa a jogada. Gol confirmado!', 'Árbitro vai ao monitor, olha com calma… e confirma o gol!',
];

/** Frases de TV logo após o gol (replay). Retorna o texto do replay. */
export const REPLAY = [
  '📺 REPLAY: olha o lance de novo, que jogada de {p}!', '📺 REPLAY: câmera lenta do gol de {p}, de outro ângulo.',
  '📺 REPLAY: a jogada do gol começa lá atrás, vale rever!', '📺 REPLAY: {p} no detalhe, olha o domínio e a finalização.',
  '📺 Na repetição, o goleiro nem se mexe. Golaço de {p}!', '📺 REPLAY: câmera atrás do gol mostra o caminho da bola até o fundo da rede.',
];

export function fillTpl(tpl: string, vars: { p?: string; c?: string; o?: string }) {
  return tpl.replaceAll('{p}', vars.p ?? '').replaceAll('{c}', vars.c ?? '').replaceAll('{o}', vars.o ?? '');
}
export { pick };
