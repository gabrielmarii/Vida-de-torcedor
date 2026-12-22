// Enredo: eventos variados (sem repetir por semanas), consequências que voltam depois
// (empréstimo, promessa, amizade esfriando), surpresas raras e temporadas com enredo em capítulos.
// Estado em s.saga (ensureSaga cria; saves antigos migram sem trocar SAVE_VERSION).
// Observadores: sim.ts chama sagaDaily (1x/dia) e sagaOnSeasonEnd; events.ts chama rollStoryEvent e resolveSagaEvent.
import { clubById } from '../data/clubs';
import { rememberChoice } from './arcs';
import { charge, earn } from './finance';
import { divisionsOf, makePlayer, matchWinner, nextFixtureOf, standings } from './league';
import { clubHue, recordMemory } from './memories';
import { addMoment, ensurePhone } from './phone';
import { shortName } from './people';
import { ensureClubMood } from './clubMood';
import { pushEvent } from './events';
import { createRng, hashSeed } from './rng';
import { DAY, HOUR, fmtDate, startOfDay } from './time';
import type { Fixture, GameState, Person } from './types';
import { R, brl, clamp, notify, uid } from './util';

// ---------------- estado ----------------

export type DueKind = 'emprestimo' | 'promessa' | 'promessa-time' | 'esfria' | 'negocio' | 'estorno' | 'favor' | 'aposta';

export interface Due {
  id: string;
  kind: DueKind;
  at: number;
  text: string;
  personId?: string;
  amount?: number;
  fixtureId?: string;
  retry?: number;
}

export type PlotId = 'titulo' | 'meio' | 'rebaixamento' | 'acesso' | 'idolo';

export interface Chapter { n: number; t: number; title: string; text: string; emoji: string; mood: 'bom' | 'ruim'; choice?: string }

export interface SeasonPlot {
  year: number;
  plot: PlotId;
  /** capítulos já escritos (0-4; o 5º é o desfecho) */
  chapters: Chapter[];
  fervor: number;
  hero?: { id: string; name: string; number: number };
  done?: boolean;
}

export interface SagaState {
  /** última vez que cada evento disparou */
  last: Record<string, number>;
  queue: Due[];
  season?: SeasonPlot;
  past: { year: number; plot: PlotId; title: string; outcome: string; fervor: number }[];
  rareLast: number;
  /** quando o enredo começou neste save (capítulos só depois de uns dias) */
  born: number;
  rareLog: { t: number; emoji: string; text: string }[];
  stats: { events: number; rare: number; kept: number; broken: number };
  log: { t: number; emoji: string; text: string }[];
}

export function ensureSaga(s: GameState): SagaState {
  if (!s.saga) s.saga = { last: {}, queue: [], past: [], rareLast: 0, born: s.now, rareLog: [], stats: { events: 0, rare: 0, kept: 0, broken: 0 }, log: [] };
  return s.saga;
}

function slog(s: GameState, emoji: string, text: string) {
  const g = ensureSaga(s);
  g.log.unshift({ t: s.now, emoji, text });
  if (g.log.length > 40) g.log.length = 40;
}

const my = (s: GameState) => s.character.clubId;
const clubName = (s: GameState) => clubById(my(s)).name;
const friendsOf = (s: GameState) => s.people.filter((p) => p.role === 'amigo');
const personOf = (s: GameState, id?: string | number) => (id === undefined ? undefined : s.people.find((p) => p.id === String(id)));
const rel = (p: Person | undefined, d: number) => { if (p) p.affinity = clamp(p.affinity + d); };

function schedule(s: GameState, d: Omit<Due, 'id'>) {
  ensureSaga(s).queue.push({ ...d, id: uid(s, 'due') });
}

function nextHome(s: GameState) {
  return s.league.fixtures
    .filter((f) => !f.played && f.home === my(s) && f.kickoff > s.now + DAY && f.kickoff < s.now + 20 * DAY)
    .sort((a, b) => a.kickoff - b.kickoff)[0];
}

const resultOf = (f: Fixture, club: string): 'V' | 'E' | 'D' | null => {
  if (!f.played) return null;
  const w = matchWinner(f);
  return w === club ? 'V' : w === null ? 'E' : 'D';
};

// ---------------- 1. pool grande de eventos ----------------

interface StoryEvent {
  id: string;
  weight: number;
  /** dias sem repetir */
  cooldown: number;
  when: (s: GameState) => boolean;
  run: (s: GameState) => void;
}

const mood = (s: GameState) => ensureClubMood(s);

export const STORY_EVENTS: StoryEvent[] = [
  {
    id: 'amigo-empresta', weight: 4, cooldown: 30, when: (s) => friendsOf(s).length > 0 && s.finance.balance > 900,
    run: (s) => {
      const fr = R(s).pick(friendsOf(s));
      const v = R(s).pick([100, 200, 300, 500]);
      pushEvent(s, {
        title: `${shortName(fr)} pediu dinheiro emprestado 💸`, emoji: '💸',
        body: `"Fechei o mês no vermelho. Me empresta ${brl(v)}? Devolvo logo." Você lembra que ele já ${fr.affinity > 60 ? 'te ajudou antes' : 'demorou para pagar uma vez'}.`,
        options: [{ label: `Emprestar ${brl(v)}`, action: 'saga:emp:sim', hint: 'Ele pode devolver... ou esquecer' }, { label: 'Dizer que está apertado', action: 'saga:emp:nao' }],
        data: { personId: fr.id, amount: v },
      });
    },
  },
  {
    id: 'amigo-convite', weight: 4, cooldown: 18, when: (s) => friendsOf(s).length > 0,
    run: (s) => {
      const fr = R(s).pick(friendsOf(s));
      const what = R(s).pick(['o aniversário dele', 'a pelada de domingo', 'o churrasco da laje', 'ver o jogo na casa dele']);
      pushEvent(s, {
        title: `${shortName(fr)} te chamou 🤝`, emoji: '🤝',
        body: `"Vai ter ${what}, na semana que vem. Conto com você?" Se prometer, ele vai esperar.`,
        options: [{ label: 'Prometer que vou', action: 'saga:pro:sim', hint: 'Promessa feita volta a cobrar' }, { label: 'Não prometo nada', action: 'saga:pro:nao' }],
        data: { personId: fr.id, what },
      });
    },
  },
  {
    id: 'amigo-sumido', weight: 5, cooldown: 25, when: (s) => friendsOf(s).some((p) => s.now - p.lastContact > 35 * DAY && p.affinity > 25),
    run: (s) => {
      const fr = R(s).pick(friendsOf(s).filter((p) => s.now - p.lastContact > 35 * DAY && p.affinity > 25));
      pushEvent(s, {
        title: `Faz tempo que você não fala com ${shortName(fr)} 📵`, emoji: '📵',
        body: `Já são mais de ${Math.floor((s.now - fr.lastContact) / DAY)} dias sem contato. A amizade está esfriando.`,
        options: [{ label: 'Ligar agora', action: 'saga:sum:ligar', hint: 'Reaproxima' }, { label: 'Deixar para depois', action: 'saga:sum:depois', hint: 'Em ~25 dias ela pode esfriar de vez' }],
        data: { personId: fr.id },
      });
    },
  },
  {
    id: 'amigo-negocio', weight: 2, cooldown: 45, when: (s) => friendsOf(s).length > 0 && s.finance.balance > 1200,
    run: (s) => {
      const fr = R(s).pick(friendsOf(s));
      const what = R(s).pick(['uma barraca de lanche no estádio', 'revender camisas de time', 'um food truck de espetinho', 'um canal de futebol']);
      pushEvent(s, {
        title: `Negócio com ${shortName(fr)} 📈`, emoji: '📈',
        body: `Ele quer abrir ${what} e pede R$ 400 de sócio. "Dobra o dinheiro em um mês!"`,
        options: [{ label: 'Entrar com R$ 400', action: 'saga:neg:sim', hint: 'Risco real de perder' }, { label: 'Passo', action: 'saga:neg:nao' }],
        data: { personId: fr.id, amount: 400 },
      });
    },
  },
  {
    id: 'amigo-mudanca', weight: 3, cooldown: 40, when: (s) => friendsOf(s).length > 0,
    run: (s) => {
      const fr = R(s).pick(friendsOf(s));
      pushEvent(s, {
        title: `${shortName(fr)} está de mudança 📦`, emoji: '📦',
        body: 'Precisa de braço para carregar caixa e sofá. Em troca, promete "dever uma".',
        options: [{ label: 'Ajudar (3h)', action: 'saga:fav:ajudar', hint: 'Cansa, mas ele retribui depois' }, { label: 'Não posso', action: 'saga:fav:nao' }],
        data: { personId: fr.id },
      });
    },
  },
  {
    id: 'aposta-rival', weight: 3, cooldown: 21, when: (s) => !!nextHome(s) && (friendsOf(s).length > 0 || !!s.job),
    run: (s) => {
      const f = nextHome(s)!;
      const fr = friendsOf(s).length ? R(s).pick(friendsOf(s)) : undefined;
      const who = fr ? shortName(fr) : 'Um colega de trabalho';
      pushEvent(s, {
        title: `${who} te desafiou 🎲`, emoji: '🎲',
        body: `"Aposto R$ 50 que ${clubById(f.away).name} não perde para vocês em ${fmtDate(f.kickoff)}." Vale a zoeira por uma semana.`,
        options: [{ label: 'Aceitar (R$ 50)', action: 'saga:ap:sim', hint: 'Paga se não vencer' }, { label: 'Tô fora', action: 'saga:ap:nao' }],
        data: { personId: fr?.id ?? '', fixtureId: f.id },
      });
    },
  },
  {
    id: 'promessa-time', weight: 3, cooldown: 30, when: (s) => !!nextFixtureOf(s.league, my(s), s.now + DAY) && (mood(s).winless >= 2 || R(s).chance(0.25)),
    run: (s) => {
      const f = nextFixtureOf(s.league, my(s), s.now + DAY)!;
      pushEvent(s, {
        title: 'Fazer uma promessa? 🙏', emoji: '🙏',
        body: `O ${clubName(s)} anda sofrendo. Que tal prometer uma rodada de cerveja (R$ 120) para a galera se vencer o próximo jogo, ${fmtDate(f.kickoff)}?`,
        options: [{ label: 'Prometer a rodada', action: 'saga:pt:sim', hint: 'Só paga se o time ganhar' }, { label: 'Sem promessa', action: 'saga:pt:nao' }],
        data: { fixtureId: f.id },
      });
    },
  },
  {
    id: 'golpe-pix', weight: 2, cooldown: 40, when: (s) => s.finance.balance > 400,
    run: (s) => {
      pushEvent(s, {
        title: 'Mensagem suspeita no Pix 🚨', emoji: '🚨',
        body: '"Seu ingresso foi cancelado! Confirme o pagamento de R$ 180 neste link para garantir a vaga." Parece o site do clube, mas algo está estranho.',
        options: [{ label: 'Clicar e pagar', action: 'saga:golpe:clicar', hint: 'Pode ser golpe' }, { label: 'Ignorar', action: 'saga:golpe:ignorar' }, { label: 'Denunciar o golpe', action: 'saga:golpe:denunciar' }],
      });
    },
  },
  {
    id: 'colega-resenha', weight: 5, cooldown: 12, when: (s) => !!s.job && (mood(s).wins >= 3 || mood(s).losses >= 2),
    run: (s) => {
      const win = mood(s).wins >= 3;
      pushEvent(s, {
        title: win ? 'Escritório de bandeira branca 🎉' : 'Zoação no escritório 😅', emoji: win ? '🎉' : '😅',
        body: win ? `O ${clubName(s)} embalou e os colegas até pagaram o café da manhã para você.` : `O ${clubName(s)} perdeu de novo e a turma do trabalho não perdoa nem no café.`,
        options: win
          ? [{ label: 'Tirar onda', action: 'saga:res:onda' }, { label: 'Ser humilde', action: 'saga:res:humilde' }]
          : [{ label: 'Revidar na zoeira', action: 'saga:res:revidar' }, { label: 'Respirar fundo', action: 'saga:res:calma' }],
        data: { win: win ? 1 : 0 },
      });
    },
  },
  {
    id: 'tio-historia', weight: 3, cooldown: 35, when: (s) => s.people.some((p) => ['tio', 'avo', 'pai'].includes(p.role)),
    run: (s) => {
      const p = R(s).pick(s.people.filter((x) => ['tio', 'avo', 'pai'].includes(x.role)));
      const y = R(s).pick([1977, 1990, 1998, 2000, 2012]);
      pushEvent(s, {
        title: `${shortName(p)} quer contar uma história 📻`, emoji: '📻',
        body: `"Eu estava no estádio em ${y}, quando o ${clubName(s)}..." Ele já contou, mas cada vez muda um detalhe.`,
        options: [{ label: 'Sentar e ouvir (2h)', action: 'saga:tio:ouvir' }, { label: 'Hoje não dá', action: 'saga:tio:nao' }],
        data: { personId: p.id, year: y },
      });
    },
  },
  {
    id: 'vaquinha-colega', weight: 3, cooldown: 20, when: (s) => !!s.job,
    run: (s) => {
      pushEvent(s, {
        title: 'Vaquinha no trabalho 🎁', emoji: '🎁',
        body: 'Estão juntando dinheiro para o presente de um colega que vai embora. R$ 30 por cabeça.',
        options: [{ label: 'Contribuir (R$ 30)', action: 'saga:vaq:sim' }, { label: 'Não participar', action: 'saga:vaq:nao' }],
      });
    },
  },
  {
    id: 'torcedor-turista', weight: 2, cooldown: 28, when: () => true,
    run: (s) => {
      pushEvent(s, {
        title: 'Torcedor perdido pediu ajuda 🧭', emoji: '🧭',
        body: 'Um turista com a camisa de outro clube não acha o caminho do estádio e está nervoso.',
        options: [{ label: 'Levar até lá', action: 'saga:tur:levar', hint: '1h, pode virar amizade' }, { label: 'Indicar no mapa', action: 'saga:tur:indicar' }],
      });
    },
  },
  {
    id: 'radio-ouvinte', weight: 2, cooldown: 30, when: () => true,
    run: (s) => {
      pushEvent(s, {
        title: 'A rádio abriu a linha 📞', emoji: '📞',
        body: `O programa esportivo quer a opinião de um torcedor do ${clubName(s)}. Você atende?`,
        options: [{ label: 'Entrar no ar', action: 'saga:radio:ar', hint: 'Pode brilhar ou passar vergonha' }, { label: 'Só ouvir', action: 'saga:radio:nao' }],
      });
    },
  },
  {
    id: 'cachorro-cachecol', weight: 2, cooldown: 35, when: () => true,
    run: (s) => {
      pushEvent(s, {
        title: 'Vira-lata de cachecol 🐶', emoji: '🐶',
        body: `Um cachorro de rua apareceu com um cachecol do ${clubName(s)} amarrado no pescoço e te seguiu até a porta.`,
        options: [{ label: 'Tirar uma foto', action: 'saga:dog:foto' }, { label: 'Dar água e seguir', action: 'saga:dog:agua' }],
      });
    },
  },
  {
    id: 'vizinho-rival', weight: 2, cooldown: 28, when: (s) => s.housingId !== 'pais',
    run: (s) => {
      pushEvent(s, {
        title: 'O vizinho torce pro rival 🏠', emoji: '🏠',
        body: 'Ele pendurou a bandeira do rival na janela, de frente para a sua. Hoje deixou um bilhete: "Boa sorte no clássico."',
        options: [{ label: 'Responder com bom humor', action: 'saga:viz:humor' }, { label: 'Pendurar a sua também', action: 'saga:viz:bandeira' }, { label: 'Ignorar', action: 'ok' }],
      });
    },
  },
];

export function rollStoryEvent(s: GameState): boolean {
  const g = ensureSaga(s);
  const pool = STORY_EVENTS.filter((e) => s.now - (g.last[e.id] ?? -1e15) >= e.cooldown * DAY && e.when(s));
  if (!pool.length) return false;
  const r = R(s);
  let x = r.next() * pool.reduce((a, e) => a + e.weight, 0);
  for (const e of pool) {
    x -= e.weight;
    if (x <= 0) {
      const before = s.pendingEvents.length;
      e.run(s);
      if (s.pendingEvents.length > before) { g.last[e.id] = s.now; g.stats.events++; return true; }
      return false;
    }
  }
  return false;
}

/** Cooldown também para os eventos antigos (events.ts): não repete antes de `days` dias. */
export function baseCooldownOk(s: GameState, id: string, days = 12) {
  return s.now - (ensureSaga(s).last['b:' + id] ?? -1e15) >= days * DAY;
}
export function markBase(s: GameState, id: string) { ensureSaga(s).last['b:' + id] = s.now; }

// ---------------- 2. surpresas raras ----------------

interface RareDef { id: string; emoji: string; when: (s: GameState) => boolean; run: (s: GameState) => void }

const RARES: RareDef[] = [
  {
    id: 'ex-jogador-bar', emoji: '🍺', when: () => true,
    run: (s) => pushEvent(s, {
      title: 'Ex-jogador do clube no bar! 🍺', emoji: '🍺',
      body: `Sentado no balcão está um ex-camisa 10 do ${clubName(s)}, tomando uma cerveja sozinho. Ninguém parece ter reparado.`,
      options: [{ label: 'Pagar uma cerveja e conversar', action: 'saga:rare:exjogador', hint: 'R$ 30' }, { label: 'Só pedir uma foto', action: 'saga:rare:exfoto' }, { label: 'Deixar em paz', action: 'ok' }],
    }),
  },
  {
    id: 'ingresso-mimo', emoji: '🎟️', when: (s) => !!nextHome(s),
    run: (s) => {
      const f = nextHome(s)!;
      pushEvent(s, {
        title: 'Você foi sorteado! 🎟️', emoji: '🎟️',
        body: `A loja do clube sorteou um ingresso entre os clientes do mês e deu seu nome: ${clubById(f.home).name} x ${clubById(f.away).name}, ${fmtDate(f.kickoff)}.`,
        options: [{ label: 'Pegar o ingresso', action: 'saga:rare:ingresso' }],
        data: { fixtureId: f.id },
      });
    },
  },
  {
    id: 'sorteio-radio', emoji: '📻', when: () => true,
    run: (s) => { const v = R(s).pick([500, 800, 1000]); earn(s, v, 'outros', 'Sorteio da rádio esportiva'); notify(s, 'Ganhou no rádio! 📻', `Seu telefone tocou: você ganhou ${brl(v)} no sorteio do programa esportivo.`, 'sucesso'); rareLog(s, '📻', `Sorteio da rádio: ${brl(v)}.`); },
  },
  {
    id: 'bau-camisa', emoji: '👕', when: () => true,
    run: (s) => pushEvent(s, {
      title: 'Camisa antiga no fundo do baú 👕', emoji: '👕',
      body: `Arrumando o armário você achou uma camisa antiga do ${clubName(s)}, de uma época que quase ninguém lembra. Ainda tem cheiro de estádio.`,
      options: [{ label: 'Guardar na estante', action: 'saga:rare:bau' }],
    }),
  },
  {
    id: 'mascote', emoji: '🦁', when: () => true,
    run: (s) => pushEvent(s, {
      title: 'O mascote te abraçou 🧸', emoji: '🧸',
      body: 'Na saída do mercado, o mascote do clube estava fazendo ação de rua e te escolheu para a foto.',
      options: [{ label: 'Posar para a foto', action: 'saga:rare:mascote' }],
    }),
  },
  {
    id: 'craque-aeroporto', emoji: '✈️', when: () => true,
    run: (s) => pushEvent(s, {
      title: 'Craque no aeroporto ✈️', emoji: '✈️',
      body: `Você cruzou com um dos principais jogadores do ${clubName(s)} esperando a bagagem. Ele sorriu para você.`,
      options: [{ label: 'Pedir autógrafo', action: 'saga:rare:craque' }, { label: 'Cumprimentar e seguir', action: 'saga:rare:craque2' }],
    }),
  },
];

function rareLog(s: GameState, emoji: string, text: string) {
  const g = ensureSaga(s);
  g.rareLog.unshift({ t: s.now, emoji, text });
  if (g.rareLog.length > 20) g.rareLog.length = 20;
  g.stats.rare++;
}

export const RARE_COUNT = RARES.length;

function rollRare(s: GameState) {
  const g = ensureSaga(s);
  if (s.now - g.rareLast < 25 * DAY || s.pendingEvents.length > 2) return;
  if (!R(s).chance(0.022)) return;
  const pool = RARES.filter((e) => e.when(s) && s.now - (g.last['r:' + e.id] ?? -1e15) > 120 * DAY);
  if (!pool.length) return;
  const e = R(s).pick(pool);
  g.rareLast = s.now;
  g.last['r:' + e.id] = s.now;
  e.run(s);
}

// ---------------- 3. consequências que voltam ----------------

function fireDue(s: GameState, d: Due) {
  const g = ensureSaga(s);
  const p = personOf(s, d.personId);
  switch (d.kind) {
    case 'emprestimo': {
      if (!p) return;
      const ok = R(s).chance(0.45 + p.affinity / 250);
      if (ok) {
        earn(s, d.amount ?? 0, 'outros', `${shortName(p)} devolveu o empréstimo`);
        rel(p, 3);
        g.stats.kept++;
        notify(s, 'Dinheiro de volta 💚', `${shortName(p)} devolveu os ${brl(d.amount ?? 0)} que você emprestou, ainda agradeceu.`, 'dinheiro');
        slog(s, '💚', `${shortName(p)} devolveu ${brl(d.amount ?? 0)}.`);
      } else {
        pushEvent(s, {
          title: `${shortName(p)} "esqueceu" de pagar 😬`, emoji: '😬',
          body: `Já faz um tempo que você emprestou ${brl(d.amount ?? 0)} e ele nem tocou no assunto. Ele postou foto num rolê caro ontem.`,
          options: [{ label: 'Cobrar com jeito', action: 'saga:cob:cobrar', hint: 'Pode pagar ou se ofender' }, { label: 'Deixar pra lá', action: 'saga:cob:deixar', hint: 'Perde o dinheiro, mantém a paz' }],
          data: { personId: p.id, amount: d.amount ?? 0 },
        });
      }
      return;
    }
    case 'promessa': {
      if (!p) return;
      pushEvent(s, {
        title: `Hoje é o dia: ${shortName(p)} está esperando 🤞`, emoji: '🤞',
        body: `Você prometeu ir (${d.text}). Ele confirmou com a galera que você ia.`,
        options: [{ label: 'Cumprir a promessa (3h, R$ 40)', action: 'saga:prof:ir' }, { label: 'Furar, inventar desculpa', action: 'saga:prof:furar', hint: 'A amizade sente' }],
        data: { personId: p.id },
      });
      return;
    }
    case 'promessa-time':
    case 'aposta': {
      const f = s.league.fixtures.find((x) => x.id === d.fixtureId);
      if (!f) return;
      if (!f.played) {
        if ((d.retry ?? 0) < 2) schedule(s, { ...d, at: s.now + 2 * DAY, retry: (d.retry ?? 0) + 1 });
        return;
      }
      const res = resultOf(f, my(s));
      if (d.kind === 'promessa-time') {
        if (res === 'V') {
          charge(s, 120, 'lazer', 'Rodada prometida para a galera');
          s.needs.happiness = clamp(s.needs.happiness + 6);
          g.stats.kept++;
          notify(s, 'Promessa cumprida 🍻', `O ${clubName(s)} ganhou e você pagou a rodada de ${brl(120)} para a galera. Valeu cada gole.`, 'sucesso');
          slog(s, '🍻', 'Pagou a rodada prometida depois da vitória.');
        } else notify(s, 'Sem rodada dessa vez', `O resultado não foi de vitória, então a promessa não vale. Fica a dica: promessa só depois de uma boa fase.`, 'info');
      } else {
        if (res === 'V') {
          if (p) rel(p, 2);
          earn(s, 100, 'outros', 'Aposta ganha na zoeira');
          s.needs.happiness = clamp(s.needs.happiness + 5);
          notify(s, 'Ganhou a aposta 😎', `O ${clubName(s)} venceu: você recebeu R$ 100 e o direito de zoar a semana inteira.`, 'sucesso');
        } else {
          charge(s, 50, 'lazer', 'Aposta perdida na zoeira');
          s.needs.stress = clamp(s.needs.stress + 3);
          notify(s, 'Perdeu a aposta 😬', `O resultado não ajudou. Pagou R$ 50 e vai ouvir zoeira.`, 'alerta');
        }
      }
      return;
    }
    case 'esfria': {
      if (!p) return;
      if (p.lastContact > d.at - 25 * DAY) return; // você falou com ele: tudo bem
      p.affinity = clamp(p.affinity - 18);
      ensureSaga(s).stats.broken++;
      notify(s, 'A amizade esfriou 🧊', `${shortName(p)} percebeu que você sumiu. A relação perdeu força. Uma mensagem hoje ainda ajuda.`, 'social');
      slog(s, '🧊', `A amizade com ${shortName(p)} esfriou.`);
      return;
    }
    case 'negocio': {
      const ok = R(s).chance(0.45);
      if (ok) {
        const v = Math.round((d.amount ?? 0) * 1.6);
        earn(s, v, 'outros', 'Retorno do negócio com amigo');
        notify(s, 'O negócio deu certo 📈', `Seu sócio ${p ? shortName(p) : ''} acertou: você recebeu ${brl(v)}.`, 'dinheiro');
        slog(s, '📈', `Negócio com amigo rendeu ${brl(v)}.`);
      } else {
        s.needs.stress = clamp(s.needs.stress + 5);
        rel(p, -4);
        notify(s, 'O negócio naufragou 📉', `Não vendeu o suficiente. Os ${brl(d.amount ?? 0)} foram embora. Ficou a lição.`, 'perigo');
        slog(s, '📉', `Perdeu ${brl(d.amount ?? 0)} num negócio com amigo.`);
      }
      return;
    }
    case 'estorno': {
      if (R(s).chance(0.45)) {
        earn(s, d.amount ?? 0, 'outros', 'Estorno do golpe (contestação no banco)');
        notify(s, 'Banco devolveu 🙌', `A contestação deu certo: ${brl(d.amount ?? 0)} estornados.`, 'sucesso');
      } else notify(s, 'Contestação negada', 'O banco não conseguiu recuperar o valor do golpe.', 'alerta');
      return;
    }
    case 'favor': {
      if (!p) return;
      rel(p, 2);
      const f = nextHome(s);
      if (f && R(s).chance(0.5)) {
        s.tickets.push({ id: uid(s, 'tk'), fixtureId: f.id, sector: 'arquibancada', qty: 1, companions: [], price: 0, boughtAt: s.now, urbanMode: 'onibus-urbano', status: 'valido', gift: true });
        notify(s, `${shortName(p)} retribuiu 🎟️`, `Ele conseguiu um ingresso para ${clubById(f.home).name} x ${clubById(f.away).name}. "Eu disse que devia uma."`, 'sucesso');
      } else {
        earn(s, 150, 'outros', `Agradecimento de ${shortName(p)}`);
        notify(s, `${shortName(p)} retribuiu 💚`, 'Ele mandou R$ 150 no Pix: "pela mudança, você é gigante".', 'dinheiro');
      }
      g.stats.kept++;
      slog(s, '💚', `${shortName(p)} retribuiu a ajuda da mudança.`);
    }
  }
}

// ---------------- 4. temporadas com enredo ----------------

export const PLOTS: Record<PlotId, { name: string; emoji: string; blurb: string; expected: number }> = {
  titulo: { name: 'Ano do título', emoji: '🏆', blurb: 'O elenco é forte e a torcida sonha alto. O ano é de brigar lá em cima.', expected: 4 },
  meio: { name: 'Ano de reconstrução', emoji: '🔧', blurb: 'Time no meio da tabela, em busca de identidade. Paciência e fé.', expected: 10 },
  rebaixamento: { name: 'Fuga do Z4', emoji: '🧯', blurb: 'O elenco é curto e o calendário é duro. Cada ponto vale vida.', expected: 15 },
  acesso: { name: 'Rumo ao acesso', emoji: '🪜', blurb: 'Fora da elite, o objetivo é um só: subir.', expected: 4 },
  idolo: { name: 'O garoto da base', emoji: '🌟', blurb: 'Um menino de 18 anos subiu pro profissional. A torcida já pergunta se ele é o novo ídolo.', expected: 10 },
};

const CH_TITLES = ['Pré-temporada', 'Primeiras rodadas', 'Virada de turno', 'Reta final'];

/** Texto por enredo e capítulo: [bom, ruim]. {c} clube, {h} garoto, {pos} posição. */
const CH_TEXT: Record<PlotId, [string, string][]> = {
  titulo: [
    ['Reforços chegaram e a torcida lotou a apresentação. {c} é apontado como favorito e a pressão já começa.', 'A pré-temporada teve lesões e amistosos fracos. O sonho do título parece mais distante do que o discurso.'],
    ['Nas primeiras rodadas {c} embalou: {pos}º lugar e ares de campeão no ar.', 'Começo trôpego: {pos}º lugar e muita desconfiança. A arquibancada já cobra o técnico.'],
    ['Na virada de turno {c} segue no páreo, {pos}º, e todo jogo vira final.', 'Na virada de turno {c} perdeu o ritmo: {pos}º lugar. O título virou meta distante, a vaga em copa ainda é possível.'],
    ['Reta final: {c} está em {pos}º e o título depende dos últimos jogos. A cidade respira futebol.', 'Reta final sem brigar por título: {pos}º lugar. Resta honrar a camisa até o último apito.'],
  ],
  meio: [
    ['Nova comissão técnica e jovens promovidos. {c} promete um futebol mais corajoso.', 'Muita troca no elenco e pouca liga. {c} entra na temporada sem saber quem é.'],
    ['Começo animador: {pos}º. A torcida começa a acreditar que o ano pode surpreender.', 'Começo morno: {pos}º. Nada de grave, nada de bom.'],
    ['Na virada de turno, {pos}º lugar: o time achou o jeito e olha para cima.', 'Na virada de turno, {pos}º lugar. O fantasma da parte de baixo da tabela começa a rondar.'],
    ['Reta final em {pos}º: a reconstrução deu frutos e o clube já planeja o próximo ano.', 'Reta final em {pos}º: a reconstrução patinou. O clube precisa de decisões duras.'],
  ],
  rebaixamento: [
    ['Apesar do elenco curto, a diretoria acertou reforços de última hora. A meta é clara: não cair.', 'Elenco curto, dívida e dúvida. A pré-temporada termina com a torcida desconfiada.'],
    ['Surpresa: {pos}º lugar. {c} se afastou do Z4 logo cedo.', 'Início ruim: {pos}º lugar. O Z4 já aparece no retrovisor.'],
    ['Na virada de turno {c} está em {pos}º e respira aliviado. Falta consolidar.', 'Na virada de turno {c} está em {pos}º: a zona de rebaixamento está na porta.'],
    ['Reta final em {pos}º: a salvação está encaminhada, falta uma vitória ou outra.', 'Reta final em {pos}º: cada rodada é uma decisão. Todo mundo reza.'],
  ],
  acesso: [
    ['Time forte para a divisão: contratações pontuais e meta declarada, o acesso.', 'A divisão é dura e o elenco é modesto. Falar de acesso é arriscado, mas sonhar é de graça.'],
    ['Começo forte: {pos}º lugar e a torcida enchendo o estádio.', 'Começo difícil: {pos}º lugar e o G4 parece longe.'],
    ['Na virada de turno, {pos}º lugar: o acesso está ao alcance.', 'Na virada de turno, {pos}º lugar: o acesso virou missão para a segunda metade.'],
    ['Reta final em {pos}º: um passo do acesso. Ninguém dorme.', 'Reta final em {pos}º: só um milagre leva o time ao G4.'],
  ],
  idolo: [
    ['{h}, 18 anos, foi promovido da base com pompa. "É o novo camisa {n}", diz a torcida.', '{h} subiu da base sem muito alarde. Ainda precisa provar que pertence ao profissional.'],
    ['{h} estreou bem: o time está em {pos}º e o garoto virou assunto nas rodas de bar.', '{h} entrou nos minutos finais e ainda não deslanchou. Time em {pos}º.'],
    ['Na virada de turno {h} já é titular e a torcida canta seu nome. {c} está em {pos}º.', '{h} perdeu espaço na virada de turno. {c} em {pos}º e o técnico sofre pressão.'],
    ['Reta final: {h} virou ídolo do bairro e {c} está em {pos}º.', 'Reta final: {h} segue sendo promessa. {c} em {pos}º.'],
  ],
};

const CH_OPTS: [string, string, string][] = [
  ['Ir à apresentação / camisa nova (R$ 150)', 'Acompanhar de perto', 'Esperar a bola rolar'],
  ['Pagar a rodada pra galera (R$ 150)', 'Ver os jogos com fé', 'Manter a calma'],
  ['Comprar o ingresso do mês (R$ 150)', 'Apoiar mais que nunca', 'Respirar fundo'],
  ['Colocar a faixa na janela (R$ 150)', 'Viver cada jogo', 'Não pensar nisso'],
];

function myDivision(s: GameState): 'A' | 'B' | 'C' | 'D' {
  const d = divisionsOf(s.league);
  if (d.a.includes(my(s))) return 'A';
  if (d.b.includes(my(s))) return 'B';
  if (d.c?.includes(my(s))) return 'C';
  return 'D';
}

function myTable(s: GameState) {
  const div = myDivision(s);
  if (div === 'A') return standings(s.league, 'brasileirao');
  if (div === 'B') return standings(s.league, 'serie-b');
  return [];
}

function myPos(s: GameState): { pos: number; p: number; n: number } | null {
  const t = myTable(s);
  const i = t.findIndex((r) => r.clubId === my(s));
  return i < 0 ? null : { pos: i + 1, p: t[i].p, n: t.length };
}

export function pickPlot(s: GameState): PlotId {
  const div = myDivision(s);
  const rng = createRng(hashSeed(`saga-${s.league.season}`, s.rng));
  if (div !== 'A' && div !== 'B') return 'acesso';
  if (div === 'B') return 'acesso';
  const d = divisionsOf(s.league).a;
  const ranked = [...d].sort((a, b) => (s.league.strength[b] ?? 0) - (s.league.strength[a] ?? 0));
  const rank = ranked.indexOf(my(s)) + 1;
  if (rng.chance(0.28)) return 'idolo';
  if (rank <= 4) return 'titulo';
  if (rank >= d.length - 5) return 'rebaixamento';
  return 'meio';
}

function startSeason(s: GameState) {
  const g = ensureSaga(s);
  const plot = pickPlot(s);
  const sp: SeasonPlot = { year: s.league.season, plot, chapters: [], fervor: 0 };
  if (plot === 'idolo') {
    const rng = createRng(hashSeed(`hero-${s.league.season}`, s.rng));
    const sq = s.league.squads[my(s)];
    if (sq) {
      const used = new Set(sq.map((p) => p.number));
      let n = 40;
      while (used.has(n)) n++;
      const id = `hero-${s.league.season}`;
      const pl = makePlayer(rng, 'ATA', 73, n, id, true);
      pl.age = 18; pl.overall = clamp(pl.overall, 66, 74); pl.value = Math.max(pl.value, 6);
      sq.push(pl);
      sp.hero = { id, name: pl.name, number: n };
    } else sp.plot = 'meio';
  }
  g.season = sp;
  notify(s, `${PLOTS[sp.plot].emoji} Nova temporada: ${PLOTS[sp.plot].name}`, PLOTS[sp.plot].blurb + ' Acompanhe em Perfil › Vida › Enredo.', 'jogo');
  slog(s, PLOTS[sp.plot].emoji, `Temporada ${sp.year}: ${PLOTS[sp.plot].name}.`);
}

/** Progresso da temporada (0-1) pelo número de jogos na tabela; sem tabela, pela data. */
function progress(s: GameState): number {
  const mp = myPos(s);
  if (mp) return mp.p / Math.max(1, (mp.n - 1) * 2);
  const m = new Date(s.now).getUTCMonth();
  return clamp((m - 1) / 10, 0, 1) ;
}

const THRESH = [0.0, 0.2, 0.52, 0.8];

function seasonStep(s: GameState) {
  const g = ensureSaga(s);
  if (!g.season || g.season.year !== s.league.season) {
    if (g.season && !g.season.done) closeLoose(s);
    startSeason(s);
  }
  const sp = g.season!;
  if (sp.done || s.now - (g.born ?? s.now) < 4 * DAY) return;
  const n = sp.chapters.length;
  if (n >= 4) return;
  const prog = progress(s);
  // capítulo 1 sai assim que a temporada começa e o clube tem tabela
  if (prog < THRESH[n] + (n === 0 ? 0 : 0.0001)) return;
  if (n === 0 && !(myPos(s) || prog >= 0)) return;
  const mp = myPos(s);
  const pos = mp?.pos ?? PLOTS[sp.plot].expected;
  const good = n === 0 ? R(s).chance(0.6) : pos <= PLOTS[sp.plot].expected + (sp.plot === 'rebaixamento' ? 0 : 1);
  const raw = CH_TEXT[sp.plot][n][good ? 0 : 1];
  const text = raw.replace('{c}', clubName(s)).replace('{pos}', String(pos)).replace(/\{h\}/g, sp.hero?.name ?? 'O garoto').replace('{n}', String(sp.hero?.number ?? 10));
  const title = sp.plot === 'idolo' && n === 0 ? 'A estreia' : CH_TITLES[n];
  const ch: Chapter = { n: n + 1, t: s.now, title, text, emoji: good ? '🟢' : '🔴', mood: good ? 'bom' : 'ruim' };
  sp.chapters.push(ch);
  slog(s, ch.emoji, `${title}: ${text.slice(0, 60)}…`);
  const o = CH_OPTS[n];
  pushEvent(s, {
    title: `${PLOTS[sp.plot].emoji} Capítulo ${n + 1}: ${title}`, emoji: PLOTS[sp.plot].emoji,
    body: text + ' Como você vive este capítulo?',
    options: [{ label: o[0], action: 'saga:cap:gasto' }, { label: o[1], action: 'saga:cap:fe' }, { label: o[2], action: 'saga:cap:calma' }],
    data: { n: n + 1 },
  });
}

/** Temporada anterior sem desfecho (save velho ou virada pulada): arquiva sem memória. */
function closeLoose(s: GameState) {
  const g = ensureSaga(s);
  const sp = g.season;
  if (!sp) return;
  g.past.unshift({ year: sp.year, plot: sp.plot, title: PLOTS[sp.plot].name, outcome: 'Temporada encerrada.', fervor: sp.fervor });
  sp.done = true;
}

export function sagaOnSeasonEnd(s: GameState, info: { season: number; pos: number; champion: boolean; promoted: boolean; relegated: boolean; division: 'A' | 'B' | 'C' | 'D' }) {
  const g = ensureSaga(s);
  const sp = g.season;
  if (!sp || sp.done || sp.year !== info.season) return;
  const hero = sp.hero ? s.league.squads[my(s)]?.find((p) => p.id === sp.hero!.id) : undefined;
  let outcome: string;
  if (info.champion) outcome = `Campeão! ${PLOTS[sp.plot].name} terminou com a taça na mão.`;
  else if (info.relegated) outcome = `O ano acabou em queda: ${info.pos}º lugar e rebaixamento.`;
  else if (info.promoted) outcome = `Acesso conquistado! ${info.pos}º lugar e a volta à elite.`;
  else if (sp.plot === 'rebaixamento') outcome = `Missão cumprida: ${info.pos}º lugar e permanência garantida.`;
  else outcome = `Terminou em ${info.pos}º lugar.`;
  if (hero) outcome += ` ${sp.hero!.name} fez ${hero.goals} gols na temporada.`;
  const closing = sp.fervor >= 6 ? 'Você viveu cada capítulo de perto.' : sp.fervor >= 3 ? 'Você acompanhou com carinho.' : 'Você manteve distância, mas o clube segue no peito.';
  sp.chapters.push({ n: 5, t: s.now, title: 'Desfecho', text: `${outcome} ${closing}`, emoji: info.champion || info.promoted ? '🏆' : info.relegated ? '💔' : '📖', mood: info.relegated ? 'ruim' : 'bom' });
  sp.done = true;
  g.past.unshift({ year: sp.year, plot: sp.plot, title: PLOTS[sp.plot].name, outcome, fervor: sp.fervor });
  if (g.past.length > 15) g.past.length = 15;
  s.needs.happiness = clamp(s.needs.happiness + (info.relegated ? -4 : 6));
  slog(s, '📖', `Desfecho ${sp.year}: ${outcome}`);
  recordMemory(s, {
    key: `saga-${sp.year}`, category: 'temporada', title: `${PLOTS[sp.plot].name} (${sp.year})`, desc: `${outcome} ${closing}`, place: clubName(s), art: PLOTS[sp.plot].emoji, hue: clubHue(s),
    details: [{ label: 'Enredo', value: PLOTS[sp.plot].name }, { label: 'Capítulos vividos', value: String(sp.chapters.length) }, { label: 'Fervor', value: String(sp.fervor) }],
  });
}

// ---------------- diário ----------------

export function sagaDaily(s: GameState) {
  const g = ensureSaga(s);
  const due = g.queue.filter((d) => d.at <= s.now);
  if (due.length) {
    g.queue = g.queue.filter((d) => d.at > s.now);
    for (const d of due) fireDue(s, d);
  }
  seasonStep(s);
  rollRare(s);
}

// ---------------- resolução das escolhas ----------------

export function resolveSagaEvent(s: GameState, action: string, data: Record<string, string | number> | undefined, start: (kind: string, label: string, minutes: number) => void): string | null {
  if (!action.startsWith('saga:')) return null;
  const g = ensureSaga(s);
  const p = personOf(s, data?.personId);
  const r = R(s);
  const amount = Number(data?.amount ?? 0);
  switch (action) {
    case 'saga:emp:sim': {
      const res = charge(s, amount, 'outros', `Empréstimo para ${p ? shortName(p) : 'amigo'}`);
      if (!res.ok) return res.error!;
      rel(p, 6);
      schedule(s, { kind: 'emprestimo', at: startOfDay(s.now) + r.int(15, 40) * DAY + 10 * HOUR, text: 'Empréstimo', personId: p?.id, amount });
      rememberChoice(s, p?.id, '💸', `emprestou ${brl(amount)} sem fazer perguntas`, 'bom');
      return `Você emprestou ${brl(amount)}. Ele jurou devolver em breve. Fique de olho.`;
    }
    case 'saga:emp:nao': rel(p, -4); return 'Ele fingiu que entendeu, mas ficou chateado.';
    case 'saga:cob:cobrar':
      if (r.chance(0.6)) { earn(s, amount, 'outros', 'Devolução cobrada'); rel(p, -2); g.stats.kept++; return 'Ele ficou sem graça e pagou na hora.'; }
      rel(p, -8); g.stats.broken++; s.needs.stress = clamp(s.needs.stress + 4);
      return 'A cobrança virou discussão. Ele disse que pagaria e não pagou.';
    case 'saga:cob:deixar': rel(p, 3); g.stats.broken++; s.needs.happiness = clamp(s.needs.happiness + 2); return 'Você deixou pra lá. Perdeu o dinheiro, mas a amizade ficou inteira.';
    case 'saga:pro:sim':
      rel(p, 3);
      schedule(s, { kind: 'promessa', at: startOfDay(s.now) + r.int(5, 9) * DAY + 17 * HOUR, text: String(data?.what ?? 'o convite'), personId: p?.id });
      return 'Combinado. Ele anotou e vai contar com você.';
    case 'saga:pro:nao': rel(p, -1); return 'Sem compromisso. Ele entendeu.';
    case 'saga:prof:ir': {
      const res = charge(s, 40, 'lazer', 'Rolê prometido');
      if (!res.ok) return res.error!;
      rel(p, 10); if (p) p.lastContact = s.now;
      g.stats.kept++; s.needs.happiness = clamp(s.needs.happiness + 8); s.needs.stress = clamp(s.needs.stress - 6);
      start('social', 'Rolê com amigo', 180);
      rememberChoice(s, p?.id, '🤞', 'cumpriu a palavra e apareceu no rolê', 'bom');
      slog(s, '🤞', `Cumpriu a promessa feita a ${p ? shortName(p) : 'um amigo'}.`);
      return 'Palavra dada, palavra cumprida. Ele nunca vai esquecer.';
    }
    case 'saga:prof:furar':
      rel(p, -12); g.stats.broken++; s.needs.happiness = clamp(s.needs.happiness - 3);
      rememberChoice(s, p?.id, '🤥', 'prometeu e não apareceu', 'ruim');
      slog(s, '🤥', `Furou a promessa feita a ${p ? shortName(p) : 'um amigo'}.`);
      return 'Ele fingiu acreditar na desculpa. Mas não esqueceu.';
    case 'saga:sum:ligar': rel(p, 8); if (p) p.lastContact = s.now; s.needs.happiness = clamp(s.needs.happiness + 3); return 'Vocês riram por uma hora. A amizade respirou.';
    case 'saga:sum:depois':
      schedule(s, { kind: 'esfria', at: s.now + 25 * DAY, text: 'Esfriar', personId: p?.id });
      return 'Você prometeu a si mesmo ligar em breve.';
    case 'saga:neg:sim': {
      const res = charge(s, amount, 'outros', 'Entrada em negócio com amigo');
      if (!res.ok) return res.error!;
      schedule(s, { kind: 'negocio', at: startOfDay(s.now) + 30 * DAY + 12 * HOUR, text: 'Negócio', personId: p?.id, amount });
      return 'Dinheiro na mesa. O resultado sai em cerca de um mês.';
    }
    case 'saga:neg:nao': rel(p, -1); return 'Ele respeitou, mas ficou com a pulga atrás da orelha.';
    case 'saga:fav:ajudar':
      rel(p, 7); if (p) p.lastContact = s.now; s.needs.energy = clamp(s.needs.energy - 15);
      schedule(s, { kind: 'favor', at: startOfDay(s.now) + r.int(20, 45) * DAY + 15 * HOUR, text: 'Favor', personId: p?.id });
      start('social', 'Ajudando na mudança', 180);
      rememberChoice(s, p?.id, '📦', 'carregou sofá na mudança', 'bom');
      return 'Sofá no terceiro andar, sem elevador. Ele jurou que vai retribuir.';
    case 'saga:fav:nao': rel(p, -2); return 'Ele achou outra pessoa para ajudar.';
    case 'saga:ap:sim': {
      const f = String(data?.fixtureId ?? '');
      const fx = s.league.fixtures.find((x) => x.id === f);
      if (!fx) return 'A aposta caiu.';
      schedule(s, { kind: 'aposta', at: fx.kickoff + 6 * HOUR, text: 'Aposta', personId: p?.id, fixtureId: f });
      return 'Aposta fechada. Agora é torcer.';
    }
    case 'saga:ap:nao': return 'Sem aposta. Mais seguro.';
    case 'saga:pt:sim': {
      const f = s.league.fixtures.find((x) => x.id === String(data?.fixtureId));
      if (!f) return 'Sem jogo marcado.';
      schedule(s, { kind: 'promessa-time', at: f.kickoff + 6 * HOUR, text: 'Promessa', fixtureId: f.id });
      s.fan.passion = clamp(s.fan.passion + 2);
      return 'Promessa feita. Agora o time tem que fazer a parte dele.';
    }
    case 'saga:pt:nao': return 'Sem promessa, sem pressão.';
    case 'saga:golpe:clicar': {
      const v = r.pick([180, 240, 320]);
      charge(s, v, 'outros', 'Golpe do falso ingresso');
      s.needs.stress = clamp(s.needs.stress + 8);
      schedule(s, { kind: 'estorno', at: s.now + 6 * DAY, text: 'Contestação', amount: v });
      return `Era golpe. Você perdeu ${brl(v)} e abriu uma contestação no banco.`;
    }
    case 'saga:golpe:ignorar': return 'Ignorou. Boa.';
    case 'saga:golpe:denunciar': s.needs.stress = clamp(s.needs.stress - 3); s.fan.reputation = clamp(s.fan.reputation + 1); return 'Denunciado. Pode ter poupado alguém do prejuízo.';
    case 'saga:res:onda': s.needs.happiness = clamp(s.needs.happiness + 6); s.fan.reputation = clamp(s.fan.reputation + 1); return 'Você bateu no peito. O dia no trabalho foi ótimo.';
    case 'saga:res:humilde': s.needs.happiness = clamp(s.needs.happiness + 3); return 'Você agradeceu e disse que tem que ganhar de novo. Respeito.';
    case 'saga:res:revidar': if (r.chance(0.5)) { s.needs.happiness = clamp(s.needs.happiness + 4); return 'Você revidou com classe e a turma riu junto.'; } s.needs.stress = clamp(s.needs.stress + 6); return 'A resposta não colou. O café foi longo.';
    case 'saga:res:calma': s.needs.stress = clamp(s.needs.stress - 3); return 'Você sorriu e foi trabalhar. Amanhã o time joga de novo.';
    case 'saga:tio:ouvir': rel(p, 8); if (p) p.lastContact = s.now; s.needs.happiness = clamp(s.needs.happiness + 7); s.fan.passion = clamp(s.fan.passion + 2); start('social', 'Ouvindo história da família', 120); return `A história de ${data?.year ?? 'antigamente'} cresceu um pouco. Você nem se importou.`;
    case 'saga:tio:nao': rel(p, -2); return 'Ele guardou a história para a próxima.';
    case 'saga:vaq:sim': { const res = charge(s, 30, 'outros', 'Vaquinha do trabalho'); if (!res.ok) return res.error!; s.needs.happiness = clamp(s.needs.happiness + 2); return 'Você entrou na vaquinha. O pessoal notou.'; }
    case 'saga:vaq:nao': return 'Você ficou de fora, sem constrangimento.';
    case 'saga:tur:levar': s.fan.reputation = clamp(s.fan.reputation + 3); s.needs.happiness = clamp(s.needs.happiness + 4); start('social', 'Levando torcedor ao estádio', 60); return 'Ele agradeceu em três idiomas e postou foto com você.';
    case 'saga:tur:indicar': s.fan.reputation = clamp(s.fan.reputation + 1); return 'Ele chegou. Um pouco de ajuda já ajuda.';
    case 'saga:radio:ar':
      if (r.chance(0.6)) { s.fan.reputation = clamp(s.fan.reputation + 4); s.needs.happiness = clamp(s.needs.happiness + 6); return 'Você mandou bem e o locutor elogiou. Mensagens chegaram.'; }
      s.fan.reputation = clamp(s.fan.reputation - 1); s.needs.stress = clamp(s.needs.stress + 3); return 'Você gaguejou no ar. A zoeira dura uma semana.';
    case 'saga:radio:nao': return 'Você só ouviu, tranquilo.';
    case 'saga:dog:foto': ensurePhone(s); addMoment(s, 'selfie', 'Vira-lata de cachecol', 'Rua', '🐶', clubHue(s), 3); s.needs.happiness = clamp(s.needs.happiness + 6); return 'Foto perfeita! Está na galeria do celular.';
    case 'saga:dog:agua': s.needs.happiness = clamp(s.needs.happiness + 4); return 'Ele bebeu a água e foi embora abanando o rabo.';
    case 'saga:viz:humor': s.needs.stress = clamp(s.needs.stress - 3); return 'Você respondeu com um desenho no bilhete. O vizinho riu.';
    case 'saga:viz:bandeira': s.fan.passion = clamp(s.fan.passion + 2); s.needs.happiness = clamp(s.needs.happiness + 3); return 'As duas bandeiras balançam frente a frente. Guerra fria de janela.';
    case 'saga:cap:gasto': {
      const res = charge(s, 150, 'futebol', 'Capítulo da temporada');
      if (!res.ok) return res.error!;
      s.fan.passion = clamp(s.fan.passion + 2); s.fan.reputation = clamp(s.fan.reputation + 2);
      return capDone(s, data, 3, 'Valeu o investimento. A torcida percebeu.');
    }
    case 'saga:cap:fe': s.fan.passion = clamp(s.fan.passion + 3); s.needs.happiness = clamp(s.needs.happiness + 3); return capDone(s, data, 2, 'Você viveu o capítulo de perto.');
    case 'saga:cap:calma': s.needs.stress = clamp(s.needs.stress - 6); return capDone(s, data, 1, 'Você seguiu com a cabeça fria.');
    case 'saga:rare:exjogador': {
      const res = charge(s, 30, 'lazer', 'Cerveja com ex-jogador');
      if (!res.ok) return res.error!;
      s.needs.happiness = clamp(s.needs.happiness + 15); s.fan.passion = clamp(s.fan.passion + 4);
      s.inventory.push({ id: uid(s, 'i'), itemId: 'autografo', name: `Camisa autografada: ex-camisa 10 do ${clubName(s)}`, category: 'autografo', acquiredAt: s.now, note: 'Noite inesquecível no bar', displayed: true, value: 900 });
      recordMemory(s, { key: `rare-exjogador-${g.stats.rare}`, category: 'clube', title: 'Cerveja com um ídolo', desc: 'Um ex-camisa 10 contou histórias do vestiário e assinou sua camisa.', place: 'Bar', art: '🍺', hue: clubHue(s), details: [{ label: 'Raro', value: 'Surpresa' }] });
      rareLog(s, '🍺', 'Cerveja com ex-jogador do clube.');
      return 'Ele contou histórias que nunca saíram na imprensa e assinou sua camisa. Memória guardada.';
    }
    case 'saga:rare:exfoto': ensurePhone(s); addMoment(s, 'selfie', 'Foto com ex-jogador', 'Bar', '📸', clubHue(s), 3); s.needs.happiness = clamp(s.needs.happiness + 8); rareLog(s, '📸', 'Foto com ex-jogador.'); return 'Ele sorriu e posou. Foto na galeria.';
    case 'saga:rare:ingresso': {
      const f = s.league.fixtures.find((x) => x.id === String(data?.fixtureId));
      if (f) s.tickets.push({ id: uid(s, 'tk'), fixtureId: f.id, sector: 'arquibancada', qty: 1, companions: [], price: 0, boughtAt: s.now, urbanMode: 'onibus-urbano', status: 'valido', gift: true });
      rareLog(s, '🎟️', 'Ingresso sorteado.');
      return 'Ingresso guardado em Meu Time › Ingressos.';
    }
    case 'saga:rare:bau':
      s.inventory.push({ id: uid(s, 'i'), itemId: 'historico', name: `Camisa antiga do ${clubName(s)}`, category: 'camisa', acquiredAt: s.now, note: 'Achada no fundo do baú', displayed: true, value: 650 });
      s.needs.happiness = clamp(s.needs.happiness + 8); rareLog(s, '👕', 'Camisa antiga achada no baú.');
      return 'Guardada na estante. Vale mais pela história do que pelo preço.';
    case 'saga:rare:mascote': ensurePhone(s); addMoment(s, 'selfie', 'Abraço do mascote', 'Rua', '🧸', clubHue(s), 3); s.needs.happiness = clamp(s.needs.happiness + 8); s.fan.reputation = clamp(s.fan.reputation + 2); rareLog(s, '🧸', 'Abraço do mascote.'); return 'Foto na galeria. A criança em você aprovou.';
    case 'saga:rare:craque': ensurePhone(s); s.inventory.push({ id: uid(s, 'i'), itemId: 'autografo', name: `Autógrafo de craque do ${clubName(s)}`, category: 'autografo', acquiredAt: s.now, note: 'No aeroporto', displayed: true, value: 300 }); s.needs.happiness = clamp(s.needs.happiness + 10); rareLog(s, '✍️', 'Autógrafo no aeroporto.'); return 'Ele assinou o cartão de embarque. Você vai guardar para sempre.';
    case 'saga:rare:craque2': s.needs.happiness = clamp(s.needs.happiness + 4); rareLog(s, '🤝', 'Cumprimentou um craque.'); return 'Um aperto de mão e um sorriso. Suficiente.';
  }
  return '';
}

function capDone(s: GameState, data: Record<string, string | number> | undefined, fervor: number, msg: string) {
  const sp = ensureSaga(s).season;
  if (sp) {
    sp.fervor += fervor;
    const ch = sp.chapters.find((c) => c.n === Number(data?.n));
    if (ch) ch.choice = fervor === 3 ? 'gastou' : fervor === 2 ? 'fé' : 'calma';
  }
  return msg;
}

/** Resumo para a UI. */
export function sagaView(s: GameState) {
  const g = ensureSaga(s);
  const pend = [...g.queue].sort((a, b) => a.at - b.at);
  return { g, pend, season: g.season };
}

export const DUE_LABEL: Record<DueKind, { emoji: string; label: string }> = {
  emprestimo: { emoji: '💸', label: 'Empréstimo a receber' },
  promessa: { emoji: '🤞', label: 'Promessa a cumprir' },
  'promessa-time': { emoji: '🙏', label: 'Promessa ao time' },
  esfria: { emoji: '🧊', label: 'Amizade esfriando' },
  negocio: { emoji: '📈', label: 'Negócio com amigo' },
  estorno: { emoji: '🛡️', label: 'Contestação no banco' },
  favor: { emoji: '💚', label: 'Favor a ser retribuído' },
  aposta: { emoji: '🎲', label: 'Aposta no jogo' },
};
