import { useCalmGame } from '../../store/calmGame';
import { Tip } from '../tips';
import { useMemo, useState } from 'react';
import { Luggage, Ticket } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { venueOf } from '../../engine/world';
import type { PayMethod } from '../../engine/finance';
import type { SeatSector } from '../../engine/types';
import { MAX_TICKETS, SECTORS } from '../../engine/actions';
import { PASS_OFF, RESERVE_OPTIONS, activePass, buyPass, cancelPass, quotePass, type PassScope } from '../../engine/seasonPass';
import { batchConflicts, batchGames, batchRow, batchTotal, bookBatch, rowLabel, type BatchOpts } from '../../engine/tripBatch';
import { FOOD_STYLES, STAY_CHOICES, type FoodStyle, type StayChoice } from '../../engine/tripPlanner';
import { Card, Modal, Notice, PayPicker, PeoplePicker, Seg, SimTag, Stat } from '../components/ui';

const SECTOR_OPTS = SECTORS.filter((x) => x.id !== 'visitante');

export function SeasonPassScreen() {
  return (
    <div className="stack">
      <PassCard />
      <BatchCard />
    </div>
  );
}

function PassCard() {
  const g = useCalmGame();
  const run = useGame((s) => s.run);
  const [sector, setSector] = useState<SeatSector>('arquibancada');
  const [qty, setQty] = useState(1);
  const [scope, setScope] = useState<PassScope>('todos');
  const [reserve, setReserve] = useState(4000);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const [open, setOpen] = useState(false);
  const club = clubById(g.character.clubId);
  const pass = activePass(g);
  const quote = useMemo(() => quotePass(g, sector, qty, scope), [g, sector, qty, scope]);
  const total = quote.total + reserve;

  if (pass) {
    const covered = pass.items.filter((i) => !i.fixtureId.startsWith('x:'));
    const issued = covered.filter((i) => i.ticketId).length;
    const possible = covered.filter((i) => i.possible).length;
    return (
      <Card title={`Passe de temporada ${club.short} ${pass.season}`} icon={<Ticket size={20} />} aside={<SimTag>ativo</SimTag>}>
        <div className="grid g2">
          <Stat label="Jogos cobertos" value={covered.length} sub={`${issued} ingresso(s) emitido(s)`} />
          <Stat label="Reserva para mata-matas" value={brl(pass.reserveLeft)} sub={`${possible} jogo(s) novo(s) já cobertos`} tone="gold" />
          <Stat label="Pago no passe" value={brl(pass.paid)} />
          <Stat label="Lugares por jogo" value={pass.qty} sub={SECTORS.find((x) => x.id === pass.sector)?.name} />
        </div>
        <Tip className="tiny muted">Os ingressos saem sozinhos quando a venda de cada jogo abre. Jogos que entrarem na temporada (mata-matas, finais) descontam da reserva; o que sobrar volta no fim da temporada.</Tip>
        <div className="stack" style={{ gap: 4 }}>
          {covered.slice(0, 12).map((i) => {
            const f = g.league.fixtures.find((x) => x.id === i.fixtureId);
            if (!f) return null;
            return <div key={i.fixtureId} className="small row" style={{ justifyContent: 'space-between' }}><span>{clubById(f.home).short} x {clubById(f.away).short} • {fmtDate(f.kickoff)}{i.possible ? ' ⭐' : ''}</span><span className="muted">{i.ticketId ? '🎟️ emitido' : 'aguardando venda'}</span></div>;
          })}
        </div>
        <button className="btn sm bad mt" onClick={() => run((s) => cancelPass(s))}>Cancelar passe (reembolsa o que não foi emitido)</button>
      </Card>
    );
  }
  return (
    <Card title="Passe de temporada" icon={<Ticket size={20} />} aside={<SimTag>-{Math.round(PASS_OFF * 100)}% no ingresso</SimTag>}>
      <Tip className="small muted" style={{ marginTop: 0 }}>Um pagamento só para todos os jogos do {club.name} na temporada. Inclui uma reserva para os possíveis jogos (mata-matas e finais que ainda dependem de classificação): o que não acontecer é devolvido.</Tip>
      <div className="tiny muted">Setor</div>
      <Seg options={SECTOR_OPTS.map((x) => ({ id: x.id, label: x.name }))} value={sector} onChange={setSector} />
      <div className="tiny muted mt">Jogos</div>
      <Seg options={[{ id: 'casa' as PassScope, label: 'Só em casa' }, { id: 'todos' as PassScope, label: 'Casa e fora' }]} value={scope} onChange={setScope} />
      <div className="row mt" style={{ gap: 8, alignItems: 'center' }}>
        <span className="small">Lugares por jogo</span>
        <button className="btn sm" onClick={() => setQty(Math.max(1, qty - 1))}>−</button><b>{qty}</b>
        <button className="btn sm" onClick={() => setQty(Math.min(MAX_TICKETS, qty + 1))}>+</button>
      </div>
      <div className="tiny muted mt">Reserva para possíveis jogos</div>
      <Seg options={RESERVE_OPTIONS.map((r) => ({ id: r, label: r ? brl(r) : 'Sem' }))} value={reserve} onChange={setReserve} />
      <div className="grid g2 mt">
        <Stat label={`${quote.games} jogo(s) agora`} value={brl(quote.total)} sub={`economia de ${brl(quote.avoided)}`} />
        <Stat label="Total do passe" value={brl(total)} tone="gold" />
      </div>
      <button className="btn primary block mt" disabled={!quote.games && !reserve} onClick={() => setOpen(true)}>Comprar passe</button>
      {open && (
        <Modal title="Comprar passe de temporada" onClose={() => setOpen(false)}>
          <p className="small">{quote.games} jogos + reserva de {brl(reserve)} = <b>{brl(total)}</b></p>
          <PayPicker value={pay} onChange={setPay} amount={total} />
          <button className="btn primary block mt" onClick={() => { if (run((s) => buyPass(s, sector, qty, scope, reserve, pay))) setOpen(false); }}>Confirmar</button>
        </Modal>
      )}
    </Card>
  );
}

function BatchCard() {
  const g = useCalmGame();
  const run = useGame((s) => s.run);
  const [opts, setOpts] = useState<BatchOpts>({ stay: 'hotel', food: 'medio', companions: [] });
  const [picked, setPicked] = useState<string[] | null>(null);
  const [more, setMore] = useState(false);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const [open, setOpen] = useState(false);
  const games = useMemo(() => batchGames(g).slice(0, more ? 40 : 10), [g.league.fixtures, g.tripPlans, g.now, more]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => games.map((f) => batchRow(g, f, opts)), [games, opts]); // eslint-disable-line react-hooks/exhaustive-deps
  const sel = rows.filter((r) => (picked ?? rows.filter((x) => !x.est.blockers.length).map((x) => x.f.id)).includes(r.f.id));
  const ids = sel.map((r) => r.f.id);
  const toggle = (id: string) => setPicked(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  const conflicts = batchConflicts(sel);
  const total = batchTotal(sel);
  const work = sel.filter((r) => r.work).length;
  return (
    <Card title="Viagens em lote" icon={<Luggage size={20} />} aside={<SimTag>jogos fora de casa</SimTag>}>
      <Tip className="small muted" style={{ marginTop: 0 }}>Reserve de uma vez ida, volta, hospedagem e ingresso de vários jogos. Sai de casa, volta respeitando o trabalho e usa o passe de temporada quando cobre o jogo.</Tip>
      <div className="tiny muted">Hospedagem</div>
      <Seg options={STAY_CHOICES.filter((x) => x.id !== 'casa').map((x) => ({ id: x.id, label: `${x.emoji} ${x.label.split(' ')[0]}` }))} value={opts.stay} onChange={(v: StayChoice) => setOpts({ ...opts, stay: v })} />
      <div className="tiny muted mt">Comida</div>
      <Seg options={FOOD_STYLES.map((x) => ({ id: x.id, label: `${x.emoji} ${x.label.split(' ')[0]}` }))} value={opts.food} onChange={(v: FoodStyle) => setOpts({ ...opts, food: v })} />
      <div className="tiny muted mt">Quem vai junto (todas as viagens)</div>
      <PeoplePicker value={opts.companions} onChange={(v) => setOpts({ ...opts, companions: v })} />
      {!rows.length && <p className="small muted mt">Nenhum jogo fora de casa sem viagem reservada.</p>}
      <div className="stack mt" style={{ gap: 6 }}>
        {rows.map((r) => {
          const on = ids.includes(r.f.id);
          const blocked = r.est.blockers.length > 0;
          return (
            <label key={r.f.id} className="tile row" style={{ gap: 8, alignItems: 'flex-start', opacity: blocked ? 0.6 : 1 }}>
              <input type="checkbox" checked={on} disabled={blocked} onChange={() => toggle(r.f.id)} />
              <div className="grow">
                <div className="small bold">{rowLabel(r)}</div>
                <div className="tiny muted">{venueOf(r.f).stadium} • {r.draft.nights ? `${r.draft.nights} noite(s)` : 'bate e volta'} • {cityById(r.city).name}</div>
                {blocked && <div className="tiny" style={{ color: 'var(--bad, #e66)' }}>✕ {r.est.blockers[0]}</div>}
                {!blocked && r.work && <div className="tiny" style={{ color: 'var(--warn, #e9b44c)' }}>⚠ {r.work}</div>}
                {!blocked && r.est.workDays.length > 0 && <div className="tiny muted">{r.est.workDays.length} dia(s) de expediente: peça folga.</div>}
              </div>
              <b className="small">{blocked ? '—' : brl(r.est.total)}</b>
            </label>
          );
        })}
      </div>
      {batchGames(g).length > games.length && !more && <button className="btn sm mt" onClick={() => setMore(true)}>Mostrar mais jogos</button>}
      {conflicts.length > 0 && <Notice tone="warn">{conflicts.length} viagem(ns) se sobrepõem no calendário; a mais tardia será pulada ao reservar.</Notice>}
      <div className="grid g2 mt">
        <Stat label={`${sel.length} viagem(ns)`} value={brl(total)} sub={work ? `${work} com risco no trabalho` : 'sem conflito de trabalho'} tone="gold" />
        <Stat label="Saldo" value={brl(g.finance.balance)} />
      </div>
      <button className="btn primary block mt" disabled={!sel.length} onClick={() => setOpen(true)}>Reservar {sel.length} viagem(ns)</button>
      {open && (
        <Modal title="Reservar viagens em lote" onClose={() => setOpen(false)}>
          <p className="small">{sel.length} viagem(ns), custo estimado <b>{brl(total)}</b>. Passagens e hospedagem são cobradas agora; o resto durante a viagem.</p>
          <PayPicker value={pay} onChange={setPay} amount={total} />
          <button className="btn primary block mt" onClick={() => {
            if (run((s) => bookBatch(s, ids, opts, pay))) { setOpen(false); setPicked(null); }
          }}>Confirmar</button>
        </Modal>
      )}
    </Card>
  );
}
