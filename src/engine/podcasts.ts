// Podcasts e Clube de Leitura do torcedor: programas e livros FICTÍCIOS (texto/cena, sem áudio real)
// para ouvir no trajeto (viagem, ida ao trabalho) ou em casa. Dão humor, "cultura de torcedor"
// (conhecimento) e assunto no Resenha. Episódios de rodada, prévia e clássico nascem do seu time.
import { clubById } from '../data/clubs';
import { compLabel } from './league';
import { chatForPerson, pushMsg } from './phone';
import { hashSeed, createRng } from './rng';
import { finishActivity, doTimedAction } from './sim';
import { conflictsWithWork } from './actions';
import { charge } from './finance';
import { DAY, MIN, weekday } from './time';
import type { Fixture, GameState } from './types';
import { brl, clamp, notify } from './util';

interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export type Topic = 'rodada' | 'historia' | 'rival' | 'tatica' | 'cronica';
export const TOPIC_LABEL: Record<Topic, string> = { rodada: 'Rodada', historia: 'História', rival: 'Rivais', tatica: 'Tática', cronica: 'Crônicas' };

export type ShowId = 'arquibancada' | 'memoria' | 'classico' | 'tatica' | 'leitura';
export interface Show { id: ShowId; name: string; emoji: string; host: string; topic: Topic; desc: string; kind: 'podcast' | 'livro' }

export const SHOWS: Show[] = [
  { id: 'arquibancada', name: 'Papo de Arquibancada', emoji: '🎙️', host: 'Beto Cantareira', topic: 'rodada', kind: 'podcast', desc: 'A rodada do seu time: prévia antes do jogo e análise depois.' },
  { id: 'memoria', name: 'Memória Viva', emoji: '📼', host: 'Dona Ruth Almeida', topic: 'historia', kind: 'podcast', desc: 'Histórias que o futebol brasileiro e mundial não deixa esquecer.' },
  { id: 'classico', name: 'Clássico Sem Filtro', emoji: '🔥', host: 'Tuca e Naldo', topic: 'rival', kind: 'podcast', desc: 'Provocação, rivalidade e o clima dos clássicos do seu clube.' },
  { id: 'tatica', name: 'Tática de Boteco', emoji: '🍺', host: 'Prof. Zeca Mesa', topic: 'tatica', kind: 'podcast', desc: 'Tática explicada na mesa do bar, sem complicar.' },
  { id: 'leitura', name: 'Clube de Leitura do Torcedor', emoji: '📚', host: 'Clube de Leitura', topic: 'cronica', kind: 'livro', desc: 'Livros fictícios de crônica de arquibancada. Compre e leia capítulo a capítulo.' },
];

export interface Episode { id: string; show: ShowId; title: string; mins: number; topic: Topic; lines: string[]; book?: string; fresh?: boolean }

export interface Book { id: string; title: string; author: string; price: number; blurb: string; lines: string[] }
export const BOOKS: Book[] = [
  { id: 'lv1', title: 'Fiel até o último apito', author: 'Marcos Tavares', price: 39, blurb: 'Crônicas de quem nunca saiu antes do fim.', lines: ['“Torcedor de verdade não vai embora aos 40 do segundo tempo.”', 'O autor lembra a primeira vez que viu o estádio por dentro e como o corredor da arquibancada parecia sem fim.'] },
  { id: 'lv2', title: 'A arquibancada tem memória', author: 'Helena Prado', price: 45, blurb: 'Ensaio sobre o que a torcida guarda de cada jogo.', lines: ['“O placar some do jornal, mas a cena fica na cabeça de quem estava lá.”', 'A autora conta como uma geração aprende a torcer com o pai, o avô e o rádio de pilha.'] },
  { id: 'lv3', title: 'Caderno de um torcedor de domingo', author: 'Otávio Leme', price: 29, blurb: 'Diário leve de quem organiza a semana em volta do jogo.', lines: ['“Segunda de ressaca, terça de esperança, sábado de ansiedade.”', 'O diário mostra a rotina de marmita, ônibus lotado e a camisa lavada com carinho antes do jogo.'] },
  { id: 'lv4', title: 'O último escanteio', author: 'Clarice Duarte', price: 49, blurb: 'Romance de um clube do interior numa final improvável.', lines: ['“Aos 49 do segundo tempo, a cidade inteira prendeu o fôlego.”', 'No romance, o time pequeno chega à decisão e a cidade para para ouvir cada lance no rádio.'] },
];

const BASE: Episode[] = [
  { id: 'mem-1950', show: 'memoria', title: '1950: o silêncio do Maracanã', mins: 28, topic: 'historia', lines: ['A final decisiva da Copa de 1950 foi no Maracanã, recém-inaugurado, e o Uruguai virou o jogo e venceu por 2 a 1.', 'Dona Ruth conta que o silêncio depois do segundo gol uruguaio virou parte da memória do futebol brasileiro.'] },
  { id: 'mem-1970', show: 'memoria', title: '1970: o tri e o futebol-arte', mins: 31, topic: 'historia', lines: ['Na Copa do México, o Brasil conquistou o tricampeonato com Pelé, Tostão, Jairzinho e Rivelino.', 'O episódio mostra como aquele time virou sinônimo de futebol alegre e ofensivo.'] },
  { id: 'mem-lib', show: 'memoria', title: '1960: nasce a Libertadores', mins: 26, topic: 'historia', lines: ['A primeira Libertadores foi disputada em 1960 e o Peñarol, do Uruguai, ficou com a taça.', 'Dona Ruth explica como a competição fez os clubes sul-americanos se encontrarem todo ano.'] },
  { id: 'mem-pc', show: 'memoria', title: '2003: o Brasileirão vira pontos corridos', mins: 24, topic: 'historia', lines: ['Em 2003 o Brasileirão passou a ser disputado por pontos corridos, e o Cruzeiro foi o primeiro campeão nesse formato.', 'O episódio discute o que mudou: sem mata-mata, quem é regular ao longo do ano leva o título.'] },
  { id: 'cla-anat', show: 'classico', title: 'Anatomia de um clássico', mins: 22, topic: 'rival', lines: ['Tuca diz que clássico não tem favorito: a semana inteira vira guerra de nervos antes do apito.', 'Naldo lembra: quem perde a cabeça no primeiro tempo costuma pagar no segundo.'] },
  { id: 'tat-linha', show: 'tatica', title: 'Linha de quatro e a armadilha do impedimento', mins: 27, topic: 'tatica', lines: ['O professor Zeca monta o campo com palitos de fósforo na mesa do bar para mostrar como a linha sobe junta.', 'A lição: a armadilha do impedimento só funciona quando os quatro sobem no mesmo segundo.'] },
  { id: 'tat-bola', show: 'tatica', title: 'Bola parada decide jogo', mins: 23, topic: 'tatica', lines: ['Escanteio e falta lateral são ensaiados a semana inteira, e jogo travado costuma ser resolvido assim.', 'O professor mostra a diferença entre marcar por zona e marcar homem a homem.'] },
  { id: 'tat-recua', show: 'tatica', title: 'Por que o time recua quando está ganhando', mins: 25, topic: 'tatica', lines: ['Segurar o resultado parece covardia, mas protege o espaço nas costas da defesa.', 'Zeca conta como técnicos trocam um atacante por um volante para fechar o jogo.'] },
  { id: 'arq-calma', show: 'arquibancada', title: 'Como acompanhar o campeonato sem surtar', mins: 20, topic: 'rodada', lines: ['Beto sugere: olhe a tabela só depois de duas rodadas, porque um jogo isolado engana.', 'Para o torcedor, calendário apertado e sequência de jogos em casa dizem mais do que um tropeço.'] },
];

const CHAPTERS = 3;
const bookEpisodes = (): Episode[] => BOOKS.flatMap((b) => Array.from({ length: CHAPTERS }, (_, i): Episode => ({
  id: `${b.id}-c${i + 1}`, show: 'leitura', book: b.id, title: `${b.title} — capítulo ${i + 1}`, mins: 32 + i * 4, topic: 'cronica',
  lines: [b.lines[i % b.lines.length], `Capítulo ${i + 1}: ${b.blurb}`],
})));

// ---------- Estado ----------

export interface PodState {
  heard: Record<string, number>;
  queue: string[];
  playing: { id: string; left: number } | null;
  owned: string[];
  knowledge: Record<Topic, number>;
  /** assunto fresco no Resenha: amigos comentam o episódio por 2 dias */
  talk: { epId: string; topic: Topic; until: number } | null;
  /** ouvir sozinho nos trajetos (viagem e ida ao trabalho) */
  auto: boolean;
  /** último episódio concluído (mostra a cena) */
  last?: { id: string; t: number };
}

const fresh = (): PodState => ({ heard: {}, queue: [], playing: null, owned: [], knowledge: { rodada: 0, historia: 0, rival: 0, tatica: 0, cronica: 0 }, talk: null, auto: true });
/** Leitura sem mexer no estado (seguro para a tela, que recebe o estado congelado). */
export const peekPodcasts = (s: GameState): PodState => s.podcasts ?? fresh();
export function ensurePodcasts(s: GameState): PodState {
  if (!s.podcasts) s.podcasts = fresh();
  return s.podcasts;
}

export const RANKS = [
  { min: 0, name: 'Calouro de arquibancada' },
  { min: 5, name: 'Frequentador' },
  { min: 12, name: 'Boleiro de mesa de bar' },
  { min: 24, name: 'Doutor de arquibancada' },
  { min: 40, name: 'Enciclopédia da torcida' },
];

export const knowledgeTotal = (s: GameState) => Object.values(peekPodcasts(s).knowledge).reduce((a, b) => a + b, 0);
export function rankOf(total: number) {
  let i = 0;
  RANKS.forEach((r, k) => { if (total >= r.min) i = k; });
  return { i, name: RANKS[i].name, next: RANKS[i + 1] ?? null };
}

// ---------- Episódios do seu time ----------

const myGames = (s: GameState) => s.league.fixtures.filter((f) => f.home === s.character.clubId || f.away === s.character.clubId);

function lastPlayed(s: GameState): Fixture | undefined {
  let best: Fixture | undefined;
  for (const f of myGames(s)) if (f.played && f.kickoff <= s.now && (!best || f.kickoff > best.kickoff)) best = f;
  return best;
}
function nextGame(s: GameState): Fixture | undefined {
  let best: Fixture | undefined;
  for (const f of myGames(s)) if (!f.played && f.kickoff > s.now && (!best || f.kickoff < best.kickoff)) best = f;
  return best;
}

function roundEpisode(s: GameState, f: Fixture): Episode {
  const my = s.character.clubId;
  const home = f.home === my;
  const opp = clubById(home ? f.away : f.home);
  const me = clubById(my);
  const mine = home ? f.hg : f.ag;
  const theirs = home ? f.ag : f.hg;
  const r = createRng(hashSeed('pod', f.id));
  const verdict = mine > theirs
    ? r.pick([`Beto abre o programa em festa: ${me.short} venceu e “o torcedor merece dormir tranquilo”.`, `O ${me.short} fez o dever de casa contra o ${opp.short} e Beto pede calma para não exagerar na euforia.`])
    : mine < theirs
      ? r.pick([`Beto respira fundo: a derrota para o ${opp.short} dói, mas ele pede cabeça fria para a rodada seguinte.`, `O programa dissecou o que deu errado contra o ${opp.short} e a bronca foi no meio-campo.`])
      : r.pick([`Empate com o ${opp.short}: Beto diz que o ponto serve, mas deixou a sensação de que dava para mais.`, `O ${me.short} ficou no ${mine} a ${theirs} e a mesa se divide entre “ponto ganho” e “ponto perdido”.`]);
  return {
    id: `rod-${f.id}`, show: 'arquibancada', title: `Rodada: ${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short}`, mins: 21 + (hashSeed(f.id) % 9), topic: 'rodada', fresh: true,
    lines: [verdict, `${compLabel(f)}. ${f.attendance ? `Público de ${f.attendance.toLocaleString('pt-BR')} no estádio.` : 'Jogo sem público divulgado.'}`],
  };
}

function previewEpisode(s: GameState, f: Fixture): Episode {
  const my = s.character.clubId;
  const home = f.home === my;
  const opp = clubById(home ? f.away : f.home);
  const lines = [
    `Prévia: ${clubById(f.home).short} x ${clubById(f.away).short}, ${compLabel(f)}.`,
    home ? `Em casa, o ${clubById(my).short} conta com o apoio da torcida contra o ${opp.short}.` : `Fora de casa, o ${clubById(my).short} encara o ${opp.short} e precisa segurar a pressão.`,
  ];
  if (clubById(my).rivals.includes(opp.id)) lines.push('É clássico: Beto avisa que a tabela fica em segundo plano.');
  return { id: `pre-${f.id}`, show: 'arquibancada', title: `Prévia: ${clubById(f.home).short} x ${clubById(f.away).short}`, mins: 19, topic: 'rodada', lines, fresh: true };
}

function rivalEpisodes(s: GameState): Episode[] {
  const me = clubById(s.character.clubId);
  return me.rivals.map((id) => clubById(id)).filter(Boolean).slice(0, 3).map((riv): Episode => ({
    id: `riv-${riv.id}`, show: 'classico', title: `${me.short} x ${riv.short}: a rivalidade`, mins: 24, topic: 'rival',
    lines: [`Tuca e Naldo repassam a rivalidade entre ${me.name} e ${riv.name}, sem filtro e com muita provocação.`, `Naldo lembra: contra o ${riv.short} ninguém joga “só mais um jogo”.`],
  }));
}

export function allEpisodes(s: GameState): Episode[] {
  const out: Episode[] = [];
  const lp = lastPlayed(s);
  const ng = nextGame(s);
  if (lp) out.push(roundEpisode(s, lp));
  if (ng) out.push(previewEpisode(s, ng));
  out.push(...BASE, ...rivalEpisodes(s), ...bookEpisodes());
  return out;
}

export const episodeById = (s: GameState, id: string) => allEpisodes(s).find((e) => e.id === id);
export const bookOf = (id: string | undefined) => BOOKS.find((b) => b.id === id);
export const heard = (s: GameState, id: string) => !!peekPodcasts(s).heard[id];
export const unlocked = (s: GameState, e: Episode) => !e.book || peekPodcasts(s).owned.includes(e.book);
/** episódios novos de rodada/prévia ainda não ouvidos (selo do app) */
export const freshCount = (s: GameState) => allEpisodes(s).filter((e) => e.fresh && !heard(s, e.id)).length;

// ---------- Comprar livro, fila e ouvir ----------

export function buyBook(s: GameState, bookId: string): Res {
  const b = bookOf(bookId);
  const p = ensurePodcasts(s);
  if (!b) return fail('Livro não encontrado.');
  if (p.owned.includes(b.id)) return fail('Você já tem esse livro.');
  const res = charge(s, b.price, 'lazer', `Livro: ${b.title}`, { type: 'saldo' });
  if (!res.ok) return fail(res.error ?? 'Pagamento recusado.');
  p.owned.push(b.id);
  return ok(`📚 “${b.title}” é seu (${brl(b.price)}). Leia pelos capítulos.`);
}

export function enqueue(s: GameState, id: string): Res {
  const p = ensurePodcasts(s);
  const e = episodeById(s, id);
  if (!e) return fail('Episódio indisponível agora.');
  if (!unlocked(s, e)) return fail('Compre o livro primeiro.');
  if (p.queue.includes(id) || p.playing?.id === id) return fail('Já está na fila.');
  if (p.queue.length >= 12) return fail('Fila cheia (12).');
  p.queue.push(id);
  return ok(`Na fila para o trajeto: ${e.title}.`);
}

export function dequeue(s: GameState, id: string): Res {
  const p = ensurePodcasts(s);
  p.queue = p.queue.filter((x) => x !== id);
  if (p.playing?.id === id) p.playing = null;
  return ok('Tirado da fila.');
}

export function setAuto(s: GameState, on: boolean): Res {
  ensurePodcasts(s).auto = on;
  return ok(on ? 'Vai ouvir sozinho nos trajetos.' : 'Fila só roda quando você mandar.');
}

function finish(s: GameState, e: Episode) {
  const p = ensurePodcasts(s);
  const first = !p.heard[e.id];
  p.heard[e.id] = s.now;
  p.last = { id: e.id, t: s.now };
  const n = s.needs;
  n.happiness = clamp(n.happiness + (first ? 4 : 2));
  n.stress = clamp(n.stress - (first ? 4 : 2));
  if (first) {
    const before = rankOf(knowledgeTotal(s)).i;
    p.knowledge[e.topic] += 1;
    s.fan.passion = clamp(s.fan.passion + 0.3);
    const after = rankOf(knowledgeTotal(s));
    if (after.i > before) notify(s, 'Cultura de torcedor 🎓', `Você agora é “${after.name}”.`, 'sucesso');
    p.talk = { epId: e.id, topic: e.topic, until: s.now + 2 * DAY };
    chatter(s, e);
  }
  notify(s, `${e.book ? '📚' : '🎧'} Terminou`, e.title, 'info');
}

const TALK: Record<Topic, string[]> = {
  rodada: ['Ouvi o Papo de Arquibancada sobre a rodada e o Beto falou o mesmo que a gente!', 'Viu o que o Beto disse do jogo? Concordo em tudo.'],
  historia: ['Ouvi uma da Memória Viva hoje, não sabia nada disso. 🤯', 'Esse episódio de história do futebol me deixou arrepiado.'],
  rival: ['O Clássico Sem Filtro tá pegando fogo hoje 😂', 'Escutei os dois falando do rival, não aguento a zoeira.'],
  tatica: ['A aula de tática do Zeca explicou o jogo do domingo.', 'Fiquei sabendo por que o time recua. Faz sentido!'],
  cronica: ['Tô lendo crônica de arquibancada no ônibus, recomendo!', 'Esse livro me lembrou o primeiro jogo que fui com meu pai.'],
};

/** Um amigo comenta o episódio no Resenha (e a amizade sobe um pouco). */
function chatter(s: GameState, e: Episode) {
  const pool = s.people.filter((p) => p.role === 'amigo' || p.role === 'irmao' || p.role === 'pai');
  if (!pool.length) return;
  const r = createRng(hashSeed('podtalk', e.id, s.now));
  const who = r.pick(pool);
  const chat = chatForPerson(s, who.id);
  pushMsg(s, chat, who.id, `${r.pick(TALK[e.topic])} (${e.title})`);
  who.affinity = clamp(who.affinity + 1);
}

/** Gasta minutos de trajeto na fila. Retorna quantos minutos ouviu. */
function feed(s: GameState, minutes: number): number {
  const p = ensurePodcasts(s);
  let used = 0;
  while (used < minutes) {
    if (!p.playing) {
      const id = p.queue.shift();
      if (!id) break;
      const e = episodeById(s, id);
      if (!e || !unlocked(s, e)) continue;
      p.playing = { id, left: e.mins };
    }
    const take = Math.min(p.playing.left, minutes - used);
    p.playing.left -= take;
    used += take;
    if (p.playing.left <= 0) {
      const e = episodeById(s, p.playing.id);
      p.playing = null;
      if (e) finish(s, e);
    }
  }
  return used;
}

/** Em viagem, a fila roda sozinha junto com o relógio. */
export function podcastsStep(s: GameState, t0: number, t1: number) {
  const p = s.podcasts;
  if (!p || !p.auto || !s.location.transit) return;
  if (!p.playing && !p.queue.length) return;
  feed(s, (t1 - t0) / MIN);
}

/** Todo dia útil de trabalho a fila toca na ida e na volta do emprego. */
export function podcastsDaily(s: GameState) {
  const p = s.podcasts;
  if (!p) return;
  if (p.talk && p.talk.until < s.now) p.talk = null;
  if (!p.auto || (!p.playing && !p.queue.length) || !s.job) return;
  const yesterday = s.now - DAY;
  if (weekday(yesterday) > 4 || s.location.cityId !== s.character.homeCityId) return;
  const used = feed(s, 40);
  if (used > 0) notify(s, 'Trajeto com podcast 🎧', `Você ouviu ${used} min no caminho do trabalho.`, 'info');
}

/** Ouvir agora, parado: gasta o tempo do episódio. */
export function listenNow(s: GameState, id: string): Res {
  const e = episodeById(s, id);
  const p = ensurePodcasts(s);
  if (!e) return fail('Episódio indisponível agora.');
  if (!unlocked(s, e)) return fail('Compre o livro primeiro.');
  if (s.location.transit) return fail('Em viagem, ponha na fila: ele toca sozinho no trajeto.');
  if (conflictsWithWork(s, e.mins)) return fail('Você estaria no trabalho nesse horário.');
  finishActivity(s);
  doTimedAction(s, 'podcast', `${e.book ? 'Lendo' : 'Ouvindo'}: ${e.title}`, e.mins);
  p.queue = p.queue.filter((x) => x !== id);
  finish(s, e);
  return ok(`${e.book ? '📚' : '🎧'} ${e.title} (${e.mins} min).`);
}

export const talkLine = (s: GameState): string | null => {
  const t = s.podcasts?.talk;
  if (!t || t.until < s.now) return null;
  const e = episodeById(s, t.epId);
  return e ? `Assunto da semana: ${e.title}` : null;
};
