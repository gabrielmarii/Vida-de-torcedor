// Semana de clássico: história de cada derby, tensão que sobe até o apito, mensagem do rival do escritório
// e escolha de postura na véspera (pilha ou calma). Complementa derby.ts (provocação do rival e retrospecto).
// Sem estado novo: as etapas já disparadas ficam em s.counters ("cw:<etapa>:<jogo>"). Só torcedor, sem violência.
import { clubById } from '../data/clubs';
import { h2hOf, streakOf } from './derby';
import { isClassic } from './league';
import { officeRival } from './media';
import { chatForPerson, ensurePhone, pushMsg } from './phone';
import { scanFilter } from './scan';
import { HOUR } from './time';
import type { Fixture, GameState } from './types';
import { R, brl, clamp, notify } from './util';

export interface DerbyInfo { name: string; blurb: string }

const pair = (a: string, b: string) => [a, b].sort().join('|');

/** Nome e história curta de cada clássico (sem datas nem números que possam envelhecer). */
const DERBIES: Record<string, DerbyInfo> = {
  [pair('corinthians', 'palmeiras')]: { name: 'Derby Paulista', blurb: 'O Palestra Itália, dos imigrantes italianos, contra o time do povo do Parque São Jorge. Um dos maiores clássicos do país, jogado com a cidade inteira parada.' },
  [pair('corinthians', 'sao-paulo')]: { name: 'Majestoso', blurb: 'Dois gigantes da capital, cada um com sua massa e seu estádio. O Majestoso decide tabu, moral e conversa de segunda-feira.' },
  [pair('corinthians', 'santos')]: { name: 'Clássico Alvinegro', blurb: 'Preto e branco dos dois lados, Capital contra Baixada. Um clássico de camisas parecidas e histórias que não se parecem em nada.' },
  [pair('palmeiras', 'sao-paulo')]: { name: 'Choque-Rei', blurb: 'O embate dos dois maiores campeões do estado em disputa permanente por títulos. Quem perde, escuta o ano inteiro.' },
  [pair('palmeiras', 'santos')]: { name: 'Clássico da Saudade', blurb: 'Duas camisas que já dominaram o Brasil em épocas diferentes. Sempre tem uma lenda para lembrar antes da bola rolar.' },
  [pair('santos', 'sao-paulo')]: { name: 'San-São', blurb: 'O clássico entre o time da Vila e o do Morumbi, cheio de finais e de ídolos que passaram pelos dois lados.' },
  [pair('flamengo', 'fluminense')]: { name: 'Fla-Flu', blurb: 'O clássico mais carioca de todos, nascido de uma cisão dentro do próprio Fluminense. Ninguém é neutro em Fla-Flu.' },
  [pair('flamengo', 'vasco')]: { name: 'Clássico dos Milhões', blurb: 'As duas maiores torcidas do Rio frente a frente. O nome vem do tamanho da massa e do dinheiro que o jogo mexe.' },
  [pair('botafogo', 'flamengo')]: { name: 'Clássico Vovô', blurb: 'Um dos clássicos mais antigos do futebol brasileiro, entre Botafogo e Flamengo, feito de histórias de craques e de tabus.' },
  [pair('fluminense', 'vasco')]: { name: 'Clássico dos Gigantes', blurb: 'Tricolor e cruz-maltino em um jogo que costuma decidir temporada no Rio e tem sempre algum ajuste de contas.' },
  [pair('botafogo', 'fluminense')]: { name: 'Clássico Cidade Maravilhosa', blurb: 'Dois clubes tradicionais do Rio que se encontram em jogos de peso, com a rivalidade crescendo a cada década.' },
  [pair('botafogo', 'vasco')]: { name: 'Clássico da Amizade', blurb: 'Rivais com histórico de respeito e de jogos muito disputados no Rio de Janeiro.' },
  [pair('gremio', 'internacional')]: { name: 'Gre-Nal', blurb: 'O clássico gaúcho, onde a cidade se divide entre azul e vermelho. Famílias inteiras ficam em silêncio depois de uma derrota.' },
  [pair('atletico-mg', 'cruzeiro')]: { name: 'Clássico Mineiro', blurb: 'Galo e Raposa dividem Belo Horizonte e a Serra. O Mineirão fica dividido ao meio, cada lado com seu coro.' },
  [pair('bahia', 'vitoria')]: { name: 'Ba-Vi', blurb: 'O clássico da Bahia, de Fonte Nova e Barradão. Salvador respira o jogo na semana toda.' },
  [pair('ceara', 'fortaleza')]: { name: 'Clássico-Rei', blurb: 'O maior clássico do Ceará, Vovô contra o Leão. A cidade fala só disso a semana toda.' },
  [pair('nautico', 'sport')]: { name: 'Clássico dos Clássicos', blurb: 'O dérbi pernambucano entre Sport e Náutico, com décadas de histórias do Recife.' },
  [pair('athletico-pr', 'coritiba')]: { name: 'Atletiba', blurb: 'O clássico de Curitiba, Furacão contra Coxa-Branca, que divide a capital paranaense.' },
  [pair('remo', 'paysandu')]: { name: 'Re-Pa', blurb: 'O clássico paraense, considerado por muitos o maior clássico do Norte. Belém para para ver.' },
  [pair('csa', 'crb')]: { name: 'Clássico das Multidões', blurb: 'O dérbi de Maceió, entre CRB e CSA, jogado com as arquibancadas inteiras gritando.' },
  [pair('goias', 'vila-nova')]: { name: 'Clássico Goiano', blurb: 'Goiás e Vila Nova dividem a capital, com histórias de acessos, estaduais e viradas.' },
  [pair('ponte-preta', 'guarani')]: { name: 'Dérbi Campineiro', blurb: 'O Majestoso do interior, Ponte Preta contra Guarani, que para Campinas.' },
};

export function derbyInfo(aId: string, bId: string): DerbyInfo {
  const hit = DERBIES[pair(aId, bId)];
  if (hit) return hit;
  const a = clubById(aId), b = clubById(bId);
  const sameCity = a.cityId === b.cityId;
  return {
    name: `Clássico ${a.short} x ${b.short}`,
    blurb: sameCity
      ? `${a.name} e ${b.name} dividem a cidade. Todo mundo tem um amigo, um parente ou um colega do outro lado.`
      : `Uma rivalidade que o tempo só aumentou entre ${a.name} e ${b.name}, com a torcida marcando o jogo no calendário desde a tabela.`,
  };
}

export interface Tension { value: number; label: string; emoji: string; why: string[] }

/** Tensão do clássico (0-100): rivalidade, fase do retrospecto, mata-mata e mando. */
export function classicTension(s: GameState, f: Fixture): Tension {
  const my = s.character.clubId;
  const oppId = f.home === my ? f.away : f.home;
  const opp = clubById(oppId);
  const club = clubById(my);
  const why: string[] = [];
  let v = 30;
  if (opp.cityId === club.cityId) { v += 20; why.push('mesma cidade'); } else { v += 8; }
  const rec = h2hOf(s, oppId);
  const n = rec.v + rec.e + rec.d;
  if (n >= 4) { v += 8; why.push('muita história de confrontos'); }
  const st = streakOf(rec);
  if (st?.kind === 'derrotas') { v += 14; why.push(`${st.n} derrotas seguidas`); }
  else if (st?.kind === 'vitorias') { v += 8; why.push(`${st.n} vitórias seguidas`); }
  if (f.stage) { v += f.stage === 'Final' ? 28 : 16; why.push(f.stage === 'Final' ? 'é uma final' : 'mata-mata'); }
  if (f.home === my) { v += 4; why.push('em casa'); }
  const rival = officeRival(s);
  if (rival && rival.clubId === oppId) { v += 6; why.push('rival no escritório'); }
  v = clamp(Math.round(v));
  const label = v < 45 ? 'Morno' : v < 62 ? 'Quente' : v < 80 ? 'Fervendo' : 'Pega fogo';
  const emoji = v < 45 ? '🙂' : v < 62 ? '😬' : v < 80 ? '🔥' : '🌋';
  return { value: v, label, emoji, why };
}

/** Próximo clássico do seu time no calendário (a partir de agora). */
export function nextMyClassic(s: GameState, from = s.now): Fixture | undefined {
  const my = s.character.clubId;
  const list = scanFilter(s.league.fixtures, (x) => (x.home === my || x.away === my) && x.kickoff > from - 3 * HOUR, (x) => !x.played && isClassic(x));
  return list.sort((a, b) => a.kickoff - b.kickoff)[0];
}

export type Stage = 'clima' | 'escritorio' | 'vespera';
export const STAGE_LABEL: Record<Stage, string> = { clima: 'Clima da semana', escritorio: 'Provocação no escritório', vespera: 'Véspera' };
const key = (st: Stage, f: Fixture) => `cw:${st}:${f.id}`;
export const stageDone = (s: GameState, st: Stage, f: Fixture) => !!s.counters[key(st, f)];

/** Chamado de hora em hora (11h): empurra as etapas da semana do clássico. */
export function classicWeek(s: GameState, hourStart: number) {
  const f = nextMyClassic(s, hourStart);
  if (!f) return;
  const delta = f.kickoff - hourStart;
  if (delta <= 0 || delta > 80 * HOUR) return;
  const my = s.character.clubId;
  const oppId = f.home === my ? f.away : f.home;
  const opp = clubById(oppId);
  const info = derbyInfo(my, oppId);
  const t = classicTension(s, f);
  ensurePhone(s);
  const r = R(s);
  const resenha = s.phone.chats.find((c) => c.id === 'resenha');
  const mates = s.people.filter((p) => p.clubId === my && (p.role === 'amigo' || p.role === 'irmao') && p.affinity >= 35);

  if (delta > 52 * HOUR) {
    if (s.counters[key('clima', f)]) return;
    s.counters[key('clima', f)] = 1;
    if (resenha && mates.length) pushMsg(s, resenha, r.pick(mates).id, `${info.name}! ${info.blurb} Clima: ${t.label} ${t.emoji}`);
    notify(s, `${info.name} se aproxima ${t.emoji}`, `${t.label}: ${t.why.length ? t.why.join(', ') : 'rivalidade de sempre'}. Veja o clima em Meu Time › Clube › Torcida.`, 'jogo');
    return;
  }
  if (delta > 28 * HOUR) {
    if (s.counters[key('escritorio', f)]) return;
    s.counters[key('escritorio', f)] = 1;
    const p = officeRival(s);
    if (!p || !s.job) return;
    const his = clubById(p.clubId);
    const stake = 80;
    const sameSide = p.clubId === oppId;
    const text = sameSide
      ? r.pick([`Semana do ${info.name}, hein ${s.character.firstName}! O ${opp.short} vem pra cima e o escritório vai ouvir a minha voz 😈`, `Já separei a buzina pra segunda. ${opp.short} no ${info.name} é outra história 📣`])
      : r.pick([`Tô de olho nesse ${info.name}. Aposta no almoço? Quem perder paga ${brl(stake)} e o café 😏`, `${his.short} fora do jogo, mas eu não perco essa resenha: ${info.name} ${t.emoji}`]);
    pushMsg(s, chatForPerson(s, p.id), p.id, text, sameSide
      ? { replies: [{ label: '✅ Apostar o almoço', action: `media:off:bet:${f.id}:${stake}` }, { label: '🙅 Passo', action: `media:off:nobet:${f.id}` }] }
      : undefined);
    return;
  }
  if (s.counters[key('vespera', f)]) return;
  s.counters[key('vespera', f)] = 1;
  s.needs.stress = clamp(s.needs.stress + Math.round(t.value / 14));
  const chat = resenha ?? s.phone.chats[0];
  const sender = mates.length ? r.pick(mates).id : 'me';
  pushMsg(s, chat, sender, `Hoje é dia de ${info.name}. ${t.emoji} Coração na boca! Como você tá?`, {
    replies: [
      { label: '😤 Pilhado, bora!', action: `classic:pilha:${f.id}` },
      { label: '🧘 Mantendo a calma', action: `classic:calma:${f.id}` },
    ],
  });
}

/** Resposta do chip "classic:<pilha|calma>:<jogo>". */
export function classicChoose(s: GameState, stance: string, fixtureId: string): string {
  const f = s.league.fixtures.find((x) => x.id === fixtureId);
  const t = f ? classicTension(s, f) : null;
  if (stance === 'pilha') {
    s.needs.happiness = clamp(s.needs.happiness + 3);
    s.needs.stress = clamp(s.needs.stress + 2);
    return `Pilhadão${t ? ` (tensão ${t.value})` : ''}: humor +3, stress +2. A torcida precisa de gente assim.`;
  }
  s.needs.stress = clamp(s.needs.stress - 4);
  s.needs.happiness = clamp(s.needs.happiness + 1);
  return 'Respirou fundo: stress -4. Que venha o apito.';
}
