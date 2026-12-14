// Viagem de torcedor: (1) passageiro de caravana (bateria, rifa, brincadeira, amizade na estrada),
// (2) perrengues de hospedagem em jogo fora (hotel cheio, quarto dividido, chegada tarde, voltar de madrugada)
// e (3) estádios com história (visita guiada, museu do clube e combo em dia sem jogo).
// Reaproveita caravanas (travel.caravansFor), hospedagem (s.stays), passaporte (voyage.stadiums) e memórias.
// Sem violência: os perrengues são cansaço, atraso, custo e muita história para contar.

import { CLUBS, clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { addXp } from './achievements';
import { pushEvent } from './events';
import { charge, earn } from './finance';
import { clubHue, recordMemory } from './memories';
import { shortName } from './people';
import { makePerson } from './social';
import { DAY, HOUR, MIN, fmtDate, fmtTime, hourOf, startOfDay } from './time';
import { venueOf } from './world';
import type { Fixture, GameState, Stay, TravelBooking } from './types';
import { R, brl, clamp } from './util';

export interface Res { ok: boolean; msg: string }
const ok = (msg: string): Res => ({ ok: true, msg });
const fail = (msg: string): Res => ({ ok: false, msg });

export interface FanTripState {
  /** viagens como passageiro de caravana (ida ou volta) */
  rides: number;
  /** pessoas que você conheceu na estrada */
  friends: string[];
  /** perrengues vividos em hospedagem e na volta */
  mishaps: number;
  /** visitas aos estádios: chave = nome do estádio */
  tours: Record<string, { count: number; first: number; last: number; kinds: string[]; trivia: number }>;
  log: { t: number; emoji: string; text: string }[];
}

export function ensureFanTrip(s: GameState): FanTripState {
  if (!s.fanTrip) s.fanTrip = { rides: 0, friends: [], mishaps: 0, tours: {}, log: [] };
  return s.fanTrip;
}

function addLog(s: GameState, emoji: string, text: string) {
  const f = ensureFanTrip(s);
  f.log.unshift({ t: s.now, emoji, text });
  if (f.log.length > 30) f.log.length = 30;
}

// ---------- 1. Passageiro da caravana ----------

/** Caravana de outra pessoa/torcida (a sua própria usa engine/caravan.ts). */
export const isPassengerRide = (b: TravelBooking) => b.option.mode === 'caravana' && !b.option.caravanId;
const isReturnLeg = (b: TravelBooking) => b.option.id.endsWith('-volta');

/** Pontos da viagem em que algo acontece no corredor (fração da duração). */
const RIDE_BEATS = [0.3, 0.65];

function resultOf(s: GameState, b: TravelBooking): 'V' | 'E' | 'D' | null {
  const fid = b.tripTag ?? s.bookings.find((x) => x.option.id === b.option.id.replace('-volta', '-ida'))?.tripTag;
  const f = s.league.fixtures.find((x) => x.id === fid);
  if (!f?.played || f.hg === null || f.ag === null) return null;
  const mine = f.home === s.character.clubId ? [f.hg, f.ag] : [f.ag, f.hg];
  return mine[0] > mine[1] ? 'V' : mine[0] < mine[1] ? 'D' : 'E';
}

/** Chamado a cada passo do relógio para o passageiro de caravana em andamento. */
export function passengerTick(s: GameState, b: TravelBooking, t1: number) {
  if (!isPassengerRide(b) || b.status !== 'em-andamento') return;
  const dur = b.actualArrive - b.actualDepart;
  if (dur <= 0) return;
  while ((b.stopsDone ?? 0) < RIDE_BEATS.length && b.actualDepart + dur * RIDE_BEATS[b.stopsDone ?? 0] <= t1) {
    const beat = b.stopsDone ?? 0;
    b.stopsDone = beat + 1;
    rideEvent(s, b, beat);
  }
}

type RideKind = 'bateria' | 'rifa' | 'brincadeira' | 'papo';

function rideEvent(s: GameState, b: TravelBooking, beat: number) {
  const r = R(s);
  const back = isReturnLeg(b);
  const res = back ? resultOf(s, b) : null;
  const club = clubById(s.character.clubId);
  const base = { bookingId: b.id };
  const kind: RideKind = beat === 0 && !back ? r.pick<RideKind>(['bateria', 'rifa', 'brincadeira', 'papo']) : back && res === 'D' ? 'papo' : r.pick<RideKind>(['bateria', 'rifa', 'brincadeira', 'papo']);
  const mood = back ? (res === 'V' ? 'A volta é uma festa: ganhamos!' : res === 'D' ? 'Silêncio no corredor… o resultado pesou.' : 'Ninguém sabe se comemora ou reclama.') : 'O corredor já está cheio de bandeira e cantoria.';
  if (kind === 'bateria') {
    pushEvent(s, {
      title: 'Bateria no corredor 🥁', emoji: '🚌',
      body: `${mood} A bateria improvisada começa no fundo do ${b.option.company.split(' — ')[0]}. Você entra?`,
      options: [
        { label: 'Pegar o tamborim e puxar o canto', action: 'passag:bateria', hint: 'Anima a galera; rouquidão certa' },
        { label: 'Só cantar junto do banco', action: 'passag:cantar', hint: 'Tranquilo, sem esforço' },
        { label: 'Colocar o fone e dormir', action: 'passag:dormir', hint: 'Recupera energia' },
      ],
      data: { ...base, back: back ? 1 : 0 },
    });
  } else if (kind === 'rifa') {
    pushEvent(s, {
      title: 'Rifa na estrada 🎟️', emoji: '🚌',
      body: `O coordenador passa com a rifa de uma camisa ${club.short} autografada para ajudar a torcida. Bilhete: R$ 10.`,
      options: [
        { label: 'Comprar 3 bilhetes (R$ 30)', action: 'passag:rifa3', hint: 'Mais chance de ganhar' },
        { label: 'Comprar 1 bilhete (R$ 10)', action: 'passag:rifa1', hint: 'Apoia sem exagero' },
        { label: 'Vender bilhetes para o corredor', action: 'passag:rifavende', hint: 'Ajuda o coordenador e ganha moral' },
        { label: 'Passar', action: 'passag:nada' },
      ],
      data: { ...base, back: back ? 1 : 0 },
    });
  } else if (kind === 'brincadeira') {
    pushEvent(s, {
      title: 'Brincadeira no ônibus 🃏', emoji: '🚌',
      body: 'A galera do fundo organiza uma rodada de truco valendo refrigerante e outra de quiz de história do clube.',
      options: [
        { label: 'Truco (vale R$ 8 de refri)', action: 'passag:truco', hint: 'Dois lados, muita zoeira' },
        { label: 'Quiz de história do clube', action: 'passag:quiz', hint: `Quanto mais você acompanha o ${club.short}, melhor` },
        { label: 'Ficar só olhando a paisagem', action: 'passag:nada' },
      ],
      data: { ...base, back: back ? 1 : 0 },
    });
  } else {
    pushEvent(s, {
      title: 'Papo no banco ao lado 💬', emoji: '🚌',
      body: `Quem senta ao seu lado puxa conversa sobre o ${club.name}. ${back ? (res === 'D' ? 'O assunto é o jogo que ninguém queria lembrar.' : 'Vocês repassam os lances do jogo.') : 'Ele já foi em uns 30 jogos fora.'}`,
      options: [
        { label: 'Trocar contato e papo de bola', action: 'passag:contato', hint: 'Pode virar amizade' },
        { label: 'Dividir o lanche (R$ 12)', action: 'passag:lanche', hint: 'Cria laço, chance maior de amizade' },
        { label: 'Fingir que está dormindo', action: 'passag:nada' },
      ],
      data: { ...base, back: back ? 1 : 0 },
    });
  }
}

function rideDone(s: GameState, text: string, emoji = '🚌') {
  addLog(s, emoji, text);
}

function meetRider(s: GameState, bond: number): string {
  const p = makePerson(s, 'conhecido', { clubId: s.character.clubId });
  p.affinity = clamp(p.affinity + bond);
  s.people.push(p);
  ensureFanTrip(s).friends.push(p.id);
  return `${shortName(p)} (${p.emoji}) entrou na sua lista social.`;
}

export function resolveRideEvent(s: GameState, action: string): string | null {
  if (!action.startsWith('passag:')) return null;
  const key = action.slice(7);
  const r = R(s);
  const mood = (n: number) => { s.needs.happiness = clamp(s.needs.happiness + n); };
  const pres = () => { const pr = s.torcida; if (pr) pr.presence += 2; };
  switch (key) {
    case 'bateria':
      mood(8); s.needs.energy = clamp(s.needs.energy - 4); s.needs.stress = clamp(s.needs.stress - 5); pres();
      rideDone(s, 'Puxou a bateria no corredor.', '🥁');
      return 'Você puxou o canto e a galera foi atrás. Voz rouca, alma lavada.';
    case 'cantar':
      mood(4); s.needs.stress = clamp(s.needs.stress - 3);
      rideDone(s, 'Cantou junto no banco.', '🎶');
      return 'Cantou do seu banco, sem fazer força. Bom clima.';
    case 'dormir':
      s.needs.energy = clamp(s.needs.energy + 7);
      return 'Você capotou até a próxima curva. Energia recuperada.';
    case 'rifa1':
    case 'rifa3': {
      const n = key === 'rifa3' ? 3 : 1;
      const paid = charge(s, n * 10, 'viagens', 'Rifa da caravana');
      if (!paid.ok) return 'Sem saldo para a rifa.';
      mood(2);
      if (r.chance(0.05 + n * 0.06)) {
        s.needs.happiness = clamp(s.needs.happiness + 10);
        rideDone(s, 'Ganhou a rifa da camisa autografada!', '🎟️');
        s.fan.xp += 20;
        return 'GANHOU! A camisa autografada é sua. A galera vibra.';
      }
      return 'Não foi dessa vez, mas a torcida agradece.';
    }
    case 'rifavende': {
      const gain = r.int(20, 55);
      earn(s, gain, 'renda_extra', 'Comissão da rifa da caravana');
      mood(5); pres();
      rideDone(s, `Ajudou a vender a rifa (+${brl(gain)}).`, '🎟️');
      return `Você vendeu bilhetes pelo corredor: o coordenador te deu ${brl(gain)} de comissão e muita moral.`;
    }
    case 'truco': {
      if (r.chance(0.5)) { mood(6); rideDone(s, 'Ganhou o truco do corredor.', '🃏'); return 'Truco! Você e a dupla venceram. O refri é de graça.'; }
      const p = charge(s, 8, 'lazer', 'Refri perdido no truco');
      if (!p.ok) return 'Perdeu o truco e não tinha como pagar o refri. Zoaram bastante.';
      mood(2);
      return 'Perdeu no último truco e pagou o refri. Zoeira garantida.';
    }
    case 'quiz': {
      const lvl = Math.min(10, 1 + Math.floor(s.fan.xp / 400));
      if (r.chance(0.4 + lvl * 0.04)) { mood(7); addXp(s, 10); rideDone(s, 'Gabaritou o quiz do clube.', '🧠'); return 'Você cravou todas as respostas. Respeito do corredor inteiro.'; }
      mood(2);
      return 'Errou a do artilheiro histórico. Todo mundo riu, inclusive você.';
    }
    case 'contato': {
      if (!r.chance(0.65)) return 'A conversa foi boa, mas ninguém trocou contato.';
      const m = meetRider(s, 6);
      mood(5);
      rideDone(s, 'Conheceu alguém na estrada.', '🤝');
      return `Papo de bola rendeu. ${m}`;
    }
    case 'lanche': {
      const p = charge(s, 12, 'alimentacao', 'Lanche dividido na caravana');
      if (!p.ok) return 'Sem saldo para o lanche.';
      s.needs.satiety = clamp(s.needs.satiety + 12);
      const m = r.chance(0.85) ? meetRider(s, 12) : '';
      mood(5);
      rideDone(s, m ? 'Dividiu o lanche e fez amizade.' : 'Dividiu o lanche.', '🥪');
      return m ? `Lanche dividido, amizade criada. ${m}` : 'Dividiram o lanche. Bom papo, só.';
    }
    default:
      return 'Você deixou passar. Às vezes é só a estrada.';
  }
}

export function fanTripOnArrive(s: GameState, b: TravelBooking) {
  if (!isPassengerRide(b)) return;
  ensureFanTrip(s).rides += 1;
  addLog(s, '🚌', `${isReturnLeg(b) ? 'Volta' : 'Ida'} na caravana ${b.option.company.split(' — ')[0]}.`);
}

// ---------- 2. Hospedagem e perrengue em jogo fora ----------

/** Chamado quando a reserva vira "ativa" (check-in). Só em jogo fora, e só às vezes. */
export function stayCheckIn(s: GameState, st: Stay) {
  if (st.cityId === s.character.homeCityId || s.location.cityId !== st.cityId || s.location.transit) return;
  const r = R(s);
  const base = { stayId: st.id };
  const night = hourOf(s.now) >= 23 || hourOf(s.now) < 5;
  if (night && r.chance(0.55)) {
    pushEvent(s, {
      title: 'Chegada de madrugada 🌙', emoji: '🏨',
      body: `Você chegou em ${st.name.split(' — ')[0]} às ${fmtTime(s.now)} e a recepção está fechada. O interfone ninguém atende.`,
      options: [
        { label: 'Ligar para o dono (taxa de R$ 40)', action: 'hosp:ligar', hint: 'Resolve rápido' },
        { label: 'Esperar na portaria até alguém aparecer', action: 'hosp:esperar', hint: 'Grátis, mas cansa' },
        { label: 'Procurar um lanche 24h e voltar depois', action: 'hosp:lanche', hint: '+tempo, +gasto, +história' },
      ],
      data: base,
    });
    return;
  }
  const lowRated = st.rating < 4.1;
  if ((st.kind === 'hotel' || st.kind === 'pousada' || st.kind === 'apartamento') && r.chance(lowRated ? 0.4 : 0.18)) {
    pushEvent(s, {
      title: 'Hotel cheio! 😬', emoji: '🏨',
      body: `Dia de jogo, cidade lotada: a ${st.name.split(' — ')[0]} vendeu mais quartos do que tinha (overbooking). A recepcionista pede desculpas.`,
      options: [
        { label: 'Aceitar o parceiro, mais longe (20% de volta)', action: 'hosp:parceiro', hint: '+4 km do estádio, reembolso parcial' },
        { label: 'Esperar o quarto liberar', action: 'hosp:espera', hint: '50% de chance de upgrade; senão vai pro parceiro' },
        { label: 'Cancelar e ir de hostel (70% de volta)', action: 'hosp:hostel', hint: 'Barato, quarto dividido' },
      ],
      data: base,
    });
    return;
  }
  if ((st.kind === 'hostel' || (st.kind === 'casa' && st.guests > 6)) && r.chance(0.45)) {
    pushEvent(s, {
      title: 'Quarto dividido 🛏️', emoji: '🏨',
      body: `O quarto é compartilhado com mais gente que torce ao seu lado — e roncam alto. Hoje tem jogo.`,
      options: [
        { label: 'Colocar o fone e dormir', action: 'hosp:fone', hint: 'Sono pior, custo zero' },
        { label: 'Pagar um quarto privativo (R$ 120/noite)', action: 'hosp:privativo', hint: 'Dorme bem, mais caro' },
        { label: 'Ficar na resenha com o pessoal do quarto', action: 'hosp:resenha', hint: 'Pode virar amizade' },
      ],
      data: base,
    });
  }
}

/** Depois de um jogo fora terminar tarde, a volta ao alojamento pode virar história. */
export function fanTripOnGame(s: GameState, f: Fixture, attended: boolean) {
  if (!attended) return;
  const city = venueOf(f).cityId;
  if (city === s.character.homeCityId) return;
  const st = s.stays.find((x) => x.status === 'ativa' && x.cityId === city);
  if (!st) return;
  if (hourOf(s.now) < 21 && hourOf(s.now) > 5) return;
  const cost = Math.round(20 + st.distanceKm * 5.5);
  pushEvent(s, {
    title: 'Voltar de madrugada 🌃', emoji: '🚕',
    body: `O jogo acabou tarde (${fmtTime(s.now)}) e o ${st.name.split(' — ')[0]} fica a ${st.distanceKm.toFixed(1)} km. O estádio esvaziou rápido.`,
    options: [
      { label: `Chamar carro por aplicativo (${brl(cost)})`, action: 'hosp:app', hint: 'Seguro e rápido (preço subiu pós-jogo)' },
      { label: 'Ir junto com a torcida a pé/ônibus (R$ 6)', action: 'hosp:torcida', hint: 'Demora mais, mas é grátis de preocupação' },
      { label: 'Esperar o movimento passar e ir depois', action: 'hosp:esperar-volta', hint: 'Mais tempo, menos gasto' },
    ],
    data: { stayId: st.id, cost },
  });
}

export function resolveStayEvent(s: GameState, action: string, data?: Record<string, string | number>): string | null {
  if (!action.startsWith('hosp:')) return null;
  const key = action.slice(5);
  const st = s.stays.find((x) => x.id === data?.stayId);
  const r = R(s);
  const mood = (n: number) => { s.needs.happiness = clamp(s.needs.happiness + n); };
  const mishap = (text: string) => { ensureFanTrip(s).mishaps += 1; addLog(s, '🏨', text); };
  const short = st?.name.split(' — ')[0] ?? 'a hospedagem';
  switch (key) {
    case 'ligar': {
      const p = charge(s, 40, 'hospedagem', `Taxa de check-in tardio — ${short}`);
      if (!p.ok) return 'Sem saldo para a taxa: você esperou na portaria.';
      s.needs.stress = clamp(s.needs.stress - 3);
      mishap(`Check-in tardio em ${short} (taxa R$ 40).`);
      return 'O dono veio abrir em 10 minutos. Taxa de R$ 40 e cama quentinha.';
    }
    case 'esperar':
      s.needs.energy = clamp(s.needs.energy - 10); s.needs.stress = clamp(s.needs.stress + 6);
      mishap(`Esperou na portaria de ${short}.`);
      return 'Uma hora e meia na portaria até o porteiro chegar. Grátis, mas moído.';
    case 'lanche': {
      const p = charge(s, 22, 'alimentacao', 'Lanche 24h esperando o check-in');
      if (p.ok) { s.needs.satiety = clamp(s.needs.satiety + 28); mood(3); }
      mishap('Matou a espera num lanche 24h.');
      return p.ok ? 'Um X-tudo às 2h da manhã resolveu a espera (R$ 22). Quando voltou, a recepção abriu.' : 'Sem saldo: acabou esperando na portaria.';
    }
    case 'parceiro': {
      if (!st) return '';
      const back = Math.round(st.total * 0.2);
      earn(s, back, 'hospedagem', `Reembolso overbooking — ${short}`);
      st.distanceKm = Math.round((st.distanceKm + 4) * 10) / 10;
      st.name = `${short} (parceiro) — ${cityById(st.cityId).name}`;
      s.needs.stress = clamp(s.needs.stress + 4);
      mishap(`Overbooking em ${short}: mandado para o parceiro (+4 km).`);
      return `Você foi realocado no parceiro, 4 km mais longe. Reembolso de ${brl(back)}.`;
    }
    case 'espera': {
      if (!st) return '';
      s.needs.energy = clamp(s.needs.energy - 6); s.needs.stress = clamp(s.needs.stress + 4);
      if (r.chance(0.5)) {
        st.nightly = Math.round(st.nightly * 1.15);
        mood(8);
        mishap(`Overbooking em ${short}: esperou e ganhou upgrade.`);
        return 'Após 1h30 de espera, um quarto liberou — e com upgrade de cortesia!';
      }
      const back = Math.round(st.total * 0.2);
      earn(s, back, 'hospedagem', `Reembolso overbooking — ${short}`);
      st.distanceKm = Math.round((st.distanceKm + 4) * 10) / 10;
      st.name = `${short} (parceiro) — ${cityById(st.cityId).name}`;
      mishap(`Overbooking em ${short}: esperou e foi para o parceiro.`);
      return `Esperou, esperou… acabou no parceiro, 4 km mais longe. Reembolso de ${brl(back)}.`;
    }
    case 'hostel': {
      if (!st) return '';
      const nights = Math.max(1, Math.round((startOfDay(st.checkOut) - startOfDay(st.checkIn)) / DAY));
      const back = Math.round(st.total * 0.7);
      const hostel = 85 * nights * Math.max(1, st.guests);
      earn(s, back, 'hospedagem', `Reembolso overbooking — ${short}`);
      const p = charge(s, hostel, 'hospedagem', `Hostel de emergência (${nights} noite(s))`);
      if (!p.ok) { s.finance.balance -= back; return 'Sem saldo para o hostel. Fica com o parceiro mais longe.'; }
      st.kind = 'hostel'; st.nightly = Math.round(hostel / nights); st.total = hostel; st.name = `Hostel de emergência — ${cityById(st.cityId).name}`;
      st.rating = 3.8; st.distanceKm = Math.round((st.distanceKm + 2) * 10) / 10;
      mishap(`Overbooking em ${short}: foi de hostel.`);
      return `Você cancelou, recebeu ${brl(back)} e achou um hostel barato. Quarto dividido, mas perto da resenha.`;
    }
    case 'fone':
      s.needs.sleep = clamp(s.needs.sleep - 10); s.needs.energy = clamp(s.needs.energy - 5);
      mishap('Dormiu mal no quarto dividido.');
      return 'Fone no máximo e nem assim: dormiu mal, mas segue para o jogo.';
    case 'privativo': {
      if (!st) return '';
      const nights = Math.max(1, Math.round((startOfDay(st.checkOut) - startOfDay(st.checkIn)) / DAY));
      const p = charge(s, 120 * nights, 'hospedagem', `Upgrade para quarto privativo — ${short}`);
      if (!p.ok) return 'Sem saldo para o upgrade: ficou no quarto dividido.';
      s.needs.sleep = clamp(s.needs.sleep + 6);
      mishap('Pagou quarto privativo para dormir bem.');
      return `Quarto privativo por ${brl(120 * nights)}. Cama só sua.`;
    }
    case 'resenha': {
      mood(7); s.needs.sleep = clamp(s.needs.sleep - 6);
      const m = r.chance(0.6) ? ` ${meetRider(s, 8)}` : '';
      mishap('Resenha até tarde no quarto compartilhado.');
      return `A resenha foi até as 2h e rendeu histórias.${m}`;
    }
    case 'app': {
      const cost = Number(data?.cost ?? 40);
      const p = charge(s, cost, 'transporte', 'Carro por aplicativo pós-jogo');
      if (!p.ok) return 'Sem saldo para o carro. Vai ter que ir com a torcida.';
      s.needs.stress = clamp(s.needs.stress - 3);
      mishap(`Volta de app pós-jogo (${brl(cost)}).`);
      return `Carro chegou em 12 min (${brl(cost)}, tarifa dinâmica). Cama.`;
    }
    case 'torcida': {
      const p = charge(s, 6, 'transporte', 'Ônibus pós-jogo');
      if (!p.ok) return 'Sem saldo nem para a passagem. Caminhou.';
      s.needs.energy = clamp(s.needs.energy - 8); mood(4);
      mishap('Voltou do jogo com a torcida, cantando.');
      return 'Foi cantando até a esquina e pegou o ônibus lotado. Chegou tarde, mas feliz.';
    }
    case 'esperar-volta':
      s.needs.energy = clamp(s.needs.energy - 6); s.needs.sleep = clamp(s.needs.sleep - 6);
      mishap('Esperou o movimento passar para voltar.');
      return 'Esperou o estádio esvaziar, tomou um caldo no ponto e voltou tranquilo. Dormiu tarde.';
    default:
      return '';
  }
}

// ---------- 3. Estádios com história ----------

export type TourKind = 'visita' | 'museu' | 'completo';
export const TOUR_KINDS: Record<TourKind, { label: string; emoji: string; minutes: number; price: number; desc: string }> = {
  visita: { label: 'Visita guiada', emoji: '🏟️', minutes: 90, price: 45, desc: 'Vestiário, túnel, gramado e tribuna com um guia.' },
  museu: { label: 'Museu do clube', emoji: '🏆', minutes: 60, price: 35, desc: 'Troféus, camisas históricas e a linha do tempo do clube.' },
  completo: { label: 'Tour completo', emoji: '🎟️', minutes: 150, price: 70, desc: 'Visita + museu + loja do clube e foto com o troféu.' },
};

export interface StadiumInfo { name: string; cityId: string; clubIds: string[]; capacity: number }

/** Estádios que existem na cidade onde você está (clubes de lá + os que você já visitou). */
export function stadiumsHere(s: GameState): StadiumInfo[] {
  const cityId = s.location.cityId;
  const map = new Map<string, StadiumInfo>();
  for (const c of CLUBS) if (c.cityId === cityId) {
    const e = map.get(c.stadium) ?? { name: c.stadium, cityId, clubIds: [], capacity: c.capacity };
    e.clubIds.push(c.id);
    map.set(c.stadium, e);
  }
  for (const v of Object.values(s.voyage?.stadiums ?? {})) {
    if (v.cityId === cityId && !map.has(v.stadium)) map.set(v.stadium, { name: v.stadium, cityId, clubIds: [], capacity: 0 });
  }
  return [...map.values()].sort((a, b) => b.capacity - a.capacity);
}

export const tourPrice = (info: StadiumInfo, kind: TourKind, pax: number, s: GameState) => {
  const k = TOUR_KINDS[kind];
  const big = info.capacity > 55000 ? 1.25 : info.capacity > 30000 ? 1 : 0.8;
  const mine = info.clubIds.includes(s.character.clubId) ? 0.85 : 1; // torcedor paga menos na casa do próprio clube
  return Math.round(k.price * big * mine * pax);
};

/** Dia de jogo no estádio: sem visita (gramado fechado). */
export function gameDayHere(s: GameState, info: StadiumInfo): Fixture | undefined {
  const d0 = startOfDay(s.now);
  return s.league.fixtures.find((f) => !f.played && f.kickoff >= d0 && f.kickoff < d0 + DAY + 4 * HOUR && venueOf(f).stadium === info.name);
}

export function tourBlock(s: GameState, info: StadiumInfo, kind: TourKind): string | null {
  if (s.location.transit) return 'Você está viajando.';
  if (s.location.cityId !== info.cityId) return `Você não está em ${cityById(info.cityId).name}.`;
  if (s.activity && s.activity.until > s.now && !s.activity.timed) return `Você está ocupado: ${s.activity.label}.`;
  if (gameDayHere(s, info)) return 'Hoje tem jogo neste estádio: o tour fecha em dia de partida.';
  const h = hourOf(s.now);
  const end = h + TOUR_KINDS[kind].minutes / 60;
  if (h < 9 || end > 17.5) return 'O tour funciona das 9h às 17h30.';
  if (s.needs.energy < 12) return 'Você está sem energia. Descanse um pouco.';
  return null;
}

/** Fatos sobre o estádio gerados dos dados do jogo (capacidade, cidade, clubes que mandam jogo). */
export function stadiumFacts(info: StadiumInfo): string[] {
  const city = cityById(info.cityId).name;
  const clubs = info.clubIds.map((c) => clubById(c).name);
  const out = [`Fica em ${city} e leva ${info.capacity.toLocaleString('pt-BR')} torcedores nos dias de jogo grande.`];
  if (clubs.length > 1) out.push(`Casa de ${clubs.join(' e ')} — os dois dividem o gramado.`);
  else if (clubs.length === 1) out.push(`É a casa do ${clubs[0]}: o guia mostra o túnel onde o time entra.`);
  return out;
}

export function takeTour(s: GameState, stadium: string, kind: TourKind, pax = 1): Res {
  const info = stadiumsHere(s).find((x) => x.name === stadium);
  if (!info) return fail('Estádio não encontrado nesta cidade.');
  const block = tourBlock(s, info, kind);
  if (block) return fail(block);
  const price = tourPrice(info, kind, pax, s);
  const p = charge(s, price, 'lazer', `${TOUR_KINDS[kind].label} — ${info.name}`);
  if (!p.ok) return fail(p.error ?? 'Sem saldo.');
  const k = TOUR_KINDS[kind];
  s.activity = { kind: 'passeio', label: `${k.label}: ${info.name}`, start: s.now, until: s.now + k.minutes * MIN, timed: true };
  const mine = info.clubIds.includes(s.character.clubId);
  const rival = info.clubIds.some((c) => clubById(s.character.clubId).rivals.includes(c));
  const f = ensureFanTrip(s);
  const e = (f.tours[info.name] ??= { count: 0, first: s.now, last: s.now, kinds: [], trivia: 0 });
  e.count += 1; e.last = s.now;
  if (!e.kinds.includes(kind)) e.kinds.push(kind);
  s.needs.happiness = clamp(s.needs.happiness + (mine ? 14 : rival ? 4 : 9));
  s.needs.energy = clamp(s.needs.energy - 6);
  addXp(s, mine ? 18 : 12);
  addLog(s, k.emoji, `${k.label}: ${info.name}.`);
  recordMemory(s, {
    key: `tour:${info.name}`, category: 'estadio', title: `Tour no ${info.name}`, desc: `${k.label} em ${cityById(info.cityId).name}, num dia sem jogo.`,
    place: cityById(info.cityId).name, art: k.emoji, hue: clubHue(s, info.clubIds[0] ?? s.character.clubId),
    details: [{ label: 'Tour', value: k.label }, { label: 'Quando', value: fmtDate(s.now) }, { label: 'Gasto', value: brl(price) }],
  });
  const caps = [info.capacity, Math.round(info.capacity * 0.8 / 100) * 100, Math.round(info.capacity * 1.3 / 100) * 100].filter((v) => v > 0);
  if (caps.length === 3 && (kind !== 'museu')) {
    const r = R(s);
    const order = caps.map((c) => ({ c, k: r.next() })).sort((a, b) => a.k - b.k).map((x) => x.c);
    pushEvent(s, {
      title: `Pergunta do guia 🎙️`, emoji: '🏟️',
      body: `No meio do tour, o guia pergunta: quantos torcedores cabem no ${info.name}?`,
      options: order.map((c) => ({ label: `${c.toLocaleString('pt-BR')} pessoas`, action: `tour:resp:${c === info.capacity ? 1 : 0}` })),
      data: { stadium: info.name },
    });
  }
  const extra = rival ? ' O guia brinca que você está em casa de rival. Respeito, mas com humor.' : mine ? ' Casa do seu time: arrepia.' : '';
  return ok(`${k.label} no ${info.name} por ${brl(price)}.${extra}`);
}

export function resolveTourEvent(s: GameState, action: string, data?: Record<string, string | number>): string | null {
  if (!action.startsWith('tour:resp:')) return null;
  const right = action.endsWith(':1');
  const e = ensureFanTrip(s).tours[String(data?.stadium ?? '')];
  if (right) {
    s.needs.happiness = clamp(s.needs.happiness + 5);
    addXp(s, 8);
    if (e) e.trivia += 1;
    return 'Acertou! O guia te dá um chaveiro do estádio.';
  }
  return 'Quase! O guia conta a capacidade certa e todo mundo aprende junto.';
}

export function tourStats(s: GameState) {
  const f = ensureFanTrip(s);
  const list = Object.entries(f.tours);
  return { stadiums: list.length, total: list.reduce((a, [, v]) => a + v.count, 0), trivia: list.reduce((a, [, v]) => a + v.trivia, 0), rides: f.rides, friends: f.friends.length, mishaps: f.mishaps };
}
