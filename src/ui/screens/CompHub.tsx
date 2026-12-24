import { useMemo, useState } from 'react';
import { Tip } from '../tips';
import { useCalmGame } from '../../store/calmGame';
import { clubById } from '../../data/clubs';
import { ESTADUAIS, isContinental } from '../../data/competitions';
import { divisionsOf, estadualName, standings } from '../../engine/league';
import { TIEBREAK, chances, mathStatus, playerBoards, roundSummary, zonesOf, type HubComp } from '../../engine/compHub';
import { CUP_NAME, cupBoards, cupHeadlines, cupRound, cupTies, isCupHub, leagueHeadlines, myCampaign, roundStar, type CupHub } from '../../engine/compStory';
import { fmtDate } from '../../engine/time';
import { Card, CompMark, Crest, Empty, Notice, Seg } from '../components/ui';
import { MatchDetail } from '../components/MatchDetail';
import './comphub.css';

type Tab = 'manchetes' | 'chave' | 'chances' | 'rodada' | 'artilharia' | 'cartoes' | 'regras';
const pct = (v: number) => (v >= 0.995 ? '100%' : v < 0.005 ? '—' : `${Math.round(v * 100)}%`);
type Any = HubComp | CupHub;
const COMPS: { id: Any; label: string }[] = [
  { id: 'brasileirao', label: 'Série A' }, { id: 'serie-b', label: 'Série B' }, { id: 'estadual', label: 'Estadual' },
  { id: 'copa', label: 'Copa do Brasil' }, { id: 'libertadores', label: 'Libertadores' }, { id: 'sulamericana', label: 'Sul-Americana' }, { id: 'champions', label: 'Champions' },
  { id: 'sub20', label: '🧒 Sub-20' }, { id: 'copa-sub20', label: '🧒 Copa Sub-20' }, { id: 'fem-a1', label: '👩 Fem. A1' }, { id: 'fem-a2', label: '👩 Fem. A2' },
  { id: 'sub17', label: '👦 Sub-17' }, { id: 'copa-fem', label: '👩 Copa do Brasil Fem.' }, { id: 'copa-arg', label: '🇦🇷 Copa Argentina' }, { id: 'copa-uru', label: '🇺🇾 Copa do Uruguai' },
];

export function CompHub() {
  const g = useCalmGame();
  const L = g.league;
  const my = g.character.clubId;
  const inA = divisionsOf(L).a.includes(my);
  const mineUf = ESTADUAIS.find((e) => e.clubs.includes(my))?.uf;
  const ufs = useMemo(() => Array.from(new Set(L.fixtures.filter((f) => f.comp === 'estadual').map((f) => f.group!))), [L.fixtures.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const [comp, setComp] = useState<Any>(inA ? 'brasileirao' : 'serie-b');
  const [uf, setUf] = useState(mineUf ?? ufs[0] ?? 'SP');
  const [tab, setTab] = useState<Tab>('manchetes');
  const [detail, setDetail] = useState<string | null>(null);
  const cup = isCupHub(comp);
  const league = comp === 'brasileirao' || comp === 'serie-b';
  const t: Tab = !league && tab === 'chances' ? 'manchetes' : !cup && tab === 'chave' ? 'manchetes' : tab;
  const hubComp = (cup ? 'brasileirao' : comp) as HubComp;
  const wUf = comp === 'estadual' ? uf : undefined;
  const played = L.fixtures.filter((f) => f.comp === comp && (cup || (!f.stage && (comp !== 'estadual' || f.group === uf))) && f.played).length;
  const title = cup ? CUP_NAME[comp] : comp === 'brasileirao' ? 'Brasileirão Série A' : comp === 'serie-b' ? 'Brasileirão Série B' : estadualName(uf);
  const zones = cup ? [] : zonesOf(hubComp, standings(L, hubComp, wUf).length);
  const tabs: { id: Tab; label: string }[] = [
    { id: 'manchetes', label: '🗞️ Manchetes' },
    ...(cup ? [{ id: 'chave' as Tab, label: '🏆 Chave' }] : []),
    ...(league ? [{ id: 'chances' as Tab, label: '🎯 Chances' }] : []),
    { id: 'rodada', label: '📰 Rodada' }, { id: 'artilharia', label: '⚽ Artilharia' }, { id: 'cartoes', label: '🟨 Cartões' }, { id: 'regras', label: '📘 Regras' },
  ];
  return (
    <div className="stack">
      <Card title={<><CompMark comp={comp} group={uf} name={title} height={36} />{`Central • ${title}`}</>}>
        <div className="hub-comps" role="tablist">
          {COMPS.map((c) => <button key={c.id} role="tab" className={`chip${comp === c.id ? ' on' : ''}`} onClick={() => { setComp(c.id); setTab('manchetes'); }}>{c.label}</button>)}
        </div>
        {comp === 'estadual' && (
          <select className="input" style={{ width: 'auto' }} value={uf} onChange={(e) => setUf(e.target.value)} aria-label="Estadual">
            {ufs.map((u) => <option key={u} value={u}>{estadualName(u)} ({u})</option>)}
          </select>
        )}
        <div className="hub-tabs"><Seg value={t} onChange={setTab} options={tabs.map((x) => ({ id: x.id, label: x.label }))} /></div>
        <p className="tiny dim">{played} jogos disputados. Dados da simulação (SIM).</p>
      </Card>
      {t === 'manchetes' && <News comp={comp} uf={uf} my={my} onOpen={setDetail} />}
      {t === 'chave' && cup && <Bracket comp={comp} my={my} onOpen={setDetail} />}
      {t === 'chances' && league && <Chances comp={comp as 'brasileirao' | 'serie-b'} my={my} />}
      {t === 'rodada' && (cup ? <CupRound comp={comp} onOpen={setDetail} /> : <Round comp={hubComp} uf={uf} onOpen={setDetail} />)}
      {t === 'artilharia' && <Scorers comp={comp} uf={uf} my={my} />}
      {t === 'cartoes' && <Cards comp={comp} uf={uf} my={my} />}
      {t === 'regras' && <Rules comp={comp} zones={zones} />}
      {detail && <MatchDetail fixtureId={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

function News({ comp, uf, my, onOpen }: { comp: Any; uf: string; my: string; onOpen: (id: string) => void }) {
  const g = useCalmGame();
  const L = g.league;
  const cup = isCupHub(comp);
  const played = L.fixtures.filter((f) => f.comp === comp && f.played).length;
  const items = useMemo(() => (cup ? cupHeadlines(L, comp, my) : leagueHeadlines(L, comp, my, comp === 'estadual' ? uf : undefined)), [L.fixtures, comp, uf, my, played]); // eslint-disable-line react-hooks/exhaustive-deps
  const camp = cup ? myCampaign(L, comp, my) : null;
  const star = useMemo(() => {
    if (cup) { const r = cupRound(L, comp); return r ? roundStar(r.fixtures) : null; }
    const r = roundSummary(L, comp, comp === 'estadual' ? uf : undefined);
    return r ? roundStar(r.fixtures) : null;
  }, [L.fixtures, comp, uf, played]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Card title="🗞️ Manchetes do campeonato">
        <div className="list">
          {items.map((h, i) => <div key={i} className={`list-item hub-news${h.tone ? ` ${h.tone}` : ''}`}><span className="hub-ico">{h.icon}</span><span className="grow small">{h.text}</span></div>)}
        </div>
        {star && <button className="chip hub-star" onClick={() => onOpen(star.fixtureId)}>🌟 Craque da rodada: {star.name} ({clubById(star.clubId).name}), {star.goals} gols</button>}
      </Card>
      {camp && camp.status !== 'fora' && camp.next && (
        <Card title="Próximo jogo do seu time">
          <div className="list-item clickable" onClick={() => onOpen(camp.next!.id)}>
            <Crest clubId={camp.next.home} size={22} /><span className="grow small">{clubById(camp.next.home).name}</span><b>{fmtDate(camp.next.kickoff)}</b><span className="grow small right">{clubById(camp.next.away).name}</span><Crest clubId={camp.next.away} size={22} />
          </div>
        </Card>
      )}
    </>
  );
}

function Bracket({ comp, my, onOpen }: { comp: CupHub; my: string; onOpen: (id: string) => void }) {
  const g = useCalmGame();
  const L = g.league;
  const played = L.fixtures.filter((f) => f.comp === comp && f.played).length;
  const stages = useMemo(() => cupTies(L, comp), [L.fixtures, comp, played]); // eslint-disable-line react-hooks/exhaustive-deps
  const camp = myCampaign(L, comp, my);
  const groups = isContinental(comp) ? L.continental?.[comp]?.groups : undefined;
  return (
    <>
      {camp.status !== 'fora' && <Notice tone={camp.status === 'eliminado' ? 'bad' : 'good'}>{clubById(my).name}: {camp.label} ({camp.played} jogos)</Notice>}
      {groups && Object.keys(groups).sort().map((gr) => <GroupTable key={gr} comp={comp as 'libertadores' | 'sulamericana'} group={gr} my={my} />)}
      {stages.length === 0 && !groups && <Card title="Chave"><Empty>O mata-mata ainda não foi sorteado.</Empty></Card>}
      {stages.map((s) => (
        <Card key={s.stage} title={s.stage} aside={<span className="tiny muted">{s.done ? 'encerrada' : 'em andamento'}</span>}>
          <div className="list">
            {s.ties.map((t) => (
              <div key={t.a + t.b} className="list-item clickable hub-tie" onClick={() => onOpen(t.legs[t.legs.length - 1].id)}>
                <Crest clubId={t.a} size={22} /><span className={`grow small${t.winner === t.a ? ' bold' : ''}${t.a === my ? ' hub-me' : ''}`}>{clubById(t.a).name}</span>
                <b>{t.legs.some((f) => f.played) ? `${t.aggA} x ${t.aggB}` : 'x'}{t.pens ? '*' : ''}</b>
                <span className={`grow small right${t.winner === t.b ? ' bold' : ''}${t.b === my ? ' hub-me' : ''}`}>{clubById(t.b).name}</span><Crest clubId={t.b} size={22} />
              </div>
            ))}
          </div>
          {s.ties.some((t) => t.pens) && <p className="tiny dim">* decidido nos pênaltis. Ida e volta somadas.</p>}
        </Card>
      ))}
    </>
  );
}

function GroupTable({ comp, group, my }: { comp: 'libertadores' | 'sulamericana'; group: string; my: string }) {
  const g = useCalmGame();
  const rows = standings(g.league, comp, group);
  return (
    <Card title={`Grupo ${group}`}>
      <div className="table-wrap"><table className="t hub-ch">
        <thead><tr><th>Clube</th><th className="num">P</th><th className="num">J</th><th className="num">V</th><th className="num">SG</th></tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={r.clubId} className={r.clubId === my ? 'me' : ''}>
            <td><span className="row" style={{ gap: 6 }}><span className="hub-dot" style={{ background: i < 2 ? 'var(--good)' : 'transparent', width: 6, height: 14 }} /><Crest clubId={r.clubId} size={18} />{clubById(r.clubId).name}</span></td>
            <td className="num bold">{r.pts}</td><td className="num">{r.p}</td><td className="num">{r.w}</td><td className="num">{r.gf - r.ga}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </Card>
  );
}

function CupRound({ comp, onOpen }: { comp: CupHub; onOpen: (id: string) => void }) {
  const g = useCalmGame();
  const r = useMemo(() => cupRound(g.league, comp), [g.league.fixtures, comp]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return <Card title="Resumo da rodada"><Empty>A copa ainda não começou.</Empty></Card>;
  return (
    <Card title={r.label} aside={<span className="tiny muted">{r.goals} gols{r.complete ? '' : ' • em andamento'}</span>}>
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

function Chances({ comp, my }: { comp: 'brasileirao' | 'serie-b'; my: string }) {
  const g = useCalmGame();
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
  const g = useCalmGame();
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

function Scorers({ comp, uf, my }: { comp: Any; uf: string; my: string }) {
  const g = useCalmGame();
  const { scorers } = isCupHub(comp) ? cupBoards(g.league, comp) : playerBoards(g.league, comp, comp === 'estadual' ? uf : undefined);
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

function Cards({ comp, uf, my }: { comp: Any; uf: string; my: string }) {
  const g = useCalmGame();
  const { cards } = isCupHub(comp) ? cupBoards(g.league, comp) : playerBoards(g.league, comp, comp === 'estadual' ? uf : undefined);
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

function Rules({ comp, zones }: { comp: Any; zones: ReturnType<typeof zonesOf> }) {
  if (isCupHub(comp)) return <CupRules comp={comp} />;
  const intro = comp === 'sub17' ? '20 clubes da Série A com equipes sub-17, pontos corridos em turno único. Os 8 primeiros fazem quartas e semi em ida e volta e final em jogo único.'
    : comp === 'sub20' ? '20 clubes da Série A com equipes sub-20, pontos corridos em turno único. Os 8 primeiros fazem quartas, semi e final em ida e volta.'
    : comp === 'fem-a1' ? '16 clubes, turno único. Os 8 primeiros fazem mata-mata; os 4 melhores vão à Libertadores Feminina e os 2 últimos caem para a A2.'
      : comp === 'fem-a2' ? '16 clubes, turno único, sem mata-mata. Os 2 primeiros sobem para a A1.'
    : comp === 'brasileirao' ? '20 clubes, pontos corridos em turno e returno (38 rodadas, 380 jogos). Vitória 3 pts, empate 1.'
    : comp === 'serie-b' ? '20 clubes, pontos corridos (38 rodadas). Os 2 primeiros sobem; 3º ao 6º fazem playoff de acesso em ida e volta.'
      : 'Fase única de pontos corridos e mata-mata em jogo único, com pênaltis em caso de empate.';
  return (
    <Card title="📘 Regulamento">
      <Tip className="small">{intro}</Tip>
      <h4 className="upper tiny">Zonas da tabela</h4>
      <div className="list">
        {zones.map((z) => <div key={z.short} className="list-item"><span className="hub-dot" style={{ background: z.color }} /><div className="grow small"><b>{z.from === z.to ? `${z.from}º` : `${z.from}º ao ${z.to}º`}</b> {z.label}</div></div>)}
      </div>
      <h4 className="upper tiny">Critérios de desempate</h4>
      <ol className="small hub-ol">{TIEBREAK[comp as HubComp].map((c) => <li key={c}>{c}</li>)}</ol>
      <Tip className="tiny dim">Na simulação, a tabela aplica pontos, vitórias, saldo e gols pró; os demais critérios entram como referência do regulamento.</Tip>
    </Card>
  );
}

const CUP_RULES: Record<CupHub, string[]> = {
  copa: ['Mata-mata do início ao fim: oitavas, quartas e semifinal em jogos eliminatórios e final em jogo único em campo neutro.', 'Empate no tempo normal vai para os pênaltis.'],
  libertadores: ['16 clubes em 4 grupos de 4, ida e volta. Os 2 primeiros de cada grupo avançam.', 'Quartas e semifinal em ida e volta (gols somados, pênaltis se empatar). Final em jogo único.'],
  sulamericana: ['Mesmo formato do jogo para a Libertadores: 4 grupos de 4, os 2 primeiros avançam.', 'Mata-mata em ida e volta e final única.'],
  'copa-sub20': ['32 clubes sub-20 das Séries A e B em mata-mata de jogo único: fase de 32, oitavas, quartas, semifinal e final.', 'Empate no tempo normal vai aos pênaltis.'],
  'copa-fem': ['32 clubes (A1 e A2 do feminino) em mata-mata de jogo único: fase de 32, oitavas, quartas, semifinal e final.', 'Empate no tempo normal vai aos pênaltis.'],
  'copa-arg': ['28 clubes da Liga em mata-mata de jogo único. Os 4 mais fortes entram direto nas oitavas.', 'Semifinais e final em campo neutro.'],
  'copa-uru': ['16 clubes em mata-mata de jogo único: oitavas, quartas, semifinal e final no Centenário.'],
  champions: ['Fase de liga única, todos contra oito adversários. Os melhores colocados avançam ao mata-mata.', 'Mata-mata em ida e volta e final em jogo único.'],
};
function CupRules({ comp }: { comp: CupHub }) {
  return (
    <Card title="📘 Regulamento">
      <ul className="small hub-ol">{CUP_RULES[comp].map((c) => <li key={c}>{c}</li>)}</ul>
      <Tip className="tiny dim">Formato simplificado do jogo. Confrontos de ida e volta somam os gols; empate no agregado vai aos pênaltis.</Tip>
    </Card>
  );
}

