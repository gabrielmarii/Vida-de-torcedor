import { useState } from 'react';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { brl } from '../../engine/util';
import { fmtTime, fmtWeekdayDate } from '../../engine/time';
import { venueOf } from '../../engine/world';
import { clubFixtures } from '../../engine/league';
import { SCALPER_MAX_QTY, buyFromScalper, inspect, negotiate, scalperDeal, scalperHints } from '../../engine/scalper';
import { Card, Notice } from './ui';

/** Cambista: aparece quando o jogo esgota ou o jogo está na porta. Aviso de risco sempre visível. */
export function ScalperCard() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [qty, setQty] = useState(1);
  const my = g.character.clubId;
  const fx = clubFixtures(g.league, my).filter((f) => !f.played && f.kickoff > g.now).slice(0, 8);
  const rows = fx.map((f) => ({ f, d: scalperDeal(g, f) })).filter((x) => x.d && !x.d.closed && !x.d.gone);
  if (rows.length === 0) return null;
  return (
    <Card title="Cambista 🎟️" aside="risco por sua conta">
      <Notice tone="warn">Ingresso de cambista é irregular, caro e pode ser falso. Só você paga o prejuízo se for barrado. O canal oficial é sempre mais seguro.</Notice>
      <div className="stack mt">
        {rows.map(({ f, d }) => d && (
          <div key={f.id} className="list-item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
            <div className="small bold">{clubById(f.home).short} x {clubById(f.away).short} • {venueOf(f).stadium}</div>
            <div className="tiny muted">{fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)} • {d.reason === 'porta' ? 'Cambista na porta do estádio' : 'Setores esgotados no site: um conhecido indica um cambista'}</div>
            <div className="small">Pede <b className="gold">{brl(d.ask)}</b> cada <span className="muted">(oficial ≈ {brl(d.base)}, ágio {Math.round((d.ask / d.base - 1) * 100)}%)</span></div>
            {scalperHints(d).map((h) => <div key={h} className="tiny muted">• {h}</div>)}
            {d.inspected && <div className={`chip ${d.inspected === 'ok' ? 'good' : 'bad'}`}>{d.inspected === 'ok' ? 'Parece legítimo (sem garantia)' : 'Parece suspeito'}</div>}
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <button className="btn sm" disabled={d.tries >= 3} onClick={() => run((s) => negotiate(s, f))}>💬 Negociar</button>
              <button className="btn sm" disabled={!!d.inspected} onClick={() => run((s) => inspect(s, f))}>🔍 Conferir</button>
              <select value={qty} onChange={(e) => setQty(Number(e.target.value))} aria-label="Quantidade">
                {Array.from({ length: SCALPER_MAX_QTY }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}x</option>)}
              </select>
              <button className="btn sm primary" onClick={() => run((s) => buyFromScalper(s, f, qty, [], 'a-pe'))}>Pagar Pix {brl(d.ask * qty)}</button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
