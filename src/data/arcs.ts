// Roteiros dos personagens (amigo, amor e rival): capítulos com escolhas que ficam marcadas.
// Só conteúdo: o motor está em engine/arcs.ts. Cada opção pode deixar um "eco" (echo),
// que volta meses ou anos depois lembrando a data em que a decisão foi tomada.

export type ArcKind = 'amigo' | 'amor' | 'rival';
export type ArcTone = 'bom' | 'ruim';

export interface ArcCtx {
  /** nome curto da pessoa */
  p: string;
  /** terminação de gênero: 'o' ou 'a' */
  o: string;
  ele: string;
  /** nome do jogador */
  me: string;
  /** seu clube e o clube da pessoa */
  club: string;
  their: string;
  /** a opção já foi escolhida em algum capítulo deste arco? */
  had: (flag: string) => boolean;
}

export interface ArcEcho {
  /** dias até voltar [mín, máx] */
  days: [number, number];
  tone: ArcTone;
  text: (c: ArcCtx) => string;
  /** dinheiro que volta junto */
  gain?: number;
}

export interface ArcOpt {
  id: string;
  label: string;
  hint?: string;
  /** resposta imediata */
  out: (c: ArcCtx) => string;
  /** como a escolha aparece na história de vocês */
  mark: string;
  tone: ArcTone;
  cost?: number;
  aff?: number;
  romance?: number;
  happy?: number;
  stress?: number;
  energy?: number;
  passion?: number;
  rep?: number;
  echo?: ArcEcho;
}

export interface ArcBeat {
  id: string;
  title: string;
  emoji: string;
  /** dias de espera depois do capítulo anterior */
  gap: [number, number];
  text: (c: ArcCtx) => string;
  opts: ArcOpt[];
}

export interface ArcEnding { title: string; emoji: string; tone: ArcTone; text: (c: ArcCtx) => string }

export interface ArcScript {
  id: string;
  kind: ArcKind;
  name: string;
  emoji: string;
  blurb: string;
  /** 'paquera' exige estar solteiro e ter um interesse; 'casal' exige parceiro(a) */
  stage?: 'paquera' | 'casal';
  beats: ArcBeat[];
  /** desfecho conforme a proporção de escolhas boas */
  good: ArcEnding;
  bad: ArcEnding;
}

export const ARC_KIND_LABEL: Record<ArcKind, { emoji: string; label: string; wait: string }> = {
  amigo: { emoji: '🤝', label: 'Amizade', wait: 'Começa quando um amigo tiver algo importante para dividir com você.' },
  amor: { emoji: '❤️', label: 'Amor', wait: 'Começa quando houver alguém especial na sua vida.' },
  rival: { emoji: '😈', label: 'Rival', wait: 'Começa quando um torcedor rival cruzar o seu caminho.' },
};

export const ARC_SCRIPTS: ArcScript[] = [
  // ---------------- amigo ----------------
  {
    id: 'sonho', kind: 'amigo', name: 'O bar dos sonhos', emoji: '🍻', blurb: 'Um guardanapo, um sonho e um bar só para torcedor.',
    beats: [
      {
        id: 'ideia', title: 'A ideia no guardanapo', emoji: '📝', gap: [0, 0],
        text: (c) => `${c.p} desenhou num guardanapo a planta de um bar só para dias de jogo. "Telão, cerveja gelada e nada de música alta. Você acha loucura?"`,
        opts: [
          { id: 'apoiar', label: 'Dizer que está dentro', out: (c) => `${c.p} guardou o guardanapo na carteira. Agora é sério.`, mark: 'Apoiou a ideia do bar', tone: 'bom', aff: 6, happy: 3 },
          { id: 'sincero', label: 'Falar dos riscos', hint: 'Sinceridade também é amizade', out: (c) => `${c.p} ouviu quieto e anotou tudo no verso do guardanapo.`, mark: 'Falou dos riscos com sinceridade', tone: 'bom', aff: 2 },
          { id: 'rir', label: 'Rir da ideia', out: (c) => `${c.p} riu junto, mas dobrou o guardanapo e mudou de assunto.`, mark: 'Riu do sonho do bar', tone: 'ruim', aff: -7, echo: { days: [300, 620], tone: 'ruim', text: (c) => `${c.p} achou o guardanapo do bar no fundo de uma gaveta. "Lembra que você riu? Eu nunca esqueci."` } },
        ],
      },
      {
        id: 'socio', title: 'Falta dinheiro', emoji: '💰', gap: [35, 60],
        text: (c) => `${c.p} achou um ponto perto do estádio, mas faltam R$ 1.200 para fechar.${c.had('rir') ? ' "Sei que você achou graça, mas precisava tentar com você."' : ' "Você foi a primeira pessoa em quem pensei."'}`,
        opts: [
          { id: 'investir', label: 'Colocar R$ 1.200', cost: 1200, hint: 'O dinheiro pode voltar, mas demora', out: (c) => `Vocês apertaram a mão na calçada, em frente ao ponto vazio. ${c.p} chorou um pouco.`, mark: 'Investiu no bar', tone: 'bom', aff: 12, happy: 5, echo: { days: [380, 760], tone: 'bom', gain: 2100, text: (c) => `O bar fechou um ano no azul. ${c.p} apareceu com um envelope: "É a sua parte. Quando ninguém acreditava, você acreditou."` } },
          { id: 'obra', label: 'Ajudar na obra', hint: 'Custa energia, não dinheiro', out: () => 'Três fins de semana de tinta e entulho. A parede do fundo ficou torta, e é a sua.', mark: 'Ajudou a levantar o bar', tone: 'bom', aff: 9, energy: -20, echo: { days: [260, 520], tone: 'bom', text: (c) => `${c.p} nunca mandou consertar a parede torta. Colocou uma placa nela: "Obra de ${c.me}".` } },
          { id: 'negar', label: 'Dizer que não dá', out: (c) => `${c.p} disse que entendia. A ligação acabou rápido.`, mark: 'Não entrou no negócio', tone: 'ruim', aff: -5 },
        ],
      },
      {
        id: 'inauguracao', title: 'Noite de abertura', emoji: '🎉', gap: [50, 85],
        text: (c) => `O bar abre hoje.${c.had('obra') ? ' A parede torta está lá, pintada com orgulho.' : c.had('investir') ? ' Seu nome está na lista de sócios, colada atrás do balcão.' : ''} ${c.p} está suando frio: chegou pouca gente até agora.`,
        opts: [
          { id: 'encher', label: 'Chamar a galera toda', cost: 90, out: () => 'Em uma hora não cabia mais ninguém. Alguém puxou um canto e a rua inteira ouviu.', mark: 'Encheu o bar na abertura', tone: 'bom', aff: 8, happy: 8, rep: 2 },
          { id: 'balcao', label: 'Ir para trás do balcão', out: () => 'Você serviu chope torto a noite toda. Ninguém reclamou.', mark: 'Trabalhou na noite de abertura', tone: 'bom', aff: 9, energy: -12, happy: 5 },
          { id: 'faltar', label: 'Mandar só mensagem', out: (c) => `${c.p} respondeu com um joinha, horas depois.`, mark: 'Faltou à inauguração', tone: 'ruim', aff: -9, echo: { days: [330, 700], tone: 'ruim', text: (c) => `No aniversário do bar, ${c.p} mostrou as fotos da abertura. "Todo mundo aparece aqui. Menos você."` } },
        ],
      },
      {
        id: 'crise', title: 'As contas do bar', emoji: '🧾', gap: [60, 100],
        text: (c) => `Um mês sem jogo em casa quase quebrou o bar. ${c.p} recebeu proposta para vender tudo a uma rede de lanchonetes. "Vendo ou seguro?"`,
        opts: [
          { id: 'segurar', label: 'Dizer para segurar', out: (c) => `Vocês criaram a noite do jogo antigo, com reprises no telão. ${c.p} rasgou a proposta.`, mark: 'Convenceu a não vender o bar', tone: 'bom', aff: 7, happy: 4 },
          { id: 'decidir', label: 'Ouvir e deixar decidir', out: (c) => `${c.p} falou por duas horas e saiu sabendo o que queria. Às vezes é isso que faz um amigo.`, mark: 'Ouviu sem julgar', tone: 'bom', aff: 6, stress: -3 },
          { id: 'vender', label: 'Mandar vender logo', out: (c) => `${c.p} ficou olhando o telão desligado. "Achei que você ia dizer outra coisa."`, mark: 'Mandou vender o bar', tone: 'ruim', aff: -5 },
        ],
      },
    ],
    good: { title: 'A mesa com o seu nome', emoji: '🍻', tone: 'bom', text: (c) => `O bar virou ponto da torcida. A mesa ao lado do telão tem uma plaquinha com o nome de ${c.me}, e ${c.p} não deixa ninguém sentar nela em dia de jogo.` },
    bad: { title: 'Mais um cliente', emoji: '🚪', tone: 'ruim', text: (c) => `O bar deu certo sem você. ${c.p} te atende com educação, a mesma que usa com qualquer pessoa que entra.` },
  },
  {
    id: 'promessa', kind: 'amigo', name: 'O último jogo do seu Ari', emoji: '🧓', blurb: 'Um pai que quer voltar ao estádio uma última vez.',
    beats: [
      {
        id: 'noticia', title: 'A ligação de madrugada', emoji: '📞', gap: [0, 0],
        text: (c) => `${c.p} ligou às 2h. O pai, seu Ari, foi internado. "Ele só pergunta do jogo de domingo. Não sei o que fazer."`,
        opts: [
          { id: 'hospital', label: 'Ir para o hospital agora', out: (c) => `Você chegou com dois cafés. ${c.p} não disse nada e te abraçou no corredor.`, mark: 'Foi ao hospital de madrugada', tone: 'bom', aff: 12, energy: -15, echo: { days: [280, 640], tone: 'bom', text: (c) => `${c.p} viu uma máquina de café igual à do hospital. "Dois cafés, às três da manhã. Eu lembro até do cheiro."` } },
          { id: 'telefone', label: 'Ficar no telefone', out: () => 'Vocês falaram de futebol até o sol nascer. Era o que dava para fazer.', mark: 'Passou a noite ao telefone', tone: 'bom', aff: 7, energy: -7 },
          { id: 'amanha', label: 'Dizer que liga amanhã', out: (c) => `Você dormiu mal. ${c.p} também.`, mark: 'Deixou para o dia seguinte', tone: 'ruim', aff: -6 },
        ],
      },
      {
        id: 'radinho', title: 'O radinho de pilha', emoji: '📻', gap: [25, 45],
        text: (c) => `Seu Ari voltou para casa, fraco, e pediu uma visita. Ele guarda um radinho de pilha de 1977. "${c.me}, me conta como está a arquibancada."`,
        opts: [
          { id: 'visitar', label: 'Passar a tarde com ele', out: () => 'Ele narrou gols de quarenta anos atrás como se fossem de ontem. Você ouviu cada um.', mark: 'Ouviu as histórias do seu Ari', tone: 'bom', aff: 8, happy: 5, passion: 3 },
          { id: 'gravar', label: 'Gravar as histórias dele', hint: 'Pode valer muito no futuro', out: (c) => `Duas horas de áudio. ${c.p} ainda não sabe o tamanho desse presente.`, mark: 'Gravou as histórias do seu Ari', tone: 'bom', aff: 8, passion: 2, echo: { days: [420, 900], tone: 'bom', text: (c) => `${c.p} ouviu a gravação do pai de novo, no carro, a caminho do estádio. "Você me devolveu a voz dele. Não tem como pagar."` } },
          { id: 'ocupado', label: 'Mandar um abraço', out: (c) => `${c.p} disse que ele entendeu. Seu Ari ficou com o radinho ligado.`, mark: 'Não visitou o seu Ari', tone: 'ruim', aff: -5 },
        ],
      },
      {
        id: 'estadio', title: 'De volta à arquibancada', emoji: '🏟️', gap: [35, 65],
        text: () => 'Os médicos liberaram uma saída curta. Seu Ari quer ver um jogo no estádio. Precisa de cadeira, transporte e alguém para ajudar.',
        opts: [
          { id: 'organizar', label: 'Organizar tudo', cost: 260, out: () => 'Ele chorou no hino. Quando o time entrou, tirou o boné e segurou sua mão até o apito.', mark: 'Levou o seu Ari ao estádio', tone: 'bom', aff: 14, happy: 10, passion: 5, echo: { days: [365, 900], tone: 'bom', text: (c) => `${c.p} emoldurou a foto do pai no estádio e fez uma cópia para você. Atrás está escrito: "Obrigado por esse dia."` } },
          { id: 'casa', label: 'Montar um estádio na sala', cost: 60, out: () => 'Bandeira na janela, amendoim no saquinho e o radinho narrando junto. Ele disse que foi melhor que camarote.', mark: 'Montou um estádio na sala', tone: 'bom', aff: 10, happy: 7 },
          { id: 'perigoso', label: 'Dizer que é arriscado', out: (c) => `Talvez você tivesse razão. ${c.p} viu o pai guardar o boné de volta no armário.`, mark: 'Desaconselhou a ida ao estádio', tone: 'ruim', aff: -6 },
        ],
      },
      {
        id: 'despedida', title: 'A camisa dobrada', emoji: '🕊️', gap: [70, 120],
        text: (c) => `Seu Ari se foi, em paz, num domingo sem jogo. ${c.p} te entregou a camisa antiga dele. "Ele pediu que ficasse com alguém da arquibancada."`,
        opts: [
          { id: 'guardar', label: 'Prometer cuidar dela', out: (c) => `A camisa está dobrada na sua gaveta. ${c.p} sabe onde ela mora.`, mark: 'Guardou a camisa do seu Ari', tone: 'bom', aff: 8, passion: 4 },
          { id: 'devolver', label: 'Devolver para a família', out: (c) => `"Ela é sua, ${c.p}. Veste no próximo jogo." E foi o que aconteceu.`, mark: 'Devolveu a camisa à família', tone: 'bom', aff: 9, happy: 2 },
          { id: 'fugir', label: 'Mudar de assunto', hint: 'Despedidas são difíceis', out: () => 'Você não soube o que dizer. O silêncio ficou entre vocês.', mark: 'Fugiu da despedida', tone: 'ruim', aff: -5, stress: 5, echo: { days: [300, 700], tone: 'ruim', text: (c) => `Na missa de lembrança do seu Ari, ${c.p} comentou baixinho: "Naquele dia eu precisava que você falasse alguma coisa."` } },
        ],
      },
    ],
    good: { title: 'Família que a arquibancada deu', emoji: '🫂', tone: 'bom', text: (c) => `Todo jogo em casa, ${c.p} deixa um lugar vago ao lado de vocês. É do seu Ari. Ninguém nunca pediu para sentar ali.` },
    bad: { title: 'Um lugar vazio', emoji: '🪑', tone: 'ruim', text: (c) => `${c.p} atravessou o pior ano da vida quase sem você. Vocês ainda se falam, mas alguma coisa ficou naquele corredor.` },
  },
  // ---------------- amor ----------------
  {
    id: 'assento', kind: 'amor', stage: 'paquera', name: 'Duas cadeiras', emoji: '💘', blurb: 'Uma conversa sobre futebol que vai virando outra coisa.',
    beats: [
      {
        id: 'mensagem', title: 'Uma mensagem fora de hora', emoji: '💬', gap: [0, 0],
        text: (c) => `${c.p} mandou: "Vi um cachecol na rua e lembrei de você. Isso é estranho?"`,
        opts: [
          { id: 'direto', label: '"Também penso em você"', out: (c) => `Três pontinhos aparecendo e sumindo. Depois: "Que bom que falei." ${c.p} não dormiu cedo.`, mark: 'Falou a verdade logo de cara', tone: 'bom', romance: 9, happy: 6, echo: { days: [240, 600], tone: 'bom', text: (c) => `${c.p} ainda tem o print daquela primeira conversa sobre o cachecol. "Foi ali", ${c.ele} disse.` } },
          { id: 'brincar', label: 'Responder com uma piada', out: () => 'A conversa rendeu até tarde. Rir junto também é um começo.', mark: 'Respondeu com humor', tone: 'bom', romance: 5, happy: 4 },
          { id: 'visto', label: 'Deixar no visto', out: () => 'O silêncio respondeu por você.', mark: 'Deixou no visto', tone: 'ruim', romance: -6, aff: -3 },
        ],
      },
      {
        id: 'chuva', title: 'Debaixo da marquise', emoji: '🌧️', gap: [18, 32],
        text: (c) => `Uma chuva forte prendeu você e ${c.p} debaixo da mesma marquise. O ônibus passa em dez minutos.${c.had('visto') ? ` ${c.p} parece não saber se puxa assunto.` : ''}`,
        opts: [
          { id: 'perder', label: 'Perder o ônibus de propósito', out: () => 'Passaram três ônibus. Vocês contaram a vida inteira e a chuva parou sem ninguém notar.', mark: 'Perdeu o ônibus de propósito', tone: 'bom', romance: 10, happy: 7, energy: -5 },
          { id: 'casaco', label: 'Emprestar o casaco', out: (c) => `Você chegou em casa pingando. O casaco ficou com ${c.p}, e isso é uma ótima notícia.`, mark: 'Emprestou o casaco', tone: 'bom', romance: 8, happy: 4, echo: { days: [200, 520], tone: 'bom', text: (c) => `${c.p} abriu o armário e lá estava o seu casaco daquela chuva. "Nunca devolvi porque não quis."` } },
          { id: 'correr', label: 'Correr para o ônibus', out: () => 'Você chegou em casa sem se molhar. E pensando na marquise.', mark: 'Correu para o ônibus', tone: 'ruim', romance: -4 },
        ],
      },
      {
        id: 'jogo', title: 'O encontro ou o jogo', emoji: '⚖️', gap: [25, 45],
        text: (c) => `${c.p} tem uma apresentação importante no trabalho e queria companhia para comemorar depois. Cai bem na hora de um jogo.`,
        opts: [
          { id: 'ir', label: 'Ir comemorar', out: () => 'Você nem olhou o placar. Quer dizer, olhou uma vez, no banheiro.', mark: 'Trocou o jogo pela comemoração', tone: 'bom', romance: 11, happy: 6, passion: -1 },
          { id: 'juntos', label: 'Propor comemorar vendo o jogo', out: (c) => `${c.p} fez três perguntas sobre impedimento e entendeu melhor que muito comentarista.`, mark: 'Juntou a comemoração e o jogo', tone: 'bom', romance: 7, happy: 6, passion: 1 },
          { id: 'jogo', label: 'Escolher o jogo', out: (c) => `"Tudo bem", escreveu ${c.p}. Não estava tudo bem.`, mark: 'Escolheu o jogo', tone: 'ruim', romance: -9, passion: 2, echo: { days: [220, 560], tone: 'ruim', text: (c) => `${c.p} foi promovid${c.o} e comentou: "Da primeira vez que tive algo para comemorar, você foi ver o jogo."` } },
        ],
      },
      {
        id: 'cadeiras', title: 'Duas cadeiras', emoji: '💺', gap: [25, 45],
        text: (c) => `${c.p} perguntou, olhando para o outro lado: "Se a gente fosse junto ao estádio, você ia querer sentar do meu lado o campeonato inteiro?"`,
        opts: [
          { id: 'sim', label: '"O campeonato e o resto"', out: (c) => `${c.p} sorriu e segurou sua mão. O próximo passo está com vocês.`, mark: 'Disse que queria o campeonato e o resto', tone: 'bom', romance: 14, happy: 10 },
          { id: 'calma', label: '"Um jogo de cada vez"', out: (c) => `${c.p} riu. "Justo. Mas eu sou boa companhia de campeonato."`, mark: 'Pediu para ir com calma', tone: 'bom', romance: 6, happy: 4 },
          { id: 'fugir', label: 'Falar da tabela', out: () => 'Você explicou os critérios de desempate por quinze minutos. Depois se arrependeu de cada um deles.', mark: 'Fugiu da pergunta', tone: 'ruim', romance: -8 },
        ],
      },
    ],
    good: { title: 'Fileira nova', emoji: '💞', tone: 'bom', text: (c) => `Vocês já têm lanche, superstição e lugar marcado. Se quiser dar nome a isso, abra a ficha de ${c.p} e faça o pedido.` },
    bad: { title: 'Quase', emoji: '🍂', tone: 'ruim', text: (c) => `Não brigaram, não terminaram, nem começaram. ${c.p} virou aquela história que quase aconteceu.` },
  },
  {
    id: 'distancia', kind: 'amor', stage: 'casal', name: 'Mil quilômetros', emoji: '🧭', blurb: 'Uma proposta de trabalho longe coloca o casal à prova.',
    beats: [
      {
        id: 'proposta', title: 'A proposta', emoji: '✉️', gap: [0, 0],
        text: (c) => `${c.p} recebeu uma proposta para tocar um projeto longe daqui por alguns meses. É o que ${c.ele} sempre quis. "Fala o que você pensa. De verdade."`,
        opts: [
          { id: 'vai', label: '"Vai. Eu seguro aqui."', out: (c) => `${c.p} chorou no seu ombro e aceitou naquela noite.`, mark: 'Apoiou a mudança', tone: 'bom', romance: 9, stress: 4, echo: { days: [300, 700], tone: 'bom', text: (c) => `${c.p} ganhou um prêmio pelo projeto e agradeceu no palco: "A quem disse 'vai' quando era mais fácil dizer 'fica'."` } },
          { id: 'medo', label: 'Contar que tem medo', out: () => 'Vocês conversaram até tarde e combinaram regras para a distância. Ninguém fingiu ser forte.', mark: 'Falou do medo da distância', tone: 'bom', romance: 7, stress: -2 },
          { id: 'fica', label: 'Pedir para ficar', out: (c) => `${c.p} recusou a proposta. O assunto morreu, mas não descansou.`, mark: 'Pediu que recusasse a proposta', tone: 'ruim', romance: -7, echo: { days: [330, 720], tone: 'ruim', text: (c) => `Saiu no jornal o projeto que ${c.p} recusou. ${c.ele === 'ela' ? 'Ela' : 'Ele'} leu até o fim, dobrou a página e disse: "Era para ter sido eu."` } },
        ],
      },
      {
        id: 'saudade', title: 'Chamada de vídeo', emoji: '📱', gap: [25, 45],
        text: (c) => (c.had('fica') ? `${c.p} anda calad${c.o} desde que recusou o projeto. Hoje deixou o jantar no prato.` : `Primeira semana difícil com ${c.p} longe. A chamada caiu quatro vezes e virou discussão por nada.`),
        opts: [
          { id: 'surpresa', label: 'Fazer uma surpresa', cost: 220, out: (c) => `Quando ${c.p} abriu a porta, demorou três segundos para acreditar.`, mark: 'Fez uma surpresa na hora difícil', tone: 'bom', romance: 13, happy: 8, energy: -8, echo: { days: [250, 600], tone: 'bom', text: (c) => `${c.p} contou aos amigos, pela décima vez, a história da porta que se abriu. A cada ano ela fica melhor.` } },
          { id: 'carta', label: 'Escrever uma carta à mão', out: () => 'Duas páginas e uma mancha de café. Foi lida muito mais de uma vez.', mark: 'Escreveu uma carta à mão', tone: 'bom', romance: 9, stress: -3 },
          { id: 'esperar', label: 'Esperar passar', out: () => 'Passou. Mas demorou, e deixou uma marca pequena.', mark: 'Esperou passar', tone: 'ruim', romance: -6, stress: 3 },
        ],
      },
      {
        id: 'final', title: 'O dia marcado', emoji: '📅', gap: [35, 60],
        text: (c) => `${c.p} marcou um almoço com a família inteira para apresentar os planos de vocês. No mesmo dia, a galera fechou uma ida ao estádio.`,
        opts: [
          { id: 'almoco', label: 'Ir ao almoço', out: () => 'Você recebeu dezessete perguntas e repetiu a sobremesa. Aprovação unânime.', mark: 'Foi ao almoço da família', tone: 'bom', romance: 9, happy: 4 },
          { id: 'dois', label: 'Correr e fazer os dois', cost: 70, hint: 'Vai cansar', out: () => 'Garfo numa mão, chave na outra. Você chegou suando nos dois lugares, mas chegou.', mark: 'Deu um jeito de estar nos dois', tone: 'bom', romance: 5, energy: -18, passion: 2 },
          { id: 'estadio', label: 'Ir com a galera', out: (c) => `Tinha uma cadeira vazia no almoço. ${c.p} disse que você estava trabalhando.`, mark: 'Faltou ao almoço da família', tone: 'ruim', romance: -11, passion: 2, echo: { days: [260, 620], tone: 'ruim', text: (c) => `A família de ${c.p} voltou a perguntar do almoço em que você "estava trabalhando". Alguém tinha visto você no telão.` } },
        ],
      },
      {
        id: 'volta', title: 'Portão de desembarque', emoji: '🛬', gap: [45, 80],
        text: (c) => (c.had('fica') ? `${c.p} recebeu uma segunda chance no projeto, agora daqui mesmo. "Dessa vez eu vou aceitar. Vem comigo nessa?"` : `Acabou o projeto. ${c.p} desembarca hoje e quer conversar sobre o que vem agora.`),
        opts: [
          { id: 'cartaz', label: 'Esperar com um cartaz', out: (c) => `O cartaz tinha um erro de português. ${c.p} guardou assim mesmo.`, mark: 'Esperou com um cartaz', tone: 'bom', romance: 12, happy: 10 },
          { id: 'planos', label: 'Fazer planos a dois', out: () => 'Vocês fizeram uma lista: uma viagem, uma casa, uma final. Nessa ordem ou não.', mark: 'Fez uma lista de planos a dois', tone: 'bom', romance: 10, stress: -5, echo: { days: [365, 900], tone: 'bom', text: (c) => `${c.p} encontrou a lista de planos de vocês e riscou mais um item. "Falta pouco", disse, e escreveu três novos.` } },
          { id: 'rotina', label: 'Mandar um carro buscar', out: () => 'Prático, rápido e um pouco triste.', mark: 'Mandou um carro buscar', tone: 'ruim', romance: -7 },
        ],
      },
    ],
    good: { title: 'Do mesmo lado', emoji: '❤️', tone: 'bom', text: (c) => `A distância mostrou do que vocês são feitos. ${c.p} brinca que já aguentou o pior: seu humor depois de derrota.` },
    bad: { title: 'Perto e longe', emoji: '🌫️', tone: 'ruim', text: (c) => `Vocês moram no mesmo abraço, mas às vezes parece que ${c.p} ainda não voltou. Dá para consertar. Só que a dois.` },
  },
  // ---------------- rival ----------------
  {
    id: 'caderno', kind: 'rival', name: 'O caderno das apostas', emoji: '📒', blurb: 'Uma provocação que virou contabilidade de rivalidade.',
    beats: [
      {
        id: 'caderno', title: 'Tudo anotado', emoji: '📒', gap: [0, 0],
        text: (c) => `${c.p}, torcedor${c.o === 'a' ? 'a' : ''} do ${c.their}, apareceu com um caderno. "A partir de hoje, toda aposta nossa fica escrita. Quem perder paga. Sem choro."`,
        opts: [
          { id: 'assinar', label: 'Assinar a primeira página', out: (c) => `Duas assinaturas e um aperto de mão forte demais. ${c.p} sorriu.`, mark: 'Assinou o caderno das apostas', tone: 'bom', aff: 4, passion: 2, echo: { days: [350, 800], tone: 'bom', text: (c) => `${c.p} trouxe o caderno, já sem capa. "Olha a sua assinatura na primeira página. Ninguém aguentou tanto tempo comigo."` } },
          { id: 'regras', label: 'Exigir regras claras', out: () => 'Ficou decidido: nada de dinheiro, nada de humilhação e juiz não é desculpa.', mark: 'Criou regras para a rivalidade', tone: 'bom', aff: 5 },
          { id: 'rasgar', label: 'Rasgar a página', out: (c) => `${c.p} colou com fita adesiva na mesma hora. "Isso também está anotado."`, mark: 'Rasgou a página do caderno', tone: 'ruim', aff: -7, stress: 3 },
        ],
      },
      {
        id: 'pagar', title: 'Hora de pagar', emoji: '🎽', gap: [30, 50],
        text: (c) => `Você perdeu a rodada de palpites da semana. No caderno está escrito: passar o almoço com o cachecol do ${c.their}. Todo mundo está olhando.`,
        opts: [
          { id: 'vestir', label: 'Pagar a aposta', out: (c) => `Foram os 40 minutos mais longos do ano. ${c.p} tirou uma foto só e disse: "Respeito."`, mark: 'Pagou a aposta com o cachecol rival', tone: 'bom', aff: 9, happy: -3, rep: 1, echo: { days: [280, 640], tone: 'bom', text: (c) => `Agora foi ${c.p} quem perdeu, e apareceu com o cachecol do ${c.club} sem ninguém cobrar. "Você pagou a sua."` } },
          { id: 'lanche', label: 'Trocar por um almoço pago', cost: 60, out: (c) => `${c.p} pediu sobremesa também. Está no caderno.`, mark: 'Pagou a aposta com um almoço', tone: 'bom', aff: 4 },
          { id: 'negar', label: 'Dizer que não vale', out: (c) => `${c.p} escreveu "NÃO PAGOU" em letra grande e mostrou para o andar inteiro.`, mark: 'Não pagou a aposta', tone: 'ruim', aff: -8, rep: -2, echo: { days: [300, 700], tone: 'ruim', text: (c) => `Alguém novo na turma perguntou do caderno. ${c.p} abriu direto na página do "NÃO PAGOU".` } },
        ],
      },
      {
        id: 'briga', title: 'Passou do ponto', emoji: '😠', gap: [40, 70],
        text: (c) => `Depois de uma rodada tensa, um grupo começou a ofender ${c.p} por causa da camisa do ${c.their}. Já não era brincadeira.`,
        opts: [
          { id: 'defender', label: 'Entrar no meio', out: (c) => `"Com ${c.ele} só quem briga sou eu." O grupo foi embora. ${c.p} ficou sem resposta pela primeira vez.`, mark: 'Defendeu o rival', tone: 'bom', aff: 14, rep: 3, stress: 3, echo: { days: [320, 760], tone: 'bom', text: (c) => `Falaram mal de você numa roda, e quem te defendeu foi ${c.p}. "Uma vez entraram no meio por mim", explicou.` } },
          { id: 'tirar', label: 'Sair dali com calma', out: (c) => `Vocês andaram três quadras em silêncio. "Valeu", disse ${c.p}, olhando para o chão.`, mark: 'Tirou o rival da confusão', tone: 'bom', aff: 10 },
          { id: 'olhar', label: 'Ficar de fora', out: (c) => `Não foi grave. Mas ${c.p} viu que você viu.`, mark: 'Não ajudou o rival', tone: 'ruim', aff: -9, stress: 4 },
        ],
      },
      {
        id: 'ultima', title: 'A última página', emoji: '🖊️', gap: [55, 95],
        text: (c) => `O caderno acabou. ${c.p} contou as páginas: "Deu empate técnico. O que a gente faz com isso?"`,
        opts: [
          { id: 'novo', label: 'Comprar outro caderno', cost: 25, out: () => 'Volume dois. Capa dura, porque agora é patrimônio.', mark: 'Começou o volume dois do caderno', tone: 'bom', aff: 9, happy: 5 },
          { id: 'guardar', label: 'Guardar como relíquia', out: (c) => `Seis meses com você, seis com ${c.p}. Guarda compartilhada.`, mark: 'Dividiu a guarda do caderno', tone: 'bom', aff: 8, happy: 4 },
          { id: 'lixo', label: 'Jogar fora', out: (c) => `${c.p} tirou do lixo quando você virou as costas.`, mark: 'Jogou o caderno fora', tone: 'ruim', aff: -8 },
        ],
      },
    ],
    good: { title: 'O melhor adversário', emoji: '🤝', tone: 'bom', text: (c) => `${c.p} segue torcendo contra você todo fim de semana, e é a primeira pessoa a ligar quando o ${c.club} perde. Metade é zoeira. A outra metade não é.` },
    bad: { title: 'Rivalidade azeda', emoji: '🧨', tone: 'ruim', text: (c) => `O que era zoeira virou bronca. Você e ${c.p} evitam o mesmo elevador em semana de clássico.` },
  },
  {
    id: 'filho', kind: 'rival', name: 'O segredo da casa rival', emoji: '🧒', blurb: 'Na família rival tem um menino que torce para o seu time.',
    beats: [
      {
        id: 'segredo', title: 'A meia escondida', emoji: '🧦', gap: [0, 0],
        text: (c) => `O sobrinho de ${c.p}, de 9 anos, puxou você num canto e mostrou a meia: era do ${c.club}. "Não conta. Lá em casa todo mundo é ${c.their}."`,
        opts: [
          { id: 'jurar', label: 'Jurar segredo', out: () => 'Vocês criaram um aperto de mão secreto. Ele cumpre à risca.', mark: 'Guardou o segredo do Téo', tone: 'bom', happy: 6, passion: 2, echo: { days: [420, 900], tone: 'bom', text: () => 'Téo cresceu um palmo e ainda faz o aperto de mão secreto. "Você nunca contou, né?" Nunca.' } },
          { id: 'conversar', label: 'Dizer que ele pode contar', out: () => '"Um dia eu conto", ele disse. "Você vai comigo?"', mark: 'Incentivou o Téo a contar', tone: 'bom', happy: 4 },
          { id: 'zoar', label: 'Usar para provocar', hint: 'A piada está pronta', out: (c) => `${c.p} ficou vermelh${c.o}. O menino também, por outro motivo.`, mark: 'Expôs o segredo do Téo', tone: 'ruim', aff: -10, happy: 2, echo: { days: [400, 850], tone: 'ruim', text: () => 'Téo, mais velho, não usa mais a meia do seu time. "Você contou", foi tudo o que ele disse.' } },
        ],
      },
      {
        id: 'camisa', title: 'Aniversário de dez anos', emoji: '🎂', gap: [35, 60],
        text: (c) => `Téo faz dez anos e o convite chegou.${c.had('zoar') ? ` O clima com ${c.p} ainda não é dos melhores.` : ''} Que presente levar para uma casa inteira do ${c.their}?`,
        opts: [
          { id: 'escondido', label: 'Camisa do seu time, embrulhada', cost: 180, out: (c) => `Ele abriu no quarto, sozinho, e gritou no travesseiro. ${c.p} fingiu não ouvir.`, mark: 'Deu a primeira camisa ao Téo', tone: 'bom', happy: 8, passion: 3, echo: { days: [450, 950], tone: 'bom', text: () => 'A camisa que você deu ao Téo já não serve. Ele pediu para emoldurar: "É a primeira. As outras são só camisas."' } },
          { id: 'bola', label: 'Uma bola, sem escudo', cost: 80, out: () => 'Jogaram na rua até escurecer. Futebol, antes de tudo.', mark: 'Deu uma bola ao Téo', tone: 'bom', aff: 7, happy: 5 },
          { id: 'faltar', label: 'Não ir à festa', out: () => 'Sobrou um pedaço de bolo com o seu nome.', mark: 'Faltou ao aniversário do Téo', tone: 'ruim', aff: -5 },
        ],
      },
      {
        id: 'descoberta', title: 'A verdade no quintal', emoji: '😮', gap: [45, 75],
        text: (c) => `${c.p} encontrou uma figurinha do ${c.club} no caderno do Téo e veio falar com você. "Me diz a verdade. Foi você que virou a cabeça dele?"`,
        opts: [
          { id: 'verdade', label: 'Contar com cuidado', out: (c) => `"Ele tinha medo de te decepcionar." ${c.p} sentou no meio-fio e ficou um tempo ali.`, mark: 'Contou a verdade com cuidado', tone: 'bom', aff: 10 },
          { id: 'assumir', label: 'Assumir a culpa pelo menino', out: (c) => `${c.p} descontou em você. Téo, da janela, viu tudo e entendeu.`, mark: 'Assumiu a culpa pelo Téo', tone: 'bom', aff: -2, happy: 4, rep: 2 },
          { id: 'rir', label: 'Comemorar na cara', out: (c) => `Você ganhou um torcedor e perdeu a conversa com ${c.p}.`, mark: 'Comemorou na cara do rival', tone: 'ruim', aff: -10, happy: 3 },
        ],
      },
      {
        id: 'estadio', title: 'O primeiro jogo do Téo', emoji: '🏟️', gap: [55, 90],
        text: (c) => `${c.p} respirou fundo: "Ele quer ver o ${c.club} no estádio. Eu não piso lá. Mas confio em você."`,
        opts: [
          { id: 'levar', label: 'Levar o Téo ao estádio', cost: 120, out: () => 'Ele ficou mudo na subida da escada, quando o gramado apareceu. Você lembrou da sua primeira vez.', mark: 'Levou o Téo ao primeiro jogo', tone: 'bom', aff: 13, happy: 10, passion: 4, echo: { days: [500, 1000], tone: 'bom', text: () => 'Téo mandou uma foto da arquibancada, com os próprios amigos. "Agora sou eu que levo gente nova."' } },
          { id: 'todos', label: 'Convencer a família a ir junto', cost: 240, out: (c) => `${c.p} foi de camisa cinza, "por neutralidade". Aplaudiu um gol sem querer.`, mark: 'Levou a família rival ao estádio', tone: 'bom', aff: 16, happy: 9, rep: 2 },
          { id: 'depois', label: 'Deixar para outro dia', out: () => 'Téo disse que tudo bem. Crianças dizem isso.', mark: 'Adiou o primeiro jogo do Téo', tone: 'ruim', aff: -6 },
        ],
      },
    ],
    good: { title: 'Casa dividida', emoji: '🏠', tone: 'bom', text: (c) => `Na casa de ${c.p} há agora duas bandeiras na janela. Em dia de clássico, você tem lugar no sofá, do lado do Téo.` },
    bad: { title: 'Cortina fechada', emoji: '🪟', tone: 'ruim', text: (c) => `${c.p} não te convida mais, e o Téo cresce longe da sua arquibancada. Quem sabe um dia ele apareça por conta própria.` },
  },
];

export const scriptById = (id: string) => ARC_SCRIPTS.find((x) => x.id === id);
