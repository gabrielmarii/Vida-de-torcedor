// Compra de ingressos em passos: setor (mapa + comparação), lugares, galera, pagamento e confirmação.
// A compra em si continua em engine/actions.buyTicket; aqui só a experiência.
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, Bed, Check, Plane, Ticket as TicketIcon } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { URBAN_MODES } from '../../data/companies';
import { DAY, dayKey, fmtDate, fmtTime, fmtWeekdayDate, HOUR, MIN } from '../../engine/time';
import { brl } from '../../engine/util';
import { MAX_TICKETS, blockAllowed, blockPrice, buyTicket, salesOpen, salesOpenAt, sectorsFor } from '../../engine/actions';
import { bestSeats, blockAvailability, describeSeats, sectorLabel, stadiumLayout, ticketPlace } from '../../engine/stadium';
import { eTicketOf, gameDemand, gateFor, qrMatrix, rankBlocks, sectorProfile, ticketQuote, virtualQueue, type ETicket } from '../../engine/ticketShop';
import { stubOf } from '../../engine/ticketStub';
import { venueOf } from '../../engine/world';
import { rentalAvailableIn } from '../../engine/rental';
import { ensureVoyage } from '../../engine/voyage';
import { STADIUM_BASE_MIN, checkArrival, plannedCityAt, urbanCost } from '../../engine/travel';
import { presaleDays } from '../../engine/socio';
import { shortName } from '../../engine/people';
import type { PayMethod } from '../../engine/finance';
import type { Fixture, GameState, SeatSector, UrbanMode } from '../../engine/types';
import { Crest, Modal, Notice, PayPicker, PeoplePicker } from './ui';
import { SECTOR_COLORS, SeatGrid, StadiumMap } from './StadiumMap';
import { GroupPayBox, effectiveGroup, groupPayNow, initialGroupPay } from './GroupPay';
import { TicketStub } from './TicketStub';
import '../ticketshop.css';
import { QuickBuyModal } from '../screens/TripExtras';

type Step = 'fila' | 'setor' | 'lugares' | 'galera' | 'pagar' | 'ok';
const STEPS: { id: Step; label: string }[] = [{ id: 'setor', label: 'Setor' }, { id: 'lugares', label: 'Lugares' }, { id: 'galera', label: 'Galera' }, { id: 'pagar', label: 'Pagar' }];
const queued = new Set<string>();

const Stars = ({ n }: { n: number }) => <span className="ts-stars" aria-label={`Visão ${n} de 5`}>{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= n ? 'on' : ''} />)}</span>;
const Bar = ({ pct, tone }: { pct: number; tone?: string }) => <span className={`ts-bar ${tone ?? ''}`}><i style={{ width: `${Math.round(Math.max(0, Math.min(1, pct)) * 100)}%` }} /></span>;

function countdown(ms: number) {
  if (ms <= 0) return 'agora';
  const d = Math.floor(ms / DAY), h = Math.floor((ms % DAY) / HOUR);
  return d > 0 ? `${d}d ${h}h` : `${h}h ${Math.floor((ms % HOUR) / MIN)}min`;
}

/** Cartão de um jogo na lista de vendas: procura, faixa de preço, status da venda. */
export function GameSaleCard({ f, onBuy, extra }: { f: Fixture; onBuy: () => void; extra?: React.ReactNode }) {
  const g = useGame((s) => s.game)!;
  const my = g.character.clubId;
  const layout = useMemo(() => stadiumLayout(f.venue ?? f.home), [f.home, f.venue]);
  const open = salesOpen(g, f);
  const has = g.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido');
  const d = useMemo(() => (open ? gameDemand(g, f, layout) : null), [g.tickets, f, open]); // eslint-disable-line react-hooks/exhaustive-deps
  const opensAt = salesOpenAt(g, f);
  const pre = presaleDays(g, f) > 0 && g.now < f.kickoff - 20 * DAY;
  const v = venueOf(f);
  const [quick, setQuick] = useState(false);
  return (
    <div className={`ts-game ${has ? 'has' : ''}`}>
      <Crest clubId={f.home === my ? f.away : f.home} size={34} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="small bold ellipsis">{clubById(f.home).short} x {clubById(f.away).short}</div>
        <div className="tiny muted ellipsis">{fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)} • {v.stadium} • {cityById(v.cityId).name}</div>
        {d && !has && (
          <div className="ts-demand">
            <Bar pct={d.occupancy} tone={d.tone} />
            <span className={`tiny ${d.tone}`}>{d.text}{d.free > 0 ? ` • ${d.free.toLocaleString('pt-BR')} lugares` : ''}{d.from ? ` • de ${brl(d.from)}` : ''}</span>
          </div>
        )}
        {!open && <div className="tiny muted">Vendas abrem {fmtDate(opensAt)} ({countdown(opensAt - g.now)})</div>}
      </div>
      <div className="ts-game-act">
        {extra}
        {!has && open && d?.label !== 'esgotado' && <button className="btn sm" data-testid="quick-buy" title="Compra rápida" onClick={() => setQuick(true)}>⚡</button>}
        {has ? <span className="chip good">comprado</span> : <button className="btn sm primary" disabled={!open || d?.label === 'esgotado'} onClick={onBuy}>{!open ? 'Em breve' : d?.label === 'esgotado' ? 'Esgotado' : pre ? 'Pré-venda' : 'Comprar'}</button>}
      </div>
      {quick && <QuickBuyModal fixtureId={f.id} onClose={() => setQuick(false)} onFull={onBuy} />}
    </div>
  );
}

/** Ingresso digital: o cartão do campeonato, QR simulado, setor, portão e atalhos de viagem e hospedagem. */
export function DigitalTicket({ ticketId, onClose }: { ticketId: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const { go } = useNav();
  const [mode, setMode] = useState<'cartao' | 'catraca' | 'facial'>('catraca');
  const [seat, setSeat] = useState(0);
  const t = g.tickets.find((x) => x.id === ticketId);
  const f = t && g.league.fixtures.find((x) => x.id === t.fixtureId);
  if (!t || !f) return null;
  const stub = stubOf(g, f, t);
  const layout = stadiumLayout(f.venue ?? f.home);
  const block = layout.blocks.find((b) => b.id === t.block);
  const city = cityById(venueOf(f).cityId);
  const away = city.id !== g.character.homeCityId;
  const crew = t.companions.length + 1;
  const e = eTicketOf(g, f, t, Math.min(seat, t.qty - 1));
  return (
    <Modal title="Ingresso digital" onClose={onClose}>
      <div className="stack">
        <div className="row wrap" style={{ gap: 6 }}>
          {([['catraca', '🎫 e-Ticket'], ['facial', '🙂 Acesso facial'], ['cartao', '🏆 Cartão do campeonato']] as const).map(([id, label]) => <button key={id} className={`chip ${mode === id ? 'on' : ''}`} onClick={() => setMode(id)}>{label}</button>)}
        </div>
        {t.qty > 1 && mode !== 'cartao' && (
          <div className="row wrap" style={{ gap: 6 }}>
            {Array.from({ length: Math.min(t.qty, 12) }, (_, i) => <button key={i} className={`chip ${seat === i ? 'on' : ''}`} onClick={() => setSeat(i)}>{i === 0 ? 'Você' : `Lugar ${i + 1}`}</button>)}
          </div>
        )}
        {mode === 'catraca' && <ETicketCatraca e={e} />}
        {mode === 'facial' && <ETicketFacial e={e} emoji={g.character.avatar.emoji} />}
        {mode === 'cartao' && <TicketStub stub={stub} />}
        <div className="ts-pass">
          <Qr serial={stub.serial} />
          <div className="ts-pass-info">
            <div className="ts-kv"><span>Setor</span><b>{block ? block.name : sectorLabel(t.sector)}</b></div>
            <div className="ts-kv"><span>Lugares</span><b>{t.seats?.length ? describeSeats(t.seats) : `${t.qty}x ${ticketPlace(t)}`}</b></div>
            <div className="ts-kv"><span>Acesso</span><b>{gateFor(block, f.id)}</b></div>
            <div className="ts-kv"><span>Portões</span><b>{fmtTime(stub.gates)}</b></div>
            <div className="ts-kv"><span>Pessoas</span><b>{crew}{t.companions.length ? ` (com ${t.companions.map((id) => shortName(g.people.find((p) => p.id === id))).join(', ')})` : ''}</b></div>
            <div className="tiny muted">QR, números e documento são fictícios, só para a brincadeira.</div>
          </div>
        </div>
        {t.status === 'valido' && <ShopShortcuts f={f} crew={crew} away={away} onGo={onClose} go={go} />}
      </div>
    </Modal>
  );
}

const when = (t: number) => `${fmtDate(t)} às ${fmtTime(t)}`;

/** e-Ticket "Entrada direto pela catraca" (layout de papel, estilo ingresso eletrônico). */
function ETicketCatraca({ e }: { e: ETicket }) {
  return (
    <div className="et-wrap">
      <div className="et-cap"><i>e-Ticket</i> <span>(Entrada direto pela catraca)</span></div>
      <div className="et et-wide">
        <div className="et-top">
          <div className="et-teams"><Crest clubId={e.home} size={52} /><b>X</b><Crest clubId={e.away} size={52} /></div>
          <div className="et-side">{e.setor}</div>
        </div>
        <div className="et-band">Informações do Ingresso</div>
        <div className="et-body">
          <div className="et-col">
            <div className="et-ids"><b>Cliente nº:</b> {e.client}<br /><b>Reserva nº:</b> {e.reservation}<br /><b>Ingresso nº:</b> {e.ticketNo}</div>
            <div className="et-holder"><b>{e.holder}</b><br /><b>Documento:</b> {e.document}</div>
            <div className="et-small"><b>APÓLICE Nº:</b> {e.policy} (SEGURADORA SIMULADA)<br />Alvará: simulado • AVCB: simulado</div>
          </div>
          <div className="et-col">
            <div className="et-title"><b>{e.title}</b><span className="et-facial"><small>Acesso Facial</small><i aria-hidden /></span></div>
            <div className="et-lines">
              <div>Evento: <b>{e.event}</b></div><div>Local: <b>{e.local}</b></div><div>Data e horário: <b>{when(e.when)}</b></div><div>Setor: <b>{e.setor}</b></div>
            </div>
            <div className="et-box"><div><b>SubSetor</b><span>{e.subsetor}</span></div><div><b>Portão</b><span>{e.gate}</span></div><div><b>Lugar</b><span>{e.seat}</span></div></div>
            <div className="et-price">Valor <b>{brl(e.price)}</b> ({e.priceTag})<br />Data da Reserva: {fmtDate(e.reservedAt)} às {fmtTime(e.reservedAt)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** e-Ticket "Acesso Facial" (layout vertical, como na tela do celular). */
function ETicketFacial({ e, emoji }: { e: ETicket; emoji: string }) {
  return (
    <div className="et-wrap">
      <div className="et et-tall">
        <div className="et-fh">Acesso Facial</div>
        <div className="et-ft">{e.title.toUpperCase()}</div>
        <div className="et-fl"><b>Evento:</b><br />{e.event}<br /><b>Local:</b><br />{e.local}<br /><b>Data e horário:</b><br />{when(e.when)}<br /><b>Setor:</b><br />{e.setor}</div>
        <div className="et-box"><div><b>SubSetor</b><span>{e.subsetor}</span></div><div><b>Portão</b><span>{e.gate}</span></div><div><b>Lugar</b><span>{e.seat}</span></div></div>
        <div className="et-price"><b>Valor:</b> {brl(e.price)} ({e.priceTag})<br /><b>Data da Reserva:</b> {when(e.reservedAt)}</div>
        <div className="et-rule" />
        <div className="et-ids"><b>Cliente nº:</b> {e.client}<br /><b>Reserva nº:</b> {e.reservation}<br /><b>Ingresso nº:</b> {e.ticketNo}</div>
        <div className="et-holder"><b>{e.holder}</b><br /><b>Documento:</b> {e.document}</div>
        <div className="et-face" aria-label="Foto cadastrada para o acesso facial"><span>{emoji}</span><small>Rosto cadastrado</small></div>
        <div className="et-teams"><Crest clubId={e.home} size={44} /><b>X</b><Crest clubId={e.away} size={44} /></div>
      </div>
    </div>
  );
}

function Qr({ serial }: { serial: string }) {
  const m = useMemo(() => qrMatrix(serial), [serial]);
  return (
    <svg className="ts-qr" viewBox={`-1 -1 ${m.length + 2} ${m.length + 2}`} shapeRendering="crispEdges" role="img" aria-label="QR do ingresso (simulado)">
      <rect x={-1} y={-1} width={m.length + 2} height={m.length + 2} fill="#fff" />
      {m.map((row, y) => row.map((on, x) => (on ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#111" /> : null)))}
    </svg>
  );
}

function ShopShortcuts({ f, crew, away, onGo, go }: { f: Fixture; crew: number; away: boolean; onGo: () => void; go: ReturnType<typeof useNav.getState>['go'] }) {
  const city = cityById(venueOf(f).cityId);
  return (
    <div className="ts-short">
      <div className="small bold">Agora organize a ida</div>
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn sm" onClick={() => { onGo(); go('viagens', 'planejar', { fixture: f.id }); }}><Plane size={15} /> {away ? 'Planejar viagem' : 'Ver transporte'}</button>
        {away && <button className="btn sm" onClick={() => { onGo(); go('viagens', 'hospedagem', { stayCity: city.id, stayIn: dayKey(f.kickoff - DAY), stayOut: dayKey(f.kickoff + DAY), stayGuests: String(crew) }); }}><Bed size={15} /> Hospedagem em {city.name}</button>}
        <button className="btn sm" onClick={() => { onGo(); go('inicio'); }}>🏠 Voltar ao início</button>
      </div>
    </div>
  );
}

/** Fila virtual de abertura (animada, rápida). */
function QueueScreen({ position, reason, onDone }: { position: number; reason: string; onDone: () => void }) {
  const [pos, setPos] = useState(position);
  useEffect(() => {
    const t = setInterval(() => setPos((p) => Math.max(0, Math.round(p - Math.max(4, position / 22)))), 110);
    return () => clearInterval(t);
  }, [position]);
  useEffect(() => { if (pos <= 0) { const t = setTimeout(onDone, 350); return () => clearTimeout(t); } }, [pos, onDone]);
  return (
    <div className="ts-queue">
      <div className="ts-queue-ring" aria-hidden />
      <b className="ts-queue-pos">{pos > 0 ? `Você é o ${pos.toLocaleString('pt-BR')}º da fila` : 'Sua vez!'}</b>
      <div className="small muted">{reason}</div>
      <Bar pct={1 - pos / position} />
      <div className="tiny muted">Não feche esta tela: sua vez já está chegando.</div>
    </div>
  );
}

export function TicketShopModal({ fixtureId, initialCompanions, planId, onClose }: { fixtureId: string; initialCompanions?: string; planId?: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const { go } = useNav();
  const f = g.league.fixtures.find((x) => x.id === fixtureId)!;
  const layout = useMemo(() => stadiumLayout(f.venue ?? f.home), [f.home, f.venue]);
  const avail = useMemo(() => Object.fromEntries(layout.blocks.map((b) => [b.id, blockAvailability(g, f, b)])), [layout, g.tickets, f]); // eslint-disable-line react-hooks/exhaustive-deps
  const states = useMemo(() => Object.fromEntries(layout.blocks.map((b) => [b.id, { allowed: blockAllowed(g, f, b), soldOut: avail[b.id].soldOut, free: avail[b.id].free, total: avail[b.id].total }])), [layout, avail]); // eslint-disable-line react-hooks/exhaustive-deps
  const demand = useMemo(() => gameDemand(g, f, layout), [g.tickets, f, layout]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = useMemo(() => virtualQueue(g, f), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [step, setStep] = useState<Step>(q.active && !queued.has(f.id) ? 'fila' : 'setor');
  const [sort, setSort] = useState<'preco' | 'visao' | 'livres'>('visao');
  const [typeFilter, setTypeFilter] = useState<SeatSector | null>(null);
  const [blockId, setBlockId] = useState<string | null>(null);
  const block = layout.blocks.find((b) => b.id === blockId) ?? null;
  const initialIds = (initialCompanions ?? '').split(',').filter((id) => id && g.people.some((p) => p.id === id)).slice(0, MAX_TICKETS - 1);
  const [qty, setQty] = useState(1 + initialIds.length);
  const [seats, setSeats] = useState<string[]>([]);
  const [companions, setCompanions] = useState<string[]>(initialIds);
  const [gp, setGp] = useState(() => initialGroupPay(initialIds, planId, f.kickoff, g.now));
  const groupPlan = planId ? ensureVoyage(g).plans.find((p) => p.id === planId) : undefined;
  const city = cityById(venueOf(f).cityId);
  const [urban, setUrban] = useState<UrbanMode>(city.metro ? 'metro' : 'uber');
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const [boughtId, setBoughtId] = useState<string | null>(null);
  const away = f.away === g.character.clubId && !f.venue;
  const sectors = sectorsFor(g, f);
  const anyOpen = demand.label !== 'esgotado';
  const quote = block ? ticketQuote(g, f, block, qty) : null;
  const total = quote?.total ?? 0;
  const payNow = groupPayNow(total, gp, companions);
  const plan = plannedCityAt(g, f.kickoff - 30 * MIN);
  const inCity = plan.cityId === city.id && !plan.transit;
  const arrival = inCity && plan.arrive ? checkArrival(plan.arrive, plan.transferMin ?? 30, f, urban) : null;
  const urb = urbanCost(urban, STADIUM_BASE_MIN);
  const suggestions = useMemo(() => rankBlocks(g, f, layout, sort).filter((b) => !typeFilter || b.type === typeFilter).slice(0, 4), [g.tickets, f, layout, sort, typeFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickBlock = (id: string) => {
    setBlockId(id);
    const b = layout.blocks.find((x) => x.id === id)!;
    setSeats(bestSeats(b, avail[id].taken, Math.min(qty, avail[id].free)));
  };
  const changeQty = (n: number) => {
    const max = block ? Math.min(MAX_TICKETS, avail[block.id].free) : MAX_TICKETS;
    n = Math.max(1, Math.min(max, n));
    setQty(n);
    setCompanions(companions.slice(0, n - 1));
    setGp((x) => ({ ...x, with: x.with.slice(0, n - 1) }));
    if (block) setSeats(bestSeats(block, avail[block.id].taken, n));
  };
  const changeCompanions = (v: string[]) => {
    setCompanions(v);
    setGp((x) => ({ ...x, with: v }));
    if (v.length + 1 > qty) { const n = Math.min(MAX_TICKETS, v.length + 1); setQty(n); if (block) setSeats(bestSeats(block, avail[block.id].taken, Math.min(n, avail[block.id].free))); }
  };
  const toggleSeat = (id: string) => setSeats(seats.includes(id) ? seats.filter((x) => x !== id) : [...seats, id].slice(-qty));

  const confirm = () => {
    if (!block) return;
    const ok = run((s: GameState) => buyTicket(s, s.league.fixtures.find((x) => x.id === fixtureId)!, block.type, qty, companions, urban, pay, { blockId: block.id, seats }, effectiveGroup(gp, companions)));
    if (!ok) return;
    const t = useGame.getState().game!.tickets.filter((x) => x.fixtureId === fixtureId && x.status === 'valido').pop();
    setBoughtId(t?.id ?? null);
    setStep('ok');
  };

  const idx = STEPS.findIndex((x) => x.id === step);
  const next: Partial<Record<Step, Step>> = { setor: 'lugares', lugares: 'galera', galera: 'pagar' };
  const back: Partial<Record<Step, Step>> = { lugares: 'setor', galera: 'lugares', pagar: 'galera' };
  const canNext = step === 'setor' ? !!block : step === 'lugares' ? seats.length === qty : true;
  const nextLabel = step === 'setor' ? (block ? `Escolher lugares • ${brl(blockPrice(g, f, block))}` : 'Escolha um setor') : step === 'lugares' ? (seats.length === qty ? 'Continuar' : `Escolha ${qty - seats.length} lugar(es)`) : 'Revisar e pagar';

  if (step === 'ok') {
    const t = g.tickets.find((x) => x.id === boughtId);
    return <Modal title="Ingresso garantido!" onClose={onClose}><Confirmed f={f} ticketId={t?.id ?? null} onClose={onClose} go={go} /></Modal>;
  }

  return (
    <Modal title="Comprar ingresso" onClose={onClose} wide>
      <div className="ts-head">
        <Crest clubId={f.home} size={40} />
        <div className="grow center">
          <div className="bold">{clubById(f.home).short} x {clubById(f.away).short}</div>
          <div className="tiny muted">{fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)} • {venueOf(f).stadium} • {city.name}</div>
        </div>
        <Crest clubId={f.away} size={40} />
      </div>
      {step !== 'fila' && (
        <div className="ts-demand head">
          <Bar pct={demand.occupancy} tone={demand.tone} />
          <span className={`tiny ${demand.tone}`}>{demand.text}{demand.free ? ` • ${demand.free.toLocaleString('pt-BR')} lugares livres de ${demand.total.toLocaleString('pt-BR')}` : ''}</span>
        </div>
      )}
      {step === 'fila' && <QueueScreen position={q.position} reason={q.reason} onDone={() => { queued.add(f.id); setStep('setor'); }} />}
      {step !== 'fila' && (
        <ol className="ts-steps" aria-label="Etapas da compra">
          {STEPS.map((x, i) => <li key={x.id} className={i === idx ? 'on' : i < idx ? 'done' : ''}><span>{i < idx ? <Check size={12} /> : i + 1}</span>{x.label}</li>)}
        </ol>
      )}

      {step === 'setor' && (
        <div className="stack">
          {!anyOpen && (
            <div className="ts-soldout">
              <b>😢 Ingressos esgotados</b>
              <div className="small muted">Todos os setores liberados para você esgotaram. Opções: procurar o cambista (com cuidado: pode ser falso), reservar mesa no Boteco para ver o jogo, ou torcer pela TV.</div>
              <button className="btn sm" onClick={onClose}>Ver cambista e Boteco</button>
            </div>
          )}
          {away && <Notice tone="warn">Jogo fora de casa: só o setor visitante (verde) e as cadeiras estão liberados.</Notice>}
          <div className="ts-sectors">
            {sectors.map((x) => {
              const bs = layout.blocks.filter((b) => b.type === x.id);
              if (!bs.length) return null;
              const free = bs.reduce((a, b) => a + avail[b.id].free, 0), tot = bs.reduce((a, b) => a + avail[b.id].total, 0);
              const prices = bs.filter((b) => !avail[b.id].soldOut).map((b) => blockPrice(g, f, b));
              const on = typeFilter === x.id;
              return (
                <button key={x.id} className={`ts-sector ${on ? 'on' : ''} ${free === 0 ? 'off' : ''}`} style={{ ['--sc' as string]: SECTOR_COLORS[x.id] }} onClick={() => setTypeFilter(on ? null : x.id)} aria-pressed={on}>
                  <i className="dot" />
                  <b>{x.name}</b>
                  <span className="gold">{prices.length ? `desde ${brl(Math.min(...prices))}` : 'esgotado'}</span>
                  <Bar pct={tot ? 1 - free / tot : 1} tone={free / tot < 0.15 ? 'warn' : 'good'} />
                  <span className="tiny muted">{free ? `${Math.round((free / tot) * 100)}% livre` : 'sem lugares'}</span>
                </button>
              );
            })}
          </div>
          <StadiumMap layout={layout} states={states} selected={blockId} onSelect={(b) => pickBlock(b.id)} />
          <div className="tiny muted stadium-note">🏟️ {venueOf(f).stadium} • capacidade {venueOf(f).capacity.toLocaleString('pt-BR')}{layout.def.note ? ` • ${layout.def.note}` : ''}{layout.def.aprox ? ' • Desenho aproximado.' : ''} • Toque no mapa ou numa sugestão.</div>
          {anyOpen && (
            <>
              <div className="row between wrap" style={{ gap: 6 }}>
                <b className="small">Sugestões</b>
                <div className="row" style={{ gap: 6 }}>
                  {([['visao', '👁️ Melhor visão'], ['preco', '💰 Mais barato'], ['livres', '🪑 Mais livres']] as const).map(([id, label]) => <button key={id} className={`chip ${sort === id ? 'on' : ''}`} onClick={() => setSort(id)}>{label}</button>)}
                </div>
              </div>
              <div className="ts-sugg">
                {suggestions.map((b) => {
                  const pr = sectorProfile(layout, b);
                  const st = states[b.id];
                  return (
                    <button key={b.id} className={`ts-block ${blockId === b.id ? 'on' : ''}`} style={{ ['--sc' as string]: SECTOR_COLORS[b.type] }} onClick={() => pickBlock(b.id)}>
                      <div className="row between"><b>{b.name}</b><b className="gold">{brl(blockPrice(g, f, b))}</b></div>
                      <div className="row between small"><span className="muted">{sectorLabel(b.type)} • {b.level}</span><Stars n={pr.view} /></div>
                      <div className="ts-tags">{pr.tags.map((t) => <span key={t}>{t}</span>)}</div>
                      <div className="row" style={{ gap: 8 }}><Bar pct={1 - st.free / st.total} tone={st.free / st.total < 0.15 ? 'warn' : 'good'} /><span className="tiny muted">{st.free} livres</span></div>
                    </button>
                  );
                })}
                {suggestions.length === 0 && <div className="small muted">Nada livre neste tipo de setor.</div>}
              </div>
            </>
          )}
          {block && (
            <div className="ts-pick" style={{ ['--sc' as string]: SECTOR_COLORS[block.type] }}>
              <div className="row between"><b>{block.name}</b><b className="gold">{brl(blockPrice(g, f, block))} / lugar</b></div>
              <div className="row between small"><span className="muted">{sectorLabel(block.type)} • {block.level}</span><Stars n={sectorProfile(layout, block).view} /></div>
              <div className="small">{sectorProfile(layout, block).vibe}</div>
              <div className="ts-tags">{sectorProfile(layout, block).tags.map((t) => <span key={t}>{t}</span>)}</div>
              {block.type === 'arquibancada' && g.torcida && ticketQuote(g, f, block, 1).torcidaOff > 0 && <div className="tiny good">🚩 Desconto da organizada de {Math.round(ticketQuote(g, f, block, 1).torcidaOff * 100)}% já aplicado.</div>}
              {f.away === g.character.clubId && !f.venue && block.type !== 'visitante' && <div className="tiny">🕶️ Aqui é a torcida deles: você vai infiltrado. Se sair gol, segure a comemoração ou será descoberto.</div>}
            </div>
          )}
        </div>
      )}

      {step === 'lugares' && block && (
        <div className="stack">
          <div className="ts-pick" style={{ ['--sc' as string]: SECTOR_COLORS[block.type] }}>
            <div className="row between"><b>{block.name}</b><b className="gold">{brl(blockPrice(g, f, block))} / lugar</b></div>
            <div className="tiny muted">{sectorLabel(block.type)} • {block.level} • {states[block.id].free} livres de {states[block.id].total}</div>
          </div>
          <div className="field"><label>Quantos ingressos?</label>
            <div className="ts-qty">
              <button className="btn" onClick={() => changeQty(qty - 1)} disabled={qty <= 1} aria-label="Menos um">−</button>
              <b>{qty}</b>
              <button className="btn" onClick={() => changeQty(qty + 1)} disabled={qty >= Math.min(MAX_TICKETS, states[block.id].free)} aria-label="Mais um">+</button>
              <div className="row wrap" style={{ gap: 6 }}>{[2, 4, 6, 10].filter((n) => n <= states[block.id].free).map((n) => <button key={n} className="chip" onClick={() => changeQty(n)}>{n}</button>)}</div>
            </div>
          </div>
          <div className="field"><label>Seus lugares ({seats.length}/{qty})</label>
            <SeatGrid block={block} taken={avail[block.id].taken} selected={seats} max={qty} onToggle={toggleSeat} />
            <div className="seat-legend tiny muted"><span><i className="sseat" />livre</span><span><i className="sseat sel" />seu</span><span><i className="sseat taken" />vendido</span>
              <button className="btn sm" onClick={() => setSeats(bestSeats(block, avail[block.id].taken, qty))}>✨ Melhores lugares juntos</button>
            </div>
            {seats.length > 0 && <div className="small">🎟️ {describeSeats(seats)}</div>}
          </div>
        </div>
      )}

      {step === 'galera' && (
        <div className="stack">
          {groupPlan && <div className="tiny" style={{ color: 'var(--gold)' }}>👥 {groupPlan.title}: {initialIds.length} amigo(s) que toparam já selecionados.</div>}
          <div className="field"><label>Quem vai com você? ({qty} ingresso{qty > 1 ? 's' : ''})</label>
            <PeoplePicker value={companions} onChange={changeCompanions} max={qty - 1 || undefined} />
            {qty > 1 && companions.length < qty - 1 && <span className="tiny muted">Sobram {qty - 1 - companions.length} ingresso(s) sem nome: tudo bem, você divide depois.</span>}
          </div>
          {block && <GroupPayBox companions={companions} total={total} eventAt={f.kickoff} value={gp} onChange={setGp} />}
          <div className="field"><label>Ida ao estádio</label>
            <select className="input" value={urban} onChange={(e) => setUrban(e.target.value as UrbanMode)}>
              {URBAN_MODES.filter((u) => (u.id !== 'metro' || city.metro) && (u.id !== 'carro' || g.car || rentalAvailableIn(g, city.id, f.kickoff))).map((u) => <option key={u.id} value={u.id}>{u.name} — {brl(urbanCost(u.id, STADIUM_BASE_MIN).price)} • ~{urbanCost(u.id, STADIUM_BASE_MIN).minutes} min</option>)}
            </select>
          </div>
          {!inCity && (
            <Notice tone="warn" icon={<AlertTriangle size={18} />}>
              Pelas suas viagens atuais, você não estará em {city.name} na hora do jogo.
              <div className="row wrap mt" style={{ gap: 8 }}>
                <button className="btn sm" onClick={() => { onClose(); go('viagens', 'planejar', { fixture: f.id }); }}><Plane size={15} /> Planejar viagem</button>
                <button className="btn sm" onClick={() => { onClose(); go('viagens', 'hospedagem', { stayCity: city.id, stayIn: dayKey(f.kickoff - DAY), stayOut: dayKey(f.kickoff + DAY), stayGuests: String(qty) }); }}><Bed size={15} /> Hospedagem</button>
              </div>
            </Notice>
          )}
          {arrival && <Notice tone={arrival.level === 'ok' ? 'good' : arrival.level === 'apertado' ? 'warn' : 'bad'}>{arrival.message}</Notice>}
        </div>
      )}

      {step === 'pagar' && block && quote && (
        <div className="stack">
          <div className="ts-cart">
            <div className="ts-kv"><span>Jogo</span><b>{clubById(f.home).short} x {clubById(f.away).short}</b></div>
            <div className="ts-kv"><span>Local</span><b>{block.name}</b></div>
            <div className="ts-kv"><span>Lugares</span><b>{describeSeats(seats)}</b></div>
            <div className="ts-kv"><span>{qty}x ingresso</span><b>{brl(quote.gross)}</b></div>
            {quote.torcidaOff > 0 && <div className="ts-kv good"><span>🚩 Organizada ({Math.round(quote.torcidaOff * 100)}% já no preço)</span><b>incluso</b></div>}
            {quote.socioOff > 0 && <div className="ts-kv good"><span>💳 Desconto de sócio</span><b>-{brl(quote.socioOff)}</b></div>}
            {quote.abroad && <div className="ts-kv"><span>🌍 IOF do cartão internacional</span><b>+{brl(quote.iof)}</b></div>}
            <div className="ts-kv total"><span>Total</span><b className="gold">{brl(quote.total)}</b></div>
            {payNow < total && <div className="ts-kv"><span>Pago agora (sua parte)</span><b className="gold">{brl(payNow, true)}</b></div>}
            <div className="tiny muted">Transporte no dia ({urban}) ≈ {brl(urb.price)}, cobrado no apito inicial.</div>
          </div>
          <PayPicker value={pay} onChange={setPay} amount={payNow} />
        </div>
      )}

      {step !== 'fila' && (
        <div className="ts-foot">
          {back[step] ? <button className="btn" onClick={() => setStep(back[step]!)} aria-label="Voltar"><ArrowLeft size={16} /></button> : <span />}
          {step !== 'pagar'
            ? <button className="btn primary grow" disabled={!canNext || (step === 'setor' && !anyOpen)} onClick={() => setStep(next[step]!)}>{nextLabel}</button>
            : <button className="btn primary grow" disabled={!block || seats.length !== qty} onClick={confirm}>{gp.mode === 'parte' && effectiveGroup(gp, companions) ? `Reservar e pagar minha parte • ${brl(payNow, true)}` : `Confirmar compra • ${brl(total)}`}</button>}
        </div>
      )}
    </Modal>
  );
}

function Confirmed({ f, ticketId, onClose, go }: { f: Fixture; ticketId: string | null; onClose: () => void; go: ReturnType<typeof useNav.getState>['go'] }) {
  const g = useGame((s) => s.game)!;
  const t = g.tickets.find((x) => x.id === ticketId);
  const away = cityById(venueOf(f).cityId).id !== g.character.homeCityId;
  const layout = stadiumLayout(f.venue ?? f.home);
  const block = layout.blocks.find((b) => b.id === t?.block);
  const [et, setEt] = useState(false);
  return (
    <div className="stack ts-ok">
      {et && t && <DigitalTicket ticketId={t.id} onClose={() => setEt(false)} />}
      <div className="ts-check" aria-hidden><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="23" /><path d="M15 27l8 8 15-17" /></svg></div>
      <div className="center"><b style={{ fontSize: 18 }}>Compra confirmada</b><div className="small muted">{t ? `${t.qty}x ${ticketPlace(t)}` : ''}</div></div>
      {t && (
        <div className="ts-print"><TicketStub stub={stubOf(g, f, t)} /></div>
      )}
      {t && <div className="ts-pass"><Qr serial={stubOf(g, f, t).serial} /><div className="ts-pass-info">
        <div className="ts-kv"><span>Acesso</span><b>{gateFor(block, f.id)}</b></div>
        <div className="ts-kv"><span>Portões abrem</span><b>{fmtTime(f.kickoff - 2 * HOUR)}</b></div>
        <div className="ts-kv"><span>Jogo</span><b>{fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)}</b></div>
        <div className="tiny muted">O ingresso fica em Meu Time › Ingressos.</div>
      </div></div>}
      <ShopShortcuts f={f} crew={(t?.companions.length ?? 0) + 1} away={away} onGo={onClose} go={go} />
      {t && <button className="btn block" onClick={() => setEt(true)}>🎫 Ver e-Ticket (catraca e acesso facial)</button>}
      <button className="btn primary block" onClick={onClose}><TicketIcon size={16} /> Pronto</button>
    </div>
  );
}
