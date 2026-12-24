// Várzea do bairro: o time da rua, jogos da Copa da Várzea, vaquinha e clássico. Motor em engine/varzea.ts.
import { useState } from 'react';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import {
  KIT_STEPS, REP_LEVELS, VZ_MENUS, callCrowdfund, cancelRsvp, contribute, ensureVarzea, fundGoal, guestPool, isClassic, isMine, menuCost,
  repLevel, rsvp, teamOf, vzTable, zoeira, type VzMenu, type VzMatch,
} from '../../engine/varzea';
import { fmtDateTime, fmtWeekdayDate, fmtTime } from '../../engine/time';
import { brl } from '../../engine/util';
import { Bar, Card, Modal, Notice, PeoplePicker, Seg } from '../components/ui';
import '../bastidores.css';

type Page = 'jogos' | 'tabela' | 'vaquinha' | 'bairro';

export function VarzeaScreen() {
  const g = useGame((s) => s.game)!;
  const v = ensureVarzea(structuredClone(g));
  const [page, setPage] = useState<Page>('jogos');
  const [planning, setPlanning] = useState<string | null>(null);
  const lvl = repLevel(v.rep);
  const mine = teamOf(v, v.mine);
  return (
    <div className="stack">
      <Card>
        <div className="vz-head">
          <span className="vz-badge">{mine.emoji}</span>
          <div className="grow">
            <div className="bold">{mine.name}</div>
            <div className="tiny muted">{mine.hood} • Copa da Várzea {v.season}{v.titles.length ? ` • 🏆 ${v.titles.length}` : ''}</div>
            <div className="small mt">{lvl.emoji} <b>{lvl.name}</b> no bairro • {Math.round(v.rep)}/100</div>
            <Bar value={v.rep} tone="gold" thin />
            <div className="tiny muted mt">Moral do time com a sua torcida: {Math.round(v.apoio)}/100</div>
          </div>
        </div>
      </Card>
      <Seg options={[{ id: 'jogos', label: '⚽ Jogos' }, { id: 'tabela', label: '📊 Tabela' }, { id: 'vaquinha', label: '💸 Vaquinha' }, { id: 'bairro', label: '🏘️ Bairro' }]} value={page} onChange={setPage} />
      {page === 'jogos' && <Jogos onPlan={setPlanning} />}
      {page === 'tabela' && <Tabela />}
      {page === 'vaquinha' && <Vaquinha />}
      {page === 'bairro' && <Bairro />}
      {planning && <PlanModal id={planning} onClose={() => setPlanning(null)} />}
    </div>
  );
}

function MatchRow({ m, onPlan }: { m: VzMatch; onPlan?: (id: string) => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const v = ensureVarzea(structuredClone(g));
  const h = teamOf(v, m.home), a = teamOf(v, m.away);
  const mine = isMine(v, m);
  const classic = isClassic(v, m);
  const upcoming = !m.played && m.at + 150 * 60000 > g.now;
  return (
    <div className={`vz-match ${mine ? 'mine' : ''}`}>
      <div className="tiny muted">{m.final ? '🏆 FINAL' : `Rodada ${m.round}`}{classic ? ' • 🔥 Clássico do bairro' : ''} • {fmtWeekdayDate(m.at)} {fmtTime(m.at)}</div>
      <div className="vz-score"><span>{h.emoji} {h.name}</span><b>{m.played ? `${m.hg} x ${m.ag}` : 'x'}</b><span>{a.name} {a.emoji}</span></div>
      {m.played && m.note && <div className="tiny muted">{m.attended ? '🎟️ Você estava lá. ' : ''}{m.note}</div>}
      {upcoming && mine && (
        <div className="row wrap mt" style={{ gap: 8 }}>
          {m.going ? <><span className="small">✅ Presença marcada{m.guests?.length ? ` com ${m.guests.length} convidado(s)` : ''}</span><button className="btn" onClick={() => run((s) => cancelRsvp(s, m.id))}>Cancelar</button></> : <button className="btn primary" onClick={() => onPlan?.(m.id)}>Marcar presença</button>}
        </div>
      )}
      {upcoming && !mine && m.final && <div className="tiny muted mt">Seu time não está na final, mas dá para ir ver.</div>}
      {m.played && classic && !m.zoou && <div className="row mt"><button className="btn" onClick={() => run((s) => zoeira(s, m.id))}>{(m.home === v.mine ? m.hg > m.ag : m.ag > m.hg) ? '😈 Zoar a rua de cima' : (m.hg === m.ag ? '🤝 Dividir a coxinha' : '🍕 Pagar a aposta')}</button></div>}
    </div>
  );
}

function Jogos({ onPlan }: { onPlan: (id: string) => void }) {
  const g = useGame((s) => s.game)!;
  const v = ensureVarzea(structuredClone(g));
  const list = [...v.matches].filter((m) => m.home === v.mine || m.away === v.mine || m.final).sort((a, b) => a.at - b.at);
  const next = list.filter((m) => !m.played);
  const done = list.filter((m) => m.played).reverse();
  return (
    <div className="stack">
      <Card title="Próximos jogos" icon="📅">
        {!next.length ? <p className="small muted">A Copa da Várzea acabou. A próxima começa em março.</p> : <div className="stack" style={{ gap: 8 }}>{next.map((m) => <MatchRow key={m.id} m={m} onPlan={onPlan} />)}</div>}
      </Card>
      {done.length > 0 && <Card title="Resultados" icon="✅"><div className="stack" style={{ gap: 8 }}>{done.map((m) => <MatchRow key={m.id} m={m} />)}</div></Card>}
    </div>
  );
}

function PlanModal({ id, onClose }: { id: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const v = ensureVarzea(structuredClone(g));
  const m = v.matches.find((x) => x.id === id)!;
  const [menu, setMenu] = useState<VzMenu>('basico');
  const [ids, setIds] = useState<string[]>([]);
  const pool = guestPool(g).map((p) => p.id);
  const opp = teamOf(v, m.home === v.mine ? m.away : m.home);
  return (
    <Modal title="Marcar presença na várzea" onClose={onClose}>
      <p className="small muted">{teamOf(v, v.mine).name} x {opp.name} • {fmtDateTime(m.at)}. O custo sai na hora do jogo, e você precisa estar na cidade e livre.</p>
      <div className="vz-menus">
        {VZ_MENUS.map((o) => (
          <button key={o.id} className={`vz-menu ${menu === o.id ? 'on' : ''}`} onClick={() => setMenu(o.id)}>
            <span>{o.emoji}</span><b>{o.name}</b><small>{o.desc}</small><small>{o.per ? `${brl(o.per)} por pessoa` : 'só R$ 10 de gelo'}</small>
          </button>
        ))}
      </div>
      <div className="tiny muted mt">Quem vai com você (aceitam conforme a amizade e a sua fama no bairro)</div>
      <PeoplePicker value={ids} onChange={(x) => setIds(x.filter((i) => pool.includes(i)))} />
      <div className="bt-total mt">
        <div className="small">Estimativa: {brl(menuCost(menu, 1 + ids.length))}</div>
        <button className="btn primary" onClick={() => { if (run((s) => rsvp(s, id, menu, ids))) onClose(); }}>Confirmar</button>
      </div>
    </Modal>
  );
}

function Tabela() {
  const g = useGame((s) => s.game)!;
  const v = ensureVarzea(structuredClone(g));
  const rows = vzTable(v);
  return (
    <Card title={`Copa da Várzea ${v.season}`} icon="📊" aside={<span className="tiny muted">os 2 primeiros vão à final</span>}>
      <table className="vz-table">
        <thead><tr><th>#</th><th>Time</th><th>P</th><th>J</th><th>V</th><th>E</th><th>D</th><th>SG</th></tr></thead>
        <tbody>
          {rows.map((r, i) => {
            const t = teamOf(v, r.id);
            return <tr key={r.id} className={r.id === v.mine ? 'me' : i < 2 ? 'top' : ''}><td>{i + 1}</td><td>{t.emoji} {t.name}{r.id === v.rival ? ' 😈' : ''}</td><td><b>{r.pts}</b></td><td>{r.p}</td><td>{r.w}</td><td>{r.d}</td><td>{r.l}</td><td>{r.gf - r.ga}</td></tr>;
          })}
        </tbody>
      </table>
      <Tip as="div" className="tiny muted mt">😈 é a rua de cima, o rival do bairro.</Tip>
    </Card>
  );
}

function Vaquinha() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const v = ensureVarzea(structuredClone(g));
  const [ids, setIds] = useState<string[]>([]);
  const step = KIT_STEPS[Math.min(v.kit, KIT_STEPS.length - 1)];
  return (
    <div className="stack">
      <Card title={v.kit >= KIT_STEPS.length ? 'Time completo!' : `Vaquinha: ${step.name}`} icon="💸" aside={<span className="tiny muted">{v.kit}/{KIT_STEPS.length} conquistas</span>}>
        {v.kit >= KIT_STEPS.length ? <Notice tone="good">O time tem uniforme, bola, kit médico e churrasqueira. Só falta o título.</Notice> : (
          <>
            <p className="small muted">{step.desc} Cada meta batida deixa o time mais forte e aumenta a sua fama.</p>
            <Bar value={v.fund.raised} max={fundGoal(v)} tone="gold" />
            <div className="tiny muted">{brl(v.fund.raised)} de {brl(fundGoal(v))}</div>
            <div className="row wrap mt" style={{ gap: 8 }}>
              {[20, 50, 100].map((n) => <button key={n} className="btn" onClick={() => run((s) => contribute(s, n))}>{brl(n)}</button>)}
            </div>
            <div className="tiny muted mt">Chamar a galera para ajudar</div>
            <PeoplePicker value={ids} onChange={setIds} />
            <button className="btn primary mt" disabled={!ids.length} onClick={() => { if (run((s) => callCrowdfund(s, ids))) setIds([]); }}>Pedir ajuda</button>
          </>
        )}
      </Card>
    </div>
  );
}

function Bairro() {
  const g = useGame((s) => s.game)!;
  const v = ensureVarzea(structuredClone(g));
  const t = v.rivalry.w + v.rivalry.d + v.rivalry.l;
  return (
    <div className="stack">
      <Card title="Rivalidade da rua de cima" icon="😈" aside={<span className="tiny muted">{teamOf(v, v.rival).name}</span>}>
        <div className="small">{t ? `${v.rivalry.w}V • ${v.rivalry.d}E • ${v.rivalry.l}D no clássico do bairro.` : 'Ainda não houve clássico. Ele costuma ser o jogo mais cheio da Copa.'}</div>
      </Card>
      <Card title="Sua fama no bairro" icon="🏅">
        <div className="stack" style={{ gap: 4 }}>{REP_LEVELS.map((l) => <div key={l.min} className="small" style={{ opacity: v.rep >= l.min ? 1 : 0.5 }}>{l.emoji} {l.name} <span className="muted">(a partir de {l.min})</span></div>)}</div>
        <div className="tiny muted mt">{v.attendedTotal} jogos vistos no campo • {v.titles.length} títulos</div>
      </Card>
      {v.history.length > 0 && <Card title="Histórico" icon="🏆"><div className="stack" style={{ gap: 4 }}>{v.history.map((h) => <div key={h.season} className="small">{h.season}: campeão {h.champion} • você ficou em {h.myPos}º com {h.myPts} pts</div>)}</div></Card>}
      {v.log.length > 0 && <Card title="Diário do campinho" icon="📒"><div className="stack" style={{ gap: 2 }}>{v.log.slice(0, 10).map((l, i) => <div key={i} className="tiny">{l.emoji} <span className="muted">{fmtDateTime(l.t)}</span> • {l.text}</div>)}</div></Card>}
    </div>
  );
}
