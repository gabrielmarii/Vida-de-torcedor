import { onlineAvailable } from '../online/config';
import type { TabId } from './nav';

/** Índice das telas do jogo: alimenta a busca global ("achar qualquer tela") e os favoritos. */
export interface NavEntry { tab: TabId; sub?: string; label: string; kw: string; params?: Record<string, string> }

export const TAB_LABEL: Record<TabId, string> = {
  inicio: 'Início', calendario: 'Calendário', time: 'Meu Time', trabalho: 'Trabalho', social: 'Social', telefone: 'Telefone',
  viagens: 'Viagens', financas: 'Finanças', compras: 'Compras', perfil: 'Perfil',
};

export const NAV_INDEX: NavEntry[] = [
  { tab: 'inicio', label: 'Início', kw: 'resumo dia home casa' },
  { tab: 'calendario', label: 'Calendário', kw: 'agenda compromissos jogos dias mês' },
  { tab: 'time', sub: 'jogos', label: 'Jogos do meu time', kw: 'calendário de jogos partidas próximos resultados' },
  { tab: 'time', sub: 'decisoes', label: 'Decisões e finais', kw: 'final mata-mata datas sedes' },
  { tab: 'time', sub: 'ingressos', label: 'Comprar ingressos', kw: 'ingresso setor cambista bilhete arquibancada' },
  { tab: 'time', sub: 'outros', label: 'Outros jogos', kw: 'tv ingresso outro time clássico' },
  { tab: 'time', sub: 'socio', label: 'Sócio-torcedor', kw: 'carteirinha plano' },
  { tab: 'time', sub: 'estadio', label: 'Estádio e cadeira cativa', kw: 'cadeira camarote' },
  { tab: 'time', sub: 'tabela', label: 'Classificação', kw: 'tabela brasileirão pontos' },
  { tab: 'time', sub: 'estadual', label: 'Estadual', kw: 'paulistão campeonato' },
  { tab: 'time', sub: 'copa', label: 'Copa do Brasil', kw: 'copa mata-mata' },
  { tab: 'time', sub: 'copas', label: 'Libertadores e Sul-Americana', kw: 'continental' },
  { tab: 'time', sub: 'mundial', label: 'Mundial de clubes', kw: 'fifa intercontinental' },
  { tab: 'time', sub: 'champions', label: 'Europa (Champions e ligas)', kw: 'champions league premier la liga europa' },
  { tab: 'time', sub: 'central', label: 'Central dos campeonatos', kw: 'chances artilharia rodada' },
  { tab: 'time', sub: 'brasil', label: 'Séries C/D e copas regionais', kw: 'série c série d nordeste copinha' },
  { tab: 'time', sub: 'mais', label: 'Feminino, Sub-20, Argentina e Uruguai', kw: 'brasileirão feminino libertadores feminina sub-20 argentina uruguai bombonera centenário boca river peñarol nacional' },
  { tab: 'time', sub: 'selecoes', label: 'Seleções e Copas', kw: 'copa do mundo olimpíadas' },
  { tab: 'time', sub: 'elenco', label: 'Elenco', kw: 'jogadores escalação time' },
  { tab: 'time', sub: 'clube', label: 'Clube', kw: 'diretoria técnico' },
  { tab: 'time', sub: 'torcida', label: 'Torcida organizada', kw: 'organizada mosaico' },
  { tab: 'time', sub: 'vidaclube', label: 'Clube e torcida', kw: 'eleição vaquinha ct base camarote' },
  { tab: 'time', sub: 'estante', label: 'Estante de títulos', kw: 'troféus taças' },
  { tab: 'time', sub: 'museu', label: 'Museu', kw: 'história' },
  { tab: 'time', sub: 'historico', label: 'Histórico', kw: 'temporadas anteriores' },
  { tab: 'trabalho', sub: 'emprego', label: 'Meu emprego', kw: 'salário expediente chefe banco de horas férias' },
  { tab: 'trabalho', sub: 'vagas', label: 'Vagas de emprego', kw: 'procurar trabalho entrevista' },
  { tab: 'trabalho', sub: 'estudos', label: 'Estudos', kw: 'faculdade curso' },
  { tab: 'trabalho', sub: 'negocio', label: 'Negócio próprio', kw: 'empresa loja' },
  { tab: 'trabalho', sub: 'renda', label: 'Renda extra', kw: 'bico desapego aluguel quarto' },
  { tab: 'social', sub: 'hoje', label: 'Social: hoje', kw: 'atenção crises avisos' },
  { tab: 'social', sub: 'pessoas', label: 'Pessoas', kw: 'amigos família namoro contatos' },
  { tab: 'social', sub: 'programas', label: 'Programas e rolês', kw: 'bar churrasco chamar amigos convite' },
  { tab: 'social', sub: 'mais', label: 'Social: mais', kw: '' },
  { tab: 'social', sub: 'mais', label: 'Namoro e relacionamento', kw: 'amor coração casamento', params: { part: 'amor' } },
  { tab: 'social', sub: 'mais', label: 'Conhecer gente', kw: 'novos amigos', params: { part: 'conhecer' } },
  { tab: 'social', sub: 'mais', label: 'Grupos', kw: 'galera turma', params: { part: 'grupos' } },
  { tab: 'social', sub: 'mais', label: 'Rivalidade', kw: 'rival clássico zoeira', params: { part: 'rivalidade' } },
  { tab: 'social', sub: 'mais', label: 'Histórias', kw: 'memórias amigos', params: { part: 'historias' } },
  { tab: 'social', sub: 'mais', label: 'Presentes e Pix', kw: 'presentear aniversário', params: { part: 'presentes' } },
  { tab: 'telefone', sub: 'resenha', label: 'Resenha (mensagens)', kw: 'whatsapp conversa chat mensagens' },
  { tab: 'telefone', sub: 'fotorcida', label: 'Fotorcida (rede social)', kw: 'instagram fotos seguidores postar' },
  { tab: 'telefone', sub: 'banco', label: 'Meu Banco (Pix)', kw: 'pix saldo transferir' },
  { tab: 'telefone', sub: 'carteira', label: 'Carteira: ingressos e embarque', kw: 'ingresso cartão de embarque' },
  { tab: 'telefone', sub: 'galeria', label: 'Galeria de fotos', kw: 'fotos álbum' },
  { tab: 'telefone', sub: 'viagens', label: 'Viagens (app)', kw: 'passagem' },
  { tab: 'telefone', sub: 'estadios', label: 'Estádios dos sonhos (app)', kw: '' },
  { tab: 'telefone', sub: 'socio', label: 'Carteirinha de sócio', kw: '' },
  { tab: 'telefone', sub: 'agenda', label: 'Agenda do telefone', kw: 'alarme lembrete' },
  { tab: 'telefone', sub: 'rango', label: 'Rango (comida)', kw: 'delivery pedir comida ifood' },
  { tab: 'telefone', sub: 'saude', label: 'Saúde (app)', kw: 'sono energia' },
  { tab: 'telefone', sub: 'podcasts', label: 'Podcasts', kw: 'clube de leitura' },
  { tab: 'telefone', sub: 'midia', label: 'Mídia', kw: 'rádio tv jornal memes' },
  { tab: 'telefone', sub: 'noticias', label: 'Notícias', kw: '' },
  { tab: 'telefone', sub: 'notas', label: 'Notas', kw: 'lembretes' },
  { tab: 'viagens', sub: 'planejar', label: 'Passagens (avião e ônibus)', kw: 'voo comprar passagem rodoviária latam gol azul' },
  { tab: 'viagens', sub: 'caravana', label: 'Minha caravana', kw: 'ônibus torcida excursão' },
  { tab: 'viagens', sub: 'passe', label: 'Passe e lote', kw: 'temporada' },
  { tab: 'viagens', sub: 'batevolta', label: 'Bate e volta', kw: 'viagem curta' },
  { tab: 'viagens', sub: 'minhas', label: 'Minhas viagens', kw: 'reservas próximas' },
  { tab: 'viagens', sub: 'grupo', label: 'Viagem em grupo', kw: 'racha dividir' },
  { tab: 'viagens', sub: 'roteiro', label: 'Planejar viagem (roteiro)', kw: 'multi-dias pacote' },
  { tab: 'viagens', sub: 'eurotrip', label: 'Eurotrip', kw: 'europa mochilão' },
  { tab: 'viagens', sub: 'imperdiveis', label: 'Imperdíveis', kw: 'pontos turísticos' },
  { tab: 'viagens', sub: 'sonhos', label: 'Estádio dos sonhos', kw: 'desejos' },
  { tab: 'viagens', sub: 'passeios', label: 'Passeios', kw: 'turismo atrações' },
  { tab: 'viagens', sub: 'tour', label: 'Estádios históricos', kw: 'tour' },
  { tab: 'viagens', sub: 'mapa', label: 'Meu mapa', kw: 'lugares visitados' },
  { tab: 'viagens', sub: 'hospedagem', label: 'Hospedagem', kw: 'hotel airbnb dormir' },
  { tab: 'viagens', sub: 'aluguel', label: 'Aluguel de carro', kw: 'locadora' },
  { tab: 'viagens', sub: 'carro', label: 'Garagem e carro', kw: 'carro próprio ipva seguro oficina moto' },
  { tab: 'viagens', sub: 'exterior', label: 'Viagem ao exterior', kw: 'visto câmbio' },
  { tab: 'viagens', sub: 'passaporte', label: 'Passaporte', kw: 'documentos carimbo' },
  { tab: 'viagens', sub: 'milhas', label: 'Milhas', kw: 'programa fidelidade' },
  { tab: 'viagens', sub: 'terminais', label: 'Terminais', kw: 'aeroporto rodoviária' },
  { tab: 'financas', sub: 'resumo', label: 'Finanças: resumo', kw: 'saldo dinheiro dívidas' },
  { tab: 'financas', sub: 'bancos', label: 'Bancos', kw: 'conta limite pix' },
  { tab: 'financas', sub: 'loteria', label: 'Mega-Sena', kw: 'loteria aposta sorteio' },
  { tab: 'financas', sub: 'orcamento', label: 'Orçamento e metas', kw: 'poupança gastos mês' },
  { tab: 'financas', sub: 'contas', label: 'Contas a pagar', kw: 'boleto luz água aluguel' },
  { tab: 'financas', sub: 'cartao', label: 'Cartão de crédito', kw: 'fatura limite' },
  { tab: 'financas', sub: 'investir', label: 'Investimentos', kw: 'renda fixa ações poupar' },
  { tab: 'financas', sub: 'emprestimo', label: 'Empréstimos', kw: 'financiar dívida renegociar' },
  { tab: 'financas', sub: 'imposto', label: 'Imposto de renda', kw: 'ir declaração' },
  { tab: 'financas', sub: 'clube', label: 'Meu clube (dono)', kw: 'comprar clube fatia' },
  { tab: 'financas', sub: 'luxo', label: 'Alto padrão', kw: 'iate jatinho mansão' },
  { tab: 'financas', sub: 'extrato', label: 'Extrato', kw: 'histórico gastos categoria' },
  { tab: 'compras', sub: 'loja', label: 'Loja', kw: 'comprar eletrônicos casa' },
  { tab: 'compras', sub: 'camisas', label: 'Camisaria', kw: 'camisa manto retrô tamanho' },
  { tab: 'compras', sub: 'vitrine', label: 'Vitrine de coleções', kw: 'bolas cachecóis moedas figurinhas' },
  { tab: 'compras', sub: 'colecao', label: 'Coleção', kw: 'itens' },
  { tab: 'compras', sub: 'quarto', label: 'Quarto temático', kw: 'decoração' },
  { tab: 'perfil', sub: 'perfil', label: 'Meu perfil', kw: 'personagem nível indicadores' },
  { tab: 'perfil', sub: 'carreira', label: 'Carreira de jogador', kw: 'peneira base contrato' },
  { tab: 'perfil', sub: 'stats', label: 'Estatísticas', kw: 'números recordes' },
  { tab: 'perfil', sub: 'museu', label: 'Meu museu', kw: 'conquistas salas' },
  { tab: 'perfil', sub: 'lenda', label: 'Lenda do Torcedor', kw: 'final zerar salão da fama estátua hino novo+ modo lenda' },
  { tab: 'perfil', sub: 'moradia', label: 'Moradia', kw: 'casa aluguel mudar cidade contas' },
  { tab: 'perfil', sub: 'conquistas', label: 'Conquistas', kw: 'medalhas recompensas' },
  { tab: 'perfil', sub: 'vida', label: 'Vida pessoal', kw: 'rotina humor' },
  { tab: 'perfil', sub: 'saude', label: 'Saúde', kw: 'treino academia médico remédio sono doença' },
  { tab: 'perfil', sub: 'comida', label: 'Alimentação', kw: 'geladeira mercado restaurante boteco comer' },
  { tab: 'perfil', sub: 'torcedor', label: 'Vida de torcedor', kw: 'orçamento mala superstição' },
  { tab: 'perfil', sub: 'eventos', label: 'Eventos da vida', kw: 'casamento filhos faculdade' },
  { tab: 'perfil', sub: 'antesdepois', label: 'Antes e depois do jogo', kw: 'churrasco ressaca palpite' },
  { tab: 'perfil', sub: 'varzea', label: 'Várzea do bairro', kw: 'time da rua copa da várzea vaquinha uniforme churrasco campinho clássico do bairro' },
  { tab: 'perfil', sub: 'bastidores', label: 'Bastidores', kw: 'sorteio grupos var polêmico tapetão tribunal prêmios craque do ano artilheiro revelação' },
  { tab: 'perfil', sub: 'memorias', label: 'Memórias', kw: 'arquibancada lembranças' },
  { tab: 'perfil', sub: 'album', label: 'Álbum', kw: 'fotos estádio' },
  { tab: 'perfil', sub: 'album', label: 'Álbum da vida', kw: 'retrospectiva temporada ano compartilhar', params: { part: 'vida' } },
  { tab: 'perfil', sub: 'enredo', label: 'Histórias dos personagens', kw: 'enredo amigo amor rival arco decisões', params: { part: 'pessoas' } },
  ...(onlineAvailable() ? [{ tab: 'perfil' as const, sub: 'online', label: 'Online: amigos e nuvem', kw: 'ranking amigo convite conta login save nuvem backup trocar celular' }] : []),
  { tab: 'perfil', sub: 'config', label: 'Configurações do jogo', kw: 'save salvar exportar importar aparência tema acessibilidade fonte contraste' },
];

export const entryKey = (e: Pick<NavEntry, 'tab' | 'sub' | 'params'>) => `${e.tab}/${e.sub ?? ''}${e.params?.part ? `:${e.params.part}` : ''}`;
export const entryByKey = (k: string) => NAV_INDEX.find((e) => entryKey(e) === k);

/** Minúsculas e sem acento: "calendario" acha "Calendário". */
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Busca por todas as palavras digitadas (nome, grupo e palavras-chave). Nome pesa mais. */
export function searchNav(query: string, limit = 12): NavEntry[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored: { e: NavEntry; score: number }[] = [];
  for (const e of NAV_INDEX) {
    const label = fold(e.label);
    const hay = `${label} ${fold(TAB_LABEL[e.tab])} ${fold(e.kw)}`;
    if (!words.every((w) => hay.includes(w))) continue;
    let score = 0;
    for (const w of words) score += label.startsWith(w) ? 4 : label.includes(w) ? 3 : fold(TAB_LABEL[e.tab]).includes(w) ? 1 : 2;
    scored.push({ e, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.e);
}
