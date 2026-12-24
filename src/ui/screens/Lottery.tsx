import { useState } from 'react';
import { Tip } from '../tips';
import { Clover, Gift, Ticket } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { bankById } from '../../data/banks';
import { accountsOf } from '../../engine/banks';
import {
  CLAIM_DAYS, IR_FREE_LIMIT, MAX_PICKS, MIN_PICKS, answerRequest, claimPrize, ensureLottery, pendingPrizes, placeBet, setLuck, surpresinha, ticketCost, upcomingDraws,
} from '../../engine/lottery';
import { fmtDate, fmtDateTime, fmtWeekdayDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { Card, Empty, Notice, PeoplePicker, Seg } from '../components/ui';

const money = (v: number) => (v >= 1_000_000 ? `R$ ${(v / 1_000_000).toFixed(1).replace('.', ',')} milhões` : brl(v));

export function Lottery() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const lot = ensureLottery(g);
  const [picks, setPicks] = useState<number[]>([]);
  const [draws, setDraws] = useState(1);
  const [friends, setFriends] = useState<string[]>([]);
  const [dest, setDest] = useState('main');
  const next = upcomingDraws(g, 3);
  const cost = picks.length >= MIN_PICKS ? ticketCost(picks.length) : 0;
  const crewShare = friends.length ? (cost * 1.1) / (friends.length + 1) : cost;
  const toggle = (n: number) => setPicks(picks.includes(n) ? picks.filter((x) => x !== n) : picks.length < MAX_PICKS ? [...picks, n].sort((a, b) => a - b) : picks);
  const pend = pendingPrizes(g);
  const reqs = lot.requests.filter((q) => q.delivered || q.status !== 'pendente');
  const last = lot.draws[0];
  const open = lot.tickets.filter((t) => t.status === 'aberta');
  const done = lot.tickets.filter((t) => t.status === 'sorteada').slice(0, 8);
  const accounts = [{ id: 'main', label: bankById(g.finance.mainBank ?? 'caixa').short }, ...accountsOf(g).map((a) => ({ id: a.id, label: bankById(a.bankId).short }))];
  return (
    <div className="stack">
      <Card title="Mega-Sena" icon={<Clover size={20} />} aside={next[0] ? fmtWeekdayDate(next[0].t) : ''}>
        {next[0] && (
          <>
            <div className="small muted">{next[0].virada ? 'Mega da Virada • sem acumular' : 'Próximo sorteio'}: prêmio estimado</div>
            <div className="lot-pot gold">{money(next[0].pot)}</div>
            <Tip as="div" className="tiny muted">Sorteios às terças, quintas e sábados (20h). A Mega da Virada sai em 31/12. Apostas até 1h antes.</Tip>
          </>
        )}
        <div className="row between mt small">
          <span>Modo de sorte</span>
          <Seg value={lot.luck} onChange={(v) => run((s) => setLuck(s, v))} options={[{ id: 'real' as const, label: 'Realista' }, { id: 'sonho' as const, label: 'Sonho' }]} />
        </div>
        <p className="tiny dim">{lot.luck === 'real' ? 'Realista: 1 chance em 50 milhões por jogo simples de 6 números.' : 'Sonho: o sorteio costuma "olhar" para as suas apostas. Bom para viver as consequências de ganhar.'}</p>
      </Card>

      {pend.length > 0 && (
        <Card title="Prêmios para resgatar" icon={<Gift size={20} />}>
          <div className="stack">
            {pend.slice(0, 4).map((p) => (
              <div key={p.id} className="list-item">
                <div className="grow">
                  <div className="bold">{p.tier === 'sena' ? '🏆 SENA' : p.tier === 'quina' ? '🥈 Quina' : '🥉 Quadra'} • concurso {p.contest}</div>
                  <div className="tiny muted">Bruto {brl(p.gross)} {p.gross > IR_FREE_LIMIT ? `• IR 13,8% retido • líquido ${brl(p.net)}` : '(isento)'} • vence {fmtDate(p.expiresAt)}</div>
                </div>
                <b className="good">{brl(p.net, true)}</b>
              </div>
            ))}
            {pend.length > 4 && <div className="tiny muted">+ {pend.length - 4} prêmio(s) menores (o resgate leva todos).</div>}
            <div className="field"><label>Depositar em</label>
              <select className="input" value={dest} onChange={(e) => setDest(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
            </div>
            <button className="btn primary" onClick={() => run((s) => {
              let msg = '';
              let ok = false;
              for (const p of pendingPrizes(s)) { const r = claimPrize(s, p.id, dest); ok = ok || r.ok; msg = r.msg; }
              return { ok, msg: ok ? `Prêmio resgatado! ${msg}` : msg };
            })}>Resgatar na Caixa ({brl(pend.reduce((a, p) => a + p.net, 0), true)})</button>
            <Tip className="tiny dim">Prêmios acima de {brl(IR_FREE_LIMIT, true)} pagam 13,8% de IR na fonte. Prazo de {CLAIM_DAYS} dias. Prêmio grande vira notícia: prepare-se para os pedidos de dinheiro.</Tip>
          </div>
        </Card>
      )}

      {lot.requests.some((q) => q.status === 'pendente' && q.delivered) && (
        <Card title="Pedidos de dinheiro 💸">
          <div className="stack">
            {lot.requests.filter((q) => q.delivered && q.status === 'pendente').map((q) => (
              <div key={q.id} className="stack" style={{ gap: 6 }}>
                <div className="small bold">{q.name} <span className="muted">pede {brl(q.amount)}</span></div>
                <div className="small muted">{q.text}</div>
                <div className="row wrap" style={{ gap: 6 }}>
                  <button className="btn sm primary" onClick={() => run((s) => { const r = answerRequest(s, q.id, 'dar'); return { ok: r.ok, msg: r.msg }; })}>Ajudar ({brl(q.amount)})</button>
                  {q.kind !== 'golpe' && q.kind !== 'torcida' && <button className="btn sm" onClick={() => run((s) => { const r = answerRequest(s, q.id, 'metade'); return { ok: r.ok, msg: r.msg }; })}>Metade</button>}
                  <button className="btn sm" onClick={() => run((s) => { const r = answerRequest(s, q.id, 'recusar'); return { ok: r.ok, msg: r.msg }; })}>Recusar</button>
                </div>
              </div>
            ))}
          </div>
          <Tip className="tiny dim">Família e amigos lembram do que você faz. Pedido de estranho com pressa e promessa de lucro é golpe.</Tip>
        </Card>
      )}

      <Card title="Fazer aposta" icon={<Ticket size={20} />} aside={picks.length ? `${picks.length} números` : ''}>
        <div className="lot-grid">
          {Array.from({ length: 60 }, (_, i) => i + 1).map((n) => (
            <button key={n} className={`lot-n ${picks.includes(n) ? 'on' : ''}`} onClick={() => toggle(n)}>{String(n).padStart(2, '0')}</button>
          ))}
        </div>
        <div className="row wrap mt" style={{ gap: 6 }}>
          <button className="btn sm" onClick={() => setPicks(surpresinha(g, Math.max(6, picks.length || 6)))}>Surpresinha</button>
          <button className="btn sm" onClick={() => setPicks([])}>Limpar</button>
        </div>
        <div className="small mt">Escolha de {MIN_PICKS} a {MAX_PICKS} números. {cost ? <>Aposta de {picks.length} números: <b>{brl(cost, true)}</b> ({brl(6)} por jogo × combinações).</> : 'Selecione os números.'}</div>
        <div className="row between mt small"><span>Concursos seguidos (teimosinha)</span><Seg<number> value={draws} onChange={setDraws} options={[1, 2, 4, 8].map((n) => ({ id: n, label: `${n}x` }))} /></div>
        <div className="upper tiny muted mt">Bolão com amigos (opcional)</div>
        <PeoplePicker value={friends} onChange={setFriends} />
        {friends.length > 0 && cost > 0 && <div className="tiny muted">Com taxa de 10% do bolão, sua cota seria ~{brl(crewShare, true)} se todos topassem. Cada amigo decide. Prêmio dividido igualmente.</div>}
        <button className="btn primary mt" disabled={cost <= 0} onClick={() => { if (run((s) => placeBet(s, { numbers: picks, draws, friends }))) { setPicks([]); } }}>
          Apostar • {brl((friends.length ? crewShare : cost) * draws, true)}
        </button>
        <Tip className="tiny dim">Pago no saldo (Pix). Jogue com moderação: é entretenimento.</Tip>
      </Card>

      {last && (
        <Card title={`Último sorteio • concurso ${last.contest}`} aside={fmtDateTime(last.t)}>
          <div className="lot-balls">{last.numbers.map((n) => <span key={n} className="lot-ball">{String(n).padStart(2, '0')}</span>)}</div>
          <div className="tiny muted mt">{last.youWon ? '🏆 Você acertou a sena!' : last.others ? `${last.others} ganhador(es) da sena em algum lugar do Brasil.` : 'Ninguém acertou a sena: acumulou!'}</div>
        </Card>
      )}

      <Card title="Minhas apostas">
        {open.length === 0 && done.length === 0 && <Empty>Nenhuma aposta ainda.</Empty>}
        {open.map((t) => (
          <div key={t.id} className="list-item small"><div className="grow"><div className="lot-balls">{t.numbers.map((n) => <span key={n} className="lot-ball">{String(n).padStart(2, '0')}</span>)}</div><div className="tiny muted">{t.virada ? 'Mega da Virada' : 'Mega-Sena'} • {fmtWeekdayDate(t.drawT)}{t.bolao ? ` • bolão (${t.bolao.length + 1} cotas)` : ''}</div></div><span className="chip tiny">aguardando</span></div>
        ))}
        {done.map((t) => {
          const draw = lot.draws.find((d) => d.t === t.drawT);
          return (
            <div key={t.id} className="list-item small"><div className="grow"><div className="lot-balls">{t.numbers.map((n) => <span key={n} className={`lot-ball ${draw?.numbers.includes(n) ? 'hit' : ''}`} style={{ opacity: draw?.numbers.includes(n) ? 1 : 0.55 }}>{String(n).padStart(2, '0')}</span>)}</div><div className="tiny muted">{fmtWeekdayDate(t.drawT)} • {t.hits ?? 0} acerto(s){t.bolao ? ' • bolão' : ''}</div></div>{(t.prize ?? 0) > 0 ? <b className="good">{brl(t.prize!)}</b> : <span className="muted tiny">sem prêmio</span>}</div>
          );
        })}
        <div className="row between tiny muted mt"><span>Gasto total {brl(lot.spent, true)}</span><span>Ganho líquido {brl(lot.won, true)}</span></div>
      </Card>

      {reqs.filter((q) => q.status !== 'pendente').length > 0 && (
        <Card title="Pedidos respondidos">
          {reqs.filter((q) => q.status !== 'pendente').slice(-6).reverse().map((q) => <div key={q.id} className="list-item small"><span className="grow">{q.name}: {q.result}</span></div>)}
        </Card>
      )}
      {lot.windfall && <Notice tone="good">Maior prêmio líquido já resgatado: {brl(lot.windfall)}. Reveja seus investimentos e limites de banco.</Notice>}
    </div>
  );
}
