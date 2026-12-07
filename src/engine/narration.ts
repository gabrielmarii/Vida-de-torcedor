// "O que estou fazendo agora": descreve a situação atual do personagem
// com progresso e uma narração que muda conforme o tempo passa.

import { venueOf } from './world';
import { cityById } from '../data/cities';
import { clubById } from '../data/clubs';
import { housingById } from '../data/lifestyle';
import { liveFixture } from './live';
import { createRng, hashSeed } from './rng';
import { statusAt, stayAt } from './sim';
import { DAY, HOUR, MIN, fmtTime, hourOf, startOfDay } from './time';
import { nextRoadStop } from './roadStops';
import type { GameState } from './types';
import { workWindowAt } from './work';
import { suggestion, tourNarration } from './tourism';
import { spotById } from '../data/attractions';
import { matchDayNow } from './matchDay';

export interface NowInfo {
  kind: string;
  emoji: string;
  title: string;
  place: string;
  start?: number;
  end?: number;
  line: string; // narração do momento
  tone: 'work' | 'sleep' | 'travel' | 'match' | 'social' | 'free' | 'alert';
  skippable: boolean; // dá para "pular" até o fim
}

const NARR: Record<string, string[]> = {
  trabalho: ['O e-mail não para de chegar.', 'Reunião rápida com a equipe sobre as metas da semana.', 'Um colega puxa assunto sobre o último jogo.', 'Você confere a tabela escondido entre uma tarefa e outra.', 'O café da copa acabou de sair.', 'O chefe passa e pergunta como está o relatório.'],
  bico: ['Mais um pedido na tela. O dia rende.', 'Você confere o ganho acumulado e sorri.', 'Cansaço batendo, mas a meta do dia está perto.', 'Um cliente deixa uma avaliação cinco estrelas.', 'Você pensa em quanto falta para a meta de economia.'],
  'trabalho-fim': ['Falta pouco para bater o ponto.', 'Você já está arrumando as coisas para ir embora.'],
  sono: ['Zzz… você sonha com um gol no último minuto.', 'Sono pesado. O celular está no silencioso.', 'Você vira de lado e puxa o cobertor.', 'Lá fora, a cidade está em silêncio.'],
  'sono-hotel': ['A cama do hotel até que é confortável.', 'O ar-condicionado do quarto faz um barulhinho constante.'],
  'sono-ruim': ['Sem hospedagem, você cochila como dá. O pescoço reclama.', 'Banco duro, sono picado.'],
  aviao: ['O comissário passa com o carrinho de lanches.', 'Turbulência leve. Aviso de apertar os cintos.', 'Pela janela, só nuvens.', 'Você baixa o episódio de um podcast de futebol.', 'O piloto anuncia o início da descida.'],
  onibus: ['O ônibus segue pela rodovia, a paisagem passa rápido.', 'Parada rápida no posto: pão de queijo e café.', 'O motorista reduz na serra.', 'Alguém na poltrona da frente ronca alto.', 'Você vê outros torcedores com a camisa do time no ônibus.'],
  carro: ['A playlist do carro toca o hino do clube.', 'Pedágio à frente, separe o cartão.', 'O GPS avisa: trânsito lento em 3 km.', 'Parada para abastecer e esticar as pernas.'],
  caravana: ['A caravana vai cantando o caminho todo.', 'Bandeiras penduradas nas janelas do ônibus.', 'O organizador confere a lista de presença.', 'Batucada no fundo do ônibus.'],
  compras: ['Carrinho na mão, lista no celular.', 'Você compara o preço do quilo nas prateleiras.', 'Fila no caixa: só um aberto, como sempre.', 'Promoção de leve 3 pague 2. Vale a pena?'],
  refeicao: ['O cheiro da comida enche a casa.', 'Você come com calma, sem pressa.', 'Uma refeição caprichada para recarregar as energias.'],
  lazer: ['Um momento só seu para desligar.', 'O estresse vai baixando aos poucos.', 'Você nem lembra do trabalho agora.'],
  social: ['A conversa flui, risadas na mesa.', 'Alguém relembra aquele jogo histórico.', 'Vocês combinam de ir juntos ao próximo jogo.', 'Brinde ao time!'],
  familia: ['Almoço de família: a mãe insiste para repetir o prato.', 'O tio torce para o rival e provoca.', 'Vocês olham fotos antigas de jogos no estádio.'],
  estudo: ['Caderno aberto, café do lado.', 'Uma matéria difícil, mas você está pegando o jeito.', 'Você revisa as anotações da aula.'],
  negocio: ['Você confere o caixa do negócio.', 'Um fornecedor liga para negociar preço.', 'Clientes chegando, o movimento está bom.'],
  locadora: ['O atendente confere a CNH e o cartão.', 'Vistoria: você fotografa cada risquinho do carro.', 'Contrato assinado, chave na mão.', 'O funcionário confere o tanque e a quilometragem.'],
  oficina: ['O mecânico levanta o carro no elevador.', 'Troca de óleo, filtros e uma olhada nos freios.'],
  mudanca: ['Caixas para todo lado.', 'O caminhão de mudança chegou.'],
  hospital: ['O soro pinga devagar.', 'A enfermeira passa para medir a pressão.'],
  'bar-jogo': ['A mesa está reservada, a TV ligada no canal do jogo.', 'Os amigos chegam um a um.'],
  livre: ['Você está de bobeira em casa.', 'Que tal ver o que tem para fazer na agenda?', 'Dia tranquilo por enquanto.', 'Você rola o feed e só vê notícia do time.'],
  'livre-fora': ['Você passeia pela cidade e conhece o bairro.', 'Tempo livre para explorar a cidade.', 'Você encontra outros torcedores na rua.'],
  homeoffice: ['Notebook aberto, foco total: você avança na meta de horas.', 'Reunião online, e-mails e entregas: o expediente é seu.', 'Você trabalha no seu ritmo, sem trânsito nem relógio de ponto.'],
  ocupado: ['Você está ocupado com isso agora.'],
};

const ACT_EMOJI: Record<string, string> = {
  sono: '😴', homeoffice: '💻', refeicao: '🍽️', compras: '🛒', lazer: '🎯', social: '🍻', familia: '👨‍👩‍👧', estudo: '📚', negocio: '🏪', oficina: '🔧', mudanca: '📦',
  hospital: '🏥', locadora: '🔑', 'bar-jogo': '🍻', estadio: '🏟️', consulta: '🩺', pessoal: '📌', curso: '📚', torcida: '🥁', folga: '🌴', bico: '💸', ferias: '🏖️',
};

function line(key: string, t: number, salt = '') {
  const list = NARR[key] ?? NARR.ocupado;
  const r = createRng(hashSeed('narr', key, salt, Math.floor(t / (20 * MIN))));
  return list[Math.floor(r.next() * list.length)];
}

function periodo(t: number) {
  const h = hourOf(t);
  return h < 6 ? 'madrugada' : h < 12 ? 'manhã' : h < 18 ? 'tarde' : 'noite';
}

/** Clima simulado (determinístico por cidade e dia). */
export function weatherOf(cityId: string, t: number) {
  const r = createRng(hashSeed('clima', cityId, startOfDay(t)));
  const base = 18 + r.next() * 14;
  const h = hourOf(t);
  const temp = Math.round(base + Math.sin(((h - 9) / 24) * Math.PI * 2) * 4);
  const rain = r.chance(0.25);
  const night = h >= 19 || h < 6;
  const icon = rain ? '🌧️' : night ? '🌙' : r.chance(0.35) ? '⛅' : '☀️';
  return { temp, icon, text: rain ? 'chuva' : night ? 'noite' : 'tempo bom' };
}

export function describeNow(s: GameState): NowInfo {
  const t = s.now;
  const city = cityById(s.location.cityId);
  const home = s.location.cityId === s.character.homeCityId;
  const where = home ? `Em casa • ${city.name}` : `${city.name}`;
  const live = liveFixture(s);
  if (live) {
    const entry = s.matchLog.find((e) => e.fixtureId === live.id);
    const how = entry?.how ?? 'tv';
    const vs = `${clubById(live.home).short} x ${clubById(live.away).short}`;
    const title = how === 'estadio' ? `No ${venueOf(live).stadium}: ${vs}` : how === 'bar' ? `Vendo ${vs} no bar` : how === 'tv' ? `Assistindo ${vs} na TV` : `Acompanhando ${vs} pelo celular`;
    return { kind: 'jogo', emoji: how === 'estadio' ? '🏟️' : how === 'bar' ? '🍻' : how === 'tv' ? '📺' : '📱', title, place: where, start: live.kickoff, end: live.kickoff + 112 * MIN, line: 'Jogo ao vivo! Toque para ver os lances.', tone: 'match', skippable: false };
  }
  if (s.location.transit) {
    const b = s.bookings.find((x) => x.id === s.location.transit);
    if (b) {
      const o = b.option;
      const mode = o.mode;
      const next = nextRoadStop(b);
      const verb = mode === 'aviao' ? 'Voando' : mode === 'carro' ? 'Dirigindo' : mode === 'caravana' ? 'Na caravana' : 'De ônibus';
      return {
        kind: 'viagem', emoji: { aviao: '✈️', onibus: '🚌', carro: '🚗', caravana: '🚐' }[mode],
        title: `${verb} para ${cityById(o.toCity).name}`,
        place: `${o.company}${o.code ? ` • ${o.code}` : ''} • ${o.fromTerminal.split(' ')[0]} → ${o.toTerminal.split(' ')[0]}`,
        start: b.actualDepart, end: b.actualArrive, line: line(mode, t, b.id) + (next ? ` Próxima parada: ${next.stop.name}, às ${fmtTime(next.at)}.` : ''), tone: 'travel', skippable: true,
      };
    }
  }
  const st = statusAt(s);
  if (s.activity && s.activity.until > t) {
    const a = s.activity;
    const k = a.kind;
    const key = NARR[k] ? k : a.kind === 'consulta' ? 'lazer' : 'ocupado';
    const md = matchDayNow(s);
    if (md) return md;
    if (k === 'passeio' && a.ref) {
      const sp = spotById(a.ref);
      const tn = tourNarration(s, a.ref, a.start, a.until);
      return {
        kind: 'passeio', emoji: sp?.emoji ?? '📸', title: a.label, place: `${tn.phase ? `${tn.phase} • ` : ''}${city.name}`, start: a.start, end: a.until,
        line: tn.line, tone: 'social', skippable: true,
      };
    }
    return {
      kind: k, emoji: ACT_EMOJI[k] ?? '⏳', title: a.label, place: where, start: a.start, end: a.until,
      line: k === 'sono' ? line(home ? 'sono' : stayAt(s, s.location.cityId, t) ? 'sono-hotel' : 'sono-ruim', t) : line(key, t, a.label),
      tone: k === 'sono' ? 'sleep' : k === 'homeoffice' ? 'work' : k === 'estadio' ? 'match' : k === 'social' || k === 'familia' || k === 'bar-jogo' ? 'social' : 'free',
      skippable: !!a.timed || k === 'hospital',
    };
  }
  if (st.status === 'trabalho' && s.job) {
    const w = workWindowAt(s, t);
    const end = w?.window[1];
    const nearEnd = end && end - t < 45 * MIN;
    return {
      kind: 'trabalho', emoji: '💼', title: `${w?.overtime ? 'Hora extra' : 'Trabalhando'} • ${s.job.title}`, place: `${s.job.company}`,
      start: w?.window[0], end, line: line(nearEnd ? 'trabalho-fim' : 'trabalho', t, s.job.company), tone: 'work', skippable: true,
    };
  }
  if (st.absentFromWork) {
    return { kind: 'falta', emoji: '⚠️', title: 'Faltando ao trabalho', place: where, line: 'Seu chefe vai notar a ausência.', tone: 'alert', skippable: false };
  }
  if (st.status === 'sono') {
    const h = hourOf(t);
    const wake = startOfDay(t) + (h >= 12 ? DAY : 0) + 7 * HOUR;
    const sleepStart = startOfDay(t) - (h < 12 ? DAY : 0) + 23 * HOUR;
    const hotel = !home && stayAt(s, s.location.cityId, t);
    return {
      kind: 'sono', emoji: '😴', title: 'Dormindo', place: home ? `${housingById(s.housingId).name}` : hotel ? hotel.name : `Sem hospedagem • ${city.name}`,
      start: Math.min(sleepStart, t), end: Math.max(wake, t + 15 * MIN), line: line(home ? 'sono' : hotel ? 'sono-hotel' : 'sono-ruim', t), tone: 'sleep', skippable: true,
    };
  }
  const hotel = !home ? stayAt(s, s.location.cityId, t) : null;
  const tip = !home ? suggestion(s) : null;
  return {
    kind: 'livre', emoji: home ? '🏠' : '🧭', title: home ? `Tempo livre • ${periodo(t)}` : `Livre em ${city.name}`,
    place: hotel ? hotel.name : where, line: tip ? `Dica: ${tip.emoji} ${tip.name} está aberto agora. Veja em Viagens › Passeios.` : line(home ? 'livre' : 'livre-fora', t), tone: 'free', skippable: false,
  };
}
