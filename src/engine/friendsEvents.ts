// Acontecimentos dos rolês e das viagens com amigos. Cada um traz uma escolha:
// o que você decide mexe com a amizade, o bolso, a saúde e as histórias do grupo.

import { clubById, isRival } from '../data/clubs';
import { cityById } from '../data/cities';
import { charge } from './finance';
import { getSick } from './health';
import { clubHue } from './memories';
import { addMoment, ensurePhone } from './phone';
import { shortName } from './people';
import { DAY } from './time';
import type { GameState, HangoutKind, PendingEvent, Person } from './types';
import { R, clamp, uid } from './util';
import { resolveTourEvent } from './tourCrew';
import { addJoke, addLog, addOwesMe, bondGain, bondOf, isFriendly, recordShared } from './friends';

const BOOZY: HangoutKind[] = ['bar', 'churrasco', 'show', 'karaoke', 'happy-hour', 'aniversario', 'sitio', 'boliche'];
const SPORT: HangoutKind[] = ['pelada'];
const CALM: HangoutKind[] = ['jogo-casa', 'cinema', 'jantar', 'jogos', 'videogame', 'parque'];

type Draft = Omit<PendingEvent, 'id' | 't'>;

const push = (s: GameState, e: Draft) => s.pendingEvents.push({ ...e, id: uid(s, 'ev'), t: s.now });

const JOKES = ['o apelido novo que pegou', 'a dancinha no meio do bar', 'a cantoria desafinada do hino', 'a previsão de placar errada', 'o "eu pago a próxima" que ninguém pagou'];

function roleDraft(s: GameState, kind: HangoutKind, p: Person): Draft {
  const r = R(s);
  const n = shortName(p);
  const base = { emoji: '🍻', data: { personId: p.id, kind } as Record<string, string | number> };
  const myClub = s.character.clubId;
  const rivalClub = [...new Set(s.people.filter((x) => isRival(x.clubId, myClub)).map((x) => x.clubId))][0];
  if (BOOZY.includes(kind)) {
    const pool = ['conta', 'rodada', ...(rivalClub ? ['rival'] : []), 'piada'];
    const pick = r.pick(pool);
    if (pick === 'conta') return {
      ...base, emoji: '💳', title: `${n} esqueceu a carteira`, body: `Na hora de rachar a conta, ${n} fez aquela cara: "esqueci a carteira, te passo depois". O que você faz?`,
      options: [
        { label: 'Pagar a parte dele(a) (R$ 60)', action: 'fr:conta:pagar', hint: 'Ele(a) fica devendo. Confiança sobe.' },
        { label: 'Cada um paga o seu', action: 'fr:conta:rachar', hint: 'Justo, mas meio frio.' },
        { label: 'Fingir que não ouviu', action: 'fr:conta:fingir', hint: 'Constrangedor. Mágoa.' },
      ],
    };
    if (pick === 'rodada') return {
      ...base, emoji: '🍺', title: 'Mais uma rodada?', body: 'A galera pediu mais uma rodada e já tem gente cantando o hino em cima da cadeira.',
      options: [
        { label: 'Entrar na rodada (R$ 50)', action: 'fr:rodada:entrar', hint: 'Diversão agora, ressaca amanhã.' },
        { label: 'Ficar na água', action: 'fr:rodada:segurar', hint: 'Cuida da saúde. Vão te zoar.' },
        { label: 'Ir embora cedo', action: 'fr:rodada:embora', hint: 'Dorme bem, mas esfria o rolê.' },
      ],
    };
    if (pick === 'rival') {
      const rc = clubById(rivalClub!);
      return {
        ...base, emoji: '😤', title: `Torcedor do ${rc.name} na mesa ao lado`, body: `Um torcedor do ${rc.name} começou a provocar a mesa inteira. ${n} olha para você esperando uma atitude.`,
        options: [
          { label: 'Rebater na bronca', action: 'fr:rival:rebater', hint: 'Pode dar moral ou confusão.' },
          { label: 'Ignorar e brindar', action: 'fr:rival:ignorar', hint: 'Cabeça fria.' },
          { label: `Cantar o hino com ${n}`, action: 'fr:rival:hino', hint: 'A mesa toda canta junto.' },
        ],
      };
    }
  }
  if (SPORT.includes(kind)) {
    return r.chance(0.5) ? {
      ...base, emoji: '⚽', title: `Dividida forte com ${n}`, body: `A bola está meio perdida e ${n} vem com tudo. Você vai na dividida ou toca de primeira?`,
      options: [
        { label: 'Ir firme na dividida', action: 'fr:pelada:dividida', hint: 'Respeito do grupo, risco de lesão.' },
        { label: 'Tocar de primeira', action: 'fr:pelada:toque', hint: 'Joga bonito e sem risco.' },
      ],
    } : {
      ...base, emoji: '🥅', title: 'Gol de placa!', body: `${n} te lança na área e você bate de primeira. A bola entra no ângulo! O que você faz?`,
      options: [
        { label: 'Comemorar sem parar', action: 'fr:pelada:gol', hint: 'Vira meme do grupo.' },
        { label: 'Fazer cara de paisagem', action: 'fr:pelada:modesto', hint: 'Humildade tem seu preço: nenhum.' },
      ],
    };
  }
  // rolê tranquilo
  if (CALM.includes(kind) && r.chance(0.5)) return {
    ...base, emoji: '🤫', title: `${n} te conta um segredo`, body: `No meio da conversa, ${n} baixa a voz: "Isso fica entre a gente, tá?" O assunto é sério.`,
    options: [
      { label: 'Guardar para sempre', action: 'fr:segredo:guardar', hint: 'Confiança sobe muito.' },
      { label: 'Zoar com carinho', action: 'fr:segredo:zoar', hint: 'Rende risada, mas arranha a confiança.' },
      { label: 'Contar para a galera', action: 'fr:segredo:contar', hint: 'Maldade. Mágoa grande.' },
    ],
  };
  return {
    ...base, emoji: '😂', title: 'Rolou uma história para sempre', body: `Aconteceu algo tão ridículo que ninguém vai esquecer: ${r.pick(JOKES)}. Todo mundo quer registrar!`,
    options: [
      { label: 'Postar na Fotorcida', action: 'fr:piada:postar', hint: 'Vira meme. Todo mundo vê.' },
      { label: 'Guardar só para a galera', action: 'fr:piada:guardar', hint: 'Fica entre nós.' },
    ],
  };
}

/** Depois de um rolê, às vezes acontece algo que pede uma decisão. Um por dia. */
export function roleEvent(s: GameState, kind: HangoutKind, ids: string[]) {
  const day = Math.floor(s.now / DAY);
  if (s.counters['fr-role-day'] === day) return;
  const pool = ids.map((id) => s.people.find((p) => p.id === id)).filter((p): p is Person => !!p && isFriendly(p));
  if (!pool.length) return;
  const r = R(s);
  if (!r.chance(0.38)) return;
  s.counters['fr-role-day'] = day;
  push(s, roleDraft(s, kind, r.pick(pool)));
}

/** Evento durante a viagem com a galera. */
export function tripEvent(s: GameState, ids: string[], cityName: string) {
  const people = ids.map((id) => s.people.find((p) => p.id === id)).filter((p): p is Person => !!p);
  if (!people.length) return;
  const r = R(s);
  if (!r.chance(0.65)) return;
  const p = r.pick(people);
  const n = shortName(p);
  const data = { personId: p.id, city: cityName } as Record<string, string | number>;
  const kinds = ['perrengue', 'racha', 'selfie'];
  const k = r.pick(kinds);
  if (k === 'perrengue') push(s, {
    emoji: '😱', title: `Perrengue em ${cityName}`, body: `${n} ${r.pick(['perdeu a mochila com o documento', 'se perdeu na rodoviária', 'esqueceu o carregador e o celular morreu', 'errou o ônibus do hotel'])}. A viagem está em risco!`, data,
    options: [
      { label: 'Ajudar e resolver junto', action: 'fr:trip:ajudar', hint: 'Cansa e dá estresse, mas vira lenda.' },
      { label: 'Pagar a solução (R$ 120)', action: 'fr:trip:pagar', hint: 'Resolve rápido.' },
      { label: 'Seguir sem esperar', action: 'fr:trip:seguir', hint: 'Ele(a) nunca esquece.' },
    ],
  });
  else if (k === 'racha') push(s, {
    emoji: '🍽️', title: 'A conta do restaurante', body: `A conta em ${cityName} veio alta e ${n} quer dividir por igual, mesmo tendo pedido bem menos. A galera olha para você.`, data,
    options: [
      { label: 'Pagar tudo (R$ 200)', action: 'fr:racha:tudo', hint: 'Gesto de irmão. Dói no bolso.' },
      { label: 'Dividir por igual', action: 'fr:racha:igual', hint: 'Evita climão. Custa R$ 40.' },
      { label: 'Conta separada', action: 'fr:racha:separada', hint: 'Justo, mas azeda o clima.' },
    ],
  });
  else push(s, {
    emoji: '🤳', title: `Foto da galera em ${cityName}`, body: `Alguém grita: "Todo mundo junto!" A foto ficou perfeita (ou engraçadíssima). Vai postar?`, data,
    options: [
      { label: 'Postar na Fotorcida', action: 'fr:selfie:postar', hint: 'Memória e seguidores.' },
      { label: 'Guardar na galeria', action: 'fr:selfie:guardar', hint: 'Só para vocês.' },
    ],
  });
}

/** Resolve as escolhas dos eventos de amizade. Retorna null se a ação não for daqui. */
export function resolveFriendEvent(s: GameState, action: string, data: Record<string, string | number> | undefined): string | null {
  if (!action.startsWith('fr:')) return null;
  const p = data?.personId ? s.people.find((x) => x.id === data.personId) : undefined;
  if (!p) return 'Ok.';
  const n = shortName(p);
  const r = R(s);
  const city = String(data?.city ?? cityById(s.location.cityId).name);
  const nd = s.needs;
  switch (action) {
    // ----- rolê: conta -----
    case 'fr:conta:pagar': {
      const res = charge(s, 60, 'lazer', `Conta de ${n} no rolê`);
      if (!res.ok) return res.error!;
      addOwesMe(s, p, 60);
      bondGain(s, p, 3, { trust: 4 });
      addLog(s, '💳', `Você pagou a conta de ${n}.`, p.id);
      return `Você pagou a parte de ${n}. Ele(a) ficou devendo R$ 60.`;
    }
    case 'fr:conta:rachar': bondGain(s, p, 0.5, { trust: 1 }); return 'Cada um pagou o seu. Sem climão, mas sem calor.';
    case 'fr:conta:fingir': bondGain(s, p, -3, { trust: -4, grudge: 4 }); return `${n} percebeu e ficou sem graça. Mágoa +4.`;
    // ----- rolê: rodada -----
    case 'fr:rodada:entrar': {
      charge(s, 50, 'lazer', 'Rodada extra');
      nd.happiness = clamp(nd.happiness + 5);
      nd.health = clamp(nd.health - 2);
      recordShared(s, [p.id], 'role', 3);
      if (r.chance(0.55)) getSick(s, 'ressaca', { quiet: true, cause: 'Rodada extra no rolê' });
      return r.chance(0.55) ? 'A noite rendeu... e amanhã vai doer. 🥴' : 'Rodada animada! Você aguentou bem.';
    }
    case 'fr:rodada:segurar':
      bondGain(s, p, 0.5, { trust: 1 });
      if (r.chance(0.5)) { addJoke(s, p, 'o dia em que você ficou na água'); return 'A galera te zoou (com carinho) por ficar na água. Virou piada interna.'; }
      return 'Você ficou na água e acordou inteiro(a) no dia seguinte. 💧';
    case 'fr:rodada:embora': bondGain(s, p, -2); nd.energy = clamp(nd.energy + 6); return 'Você foi dormir cedo. A galera achou fraco, mas você acorda bem.';
    // ----- rolê: rival -----
    case 'fr:rival:rebater':
      if (r.chance(0.5 + s.fan.passion / 400)) { s.fan.reputation = clamp(s.fan.reputation + 2); bondGain(s, p, 2.5); return 'Você calou o torcedor e a mesa vibrou! +reputação'; }
      nd.stress = clamp(nd.stress + 5); bondGain(s, p, p.trait === 'Pavio curto' ? -2 : 0.5, { grudge: 2 });
      return 'A discussão esquentou e o segurança chegou. Quase deu ruim. Estresse +5.';
    case 'fr:rival:ignorar': nd.stress = clamp(nd.stress + 1); bondGain(s, p, 1, { trust: 1 }); return 'Você brindou e ignorou. Cabeça fria vale mais.';
    case 'fr:rival:hino':
      s.fan.reputation = clamp(s.fan.reputation + 2); nd.happiness = clamp(nd.happiness + 4); bondGain(s, p, 4);
      addJoke(s, p, 'o hino cantado no bar');
      return `Você e ${n} puxaram o hino e o bar inteiro foi junto! 🎶`;
    // ----- pelada -----
    case 'fr:pelada:dividida':
      bondGain(s, p, 2);
      if (r.chance(0.35)) { getSick(s, r.pick(['torcao', 'estiramento']), { quiet: true, cause: 'Dividida na pelada' }); return 'Você ganhou a bola, mas pagou com o tornozelo. Veja em Saúde. 🤕'; }
      return 'Dividida firme, bola ganha e respeito do grupo. ⚽';
    case 'fr:pelada:toque': bondGain(s, p, 1); return 'Toque de primeira, jogada bonita. Todo mundo curtiu.';
    case 'fr:pelada:gol':
      nd.happiness = clamp(nd.happiness + 6); s.fan.reputation = clamp(s.fan.reputation + 1); bondGain(s, p, 2);
      addJoke(s, p, 'o golaço da pelada que virou lenda');
      return 'Você comemorou até sem fôlego. O gol virou lenda (e meme) do grupo.';
    case 'fr:pelada:modesto': bondGain(s, p, 1, { trust: 1 }); return 'Cara de paisagem. Os amigos acharam seu estilo.';
    // ----- segredo -----
    case 'fr:segredo:guardar': bondGain(s, p, 2.5, { trust: 12, grudge: -4 }); bondOf(s, p).helped += 1; return `${n} confiou em você e você guardou. A confiança disparou.`;
    case 'fr:segredo:zoar': bondGain(s, p, 1, { trust: -3 }); return 'Você zoou com carinho. Rolou risada, mas ele(a) ficou meio sem graça.';
    case 'fr:segredo:contar': bondGain(s, p, -7, { trust: -16, grudge: 14 }); addLog(s, '🗣️', `${n} descobriu que você contou o segredo.`, p.id); return `Vazou. ${n} descobriu e ficou magoado(a) de verdade.`;
    // ----- piada -----
    case 'fr:piada:postar': {
      ensurePhone(s);
      addMoment(s, 'zoeira', `Zoeira com ${n}`, cityById(s.location.cityId).name, '😂', clubHue(s), 1.1);
      addJoke(s, p, r.pick(JOKES)); bondGain(s, p, 3); s.phone.followers += 3;
      return 'Postou e bombou! A história agora é de todo mundo.';
    }
    case 'fr:piada:guardar': addJoke(s, p, r.pick(JOKES)); bondGain(s, p, 2, { trust: 2 }); return 'Ficou entre a galera. Piada interna criada. 🤫';
    // ----- viagem -----
    case 'fr:trip:ajudar':
      nd.stress = clamp(nd.stress + 3); nd.energy = clamp(nd.energy - 5);
      bondGain(s, p, 5, { trust: 6 }); addJoke(s, p, `o perrengue de ${city}`);
      return `Vocês resolveram juntos. O perrengue de ${city} virou lenda.`;
    case 'fr:trip:pagar': {
      const res = charge(s, 120, 'viagens', `Perrengue de ${n} em ${city}`);
      if (!res.ok) return res.error!;
      bondGain(s, p, 3, { trust: 3 }); return `Você resolveu com R$ 120 e a viagem seguiu.`;
    }
    case 'fr:trip:seguir': bondGain(s, p, -5, { trust: -8, grudge: 8 }); addLog(s, '🚶', `Você deixou ${n} para trás em ${city}.`, p.id); return `${n} se virou sozinho(a) e não gostou nada da atitude.`;
    case 'fr:racha:tudo': {
      const res = charge(s, 200, 'viagens', `Conta do grupo em ${city}`);
      if (!res.ok) return res.error!;
      bondGain(s, p, 4, { trust: 3 }); return `Você pagou a conta toda. A galera vai lembrar disso.`;
    }
    case 'fr:racha:igual': {
      const res = charge(s, 40, 'viagens', `Racha da conta em ${city}`);
      if (!res.ok) return res.error!;
      bondGain(s, p, 1); return 'Dividiu por igual. Sem climão.';
    }
    case 'fr:racha:separada': bondGain(s, p, -1, { trust: 1, grudge: 2 }); return 'Cada um pagou o que comeu. Justo, mas o clima ficou estranho.';
    case 'fr:selfie:postar': {
      ensurePhone(s);
      addMoment(s, 'viagem', `Foto da galera em ${city}`, city, '🤳', clubHue(s), 1.3);
      s.phone.followers += 4; bondGain(s, p, 2); addJoke(s, p, `a foto da galera em ${city}`);
      return 'Foto postada. A galera aparece nas suas memórias.';
    }
    case 'fr:selfie:guardar': bondGain(s, p, 1.5); return 'Foto guardada na galeria. 📸';
    default: return resolveTourEvent(s, action, p);
  }
}

