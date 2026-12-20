import { describe, expect, it } from 'vitest';
import { createGame, type NewGameInput } from '../newGame';
import { applyOutcome, progressCompetitions, rollOutcome } from '../league';
import { decisionCalendar, finalsAhead } from '../decisions';
import { finalInfo } from '../finals';
import { venueOf } from '../world';
import { stadiumLayout } from '../stadium';
import { searchFlights } from '../travel';
import { cityById } from '../../data/cities';
import { FINAL_CANDIDATES, FINAL_COMPS } from '../../data/finals';
import { VENUES } from '../../data/world';
import { spotsIn } from '../../data/attractions';
import { DAY, mk, weekday } from '../time';

const input: NewGameInput = {
  firstName: 'Teste', lastName: 'Silva', birth: mk(1998, 5, 20), homeCityId: 'sao-paulo', country: 'Brasil',
  avatar: { skin: 1, hair: 1, emoji: '🧑' }, gender: 'm', clubId: 'corinthians', financial: 'confortavel', jobId: null,
  personality: 'equilibrado', education: 'medio',
};

describe('finais únicas e calendário de decisões', () => {
  it('sede de cada final é fixa por temporada, oficial quando anunciada e sorteada entre candidatas', () => {
    expect(finalInfo('sulamericana', 2027, 1).venue.id).toBe('tahuichi');
    expect(finalInfo('sulamericana', 2027, 1).real).toBe(true);
    expect(finalInfo('copa', 2026, 1).venue.stadium).toContain('Mané Garrincha');
    for (const comp of FINAL_COMPS) {
      for (let y = 2027; y < 2035; y++) {
        const a = finalInfo(comp, y, 42);
        expect(a.venue.id).toBe(finalInfo(comp, y, 42).venue.id);
        expect(cityById(a.venue.cityId)).toBeTruthy();
      }
    }
    expect(FINAL_CANDIDATES.libertadores.bySeason![2027]).toContain(finalInfo('libertadores', 2027, 7).venue.id);
    expect(weekday(finalInfo('libertadores', 2028, 7).kickoff)).toBe(6);
    // toda sede tem cidade conhecida; as do calendário de viagem têm passeios
    for (const v of Object.values(VENUES)) expect(cityById(v.cityId)).toBeTruthy();
    expect(spotsIn('santa-cruz-bol').length).toBeGreaterThanOrEqual(3);
  });

  it('a final da temporada acontece na sede anunciada desde o começo do ano', () => {
    const s = createGame(input);
    const [now] = finalsAhead(s);
    const cal = decisionCalendar(s);
    for (const id of ['supercopa', 'copa', 'libertadores', 'sulamericana', 'brasileirao', 'serie-b', 'intercontinental', 'mundial']) expect(cal.some((c) => c.id === id)).toBe(true);
    expect(cal.filter((c) => c.id.startsWith('estadual-')).length).toBeGreaterThan(5);
    // as copas nacionais da Europa já estão em andamento (fases de 2026 e de janeiro já jogadas)
    for (const cup of ['fa-cup', 'copa-rey', 'coppa', 'dfb-pokal', 'coupe', 'taca']) expect(cal.some((c) => c.id === cup), cup).toBe(true);
    for (const c of cal.filter((x) => !['fa-cup', 'copa-rey', 'coppa', 'dfb-pokal', 'coupe', 'taca'].includes(x.id))) for (const p of c.phases) {
      expect(p.from).toBeGreaterThan(mk(2027, 1, 1));
      expect(p.to).toBeLessThan(mk(2028, 1, 1));
      expect(p.status).not.toBe('jogado');
    }
    const copaFinal = cal.find((c) => c.id === 'copa')!.phases.at(-1)!;
    expect(copaFinal.status).toBe('previsto');
    expect(copaFinal.venue!.id).toBe(now.find((i) => i.comp === 'copa')!.venue.id);
    // joga a temporada: as finais saem nas sedes e datas mostradas
    for (let guard = 0; guard < 80; guard++) {
      const left = s.league.fixtures.filter((f) => !f.played).sort((a, b) => a.kickoff - b.kickoff);
      if (!left.length) break;
      for (const f of left) applyOutcome(s, f, rollOutcome(s, f));
      progressCompetitions(s);
    }
    for (const info of now) {
      const fin = s.league.fixtures.find((f) => f.comp === info.comp && f.stage === 'Final')!;
      expect(fin.venue).toBe(info.venue.id);
      expect(venueOf(fin).cityId).toBe(info.venue.cityId);
      expect(fin.kickoff).toBe(info.kickoff);
      expect(stadiumLayout(info.venue.id).blocks.length).toBeGreaterThan(0);
    }
    const after = decisionCalendar(s);
    expect(after.find((c) => c.id === 'libertadores')!.phases.every((p) => p.status === 'jogado')).toBe(true);
  });

  it('dá para voar até a final da Sul-Americana 2027 em Santa Cruz de la Sierra', () => {
    const t = mk(2027, 11, 10);
    expect(searchFlights('sao-paulo', 'santa-cruz-bol', t, t - 30 * DAY).length).toBeGreaterThan(0);
  });
});
