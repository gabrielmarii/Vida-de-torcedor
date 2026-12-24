import { useMemo, useState } from 'react';
import { FastForward, Trophy } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { clubFixtures } from '../../engine/league';
import { cupBoards, cupTies } from '../../engine/compStory';
import { AUTO_OPTS } from '../../engine/autopilot';
import { editionLabel, focusDef } from '../../engine/focusCatalog';
import { firstKickoff, focusChampion, focusName, focusPosition, focusRun, focusTables, nextEdition, type FocusTable } from '../../engine/focus';
import { DAY, HOUR, fmtDate, fmtTime, startOfDay } from '../../engine/time';
import type { GameState } from '../../engine/types';
import { Card, Crest, Empty, Notice, Seg, usePaged } from '../components/ui';
import { MatchDetail } from '../components/MatchDetail';
import { ChampMark } from '../components/ChampPicker';
import './comphub.css';
import '../focus.css';

type Tab = 'tabela' | 'chave' | 'jogos' | 'artilharia' | 'regras' | 'campeoes';

/** Meu time › Meu campeonato: tudo do campeonato do save (tabela, chave, jogos, artilharia, regras e campeões). */
export function FocusHub() {
  const g = useGame((s) => s.game)!;
  const F = g.focus!;
  const L = g.league;
  const my = g.character.clubId;
  const def = focusDef(F.key);
  const played = L.fixtures.filter((f) => f.played).length;
  const tables = useMemo(() => focusTables(g), [g.league.fixtures, played, F.key, F.season]); // eslint-disable-line react-hooks/exhaustive-deps
  const ties = useMemo(() => cupTies(L, def.comp), [L.fixtures, played, def.comp]); // eslint-disable-line react-hooks/exhaustive-deps
  const [tab, setTab] = useState<Tab>(tables.length ? 'tabela' : 'chave');
  const [detail, setDetail] = useState<string | null>(null);
  const has: { id: Tab; label: string }[] = [
    ...(tables.length ? [{ id: 'tabela' as Tab, label: tables.length > 1 ? 'Grupos' : 'Tabela' }] : []),
    ...(ties.length || !tables.length ? [{ id: 'chave' as Tab, label: 'Mata-mata' }] : []),
    { id: 'jogos', label: 'Jogos' }, { id: 'artilharia', label: 'Artilharia' }, { id: 'regras', label: 'Regras' }, { id: 'campeoes', label: 'Campeões' },
  ];
  const t = has.some((x) => x.id === tab) ? tab : has[0].id;
  return (
    <div className="stack">
      <Summary g={g} />
      <div className="hub-tabs"><Seg value={t} onChange={setTab} options={has} /></div>
      {t === 'tabela' && <Tables tables={tables} my={my} />}
      {t === 'chave' && <Ties stages={ties} my={my} onOpen={setDetail} />}
      {t === 'jogos' && <Games g={g} onOpen={setDetail} />}
      {t === 'artilharia' && <Scorers g={g} />}
      {t === 'regras' && <Card title="Regulamento"><p className="small">{def.rules}</p><p className="tiny dim">Período: {def.when}. {F.clubs.length} participantes nesta edição.</p></Card>}
      {t === 'campeoes' && <FocusHistory />}
      {detail && <MatchDetail fixtureId={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

function Summary({ g }: { g: GameState }) {
  const run = useGame((s) => s.run);
  const startAuto = useGame((s) => s.startAuto);
  const F = g.focus!;
  const L = g.league;
  const my = g.character.clubId;
  const total = L.fixtures.length;
  const done = L.fixtures.filter((f) => f.played).length;
  const next = clubFixtures(L, my).find((f) => !f.played && f.kickoff > g.now);
  const start = firstKickoff(L);
  const end = F.closedAt ? focusChampion(g) : null;
  const pos = focusPosition(g);
  const nextLabel = next ? `${clubById(next.home === my ? next.away : next.home).name}, ${fmtDate(next.kickoff).slice(0, 5)}` : done < total ? 'Fora da disputa' : 'Encerrado';
  // pula o tempo parado: até a véspera da estreia ou, se o time já caiu, até o fim da fase
  const later = L.fixtures.filter((f) => !f.played).reduce((m, f) => Math.max(m, f.kickoff), 0);
  const target = next ? startOfDay(next.kickoff) - DAY + 8 * HOUR : later ? startOfDay(later) + DAY + 8 * HOUR : 0;
  return (
    <Card>
      <div className="focus-hero">
        <ChampMark champ={F.key} height={46} />
        <div style={{ minWidth: 0 }}>
          <h3 style={{ margin: 0 }}>{focusName(g)}</h3>
          <div className="small muted">{done === 0 ? `Começa em ${fmtDate(start)}` : `${done} de ${total} jogos marcados já disputados`}</div>
        </div>
      </div>
      <div className="focus-stats">
        <div><span className="tiny muted">Campanha</span><b>{focusRun(g)}</b></div>
        <div><span className="tiny muted">Pontos</span><b>{pos?.row.p ? `${pos.row.pts} em ${pos.row.p} ${pos.row.p === 1 ? 'jogo' : 'jogos'}` : '–'}</b></div>
        <div><span className="tiny muted">Próximo jogo</span><b>{nextLabel}</b></div>
      </div>
      {F.note && !end && <div className="mt"><Notice>{F.note}</Notice></div>}
      {end && <div className="mt"><Notice tone={end.champion === my ? 'good' : undefined} icon={<Trophy size={18} />}>Campeão: <b>{clubById(end.champion).name}</b>{end.runnerUp ? `. Vice: ${clubById(end.runnerUp).name}` : ''}</Notice></div>}
      {end && <button className="btn primary block mt" onClick={() => run((s) => nextEdition(s))}>Montar a próxima edição</button>}
      {!end && target > g.now + 2 * DAY && (
        <button className="btn block mt" onClick={() => startAuto(target, next ? 'Véspera do próximo jogo' : 'Fim da fase', AUTO_OPTS)}><FastForward size={16} /> {next ? `Ir para a véspera do jogo (${fmtDate(target)})` : `Ver o desfecho (${fmtDate(target)})`}</button>
      )}
    </Card>
  );
}

function Tables({ tables, my }: { tables: FocusTable[]; my: string }) {
  // o grupo do seu time vem primeiro
  const list = [...tables].sort((a, b) => Number(b.rows.some((r) => r.clubId === my)) - Number(a.rows.some((r) => r.clubId === my)));
  const color = (t: FocusTable, i: number) => (i < t.good ? 'var(--good)' : i < t.good + (t.mid ?? 0) ? 'var(--gold)' : i >= t.rows.length - (t.bad ?? 0) ? 'var(--bad)' : 'transparent');
  return (
    <div className={tables.length > 1 ? 'focus-tables' : 'stack focus-tables-one'}>
      {list.map((t) => (
        <Card key={t.id} title={t.title}>
          <div className="table-wrap"><table className="t">
            <thead><tr><th>#</th><th>Time</th><th className="num">P</th><th className="num">J</th><th className="num">V</th><th className="num">SG</th></tr></thead>
            <tbody>{t.rows.map((r, i) => (
              <tr key={r.clubId} className={r.clubId === my ? 'me' : ''}>
                <td><span className="focus-table-name"><i className="dot" style={{ background: color(t, i), width: 6, height: 16, borderRadius: 3 }} />{i + 1}</span></td>
                <td><span className="focus-table-name"><Crest clubId={r.clubId} size={18} />{clubById(r.clubId).name}</span></td>
                <td className="num bold">{r.pts}</td><td className="num">{r.p}</td><td className="num">{r.w}</td><td className="num">{r.gf - r.ga}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </Card>
      ))}
    </div>
  );
}

function Ties({ stages, my, onOpen }: { stages: ReturnType<typeof cupTies>; my: string; onOpen: (id: string) => void }) {
  if (!stages.length) return <Card title="Mata-mata"><Empty>Os confrontos ainda não foram definidos.</Empty></Card>;
  return (
    <>
      {[...stages].reverse().map((s) => (
        <Card key={s.stage} title={s.stage} aside={<span className="tiny muted">{s.done ? 'encerrada' : 'em andamento'}</span>}>
          <div className="list">
            {s.ties.map((t) => {
              const next = t.legs.find((f) => !f.played);
              return (
                <div key={t.a + t.b} className="list-item clickable hub-tie" onClick={() => onOpen((next ?? t.legs[t.legs.length - 1]).id)}>
                  <Crest clubId={t.a} size={22} /><span className={`grow small${t.winner === t.a ? ' bold' : ''}${t.a === my ? ' hub-me' : ''}`}>{clubById(t.a).name}</span>
                  <b className="small">{t.legs.some((f) => f.played) ? `${t.aggA} x ${t.aggB}${t.pens ? '*' : ''}` : fmtDate(t.legs[0].kickoff).slice(0, 5)}</b>
                  <span className={`grow small right${t.winner === t.b ? ' bold' : ''}${t.b === my ? ' hub-me' : ''}`}>{clubById(t.b).name}</span><Crest clubId={t.b} size={22} />
                </div>
              );
            })}
          </div>
          {s.ties.some((t) => t.pens) && <p className="tiny dim">* Decidido nos pênaltis.</p>}
        </Card>
      ))}
    </>
  );
}

function Games({ g, onOpen }: { g: GameState; onOpen: (id: string) => void }) {
  const [which, setWhich] = useState<'prox' | 'ant'>('prox');
  const all = [...g.league.fixtures].sort((a, b) => a.kickoff - b.kickoff);
  const list = which === 'prox' ? all.filter((f) => !f.played) : all.filter((f) => f.played).reverse();
  const [shown, more] = usePaged(list, 20, which);
  return (
    <Card title="Jogos do campeonato" aside={<Seg value={which} onChange={setWhich} options={[{ id: 'prox', label: 'Próximos' }, { id: 'ant', label: 'Resultados' }]} />}>
      {list.length === 0 && <Empty>{which === 'prox' ? 'Nenhum jogo marcado agora.' : 'A bola ainda não rolou.'}</Empty>}
      <div className="list">
        {shown.map((f) => (
          <div key={f.id} className="list-item clickable" onClick={() => onOpen(f.id)}>
            <Crest clubId={f.home} size={22} /><span className="grow small">{clubById(f.home).name}</span>
            <span className="center small">{f.played ? <b>{f.hg} x {f.ag}</b> : <>{fmtDate(f.kickoff).slice(0, 5)}<br /><span className="tiny muted">{fmtTime(f.kickoff)}</span></>}</span>
            <span className="grow small right">{clubById(f.away).name}</span><Crest clubId={f.away} size={22} />
          </div>
        ))}
      </div>
      {more && <div className="mt">{more}</div>}
    </Card>
  );
}

function Scorers({ g }: { g: GameState }) {
  const comp = focusDef(g.focus!.key).comp;
  const top = cupBoards(g.league, comp).scorers.slice(0, 15);
  return (
    <Card title="Artilharia">
      {top.length === 0 ? <Empty>Sem gols ainda.</Empty> : (
        <div className="list">
          {top.map((s, i) => (
            <div key={s.clubId + s.name} className="list-item">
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

/** Edições já disputadas no save: campeão, vice e a campanha do seu time. */
export function FocusHistory() {
  const g = useGame((s) => s.game)!;
  const F = g.focus!;
  return (
    <Card title="Edições disputadas" icon={<Trophy size={20} />}>
      {F.history.length === 0 && <Empty>A primeira edição está em andamento.</Empty>}
      <div className="list">
        {F.history.map((h) => (
          <div key={`${h.key}-${h.season}-${h.tag ?? ''}`} className="list-item">
            <Crest clubId={h.champion} size={28} />
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="small bold">{clubById(h.champion).name}</div>
              <div className="tiny muted">{focusDef(h.key).name}{h.tag ? ` • ${h.tag}` : ''} {editionLabel(h.key, h.season)}{h.runnerUp ? ` • vice: ${clubById(h.runnerUp).name}` : ''}</div>
            </div>
            <div className="right tiny">Seu time: <b>{h.run}</b><br /><span className="muted">{h.attended} no estádio</span></div>
          </div>
        ))}
      </div>
    </Card>
  );
}
