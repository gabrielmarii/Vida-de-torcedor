// Finanças › Meu clube: comprar clubes, diretoria, caixa, torcida e dividendos.
import { useState } from 'react';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import {
  BUYABLE, PAYROLL_LVLS, SPONSORS, STAKES, TICKET_LVLS, WORKS, answerOpp, buyStake, clubValue, divisionOf, ensureOwnership, hasControl,
  injectCash, listings, myShare, reinforce, reinforceCost, sellStake, setPayrollLvl, setTicketLvl, signSponsor, sponsorMonthly, stakePrice,
  startWorks, toggleDividends, worksCost,
} from '../../engine/ownership';
import { fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { Bar, Card, Crest, Modal, Notice, Seg, Stat, usePaged } from '../components/ui';
import type { GameState } from '../../engine/types';

export function ClubOwner() {
  const g = useGame((s) => s.game)!;
  const o = ensureOwnership(g);
  return o ? <Owned /> : <Market />;
}

function Market() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [pct, setPct] = useState<number>(51);
  const rows = listings(g).filter((r) => r.c.name.toLowerCase().includes(q.toLowerCase()));
  const [shown, more] = usePaged(rows, 15, q);
  const c = sel ? clubById(sel) : null;
  return (
    <div className="stack">
      <Tip className="small">Vire dono! Compre de 10% a 100% de um clube brasileiro. Com 51% ou mais você manda na diretoria. Preços e finanças são simulados.</Tip>
      <Stat label="Seu saldo" value={brl(g.finance.balance)} tone="gold" />
      <input className="input" placeholder="Buscar clube…" value={q} onChange={(e) => setQ(e.target.value)} />
      {shown.map(({ c: cl, div, value }) => (
        <Card key={cl.id} onClick={() => setSel(cl.id)}>
          <div className="row" style={{ gap: 12, alignItems: 'center' }}>
            <Crest clubId={cl.id} size={40} />
            <div className="grow">
              <b>{cl.name}</b> <span className="chip">Série {div}</span>
              <div className="tiny muted">{cityById(cl.cityId).name} • {cl.stadium} • {cl.capacity.toLocaleString('pt-BR')} lugares</div>
            </div>
            <div style={{ textAlign: 'right' }}><div className="tiny muted">100%</div><b>{brl(value)}</b></div>
          </div>
        </Card>
      ))}
      {more}
      {c && (
        <Modal title={`Comprar ${c.name}`} onClose={() => setSel(null)}>
          <div className="stack">
            <div className="row" style={{ gap: 12, alignItems: 'center' }}><Crest clubId={c.id} size={48} /><div><b>{c.name}</b><div className="tiny muted">Valor de mercado {brl(clubValue(g, c.id))} • Série {divisionOf(g, c.id)}</div></div></div>
            <Seg options={STAKES.map((p) => ({ id: p as number, label: `${p}%` }))} value={pct} onChange={setPct} />
            <div className="small">{pct >= 51 ? 'Controle: você decide preço do ingresso, folha, reforços, obras e patrocínio. Ágio de 15%.' : 'Minoritário: recebe dividendos e acompanha, mas não manda.'}</div>
            {c.id === g.character.clubId ? <div className="small">⚽ É o clube do seu coração.</div> : <div className="small">⚠️ Não é o seu time do coração: sua torcida pode estranhar.</div>}
            <div className="row between"><span>Preço</span><b>{brl(stakePrice(g, c.id, pct))}</b></div>
            <button className="btn" disabled={g.finance.balance < stakePrice(g, c.id, pct)} onClick={() => run((s) => { const r = buyStake(s, c.id, pct); if (r.ok) setSel(null); return r; })}>Comprar {pct}%</button>
            {g.finance.balance < stakePrice(g, c.id, pct) && <div className="tiny muted">Saldo insuficiente.</div>}
          </div>
        </Modal>
      )}
      <Tip as="div" className="tiny muted">{BUYABLE.length} clubes à venda (Séries A, B, C e estaduais).</Tip>
    </div>
  );
}

function Owned() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const o = ensureOwnership(g)!;
  const club = clubById(o.clubId);
  const ctl = hasControl(o);
  const value = clubValue(g, o.clubId);
  const [aporte, setAporte] = useState(false);
  const [more, setMore] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const act = (fn: (s: GameState) => { ok: boolean; msg: string }) => run((s) => fn(s));
  const m = o.lastMonth;
  const spOn = o.sponsor && o.sponsor.until > g.now;
  const str = g.league.strength[o.clubId] ?? club.strength;
  return (
    <div className="stack">
      <Card>
        <div className="row" style={{ gap: 14, alignItems: 'center' }}>
          <Crest clubId={o.clubId} size={56} />
          <div className="grow">
            <h3 style={{ margin: 0 }}>{club.name}</h3>
            <div className="tiny muted">Série {divisionOf(g, o.clubId)} • {club.stadium} • dono desde {fmtDate(o.since)}</div>
            <span className="chip">{o.stake}% {ctl ? '• controle' : '• minoritário'}</span>
          </div>
        </div>
      </Card>
      <div className="grid g3">
        <Stat label="Sua fatia vale" value={brl(myShare(g))} sub={`clube: ${brl(value)}`} tone="gold" />
        <Stat label="Caixa do clube" value={brl(o.cash)} tone={o.cash < 0 ? 'bad' : 'good'} />
        <Stat label="Dividendos" value={brl(o.divTotal)} sub={`investido ${brl(o.invested)}`} />
      </div>
      <Card title="Torcida">
        <div className="row between"><span>Humor</span><b>{o.mood}/100</b></div>
        <Bar value={o.mood} tone="auto" />
        <div className="row between" style={{ marginTop: 8 }}><span>Força do elenco</span><b>{str.toFixed(1)}</b></div>
        <Bar value={str} max={95} />
      </Card>
      {m && (
        <Card title="Último fechamento">
          <div className="small stack" style={{ gap: 2 }}>
            <div className="row between"><span>Bilheteria ({m.games} jogos)</span><b>{brl(m.gate)}</b></div>
            <div className="row between"><span>TV</span><b>{brl(m.tv)}</b></div>
            <div className="row between"><span>Patrocínio</span><b>{brl(m.sponsor)}</b></div>
            <div className="row between"><span>Sócios e loja</span><b>{brl(m.socio)}</b></div>
            <div className="row between"><span>Folha</span><b>-{brl(m.payroll)}</b></div>
            <div className="row between"><span>Operação</span><b>-{brl(m.ops)}</b></div>
            {m.interest > 0 && <div className="row between"><span>Juros da dívida</span><b>-{brl(m.interest)}</b></div>}
            <div className="row between"><span><b>Resultado</b></span><b style={{ color: m.net >= 0 ? 'var(--good)' : 'var(--bad)' }}>{brl(m.net)}</b></div>
            {m.dividend > 0 && <div className="row between"><span>Dividendos pagos a você</span><b>{brl(m.dividend)}</b></div>}
          </div>
        </Card>
      )}
      {!m && <Notice>O primeiro fechamento sai no dia 1º do mês.</Notice>}
      {o.opps.map((p) => (
        <Card key={p.id} title={`📨 ${p.title}`}>
          <div className="small">{p.text}</div>
          <div className="row" style={{ gap: 8, marginTop: 8 }}>
            <button className="btn" disabled={!ctl} onClick={() => act((s) => answerOpp(s, p.id, true))}>Vender por {brl(p.amount)}</button>
            <button className="btn ghost" onClick={() => act((s) => answerOpp(s, p.id, false))}>Recusar</button>
          </div>
        </Card>
      ))}
      <Card title="Diretoria">
        {!ctl && <Notice tone="warn">Com {o.stake}% você não manda. Compre {51 - o.stake}% a mais para decidir.</Notice>}
        <div className="stack">
          <div><div className="small"><b>Preço do ingresso</b></div>
            <Seg options={TICKET_LVLS.map((t) => ({ id: t.id as number, label: t.label }))} value={o.ticketLvl} onChange={(v) => act((s) => setTicketLvl(s, v as 0 | 1 | 2))} />
            <div className="tiny muted">{TICKET_LVLS[o.ticketLvl].desc}</div></div>
          <div><div className="small"><b>Folha salarial</b></div>
            <Seg options={PAYROLL_LVLS.map((t) => ({ id: t.id as number, label: t.label }))} value={o.payrollLvl} onChange={(v) => act((s) => setPayrollLvl(s, v as 0 | 1 | 2))} />
            <div className="tiny muted">{PAYROLL_LVLS[o.payrollLvl].desc}</div></div>
          <button className="btn" disabled={!ctl} onClick={() => act(reinforce)}>Contratar reforços ({brl(reinforceCost(g, o))} do caixa)</button>
        </div>
      </Card>
      <Card title="Estádio">
        <div className="small">{club.stadium}: obras concluídas {o.works}/{WORKS.length}</div>
        {o.building ? <div className="small">🏗️ {WORKS[o.building.level - 1].name} — pronta em {fmtDate(o.building.done)}</div>
          : o.works < WORKS.length && <button className="btn" disabled={!ctl} onClick={() => act(startWorks)}>{WORKS[o.works].name} ({brl(worksCost(g, o))})</button>}
      </Card>
      <Card title="Patrocínio master">
        {spOn ? <div className="small">{SPONSORS.find((x) => x.id === o.sponsor!.id)!.emoji} {SPONSORS.find((x) => x.id === o.sponsor!.id)!.name} • {brl(sponsorMonthly(g, o, o.sponsor!.id))}/mês até {fmtDate(o.sponsor!.until)}</div>
          : <div className="stack">{SPONSORS.map((sp) => (
            <button key={sp.id} className="btn ghost" disabled={!ctl || (!!sp.moodReq && o.mood < sp.moodReq)} onClick={() => act((s) => signSponsor(s, sp.id))}>
              {sp.emoji} {sp.name} — {brl(sponsorMonthly(g, o, sp.id))}/mês • {sp.months} meses{sp.moodReq ? ` • torcida ≥ ${sp.moodReq}` : ''}
            </button>))}</div>}
      </Card>
      <Card title="Dinheiro">
        <div className="stack">
          <button className="btn ghost" onClick={() => act(toggleDividends)}>{o.dividends ? '✅ Pagar dividendos' : '⏸️ Lucro fica no caixa'} (toque para trocar)</button>
          <button className="btn" onClick={() => setAporte(true)}>Aportar no caixa</button>
          {o.stake < 100 && <button className="btn ghost" onClick={() => setMore(true)}>Comprar mais ações</button>}
          <button className="btn ghost" onClick={() => setConfirm(true)}>Vender minha participação</button>
        </div>
      </Card>
      {o.log.length > 0 && <Card title="Histórico">{o.log.slice(0, 8).map((l, i) => <div key={i} className="tiny"><span className="muted">{fmtDate(l.t)}</span> {l.text}</div>)}</Card>}
      {aporte && (
        <Modal title="Aportar no caixa" onClose={() => setAporte(false)}>
          <div className="stack">{[100_000, 500_000, 2_000_000, 10_000_000].map((v) => (
            <button key={v} className="btn" disabled={g.finance.balance < v} onClick={() => { act((s) => injectCash(s, v)); setAporte(false); }}>{brl(v)}</button>))}</div>
        </Modal>
      )}
      {more && (
        <Modal title="Comprar mais" onClose={() => setMore(false)}>
          <div className="stack">{STAKES.filter((p) => o.stake + p <= 100).map((p) => (
            <button key={p} className="btn" disabled={g.finance.balance < stakePrice(g, o.clubId, p, o.stake)} onClick={() => { act((s) => buyStake(s, o.clubId, p)); setMore(false); }}>+{p}% — {brl(stakePrice(g, o.clubId, p, o.stake))}</button>))}</div>
        </Modal>
      )}
      {confirm && (
        <Modal title="Vender participação" onClose={() => setConfirm(false)}>
          <div className="stack">
            <div className="small">Você recebe cerca de {brl(Math.round(myShare(g) * 0.92))} (taxas de 8%, dívidas do caixa descontadas).</div>
            <button className="btn" onClick={() => { run((s) => sellStake(s)); setConfirm(false); }}>Confirmar venda</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
