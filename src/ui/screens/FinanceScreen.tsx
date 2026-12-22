import { peek } from '../../engine/peek';
import { useState } from 'react';
import { FriendDebts } from './FriendsScreen';
import { Banks } from './Banks';
import { Lottery } from './Lottery';
import { CreditCard, FileText, Landmark, PiggyBank, Receipt, Target, TrendingUp, Wallet } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { INVEST_INFO, addGoal, budgetStatus, cardAvailable, cardHolders, cardName, cardUsed, ensureMoney, totalCardLimit, fileTax, goalMove, goalsTotal, invest, investTotal, loanRate, maxLoan, monthSpend, monthlyBills, moveSavings, netWorth, payBill, payInvoice, payOffInstallment, payOffLoan, removeGoal, requestLimit, setBudget, takeLoan, taxPreview, taxWindow } from '../../engine/finance';
import { fmtDate, fmtShortDate } from '../../engine/time';
import { brl } from '../../engine/util';
import type { InvestKind, TxCategory } from '../../engine/types';
import { ClubOwner } from './ClubOwner';
import { Luxury } from './Luxury';
import { BudgetChart, DebtTab, GoalCoach, HistoryTab } from './LifeMoney';
import { Bar, Card, Empty, GroupTabs, Seg, Stat } from '../components/ui';

type Sub = 'resumo' | 'bancos' | 'loteria' | 'orcamento' | 'contas' | 'cartao' | 'investir' | 'emprestimo' | 'dividas' | 'historico' | 'imposto' | 'extrato' | 'clube' | 'luxo';

const CAT_NAMES: Record<TxCategory, string> = {
  salario: 'Salário', moradia: 'Moradia', contas: 'Contas', alimentacao: 'Alimentação', transporte: 'Transporte', futebol: 'Futebol', viagens: 'Viagens',
  hospedagem: 'Hospedagem', compras: 'Compras', saude: 'Saúde', educacao: 'Educação', lazer: 'Lazer', cartao: 'Cartão', emprestimo: 'Empréstimo',
  investimento: 'Investimento', negocio: 'Negócio', outros: 'Outros', familia: 'Família', renda_extra: 'Renda extra', rendimentos: 'Rendimentos', impostos: 'Impostos', loteria: 'Loteria', presentes: 'Presentes e Pix',
};

export function FinanceScreen() {
  const nav = useNav();
  const [sub, setSub] = useState<Sub>((nav.sub as Sub) ?? 'resumo');
  return (
    <div className="stack">
      <h2 className="page-title">Finanças</h2>
      <GroupTabs value={sub} onChange={setSub} groups={[
        { id: 'resumo', label: '💰 Resumo', items: [{ id: 'resumo', label: 'Resumo' }, { id: 'extrato', label: 'Extrato' }, { id: 'orcamento', label: 'Orçamento e metas' }] },
        { id: 'bancos', label: '🏦 Bancos e contas', items: [{ id: 'bancos', label: 'Bancos' }, { id: 'cartao', label: 'Cartão' }, { id: 'contas', label: 'Contas' }] },
        { id: 'investir', label: '📈 Investir e dívidas', items: [{ id: 'investir', label: 'Investimentos' }, { id: 'emprestimo', label: 'Empréstimos' }, { id: 'dividas', label: '⚠️ Dívidas' }, { id: 'historico', label: '📈 Histórico' }, { id: 'imposto', label: 'Imposto de Renda' }, { id: 'loteria', label: 'Mega-Sena' }] },
        { id: 'patrimonio', label: '💎 Patrimônio', items: [{ id: 'clube', label: '🏢 Meu clube' }, { id: 'luxo', label: '💎 Alto padrão' }] },
      ]} />
      {sub === 'resumo' && <><Summary /><FriendDebts /></>}
      {sub === 'bancos' && <Banks />}
      {sub === 'loteria' && <Lottery />}
      {sub === 'orcamento' && <BudgetGoals />}
      {sub === 'contas' && <Bills />}
      {sub === 'cartao' && <CardTab />}
      {sub === 'investir' && <Invest />}
      {sub === 'emprestimo' && <Loans />}
      {sub === 'dividas' && <DebtTab />}
      {sub === 'historico' && <HistoryTab />}
      {sub === 'imposto' && <Tax />}
      {sub === 'clube' && <ClubOwner />}
      {sub === 'luxo' && <Luxury />}
      {sub === 'extrato' && <Statement />}
    </div>
  );
}

function Summary() {
  const g = useGame((s) => s.game)!;
  const f = g.finance;
  const since = g.now - 30 * 86400000;
  const byCat: Record<string, number> = {};
  for (const t of f.transactions) {
    if (t.t < since) break;
    if (t.amount < 0 && t.category !== 'investimento' && t.category !== 'cartao') byCat[t.category] = (byCat[t.category] ?? 0) - t.amount;
  }
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const maxCat = cats[0]?.[1] ?? 1;
  const hist = f.monthlyIncomeHistory.slice(-6);
  const maxH = Math.max(1, ...hist.flatMap((h) => [h.income, h.expense]));
  const fixed = monthlyBills(peek(g)).reduce((a, b) => a + b.amount, 0);
  return (
    <div className="stack">
      <div className="grid g4">
        <Stat label="Saldo" value={brl(f.balance)} tone={f.balance < 0 ? 'bad' : 'gold'} />
        <Stat label="Poupança" value={brl(f.savings)} sub={`+ ${brl(investTotal(g) + goalsTotal(g))} em invest./metas`} />
        <Stat label="Patrimônio líquido" value={brl(netWorth(g))} />
        <Stat label="Score de crédito" value={Math.round(f.creditScore)} sub={f.creditScore > 700 ? 'bom' : f.creditScore > 500 ? 'regular' : 'ruim'} />
      </div>
      <div className="grid g3">
        <Stat label="Salário" value={brl(g.job?.salary ?? 0)} sub={g.job ? 'mensal' : 'desempregado'} />
        <Stat label="Gastos fixos" value={brl(fixed)} sub="estimativa mensal" />
        <Stat label="Fatura aberta" value={brl(f.cardOpen)} />
      </div>
      <Card title="Gastos dos últimos 30 dias" icon={<Receipt size={20} />}>
        {cats.length === 0 && <Empty>Sem gastos registrados.</Empty>}
        <div className="col">
          {cats.map(([c, v]) => (
            <div key={c}>
              <div className="row between small"><span>{CAT_NAMES[c as TxCategory]}{g.finance.budget?.[c as TxCategory] ? ` • meta ${brl(g.finance.budget[c as TxCategory]!)}` : ''}</span><b>{brl(v)}</b></div>
              <Bar value={v} max={maxCat} thin tone={c === 'futebol' || c === 'viagens' ? 'gold' : undefined} />
            </div>
          ))}
        </div>
      </Card>
      <IncomeBySource />
      <Card title="Para onde vai seu patrimônio" icon={<Wallet size={20} />}>
        <NetWorthBar />
      </Card>
      <Card title="Entradas x saídas por mês" icon={<TrendingUp size={20} />}>
        {hist.length === 0 ? <Empty>O gráfico aparece após o primeiro mês completo.</Empty> : (
          <>
            <div className="chart">
              {hist.map((h) => (
                <div key={h.month} className="col2" title={`${h.month}: +${brl(h.income)} / -${brl(h.expense)}`}>
                  <div className="b" style={{ height: `${(h.income / maxH) * 100}%`, background: 'var(--good)' }} />
                  <div className="b" style={{ height: `${(h.expense / maxH) * 100}%`, background: 'var(--accent)' }} />
                </div>
              ))}
            </div>
            <div className="row" style={{ gap: 8 }}>{hist.map((h) => <span key={h.month} className="tiny muted grow center">{h.month.slice(5)}/{h.month.slice(2, 4)}</span>)}</div>
            <div className="row tiny muted mt" style={{ gap: 12 }}><span>■ <span className="good">entradas</span></span><span>■ <span style={{ color: 'var(--accent)' }}>saídas</span></span></div>
          </>
        )}
      </Card>
    </div>
  );
}

function Bills() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const act = useGame((s) => s.act);
  const open = g.finance.bills.filter((b) => !b.paid).sort((a, b) => a.due - b.due);
  const paid = g.finance.bills.filter((b) => b.paid).slice(-12).reverse();
  return (
    <div className="stack">
      <Card title="Contas a pagar" icon={<Receipt size={20} />} aside={
        <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={g.finance.autopay} onChange={(e) => act((s) => { s.finance.autopay = e.target.checked; })} /> Débito automático</label>
      }>
        {open.length === 0 && <Empty>Tudo em dia! ✅ As contas do mês são geradas todo dia 1º e vencem no dia 10.</Empty>}
        <div className="list">
          {open.map((b) => (
            <div key={b.id} className="list-item">
              <div className="grow">
                <div className="bold small">{b.name}</div>
                <div className={`tiny ${b.overdueDays ? 'bad' : 'muted'}`}>Vence {fmtDate(b.due)}{b.overdueDays ? ` • ${b.overdueDays} dia(s) de atraso • multa/juros ${brl(b.fine, true)}` : ''}</div>
              </div>
              <b>{brl(b.amount + b.fine, true)}</b>
              <button className="btn sm primary" onClick={() => run((s) => { const r = payBill(s, b.id); return { ok: r.ok, msg: r.ok ? 'Conta paga.' : r.error! }; })}>Pagar</button>
              <button className="btn sm" onClick={() => run((s) => { const r = payBill(s, b.id, { type: 'credito', installments: 1 }); return { ok: r.ok, msg: r.ok ? 'Conta paga no cartão.' : r.error! }; })}>Cartão</button>
            </div>
          ))}
        </div>
        <p className="tiny dim">Contas não pagas geram multa de 2% + juros, derrubam o score de crédito e podem causar corte de energia (sem TV para os jogos) ou despejo.</p>
      </Card>
      <Card title="Pagas recentemente">
        {paid.map((b) => <div key={b.id} className="list-item small"><span className="grow">{b.name}</span><span className="muted">{fmtShortDate(b.due)}</span><span>{brl(b.amount, true)}</span></div>)}
        {paid.length === 0 && <Empty>Nenhuma.</Empty>}
      </Card>
    </div>
  );
}

function CardTab() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const f = g.finance;
  return (
    <div className="stack">
      <Card title="Cartão de crédito" icon={<CreditCard size={20} />}>
        <div className="grid g3">
          <Stat label="Limite (todos os bancos)" value={brl(totalCardLimit(g))} />
          <Stat label="Disponível" value={brl(cardAvailable(g))} tone="good" />
          <Stat label="Faturas abertas" value={brl(cardHolders(g).reduce((a, h) => a + h.cardOpen, 0), true)} sub="fecham todo dia 1º" />
        </div>
        <div className="mt"><Bar value={cardUsed(g)} max={Math.max(1, totalCardLimit(g))} tone="inverse" /></div>
        <p className="tiny dim">Cada banco tem cartão e limite próprios (veja a aba Bancos). Fatura fecha no dia 1º e vence no dia 8. Valor não pago entra no rotativo com 14% de juros ao mês.</p>
        <button className="btn" onClick={() => run((s) => { const had = s.finance.cardLimit; const r = requestLimit(s); return { ok: r.ok, msg: r.ok ? (had <= 0 ? `Cartão aprovado! Limite de ${brl(s.finance.cardLimit)}.` : `Limite aumentado para ${brl(s.finance.cardLimit)}.`) : r.error! }; })}>{f.cardLimit > 0 ? 'Pedir aumento de limite' : 'Pedir cartão de crédito'}</button>
      </Card>
      <Card title="Parcelamentos">
        {cardHolders(g).every((h) => h.installments.length === 0) && <Empty>Nenhuma compra parcelada.</Empty>}
        {cardHolders(g).flatMap((h) => h.installments).map((i) => <div key={i.id} className="list-item small"><span className="grow">{i.desc}</span><span className="muted">{i.remaining}x restantes</span><b>{brl(i.monthly, true)}</b><button className="btn sm" title="Quita as parcelas restantes com 7% de desconto" onClick={() => run((s) => { const r = payOffInstallment(s, i.id); return { ok: r.ok, msg: r.ok ? 'Parcelas antecipadas com desconto.' : r.error! }; })}>Antecipar</button></div>)}
      </Card>
      <Card title="Faturas">
        {cardHolders(g).every((h) => h.invoices.length === 0) && <Empty>Nenhuma fatura fechada ainda.</Empty>}
        {cardHolders(g).flatMap((h) => h.invoices.map((inv) => ({ inv, bank: cardName(g, h) }))).sort((a, b) => b.inv.closedAt - a.inv.closedAt).map(({ inv, bank }) => (
          <div key={inv.id} className="list-item">
            <div className="grow"><div className="small bold">Fatura {bank} de {fmtDate(inv.closedAt)}</div><div className="tiny muted">vence {fmtDate(inv.due)} • {inv.status}</div></div>
            <b>{brl(inv.amount - inv.paid, true)}</b>
            {inv.status === 'fechada' && <button className="btn sm primary" onClick={() => run((s) => { const r = payInvoice(s, inv.id, inv.amount - inv.paid); return { ok: r.ok, msg: r.ok ? 'Fatura paga.' : r.error! }; })}>Pagar</button>}
            {inv.status === 'fechada' && <button className="btn sm" onClick={() => run((s) => { const r = payInvoice(s, inv.id, Math.ceil((inv.amount - inv.paid) * 0.15)); return { ok: r.ok, msg: r.ok ? 'Pagamento mínimo feito.' : r.error! }; })}>Mínimo</button>}
          </div>
        ))}
      </Card>
    </div>
  );
}

function Invest() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [amount, setAmount] = useState(500);
  const f = g.finance;
  ensureMoney(g);
  const items = (['tesouro', 'cdb', 'fii', 'acoes', 'cripto'] as InvestKind[]).map((id) => {
    const value = f.investments[id] ?? 0;
    const basis = f.basis?.[id] ?? value;
    return { id, name: INVEST_INFO[id].name, desc: INVEST_INFO[id].desc, value, profit: value - basis };
  });
  const r = (fn: (s: typeof g) => { ok: boolean; error?: string }, msg: string) => run((s) => { const x = fn(s); return { ok: x.ok, msg: x.ok ? msg : x.error! }; });
  return (
    <div className="stack">
      <Card>
        <div className="field"><label>Valor</label><input className="input" type="number" min={1} value={amount} onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))} /></div>
        <p className="tiny dim">Rendimentos creditados todo dia 1º (simulados). Poupança é isenta; nos demais, o IR é retido sobre o lucro no resgate.</p>
      </Card>
      <Card title="Poupança" icon={<PiggyBank size={20} />} aside={brl(f.savings)}>
        <p className="small muted">Rende ~0,55% ao mês. Liquidez imediata.</p>
        <div className="row wrap">
          <button className="btn primary" onClick={() => r((s) => moveSavings(s, amount), 'Depositado na poupança.')}>Depositar</button>
          <button className="btn" onClick={() => r((s) => moveSavings(s, -amount), 'Resgatado da poupança.')}>Resgatar</button>
        </div>
      </Card>
      {items.map((it) => (
        <Card key={it.id} title={it.name} icon={<TrendingUp size={20} />} aside={brl(it.value, true)}>
          <p className="small muted">{it.desc}</p>
          {it.value > 0 && <p className="tiny">Lucro/prejuízo acumulado: <b className={it.profit >= 0 ? 'good' : 'bad'}>{it.profit >= 0 ? '+' : ''}{brl(it.profit, true)}</b></p>}
          <div className="row wrap">
            <button className="btn primary" onClick={() => r((s) => invest(s, it.id, amount), 'Aplicação feita.')}>Aplicar</button>
            <button className="btn" onClick={() => r((s) => invest(s, it.id, -Math.min(amount, it.value)), 'Resgate feito.')}>Resgatar</button>
          </div>
        </Card>
      ))}
    </div>
  );
}

function Loans() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [amount, setAmount] = useState(2000);
  const [months, setMonths] = useState(12);
  const rate = loanRate(g);
  const monthly = (amount * rate) / (1 - Math.pow(1 + rate, -months));
  return (
    <div className="stack">
      <Card title="Simular empréstimo" icon={<Landmark size={20} />}>
        <div className="grid g2 collapse">
          <div className="field"><label>Valor</label><input className="input" type="number" value={amount} min={100} step={100} onChange={(e) => setAmount(Number(e.target.value))} /></div>
          <div className="field"><label>Parcelas</label><Seg value={months} onChange={setMonths} options={[6, 12, 24, 36].map((m) => ({ id: m, label: `${m}x` }))} /></div>
        </div>
        <p className="small">Taxa: <b>{(rate * 100).toFixed(1)}% a.m.</b> (depende do score) • Parcela: <b className="gold">{brl(monthly, true)}</b> • Total: {brl(monthly * months)}</p>
        <p className="tiny dim">Limite pré-aprovado: {brl(maxLoan(g))}. Parcelas debitadas no dia 15.</p>
        <button className="btn primary" onClick={() => run((s) => { const r = takeLoan(s, amount, months); return { ok: r.ok, msg: r.ok ? 'Empréstimo creditado na conta.' : r.error! }; })}>Contratar</button>
      </Card>
      <Card title="Empréstimos ativos" icon={<Wallet size={20} />}>
        {g.finance.loans.length === 0 && <Empty>Nenhum empréstimo.</Empty>}
        {g.finance.loans.map((l) => <div key={l.id} className="list-item small"><span className="grow">{brl(l.principal)} a {(l.rate * 100).toFixed(1)}% a.m.</span><span className="muted">{l.remaining}x de {brl(l.monthly, true)}</span><span>próx. {fmtShortDate(l.nextDue)}</span><button className="btn sm" title="Quita com 15% de desconto nos juros futuros" onClick={() => run((s) => { const r = payOffLoan(s, l.id); return { ok: r.ok, msg: r.ok ? 'Empréstimo quitado com desconto!' : r.error! }; })}>Quitar</button></div>)}
      </Card>
    </div>
  );
}

function Statement() {
  const g = useGame((s) => s.game)!;
  const [cat, setCat] = useState<'todas' | TxCategory>('todas');
  const [q, setQ] = useState('');
  const [dir, setDir] = useState<'tudo' | 'entradas' | 'saidas'>('tudo');
  const [days, setDays] = useState(30);
  const since = g.now - days * 86400000;
  const base = g.finance.transactions.filter((t) => t.t >= since && (cat === 'todas' || t.category === cat) && (!q || t.desc.toLowerCase().includes(q.toLowerCase())));
  const list = base.filter((t) => dir === 'tudo' || (dir === 'entradas' ? t.amount > 0 : t.amount < 0));
  const inn = base.filter((t) => t.amount > 0 && t.category !== 'investimento' && t.category !== 'emprestimo').reduce((a, t) => a + t.amount, 0);
  const out = base.filter((t) => t.amount < 0 && t.category !== 'investimento' && t.category !== 'cartao' && t.category !== 'emprestimo').reduce((a, t) => a - t.amount, 0);
  return (
    <div className="stack">
      <Card title="Extrato" aside={
        <select className="input" style={{ width: 'auto', padding: '6px 10px' }} value={cat} onChange={(e) => setCat(e.target.value as TxCategory)}>
          <option value="todas">Todas</option>
          {Object.entries(CAT_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      }>
        <div className="row wrap" style={{ gap: 8 }}>
          <input className="input grow" placeholder="Buscar (ex.: mercado, bico, uber)" value={q} onChange={(e) => setQ(e.target.value)} />
          <Seg value={days} onChange={setDays} options={[{ id: 7, label: '7 dias' }, { id: 30, label: '30 dias' }, { id: 90, label: '90 dias' }, { id: 365, label: 'Ano' }]} />
        </div>
        <Seg value={dir} onChange={setDir} options={[{ id: 'tudo', label: 'Tudo' }, { id: 'entradas', label: 'Entradas' }, { id: 'saidas', label: 'Saídas' }]} />
        <div className="grid g3">
          <Stat label="Entradas" value={brl(inn)} tone="good" />
          <Stat label="Saídas" value={brl(out)} />
          <Stat label="Resultado" value={brl(inn - out)} tone={inn - out >= 0 ? 'good' : 'bad'} sub={inn > 0 ? `poupou ${Math.round(((inn - out) / inn) * 100)}%` : undefined} />
        </div>
        {list.length === 0 && <Empty>Sem movimentações neste filtro.</Empty>}
        <div className="list">
          {list.slice(0, 200).map((t) => (
            <div key={t.id} className="list-item small">
              <div className="grow" style={{ minWidth: 0 }}><div className="ellipsis">{t.desc}</div><div className="tiny muted">{fmtDate(t.t)} • {CAT_NAMES[t.category]}{t.method === 'credito' ? ' • cartão' : ''}</div></div>
              <b className={t.amount > 0 ? 'good' : ''}>{t.amount > 0 ? '+' : ''}{brl(t.amount, true)}</b>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function IncomeBySource() {
  const g = useGame((s) => s.game)!;
  const since = g.now - 30 * 86400000;
  const by: Record<string, number> = {};
  for (const t of g.finance.transactions) {
    if (t.t < since) break;
    if (t.amount > 0 && !['investimento', 'emprestimo', 'cartao'].includes(t.category)) by[t.category] = (by[t.category] ?? 0) + t.amount;
  }
  const rows = Object.entries(by).sort((a, b) => b[1] - a[1]);
  const total = rows.reduce((a, r) => a + r[1], 0);
  return (
    <Card title="De onde vem seu dinheiro (30 dias)" icon={<TrendingUp size={20} />} aside={brl(total)}>
      {rows.length === 0 && <Empty>Nenhuma entrada ainda.</Empty>}
      <div className="col">
        {rows.map(([c, v]) => (
          <div key={c}>
            <div className="row between small"><span>{CAT_NAMES[c as TxCategory]}</span><b>{brl(v)} <span className="muted">({Math.round((v / total) * 100)}%)</span></b></div>
            <Bar value={v} max={total} thin tone="good" />
          </div>
        ))}
      </div>
      <p className="tiny dim">Quer mais uma fonte? Veja Trabalho › Renda extra.</p>
    </Card>
  );
}

function NetWorthBar() {
  const g = useGame((s) => s.game)!;
  const f = g.finance;
  const parts = [
    { label: 'Conta', v: Math.max(0, f.balance), c: 'var(--gold, #f6d365)' },
    { label: 'Poupança', v: f.savings, c: '#4fd1a5' },
    { label: 'Metas', v: goalsTotal(g), c: '#7fd3ff' },
    { label: 'Investimentos', v: investTotal(g), c: '#8a7dff' },
  ];
  const total = parts.reduce((a, p) => a + p.v, 0) || 1;
  return (
    <div className="col">
      <div className="row" style={{ height: 14, borderRadius: 8, overflow: 'hidden', gap: 2 }}>
        {parts.filter((p) => p.v > 0).map((p) => <div key={p.label} title={`${p.label}: ${brl(p.v)}`} style={{ width: `${(p.v / total) * 100}%`, background: p.c }} />)}
      </div>
      <div className="row wrap tiny muted" style={{ gap: 12 }}>
        {parts.map((p) => <span key={p.label}><span style={{ color: p.c }}>■</span> {p.label} {brl(p.v)}</span>)}
      </div>
    </div>
  );
}

const GOAL_PRESETS = [
  { name: 'Viagem para o jogo fora', emoji: '✈️', target: 3000 },
  { name: 'Reserva de emergência', emoji: '🛟', target: 10000 },
  { name: 'Carro novo', emoji: '🚗', target: 30000 },
  { name: 'Camisa e ingressos', emoji: '🎟️', target: 1200 },
];

function BudgetGoals() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const act = useGame((s) => s.act);
  const f = g.finance;
  const status = budgetStatus(g);
  const spent = monthSpend(g);
  const [cat, setCat] = useState<TxCategory>('alimentacao');
  const [val, setVal] = useState(800);
  const [gName, setGName] = useState('');
  const [gTarget, setGTarget] = useState(3000);
  const [gMonths, setGMonths] = useState(12);
  const [gAuto, setGAuto] = useState(0);
  const [move, setMove] = useState(200);
  const goals = f.goals ?? [];
  const budgetCats = (Object.keys(CAT_NAMES) as TxCategory[]).filter((c) => !['salario', 'investimento', 'cartao', 'emprestimo', 'renda_extra', 'rendimentos', 'negocio'].includes(c));
  const totalBudget = status.reduce((a, b) => a + b.limit, 0);
  return (
    <div className="stack">
      <BudgetChart />
      <Card title="Orçamento do mês" icon={<Receipt size={20} />} aside={totalBudget ? `${brl(status.reduce((a, b) => a + b.spent, 0))} de ${brl(totalBudget)}` : undefined}>
        {status.length === 0 && <Empty>Defina um teto por categoria. Você recebe alerta aos 80% e quando estourar.</Empty>}
        <div className="col">
          {status.map((b) => {
            const pct = b.spent / b.limit;
            return (
              <div key={b.cat}>
                <div className="row between small">
                  <span>{CAT_NAMES[b.cat]}</span>
                  <span><b className={pct >= 1 ? 'bad' : pct >= 0.8 ? 'warn' : ''}>{brl(b.spent)}</b> / {brl(b.limit)} <button className="btn sm" onClick={() => act((s) => setBudget(s, b.cat, 0))}>✕</button></span>
                </div>
                <Bar value={b.spent} max={b.limit} thin tone={pct >= 1 ? 'bad' : pct >= 0.8 ? 'warn' : 'good'} />
              </div>
            );
          })}
        </div>
        <div className="row wrap mt" style={{ gap: 8 }}>
          <select className="input" style={{ width: 'auto' }} value={cat} onChange={(e) => setCat(e.target.value as TxCategory)}>
            {budgetCats.map((c) => <option key={c} value={c}>{CAT_NAMES[c]}{spent[c] ? ` (gasto ${brl(spent[c])})` : ''}</option>)}
          </select>
          <input className="input" type="number" style={{ width: 120 }} min={50} step={50} value={val} onChange={(e) => setVal(Number(e.target.value))} />
          <button className="btn primary" onClick={() => run((s) => { setBudget(s, cat, val); return { ok: true, msg: `Teto de ${CAT_NAMES[cat]}: ${brl(val)}/mês.` }; })}>Definir teto</button>
        </div>
        <p className="tiny dim">Gastos no cartão contam no mês da compra. Investimentos e empréstimos não entram.</p>
      </Card>
      <Card title="Metas de economia" icon={<Target size={20} />} aside={`${brl(goalsTotal(g))} guardado`}>
        {goals.length === 0 && <Empty>Crie caixinhas para objetivos: viagem, carro, reserva. Elas rendem como a poupança.</Empty>}
        <div className="list">
          {goals.map((x) => {
            const left = x.deadline ? Math.max(1, Math.ceil((x.deadline - g.now) / (30 * 86400000))) : 0;
            const need = x.deadline ? Math.max(0, (x.target - x.saved) / left) : 0;
            return (
              <div key={x.id} className="list-item" style={{ display: 'block' }}>
                <div className="row between"><b className="small">{x.emoji} {x.name}{x.done ? ' ✅' : ''}</b><span className="small">{brl(x.saved)} / {brl(x.target)}</span></div>
                <Bar value={x.saved} max={x.target} thin tone={x.done ? 'good' : 'gold'} />
                <div className="tiny muted">{x.deadline ? `Prazo ${fmtDate(x.deadline)} • guarde ${brl(need)}/mês` : 'Sem prazo'}{x.auto ? ` • aporte automático ${brl(x.auto)} (dia 6)` : ''}</div>
                <div className="row wrap mt" style={{ gap: 6 }}>
                  <button className="btn sm primary" onClick={() => run((s) => { const r = goalMove(s, x.id, move); return { ok: r.ok, msg: r.ok ? `${brl(move)} guardados.` : r.error! }; })}>Guardar {brl(move)}</button>
                  <button className="btn sm" onClick={() => run((s) => { const r = goalMove(s, x.id, -Math.min(move, x.saved)); return { ok: r.ok, msg: r.ok ? 'Valor resgatado para a conta.' : r.error! }; })}>Resgatar</button>
                  <button className="btn sm danger" onClick={() => run((s) => { const r = removeGoal(s, x.id); return { ok: r.ok, msg: r.ok ? 'Meta encerrada e saldo devolvido.' : r.error! }; })}>Encerrar</button>
                </div>
              </div>
            );
          })}
        </div>
        <div className="field mt"><label>Valor por aporte</label><input className="input" type="number" min={10} step={50} value={move} onChange={(e) => setMove(Math.max(1, Number(e.target.value)))} /></div>
      </Card>
      <GoalCoach />
      <Card title="Nova meta" icon={<PiggyBank size={20} />}>
        <div className="row wrap" style={{ gap: 6 }}>
          {GOAL_PRESETS.map((p) => <button key={p.name} className="btn sm" onClick={() => { setGName(p.name); setGTarget(p.target); }}>{p.emoji} {p.name}</button>)}
        </div>
        <div className="grid g2 collapse mt">
          <div className="field"><label>Nome</label><input className="input" value={gName} maxLength={40} onChange={(e) => setGName(e.target.value)} /></div>
          <div className="field"><label>Valor da meta</label><input className="input" type="number" min={100} step={100} value={gTarget} onChange={(e) => setGTarget(Number(e.target.value))} /></div>
          <div className="field"><label>Prazo (meses, 0 = sem prazo)</label><input className="input" type="number" min={0} max={60} value={gMonths} onChange={(e) => setGMonths(Number(e.target.value))} /></div>
          <div className="field"><label>Aporte automático mensal (0 = desligado)</label><input className="input" type="number" min={0} step={50} value={gAuto} onChange={(e) => setGAuto(Number(e.target.value))} /></div>
        </div>
        <button className="btn primary" onClick={() => run((s) => { const emoji = GOAL_PRESETS.find((p) => p.name === gName)?.emoji ?? '🎯'; const r = addGoal(s, gName, emoji, gTarget, gMonths, gAuto); return { ok: r.ok, msg: r.ok ? 'Meta criada!' : r.error! }; })}>Criar meta</button>
      </Card>
    </div>
  );
}

function Tax() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const w = taxWindow(g);
  const years = Object.keys(g.finance.yearTotals ?? {}).map(Number).sort((a, b) => b - a);
  const cur = new Date(g.now).getUTCFullYear();
  const [year, setYear] = useState<number>(years.includes(w.year) ? w.year : (years[0] ?? cur));
  const p = taxPreview(peek(g), year);
  const ret = g.finance.tax?.[String(year)];
  const canFile = w.open && year === w.year && !ret?.filedAt;
  return (
    <div className="stack">
      <Card title={`Imposto de Renda ${year}`} icon={<FileText size={20} />} aside={year === cur ? 'ano em andamento' : ret?.filedAt ? 'entregue' : w.open && year === w.year ? 'prazo até 30/04' : 'aguardando'}>
        <div className="row wrap" style={{ gap: 6 }}>
          {[...new Set([...years, cur])].sort((a, b) => b - a).map((y) => <button key={y} className={`btn sm ${y === year ? 'primary' : ''}`} onClick={() => setYear(y)}>{y}</button>)}
        </div>
        <div className="grid g3">
          <Stat label="Salários" value={brl(p.salario)} />
          <Stat label="Renda extra / negócio" value={brl(p.extra)} sub="sem retenção" />
          <Stat label="Deduções" value={brl(p.deducoes)} sub={`saúde ${brl(p.saude)} • educ. ${brl(p.educacao)}${p.dependentes ? ` • filhos ${brl(p.dependentes)}` : ''}`} />
        </div>
        <div className="grid g3">
          <Stat label="Base de cálculo" value={brl(p.base)} />
          <Stat label="Imposto devido" value={brl(p.devido, true)} />
          <Stat label="Já retido" value={brl(p.retido, true)} sub="na fonte (estimado)" />
        </div>
        <p className="small">Resultado: <b className={p.result > 0 ? 'bad' : 'good'}>{p.result > 0.5 ? `a pagar ${brl(p.result, true)}` : p.result < -0.5 ? `restituição de ${brl(-p.result, true)}` : 'nada a pagar nem a restituir'}</b></p>
        {p.impostoInvest > 0 && <p className="tiny muted">IR já retido nos seus resgates de investimentos: {brl(p.impostoInvest, true)} (tributação exclusiva).</p>}
        {canFile && <button className="btn primary" onClick={() => run((s) => { const r = fileTax(s); return { ok: r.ok, msg: r.ok ? 'Declaração entregue!' : r.error! }; })}>Entregar declaração de {year}</button>}
        {ret?.filedAt && <p className="tiny good">Entregue em {fmtDate(ret.filedAt)}{ret.fined ? ' (fora do prazo: multa aplicada)' : ''}.{ret.refundAt ? ` Restituição em ${fmtDate(ret.refundAt)}${ret.refunded ? ' (recebida)' : ''}.` : ''}</p>}
        {!canFile && !ret?.filedAt && <p className="tiny dim">{year === cur ? 'O ano ainda está em andamento. A declaração abre em 1º de março do ano seguinte.' : 'Disponível de 1º de março a 30 de abril.'}</p>}
        <p className="tiny dim">Simplificado: tabela progressiva anual; saúde e educação (até R$ 3.561,50) e filhos abatem; renda extra e aluguel de quarto entram sem retenção. Não entregar até 30/04 gera multa e abaixa o score.</p>
      </Card>
    </div>
  );
}
