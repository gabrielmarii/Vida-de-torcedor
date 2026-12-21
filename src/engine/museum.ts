// Meu museu: reúne, em salas, as conquistas e lembranças que o jogador viveu no jogo.
// Somente leitura: tudo vem de dados que o jogo já grava (Estante, jogos vistos, memórias, viagens, ingressos...).

import { BRA_F, BRA_M } from '../data/nations';
import type { Fixture, GameState } from './types';
import type { TicketStub } from './ticketStub';
import type { TitleKey } from '../data/titles';
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { ACHIEVEMENTS, fanLevel } from '../data/progression';
import { DWELLINGS } from '../data/housing';
import { clubTitles } from './titles';
import { compName, isFinal } from './league';
import { venueOf } from './world';
import { myResult } from './stats';
import { ageAt, fmtDate } from './time';
import { brl } from './util';

export type RoomId = 'trofeus' | 'jogos' | 'marcos' | 'viagens' | 'ingressos' | 'colecao' | 'memorias' | 'medalhas';

export interface ExhibitLine { label: string; value: string }
export interface Exhibit {
  id: string;
  art: string;
  title: string;
  sub?: string;
  /** quando aconteceu (ordena a sala; mais recente primeiro) */
  t?: number;
  hue: number;
  lines: ExhibitLine[];
  /** descrição curta no modal */
  text?: string;
  trophy?: TitleKey;
  stub?: TicketStub;
  /** gols do jogo (reviver o jogo com os lances gravados) */
  replay?: { minute: number; side: 'home' | 'away'; player: string; type: string }[];
  match?: { id: string; home: string; away: string; hg: number; ag: number; pens?: [number, number] };
  /** id da foto na galeria do celular */
  momentId?: string;
}
export interface Room { id: RoomId; name: string; emoji: string; blurb: string; hue: number; exhibits: Exhibit[] }
export interface MuseumReport { rooms: Room[]; total: number; visited: number; hero: { label: string; value: string }[] }

const MAX_MATCHES = 30;

const scoreTxt = (f: Fixture) => `${clubById(f.home).name} ${f.hg} x ${f.ag} ${clubById(f.away).name}${f.pens ? ` (${f.pens[0]}-${f.pens[1]} pên.)` : ''}`;

/** Finais que o meu time GANHOU (títulos conquistados no jogo), com os gols gravados. */
export function featuredMatches(s: GameState): Exhibit[] {
  const log = new Map((s.matchLog ?? []).map((m) => [m.fixtureId, m]));
  const won = s.league.fixtures.filter((f) => f.played && isFinal(f) && myResult(s, f) === 'V').sort((a, b) => a.kickoff - b.kickoff);
  const out: Exhibit[] = [];
  for (const f of won) {
    const m = log.get(f.id);
    const why = ['Final vencida'];
    const v = venueOf(f);
    const stadium = `${v.stadium}, ${cityById(v.cityId).name}`;
    out.push({
      id: `jogo:${f.id}`, art: '🏆', title: scoreTxt(f), sub: `${why.join(' • ')} • ${compName(f)}`,
      t: f.kickoff, hue: 140,
      lines: [
        { label: 'Competição', value: compName(f) + (f.stage ? ` • ${f.stage}` : '') },
        { label: 'Data', value: fmtDate(f.kickoff) },
        { label: 'Local', value: stadium },
        ...(f.attendance ? [{ label: 'Público', value: f.attendance.toLocaleString('pt-BR') }] : []),
        ...(m && m.how !== 'perdeu' ? [{ label: 'Como vi', value: { estadio: 'No estádio', tv: 'Na TV', bar: 'No bar', radio: 'No rádio' }[m.how] }] : []),
        { label: 'Resultado', value: 'Título do meu time' },
      ],
      replay: (f.events ?? []).filter((e) => e.type === 'gol' || e.type === 'penalti').map((e) => ({ minute: e.minute, side: e.side, player: e.player, type: e.type })),
      match: { id: f.id, home: f.home, away: f.away, hg: f.hg, ag: f.ag, pens: f.pens },
    });
  }
  return out.reverse().slice(0, MAX_MATCHES);
}

function lifeMarks(s: GameState): Exhibit[] {
  const out: Exhibit[] = [];
  const add = (e: Exhibit) => out.push(e);
  const L = s.life;
  for (const j of s.jobHistory ?? []) add({ id: `emp:${j.from}:${j.company}`, art: '💼', title: `${j.title}`, sub: j.company, t: j.to, hue: 210, lines: [{ label: 'Empresa', value: j.company }, { label: 'De', value: fmtDate(j.from) }, { label: 'Até', value: fmtDate(j.to) }, { label: 'Saída', value: j.reason }] });
  if (s.job) add({ id: 'emp:atual', art: '💼', title: s.job.title, sub: `${s.job.company} (atual)`, t: s.now, hue: 210, lines: [{ label: 'Empresa', value: s.job.company }, { label: 'Salário', value: brl(s.job.salary) }] });
  for (const d of L?.diplomas ?? []) add({ id: `dip:${d.degreeId}`, art: '🎓', title: d.name, sub: 'Formatura', t: d.t, hue: 270, lines: [{ label: 'Formado em', value: fmtDate(d.t) }, { label: 'Nota', value: String(Math.round(d.grade)) }] });
  if (L?.marriedAt) add({ id: 'casamento', art: '💍', title: 'Casamento', sub: s.people.find((p) => p.id === s.relationship.partnerId)?.name ?? 'Com a pessoa amada', t: L.marriedAt, hue: 330, lines: [{ label: 'Data', value: fmtDate(L.marriedAt) }] });
  for (const k of s.people.filter((p) => p.role === 'filho')) add({ id: `filho:${k.id}`, art: '👶', title: `Nasceu ${k.name}`, sub: 'Família', t: k.birth, hue: 190, lines: [{ label: 'Nascimento', value: fmtDate(k.birth) }, { label: 'Torce para', value: clubById(L?.kids?.[k.id]?.decided ?? k.clubId).name }] });
  const d = s.home?.dwelling;
  if (d?.owned) add({ id: 'casa', art: '🏠', title: 'Casa própria', sub: DWELLINGS.find((x) => x.id === d.type)?.name, t: d.since, hue: 30, lines: [{ label: 'Cidade', value: cityById(d.cityId).name }, { label: 'Desde', value: fmtDate(d.since) }] });
  for (const p of s.home?.extras ?? []) if (p.owned) add({ id: `imovel:${p.id}`, art: '🏘️', title: `Imóvel em ${cityById(p.cityId).name}`, sub: DWELLINGS.find((x) => x.id === p.type)?.name, t: p.since, hue: 30, lines: [{ label: 'Desde', value: fmtDate(p.since) }] });
  if (s.car) add({ id: 'carro', art: '🚗', title: s.car.name, sub: 'Carro na garagem', t: s.car.boughtAt, hue: 0, lines: [{ label: 'Comprado em', value: fmtDate(s.car.boughtAt) }, { label: 'Rodou', value: `${Math.round(s.car.km).toLocaleString('pt-BR')} km` }] });
  if (s.torcida) add({ id: 'torcida', art: '🥁', title: 'Torcida organizada', sub: 'Filiado', hue: 0, lines: [] });
  if (s.socio) add({ id: 'socio', art: '🪪', title: 'Sócio-torcedor', sub: 'Carteirinha no bolso', hue: 0, lines: [] });
  const lvl = fanLevel(s.fan.xp);
  add({ id: 'nivel', art: '⭐', title: lvl.name, sub: `Nível ${lvl.level} de torcedor`, t: s.now, hue: 45, lines: [{ label: 'XP', value: String(s.fan.xp) }, { label: 'Idade', value: `${ageAt(s.character.birth, s.now)} anos` }] });
  return out.sort((a, b) => (b.t ?? 0) - (a.t ?? 0));
}

function tripExhibits(s: GameState): Exhibit[] {
  const out: Exhibit[] = [];
  for (const e of s.euroTrips ?? []) if (e.status === 'concluido') {
    out.push({ id: `euro:${e.id}`, art: '🇪🇺', title: e.name || 'Eurotrip', sub: `${e.draft.stops.length} cidades`, t: e.draft.start, hue: 220, lines: [{ label: 'Roteiro', value: e.draft.stops.map((x) => cityById(x.cityId)?.name ?? x.cityId).join(' → ') }, ...(e.spent ? [{ label: 'Gasto', value: brl(e.spent) }] : [])] });
  }
  for (const p of s.mundialPasses ?? []) {
    out.push({ id: `mundial:${p.id}`, art: '🌍', title: `Mundial de Clubes ${p.year}`, sub: `${p.fixtureIds.length} jogos no pacote`, hue: 45, lines: [{ label: 'Pacote', value: p.mode === 'time' ? 'Acompanhando meu time' : 'Torcedor do Mundial' }] });
  }
  const stadiums = Object.values(s.voyage?.stadiums ?? {}).sort((a, b) => b.visits - a.visits);
  for (const st of stadiums) {
    out.push({ id: `est:${st.stadium}`, art: '🏟️', title: st.stadium, sub: `${st.visits} visita(s) • ${cityById(st.cityId)?.name ?? ''}`, hue: 150, lines: [{ label: 'Campanha', value: `${st.w}V ${st.d}E ${st.l}D` }, { label: 'Gols', value: `${st.gf} pró` }] });
  }
  const countries = s.fan.countries ?? [];
  if (countries.length) out.unshift({ id: 'passaporte', art: '🛂', title: 'Passaporte carimbado', sub: `${countries.length} país(es)`, hue: 200, lines: [{ label: 'Países', value: countries.join(', ') }] });
  const cities = Object.entries(s.voyage?.cities ?? {});
  if (cities.length) out.unshift({ id: 'cidades', art: '📍', title: 'Cidades visitadas', sub: `${cities.length} cidade(s)`, hue: 180, lines: [{ label: 'Cidades', value: cities.map(([id]) => cityById(id)?.name ?? id).slice(0, 40).join(', ') }] });
  const km = (s.bookings ?? []).filter((b) => b.status === 'concluida').reduce((a, b) => a + b.option.distanceKm, 0);
  if (km > 0) out.unshift({ id: 'km', art: '🧭', title: `${Math.round(km).toLocaleString('pt-BR')} km rodados`, sub: `${(km / 40075).toFixed(2)}x a volta ao mundo`, hue: 30, lines: [] });
  return out;
}

export function buildMuseum(s: GameState): MuseumReport {
  const me = s.character.clubId;
  const club = clubById(me);
  const titles = clubTitles(s, me);
  const selecao = [BRA_M, BRA_F].flatMap((id) => clubTitles(s, id).map((t) => ({ ...t, label: `${t.label}${id === BRA_F && t.key !== 'copa-feminina' ? ' (fem.)' : ''} • Seleção`, id })));
  const trofeus: Exhibit[] = [...titles.map((t) => ({ ...t, id: undefined as string | undefined })), ...selecao].map((t) => ({
    id: `tit:${t.id ?? ''}${t.key}`, art: '🏆', title: `${t.label} ×${t.total}`, sub: `Último: ${t.latest}`, t: t.latest, hue: 45, trophy: t.key,
    lines: [{ label: 'Anos', value: t.years.join(', ') }],
  }));
  const jogos = featuredMatches(s);
  const marcos = lifeMarks(s);
  if (s.lenda?.statue) marcos.unshift({ id: 'lenda:estatua', art: '🗿', title: `Estátua de ${s.character.firstName}`, sub: 'Museu do clube', t: s.lenda.statue.at, hue: 45, text: s.lenda.statue.plaque, lines: [{ label: 'Pose', value: s.lenda.statue.pose }] });
  if (s.lenda?.doneAt !== undefined) marcos.unshift({ id: 'lenda:fim', art: '🏆', title: 'Lenda do Torcedor', sub: 'Salão da Fama', t: s.lenda.doneAt, hue: 45, text: 'Todas as metas cumpridas.', lines: [] });
  const viagens = tripExhibits(s);
  const ingressos: Exhibit[] = (s.inventory ?? []).filter((i) => i.category === 'ingresso' && i.stub).map((i) => ({
    id: `ing:${i.id}`, art: '🎫', title: i.name, sub: fmtDate(i.acquiredAt), t: i.acquiredAt, hue: 40, stub: i.stub, lines: [{ label: 'Guardado em', value: fmtDate(i.acquiredAt) }],
  })).sort((a, b) => (b.t ?? 0) - (a.t ?? 0));
  const COL: Record<string, string> = { camisa: '👕', cachecol: '🧣', bola: '⚽', autografo: '✍️', foto: '🖼️', historico: '📜', lembranca: '🧿', oficial: '🏷️' };
  const colecao: Exhibit[] = (s.inventory ?? []).filter((i) => COL[i.category]).map((i) => ({
    id: `col:${i.id}`, art: COL[i.category], title: i.name, sub: i.shirt ? `${i.shirt.rarity} • ${i.shirt.kind}` : i.category, t: i.acquiredAt, hue: i.shirt && i.shirt.rarity !== 'comum' ? 45 : 20,
    lines: [{ label: 'Adquirido', value: fmtDate(i.acquiredAt) }, ...(i.shirt ? [{ label: 'Time', value: `${i.shirt.teamName} ${i.shirt.season}` }, { label: 'Tipo', value: i.shirt.kind }, { label: 'Raridade', value: i.shirt.rarity }, { label: 'Tamanho', value: i.shirt.size }, { label: 'Estado', value: `${i.shirt.condition}%` }, ...(i.shirt.signedBy ? [{ label: 'Autógrafo', value: i.shirt.signedBy }] : [])] : []), ...(i.value ? [{ label: 'Valor', value: brl(i.value) }] : []), ...(i.note ? [{ label: 'Nota', value: i.note }] : [])],
  })).sort((a, b) => (b.t ?? 0) - (a.t ?? 0));
  const memorias: Exhibit[] = (s.memories ?? []).map((m) => ({
    id: `mem:${m.id}`, art: m.art, title: m.title, sub: m.place || undefined, t: m.t, hue: m.hue, text: m.desc, lines: m.details, momentId: m.momentId,
  })).sort((a, b) => (b.t ?? 0) - (a.t ?? 0));
  const unlocked = ACHIEVEMENTS.filter((a) => s.achievements?.[a.id]);
  const medalhas: Exhibit[] = unlocked.map((a) => ({
    id: `med:${a.id}`, art: a.emoji, title: a.name, sub: fmtDate(s.achievements[a.id]), t: s.achievements[a.id], hue: 45, text: a.desc, lines: [{ label: 'XP', value: `+${a.xp}` }],
  })).sort((a, b) => (b.t ?? 0) - (a.t ?? 0));

  const rooms: Room[] = [
    { id: 'trofeus', name: 'Sala dos Troféus', emoji: '🏆', blurb: `Taças do ${club.name} conquistadas na sua era.`, hue: 45, exhibits: trofeus },
    { id: 'jogos', name: 'Sala das Finais Ganhas', emoji: '⚽', blurb: 'Só as finais que seu time ganhou, com os gols gravados.', hue: 140, exhibits: jogos },
    { id: 'marcos', name: 'Sala da Minha Vida', emoji: '🌟', blurb: 'Empregos, formatura, casamento, filhos, casa e carro.', hue: 300, exhibits: marcos },
    { id: 'viagens', name: 'Sala das Viagens', emoji: '🌍', blurb: 'Estádios, cidades, países e grandes roteiros.', hue: 200, exhibits: viagens },
    { id: 'ingressos', name: 'Sala dos Ingressos', emoji: '🎫', blurb: 'Os ingressos de lembrança que você guardou.', hue: 20, exhibits: ingressos },
    { id: 'colecao', name: 'Sala da Coleção', emoji: '👕', blurb: 'Camisas, cachecóis, bolas e autógrafos.', hue: 350, exhibits: colecao },
    { id: 'memorias', name: 'Sala das Memórias', emoji: '📖', blurb: 'Os momentos de arquibancada em forma de polaroid.', hue: 260, exhibits: memorias },
    { id: 'medalhas', name: 'Sala das Medalhas', emoji: '🎖️', blurb: `${unlocked.length} de ${ACHIEVEMENTS.length} conquistas desbloqueadas.`, hue: 55, exhibits: medalhas },
  ];
  const total = rooms.reduce((a, r) => a + r.exhibits.length, 0);
  const hero = [
    { label: 'Peças no acervo', value: String(total) },
    { label: 'Títulos', value: String([...titles, ...selecao].reduce((a, t) => a + t.total, 0)) },
    { label: 'Jogos marcantes', value: String(jogos.length) },
    { label: 'Medalhas', value: `${unlocked.length}/${ACHIEVEMENTS.length}` },
  ];
  return { rooms, total, visited: rooms.filter((r) => r.exhibits.length).length, hero };
}
