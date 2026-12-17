// Cartão de estatísticas da temporada: dados puros (somente leitura) para desenhar a imagem compartilhável.
import type { GameState } from './types';
import { buildStats } from './stats';
import { clubById } from '../data/clubs';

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
