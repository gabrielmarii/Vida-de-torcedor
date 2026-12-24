// Tabelas das outras competições do Brasil: Série C, Série D, Copa do Nordeste,
// Copa Verde e Copinha. Participantes reais, tabela e resultados simulados.
import { useState } from 'react';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import { baseClubId, clubById } from '../../data/clubs';
import { standings } from '../../engine/league';
import { GROUPS, REG_DEFS, REG_IDS, groupOfClub, regChampion, type RegComp } from '../../engine/brasil';
import { fmtDate, fmtTime } from '../../engine/time';
import type { Fixture } from '../../engine/types';
import { Card, CompMark, Crest, Notice, Seg } from '../components/ui';
import { MatchDetail } from '../components/MatchDetail';

const KO_STAGES: Record<RegComp, string[]> = {
  'serie-c': ['Quartas de final', 'Semifinal', 'Final'],
  'serie-d': ['Fase de 32', 'Oitavas de final', 'Quartas de final', 'Semifinal', 'Final'],
  nordeste: ['Quartas de final', 'Semifinal', 'Final'],
  verde: ['Oitavas de final', 'Quartas de final', 'Semifinal', 'Final'],
  copinha: ['Fase de 32', 'Oitavas de final', 'Quartas de final', 'Semifinal', 'Final'],
};

/** Quantos de cada grupo/tabela avançam ou sobem (cor verde na tabela). */
const ADVANCE: Record<RegComp, number> = { 'serie-c': 8, 'serie-d': 4, nordeste: 4, verde: 0, copinha: 2 };

export function Rows({ rows, me, advance }: { rows: ReturnType<typeof standings>; me: string; advance: number }) {
  return (
    <div className="table-wrap">
      <table className="t">
        <thead><tr><th>#</th><th>Clube</th><th className="num">P</th><th className="num">J</th><th className="num">V</th><th className="num">E</th><th className="num">D</th><th className="num">SG</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.clubId} className={baseClubId(r.clubId) === me ? 'me' : ''}>
              <td style={{ color: i < advance ? 'var(--good)' : undefined, fontWeight: i < advance ? 700 : undefined }}>{i + 1}</td>
              <td><span className="row" style={{ gap: 6 }}><Crest clubId={r.clubId} size={20} />{clubById(r.clubId).name}</span></td>
              <td className="num bold">{r.pts}</td><td className="num">{r.p}</td><td className="num">{r.w}</td><td className="num">{r.d}</td><td className="num">{r.l}</td><td className="num">{r.gf - r.ga}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Game({ f, onOpen }: { f: Fixture; onOpen: () => void }) {
  return (
    <div className="list-item clickable" onClick={onOpen}>
      <Crest clubId={f.home} size={24} /><span className="grow small">{clubById(f.home).name}</span>
      <b>{f.played ? `${f.hg} x ${f.ag}${f.pens ? ` (${f.pens[0]}x${f.pens[1]})` : ''}` : `${fmtDate(f.kickoff)} ${fmtTime(f.kickoff)}`}</b>
      <span className="grow small right">{clubById(f.away).name}</span><Crest clubId={f.away} size={24} />
    </div>
  );
}

export function BrasilComps() {
  const g = useGame((s) => s.game)!;
  const L = g.league;
  const my = g.character.clubId;
  const myComp = REG_IDS.find((c) => L.fixtures.some((f) => f.comp === c && (f.home === my || f.away === my)));
  const [comp, setComp] = useState<RegComp>(myComp ?? 'serie-c');
  const [detail, setDetail] = useState<string | null>(null);
  const def = REG_DEFS[comp];
  const letters = GROUPS[comp];
  const mineGroup = letters ? (groupOfClub(L, comp, my) ?? groupOfClub(L, comp, `${my}-sub20`) ?? letters[0]) : undefined;
  const [group, setGroup] = useState<string | undefined>(undefined);
  const gr = letters ? (group && letters.includes(group) ? group : mineGroup) : undefined;
  const games = L.fixtures.filter((f) => f.comp === comp);
  const champ = regChampion(L, comp);
  const rows = standings(L, comp, gr);
  const mine = games.some((f) => f.home === my || f.away === my || f.home === `${my}-sub20`);
  return (
    <div className="stack">
      <Card title={<><CompMark comp={comp} name={def.full} height={36} fallback={`${def.emoji} `} />{`${def.name} ${L.season}`}</>} aside={
        <select className="input" style={{ width: 'auto' }} value={comp} onChange={(e) => { setComp(e.target.value as RegComp); setGroup(undefined); }} aria-label="Competição">
          {REG_IDS.map((c) => <option key={c} value={c}>{REG_DEFS[c].name}</option>)}
        </select>}>
        {mine && <Notice tone="good">{clubById(my).name} está na {def.name} desta temporada.</Notice>}
        {champ && <Notice tone="good">🏆 Campeão: {clubById(champ).name}</Notice>}
        <Tip className="tiny dim">{def.rules} Calendário: {def.when}. Participantes reais, resultados simulados.</Tip>
        {letters && <Seg value={gr ?? letters[0]} onChange={setGroup} options={letters.map((l) => ({ id: l, label: letters.length > 8 ? l : `Grupo ${l}` }))} />}
        {(comp !== 'verde') && <Rows rows={rows} me={my} advance={ADVANCE[comp]} />}
        {comp === 'nordeste' && <Tip className="tiny dim">Cada clube joga contra os 8 do outro grupo.</Tip>}
      </Card>
      {KO_STAGES[comp].map((st) => {
        const list = games.filter((f) => f.stage === st);
        return (
          <Card key={st} title={st} aside={list[0] ? fmtDate(list[0].kickoff) : 'aguardando'}>
            {list.length === 0 && <span className="small muted">Definido ao fim da fase anterior.</span>}
            <div className="list">{list.map((f) => <Game key={f.id} f={f} onOpen={() => setDetail(f.id)} />)}</div>
          </Card>
        );
      })}
      {detail && <MatchDetail fixtureId={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

