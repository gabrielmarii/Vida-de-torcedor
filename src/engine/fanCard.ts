// Números do torcedor que os amigos veem no ranking online (só leitura).
import type { GameState } from './types';
import { clubTitles, totalTitles } from './titles';

export interface FanStats {
  jogos: number; estadios: number; classicos: number; finais: number; titulos: number; cidades: number; paises: number;
  km: number; conquistas: number; xp: number; temporadas: number;
}

export function fanStats(s: GameState): FanStats {
  const stadiums = new Set([...(s.fan.stadiums ?? []), ...Object.values(s.voyage?.stadiums ?? {}).map((x) => x.stadium)]);
  const km = (s.bookings ?? []).reduce((n, b) => n + (b.status === 'concluida' ? b.option.distanceKm : 0), 0);
  return {
    jogos: s.fan.gamesAttended,
    estadios: stadiums.size,
    classicos: s.fan.classicsAttended,
    finais: s.fan.finalsAttended,
    titulos: totalTitles(clubTitles(s, s.character.clubId)),
    cidades: Object.keys(s.voyage?.cities ?? {}).length,
    paises: (s.fan.countries ?? []).length,
    km: Math.round(km),
    conquistas: Object.keys(s.achievements ?? {}).length,
    xp: Math.round(s.fan.xp),
    temporadas: s.fan.seasonsFollowed,
  };
}

/** O que dá para comparar no ranking. */
export const RANKINGS: { id: keyof FanStats; label: string; unit: string }[] = [
  { id: 'jogos', label: '🏟️ Jogos no estádio', unit: 'jogos' },
  { id: 'estadios', label: '📍 Estádios', unit: 'estádios' },
  { id: 'titulos', label: '🏆 Títulos do time', unit: 'títulos' },
  { id: 'classicos', label: '🔥 Clássicos', unit: 'clássicos' },
  { id: 'finais', label: '🥇 Finais', unit: 'finais' },
  { id: 'km', label: '🧭 Quilômetros', unit: 'km' },
  { id: 'cidades', label: '🌆 Cidades', unit: 'cidades' },
  { id: 'paises', label: '🌎 Países', unit: 'países' },
  { id: 'conquistas', label: '🎖️ Conquistas', unit: 'conquistas' },
  { id: 'xp', label: '⭐ Nível de torcedor', unit: 'XP' },
];
