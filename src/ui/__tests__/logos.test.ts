import { describe, expect, it } from 'vitest';
import { ALL_CLUBS } from '../../data/clubs';
import { REGIONAL_CLUBS } from '../../data/brasilClubs';
import { CHAMPIONS_CLUBS } from '../../data/champions';
import { AIRLINES, BUS_COMPANIES } from '../../data/companies';
import { RENTAL_COMPANIES } from '../../data/rentals';
import { BROADCAST_KIND } from '../../engine/league';
import { LIGAS_SEM_ESCUDO } from '../../data/ligasMundo';
import { brandLogo, clubLogo, compLogo, logoCount } from '../logos';

/** Ficaram de fora de propósito (sem arquivo confiável): usam o visual estilizado. */
const NO_CLUB_LOGO = ['fluminense-de-feira', ...LIGAS_SEM_ESCUDO];
const NO_BRAND_LOGO = ['sky', 'transpen', 'crucero', 'pluma', 'ega', 'tap', 'airfrance', 'britishairways', 'iberia', 'ita', 'emirates', 'klm', 'lufthansa', 'ryanair', 'easyjet', 'vueling', 'flixbus', 'flixbus-nac', 'eurostar', 'tgv', 'italo', 'renfe', 'cp', 'db', 'railjet', 'ns', 'avanti'];

describe('logos reais', () => {
  it('todo clube tem escudo real, exceto os da lista de exceções', () => {
    const regional = new Set(REGIONAL_CLUBS.map((c) => c.id));
    const missing = ALL_CLUBS.filter((c) => !regional.has(c.id) && !clubLogo(c.id)).map((c) => c.id);
    expect(missing.sort()).toEqual([...NO_CLUB_LOGO].sort());
  });

  it('clubes regionais (estaduais, C, D) usam o escudo real quando existe e o estilizado quando não', () => {
    const withLogo = REGIONAL_CLUBS.filter((c) => clubLogo(c.id));
    expect(withLogo.length).toBeGreaterThan(25);
    expect(clubLogo('corinthians-sub20')).toBe(clubLogo('corinthians'));
  });

  it('toda emissora usada nas transmissões tem logo', () => {
    for (const name of Object.keys(BROADCAST_KIND)) if (name !== 'Band') expect(brandLogo('tv', name), name).toBeTruthy(); // Band: sem logo (estilizado)
  });

  it('companhias aéreas, viações e locadoras têm logo (menos as exceções)', () => {
    for (const a of AIRLINES) if (!NO_BRAND_LOGO.includes(a.id)) expect(brandLogo('air', a.id), a.id).toBeTruthy();
    for (const b of BUS_COMPANIES) if (!NO_BRAND_LOGO.includes(b.id)) expect(brandLogo('bus', b.id), b.id).toBeTruthy();
    for (const r of RENTAL_COMPANIES) expect(brandLogo('car', r.id), r.id).toBeTruthy();
  });

  it('os clubes da Champions têm escudo real', () => {
    for (const c of CHAMPIONS_CLUBS) expect(clubLogo(c.id), c.id).toBeTruthy();
  });

  it('não há arquivo sobrando sem uso', () => {
    const n = logoCount();
    const noRegional = REGIONAL_CLUBS.filter((c) => !clubLogo(c.id)).length;
    expect(n.clubs).toBe(ALL_CLUBS.length - NO_CLUB_LOGO.length - noRegional);
    expect(n.air + n.bus).toBe(AIRLINES.length + BUS_COMPANIES.length - NO_BRAND_LOGO.length);
  });

  it('competições nacionais, continentais e da FIFA têm logo (estaduais: só o Paulistão)', () => {
    for (const c of ['brasileirao', 'serie-b', 'copa', 'supercopa', 'libertadores', 'sulamericana', 'intercontinental', 'mundial', 'champions']) expect(compLogo(c), c).toBeTruthy();
    expect(compLogo('estadual', 'SP')).toBeTruthy();
    expect(compLogo('estadual', 'RJ')).toBeUndefined();
    expect(compLogo('estadual')).toBeUndefined();
    for (const c of ['premier', 'laliga', 'calcio', 'bundesliga', 'ligue1', 'liga-pt', 'europa', 'conference', 'super-uefa', 'super-eng', 'super-esp', 'super-ita', 'super-ger', 'super-fra', 'super-por', 'fa-cup', 'copa-rey', 'coppa', 'dfb-pokal', 'coupe', 'taca']) expect(compLogo(c), c).toBeTruthy();
    expect(logoCount().comp).toBe(31);
  });

  it('sem logo, cai no estilizado (undefined)', () => {
    expect(clubLogo('time-que-nao-existe')).toBeUndefined();
    expect(brandLogo('tv', 'Canal Inventado')).toBeUndefined();
  });
});
