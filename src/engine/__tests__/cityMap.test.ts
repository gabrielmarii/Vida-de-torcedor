import { describe, expect, it } from 'vitest';
import { cineText, cityLight, cityPlaces, homeMatchToday, whereInCity } from '../cityMap';
import { createGame } from '../newGame';
import { HOUR, MIN, mk, startOfDay } from '../time';

const mkG = (jobId: string | null = null) => createGame({ firstName: 'D', lastName: 'T', birth: mk(1998, 5, 20), homeCityId: 'itapetininga', country: 'Brasil', avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'medio', jobId, personality: 'equilibrado', education: 'medio' } as never);
const nextHome = (g: ReturnType<typeof mkG>) => g.league.fixtures.filter((f) => f.home === 'corinthians' && !f.played && f.kickoff > g.now).sort((a, b) => a.kickoff - b.kickoff)[0];

describe('cidade viva', () => {
  it('mostra os seis lugares e não altera o save', () => {
    const g = mkG();
    const before = JSON.stringify(g);
    expect(cityPlaces(g).map((p) => p.id)).toEqual(['casa', 'trabalho', 'boteco', 'mercado', 'estadio', 'praca']);
    expect(JSON.stringify(g)).toBe(before);
  });
  it('luz acompanha a hora e o estádio acende em noite de jogo em casa', () => {
    const g = mkG();
    const f = nextHome(g);
    const d = startOfDay(f.kickoff);
    f.kickoff = d + 21 * HOUR;
    for (const x of g.league.fixtures) if (x !== f && (x.home === 'corinthians' || x.away === 'corinthians') && x.kickoff < f.kickoff) x.played = true;
    g.now = d + 10 * HOUR; expect(cityLight(g)).toBe('dia');
    g.now = d + 17 * HOUR; expect(cityLight(g)).toBe('tarde');
    g.now = d + 19 * HOUR + 30 * MIN; expect(cityLight(g)).toBe('jogo');
    expect(homeMatchToday(g)?.id).toBe(f.id);
    expect(cityPlaces(g).find((p) => p.id === 'estadio')).toMatchObject({ hot: true, status: 'Hoje, 21h00' });
    g.now = d - 2 * HOUR; expect(cityLight(g)).toBe('noite');
  });
  it('fome, sono e desemprego aparecem no mapa', () => {
    const g = mkG();
    g.job = null; g.needs.energy = 10;
    const p = cityPlaces(g);
    expect(p[0]).toMatchObject({ hot: true, status: 'Você precisa dormir' });
    expect(p[1].status).toBe('Procure uma vaga');
  });
  it('marcador some quando o personagem está em outra cidade', () => {
    const g = mkG();
    expect(whereInCity(g)).not.toBeNull();
    g.location.cityId = 'sao-paulo';
    expect(whereInCity(g)).toBeNull();
  });
  it('cenas usam os dados reais da partida', () => {
    const g = mkG();
    const f = nextHome(g);
    expect(cineText(g, f, 'chegada').line).toContain('Corinthians x ');
    f.hg = 2; f.ag = 1;
    expect(cineText(g, f, 'festa').kicker).toMatch(/2 x 1/);
    expect(cineText(g, f, 'gol', { text: 'Gol de Fulano', score: [1, 0] })).toMatchObject({ line: 'Gol de Fulano', title: 'GOOOOOL!' });
  });
});
