import { useState } from 'react';
import { Tip } from '../tips';
import { AlertTriangle, BarChart3, CalendarDays, Lightbulb, Scale, TrendingDown } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { addGoal } from '../../engine/finance';
import {
  budgetForecast, catHistory, catName, debtSummary, goalIdeas, goalPace, monthKeys, monthTotal, renegotiateLoan, renegotiateQuote, settleOverdue, settleQuote,
} from '../../engine/lifeUp';
import { fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { Bar, Card, Empty, Notice, Seg, Stat } from '../components/ui';

const PALETTE = ['#ff5f57', '#ffc94d', '#36d399', '#6aa6ff', '#c08bff', '#ff8bd1', '#ffb547', '#4fd1a5', '#a0a0b8'];
const MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const monthLabel = (k: string) => `${MONTH_SHORT[Number(k.slice(5)) - 1]}/${k.slice(2, 4)}`;

/** Rosca em SVG: fatias por categoria. */
function Donut({ parts, center }: { parts: [string, number][]; center: string }) {
  const total = parts.reduce((a, [, v]) => a + v, 0) || 1;
  const R = 42;
  const C = 2 * Math.PI * R;
  let off = 0;
  return (
    <svg viewBox="0 0 110 110" width={132} height={132} role="img" aria-label="Gastos do mês por categoria">
      <circle cx="55" cy="55" r={R} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="16" />
      {parts.map(([c, v], i) => {
        const len = (v / total) * C;
        const el = <circle key={c} cx="55" cy="55" r={R} fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth="16" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} transform="rotate(-90 55 55)" />;
        off += len;
        return el;
      })}
      <text x="55" y="52" textAnchor="middle" fontSize="8" fill="var(--muted)">gasto no mês</text>
      <text x="55" y="65" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text)">{center}</text>
    </svg>
  );
}

/** 41. Gráfico do orçamento mensal com previsão até o fim do mês. */
export function BudgetChart() {
  const g = useGame((s) => s.game)!;
  const f = budgetForecast(g);
  const pie: [string, number][] = [...Object.entries(g.lifeUp?.cat[new Date(g.now).toISOString().slice(0, 7)] ?? {})].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const overall = f.totalLimit ? f.totalSpent / f.totalLimit : 0;
  return (
    <Card title="Gráfico do mês" icon={<BarChart3 size={20} />} aside={`dia ${f.day} de ${f.dim}`}>
      {pie.length === 0 ? <Empty>Sem gastos neste mês ainda. O gráfico aparece com a primeira compra.</Empty> : (
        <div className="lm-chart">
          <Donut parts={pie} center={brl(f.totalSpent)} />
          <ul className="lm-legend">
            {pie.map(([c, v], i) => <li key={c}><i style={{ background: PALETTE[i % PALETTE.length] }} /> <span>{catName(c)}</span> <b>{brl(v)}</b></li>)}
          </ul>
        </div>
      )}
      {f.rows.length > 0 && (
        <div className="col mt">
          <div className="small">Previsão para o fim do mês: <b className={f.totalLimit && f.projectedTotal > f.totalLimit ? 'bad' : ''}>{brl(f.projectedTotal)}</b>{f.totalLimit ? ` de ${brl(f.totalLimit)} em tetos (${Math.round(overall * 100)}% usados)` : ''}</div>
          {f.rows.map((r) => (
            <div key={r.cat}>
              <div className="row between small"><span>{catName(r.cat)}</span><span>{brl(r.spent)} • previsão <b className={r.state === 'estoura' ? 'bad' : r.state === 'atencao' ? 'warn' : 'good'}>{brl(r.projected)}</b> / {brl(r.limit)}</span></div>
              <div className="lm-track" title={`${f.day}/${f.dim} do mês`}>
                <Bar value={r.spent} max={r.limit} thin tone={r.state === 'estoura' ? 'bad' : r.state === 'atencao' ? 'warn' : 'good'} />
                <span className="lm-tick" style={{ left: `${Math.min(100, f.frac * 100)}%` }} />
              </div>
              {r.state !== 'ok' && <div className="tiny muted">{r.state === 'estoura' ? '⚠️ No ritmo atual você estoura o teto.' : '⏳ Perto do teto: segure um pouco.'}</div>}
            </div>
          ))}
          <Tip className="tiny dim">A marcação mostra onde o mês está. Barra à frente dela = gastando mais rápido que o calendário.</Tip>
        </div>
      )}
      {f.rows.length === 0 && pie.length > 0 && <p className="tiny dim mt">Defina tetos acima para ver a previsão por categoria.</p>}
    </Card>
  );
}

const ST_LABEL = { feita: '✅ Concluída', 'sem-prazo': 'Sem prazo', 'em-dia': '🟢 Em dia', atrasada: '🔴 Atrasada', adiantada: '🚀 Adiantada' } as const;

/** 42. Coach de metas: ritmo, previsão e sugestões prontas. */
export function GoalCoach() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const goals = g.finance.goals ?? [];
  const ideas = goalIdeas(g);
  return (
    <Card title="Coach de metas" icon={<Lightbulb size={20} />}>
      {goals.length === 0 && <Empty>Nenhuma meta ainda. Escolha uma sugestão abaixo.</Empty>}
      <div className="col">
        {goals.map((x) => {
          const p = goalPace(g, x.id)!;
          return (
            <div key={x.id} className="small">
              <div className="row between"><b>{x.emoji} {x.name}</b><span>{ST_LABEL[p.state]} • {Math.round(p.pct * 100)}%</span></div>
              <div className="tiny muted">
                {p.state === 'feita' ? 'Parabéns!' : p.need > 0 ? `Para chegar no prazo: ${brl(p.need)}/mês.` : 'Defina um prazo para o jogo calcular o ritmo.'}
                {p.eta > 0 && p.state !== 'feita' ? ` No aporte automático atual você chega em ${fmtDate(p.eta)}.` : ''}
              </div>
            </div>
          );
        })}
      </div>
      {ideas.length > 0 && (
        <>
          <div className="tiny upper muted mt">Sugestões para você</div>
          <div className="list">
            {ideas.slice(0, 4).map((i) => (
              <div key={i.key} className="list-item">
                <div className="grow"><div className="bold small">{i.emoji} {i.name}</div><div className="tiny muted">{brl(i.target)} em {i.months} meses ({brl(i.target / i.months)}/mês) • {i.why}</div></div>
                <button className="btn sm primary" onClick={() => run((s) => { const r = addGoal(s, i.name, i.emoji, i.target, i.months, 0); return { ok: r.ok, msg: r.ok ? `Meta criada: ${i.name}.` : r.error! }; })}>Criar</button>
              </div>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

/** 43. Dívidas com aviso e renegociação. */
export function DebtTab() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const d = debtSummary(g);
  const q = settleQuote(g);
  const [open, setOpen] = useState<string | null>(null);
  const [months, setMonths] = useState(24);
  const quote = open ? renegotiateQuote(g, open, months) : null;
  return (
    <div className="stack">
      <Notice tone={d.level === 'critico' ? 'bad' : d.level === 'atencao' ? 'warn' : 'good'} icon={d.level === 'ok' ? '✅' : '⚠️'}>
        {d.items.length === 0 ? 'Sem dívidas. Seu nome está limpo!' : d.level === 'critico' ? 'Situação crítica: há contas atrasadas ou parcelas acima de 50% da renda.' : d.level === 'atencao' ? 'Atenção: as parcelas passam de 30% da sua renda.' : 'Dívidas sob controle.'}
      </Notice>
      <div className="grid g3">
        <Stat label="Total devido" value={brl(d.total)} tone={d.total ? 'bad' : 'good'} />
        <Stat label="Parcelas por mês" value={brl(d.monthly)} sub={g.job ? `${Math.round(d.ratio * 100)}% do salário` : 'sem renda fixa'} />
        <Stat label="Score de crédito" value={Math.round(g.finance.creditScore)} />
      </div>
      {q.count > 0 && (
        <Card title="Acordo para contas atrasadas" icon={<AlertTriangle size={20} />}>
          <p className="small">{q.count} conta(s) em atraso. Com o acordo você paga o valor original + 30% da multa: <b>{brl(q.total, true)}</b> (economiza {brl(q.saved, true)}) e ganha +20 no score.</p>
          <button className="btn primary" onClick={() => run((s) => { const r = settleOverdue(s); return { ok: r.ok, msg: r.ok ? 'Acordo fechado! Contas quitadas.' : r.error! }; })}>Fechar acordo ({brl(q.total, true)})</button>
        </Card>
      )}
      <Card title="Tudo que você deve" icon={<TrendingDown size={20} />}>
        {d.items.length === 0 && <Empty>Nada em aberto.</Empty>}
        <div className="list">
          {d.items.map((i) => (
            <div key={i.id} className="list-item" style={{ display: 'block' }}>
              <div className="row between"><b className={`small ${i.late ? 'bad' : ''}`}>{i.kind === 'emprestimo' ? '🏦' : i.kind === 'conta' ? '🧾' : '💳'} {i.label}</b><b className="small">{brl(i.total)}</b></div>
              <div className="tiny muted">{i.note}{i.monthly ? ` • ${brl(i.monthly)}/mês` : ''}</div>
              {i.kind === 'emprestimo' && <button className="btn sm mt" onClick={() => setOpen(open === i.id ? null : i.id)}><Scale size={14} /> Renegociar prazo</button>}
              {open === i.id && quote && (
                <div className="mt small">
                  <div className="row wrap" style={{ gap: 8 }}>
                    <Seg value={months} onChange={setMonths} options={[12, 24, 36, 48, 60].map((m) => ({ id: m, label: `${m}x` }))} />
                  </div>
                  <p className="tiny muted">Hoje: {brl(i.monthly, true)} × {g.finance.loans.find((l) => l.id === i.id)?.remaining} = {brl(quote.oldTotal)}. Novo: <b>{brl(quote.monthly, true)}</b> × {months} = {brl(quote.total)} (juros {(quote.rate * 100).toFixed(1)}% a.m.). Prazo maior alivia o mês, mas custa mais no total. Score −10.</p>
                  <button className="btn sm primary" onClick={() => run((s) => { const r = renegotiateLoan(s, i.id, months); if (r.ok) setOpen(null); return { ok: r.ok, msg: r.ok ? `Renegociado: ${months}x de ${brl(quote.monthly, true)}.` : r.error! }; })}>Confirmar renegociação</button>
                </div>
              )}
            </div>
          ))}
        </div>
        <Tip className="tiny dim">Você recebe um aviso 3 dias antes de parcela e fatura, e quando uma conta vence com saldo insuficiente.</Tip>
      </Card>
    </div>
  );
}

/** 48. Histórico de gastos por categoria (12 meses). */
export function HistoryTab() {
  const g = useGame((s) => s.game)!;
  const keys = monthKeys(g.now, 12);
  const [month, setMonth] = useState(keys[keys.length - 1]);
  const totals = keys.map((k) => monthTotal(g, k));
  const max = Math.max(1, ...totals);
  const rows = catHistory(g, month);
  const total = monthTotal(g, month);
  const avg = totals.filter((v) => v > 0).reduce((a, b) => a + b, 0) / Math.max(1, totals.filter((v) => v > 0).length);
  const top = rows[0];
  return (
    <div className="stack">
      <Card title="Gastos por mês" icon={<BarChart3 size={20} />} aside={`média ${brl(avg)}`}>
        <div className="chart lm-months">
          {keys.map((k, i) => (
            <button key={k} type="button" className={`col2 lm-mcol ${k === month ? 'sel' : ''}`} onClick={() => setMonth(k)} title={`${monthLabel(k)}: ${brl(totals[i])}`} aria-label={`${monthLabel(k)} ${brl(totals[i])}`}>
              <div className="b" style={{ height: `${(totals[i] / max) * 100}%`, background: k === month ? 'var(--gold)' : 'var(--accent)' }} />
            </button>
          ))}
        </div>
        <div className="row" style={{ gap: 2 }}>{keys.map((k) => <span key={k} className="tiny muted grow center">{monthLabel(k).slice(0, 3)}</span>)}</div>
      </Card>
      <Card title={`Categorias em ${monthLabel(month)}`} icon={<CalendarDays size={20} />} aside={brl(total)}>
        {rows.length === 0 && <Empty>Sem gastos registrados neste mês.</Empty>}
        {top && <p className="small">Maior gasto: <b>{catName(top.cat)}</b> ({brl(top.value)}, {Math.round((top.value / Math.max(1, total)) * 100)}% do mês).</p>}
        <div className="col">
          {rows.map((r) => (
            <div key={r.cat}>
              <div className="row between small">
                <span>{catName(r.cat)}</span>
                <span><b>{brl(r.value)}</b> <span className={`tiny ${r.delta > 0.1 ? 'bad' : r.delta < -0.1 ? 'good' : 'muted'}`}>{r.prev ? `${r.delta > 0 ? '▲' : r.delta < 0 ? '▼' : '='} ${Math.abs(Math.round(r.delta * 100))}% vs. mês anterior` : 'novo'}</span></span>
              </div>
              <Bar value={r.value} max={rows[0].value} thin tone={r.value > r.avg * 1.3 && r.avg > 0 ? 'warn' : undefined} />
              <div className="tiny dim">média dos últimos meses: {brl(r.avg)}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

