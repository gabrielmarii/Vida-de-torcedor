export const FAN_LEVELS = [
  { level: 1, name: 'Torcedor iniciante', xp: 0 },
  { level: 2, name: 'Torcedor de sofá', xp: 120 },
  { level: 3, name: 'Torcedor presente', xp: 400 },
  { level: 4, name: 'Frequentador de estádio', xp: 1000 },
  { level: 5, name: 'Torcedor viajante', xp: 2200 },
  { level: 6, name: 'Torcedor fanático', xp: 4200 },
  { level: 7, name: 'Lenda da arquibancada', xp: 8000 },
];

export function fanLevel(xp: number) {
  let cur = FAN_LEVELS[0];
  for (const l of FAN_LEVELS) if (xp >= l.xp) cur = l;
  const next = FAN_LEVELS.find((l) => l.xp > xp) ?? null;
  return { ...cur, next, progress: next ? (xp - cur.xp) / (next.xp - cur.xp) : 1 };
}

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  emoji: string;
  xp: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'primeiro-jogo', name: 'Primeiro jogo no estádio', desc: 'Assista a uma partida presencialmente.', emoji: '🏟️', xp: 50 },
  { id: 'primeira-viagem', name: 'Primeira viagem', desc: 'Conclua uma viagem para outra cidade.', emoji: '✈️', xp: 60 },
  { id: 'primeiro-classico', name: 'Primeiro clássico', desc: 'Assista a um clássico no estádio.', emoji: '⚔️', xp: 80 },
  { id: 'primeira-final', name: 'Primeira final', desc: 'Assista a uma final no estádio.', emoji: '🏆', xp: 150 },
  { id: 'primeira-camisa', name: 'Primeira camisa', desc: 'Compre uma camisa do seu time.', emoji: '👕', xp: 30 },
  { id: 'primeira-caravana', name: 'Primeira caravana', desc: 'Viaje com uma caravana de torcedores.', emoji: '🚌', xp: 80 },
  { id: 'jogo-fora', name: 'Visitante', desc: 'Assista a um jogo do seu time fora de casa.', emoji: '🧳', xp: 70 },
  { id: '10-jogos', name: 'Frequentador', desc: 'Assista a 10 jogos no estádio.', emoji: '🎟️', xp: 100 },
  { id: '100-jogos', name: 'Centenário', desc: 'Assista a 100 jogos no estádio.', emoji: '💯', xp: 1000 },
  { id: '5-estadios', name: 'Turista de estádios', desc: 'Conheça 5 estádios diferentes.', emoji: '🗺️', xp: 200 },
  { id: '10-estadios', name: 'Colecionador de estádios', desc: 'Conheça 10 estádios diferentes.', emoji: '🌎', xp: 500 },
  { id: 'campeao-estadual', name: 'Campeão estadual', desc: 'Veja seu time ganhar o estadual.', emoji: '🥇', xp: 150 },
  { id: 'campeao-brasileiro', name: 'Campeão brasileiro', desc: 'Veja seu time ganhar o Brasileirão.', emoji: '🏆', xp: 400 },
  { id: 'acesso', name: 'Acesso!', desc: 'Veja seu time subir da Série B para a Série A.', emoji: '🎉', xp: 250 },
  { id: 'rebaixado', name: 'Fiel na queda', desc: 'Continue torcendo depois de ver seu time ser rebaixado.', emoji: '💔', xp: 100 },
  { id: 'temporada-completa', name: 'Temporada completa', desc: 'Acompanhe uma temporada inteira do início ao fim.', emoji: '📅', xp: 300 },
  { id: 'primeira-internacional', name: 'Passaporte carimbado', desc: 'Faça uma viagem internacional.', emoji: '🛂', xp: 120 },
  { id: 'tres-paises', name: 'Torcedor sem fronteiras', desc: 'Visite 3 países.', emoji: '🌎', xp: 250 },
  { id: 'sul-americano', name: 'Sul-americano de coração', desc: 'Visite 6 países da América do Sul.', emoji: '🗺️', xp: 600 },
  { id: 'jogo-exterior', name: 'Jogo no exterior', desc: 'Assista a um jogo do seu time em outro país.', emoji: '🏟️', xp: 200 },
  { id: 'primeira-libertadores', name: 'Noite de Libertadores', desc: 'Assista a um jogo de Libertadores no estádio.', emoji: '⭐', xp: 150 },
  { id: 'campeao-libertadores', name: 'Campeão da América', desc: 'Veja seu time ganhar a Libertadores.', emoji: '🏆', xp: 1000 },
  { id: 'jogo-fifa', name: 'Torcida do mundo', desc: 'Assista no estádio a um jogo da Intercontinental ou do Mundial de Clubes.', emoji: '🌍', xp: 300 },
  { id: 'campeao-mundial', name: 'Campeão do mundo', desc: 'Veja seu time ganhar a Intercontinental ou o Mundial de Clubes.', emoji: '🌐', xp: 1500 },
  { id: 'campeao-supercopa', name: 'Abriu o ano campeão', desc: 'Veja seu time ganhar a Supercopa do Brasil.', emoji: '🏆', xp: 400 },
  { id: 'carreira-inicio', name: 'O sonho começou', desc: 'Decida virar jogador de futebol.', emoji: '🌱', xp: 40 },
  { id: 'carreira-peneira', name: 'Passou na peneira', desc: 'Seja aprovado numa peneira de clube.', emoji: '✅', xp: 120 },
  { id: 'carreira-profissional', name: 'Profissional!', desc: 'Assine seu primeiro contrato profissional.', emoji: '✍️', xp: 250 },
  { id: 'carreira-estreia', name: 'Estreia oficial', desc: 'Jogue sua primeira partida oficial como profissional.', emoji: '🎽', xp: 150 },
  { id: 'carreira-primeiro-gol', name: 'Primeiro gol', desc: 'Marque seu primeiro gol como jogador.', emoji: '⚽', xp: 150 },
  { id: 'carreira-craque', name: 'Craque do jogo', desc: 'Tire nota 8,5 ou mais numa partida.', emoji: '🌟', xp: 120 },
  { id: 'carreira-serie-a', name: 'Chegou à Série A', desc: 'Assine com um clube da Série A.', emoji: '🔝', xp: 250 },
  { id: 'carreira-coracao', name: 'No time do coração', desc: 'Jogue pelo clube que sempre torceu.', emoji: '❤️', xp: 400 },
  { id: 'carreira-titulo', name: 'Campeão como jogador', desc: 'Conquiste um título pelo seu clube.', emoji: '🏆', xp: 400 },
  { id: 'carreira-selecao', name: 'Convocado!', desc: 'Receba uma convocação para a Seleção.', emoji: '🇧🇷', xp: 400 },
  { id: 'carreira-aposentado', name: 'Pendurou as chuteiras', desc: 'Encerre a carreira de jogador.', emoji: '🧤', xp: 150 },
  { id: 'campeao-sulamericana', name: 'Campeão sul-americano', desc: 'Veja seu time ganhar a Sul-Americana.', emoji: '🥈', xp: 500 },
  { id: 'primeiro-emprego', name: 'Carteira assinada', desc: 'Seja contratado em um emprego.', emoji: '💼', xp: 20 },
  { id: 'primeiro-amigo', name: 'Resenha garantida', desc: 'Faça um amigo com afinidade acima de 70.', emoji: '🤝', xp: 30 },
  { id: 'colecionador', name: 'Colecionador', desc: 'Tenha 10 itens na coleção.', emoji: '🗃️', xp: 100 },
  { id: 'casamento', name: 'Casamento', desc: 'Case-se.', emoji: '💍', xp: 50 },
  { id: 'reserva', name: 'Reserva de emergência', desc: 'Tenha R$ 10.000 guardados na poupança.', emoji: '🐷', xp: 40 },
  { id: 'primeiro-bico', name: 'Segunda renda', desc: 'Faça seu primeiro bico.', emoji: '💸', xp: 30 },
  { id: 'bicos-1000', name: 'Bico que rende', desc: 'Ganhe R$ 1.000 com bicos.', emoji: '🚀', xp: 80 },
  { id: 'meta-batida', name: 'Meta batida', desc: 'Complete uma meta de economia.', emoji: '🎯', xp: 40 },
  { id: 'carteira-diversa', name: 'Carteira diversificada', desc: 'Tenha 3 tipos de investimento ao mesmo tempo.', emoji: '📊', xp: 60 },
  { id: 'declarou-ir', name: 'Contas em dia com o Leão', desc: 'Entregue a declaração do Imposto de Renda.', emoji: '📄', xp: 30 },
  { id: 'empreendedor', name: 'Empreendedor', desc: 'Abra o seu próprio negócio.', emoji: '🏪', xp: 60 },
  { id: 'torcida', name: 'Da organizada', desc: 'Entre para uma torcida organizada.', emoji: '📣', xp: 40 },
  { id: 'primeiro-passeio', name: 'Turista', desc: 'Conheça um ponto turístico numa viagem.', emoji: '📸', xp: 30 },
  { id: 'turista-3', name: 'Mochileiro', desc: 'Faça passeios em 3 cidades diferentes.', emoji: '🎒', xp: 80 },
  { id: 'turista-8', name: 'Desbravador do Brasil', desc: 'Faça passeios em 8 cidades diferentes.', emoji: '🗺️', xp: 250 },
  { id: 'bate-volta-1', name: 'Bate e volta', desc: 'Vá e volte no mesmo dia para outra cidade.', emoji: '🔁', xp: 40 },
  { id: 'bate-volta-5', name: 'Rei do bate e volta', desc: 'Faça 5 bate e voltas.', emoji: '🛣️', xp: 120 },
  { id: 'imperdivel-1', name: 'Primeiro imperdível', desc: 'Conheça um dos imperdíveis do Brasil.', emoji: '📸', xp: 60 },
  { id: 'imperdiveis-5', name: 'Brasil de cartão-postal', desc: 'Conheça 5 imperdíveis do Brasil.', emoji: '🇧🇷', xp: 200 },
  { id: 'imperdivel-mundo', name: 'Carimbo no passaporte', desc: 'Conheça um imperdível fora do Brasil.', emoji: '🌍', xp: 150 },
  { id: 'imperdiveis-12', name: 'Viajante de verdade', desc: 'Conheça 12 imperdíveis (Brasil e mundo).', emoji: '🧳', xp: 400 },
  { id: 'cidade-completa', name: 'Conheço essa cidade', desc: 'Visite todos os passeios de uma cidade.', emoji: '🏙️', xp: 120 },
  { id: 'gastronomo', name: 'Paladar viajante', desc: 'Prove comida típica ou bar em 5 cidades.', emoji: '🍽️', xp: 100 },
  { id: 'lembrancas-10', name: 'Estante de viagens', desc: 'Junte 10 lembranças de viagem.', emoji: '🧲', xp: 100 },
  { id: 'passeios-25', name: 'Guia turístico', desc: 'Faça 25 passeios.', emoji: '🧭', xp: 200 },
  { id: 'passeio-com-amigo', name: 'Turistando em dupla', desc: 'Faça um passeio com um amigo.', emoji: '🤝', xp: 40 },
  { id: 'guia-da-galera', name: 'Guia da galera', desc: 'Faça passeios com 5 pessoas diferentes.', emoji: '🧑‍🤝‍🧑', xp: 150 },
  { id: 'favoritos-10', name: 'Lugar do coração', desc: 'Favorite 10 lugares.', emoji: '❤️', xp: 40 },
  { id: 'sonho-1', name: 'Primeiro sonho realizado', desc: 'Conheça um estádio da sua lista dos sonhos.', emoji: '🏟️', xp: 60 },
  { id: 'sonho-5', name: 'Colecionador de selos', desc: 'Carimbe 5 estádios dos sonhos no passaporte.', emoji: '🔖', xp: 200 },
  { id: 'sonho-10', name: 'Estádios na bagagem', desc: 'Carimbe 10 estádios dos sonhos.', emoji: '🧳', xp: 400 },
  { id: 'sonho-20', name: 'Peregrino do futebol', desc: 'Carimbe 20 estádios dos sonhos.', emoji: '🌍', xp: 900 },
  { id: 'sonho-brasil', name: 'Brasil dos estádios', desc: 'Conheça todos os estádios dos sonhos do Brasil.', emoji: '🇧🇷', xp: 1200 },
  { id: 'sonho-mundo-5', name: 'Estádios do mundo', desc: 'Conheça 5 estádios dos sonhos fora do Brasil.', emoji: '🌎', xp: 500 },
  { id: 'sonho-tudo', name: 'Sonho completo', desc: 'Conheça todos os estádios da lista dos sonhos.', emoji: '👑', xp: 3000 },
  { id: 'sonho-set-copa2014', name: 'Arenas da Copa', desc: 'Complete a coleção das arenas da Copa de 2014.', emoji: '🏆', xp: 500 },
  { id: 'sonho-set-templos', name: 'Peregrino dos templos', desc: 'Complete a coleção dos templos do futebol.', emoji: '⛪', xp: 600 },
  { id: 'sonho-set-sul', name: 'Caldeirões da América', desc: 'Complete a coleção dos caldeirões sul-americanos.', emoji: '🔥', xp: 600 },
  { id: 'sonho-set-europa', name: 'Noites europeias', desc: 'Complete a coleção dos estádios europeus.', emoji: '🌍', xp: 500 },
  { id: 'sonho-set-capitais', name: 'Casas dos gigantes paulistas', desc: 'Conheça os cinco estádios paulistas da coleção.', emoji: '🔱', xp: 300 },
];
