import { useCalmGame } from '../../store/calmGame';
import { Tip } from '../tips';
// Viagens › Bate e volta  e  Viagens › Imperdíveis (Brasil e mundo).

import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Bus, Camera, Car, Clock, Map as MapIcon, Route, Sunrise, Trash2, Users } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { cityById } from '../../data/cities';
import { KIND_META, spotById, spotsIn, isFood } from '../../data/attractions';
import { HIGHLIGHTS, MONTHS_SHORT, type Highlight, type HighlightScope } from '../../data/highlights';
import { countryOf } from '../../data/international';
import { clubById } from '../../data/clubs';
import { DAY_TRIP_MAX_KM, bookDayTrip, cancelDayTrip, dayTripDestinations, dayTripOrigin, highlightEstimate, highlightStatus, highlightsProgress, nextDays, quoteDayTrip, suggestDaySpots, type DayTripMode } from '../../engine/dayTrip';
import { WORKFIT_TONE, workFit } from '../../engine/travel';
import { tourCost, tourMinutes, visitsOf } from '../../engine/tourism';
import { DAY, fmtDuration, fmtTime, fmtWeekdayDate, startOfDay } from '../../engine/time';
import { brl } from '../../engine/util';
import type { PayMethod } from '../../engine/finance';
import type { TransportOption } from '../../engine/types';
import { Bar, Empty, Notice, PayPicker, PeoplePicker, Seg, SimTag, Stat, usePaged } from '../components/ui';
import { TripMapModal } from '../components/TripMap';
import '../destinos.css';

const hm = (min: number) => `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, '0')}`;

// =====================================================================
// Bate e volta
// =====================================================================

export function DayTrips({ initialCity, onTours, onPlan }: { initialCity?: string; onTours: (cityId: string) => void; onPlan: (cityId: string, nights: number) => void }) {
  const g = useCalmGame();
  const run = useGame((s) => s.run);
  const from = dayTripOrigin(g);
  const dests = useMemo(() => dayTripDestinations(g, from), [g.location.cityId, g.location.transit, g.league, from]); // eslint-disable-line react-hooks/exhaustive-deps
  const [cityId, setCityId] = useState<string | undefined>(dests.some((d) => d.cityId === initialCity) ? initialCity : dests[0]?.cityId);
  const days = nextDays(g, 10, cityId);
  const [day, setDay] = useState(() => (days.find((d, i) => i > 0 && !d.work) ?? days[1] ?? days[0]).day);
  const [mode, setMode] = useState<DayTripMode>(g.car ? 'carro' : 'onibus');
  const [goId, setGoId] = useState<string | undefined>();
  const [backId, setBackId] = useState<string | undefined>();
  const [spots, setSpots] = useState<string[]>(() => (cityId ? suggestDaySpots(cityId, 2) : []));
  const [companions, setCompanions] = useState<string[]>([]);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const [mapId, setMapId] = useState<string | null>(null);
  // deixa o dia escolhido visível na fileira (sem rolar a página)
  const dayRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = dayRow.current;
    const el = row?.querySelector<HTMLElement>('[data-on]');
    if (row && el) row.scrollLeft = Math.max(0, el.offsetLeft - row.offsetLeft - 12);
  }, [cityId]);
  const q = useMemo(() => (cityId ? quoteDayTrip(g, { cityId, date: day, mode, goId, backId, spots, companions }) : null), [g, cityId, day, mode, goId, backId, spots, companions]);
  const trips = (g.dayTrips ?? []).filter((t) => t.status === 'marcado');
  const done = (g.dayTrips ?? []).filter((t) => t.status === 'concluido').length;

  const pickCity = (id: string) => { setCityId(id); setSpots(suggestDaySpots(id, 2)); setGoId(undefined); setBackId(undefined); };
  const toggle = (id: string) => setSpots((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));

  if (cityById(from).country !== 'Brasil') {
    return <Empty>Bate e volta é para cidades perto de onde você está no Brasil. Volte para casa ou use Passeios aqui mesmo.</Empty>;
  }

  return (
    <div className="stack">
      <div className="tour-hero dt-hero">
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="upper tiny" style={{ opacity: 0.8 }}>Bate e volta</div>
            <h3 style={{ margin: '2px 0 0', fontSize: 20 }}>Vai de manhã, volta à noite</h3>
            <Tip as="div" className="tiny" style={{ opacity: 0.85 }}>Cidades a até {DAY_TRIP_MAX_KM} km de {cityById(from).name}. Horários, custo, cansaço e o encaixe com o trabalho num lugar só.</Tip>
          </div>
          <SimTag>horários e preços simulados</SimTag>
        </div>
        <div className="grid g3 mt tour-stats">
          <Stat label="Destinos perto" value={dests.length} />
          <Stat label="Marcados" value={trips.length} />
          <Stat label="Feitos" value={done} />
        </div>
      </div>

      {trips.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <div className="upper tiny muted">Seus bate e voltas</div>
          {trips.map((t) => {
            const go = g.bookings.find((b) => b.id === t.goBookingId);
            const back = g.bookings.find((b) => b.id === t.backBookingId);
            return (
              <div key={t.id} className="dt-booked">
                <span className="dt-booked-ico">{t.mode === 'carro' ? '🚗' : '🚌'}</span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <b className="small ellipsis">{cityById(t.cityId).name}</b>
                  <div className="tiny muted">{fmtWeekdayDate(t.date)} • ida {go ? fmtTime(go.option.depart) : '—'} • volta {back ? fmtTime(back.option.depart) : '—'}{t.spots.length ? ` • ${t.spots.length} passeio(s)` : ''}{t.companions.length ? ` • +${t.companions.length}` : ''}</div>
                </div>
                {go && <button className="icon-btn" aria-label="Ver mapa da viagem" onClick={() => setMapId(go.id)}><MapIcon size={15} /></button>}
                <button className="icon-btn" aria-label="Cancelar bate e volta" onClick={() => run((s) => cancelDayTrip(s, t.id))}><Trash2 size={15} /></button>
              </div>
            );
          })}
        </div>
      )}

      <div className="upper tiny muted">1. Para onde?</div>
      {dests.length === 0 && <Empty>Nenhuma cidade com passeios a até {DAY_TRIP_MAX_KM} km daqui. Use Planejar viagem para ir mais longe.</Empty>}
      <div className="dt-dests">
        {dests.map((d) => {
          const c = cityById(d.cityId);
          return (
            <button key={d.cityId} className={`dt-dest ${cityId === d.cityId ? 'on' : ''}`} onClick={() => pickCity(d.cityId)}>
              <div className="dt-dest-emojis">{d.top.map((x) => <span key={x.id}>{x.emoji}</span>)}</div>
              <b className="ellipsis">{c.name}</b>
              <span className="tiny muted">{d.km} km • ~{hm(d.roadMin)} de carro</span>
              <div className="row wrap" style={{ gap: 4 }}>
                {d.highlight && <span className="chip tiny gold">⭐ Imperdível</span>}
                {d.fixture && <span className="chip tiny good">⚽ {fmtWeekdayDate(d.fixture.kickoff).split(',')[0]} {clubById(d.fixture.home).short} x {clubById(d.fixture.away).short}</span>}
              </div>
            </button>
          );
        })}
      </div>

      {cityId && q && (
        <>
          <div className="upper tiny muted">2. Qual dia?</div>
          <div className="filter-row" ref={dayRow}>
            {days.map((d) => (
              <button key={d.day} data-on={day === d.day ? '1' : undefined} className={`chip dt-day ${day === d.day ? 'on' : ''} ${d.tone}`} onClick={() => { setDay(d.day); setGoId(undefined); setBackId(undefined); }}>
                <b>{d.day === startOfDay(g.now) ? 'Hoje' : d.day === startOfDay(g.now) + DAY ? 'Amanhã' : fmtWeekdayDate(d.day)}</b>
                <span className="tiny">{d.label}</span>
              </button>
            ))}
          </div>

          <div className="upper tiny muted">3. Como ir?</div>
          <Seg<DayTripMode>
            value={mode}
            onChange={(m) => { setMode(m); setGoId(undefined); setBackId(undefined); }}
            options={[
              { id: 'onibus', label: <><Bus size={14} /> Ônibus</> },
              { id: 'carro', label: <><Car size={14} /> {g.car ? g.car.name.split(' ').slice(0, 2).join(' ') : 'Carro (não tem)'}</> },
            ]}
          />

          <div className="grid g2 collapse">
            <div className="card flat stack" style={{ gap: 8 }}>
              <b className="small"><Sunrise size={14} /> Ida ({cityById(from).name} → {cityById(cityId).name})</b>
              {q.goOptions.length === 0 && <span className="tiny muted">Sem saída de manhã nesse dia.</span>}
              <OptList list={q.goOptions} keep={[q.go?.id]} render={(o) => <OptChip key={o.id} o={o} on={q.go?.id === o.id} n={q.travelers} onClick={() => { setGoId(o.id); setBackId(undefined); }} />} />
            </div>
            <div className="card flat stack" style={{ gap: 8 }}>
              <b className="small"><Route size={14} /> Volta ({cityById(cityId).name} → {cityById(from).name})</b>
              {q.suggest.latestIdeal && <span className="tiny good">✓ Recomendada: a última que chega em casa 9h antes do trabalho.</span>}
              {!g.job && <span className="tiny muted">Sem emprego: escolha a volta que preferir.</span>}
              {q.backOptions.length === 0 && <span className="tiny muted">Sem volta no mesmo dia depois da chegada.</span>}
              <OptList list={q.backOptions} keep={[q.back?.id, q.suggest.latestIdeal?.o.id, ...q.suggest.tight.map((x) => x.o.id)]} render={(o) => <OptChip key={o.id} o={o} on={q.back?.id === o.id} n={q.travelers} rec={q.suggest.latestIdeal?.o.id === o.id} fit onClick={() => setBackId(o.id)} />} />
            </div>
          </div>

          <div className="upper tiny muted">4. O que fazer lá</div>
          <div className="dt-spots">
            {spotsIn(cityId).map((sp) => {
              const on = spots.includes(sp.id);
              const planned = q.plan.find((p) => p.spot.id === sp.id);
              return (
                <button key={sp.id} className={`dt-spot ${on ? 'on' : ''}`} style={{ ['--g' as string]: KIND_META[sp.kind].grad }} onClick={() => toggle(sp.id)}>
                  <span className="dt-spot-emoji">{sp.emoji}</span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <b className="small ellipsis">{sp.name}</b>
                    <div className="tiny muted">{fmtDuration(tourMinutes(sp))} • {tourCost(sp) ? brl(tourCost(sp)) : 'grátis'}{visitsOf(g, sp.id) ? ' • ✓ já foi' : ''}{isFood(sp) ? ' • 🍽️' : ''}</div>
                    {on && planned && <div className={`tiny ${planned.start ? 'good' : 'warn'}`}>{planned.start ? `⏰ ${fmtTime(planned.start)}` : 'não cabe no dia'}</div>}
                  </div>
                  <span className={`dt-check ${on ? 'on' : ''}`}>{on ? '✓' : '+'}</span>
                </button>
              );
            })}
          </div>

          <div className="upper tiny muted"><Users size={12} /> Quem vai junto</div>
          <PeoplePicker value={companions} onChange={setCompanions} />

          <DayTripSummary q={q} />

          {q.blockers.map((b) => <Notice key={b} tone="bad" icon={<AlertTriangle size={16} />}>{b}</Notice>)}
          {q.warnings.map((w) => <Notice key={w} tone="warn" icon={<AlertTriangle size={16} />}>{w}</Notice>)}
          {q.fixture && <Notice tone="good">⚽ Tem jogo do seu time em {cityById(cityId).name} nesse dia ({fmtTime(q.fixture.kickoff)}). Compre o ingresso em Meu Time e a volta depois do jogo.</Notice>}

          <div className="card flat stack" style={{ gap: 10 }}>
            <div className="row between wrap">
              <div>
                <div className="tiny muted">Paga agora (passagens{mode === 'carro' && g.car ? ': só pedágios; combustível no posto' : ''})</div>
                <b className="gold" style={{ fontSize: 20 }}>{brl(q.cost.upfront)}</b>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button className="btn sm" onClick={() => onTours(cityId)}><Camera size={14} /> Passeios</button>
                <button className="btn sm" onClick={() => onPlan(cityId, 1)}>Dormir lá</button>
              </div>
            </div>
            <PayPicker value={pay} onChange={setPay} amount={q.cost.upfront} />
            <button className="btn primary" disabled={!!q.blockers.length || !q.go || !q.back} onClick={() => { if (run((s) => bookDayTrip(s, { cityId, date: day, mode, goId: q.go?.id, backId: q.back?.id, spots, companions }, pay))) { setGoId(undefined); setBackId(undefined); window.scrollTo({ top: 0 }); } }}>
              Marcar bate e volta • {brl(q.cost.total)} no total
            </button>
          </div>
        </>
      )}
      <Tip className="tiny dim">A passagem vai para Minhas viagens (com cartão de embarque, paradas e mapa animado) e os passeios para a agenda. Quem vai junto ganha afinidade e aparece nas fotos. Cidades reais; horários e preços simulados.</Tip>
      {mapId && <TripMapModal bookingId={mapId} onClose={() => setMapId(null)} />}
    </div>
  );
}

/** Mostra as opções principais (escolhida, recomendada e as primeiras) e esconde o resto. */
function OptList({ list, keep, render }: { list: TransportOption[]; keep: (string | undefined)[]; render: (o: TransportOption) => React.ReactNode }) {
  const [all, setAll] = useState(false);
  const LIMIT = 5;
  const shown = all ? list : list.filter((o, i) => i < LIMIT || keep.includes(o.id));
  return (
    <div className="dt-opts">
      {shown.map(render)}
      {list.length > shown.length && <button className="btn sm ghost dt-more" onClick={() => setAll(true)}>Ver mais {list.length - shown.length} horário(s)</button>}
    </div>
  );
}

function OptChip({ o, on, n, rec, fit, onClick }: { o: TransportOption; on: boolean; n: number; rec?: boolean; fit?: boolean; onClick: () => void }) {
  const g = useCalmGame();
  const wf = fit ? workFit(g, o) : null;
  const price = o.mode === 'carro' ? o.price : o.price * n;
  return (
    <button className={`dt-opt ${on ? 'on' : ''}`} onClick={onClick} title={wf?.detail}>
      <div className="row between"><b>{fmtTime(o.depart)} → {fmtTime(o.arrive)}</b><span className="gold small">{brl(price)}</span></div>
      <div className="tiny muted ellipsis">{o.mode === 'carro' ? `${o.distanceKm} km • pedágio ${brl(o.tolls ?? 0)}` : `${o.company} • ${o.category}`} • {fmtDuration((o.arrive - o.depart) / 60_000)}</div>
      <div className="row wrap" style={{ gap: 4 }}>
        {rec && <span className="chip tiny good">✓ Recomendada</span>}
        {wf && <span className={`chip tiny ${WORKFIT_TONE[wf.level]}`}>💼 {wf.label}</span>}
      </div>
    </button>
  );
}

function DayTripSummary({ q }: { q: NonNullable<ReturnType<typeof quoteDayTrip>> }) {
  const rows: [string, string, string][] = [];
  if (q.go) rows.push(['🏠', `Sai ${fmtTime(q.go.depart - ((q.go.fromTransferMin ?? q.go.transferMin) + (q.go.mode === 'carro' ? 0 : 20)) * 60_000)}`, q.go.mode === 'carro' ? 'pega o carro e cai na estrada' : `${q.go.fromTerminal} (ônibus ${fmtTime(q.go.depart)})`]);
  if (q.arriveAt) rows.push(['📍', `Chega ${fmtTime(q.arriveAt)}`, cityById(q.input.cityId).name]);
  for (const p of q.plan) if (p.start) rows.push([p.spot.emoji, `${fmtTime(p.start)}–${fmtTime(p.start + tourMinutes(p.spot) * 60_000)}`, p.spot.name]);
  if (q.leaveAt) rows.push(['🚏', `Sai de lá ${fmtTime(q.leaveAt)}`, q.back?.mode === 'carro' ? 'volta de carro' : `ônibus das ${q.back ? fmtTime(q.back.depart) : ''}`]);
  if (q.homeAt) rows.push(['🛏️', `Em casa ~${fmtTime(q.homeAt)}`, q.backFit ? q.backFit.label : 'sem trabalho no dia seguinte']);
  return (
    <div className="card flat stack" style={{ gap: 10 }}>
      <b className="small"><Clock size={14} /> Seu dia</b>
      <div className="tour-timeline">
        {rows.map(([e, a, b], i) => <div key={i} className="tl-row"><span>{e}</span><div><b className="small">{a}</b><div className="tiny muted">{b}</div></div></div>)}
      </div>
      <div className="grid g4 collapse">
        <Stat label="No destino" value={hm(q.minutesThere)} />
        <Stat label="Total" value={brl(q.cost.total)} sub={`passagens ${brl(q.cost.transport)} • passeios ${brl(q.cost.spots)} • comida ${brl(q.cost.food)}`} />
        <Stat label="Por pessoa" value={brl(q.cost.perPerson)} sub={`${q.travelers} pessoa(s)`} />
        <Stat label="Cansaço" value={<span className={q.fatigue.tone}>{q.fatigue.label}</span>} sub={`⚡ −${q.energy} • ${q.fatigue.detail}`} />
      </div>
    </div>
  );
}

// =====================================================================
// Imperdíveis
// =====================================================================

type HFilter = 'todos' | 'epoca' | 'faltam' | 'perto';

export function Highlights({ onTours, onPlan, onDayTrip, onDocs }: { onTours: (cityId: string) => void; onPlan: (cityId: string, nights: number) => void; onDayTrip: (cityId: string) => void; onDocs: () => void }) {
  const g = useCalmGame();
  const [scope, setScope] = useState<HighlightScope>('brasil');
  const [filter, setFilter] = useState<HFilter>('todos');
  const prog = highlightsProgress(g);
  const list = HIGHLIGHTS.filter((h) => h.scope === scope).map((h) => highlightStatus(g, h)).filter((x) =>
    filter === 'todos' ? true : filter === 'epoca' ? x.inSeason : filter === 'faltam' ? !x.visited : scope === 'brasil' ? x.dayTrip || x.km < 700 : !x.doc || x.doc.ok,
  );
  const p = prog[scope];
  const [shown, more] = usePaged(list, 6, `${scope}|${filter}`);
  return (
    <div className="stack">
      <div className="tour-hero hl-hero">
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="upper tiny" style={{ opacity: 0.8 }}>Imperdíveis</div>
            <h3 style={{ margin: '2px 0 0', fontSize: 20 }}>{scope === 'brasil' ? 'O Brasil de cartão-postal' : 'Carimbos no passaporte'}</h3>
            <Tip as="div" className="tiny" style={{ opacity: 0.85 }}>{scope === 'brasil' ? 'Os pontos turísticos mais famosos do país, com a melhor época e quanto custa ir.' : 'Alguns dos lugares mais famosos do mundo, com documento, câmbio e custo.'}</Tip>
          </div>
          <SimTag>lugares reais • custos simulados</SimTag>
        </div>
        <div className="row between small mt"><span>{p.done}/{p.total} conhecidos</span>{p.done === p.total && <span className="chip tiny gold">🏆 Completo</span>}</div>
        <Bar value={p.done} max={p.total} tone="gold" thin />
      </div>
      <Seg<HighlightScope> value={scope} onChange={(v) => { setScope(v); setFilter('todos'); }} options={[{ id: 'brasil', label: <>🇧🇷 Brasil ({prog.brasil.done}/{prog.brasil.total})</> }, { id: 'mundo', label: <>🌍 Mundo ({prog.mundo.done}/{prog.mundo.total})</> }]} />
      <div className="filter-row">
        {([['todos', 'Todos'], ['epoca', '🗓️ Melhor época agora'], ['faltam', '📍 Falta conhecer'], ['perto', scope === 'brasil' ? '🚌 Mais perto' : '🛂 Documento ok']] as [HFilter, string][]).map(([k, l]) => (
          <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>
      <div className="stay-grid">
        {shown.map((x) => <HighlightCard key={x.h.id} st={x} onTours={onTours} onPlan={onPlan} onDayTrip={onDayTrip} onDocs={onDocs} />)}
      </div>
      {more}
      {list.length === 0 && <Empty>Nenhum imperdível com esse filtro.</Empty>}
      <Tip className="tiny dim">Visitar o passeio principal de um imperdível marca ele como conhecido e rende conquistas. Fora do Brasil, confira o documento (RG só vale na América do Sul) e o câmbio em Exterior.</Tip>
    </div>
  );
}

function HighlightCard({ st, onTours, onPlan, onDayTrip, onDocs }: { st: ReturnType<typeof highlightStatus>; onTours: (cityId: string) => void; onPlan: (cityId: string, nights: number) => void; onDayTrip: (cityId: string) => void; onDocs: () => void }) {
  const g = useCalmGame();
  const { h } = st;
  const sp = spotById(h.spotId)!;
  const city = cityById(h.cityId);
  const ct = countryOf(city.country);
  const [est, setEst] = useState<ReturnType<typeof highlightEstimate> | null>(null);
  return (
    <div className={`stay-card spot-card hl-card ${st.visited ? 'visited' : ''}`}>
      <div className="stay-cover" style={{ background: KIND_META[sp.kind].grad }}>
        <span className="stay-emoji big">{h.emoji}</span>
        <span className="stay-kind">{ct.flag} {h.region}</span>
        {st.inSeason && <span className="stay-rate">🗓️ Boa época</span>}
        {st.visited && <span className="stay-tag">✓ Conhecido</span>}
      </div>
      <div className="stay-body">
        <b>{h.name}</b>
        <span className="tiny muted">{city.name}{city.country !== 'Brasil' ? `, ${city.country}` : ` – ${city.state}`} • {st.km.toLocaleString('pt-BR')} km de casa</span>
        <span className="tiny">{h.why}</span>
        <div className="row wrap" style={{ gap: 4 }}>
          <span className="chip tiny">🗓️ {bestLabel(h)}</span>
          <span className="chip tiny">🛏️ {h.nights} noite(s)</span>
          {st.dayTrip && <span className="chip tiny good">🔁 Dá bate e volta</span>}
          {st.doc && <span className={`chip tiny ${st.doc.ok ? 'good' : 'bad'}`} title={st.doc.msg}>🛂 {st.doc.ok ? 'Documento ok' : ct.passportOnly ? 'Precisa de passaporte' : 'RG vencido'}</span>}
          {city.altitude && <span className="chip tiny warn">⛰️ {city.altitude.toLocaleString('pt-BR')} m</span>}
        </div>
        <div className="stay-price">
          <div>
            {est ? <><b className="gold">{brl(est.total)}</b><div className="tiny muted">{est.nights} noite(s) de {est.go === 'aviao' ? 'avião' : est.go === 'onibus' ? 'ônibus' : 'carro'}, hotel, comida e passeio (ida em ~30 dias)</div></>
              : <button className="btn sm ghost" onClick={() => setEst(highlightEstimate(g, h))}>💰 Quanto custa?</button>}
          </div>
          <div className="row wrap" style={{ gap: 6, justifyContent: 'flex-end' }}>
            <button className="btn sm" onClick={() => onTours(h.cityId)}><Camera size={14} /> Passeios</button>
            {st.dayTrip && <button className="btn sm" onClick={() => onDayTrip(h.cityId)}>🔁 Bate e volta</button>}
            {st.doc && !st.doc.ok ? <button className="btn sm primary" onClick={onDocs}>🛂 Documentos</button>
              : <button className="btn sm primary" onClick={() => onPlan(h.cityId, h.nights)}>Montar viagem</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

function bestLabel(h: Highlight) {
  if (h.best.length >= 12) return 'Ano todo';
  // agrupa meses seguidos (ex.: mai–set)
  const m = [...h.best].sort((a, b) => a - b);
  const runs: [number, number][] = [];
  for (const x of m) {
    const last = runs[runs.length - 1];
    if (last && x === last[1] + 1) last[1] = x;
    else runs.push([x, x]);
  }
  // junta dez–jan
  if (runs.length > 1 && runs[0][0] === 1 && runs[runs.length - 1][1] === 12) {
    const first = runs.shift()!;
    runs[runs.length - 1][1] = first[1];
  }
  return runs.map(([a, b]) => (a === b ? MONTHS_SHORT[a - 1] : `${MONTHS_SHORT[a - 1]}–${MONTHS_SHORT[b - 1]}`)).join(', ');
}
