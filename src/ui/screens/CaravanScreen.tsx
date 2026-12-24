import { useMemo, useState } from 'react';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { fmtDateTime, fmtDuration, fmtTime } from '../../engine/time';
import { brl } from '../../engine/util';
import { venueOf } from '../../engine/world';
import {
  INVITE_INFO, REST_INFO, VEHICLES, appeal, breakEven, buildRoute, caravanBalance, caravanById, caravanFixtures, cancelCaravan, closeCaravan, collectPix, createCaravan, ensureCaravans,
  ensureOrg, inviteCaravan, marketPrice, minRiders, orgTitle, paidRiders, pickupOptions, quoteCaravan, removeRider, seatsFor, ticketUnitFor,
  type Caravan, type InviteTarget, type RestKind, type VehicleId,
} from '../../engine/caravan';
import { busStopCount } from '../../engine/roadStops';
import { TripMapModal } from '../components/TripMap';
import { Bar, Card, Empty, Modal, Notice, SimTag, Stat } from '../components/ui';

const STATUS: Record<Caravan['status'], string> = { aberta: '📣 Lista aberta', fechada: '✅ Confirmada', estrada: '🛣️ Na estrada', concluida: '🏁 Concluída', cancelada: '❌ Cancelada' };
const KIND_LABEL = { amigo: 'amigo', familia: 'família', torcida: 'torcida', redes: 'redes', publico: 'público' } as const;

export function CaravanScreen() {
  const g = useGame((s) => s.game)!;
  const [creating, setCreating] = useState(false);
  const [mapFor, setMapFor] = useState<string | null>(null);
  const org = ensureOrg(g);
  const all = ensureCaravans(g);
  const active = all.filter((c) => c.status === 'aberta' || c.status === 'fechada' || c.status === 'estrada');
  const past = all.filter((c) => c.status === 'concluida' || c.status === 'cancelada').slice().reverse();
  const games = caravanFixtures(g).filter((f) => !active.some((c) => c.fixtureId === f.id));
  return (
    <div className="stack">
      <Card title="Organizar caravana" icon={<span>🚐</span>} aside={<SimTag>sua reputação: {orgTitle(org.rep)}</SimTag>}>
        <div className="grid g2">
          <Stat label="Reputação" value={`${Math.round(org.rep)}/100`} sub={orgTitle(org.rep)} tone="gold" />
          <Stat label="Caravanas feitas" value={org.organized} sub={`${org.riders} passageiros levados`} />
          <Stat label="Resultado acumulado" value={`${org.profit >= 0 ? '+' : '-'}${brl(Math.abs(org.profit))}`} tone={org.profit >= 0 ? 'good' : 'bad'} />
          <Stat label="Canceladas" value={org.cancelled} />
        </div>
        <Tip className="tiny muted">Escolha um jogo fora, o veículo, o preço e a rota (onde a caravana pega gente e para). Chame a galera, receba os Pix e vá junto. Quanto melhor a viagem, mais gente confia em você.</Tip>
        <button className="btn primary" disabled={games.length === 0} onClick={() => setCreating(true)}>🚐 Organizar nova caravana</button>
        {games.length === 0 && <p className="tiny dim">Nenhum jogo fora nos próximos 45 dias (ou todos já têm caravana sua).</p>}
      </Card>
      {active.map((c) => <CaravanCard key={c.id} id={c.id} onMap={setMapFor} />)}
      {past.length > 0 && (
        <Card title="Histórico de caravanas" icon={<span>📜</span>}>
          <div className="list">
            {past.map((c) => {
              const f = g.league.fixtures.find((x) => x.id === c.fixtureId);
              return (
                <div key={c.id} className="list-item">
                  <div className="grow">
                    <div className="bold small">{VEHICLES[c.vehicle].emoji} {c.name}</div>
                    <div className="tiny muted">{f ? `${clubById(f.home).short} x ${clubById(f.away).short}` : ''} • {STATUS[c.status]} • {c.result?.riders ?? c.riders.length} passageiros</div>
                    {c.result && <div className="tiny muted">{c.result.note}</div>}
                  </div>
                  {c.result && <div className="right"><b className={c.result.profit >= 0 ? 'good' : 'bad'}>{c.result.profit >= 0 ? '+' : '-'}{brl(Math.abs(c.result.profit))}</b><div className="tiny muted">rep. {c.result.rep >= 0 ? '+' : ''}{c.result.rep}</div></div>}
                </div>
              );
            })}
          </div>
        </Card>
      )}
      {active.length === 0 && past.length === 0 && <Card><Empty>Você ainda não organizou nenhuma caravana.</Empty></Card>}
      {creating && <CreateModal onClose={() => setCreating(false)} />}
      {mapFor && <TripMapModal bookingId={mapFor} onClose={() => setMapFor(null)} />}
    </div>
  );
}

// ---------- Criação ----------

function CreateModal({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const fixtures = useMemo(() => caravanFixtures(g).filter((f) => !ensureCaravans(g).some((c) => c.fixtureId === f.id && (c.status === 'aberta' || c.status === 'fechada' || c.status === 'estrada'))), [g]);
  const [fid, setFid] = useState(fixtures[0]?.id ?? '');
  const [vehicle, setVehicle] = useState<VehicleId>('micro');
  const [pickups, setPickups] = useState<string[]>([]);
  const [rests, setRests] = useState<RestKind[] | null>(null);
  const [ticketBlock, setTicketBlock] = useState(true);
  const [arriveBefore, setArriveBefore] = useState(4);
  const [price, setPrice] = useState<number | null>(null);
  const [name, setName] = useState('');
  const f = fixtures.find((x) => x.id === fid);
  const home = g.character.homeCityId;
  const dest = f ? venueOf(f).cityId : home;
  const opts = useMemo(() => (f ? pickupOptions(home, dest) : []), [f, home, dest]);
  const baseKm = f ? buildRoute(home, dest, [], [], vehicle).km : 0;
  const restList = rests ?? Array.from({ length: busStopCount(baseKm) }, () => 'posto' as RestKind);
  if (!f) return <Modal title="Organizar caravana" onClose={onClose}><Empty>Sem jogos disponíveis.</Empty></Modal>;
  const q = quoteCaravan(g, f, { vehicle, pickups, rests: restList, ticketBlock });
  const unit = ticketBlock ? ticketUnitFor(g, f) : null;
  const p = price ?? q.fairPrice;
  const be = breakEven({ charter: q.charter, price: p, ticketUnit: q.ticketUnit });
  const seats = seatsFor(vehicle);
  const ap = appeal({ price: p, km: q.km, ticketUnit: q.ticketUnit });
  const fullProfit = seats * p - q.charter - (q.ticketUnit * (seats + 1));
  const depart = f.kickoff - arriveBefore * 3600000 - q.durationMin * 60000;
  const toggleP = (id: string) => setPickups((l) => (l.includes(id) ? l.filter((x) => x !== id) : l.length >= 4 ? l : [...l, id]));
  const setRest = (i: number, k: RestKind | null) => setRests(() => { const cur = [...restList]; if (k) cur[i] = k; else cur.splice(i, 1); return cur; });
  return (
    <Modal title="🚐 Organizar caravana" onClose={onClose} wide>
      <div className="stack">
        <div className="field">
          <label>Jogo</label>
          <select className="input" value={fid} onChange={(e) => setFid(e.target.value)}>
            {fixtures.map((x) => <option key={x.id} value={x.id}>{clubById(x.home).short} x {clubById(x.away).short} • {cityById(venueOf(x).cityId).name} • {fmtDateTime(x.kickoff)}</option>)}
          </select>
        </div>
        <div className="field">
          <label>Veículo</label>
          <div className="cv-opts">
            {(Object.keys(VEHICLES) as VehicleId[]).map((v) => (
              <button key={v} className={`cv-opt ${vehicle === v ? 'on' : ''}`} onClick={() => { setVehicle(v); setPrice(null); }}>
                <span className="cv-title">{VEHICLES[v].emoji} {VEHICLES[v].name}</span>
                <span className="cv-sub">{seatsFor(v)} vagas • fretamento {brl(quoteCaravan(g, f, { vehicle: v, pickups, rests: restList, ticketBlock }).charter)}</span>
                <span className="cv-sub">{VEHICLES[v].hint}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label>Pontos de embarque (até 4) — onde a caravana pega mais gente</label>
          <div className="chips">
            {opts.length === 0 && <span className="tiny muted">Nenhuma cidade no caminho.</span>}
            {opts.map((o) => <button key={o.cityId} className={`chip ${pickups.includes(o.cityId) ? 'on' : ''}`} onClick={() => { toggleP(o.cityId); setPrice(null); }}>📍 {o.name} <span className="tiny muted">{o.onWay ? 'no caminho' : `${o.fromHomeKm} km de casa`}</span></button>)}
          </div>
        </div>
        <div className="field">
          <label>Paradas de estrada ({restList.length})</label>
          <div className="stack" style={{ gap: 6 }}>
            {restList.map((k, i) => (
              <div key={i} className="row" style={{ gap: 6 }}>
                <select className="input" value={k} onChange={(e) => setRest(i, e.target.value as RestKind)}>
                  {(Object.keys(REST_INFO) as RestKind[]).map((x) => <option key={x} value={x}>{REST_INFO[x].emoji} {REST_INFO[x].label} • {REST_INFO[x].minutes} min</option>)}
                </select>
                <button className="btn sm" onClick={() => setRest(i, null)}>Tirar</button>
              </div>
            ))}
            {restList.length < 5 && <button className="btn sm" onClick={() => setRests([...restList, 'posto'])}>+ Adicionar parada</button>}
          </div>
        </div>
        <div className="field">
          <label>Ingressos em bloco (setor visitante)</label>
          <label className="row small" style={{ gap: 8 }}>
            <input type="checkbox" checked={ticketBlock} onChange={(e) => { setTicketBlock(e.target.checked); setPrice(null); }} />
            Comprar todos juntos (cerca de 8% de desconto{unit ? `: ${brl(unit.price)} por pessoa` : ''}) e incluir no preço
          </label>
        </div>
        <div className="grid g2">
          <div className="field"><label>Chegar ao estádio antes do jogo</label>
            <select className="input" value={arriveBefore} onChange={(e) => setArriveBefore(Number(e.target.value))}>{[3, 4, 5, 6, 8].map((h) => <option key={h} value={h}>{h}h antes</option>)}</select></div>
          <div className="field"><label>Preço por pessoa (R$)</label>
            <input className="input" type="number" min={20} value={p} onChange={(e) => setPrice(Number(e.target.value))} /></div>
        </div>
        <div className="field"><label>Nome da caravana (opcional)</label><input className="input" value={name} maxLength={40} placeholder={`Caravana ${clubById(g.character.clubId).short} — ${cityById(home).name}`} onChange={(e) => setName(e.target.value)} /></div>
        <Card title="Resumo">
          <div className="small">
            <div>🛣️ {cityById(home).name} → {cityById(dest).name} • {q.km} km • {fmtDuration(q.durationMin)} com paradas</div>
            <div>🕒 Saída {fmtDateTime(depart)} • chegada {fmtTime(depart + q.durationMin * 60000)}</div>
            <div>💰 Fretamento {brl(q.charter)} (sinal agora: {brl(q.deposit)}){q.ticketUnit ? ` + ingressos ${brl(q.ticketUnit)}/pessoa` : ''}</div>
            <div>👥 Empata com <b>{be}</b> pagantes de {seats} vagas • lotada: {fullProfit >= 0 ? 'lucro' : 'prejuízo'} de {brl(Math.abs(fullProfit))}</div>
            <div>📊 Referência de mercado: {brl(marketPrice(q.km) + q.ticketUnit)} • preço sugerido: {brl(q.fairPrice)} • atrativo: {ap >= 0.8 ? 'barato (enche rápido)' : ap >= 0.45 ? 'normal' : 'caro (demora a lotar)'}</div>
            <div>⚠️ Se a lista fechar com menos de {minRiders({ vehicle } as Caravan)} pessoas, a caravana é cancelada e você perde o sinal.</div>
          </div>
        </Card>
        <button className="btn primary" onClick={() => { if (run((s) => createCaravan(s, { fixtureId: fid, vehicle, price: p, pickups, rests: restList, ticketBlock, arriveBefore, name }))) onClose(); }}>Abrir lista e pagar sinal ({brl(q.deposit)})</button>
      </div>
    </Modal>
  );
}

// ---------- Cartão da caravana ----------

function CaravanCard({ id, onMap }: { id: string; onMap: (bookingId: string) => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = caravanById(g, id);
  const [confirmCancel, setConfirmCancel] = useState(false);
  if (!c) return null;
  const f = g.league.fixtures.find((x) => x.id === c.fixtureId);
  const seats = seatsFor(c.vehicle);
  const bal = caravanBalance(c);
  const pend = c.riders.filter((r) => !r.paid).length;
  const home = g.character.homeCityId;
  const dest = f ? venueOf(f).cityId : home;
  const route = buildRoute(home, dest, c.pickups, c.rests, c.vehicle);
  const rideBk = g.bookings.find((b) => b.id === c.bookingIds[0]);
  const inTransit = g.bookings.find((b) => b.id === g.location.transit && b.option.caravanId === c.id);
  return (
    <Card title={`${VEHICLES[c.vehicle].emoji} ${c.name}`} aside={<SimTag>{STATUS[c.status]}</SimTag>}>
      <div className="small muted">{f ? `${clubById(f.home).short} x ${clubById(f.away).short} • ${cityById(venueOf(f).cityId).name} • ${fmtDateTime(f.kickoff)}` : ''}</div>
      <div className="small">Saída {fmtDateTime(c.depart)} • {brl(c.price)} por pessoa{c.ticketBlock ? ' (ingresso incluso)' : ''}</div>
      <div className="row" style={{ gap: 8, alignItems: 'center' }}><Bar value={c.riders.length} max={seats} tone="gold" thin /><span className="tiny bold">{c.riders.length}/{seats}</span></div>
      <div className="grid g2">
        <Stat label="Recebido" value={brl(bal.revenue)} sub={pend ? `${pend} Pix pendente(s)` : `${paidRiders(c).length} pago(s)`} tone="good" />
        <Stat label="Custo previsto" value={brl(bal.costs)} sub={`empata com ${breakEven(c)} pagantes`} />
        <Stat label={bal.profit >= 0 ? 'Lucro parcial' : 'Falta cobrir'} value={brl(Math.abs(bal.profit))} tone={bal.profit >= 0 ? 'good' : 'bad'} />
        <Stat label="Clima da galera" value={`${Math.round(c.clima)}%`} sub={c.clima >= 75 ? 'festa' : c.clima >= 50 ? 'bom' : 'murcho'} />
      </div>
      <div className="stack" style={{ gap: 2, margin: '8px 0' }}>
        <div className="tiny muted upper">Rota</div>
        <div className="cv-route">
        <div className="cv-pt">🏠 {cityById(home).name} • saída {fmtTime(c.depart)}</div>
        {route.stops.map((st) => (
          <div key={st.id} className="cv-pt stop muted">{st.board ? '📍' : REST_INFO[st.kind as RestKind]?.emoji ?? '🛑'} {st.name} • km {st.km} • {fmtTime(c.depart + st.atMin * 60000)} • {st.minutes} min</div>
        ))}
        <div className="cv-pt">🏟️ {cityById(dest).name} • chegada {fmtTime(c.depart + route.durationMin * 60000)}</div>
        </div>
      </div>
      {c.status === 'aberta' && (
        <>
          <div className="tiny muted upper">Divulgar</div>
          <div className="row wrap" style={{ gap: 6 }}>
            {(Object.keys(INVITE_INFO) as InviteTarget[]).map((t) => {
              const cd = c.invites[t] !== undefined && g.now - (c.invites[t] as number) < 24 * 3600000;
              return <button key={t} className="btn sm" disabled={cd || c.riders.length >= seats} title={INVITE_INFO[t].hint} onClick={() => run((s) => inviteCaravan(s, c.id, t))}>{INVITE_INFO[t].emoji} {INVITE_INFO[t].label}{cd ? ' ✓' : ''}</button>;
            })}
          </div>
          <p className="tiny dim">Lista fecha sozinha em {fmtDateTime(c.closeAt)}. Mínimo para sair: {minRiders(c)} pessoas.</p>
          <div className="row wrap" style={{ gap: 6 }}>
            {pend > 0 && <button className="btn sm" onClick={() => run((s) => collectPix(s, c.id))}>💸 Cobrar Pix ({pend})</button>}
            <button className="btn sm primary" onClick={() => run((s) => closeCaravan(s, c.id))}>Fechar lista agora</button>
            {!confirmCancel ? <button className="btn sm" onClick={() => setConfirmCancel(true)}>Cancelar</button> : <button className="btn sm danger" onClick={() => run((s) => cancelCaravan(s, c.id))}>Confirmar cancelamento (perde parte do sinal)</button>}
          </div>
        </>
      )}
      {c.status === 'fechada' && <Notice tone="warn">Esteja em {cityById(home).name} às {fmtTime(c.depart)} ({fmtDateTime(c.depart)}). Sem o organizador, a caravana fura e você perde reputação.</Notice>}
      {(inTransit || (rideBk && rideBk.status === 'em-andamento')) && <button className="btn sm primary" onClick={() => onMap((inTransit ?? rideBk)!.id)}>🗺️ Ver caravana no mapa</button>}
      {c.riders.length > 0 && (
        <details>
          <summary className="small bold">Passageiros ({c.riders.length})</summary>
          <div className="list">
            {c.riders.map((r) => (
              <div key={r.id} className="list-item small">
                <span className="grow">{r.name} <span className="tiny muted">({KIND_LABEL[r.kind]} • {cityById(r.cityId).name})</span></span>
                <span className={r.paid ? 'good' : 'warn'}>{r.paid ? 'Pix ok' : 'vai pagar'}</span>
                {c.status === 'aberta' && <button className="btn sm" onClick={() => run((s) => removeRider(s, c.id, r.id))}>Tirar</button>}
              </div>
            ))}
          </div>
        </details>
      )}
      <details>
        <summary className="small bold">Diário da caravana</summary>
        <div className="stack" style={{ gap: 2 }}>{c.log.filter((l) => l !== 'lembrete').slice().reverse().map((l, i) => <div key={i} className="tiny muted">• {l}</div>)}</div>
      </details>
    </Card>
  );
}
