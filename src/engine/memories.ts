// Memórias de Arquibancada: registro automático dos marcos da trajetória
// do torcedor. Cada memória tem data, ilustração (emoji + cor), descrição
// e detalhes do acontecimento, e vira uma foto na galeria do celular.
import { friendlyName } from './friendlies';
import { venueOf } from './world';
import { ACHIEVEMENTS } from '../data/progression';
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { addMoment, ensurePhone } from './phone';
import { isClassic, isFinal } from './league';
import { ticketPlace } from './stadium';
import { fmtDateTime } from './time';
import type { Fixture, GameState, MemoryCategory, MomentKind, StandMemory, TravelBooking } from './types';
import { notify, uid } from './util';
import { shortName } from './people';

/** Conquistas que não fazem parte da trajetória de torcedor. */
const NOT_FAN = new Set(['primeiro-emprego', 'primeiro-amigo', 'casamento', 'reserva', 'empreendedor']);

const CAT_FOR: Record<string, MemoryCategory> = {
  'primeiro-jogo': 'estadio', 'primeiro-classico': 'estadio', 'primeira-final': 'estadio', 'jogo-fora': 'viagem', '10-jogos': 'estadio', '100-jogos': 'estadio',
  '5-estadios': 'estadio', '10-estadios': 'estadio', 'primeira-viagem': 'viagem', 'primeira-caravana': 'viagem', 'organizador-caravana': 'viagem', 'organizador-veterano': 'viagem', 'primeira-camisa': 'colecao', colecionador: 'colecao',
  torcida: 'clube', 'temporada-completa': 'temporada',
  'campeao-estadual': 'titulo', 'campeao-brasileiro': 'titulo', acesso: 'titulo', rebaixado: 'temporada',
};

const MOMENT_KIND: Record<MemoryCategory, MomentKind> = { estadio: 'estadio', viagem: 'viagem', titulo: 'estadio', colecao: 'colecao', clube: 'selfie', temporada: 'resenha', conquista: 'resenha', redes: 'selfie', vida: 'social' };

export function ensureMemories(s: GameState): StandMemory[] {
  if (!Array.isArray(s.memories)) {
    // save antigo: recupera a trajetória a partir das conquistas já desbloqueadas
    s.memories = [];
    for (const [id, t] of Object.entries(s.achievements ?? {})) {
      const a = ACHIEVEMENTS.find((x) => x.id === id);
      if (!a || NOT_FAN.has(id)) continue;
      s.memories.push({ id: uid(s, 'mem'), key: id, t, category: CAT_FOR[id] ?? (id.includes('turista') || id.includes('passeio') ? 'viagem' : 'conquista'), title: a.name, desc: a.desc, place: '', art: a.emoji, hue: clubHue(s), details: [{ label: 'Registro', value: 'Recuperado das suas conquistas' }] });
    }
    s.memories.sort((a, b) => a.t - b.t);
  }
  return s.memories;
}

export const hasMemory = (s: GameState, key: string) => ensureMemories(s).some((m) => m.key === key);

export function clubHue(s: GameState, clubId = s.character.clubId) {
  const hex = clubById(clubId).colors[0];
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round((h * 60 + 360) % 360);
}

type NewMemory = Omit<StandMemory, 'id' | 't' | 'momentId'> & { t?: number; silent?: boolean };

/** Registra uma memória (uma vez por chave). Devolve a memória criada ou null se já existia. */
export function recordMemory(s: GameState, m: NewMemory): StandMemory | null {
  const list = ensureMemories(s);
  if (list.some((x) => x.key === m.key)) return null;
  const { silent, ...rest } = m;
  const mem: StandMemory = { ...rest, id: uid(s, 'mem'), t: m.t ?? s.now };
  if (!silent) {
    ensurePhone(s);
    addMoment(s, MOMENT_KIND[m.category], m.title, m.place || cityById(s.location.cityId).name, m.art, m.hue, 2);
    mem.momentId = s.phone.gallery[0]?.id;
    notify(s, `Memória de Arquibancada ${m.art}`, `${m.title}. Veja em Perfil › Memórias.`, 'sucesso');
  }
  list.push(mem);
  return mem;
}

/** Chamado ao desbloquear uma conquista: guarda como memória se ainda não houver uma mais detalhada
 *  (sem foto nova nem aviso extra: a conquista já avisa). */
export function memoryFromAchievement(s: GameState, id: string) {
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  if (!a || NOT_FAN.has(id)) return;
  recordMemory(s, { key: id, category: CAT_FOR[id] ?? (id.includes('turista') || id.includes('passeio') || id === 'cidade-completa' || id === 'gastronomo' || id === 'lembrancas-10' ? 'viagem' : 'conquista'), title: a.name, desc: a.desc, place: cityById(s.location.cityId).name, art: a.emoji, hue: clubHue(s), details: [{ label: 'Conquista', value: `${a.name} (+${a.xp} XP)` }], silent: true });
}

const compLabel = (f: Fixture) =>
  f.comp === 'amistoso' ? `${friendlyName(f)}${f.stage ? ` — ${f.stage}` : ''}` : f.comp === 'intercontinental' ? `Intercontinental — ${f.stage}` : f.comp === 'mundial' ? `Mundial de Clubes${f.stage ? ` — ${f.stage}` : `, grupo ${f.group}`}` : f.comp === 'libertadores' || f.comp === 'sulamericana' ? `${f.comp === 'libertadores' ? 'Libertadores' : 'Sul-Americana'}${f.stage ? ` — ${f.stage}` : `, rodada ${f.round}`}` : f.comp === 'supercopa' ? 'Supercopa do Brasil' : f.comp === 'recopa' ? `Recopa Sul-Americana${f.leg ? (f.leg === 1 ? ' — ida' : ' — volta') : ''}` : f.comp === 'copa' ? `Copa${f.stage ? ` — ${f.stage}` : ''}` : f.comp === 'estadual' ? `Estadual${f.stage ? ` — ${f.stage}` : ''}` : f.comp === 'serie-b' ? `Série B, rodada ${f.round}` : `Brasileirão, rodada ${f.round}`;

/** Jogo assistido no estádio: primeiro jogo, clássico, final, título, estádio novo, marcos. */
export function memoriesOnStadiumGame(s: GameState, f: Fixture, result: 'V' | 'E' | 'D', newStadium: boolean) {
  const my = s.character.clubId;
  const fan = s.fan;
  const home = clubById(f.home);
  const away = clubById(f.away);
  const venue = venueOf(f);
  const opp = f.home === my ? away : home;
  const score = `${home.short} ${f.hg} x ${f.ag} ${away.short}${f.pens ? ` (pên. ${f.pens[0]}x${f.pens[1]})` : ''}`;
  const t = s.tickets.find((x) => x.fixtureId === f.id && x.status === 'usado');
  const comp = t ? t.companions.map((id) => shortName(s.people.find((p) => p.id === id))).filter(Boolean).join(', ') : '';
  const resTxt = result === 'V' ? 'Vitória' : result === 'E' ? 'Empate' : 'Derrota';
  const details = [
    { label: 'Partida', value: `${home.name} x ${away.name}` },
    { label: 'Placar', value: score },
    { label: 'Resultado', value: resTxt },
    { label: 'Competição', value: compLabel(f) },
    { label: 'Estádio', value: `${venue.stadium} — ${cityById(venue.cityId).name}` },
    { label: 'Data', value: fmtDateTime(f.kickoff) },
    ...(f.attendance ? [{ label: 'Público', value: f.attendance.toLocaleString('pt-BR') }] : []),
    ...(t ? [{ label: 'Lugar', value: `${t.qty}x ${ticketPlace(t)}` }] : []),
    ...(comp ? [{ label: 'Companhia', value: comp }] : []),
  ];
  const hue = clubHue(s);
  const place = venue.stadium;
  const base = { place, hue, details };
  const mood = result === 'V' ? 'e saiu com a vitória' : result === 'E' ? 'e viu um empate' : 'mas saiu com a derrota';
  if (fan.gamesAttended === 1) recordMemory(s, { ...base, key: 'primeiro-jogo', category: 'estadio', art: '🏟️', title: 'Primeiro jogo no estádio', desc: `A primeira vez na arquibancada: ${score} no ${place}. Você cantou do começo ao fim ${mood}.` });
  if (isClassic(f) && fan.classicsAttended === 1) recordMemory(s, { ...base, key: 'primeiro-classico', category: 'estadio', art: '⚔️', title: 'Primeiro clássico presencial', desc: `Clássico contra o ${opp.name} visto de perto: ${score}.` });
  if (isFinal(f) && fan.finalsAttended === 1) recordMemory(s, { ...base, key: 'primeira-final', category: 'estadio', art: '🏆', title: 'Primeira final', desc: `Você estava no ${place} na final contra o ${opp.name}: ${score}.` });
  if (f.home !== my && !f.venue && fan.awayGames === 1) recordMemory(s, { ...base, key: 'jogo-fora', category: 'viagem', art: '🧳', title: 'Primeira vez no setor visitante', desc: `Longe de casa, no meio da torcida adversária: ${score} no ${place}.` });
  if (result === 'V') recordMemory(s, { ...base, key: 'primeira-vitoria', category: 'estadio', art: '🙌', title: 'Primeira vitória no estádio', desc: `Ver o time vencer de perto: ${score}.` });
  const abroad = cityById(venue.cityId).country !== cityById(s.character.homeCityId).country;
  if (f.comp === 'libertadores' || f.comp === 'sulamericana') {
    const name = f.comp === 'libertadores' ? 'Libertadores' : 'Sul-Americana';
    recordMemory(s, { ...base, key: `primeira-${f.comp}`, category: 'estadio', art: f.comp === 'libertadores' ? '⭐' : '🥈', title: `Primeira noite de ${name}`, desc: `O hino da Conmebol tocando e ${score} no ${place}. Arrepio de verdade.` });
  }
  if (f.comp === 'intercontinental' || f.comp === 'mundial') {
    const name = f.comp === 'mundial' ? 'Mundial de Clubes' : 'Copa Intercontinental';
    recordMemory(s, { ...base, key: `primeira-${f.comp}`, category: 'estadio', art: '🌍', title: `Primeira vez num ${f.comp === 'mundial' ? 'Mundial' : 'jogo da Intercontinental'}`, desc: `O hino da FIFA, torcidas do mundo inteiro e ${score} no ${place}. Você estava lá pelo ${name}.` });
  }
  if (abroad) {
    recordMemory(s, { ...base, key: 'primeiro-jogo-exterior', category: 'viagem', art: '🌎', title: 'Primeiro jogo no exterior', desc: `Fora do país, com a camisa do clube: ${score} no ${place} (${cityById(venue.cityId).country}).` });
    recordMemory(s, { ...base, key: `exterior:${venue.cityId}`, category: 'viagem', art: '📍', title: `Jogo em ${cityById(venue.cityId).name}`, desc: `${score} no ${place}, ${cityById(venue.cityId).country}.` });
  }
  if (isFinal(f) && result === 'V') {
    const first = !hasMemory(s, 'primeiro-titulo');
    recordMemory(s, { ...base, key: first ? 'primeiro-titulo' : `titulo:${f.id}`, category: 'titulo', art: '🏆', title: first ? 'Primeiro título presenciado' : `Campeão ${f.comp === 'estadual' ? 'estadual' : f.comp === 'libertadores' ? 'da Libertadores' : f.comp === 'sulamericana' ? 'da Sul-Americana' : f.comp === 'mundial' ? 'do Mundial de Clubes' : f.comp === 'intercontinental' ? 'da Intercontinental' : f.comp === 'supercopa' ? 'da Supercopa do Brasil' : 'da Copa'} ${s.league.season}`, desc: `É CAMPEÃO! Você viu a taça ser levantada no ${place} depois de ${score}.` });
  }
  if (newStadium && fan.gamesAttended > 1) recordMemory(s, { ...base, key: `estadio:${place}`, category: 'estadio', art: '📍', title: `Estádio novo: ${place}`, desc: `Mais um estádio na coleção (${fan.stadiums.length}º). Jogo: ${score}.` });
  for (const n of [10, 50, 100]) {
    if (fan.gamesAttended === n) recordMemory(s, { ...base, key: `${n}-jogos`, category: 'estadio', art: n === 100 ? '💯' : '🎟️', title: `${n} jogos no estádio`, desc: `O ${n}º jogo presencial foi ${score} no ${place}.` });
  }
}

/** Chegada de uma viagem: primeira viagem, primeira viagem para ver o time, caravana, internacional. */
export function memoriesOnArrive(s: GameState, b: TravelBooking) {
  const o = b.option;
  if (o.toCity === s.character.homeCityId) return;
  const from = cityById(o.fromCity);
  const to = cityById(o.toCity);
  const modeTxt = o.mode === 'aviao' ? 'Avião' : o.mode === 'onibus' ? 'Ônibus' : o.mode === 'caravana' ? 'Caravana' : 'Carro';
  const art = o.mode === 'aviao' ? '✈️' : o.mode === 'caravana' ? '🚐' : o.mode === 'onibus' ? '🚌' : '🚗';
  const hours = Math.max(0, (b.actualArrive - b.actualDepart) / 3600_000);
  const f = b.tripTag ? s.league.fixtures.find((x) => x.id === b.tripTag) : undefined;
  const details = [
    { label: 'Trajeto', value: `${from.name} → ${to.name}` },
    { label: 'Transporte', value: `${modeTxt} — ${o.company}${o.code ? ` (${o.code})` : ''}` },
    { label: 'Distância', value: `${Math.round(o.distanceKm)} km` },
    { label: 'Duração', value: `${Math.floor(hours)}h${String(Math.round((hours % 1) * 60)).padStart(2, '0')}${b.delayMin ? ` (atraso de ${b.delayMin} min)` : ''}` },
    ...(b.companions.length ? [{ label: 'Companhia', value: b.companions.map((id) => shortName(s.people.find((p) => p.id === id))).filter(Boolean).join(', ') }] : []),
    ...(f ? [{ label: 'Jogo', value: `${clubById(f.home).name} x ${clubById(f.away).name}` }] : []),
  ];
  const base = { place: `${to.name} – ${to.state}`, hue: 200, details };
  recordMemory(s, { ...base, key: 'primeira-viagem', category: 'viagem', art, title: 'Primeira viagem', desc: `De ${from.name} para ${to.name} de ${modeTxt.toLowerCase()}. O mundo do torcedor ficou maior.` });
  if (f) recordMemory(s, { ...base, key: 'primeira-viagem-jogo', category: 'viagem', art: '🧳', title: 'Primeira viagem para acompanhar o time', desc: `Pegou a estrada (ou o céu) até ${to.name} só para ver ${clubById(f.home).short} x ${clubById(f.away).short}.` });
  if (o.mode === 'caravana') recordMemory(s, { ...base, key: 'primeira-caravana', category: 'viagem', art: '🚐', title: 'Primeira caravana', desc: `Viagem com a torcida até ${to.name}, com cantoria no caminho.` });
  if (to.country && to.country !== s.character.country) recordMemory(s, { ...base, key: 'primeira-internacional', category: 'viagem', art: '🌎', title: 'Primeira viagem internacional', desc: `Passaporte carimbado: ${to.name}, ${to.country}.` });
}

/** Primeira camisa (comprada ou ganhada). */
export function memoryOnShirt(s: GameState, name: string, price: number, how: string) {
  recordMemory(s, { key: 'primeira-camisa', category: 'colecao', art: '👕', title: 'Primeira camisa', desc: `${name}. ${how}`, place: cityById(s.location.cityId).name, hue: clubHue(s), details: [{ label: 'Item', value: name }, { label: 'Valor', value: price ? `R$ ${price.toFixed(2).replace('.', ',')}` : 'presente' }] });
}

/** Encerramento de temporada marcante (título do clube, muitos jogos ou temporada inteira acompanhada). */
export function memoryOnSeason(s: GameState, season: number, info: { pos: number; pts: number; division: 'A' | 'B' | 'C' | 'D'; champion: boolean; cup: boolean; estadual: boolean; promoted: boolean; relegated: boolean; attended: number; followed: number }) {
  const club = clubById(s.character.clubId);
  if (!info.champion && !info.cup && !info.estadual && !info.promoted && !info.relegated && info.attended < 10 && info.followed < 30) return;
  const titles = [info.champion && `${info.division === 'A' ? 'Brasileirão' : `Série ${info.division}`} ${season}`, info.cup && `Copa ${season}`, info.estadual && `Estadual ${season}`].filter(Boolean).join(', ');
  const extra = info.promoted ? ' Ainda veio o acesso para a Série A!' : info.relegated ? ' O time caiu para a Série B, mas você seguiu junto.' : '';
  recordMemory(s, {
    key: `temporada:${season}`, category: titles || info.promoted ? 'titulo' : 'temporada', art: titles ? '🏆' : info.promoted ? '🎉' : info.relegated ? '💔' : '📅', hue: clubHue(s), place: club.stadium,
    title: titles ? `Temporada histórica ${season}: campeão!` : info.promoted ? `Temporada ${season}: acesso à Série A!` : info.relegated ? `Temporada ${season}: a queda` : `Temporada ${season} acompanhada de perto`,
    desc: (titles ? `O ${club.name} conquistou ${titles} e você acompanhou tudo.` : `Você acompanhou ${info.followed} jogos e foi a ${info.attended} no estádio.`) + extra,
    details: [
      { label: `Posição na Série ${info.division}`, value: `${info.pos}º (${info.pts} pts)` },
      { label: 'Jogos acompanhados', value: String(info.followed) },
      { label: 'Jogos no estádio', value: String(info.attended) },
      ...(titles ? [{ label: 'Títulos', value: titles }] : []),
    ],
  });
}
