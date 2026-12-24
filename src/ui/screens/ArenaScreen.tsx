import { useState } from 'react';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { SEAT_NAME, SEAT_PRICE, TOUR_MIN, TOUR_PRICE, buySeat, canTour, guardOf, museumPieces, passSeat, renewSeat, seatActive, setHeir, setPlaque, tourStadium } from '../../engine/arena';
import { isFamily } from '../../engine/people';
import { fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import type { SeatSector } from '../../engine/types';
import { Card, Notice } from '../components/ui';
import '../arena.css';

const SECTORS: SeatSector[] = ['arquibancada', 'cadeira', 'cadeira-especial', 'camarote'];

export function ArenaScreen() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [sector, setSector] = useState<SeatSector>('arquibancada');
  const [plaque, setPlaqueText] = useState('');
  const club = clubById(g.character.clubId);
  const a = g.arena;
  const seat = a?.seat;
  const family = g.people.filter(isFamily);
  const guard = guardOf(g, club.id);
  const err = canTour(g, club.id);
  const pieces = museumPieces(g, club.id);
  return (
    <div className="stack">
      <Card title="🪑 Cadeira cativa" aside={club.stadium}>
        {seat ? (
          <>
            <div className="arena-seat">
              <div className="tiny">{SEAT_NAME[seat.sector]} · desde {fmtDate(seat.since)}</div>
              <b>{seat.label}</b>
              <div className="small">“{seat.plaque}”</div>
              <div className="tiny">{seat.games} jogos · vizinho: {seat.neighbor} · {seatActive(g) ? `válida até ${fmtDate(seat.paidUntil)}` : '⚠️ vencida'}</div>
              <div className="tiny">Gerações: {seat.owners.join(' → ')}</div>
            </div>
            <Tip as="div" className="small muted" style={{ marginTop: 6 }}>Titular paga 35% menos no ingresso em casa, ganha +3 de clima e filma melhor.</Tip>
            <div className="row wrap gap" style={{ marginTop: 8 }}>
              <button className="btn sm primary" onClick={() => run((s) => renewSeat(s))}>Renovar 1 ano ({brl(Math.round((SEAT_PRICE[seat.sector] ?? 0) * 0.9))})</button>
              <input className="input" placeholder="Nova frase da placa" maxLength={40} value={plaque} onChange={(e) => setPlaqueText(e.target.value)} />
              <button className="btn sm" onClick={() => { run((s) => setPlaque(s, plaque)); setPlaqueText(''); }}>Trocar placa</button>
            </div>
            <div className="small bold" style={{ marginTop: 8 }}>👨‍👧 Herança</div>
            <div className="row wrap gap">
              <select className="input" value={seat.heirId ?? ''} onChange={(e) => run((s) => setHeir(s, e.target.value || undefined))}>
                <option value="">Sem herdeiro</option>
                {family.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <button className="btn sm" disabled={!seat.heirId} onClick={() => run((s) => passSeat(s))}>Passar a cadeira</button>
            </div>
          </>
        ) : (
          <>
            <div className="small muted">Um lugar só seu, com placa e vizinho de fé. Vale por 1 ano e dá 35% de desconto no ingresso em casa.</div>
            <div className="row wrap gap" style={{ marginTop: 8 }}>
              {SECTORS.map((x) => <button key={x} className={`btn sm${sector === x ? ' primary' : ''}`} onClick={() => setSector(x)}>{SEAT_NAME[x]} · {brl(SEAT_PRICE[x] ?? 0)}</button>)}
            </div>
            <div className="row wrap gap" style={{ marginTop: 8 }}>
              <input className="input" placeholder="Frase na placa (ex.: Aqui é nosso lugar)" maxLength={40} value={plaque} onChange={(e) => setPlaqueText(e.target.value)} />
              <button className="btn primary" onClick={() => run((s) => buySeat(s, sector, plaque))}>Comprar cadeira</button>
            </div>
          </>
        )}
      </Card>

      <Card title="🧭 Tour e museu do clube" aside={`${brl(g.socio ? TOUR_PRICE / 2 : TOUR_PRICE)} · ${TOUR_MIN / 60}h`}>
        <Tip as="div" className="small muted">Vestiário, túnel, gramado e sala de troféus. Tours feitos: {a?.tours[club.id] ?? 0}.</Tip>
        {pieces.length > 0 && <div className="row wrap gap" style={{ marginTop: 6 }}>{pieces.map((p) => <span key={p.label} className="chip">🏆 {p.label} ×{p.n}</span>)}</div>}
        {err && <Notice tone="warn">{err}</Notice>}
        <button className="btn primary" style={{ marginTop: 8 }} disabled={!!err} onClick={() => run((s) => tourStadium(s, club.id))}>Fazer o tour</button>
      </Card>

      <Card title="🧑‍✈️ Segurança do estádio" aside={guard.name}>
        <div className="small">Amizade {guard.rapport}/100 · {guard.talks} papos. Quem tem amizade consegue autorização para bandeira e conhece o túnel. Converse no pré-jogo, dentro do jogo.</div>
      </Card>

      <Card title="🪧 Mural de placas">
        {a?.plaques.length ? <div className="stack">{a.plaques.map((p) => <div key={p.id} className="arena-plaque"><span>{p.emoji}</span><span>{p.text}</span><span className="grow" /><span className="tiny">{fmtDate(p.t)}</span></div>)}</div> : <Tip as="div" className="small muted">Suas placas aparecem aqui: cadeira, tours, marcos de jogos.</Tip>}
      </Card>
    </div>
  );
}
