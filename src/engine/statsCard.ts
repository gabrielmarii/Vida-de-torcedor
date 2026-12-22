// Cartão de estatísticas da temporada: dados puros (somente leitura) para desenhar a imagem compartilhável.
import type { GameState } from './types';
import { buildStats } from './stats';
import { clubById } from '../data/clubs';
import { recapNow } from './lifeUp';
import { hallEntry } from './lenda';
import { brlCompact } from './util';

export interface StatsCardTile { label: string; value: string; sub?: string }
export interface StatsCardData {
  title: string; club: string; short: string; colors: [string, string]; owner: string; season: string;
  tiles: StatsCardTile[]; form: ('V' | 'E' | 'D')[]; footer: string;
}

const find = (r: ReturnType<typeof buildStats>, label: string) => r.sections.flatMap((s) => s.rows).find((x) => x.label === label);

export function buildStatsCard(s: GameState): StatsCardData {
  const r = buildStats(s);
  const club = clubById(s.character.clubId);
  const pick = (label: string, name: string, fmt?: (v: string) => string): StatsCardTile => {
    const row = find(r, label);
    const v = String(row?.value ?? '0');
    return { label: name, value: fmt ? fmt(v) : v, sub: row?.sub };
  };
  const est = Number(find(r, 'Jogos no estádio')?.value ?? 0);
  const tv = Number(find(r, 'Jogos na TV/bar/rádio')?.value ?? 0);
  return {
    title: 'Minha temporada',
    club: club.name, short: club.short, colors: club.colors,
    owner: `${s.character.firstName} ${s.character.lastName}`.trim(),
    season: String(s.league?.season ?? new Date().getFullYear()),
    tiles: [
      { label: 'Jogos vistos', value: String(est + tv), sub: `${est} no estádio · ${tv} TV/bar/rádio` },
      pick('Aproveitamento (jogos que vi)', 'Aproveitamento'),
      pick('Gols do meu time que vi', 'Gols que vi'),
      pick('Títulos do meu time (Estante)', 'Títulos'),
      pick('Estádios visitados', 'Estádios'),
      pick('Viagens concluídas', 'Viagens'),
      pick('Quilômetros rodados', 'Rodados'),
      pick('Gasto com futebol', 'Gasto com futebol'),
    ],
    form: r.form,
    footer: 'Minha Vida, Meu Futebol',
  };
}

const base = (s: GameState, title: string, season: string) => {
  const club = clubById(s.character.clubId);
  return { title, club: club.name, short: club.short, colors: club.colors, owner: `${s.character.firstName} ${s.character.lastName}`.trim(), season, footer: 'Minha Vida, Meu Futebol' };
};

export type CardKind = 'temporada' | 'ano' | 'lenda';

/** Cartão do resumo do ano (último fechado; se não houver, o ano em andamento). */
export function buildYearCard(s: GameState): StatsCardData {
  const recs = Object.values(s.lifeUp?.recaps ?? {}).sort((a, b) => b.year - a.year);
  const r = recs[0] ?? recapNow(s);
  const b = base(s, r ? `Meu ${r.year}` : 'Meu ano', String(r?.year ?? new Date(s.now).getFullYear()));
  const delta = r ? r.netEnd - r.netStart : 0;
  const tiles: StatsCardTile[] = r ? [
    { label: 'Jogos que fui', value: String(r.games) },
    { label: 'Viagens', value: String(r.trips), sub: `${r.newStadiums} estádio(s) novo(s)` },
    { label: 'Ganhei', value: brlCompact(r.income) },
    { label: 'Gastei', value: brlCompact(r.expense) },
    { label: 'Patrimônio', value: `${delta >= 0 ? '+' : '-'}${brlCompact(Math.abs(delta))}`, sub: `agora ${brlCompact(r.netEnd)}` },
    { label: 'Guardado', value: brlCompact(r.savedEnd) },
    { label: 'Amigos novos', value: String(Math.max(0, r.friends)) },
    { label: 'Conquistas', value: String(r.achievements.length), sub: `+${r.xp} XP` },
  ] : [];
  while (tiles.length < 8) tiles.push({ label: '—', value: '0' });
  return { ...b, tiles, form: buildStats(s).form };
}

/** Cartão da lenda: a vida inteira de torcedor numa imagem. */
export function buildLegendCard(s: GameState): StatsCardData {
  const e = hallEntry(s);
  const b = base(s, 'Lenda do Torcedor', `${e.years} ano(s)`);
  const tiles: StatsCardTile[] = [
    { label: 'Jogos no estádio', value: String(e.games) },
    { label: 'Estádios', value: String(e.stadiums) },
    { label: 'Títulos vividos', value: String(e.titles) },
    { label: 'Viagens', value: String(e.trips) },
    { label: 'Memórias', value: String(e.memories) },
    { label: 'Patrimônio', value: brlCompact(e.worth) },
    { label: 'Nota da final', value: e.rating ?? '—', sub: e.final ? 'Final do Mundial' : 'ainda sem final' },
    { label: 'Geração', value: `${e.gen}ª`, sub: e.friends.slice(0, 2).join(', ') || undefined },
  ];
  return { ...b, tiles, form: buildStats(s).form };
}

export const buildCard = (s: GameState, k: CardKind): StatsCardData => k === 'ano' ? buildYearCard(s) : k === 'lenda' ? buildLegendCard(s) : buildStatsCard(s);
