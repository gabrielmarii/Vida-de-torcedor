import { useState } from 'react';
import { CreditCard, Landmark, PiggyBank, Receipt, TrendingUp, Wallet } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { cardAvailable, cardUsed, invest, loanRate, maxLoan, monthlyBills, moveSavings, netWorth, payBill, payInvoice, takeLoan } from '../../engine/finance';
import { fmtDate, fmtShortDate } from '../../engine/time';
import { brl } from '../../engine/util';
import type { TxCategory } from '../../engine/types';
import { Bar, Card, Empty, Seg, Stat, Tabs } from '../components/ui';

type Sub = 'resumo' | 'contas' | 'cartao' | 'investir' | 'emprestimo' | 'extrato';

const CAT_NAMES: Record<TxCategory, string> = {
  salario: 'Salário', moradia: 'Moradia', contas: 'Contas', alimentacao: 'Alimentação', transporte: 'Transporte', futebol: 'Futebol', viagens: 'Viagens',
  hospedagem: 'Hospedagem', compras: 'Compras', saude: 'Saúde', educacao: 'Educação', lazer: 'Lazer', cartao: 'Cartão', emprestimo: 'Empréstimo',
  investimento: 'Investimento', negocio: 'Negócio', outros: 'Outros', familia: 'Família',
};

export function FinanceScreen() {
  const nav = useNav();
  const [sub, setSub] = useState<Sub>((nav.sub as Sub) ?? 'resumo');
  return (
    <div className="stack">
      <h2 style={{ fontSize: 24 }}>Finanças</h2>
      <Tabs value={sub} onChange={setSub} tabs={[{ id: 'resumo', label: 'Resumo' }, { id: 'contas', label: 'Contas' }, { id: 'cartao', label: 'Cartão' }, { id: 'investir', label: 'Poupança e investimentos' }, { id: 'emprestimo', label: 'Empréstimos' }, { id: 'extrato', label: 'Extrato' }]} />
      {sub === 'resumo' && <Summary />}
      {sub === 'contas' && <Bills />}
      {sub === 'cartao' && <CardTab />}
      {sub === 'investir' && <Invest />}
      {sub === 'emprestimo' && <Loans />}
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
  const fixed = monthlyBills(structuredClone(g)).reduce((a, b) => a + b.amount, 0);
  return (
    <div className="stack">
      <div className="grid g4">
        <Stat label="Saldo" value={brl(f.balance)} tone={f.balance < 0 ? 'bad' : 'gold'} />
        <Stat label="Poupança" value={brl(f.savings)} />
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
              <div className="row between small"><span>{CAT_NAMES[c as TxCategory]}</span><b>{brl(v)}</b></div>
              <Bar value={v} max={maxCat} thin tone={c === 'futebol' || c === 'viagens' ? 'gold' : undefined} />
            </div>
          ))}
        </div>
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
          <Stat label="Limite" value={brl(f.cardLimit)} />
          <Stat label="Disponível" value={brl(cardAvailable(g))} tone="good" />
          <Stat label="Fatura aberta" value={brl(f.cardOpen, true)} sub="fecha todo dia 1º" />
        </div>
        <div className="mt"><Bar value={cardUsed(g)} max={Math.max(1, f.cardLimit)} tone="inverse" /></div>
        <p className="tiny dim">Fatura fecha no dia 1º e vence no dia 8. Valor não pago entra no rotativo com 14% de juros ao mês.</p>
      </Card>
      <Card title="Parcelamentos">
        {f.installments.length === 0 && <Empty>Nenhuma compra parcelada.</Empty>}
        {f.installments.map((i) => <div key={i.id} className="list-item small"><span className="grow">{i.desc}</span><span className="muted">{i.remaining}x restantes</span><b>{brl(i.monthly, true)}</b></div>)}
      </Card>
      <Card title="Faturas">
        {f.invoices.length === 0 && <Empty>Nenhuma fatura fechada ainda.</Empty>}
        {f.invoices.map((inv) => (
          <div key={inv.id} className="list-item">
            <div className="grow"><div className="small bold">Fatura de {fmtDate(inv.closedAt)}</div><div className="tiny muted">vence {fmtDate(inv.due)} • {inv.status}</div></div>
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
  const items = [
    { id: 'cdb' as const, name: 'CDB (renda fixa)', desc: '~0,9% ao mês, baixo risco', value: f.investments.cdb },
    { id: 'acoes' as const, name: 'Fundo de ações', desc: 'oscila bastante; média ~0,8% a.m.', value: f.investments.acoes },
    { id: 'cripto' as const, name: 'Criptomoedas', desc: 'altíssimo risco', value: f.investments.cripto },
  ];
  const r = (fn: (s: typeof g) => { ok: boolean; error?: string }, msg: string) => run((s) => { const x = fn(s); return { ok: x.ok, msg: x.ok ? msg : x.error! }; });
  return (
    <div className="stack">
      <Card>
        <div className="field"><label>Valor</label><input className="input" type="number" min={1} value={amount} onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))} /></div>
        <p className="tiny dim">Rendimentos creditados todo dia 1º (simulados).</p>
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
        {g.finance.loans.map((l) => <div key={l.id} className="list-item small"><span className="grow">{brl(l.principal)} a {(l.rate * 100).toFixed(1)}% a.m.</span><span className="muted">{l.remaining}x de {brl(l.monthly, true)}</span><span>próx. {fmtShortDate(l.nextDue)}</span></div>)}
      </Card>
    </div>
  );
}

function Statement() {
  const g = useGame((s) => s.game)!;
  const [cat, setCat] = useState<'todas' | TxCategory>('todas');
  const list = g.finance.transactions.filter((t) => cat === 'todas' || t.category === cat).slice(0, 150);
  return (
    <Card title="Extrato" aside={
      <select className="input" style={{ width: 'auto', padding: '6px 10px' }} value={cat} onChange={(e) => setCat(e.target.value as TxCategory)}>
        <option value="todas">Todas</option>
        {Object.entries(CAT_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    }>
      {list.length === 0 && <Empty>Sem movimentações.</Empty>}
      <div className="list">
        {list.map((t) => (
          <div key={t.id} className="list-item small">
            <div className="grow" style={{ minWidth: 0 }}><div className="ellipsis">{t.desc}</div><div className="tiny muted">{fmtDate(t.t)} • {CAT_NAMES[t.category]}{t.method === 'credito' ? ' • cartão' : ''}</div></div>
            <b className={t.amount > 0 ? 'good' : ''}>{t.amount > 0 ? '+' : ''}{brl(t.amount, true)}</b>
          </div>
        ))}
      </div>
    </Card>
  );
}
