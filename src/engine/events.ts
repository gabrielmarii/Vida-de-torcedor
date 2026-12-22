// Acontecimentos aleatórios com consequências. Eventos com escolha ficam em
// s.pendingEvents e são resolvidos por resolveEvent(action).

import { venueOf } from './world';
import { clubById } from '../data/clubs';
import { JOBS } from '../data/jobs';
import { charge, earn } from './finance';
import { nextFixtureOf } from './league';
import { DAY, HOUR, fmtDate, fmtDateTime } from './time';
import type { GameState, PendingEvent } from './types';
import { R, brl, clamp, notify, uid } from './util';
import { requestDayOff, shiftOn } from './work';
import { resolveWorkEvent } from './workFlex';
import { applyVisit, getSick } from './health';
import { meetPerson } from './social';
import { resolveBagEvent } from './voyage';
import { resolveHoldEvent } from './groupPay';
import { resolveRoadStopEvent } from './roadStopsRun';
import { resolveRideEvent, resolveStayEvent, resolveTourEvent } from './fanTrip';
import { resolveCaravanEvent } from './caravan';
import { resolveRoadEvent } from './caravanRoad';
import { resolveBotecoEvent } from './boteco';
import { resolveScalperEvent } from './scalper';
import { resolveLifeEvent } from './life';
import { resolveCareerEvent } from './careerPlay';
import { resolveCarEvent } from './carUse';
import { resolveMatchDayEvent } from './matchDay';
import { resolveFinalEvent } from './finalDay';
import { resolveClubMoodEvent } from './clubMood';
import { resolveFamilyEvent } from './fanFamily';
import { resolveCelebrateEvent } from './fanCelebrate';
import { resolveFriendEvent } from './friendsEvents';
import { resolveLifeUpEvent } from './lifeUp';
import { resolveArcEvent } from './arcs';
import { baseCooldownOk, markBase, resolveSagaEvent, rollStoryEvent } from './saga';

export function pushEvent(s: GameState, e: Omit<PendingEvent, 'id' | 't'>) {
  s.pendingEvents.push({ ...e, id: uid(s, 'ev'), t: s.now });
}

interface RandomEvent {
  id: string;
  weight: number;
  when: (s: GameState) => boolean;
  run: (s: GameState) => void;
}

const friends = (s: GameState) => s.people.filter((p) => p.role === 'amigo');

const EVENTS: RandomEvent[] = [
  {
    id: 'dinheiro-extra', weight: 6, when: () => true,
    run: (s) => {
      const v = R(s).pick([80, 150, 200, 350, 500, 800]);
      const why = R(s).pick(['um bico no fim de semana', 'a devolução do imposto de renda', 'a venda de coisas usadas', 'um bolão da firma']);
      earn(s, v, 'outros', `Dinheiro extra: ${why}`);
      notify(s, 'Dinheiro extra! 🤑', `Você recebeu ${brl(v)} com ${why}.`, 'dinheiro');
    },
  },
  {
    id: 'conta-inesperada', weight: 4, when: (s) => s.housingId !== 'pais',
    run: (s) => {
      const [what, v] = R(s).pick([['a geladeira quebrou', 650], ['o celular caiu e trincou a tela', 420], ['um dente doendo exigiu dentista', 380], ['o chuveiro queimou', 160]] as [string, number][]);
      const res = charge(s, v, 'outros', `Imprevisto: ${what}`);
      if (!res.ok) charge(s, v, 'outros', `Imprevisto: ${what}`, { type: 'credito', installments: 3 });
      s.needs.stress = clamp(s.needs.stress + 6);
      notify(s, 'Imprevisto 😬', `Que azar: ${what}. Custo: ${brl(v)}.`, 'alerta');
    },
  },
  {
    id: 'doente', weight: 3, when: (s) => s.needs.health < 80 || R(s).chance(0.3),
    run: (s) => {
      s.needs.health = clamp(s.needs.health - 20);
      s.needs.energy = clamp(s.needs.energy - 20);
      getSick(s, R(s).chance(0.55) ? 'resfriado' : 'gripe', { quiet: true }); // vira condição em Perfil › Saúde
      pushEvent(s, {
        title: 'Você ficou doente 🤒', emoji: '🤒',
        body: 'Acordou com febre e dor no corpo. O que fazer?',
        options: [
          { label: 'Ir ao médico (R$ 180)', action: 'doente:medico', hint: 'Recupera rápido, ocupa 3 horas' },
          { label: 'Ficar em casa repousando', action: 'doente:casa', hint: 'Grátis, mas perde o dia' },
          { label: 'Tomar remédio e seguir a vida', action: 'doente:seguir', hint: 'Risco de piorar' },
        ],
      });
    },
  },
  {
    id: 'oportunidade-emprego', weight: 3, when: () => true,
    run: (s) => {
      const r = R(s);
      const def = r.pick(JOBS);
      s.jobOffers.push({ id: uid(s, 'vaga'), defId: def.id, company: 'Indicação de um amigo', salary: Math.round(def.salary * 1.1 / 50) * 50, expires: s.now + 7 * DAY, status: 'aberta' });
      notify(s, 'Oportunidade de emprego', `Um amigo indicou você para a vaga de ${def.title}. Veja na aba Trabalho.`, 'trabalho');
    },
  },
  {
    id: 'ganha-ingresso', weight: 2, when: (s) => !!nextHomeGame(s),
    run: (s) => {
      const f = nextHomeGame(s)!;
      pushEvent(s, {
        title: 'Ingresso de presente! 🎟️', emoji: '🎟️',
        body: `Um colega não pode ir e te ofereceu um ingresso para ${clubById(f.home).name} x ${clubById(f.away).name} em ${fmtDateTime(f.kickoff)}.`,
        options: [{ label: 'Aceitar', action: 'ingresso:aceitar' }, { label: 'Recusar', action: 'ok' }],
        data: { fixtureId: f.id },
      });
    },
  },
  {
    id: 'amigo-viagem', weight: 2, when: (s) => friends(s).length > 0,
    run: (s) => {
      const r = R(s);
      const fr = r.pick(friends(s));
      const f = nextFixtureOf(s.league, s.character.clubId, s.now + 2 * DAY);
      if (!f || venueOf(f).cityId === s.character.homeCityId) return;
      pushEvent(s, {
        title: `${fr.name} chamou para viajar ✈️`, emoji: '🧳',
        body: `"Bora ver o jogo em ${clubById(f.home).name === clubById(s.character.clubId).name ? venueOf(f).stadium : venueOf(f).stadium}? ${fmtDate(f.kickoff)}!" Ele vai junto se você comprar passagem e ingresso.`,
        options: [{ label: 'Topar (planejar na aba Viagens)', action: 'amigo:topar' }, { label: 'Agora não dá', action: 'amigo:recusar' }],
        data: { personId: fr.id },
      });
    },
  },
  {
    id: 'churrasco', weight: 3, when: (s) => friends(s).length > 0,
    run: (s) => {
      const fr = R(s).pick(friends(s));
      pushEvent(s, {
        title: 'Convite para churrasco 🍖', emoji: '🍖',
        body: `${fr.name} está organizando um churrasco hoje à noite. Custa R$ 50 de rateio.`,
        options: [{ label: 'Ir (4h, R$ 50)', action: 'churrasco:ir' }, { label: 'Recusar', action: 'churrasco:nao' }],
        data: { personId: fr.id },
      });
    },
  },
  {
    id: 'rival', weight: 2, when: () => true,
    run: (s) => {
      pushEvent(s, {
        title: 'Torcedor rival no caminho 😤', emoji: '😤',
        body: 'Um torcedor rival começou a zoar seu time na padaria.',
        options: [{ label: 'Responder na zoeira', action: 'rival:zoar' }, { label: 'Fazer amizade', action: 'rival:amizade' }, { label: 'Ignorar', action: 'ok' }],
      });
    },
  },
  {
    id: 'pelada', weight: 3, when: () => true,
    run: (s) => {
      pushEvent(s, {
        title: 'Pelada com a galera ⚽', emoji: '⚽',
        body: 'O pessoal está fechando o time da pelada. Quer jogar?',
        options: [{ label: 'Jogar (2h, R$ 20)', action: 'pelada:jogar' }, { label: 'Passo', action: 'ok' }],
      });
    },
  },
  {
    id: 'familia-ajuda', weight: 1, when: (s) => s.people.some((p) => p.role === 'mae' || p.role === 'pai'),
    run: (s) => {
      pushEvent(s, {
        title: 'Família precisa de ajuda', emoji: '👪',
        body: 'Sua mãe precisa de R$ 300 para uma consulta. Você ajuda?',
        options: [{ label: 'Ajudar (R$ 300)', action: 'familia:ajudar' }, { label: 'Não posso agora', action: 'familia:negar' }],
      });
    },
  },
];

function nextHomeGame(s: GameState) {
  return s.league.fixtures
    .filter((f) => !f.played && f.home === s.character.clubId && f.kickoff > s.now + DAY && f.kickoff < s.now + 14 * DAY)
    .sort((a, b) => a.kickoff - b.kickoff)[0];
}

export function rollDailyEvent(s: GameState) {
  const r = R(s);
  if (!r.chance(0.34)) return;
  if (r.chance(0.5) && rollStoryEvent(s)) return;
  const pool = EVENTS.filter((e) => baseCooldownOk(s, e.id) && e.when(s));
  const total = pool.reduce((a, e) => a + e.weight, 0);
  let x = r.next() * total;
  for (const e of pool) {
    x -= e.weight;
    if (x <= 0) {
      markBase(s, e.id);
      e.run(s);
      return;
    }
  }
}

/** Resolve a escolha do jogador num evento pendente. Retorna mensagem. */
export function resolveEvent(s: GameState, eventId: string, action: string, startActivity: (kind: string, label: string, minutes: number) => void): string {
  const ev = s.pendingEvents.find((e) => e.id === eventId);
  if (!ev) return '';
  s.pendingEvents = s.pendingEvents.filter((e) => e.id !== eventId);
  const r = R(s);
  const person = ev.data?.personId ? s.people.find((p) => p.id === ev.data!.personId) : undefined;
  const bag = resolveBagEvent(s, action, ev.data, startActivity);
  if (bag !== null) return bag;
  const grp = resolveHoldEvent(s, action, ev.data);
  if (grp !== null) return grp;
  const stopRes = resolveRoadStopEvent(s, action, ev.data);
  if (stopRes !== null) return stopRes;
  const ftRes = resolveRideEvent(s, action) ?? resolveStayEvent(s, action, ev.data) ?? resolveTourEvent(s, action, ev.data);
  if (ftRes !== null) return ftRes;
  const carvRes = resolveCaravanEvent(s, action, ev.data) ?? resolveRoadEvent(s, action, ev.data);
  if (carvRes !== null) return carvRes;
  const scalRes = resolveScalperEvent(s, action, ev.data);
  if (scalRes !== null) return scalRes;
  const botRes = resolveBotecoEvent(s, action, ev.data);
  if (botRes !== null) return botRes;
  const lifeRes = resolveLifeEvent(s, action, ev.data, startActivity);
  if (lifeRes !== null) return lifeRes;
  const careerRes = resolveCareerEvent(s, action, ev.data);
  if (careerRes !== null) return careerRes;
  const carRes = resolveCarEvent(s, action, ev.data);
  if (carRes !== null) return carRes;
  const mdRes = resolveMatchDayEvent(s, action, ev.data, startActivity);
  if (mdRes !== null) return mdRes;
  const fdRes = resolveFinalEvent(s, action, ev.data, startActivity);
  if (fdRes !== null) return fdRes;
  const flRes = resolveFamilyEvent(s, action, ev.data, startActivity) ?? resolveCelebrateEvent(s, action, ev.data, startActivity);
  if (flRes !== null) return flRes;
  const cmRes = resolveClubMoodEvent(s, action, ev.data, startActivity);
  if (cmRes !== null) return cmRes;
  const wkRes = resolveWorkEvent(s, action, startActivity);
  if (wkRes !== null) return wkRes;
  const sgRes = resolveSagaEvent(s, action, ev.data, startActivity);
  if (sgRes !== null) return sgRes;
  const arcRes = resolveArcEvent(s, action, ev.data);
  if (arcRes !== null) return arcRes;
  const luRes = resolveLifeUpEvent(s, action);
  if (luRes !== null) return luRes;
  const frRes = resolveFriendEvent(s, action, ev.data);
  if (frRes !== null) return frRes;
  switch (action) {
    case 'doente:medico': {
      const res = charge(s, 180, 'saude', 'Consulta médica');
      if (!res.ok) return res.error!;
      s.needs.health = clamp(s.needs.health + 30);
      startActivity('medico', 'No médico', 180);
      return `O médico receitou repouso e remédio. ${applyVisit(s, 'clinico', 'particular')}`;
    }
    case 'doente:casa':
      s.needs.health = clamp(s.needs.health + 18);
      s.needs.energy = clamp(s.needs.energy + 20);
      startActivity('repouso', 'Repousando em casa', 10 * 60);
      return 'Você passou o dia de repouso. Se tinha trabalho, conta como falta.';
    case 'doente:seguir':
      if (r.chance(0.4)) {
        s.needs.health = clamp(s.needs.health - 15);
        return 'Piorou! Melhor procurar um médico logo.';
      }
      return 'Deu sorte, o remédio segurou.';
    case 'ingresso:aceitar': {
      const fid = String(ev.data!.fixtureId);
      s.tickets.push({ id: uid(s, 'tk'), fixtureId: fid, sector: 'arquibancada', qty: 1, companions: [], price: 0, boughtAt: s.now, urbanMode: 'onibus-urbano', status: 'valido', gift: true });
      return 'Ingresso guardado na aba Meu Time > Ingressos.';
    }
    case 'amigo:topar':
      if (person) person.affinity = clamp(person.affinity + 6);
      return 'Combinado! Compre o ingresso em Meu Time e a passagem em Viagens (inclua o amigo como acompanhante).';
    case 'amigo:recusar':
      if (person) person.affinity = clamp(person.affinity - 3);
      return 'Seu amigo ficou um pouco chateado.';
    case 'churrasco:ir': {
      const res = charge(s, 50, 'lazer', 'Rateio do churrasco');
      if (!res.ok) return res.error!;
      if (person) { person.affinity = clamp(person.affinity + 10); person.lastContact = s.now; }
      s.needs.happiness = clamp(s.needs.happiness + 10);
      s.needs.stress = clamp(s.needs.stress - 10);
      s.needs.satiety = clamp(s.needs.satiety + 50);
      if (r.chance(0.5)) meetPerson(s, 'churrasco');
      startActivity('social', 'Churrasco com amigos', 240);
      return 'Churrasco top! Resenha garantida.';
    }
    case 'churrasco:nao':
      if (person) person.affinity = clamp(person.affinity - 2);
      return 'Fica pra próxima.';
    case 'rival:zoar':
      if (r.chance(0.6)) { s.fan.reputation = clamp(s.fan.reputation + 2); s.needs.happiness = clamp(s.needs.happiness + 4); return 'Você venceu a resenha! +reputação.'; }
      s.needs.stress = clamp(s.needs.stress + 6);
      return 'Ele tinha mais argumentos... saiu irritado.';
    case 'rival:amizade': {
      const p = meetPerson(s, 'rival');
      return p ? `Vocês trocaram contato. ${p.name} agora está na sua lista social.` : 'Ficou só na conversa.';
    }
    case 'pelada:jogar': {
      const res = charge(s, 20, 'lazer', 'Pelada (aluguel da quadra)');
      if (!res.ok) return res.error!;
      s.needs.health = clamp(s.needs.health + 5);
      s.needs.stress = clamp(s.needs.stress - 10);
      s.needs.energy = clamp(s.needs.energy - 15);
      s.needs.happiness = clamp(s.needs.happiness + 6);
      startActivity('esporte', 'Jogando pelada', 120);
      return r.chance(0.3) ? 'Você fez um golaço! 🔥' : 'Boa pelada, cansativa mas divertida.';
    }
    case 'familia:ajudar': {
      const res = charge(s, 300, 'familia', 'Ajuda à família');
      if (!res.ok) return res.error!;
      s.people.filter((p) => p.role === 'mae' || p.role === 'pai').forEach((p) => (p.affinity = clamp(p.affinity + 10)));
      s.needs.happiness = clamp(s.needs.happiness + 5);
      return 'Sua família agradeceu muito.';
    }
    case 'familia:negar':
      s.people.filter((p) => p.role === 'mae' || p.role === 'pai').forEach((p) => (p.affinity = clamp(p.affinity - 5)));
      return 'Eles entenderam, mas ficaram tristes.';
    case 'conflito:trabalhar': {
      const t = s.tickets.find((x) => x.fixtureId === ev.data?.fixtureId && x.status === 'valido');
      if (t) {
        const refund = Math.round(t.price * 0.5);
        t.status = 'perdido';
        t.lostReason = 'Revendido para você trabalhar.';
        if (refund > 0) earn(s, refund, 'futebol', 'Revenda de ingresso (50%)');
        return `Você vai trabalhar e revendeu o ingresso por ${brl(refund)}.`;
      }
      return 'Você vai trabalhar normalmente e acompanhar pelo celular.';
    }
    case 'conflito:folga': {
      const day = Number(ev.data?.day);
      const res = requestDayOff(s, day);
      if (!res.ok) {
        pushEvent(s, { ...ev, title: 'Folga negada', body: `${res.msg} E agora?`, options: ev.options.filter((o) => o.action !== 'conflito:folga') });
      }
      return res.msg;
    }
    case 'conflito:faltar':
      s.counters['faltar-' + ev.data?.fixtureId] = 1;
      return 'Você decidiu faltar. Prepare-se para as consequências no trabalho.';
    default:
      return '';
  }
}

/** Avisa conflitos entre jogos (com ingresso) e expediente nos próximos 3 dias. */
export function checkMatchConflicts(s: GameState) {
  if (!s.job) return;
  for (const t of s.tickets) {
    if (t.status !== 'valido') continue;
    const f = s.league.fixtures.find((x) => x.id === t.fixtureId);
    if (!f || f.played || f.kickoff - s.now > 3 * DAY || f.kickoff < s.now) continue;
    const key = 'conflito-' + f.id;
    if (s.counters[key]) continue;
    const shift = shiftOn(s.job, f.kickoff) ?? shiftOn(s.job, f.kickoff - DAY);
    if (!shift) continue;
    // conflito se o expediente encosta na janela do jogo (incluindo deslocamento)
    if (!(shift[0] < f.kickoff + 3 * HOUR && f.kickoff - 4 * HOUR < shift[1])) continue;
    s.counters[key] = 1;
    const label = `${clubById(f.home).name} x ${clubById(f.away).name}`;
    pushEvent(s, {
      title: f.stage === 'Final' ? 'FINAL x Trabalho! 🏆' : 'Conflito: jogo x trabalho',
      emoji: '⚠️',
      body: `${label} em ${fmtDateTime(f.kickoff)} coincide com seu expediente. O que você vai fazer?`,
      options: [
        { label: 'Trabalhar normalmente', action: 'conflito:trabalhar', hint: 'Revende o ingresso por 50%' },
        { label: 'Negociar folga com o chefe', action: 'conflito:folga', hint: 'Banco de horas garante; sem ele, depende do desempenho' },
        { label: 'Faltar ao trabalho', action: 'conflito:faltar', hint: 'Falta e queda de desempenho' },
      ],
      data: { fixtureId: f.id, day: f.kickoff },
    });
  }
}
