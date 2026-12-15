import { useMemo, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { ESTADUAIS } from '../../data/competitions';
import { divisionsOf, estadualName, standings } from '../../engine/league';
import { TIEBREAK, chances, mathStatus, playerBoards, roundSummary, zonesOf, type HubComp } from '../../engine/compHub';
import { fmtDate } from '../../engine/time';
import { Card, CompMark, Crest, Empty, Notice, Seg } from '../components/ui';
import { MatchDetail } from '../components/MatchDetail';
import './comphub.css';

type Tab = 'chances' | 'rodada' | 'artilharia' | 'cartoes' | 'regras';
const pct = (v: number) => (v >= 0.995 ? '100%' : v < 0.005 ? '—' : `${Math.round(v * 100)}%`);

export function CompHub() {
  const g = useGame((s) => s.game)!;
  const L = g.league;
  const my = g.character.clubId;
  const inA = divisionsOf(L).a.includes(my);
  const mineUf = ESTADUAIS.find((e) => e.clubs.includes(my))?.uf;
  const ufs = Array.from(new Set(L.fixtures.filter((f) => f.comp === 'estadual').map((f) => f.group!)));
  const [comp, setComp] = useState<HubComp>(inA ? 'brasileirao' : 'serie-b');
  const [uf, setUf] = useState(mineUf ?? ufs[0] ?? 'SP');
  const [tab, setTab] = useState<Tab>(comp === 'estadual' ? 'rodada' : 'chances');
  const [detail, setDetail] = useState<string | null>(null);
  const league = comp !== 'estadual';
  const t: Tab = !league && tab === 'chances' ? 'rodada' : tab;
  const rows = standings(L, comp, comp === 'estadual' ? uf : undefined);
  const zones = zonesOf(comp, rows.length);
  const played = L.fixtures.filter((f) => f.comp === comp && !f.stage && f.played && (comp !== 'estadual' || f.group === uf)).length;
  const title = comp === 'brasileirao' ? 'Brasileirão Série A' : comp === 'serie-b' ? 'Brasileirão Série B' : estadualName(uf);
  return (
    <div className="stack">
      <Card title={<><CompMark comp={comp} group={uf} name={title} height={36} />{`Central • ${title}`}</>} aside={<Seg value={comp} onChange={(c) => { setComp(c); if (c === 'estadual' && tab === 'chances') setTab('rodada'); }} options={[{ id: 'brasileirao', label: 'A' }, { id: 'serie-b', label: 'B' }, { id: 'estadual', label: 'Estadual' }]} />}>
        {comp === 'estadual' && (
          <select className="input" style={{ width: 'auto' }} value={uf} onChange={(e) => setUf(e.target.value)} aria-label="Estadual">
            {ufs.map((u) => <option key={u} value={u}>{estadualName(u)} ({u})</option>)}
          </select>
        )}
        <div className="hub-tabs">
          <Seg value={t} onChange={setTab} options={[...(league ? [{ id: 'chances' as Tab, label: '🎯 Chances' }] : []), { id: 'rodada', label: '📰 Rodada' }, { id: 'artilharia', label: '⚽ Artilharia' }, { id: 'cartoes', label: '🟨 Cartões' }, { id: 'regras', label: '📘 Regras' }]} />
        </div>
        <p className="tiny dim">{played} jogos disputados. Dados da simulação (SIM).</p>
      </Card>
      {t === 'chances' && league && <Chances comp={comp as 'brasileirao' | 'serie-b'} my={my} />}
      {t === 'rodada' && <Round comp={comp} uf={uf} onOpen={setDetail} />}
      {t === 'artilharia' && <Scorers comp={comp} uf={uf} my={my} />}
      {t === 'cartoes' && <Cards comp={comp} uf={uf} my={my} />}
      {t === 'regras' && <Rules comp={comp} zones={zones} />}
      {detail && <MatchDetail fixtureId={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

function Chances({ comp, my }: { comp: 'brasileirao' | 'serie-b'; my: string }) {
  const g = useGame((s) => s.game)!;
  const L = g.league;
  const played = L.fixtures.filter((f) => f.comp === comp && f.played).length;
  const rows = useMemo(() => chances(L, comp), [L, comp, played]); // eslint-disable-line react-hooks/exhaustive-deps
  const a = comp === 'brasileirao';
  const mine = rows.find((r) => r.clubId === my);
  const status = mathStatus(L, comp, my);
  return (
    <Card title="Probabilidades (300 simulações do restante)">
      {mine && <Notice tone={status?.startsWith('Rebaixado') ? 'bad' : 'good'}>
        {clubById(my).name}: posição média final {mine.avgPos.toFixed(1)}º • {Math.round(mine.avgPts)} pts esperados{status ? ` • ${status}` : ''}
      </Notice>}
      <div className="table-wrap">
        <table className="t hub-ch">
          <thead><tr><th>Clube</th>{a ? <><th className="num">Título</th><th className="num">G4</th><th className="num">G8</th><th className="num">Sul</th><th className="num">Z4</th></> : <><th className="num">Acesso</th><th className="num">Playoff</th><th className="num">Z4</th></>}<th className="num">Pts</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.clubId} className={r.clubId === my ? 'me' : ''}>
                <td><span className="row" style={{ gap: 6 }}><Crest clubId={r.clubId} size={18} />{clubById(r.clubId).name}</span></td>
                {a ? <>
                  <td className="num bold">{pct(r.title)}</td><td className="num">{pct(r.top4)}</td><td className="num">{pct(r.top8)}</td><td className="num">{pct(Math.max(0, r.top14 - r.top8))}</td><td className={`num ${r.z4 > 0.3 ? 'hub-bad' : ''}`}>{pct(r.z4)}</td>
                </> : <>
                  <td className="num bold">{pct(r.up2)}</td><td className="num">{pct(r.playoff)}</td><td className={`num ${r.z4 > 0.3 ? 'hub-bad' : ''}`}>{pct(r.z4)}</td>
                </>}
                <td className="num">{Math.round(r.avgPts)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tiny dim">{a ? 'G4/G8: vaga na Libertadores pela tabela; Sul: Sul-Americana (9º ao 14º). Z4: rebaixamento.' : 'Acesso: 1º e 2º sobem direto; Playoff: 3º ao 6º; Z4: rebaixamento.'} Probabilidades mudam a cada rodada.</p>
    </Card>
  );
}

function Round({ comp, uf, onOpen }: { comp: HubComp; uf: string; onOpen: (id: string) => void }) {
  const g = useGame((s) => s.game)!;
  const r = roundSummary(g.league, comp, comp === 'estadual' ? uf : undefined);
  if (!r) return <Card title="Resumo da rodada"><Empty>O campeonato ainda não começou.</Empty></Card>;
  return (
    <Card title={`Rodada ${r.round}${r.of ? ` de ${r.of}` : ''}`} aside={<span className="tiny muted">{r.goals} gols{r.complete ? '' : ' • em andamento'}</span>}>
      {r.highlights.length > 0 && (
        <div className="hub-hl">
          {r.highlights.map((h) => {
            const f = r.fixtures.find((x) => x.id === h.fixtureId)!;
            return <button key={h.title} className="chip" onClick={() => onOpen(f.id)}>{h.icon} {h.title}: {clubById(f.home).name} {f.hg}x{f.ag} {clubById(f.away).name}</button>;
          })}
        </div>
      )}
      <div className="list">
        {r.fixtures.map((f) => (
          <div key={f.id} className="list-item clickable" onClick={() => onOpen(f.id)}>
            <Crest clubId={f.home} size={22} /><span className="grow small">{clubById(f.home).name}</span>
            <b>{f.played ? `${f.hg} x ${f.ag}` : fmtDate(f.kickoff)}</b>
            <span className="grow small right">{clubById(f.away).name}</span><Crest clubId={f.away} size={22} />
          </div>
        ))}
      </div>
    </Card>
  );
}

function Scorers({ comp, uf, my }: { comp: HubComp; uf: string; my: string }) {
  const g = useGame((s) => s.game)!;
  const { scorers } = playerBoards(g.league, comp, comp === 'estadual' ? uf : undefined);
  const top = scorers.slice(0, 15);
  return (
    <Card title="⚽ Artilharia">
      {top.length === 0 ? <Empty>Sem gols ainda.</Empty> : (
        <div className="list">
          {top.map((s, i) => (
            <div key={s.clubId + s.name} className="list-item" style={s.clubId === my ? { background: 'rgba(239,111,116,.08)', borderRadius: 10 } : undefined}>
              <b style={{ width: 22 }}>{i + 1}</b><Crest clubId={s.clubId} size={22} />
              <div className="grow"><div className="small bold">{s.name}</div><div className="tiny muted">{clubById(s.clubId).name}{s.pens ? ` • ${s.pens} de pênalti` : ''}</div></div>
              <b>{s.goals}</b>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function Cards({ comp, uf, my }: { comp: HubComp; uf: string; my: string }) {
  const g = useGame((s) => s.game)!;
  const { cards } = playerBoards(g.league, comp, comp === 'estadual' ? uf : undefined);
  const top = cards.slice(0, 12);
  return (
    <Card title="🟨 Disciplina">
      {top.length === 0 ? <Empty>Sem cartões ainda.</Empty> : (
        <div className="list">
          {top.map((s, i) => (
            <div key={s.clubId + s.name} className="list-item" style={s.clubId === my ? { background: 'rgba(239,111,116,.08)', borderRadius: 10 } : undefined}>
              <b style={{ width: 22 }}>{i + 1}</b><Crest clubId={s.clubId} size={22} />
              <div className="grow"><div className="small bold">{s.name}</div><div className="tiny muted">{clubById(s.clubId).name}</div></div>
              <span className="chip warn tiny">🟨 {s.yellow}</span>{s.red > 0 && <span className="chip bad tiny">🟥 {s.red}</span>}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function Rules({ comp, zones }: { comp: HubComp; zones: ReturnType<typeof zonesOf> }) {
  const intro = comp === 'brasileirao' ? '20 clubes, pontos corridos em turno e returno (38 rodadas, 380 jogos). Vitória 3 pts, empate 1.'
    : comp === 'serie-b' ? '20 clubes, pontos corridos (38 rodadas). Os 2 primeiros sobem; 3º ao 6º fazem playoff de acesso em ida e volta.'
      : 'Fase única de pontos corridos e mata-mata em jogo único, com pênaltis em caso de empate.';
  return (
    <Card title="📘 Regulamento">
      <p className="small">{intro}</p>
      <h4 className="upper tiny">Zonas da tabela</h4>
      <div className="list">
        {zones.map((z) => <div key={z.short} className="list-item"><span className="hub-dot" style={{ background: z.color }} /><div className="grow small"><b>{z.from === z.to ? `${z.from}º` : `${z.from}º ao ${z.to}º`}</b> {z.label}</div></div>)}
      </div>
      <h4 className="upper tiny">Critérios de desempate</h4>
      <ol className="small hub-ol">{TIEBREAK[comp].map((c) => <li key={c}>{c}</li>)}</ol>
      <p className="tiny dim">Na simulação, a tabela aplica pontos, vitórias, saldo e gols pró; os demais critérios entram como referência do regulamento.</p>
    </Card>
  );
}
