// Viagens e ingressos melhores: comparar roteiros, alertas, check-in/cartão de embarque,
// fotos e avaliações da hospedagem, mapa offline, compra rápida, revenda, seguro, roteiro
// compartilhado e checklist. Toda a lógica está em engine/tripExtras.ts.
import { useMemo, useState } from 'react';
import { Tip } from '../tips';
import { Bell, Check, Copy, Download, Share2, ShieldCheck, Trash2 } from 'lucide-react';
import '../tripextras.css';
import { useGame } from '../../store/gameStore';
import { CITIES, cityById } from '../../data/cities';
import { clubById } from '../../data/clubs';
import { DAY, HOUR, MIN, dayKey, fmtDate, fmtShortDate, fmtTime, fmtWeekdayDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { buyTicket } from '../../engine/actions';
import type { PayMethod } from '../../engine/finance';
import { shortName } from '../../engine/people';
import { venueOf } from '../../engine/world';
import type { PlannedRoute } from '../../engine/allRoutes';
import {
  INSURANCE, addPriceAlert, boardingCardInfo, buyInsurance, cityGuide, checkInOnline, compareRoutes, downloadOffline, ensureExtras, fareSnapshot, freeSeats,
  giveTicket, insurancePrice, insuranceOf, itineraryItems, itineraryText, nextTripChecklist, quickBuyPlan, removeOffline, removePriceAlert, resaleOffer, resellTicket, seatLabel,
  shareItinerary, stayProfile, toggleCheck, type CityGuide, type InsurancePlan,
} from '../../engine/tripExtras';
import type { Stay } from '../../engine/types';
import { Card, Crest, Empty, Modal, Notice, PayPicker, PeoplePicker } from '../components/ui';
import { StayPhoto } from '../components/StayPhoto';

// ---------- 31 · comparar roteiros ----------

export function CompareModal({ routes, pax, onClose }: { routes: PlannedRoute[]; pax: number; onClose: () => void }) {
  const rows = useMemo(() => compareRoutes(routes, pax), [routes, pax]);
  return (
    <Modal title="Comparar roteiros" onClose={onClose} wide>
      <div className="te-cmp" data-testid="compare-table" style={{ ['--cols' as string]: Math.min(3, routes.length) }}>
        {rows.map((r) => (
          <div key={r.label} className="te-cmp-row">
            <span className="te-cmp-label tiny muted upper">{r.label}</span>
            {r.cells.map((c, i) => <span key={i} className={`te-cmp-cell ${r.best === i ? 'best' : ''}`}>{c}{r.best === i ? ' ★' : ''}</span>)}
          </div>
        ))}
      </div>
      <Tip className="tiny muted">★ marca a melhor opção em cada linha. Preços e horários são simulados.</Tip>
    </Modal>
  );
}

// ---------- 33 · check-in com assento e cartão de embarque ----------

export function CheckInModal({ bookingId, onClose }: { bookingId: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const b = g.bookings.find((x) => x.id === bookingId);
  const [seat, setSeat] = useState<number | null>(null);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const free = useMemo(() => (b ? freeSeats(b) : []), [b?.id, b?.seats.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!b) return null;
  const alone = b.passengers === 1;
  const pick = free.find((x) => x.n === seat);
  const rows = Array.from(new Set(free.map((x) => Math.ceil(x.n / 6)))).slice(0, 30);
  return (
    <Modal title="Check-in online" onClose={onClose}>
      <div className="small muted">{b.option.company} • {cityById(b.option.fromCity).name} → {cityById(b.option.toCity).name} • {fmtWeekdayDate(b.option.depart)} {fmtTime(b.option.depart)}</div>
      <div className="te-seat-now">Seu assento: <b>{b.seats.map(seatLabel).join(', ') || '—'}</b> • {b.category}</div>
      {alone ? (
        <>
          <div className="upper tiny muted" style={{ margin: '8px 0 4px' }}>Quer trocar? (primeiras 5 fileiras: +R$ 59)</div>
          <div className="te-seatmap" data-testid="seat-map">
            {rows.map((row) => (
              <div key={row} className="te-seat-row">
                <span className="tiny muted">{row}</span>
                {[1, 2, 3, 4, 5, 6].map((c) => {
                  const n = (row - 1) * 6 + c;
                  const s = free.find((x) => x.n === n);
                  return <button key={c} disabled={!s} className={`te-seat ${seat === n ? 'on' : ''} ${s && s.extra ? 'extra' : ''} ${c === 3 ? 'aisle' : ''}`} onClick={() => setSeat(seat === n ? null : n)} aria-label={s ? `Assento ${s.label}` : 'Ocupado'}>{s ? 'ABCDEF'[c - 1] : '×'}</button>;
                })}
              </div>
            ))}
          </div>
          {pick && pick.extra > 0 && <div className="mt"><PayPicker value={pay} onChange={setPay} amount={pick.extra} /></div>}
          {pick && <div className="tiny" style={{ marginTop: 4 }}>Novo assento: <b>{pick.label}</b> ({pick.kind}){pick.extra ? ` • ${brl(pick.extra)}` : ' • grátis'}</div>}
        </>
      ) : <Tip as="div" className="tiny muted" style={{ margin: '6px 0' }}>Com mais de um passageiro, os assentos ficam como reservados.</Tip>}
      <div className="buy-bar">
        <span className="tiny muted">Embarque às {fmtTime(b.option.depart - 40 * MIN)}</span>
        <button className="btn primary" onClick={() => { if (run((s) => checkInOnline(s, bookingId, seat ?? undefined, pay))) onClose(); }}>{seat ? 'Trocar e fazer check-in' : 'Fazer check-in'}</button>
      </div>
    </Modal>
  );
}

const hash32 = (t: string) => { let h = 2166136261; for (const ch of t) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; };

export function BoardingCardModal({ bookingId, onClose }: { bookingId: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const b = g.bookings.find((x) => x.id === bookingId);
  if (!b) return null;
  const info = boardingCardInfo(g, b);
  const o = b.option;
  const bars = Array.from({ length: 56 }, (_, i) => 1 + ((hash32(info.serial + i) >> (i % 7)) % 3));
  const left = info.boardAt - g.now;
  return (
    <Modal title="Cartão de embarque" onClose={onClose}>
      <div className="te-card" data-testid="boarding-card">
        <div className="te-card-top"><b>{o.company}</b><span>{o.code}</span></div>
        <div className="te-card-route">
          <div><b>{o.legs[0]?.from ?? cityById(o.fromCity).name.slice(0, 3).toUpperCase()}</b><span className="tiny">{cityById(o.fromCity).name}</span></div>
          <span className="te-plane">{o.mode === 'aviao' ? '✈️' : o.mode === 'onibus' ? '🚌' : '🚗'}</span>
          <div className="right"><b>{o.legs[o.legs.length - 1]?.to ?? cityById(o.toCity).name.slice(0, 3).toUpperCase()}</b><span className="tiny">{cityById(o.toCity).name}</span></div>
        </div>
        <div className="te-card-grid">
          <div><span className="tiny">Passageiro</span><b>{info.names.join(' / ')}</b></div>
          <div><span className="tiny">Assento</span><b>{info.seats}</b></div>
          <div><span className="tiny">{o.mode === 'aviao' ? 'Zona' : 'Local'}</span><b>{info.zone}</b></div>
          <div><span className="tiny">Portão</span><b>{b.gate ?? '—'}</b></div>
          <div><span className="tiny">Embarque</span><b>{fmtTime(info.boardAt)}</b></div>
          <div><span className="tiny">Fecha</span><b>{fmtTime(info.closesAt)}</b></div>
        </div>
        <div className="te-bars" aria-label="Código de barras">{bars.map((w, i) => <i key={i} style={{ width: w * 2 }} />)}</div>
        <div className="te-card-foot">{info.ready ? (left > 0 ? `Embarque em ${Math.floor(left / HOUR)}h${String(Math.round((left % HOUR) / MIN)).padStart(2, '0')}` : 'Embarque aberto') : '⚠ Faça o check-in para liberar o embarque'}</div>
      </div>
      <div className="tiny muted" style={{ marginTop: 6 }}>Cartão simulado: serve só dentro do jogo.</div>
    </Modal>
  );
}

// ---------- 38 · seguro viagem ----------

export function InsuranceModal({ bookingId, onClose }: { bookingId: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const b = g.bookings.find((x) => x.id === bookingId);
  const [plan, setPlan] = useState<InsurancePlan>('basico');
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  if (!b) return null;
  const has = insuranceOf(g, b.id);
  return (
    <Modal title="Seguro viagem" onClose={onClose}>
      {has ? (
        <>
          <Notice tone="good" icon={<ShieldCheck size={16} />}>Plano {INSURANCE[has.plan].label} ativo ({brl(has.paid)}).</Notice>
          {has.claims.length > 0 ? has.claims.map((c, i) => <div key={i} className="small good">🛡️ {c}</div>) : <div className="tiny muted">Nenhum acionamento até agora.</div>}
        </>
      ) : (
        <>
          <div className="te-plans">
            {(['basico', 'completo'] as const).map((p) => (
              <button key={p} className={`te-plan ${plan === p ? 'on' : ''}`} onClick={() => setPlan(p)}>
                <b>{INSURANCE[p].label}</b><span className="gold bold">{brl(insurancePrice(b, p))}</span>
                {INSURANCE[p].covers.map((c) => <span key={c} className="tiny muted">• {c}</span>)}
              </button>
            ))}
          </div>
          <div className="mt"><PayPicker value={pay} onChange={setPay} amount={insurancePrice(b, plan)} /></div>
          <div className="buy-bar"><span className="tiny muted">Imprevistos são sorteados na saída da viagem.</span><button className="btn primary" onClick={() => { if (run((s) => buyInsurance(s, b.id, plan, pay))) onClose(); }}>Contratar {brl(insurancePrice(b, plan))}</button></div>
        </>
      )}
    </Modal>
  );
}

// ---------- 34 · fotos e avaliações da hospedagem ----------

export function StayGalleryModal({ stay, onClose, onReserve }: { stay: Omit<Stay, 'id' | 'status'>; onClose: () => void; onReserve?: () => void }) {
  const prof = useMemo(() => stayProfile(stay.name, stay.kind, stay.rating), [stay.name, stay.kind, stay.rating]);
  const [i, setI] = useState(0);
  const ph = prof.photos[i];
  return (
    <Modal title={stay.name.split(' — ')[0]} onClose={onClose}>
      <div className="te-gal" data-testid="stay-gallery">
        <StayPhoto scene={ph.scene} hue={ph.hue} className="te-gal-main" />
        <span className="te-gal-cap">{ph.caption} • ilustração</span>
        <div className="te-gal-thumbs">{prof.photos.map((p, k) => <button key={k} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={p.caption}><StayPhoto scene={p.scene} hue={p.hue} /></button>)}</div>
      </div>
      <div className="row between" style={{ margin: '8px 0 4px' }}><b>⭐ {stay.rating.toFixed(1)} • {prof.verdict}</b><span className="tiny muted">{stay.neighborhood} • {stay.distanceKm} km do estádio</span></div>
      <div className="te-scores">{prof.scores.map((sc) => <div key={sc.label}><span className="tiny">{sc.label}</span><span className="te-bar"><i style={{ width: `${(sc.v / 5) * 100}%` }} /></span><b className="tiny">{sc.v.toFixed(1)}</b></div>)}</div>
      <div className="upper tiny muted" style={{ margin: '8px 0 4px' }}>Avaliações de outros torcedores</div>
      {prof.reviews.map((r, k) => <div key={k} className="te-review"><b className="small">{r.who}</b> <span className="gold tiny">{'★'.repeat(r.stars)}{'☆'.repeat(5 - r.stars)}</span> <span className="tiny muted">{r.when}</span><div className="small">{r.text}</div></div>)}
      <div className="tiny muted">Avaliações simuladas.</div>
      {onReserve && <div className="buy-bar"><span className="gold bold">{brl(stay.nightly)}/noite</span><button className="btn primary" onClick={() => { onClose(); onReserve(); }}>Reservar</button></div>}
    </Modal>
  );
}

// ---------- 35 · mapa offline da cidade ----------

export function CityMap({ guide }: { guide: CityGuide }) {
  const [sel, setSel] = useState<string | null>(null);
  const pin = guide.pins.find((p) => p.id === sel);
  return (
    <div data-testid="city-map">
      <svg viewBox="-1.1 -1.1 2.2 2.2" className="te-map" role="img" aria-label={`Mapa de ${guide.name}`}>
        <rect x="-1.1" y="-1.1" width="2.2" height="2.2" fill="#10261f" />
        {[-0.7, -0.3, 0.2, 0.6].map((v) => <path key={`h${v}`} d={`M-1.1 ${v}L1.1 ${v + 0.12 * Math.sign(v || 1)}`} stroke="#1d3d33" strokeWidth="0.05" />)}
        {[-0.8, -0.2, 0.4, 0.8].map((v) => <path key={`v${v}`} d={`M${v} -1.1L${v - 0.1} 1.1`} stroke="#1d3d33" strokeWidth="0.05" />)}
        <circle r="0.06" fill="#f5c542" /><circle r="0.5" fill="none" stroke="#2a5a4a" strokeDasharray="0.04 0.04" strokeWidth="0.01" /><circle r="0.95" fill="none" stroke="#2a5a4a" strokeDasharray="0.04 0.04" strokeWidth="0.01" />
        {guide.pins.map((p) => (
          <g key={p.id} onClick={() => setSel(p.id === sel ? null : p.id)} style={{ cursor: 'pointer' }}>
            <path d={`M0 0L${p.x} ${p.y}`} stroke="#2f6a58" strokeWidth="0.012" opacity={sel === p.id ? 1 : 0.35} />
            <circle cx={p.x} cy={p.y} r={sel === p.id ? 0.1 : 0.075} fill={sel === p.id ? '#f5c542' : '#0b1b16'} stroke="#59c9a5" strokeWidth="0.015" />
            <text x={p.x} y={p.y + 0.035} fontSize="0.1" textAnchor="middle">{p.emoji}</text>
          </g>
        ))}
        <text x="0" y="0.2" fontSize="0.06" textAnchor="middle" fill="#9fc" >centro</text>
      </svg>
      <div className="te-pin-info small">{pin ? <><b>{pin.emoji} {pin.name}</b><span className="muted"> • {pin.km} km do centro • ~{pin.min} min{pin.note ? ` • ${pin.note}` : ''}</span></> : <span className="muted">Toque num ponto para ver a distância.</span>}</div>
    </div>
  );
}

export function OfflineMaps() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const x = ensureExtras(g);
  const planned = Array.from(new Set(g.bookings.filter((b) => ['confirmada', 'em-andamento'].includes(b.status)).map((b) => b.option.toCity).concat(g.stays.filter((s) => ['reservada', 'ativa'].includes(s.status)).map((s) => s.cityId)))).filter((c) => c !== g.character.homeCityId);
  const [city, setCity] = useState(planned[0] ?? 'rio');
  const guide = useMemo(() => cityGuide(g, city), [g, city]);
  const saved = Object.keys(x.offline);
  return (
    <Card title="🗺️ Mapa offline das cidades" aside={`${saved.length} salvo(s)`}>
      <div className="row wrap" style={{ gap: 6, marginBottom: 6 }}>
        <select className="input" value={city} onChange={(e) => setCity(e.target.value)} style={{ flex: 1 }}>
          {CITIES.map((c) => <option key={c.id} value={c.id}>{c.name}{x.offline[c.id] != null ? ' ✓' : ''}</option>)}
        </select>
        {guide.downloaded
          ? <button className="btn sm" onClick={() => run((s) => { removeOffline(s, city); return { ok: true, msg: 'Mapa removido do celular.' }; })}><Trash2 size={14} /> Remover</button>
          : <button className="btn sm primary" onClick={() => run((s) => downloadOffline(s, city))}><Download size={14} /> Baixar ({guide.sizeMb} MB)</button>}
      </div>
      {guide.downloaded && <div className="tiny good" style={{ marginBottom: 4 }}>✓ Salvo para usar sem internet desde {fmtDate(guide.downloadedAt!)}.</div>}
      <CityMap guide={guide} />
      <Tip as="div" className="tiny muted" style={{ marginTop: 4 }}>Pontos: estádio, aeroporto, rodoviária, metrô, hospedagem reservada, passeios e comida. Viagens marcadas baixam o mapa sozinhas 3 dias antes.</Tip>
    </Card>
  );
}

// ---------- 36 · compra rápida ----------

export function QuickBuyModal({ fixtureId, onClose, onFull }: { fixtureId: string; onClose: () => void; onFull: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const f = g.league.fixtures.find((x) => x.id === fixtureId)!;
  const [qty, setQty] = useState(1);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const plan = useMemo(() => quickBuyPlan(g, f, qty), [g.tickets, f, qty]); // eslint-disable-line react-hooks/exhaustive-deps
  const v = venueOf(f);
  return (
    <Modal title="⚡ Compra rápida" onClose={onClose}>
      <div className="row" style={{ gap: 8 }}><Crest clubId={f.home} size={30} /><b>{clubById(f.home).short} x {clubById(f.away).short}</b><Crest clubId={f.away} size={30} /></div>
      <div className="tiny muted">{fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)} • {v.stadium}</div>
      <div className="row between" style={{ margin: '8px 0' }}><span className="small">Ingressos</span><span className="stepper"><button onClick={() => setQty(Math.max(1, qty - 1))}>−</button><b>{qty}</b><button onClick={() => setQty(Math.min(6, qty + 1))}>+</button></span></div>
      {plan ? (
        <>
          <div className="te-quick" data-testid="quick-plan"><b>{plan.blockName}</b><span className="tiny muted">Lugares {plan.seats.map((x) => x.split('-').pop()).join(', ')} • {plan.why}</span><span className="gold bold">{brl(plan.total)}</span></div>
          <div className="mt"><PayPicker value={pay} onChange={setPay} amount={plan.total} /></div>
          <div className="buy-bar">
            <button className="btn ghost sm" onClick={() => { onClose(); onFull(); }}>Escolher setor</button>
            <button className="btn primary" onClick={() => { const ok = run((s) => buyTicket(s, s.league.fixtures.find((x) => x.id === fixtureId)!, 'arquibancada', plan.qty, [], plan.urban, pay, { blockId: plan.blockId, seats: plan.seats })); if (ok) onClose(); }}>Comprar em 1 toque</button>
          </div>
        </>
      ) : <Notice tone="warn">Sem lugares livres para {qty} ingresso(s) no seu setor. Tente menos ingressos ou escolha manualmente.</Notice>}
    </Modal>
  );
}

// ---------- 37 · revenda e passe de ingresso ----------

export function ResaleModal({ ticketId, onClose }: { ticketId: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const t = g.tickets.find((x) => x.id === ticketId);
  const [who, setWho] = useState<string[]>([]);
  if (!t) return null;
  const offer = resaleOffer(g, t);
  const f = g.league.fixtures.find((x) => x.id === t.fixtureId);
  return (
    <Modal title="Revender ou passar o ingresso" onClose={onClose}>
      {f && <div className="small bold">{clubById(f.home).short} x {clubById(f.away).short} • {fmtWeekdayDate(f.kickoff)}</div>}
      {offer ? (
        <>
          <div className="te-quick" data-testid="resale-offer"><b>Oferta de revenda: {brl(offer.payout)}</b><span className="tiny muted">Venda {brl(offer.gross)} − taxa de 10% ({brl(offer.fee)}) • você pagou {brl(t.price)}</span><span className="tiny">{offer.reason}</span></div>
          <button className="btn primary" style={{ width: '100%', marginTop: 8 }} onClick={() => { if (run((s) => resellTicket(s, t.id))) onClose(); }}>Revender por {brl(offer.payout)}</button>
        </>
      ) : <Notice tone="warn">Esse ingresso não pode ser revendido (presente, jogo muito próximo ou já usado).</Notice>}
      <div className="upper tiny muted" style={{ margin: '12px 0 4px' }}>Ou passe para alguém (de graça)</div>
      <PeoplePicker value={who} onChange={(v) => setWho(v.slice(-1))} />
      <button className="btn" style={{ width: '100%', marginTop: 8 }} disabled={!who.length} onClick={() => { if (run((s) => giveTicket(s, t.id, who[0]))) onClose(); }}>Passar o ingresso</button>
    </Modal>
  );
}

// ---------- Preparo: checklist, alertas, roteiro compartilhado, mapa offline ----------

export function PreparoScreen({ onGo }: { onGo: (sub: string) => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const list = nextTripChecklist(g);
  return (
    <div className="stack" data-testid="preparo">
      <Card title="✅ Checklist da próxima viagem" aside={list ? (list.pending ? `${list.pending} pendente(s)` : 'tudo pronto') : undefined}>
        {!list ? <Empty>Nenhuma viagem saindo de casa nos próximos 30 dias. Reserve uma passagem para o checklist aparecer.</Empty> : (
          <>
            <div className="small bold">{list.title} • {fmtWeekdayDate(list.when)} {fmtTime(list.when)}</div>
            <div className="te-check">
              {list.items.map((it) => (
                <div key={it.id} className={`te-check-row ${it.done ? 'done' : ''} ${it.tone ?? ''}`}>
                  <button className="te-tick" disabled={it.auto} onClick={() => run((s) => { toggleCheck(s, list.key, it.id); return { ok: true, msg: '' }; })} aria-label={it.label}>{it.done ? <Check size={14} /> : null}</button>
                  <span className="grow col" style={{ gap: 1 }}><b className="small">{it.label}</b>{it.hint && <span className="tiny muted">{it.hint}</span>}</span>
                  {!it.done && it.go && <button className="btn sm ghost" onClick={() => onGo(it.go!)}>Resolver</button>}
                </div>
              ))}
            </div>
          </>
        )}
      </Card>
      <Alerts />
      <Share />
      <OfflineMaps />
    </div>
  );
}

function Alerts() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const x = ensureExtras(g);
  const [mode, setMode] = useState<'aviao' | 'onibus'>('aviao');
  const [from, setFrom] = useState(g.character.homeCityId);
  const [to, setTo] = useState('rio');
  const [date, setDate] = useState(dayKey(g.now + 14 * DAY));
  const ts = Date.parse(date + 'T00:00:00Z');
  const snap = useMemo(() => fareSnapshot(g, mode, from, to, ts), [mode, from, to, ts, dayKey(g.now)]); // eslint-disable-line react-hooks/exhaustive-deps
  const [target, setTarget] = useState<number | ''>('');
  return (
    <Card title="🔔 Alertas de preço e lotação" aside={`${x.alerts.length}/8`}>
      <div className="row wrap" style={{ gap: 6 }}>
        <select className="input" value={mode} onChange={(e) => setMode(e.target.value as 'aviao' | 'onibus')}><option value="aviao">✈️ Avião</option><option value="onibus">🚌 Ônibus</option></select>
        <select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>{CITIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select className="input" value={to} onChange={(e) => setTo(e.target.value)}>{CITIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <input className="input" type="date" value={date} min={dayKey(g.now + DAY)} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </div>
      {from === to ? <div className="tiny muted">Escolha origem e destino diferentes.</div> : snap.min == null ? <div className="tiny muted">{snap.advice}</div> : (
        <div className="te-snap">
          <div><b className="gold">{brl(snap.min)}</b> <span className="tiny muted">menor preço • {snap.cheapest!.company}</span></div>
          <div className="tiny">Lotação {Math.round(snap.load * 100)}% • tendência: {snap.trend === 'sobe' ? '📈 subindo' : snap.trend === 'cai' ? '📉 caindo' : '➖ estável'}</div>
          <div className="tiny muted">{snap.advice}</div>
          <div className="row" style={{ gap: 6, marginTop: 6 }}>
            <input className="input" type="number" min={1} placeholder={`Alvo (sugerido ${brl(Math.round(snap.min * 0.9))})`} value={target} onChange={(e) => setTarget(e.target.value === '' ? '' : Number(e.target.value))} style={{ flex: 1 }} />
            <button className="btn primary sm" onClick={() => run((s) => addPriceAlert(s, { mode, from, to, date: ts, target: target === '' ? undefined : target }))}><Bell size={14} /> Avisar</button>
          </div>
        </div>
      )}
      {x.alerts.map((a) => (
        <div key={a.id} className="list-item small">
          <span>{a.mode === 'aviao' ? '✈️' : '🚌'}</span>
          <span className="grow col" style={{ gap: 1 }}><b>{cityById(a.from).name} → {cityById(a.to).name} • {fmtShortDate(a.date)}</b><span className="tiny muted">Alvo {brl(a.target)} • agora {a.lastMin != null ? brl(a.lastMin) : '—'} • avisa com {Math.round(a.loadPct * 100)}% lotado</span></span>
          <button className="btn sm ghost" onClick={() => run((s) => { removePriceAlert(s, a.id); return { ok: true, msg: 'Alerta removido.' }; })}><Trash2 size={14} /></button>
        </div>
      ))}
    </Card>
  );
}

function Share() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const items = itineraryItems(g);
  const [who, setWho] = useState<string[]>([]);
  const x = ensureExtras(g);
  const total = items.reduce((a, b) => a + b.cost, 0);
  return (
    <Card title="👥 Roteiro compartilhado" aside={items.length ? `${items.length} item(ns)` : undefined}>
      {items.length === 0 ? <Empty>Nada marcado nos próximos 12 dias. Reserve passagem, hospedagem ou ingresso.</Empty> : (
        <>
          <div className="te-it">{items.map((i, k) => <div key={k} className="small">{i.text}</div>)}</div>
          <div className="tiny muted">Total marcado: {brl(total)}</div>
          <div className="upper tiny muted" style={{ margin: '8px 0 4px' }}>Enviar para</div>
          <PeoplePicker value={who} onChange={setWho} />
          <div className="row" style={{ gap: 6, marginTop: 8 }}>
            <button className="btn primary" disabled={!who.length} onClick={() => run((s) => shareItinerary(s, who))}><Share2 size={14} /> Enviar pelo Resenha</button>
            <button className="btn" onClick={() => { void navigator.clipboard?.writeText(itineraryText(g)); }}><Copy size={14} /> Copiar</button>
          </div>
        </>
      )}
      {x.shared.slice(0, 3).map((p) => (
        <div key={p.id} className="te-shared">
          <b className="small">{p.title}</b> <span className="tiny muted">{fmtDate(p.at)} • {brl(p.total)}</span>
          {p.people.map((r) => <div key={r.id} className="tiny"><b>{shortName(g.people.find((q) => q.id === r.id))}</b> {r.reply === 'topa' ? '✅' : r.reply === 'talvez' ? '🤔' : '❌'} <span className="muted">{r.msg}</span></div>)}
        </div>
      ))}
    </Card>
  );
}

