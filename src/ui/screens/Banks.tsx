import { useState } from 'react';
import { Tip } from '../tips';
import { Landmark, Plus } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { BANKS, bankById } from '../../data/banks';
import { MAX_BANKS, accountsOf, closeAccount, openAccount, openBlocker, setDefaultCard, setMainBank, transferMoney } from '../../engine/banks';
import { cardAvailable, holderAvailable, holderUsed, limitCap, mainBalance, requestLimit, totalCardLimit } from '../../engine/finance';
import { brl } from '../../engine/util';
import type { CardHolder } from '../../engine/types';
import { Bar, Card, Modal, Stat } from '../components/ui';
import { PixLimits } from './GiftPix';

export function BankBadge({ id }: { id: string }) {
  const b = bankById(id);
  return <span className="bank-badge" style={{ background: b.color, color: b.id === 'bb' ? '#0b2a6b' : '#fff' }} title={b.name}>{b.short.slice(0, 5)}</span>;
}

type Row = { id: string; bankId: string; balance: number; h: CardHolder; main: boolean; openedAt?: number };

export function Banks() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [xfer, setXfer] = useState(false);
  const f = g.finance;
  const banks = accountsOf(g);
  const rows: Row[] = [{ id: 'main', bankId: f.mainBank ?? 'caixa', balance: mainBalance(g), h: f as CardHolder, main: true }, ...banks.map((a) => ({ id: a.id, bankId: a.bankId, balance: a.balance, h: a as CardHolder, main: false, openedAt: a.openedAt }))];
  const pref = f.defaultCard ?? 'main';
  const r = (fn: (s: typeof g) => { ok: boolean; error?: string }, msg: string) => run((s) => { const x = fn(s); return { ok: x.ok, msg: x.ok ? msg : x.error! }; });
  return (
    <div className="stack">
      <div className="grid g3">
        <Stat label="Saldo total" value={brl(f.balance)} sub={`${rows.length} conta(s)`} tone="gold" />
        <Stat label="Limite somado" value={brl(totalCardLimit(g))} sub="todos os cartões" />
        <Stat label="Disponível" value={brl(cardAvailable(g))} tone="good" />
      </div>
      <button className="btn" onClick={() => setXfer(true)}>Transferir entre minhas contas</button>
      <PixLimits />
      {rows.map((a) => {
        const bank = bankById(a.bankId);
        const used = holderUsed(a.h);
        const cap = limitCap(g, a.bankId);
        return (
          <Card key={a.id}>
            <div className="bank-acc">
              <div className="head">
                <BankBadge id={a.bankId} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="bold ellipsis">{bank.name}</div>
                  <div className="tiny muted">{a.main ? '⭐ Conta principal (salário) • ' : ''}{bank.fee > 0 ? `Tarifa ${brl(bank.fee, true)}/mês` : 'Sem tarifa'}{bank.yieldPct > 0 ? ` • rende ${(bank.yieldPct * 100).toFixed(2).replace('.', ',')}% ao mês` : ''}</div>
                </div>
                <b className="gold">{brl(a.balance, true)}</b>
              </div>
              {a.h.cardLimit > 0 ? (
                <>
                  <div className="row between small"><span>Cartão: limite {brl(a.h.cardLimit)}</span><span className="muted">usado {brl(used)} • livre {brl(holderAvailable(a.h))}</span></div>
                  <Bar value={used} max={Math.max(1, a.h.cardLimit)} tone="inverse" thin />
                  <div className="tiny muted">Limite máximo que o {bank.short} liberaria hoje: ~{brl(cap)}</div>
                </>
              ) : <div className="small muted">Sem cartão neste banco.</div>}
              <div className="actions">
                <button className="btn sm" onClick={() => r((s) => requestLimit(s, a.id), a.h.cardLimit > 0 ? 'Pedido enviado: limite aumentado!' : 'Cartão aprovado!')}>{a.h.cardLimit > 0 ? 'Pedir aumento de limite' : 'Pedir cartão'}</button>
                {a.h.cardLimit > 0 && <button className={`btn sm ${pref === a.id ? 'primary' : ''}`} onClick={() => r((s) => setDefaultCard(s, a.id), `Cartão do ${bank.short} será o primeiro nas compras.`)}>{pref === a.id ? '✓ Cartão preferido' : 'Usar primeiro'}</button>}
                {!a.main && <button className="btn sm" onClick={() => r((s) => setMainBank(s, a.id), `Salário agora cai no ${bank.short}.`)}>Receber salário aqui</button>}
                {!a.main && <button className="btn sm" onClick={() => r((s) => closeAccount(s, a.id), 'Conta encerrada.')}>Encerrar conta</button>}
              </div>
            </div>
          </Card>
        );
      })}
      <Card title="Abrir conta em outro banco" icon={<Landmark size={20} />} aside={`${banks.length}/${MAX_BANKS}`}>
        <Tip className="tiny dim">Cada banco aprova um limite próprio (começa baixo e sobe com o uso e a conta em dia). Abrir conta consulta seu crédito e tira alguns pontos do score. Ganhou muito dinheiro? Os bancos premium liberam limites bem maiores.</Tip>
        <div className="stack">
          {BANKS.filter((b) => !rows.some((x) => x.bankId === b.id)).map((b) => {
            const why = openBlocker(g, b);
            return (
              <div key={b.id} className="bank-open">
                <div className="row" style={{ gap: 10 }}>
                  <BankBadge id={b.id} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="small bold">{b.name}</div>
                    <div className="tiny muted">{b.perk}</div>
                    <div className="tiny muted">{b.fee > 0 ? `Tarifa ${brl(b.fee, true)}/mês` : 'Sem tarifa'}{b.yieldPct > 0 ? ` • rende ${(b.yieldPct * 100).toFixed(2).replace('.', ',')}% a.m.` : ''} • score {b.minScore}+{b.minIncome ? ` • renda ${brl(b.minIncome)}+` : ''}{b.minWealth ? ` • patrimônio ${brl(b.minWealth)}+` : ''}</div>
                  </div>
                  <button className="btn sm primary" disabled={!!why} onClick={() => r((s) => openAccount(s, b.id), `Conta aberta no ${b.short}!`)}><Plus size={14} /> Abrir</button>
                </div>
                {why && <div className="tiny bad">{why}</div>}
              </div>
            );
          })}
        </div>
      </Card>
      {xfer && <Transfer rows={rows} onClose={() => setXfer(false)} />}
    </div>
  );
}

function Transfer({ rows, onClose }: { rows: Row[]; onClose: () => void }) {
  const run = useGame((s) => s.run);
  const [from, setFrom] = useState(rows[0].id);
  const [to, setTo] = useState(rows[1]?.id ?? rows[0].id);
  const [val, setVal] = useState(100);
  const src = rows.find((x) => x.id === from)!;
  return (
    <Modal title="Transferir entre contas" onClose={onClose}>
      <div className="stack">
        <div className="field"><label>De</label><select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>{rows.map((x) => <option key={x.id} value={x.id}>{bankById(x.bankId).short} ({brl(x.balance)})</option>)}</select></div>
        <div className="field"><label>Para</label><select className="input" value={to} onChange={(e) => setTo(e.target.value)}>{rows.map((x) => <option key={x.id} value={x.id}>{bankById(x.bankId).short}</option>)}</select></div>
        <div className="field"><label>Valor</label><input className="input" type="number" min={1} value={val} onChange={(e) => setVal(Math.max(0, Number(e.target.value)))} /></div>
        <div className="row wrap" style={{ gap: 6 }}>{[100, 500, 1000].map((v) => <button key={v} className="chip" onClick={() => setVal(v)}>{brl(v)}</button>)}<button className="chip" onClick={() => setVal(Math.floor(src.balance))}>Tudo</button></div>
        <Tip className="small">Pix entre as suas contas é grátis e na hora. O salário e os prêmios caem na conta principal; gastos saem primeiro dela.</Tip>
        <button className="btn primary" onClick={() => { if (run((s) => { const x = transferMoney(s, from, to, val); return { ok: x.ok, msg: x.ok ? `${brl(val)} transferidos.` : x.error! }; })) onClose(); }}>Transferir</button>
      </div>
    </Modal>
  );
}
