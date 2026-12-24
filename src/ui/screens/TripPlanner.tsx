import { useMemo, useState } from 'react';
import { Tip } from '../tips';
import { AlertTriangle, Briefcase, CalendarRange, Check, Minus, Package, Plus, Save, Trash2, Wallet } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { CITIES, cityById, roadKm } from '../../data/cities';
import { clubById } from '../../data/clubs';
import { spotById, spotsIn } from '../../data/attractions';
import { DAY, HOUR, dayKey, fmtDate, fmtTime, fmtWeekdayDate, fromDayKey, startOfDay } from '../../engine/time';
import { brl } from '../../engine/util';
import type { PayMethod } from '../../engine/finance';
import {
  FOOD_STYLES, LOCAL_MODES, STAY_CHOICES, bookPlan, ensureTrips, estimatePlan, fixturesDuring, hasKitchen, listPackages, localAvailable, newDraft,
  removePlan, resizeLocal, savePlan, ticketUnit, travelersOf, tripEnd, type LocalMode, type PlanEstimate, type TripDraft, type TripPackage, type TripPlan,
  topSpots,
} from '../../engine/tripPlanner';
import { TripCrewBox } from '../components/TripCrewBox';
import { MundialCard } from './MundialPackage';
import { Empty, Modal, Notice, PayPicker, Seg, SimTag, Stat } from '../components/ui';
import type { RentPrefill } from './CarRental';
import '../planner.css';

type View = 'pacotes' | 'montar' | 'roteiros';
const GO_LABEL = { aviao: '✈️ Avião', onibus: '🚌 Ônibus', carro: '🚗 Carro' };
const PLAN_STATUS: Record<TripPlan['status'], { label: string; tone: string }> = {
  rascunho: { label: 'Rascunho', tone: '' }, reservado: { label: 'Reservado', tone: 'good' }, 'em-viagem': { label: 'Em viagem', tone: 'gold' },
  concluido: { label: 'Concluído', tone: '' }, cancelado: { label: 'Arquivado', tone: 'bad' },
};

export function TripPlanner({ onRent, onTours, initialCity }: { onRent: (p: RentPrefill) => void; onTours: (cityId: string) => void; initialCity?: { cityId: string; nights: number } }) {
  const g = useGame((s) => s.game)!;
  const plans = g.tripPlans ?? [];
  // aberto a partir dos Imperdíveis / Bate e volta: já monta o roteiro para a cidade
  const [view, setView] = useState<View>(initialCity ? 'montar' : 'pacotes');
  const [draft, setDraft] = useState<TripDraft | null>(() => (initialCity ? newDraft(g, initialCity.cityId, startOfDay(g.now) + 30 * DAY, initialCity.nights, { spots: topSpots(initialCity.cityId, 2).map((x) => x.id) }) : null));
  const [planId, setPlanId] = useState<string | undefined>();
  const open = (d: TripDraft, id?: string) => { setDraft(structuredClone(d)); setPlanId(id); setView('montar'); window.scrollTo({ top: 0 }); };
  const active = plans.filter((p) => p.status !== 'concluido' && p.status !== 'cancelado').length;
  return (
    <div className="stack">
      <div className="tour-hero planner-hero">
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="upper tiny" style={{ opacity: 0.8 }}>Planejar viagem</div>
            <h3 style={{ margin: '2px 0 0', fontSize: 20 }}>Quanto custa ficar uns dias?</h3>
            <Tip as="div" className="tiny" style={{ opacity: 0.85 }}>Passagem, hospedagem, metrô ou app, comida, passeios e jogo: tudo somado antes de você gastar.</Tip>
          </div>
          <SimTag>preços simulados</SimTag>
        </div>
      </div>
      <Seg<View>
        value={view}
        onChange={setView}
        options={[
          { id: 'pacotes', label: <><Package size={14} /> Pacotes</> },
          { id: 'montar', label: <><CalendarRange size={14} /> Montar roteiro</> },
          { id: 'roteiros', label: <>Meus roteiros{active ? ` (${active})` : ''}</> },
        ]}
      />
      {view === 'pacotes' && <Packages onCustomize={(d) => open(d)} />}
      {view === 'montar' && <Builder key={planId ?? draft?.cityId ?? 'novo'} initial={draft} planId={planId} onRent={onRent} onTours={onTours} onSaved={() => setView('roteiros')} />}
      {view === 'roteiros' && <MyPlans onOpen={open} onTours={onTours} />}
    </div>
  );
}

// ---------- Pacotes ----------

function Packages({ onCustomize }: { onCustomize: (d: TripDraft) => void }) {
  const g = useGame((s) => s.game)!;
  const day = startOfDay(g.now);
  // pacotes mudam por dia (não a cada minuto do relógio)
  const list = useMemo(() => listPackages(g), [day, g.bookings.length, g.stays.length, g.location.cityId]);
  const [pick, setPick] = useState<TripPackage | null>(null);
  const games = list.filter((p) => p.fixture);
  const tour = list.filter((p) => !p.fixture);
  return (
    <div className="stack">
      <MundialCard />
      {games.length > 0 && <div className="upper tiny muted">Jogos do seu time</div>}
      <div className="stay-grid">{games.map((p) => <PackageCard key={p.key} p={p} onOpen={() => setPick(p)} onCustomize={() => onCustomize(p.draft)} />)}</div>
      <div className="upper tiny muted">Turismo da semana</div>
      <div className="stay-grid">{tour.map((p) => <PackageCard key={p.key} p={p} onOpen={() => setPick(p)} onCustomize={() => onCustomize(p.draft)} />)}</div>
      {list.length === 0 && <Empty>Nenhum pacote disponível agora. Monte seu roteiro.</Empty>}
      <Tip className="tiny dim">Pacotes de agências fictícias: passagem, hospedagem, passeios e ingresso (quando a venda já abriu) com desconto. Comida e locomoção na cidade ficam por sua conta e aparecem no custo total estimado.</Tip>
      {pick && <PackageModal p={pick} onClose={() => setPick(null)} onCustomize={() => { onCustomize(pick.draft); setPick(null); }} />}
    </div>
  );
}

function PackageCard({ p, onOpen, onCustomize }: { p: TripPackage; onOpen: () => void; onCustomize: () => void }) {
  const d = p.draft;
  const f = p.fixture;
  const city = cityById(d.cityId);
  return (
    <div className="pkg-card">
      <div className="pkg-top">
        <span className="pkg-emoji">{p.tpl.emoji}</span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="bold ellipsis">{p.tpl.name}</div>
          <div className="tiny muted ellipsis">{p.tpl.agency}</div>
        </div>
        <span className="chip tiny good">-{Math.round(p.tpl.discount * 100)}%</span>
      </div>
      <div className="pkg-city">{city.name} <span className="muted small">• {city.state}</span></div>
      {f && <div className="small">⚽ {clubById(f.home).short} x {clubById(f.away).short} • {fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)}</div>}
      <div className="tiny muted">{fmtWeekdayDate(d.start)} → {fmtWeekdayDate(tripEnd(d))} • {d.nights ? `${d.nights} noite(s)` : 'bate-volta'}</div>
      <div className="row wrap" style={{ gap: 4 }}>
        <span className="chip tiny">{GO_LABEL[d.go]}</span>
        {d.nights > 0 && <span className="chip tiny">{STAY_CHOICES.find((x) => x.id === d.stay)!.emoji} {STAY_CHOICES.find((x) => x.id === d.stay)!.label}</span>}
        {d.spots.length > 0 && <span className="chip tiny">📸 {d.spots.length} passeio(s)</span>}
        {f && <span className="chip tiny gold">🎟️ ingresso</span>}
      </div>
      <div className="pkg-price">
        <div>
          <s className="tiny dim">{brl(p.est.bookable)}</s>
          <div className="bold" style={{ fontSize: 20 }}>{brl(p.price)}</div>
          <div className="tiny muted">total estimado com comida e locomoção: {brl(p.est.total - p.saving)}</div>
        </div>
      </div>
      <div className="row" style={{ gap: 6 }}>
        <button className="btn sm primary grow" onClick={onOpen}>Ver pacote</button>
        <button className="btn sm" onClick={onCustomize}>Personalizar</button>
      </div>
    </div>
  );
}

export function PackageModal({ p, onClose, onCustomize }: { p: TripPackage; onClose: () => void; onCustomize: () => void }) {
  const run = useGame((s) => s.run);
  const g = useGame((s) => s.game)!;
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const est = useMemo(() => estimatePlan(g, p.draft), [g, p.draft]);
  return (
    <Modal title={`${p.tpl.emoji} ${p.tpl.name} — ${cityById(p.draft.cityId).name}`} onClose={onClose} wide>
      <div className="stack">
        <div className="small muted">{p.tpl.desc}</div>
        <Breakdown est={est} discount={p.saving} />
        <PayPicker value={pay} onChange={setPay} amount={p.price} />
        <div className="row" style={{ gap: 8 }}>
          <button className="btn primary grow" disabled={est.blockers.length > 0} onClick={() => { if (run((s) => bookPlan(s, p.draft, pay, { pkg: p.tpl }))) onClose(); }}>
            Comprar pacote • {brl(p.price)}
          </button>
          <button className="btn" onClick={onCustomize}>Personalizar</button>
        </div>
      </div>
    </Modal>
  );
}

// ---------- Montar roteiro ----------

const touristCities = () => CITIES.filter((c) => spotsIn(c.id).length > 0);

function Builder({ initial, planId, onRent, onTours, onSaved }: { initial: TripDraft | null; planId?: string; onRent: (p: RentPrefill) => void; onTours: (cityId: string) => void; onSaved: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const from = g.location.transit ? g.character.homeCityId : g.location.cityId;
  const [d, setD] = useState<TripDraft>(() => initial ?? newDraft(g, touristCities().find((c) => c.id !== from && c.id === 'rio')?.id ?? touristCities().find((c) => c.id !== from)!.id, startOfDay(g.now) + 14 * DAY, 3));
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const [allMode, setAllMode] = useState<LocalMode | ''>('');
  const set = (patch: Partial<TripDraft>) => setD((x) => {
    const n = { ...x, ...patch };
    if (patch.nights !== undefined) n.local = resizeLocal(n);
    if (patch.cityId || patch.start !== undefined || patch.nights !== undefined) {
      const fx = fixturesDuring(g, n.cityId, n.start, tripEnd(n)).map((f) => f.id);
      n.fixtureIds = patch.cityId ? fx : n.fixtureIds.filter((id) => fx.includes(id));
      if (patch.cityId) n.spots = [];
    }
    return n;
  });
  const est = useMemo(() => estimatePlan(g, d), [g, d]);
  const city = cityById(d.cityId);
  const allFx = fixturesDuring(g, d.cityId, d.start, tripEnd(d));
  const spots = spotsIn(d.cityId);
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const km = roadKm(d.fromCityId, d.cityId);

  return (
    <div className="stack">
      <div className="card stack">
        <div className="grid g2 collapse">
          <div className="field">
            <label>Destino</label>
            <select className="input" value={d.cityId} onChange={(e) => set({ cityId: e.target.value })}>
              {CITIES.filter((c) => c.id !== from).map((c) => <option key={c.id} value={c.id}>{c.name} – {c.state}</option>)}
            </select>
            <span className="tiny dim">Saindo de {cityById(d.fromCityId).name} • {km.toLocaleString('pt-BR')} km de estrada</span>
          </div>
          <div className="field">
            <label>Ida</label>
            <input className="input" type="date" value={dayKey(d.start)} min={dayKey(g.now)} onChange={(e) => e.target.value && set({ start: fromDayKey(e.target.value) })} />
            <span className="tiny dim">Volta em {fmtWeekdayDate(tripEnd(d))}</span>
          </div>
        </div>
        <div className="row between wrap">
          <div className="field">
            <label>Noites</label>
            <div className="row" style={{ gap: 6 }}>
              <button className="icon-btn" aria-label="Menos uma noite" onClick={() => set({ nights: Math.max(0, d.nights - 1) })}><Minus size={15} /></button>
              <b style={{ minWidth: 84, textAlign: 'center' }}>{d.nights ? `${d.nights} noite(s)` : 'Bate-volta'}</b>
              <button className="icon-btn" aria-label="Mais uma noite" onClick={() => set({ nights: Math.min(21, d.nights + 1) })}><Plus size={15} /></button>
            </div>
          </div>
          <div className="field">
            <label>Como ir</label>
            <Seg value={d.go} onChange={(go) => set({ go, local: d.local.map((m) => (m === 'proprio' && go !== 'carro' ? 'app' : m)) })} options={(['aviao', 'onibus', 'carro'] as const).map((id) => ({ id, label: GO_LABEL[id] }))} />
          </div>
        </div>
        <div className="field">
          <label>Quem vai junto ({travelersOf(d)} pessoa{travelersOf(d) > 1 ? 's' : ''})</label>
          <TripCrewBox ctx={{ start: d.start, end: d.start + d.nights * DAY, cityId: d.cityId, perHead: Math.round(est.total / travelersOf(d)), split: false }} value={d.companions} onChange={(companions) => set({ companions })} max={11} />
        </div>
      </div>

      {d.nights > 0 && (
        <div className="card stack">
          <div className="upper tiny muted">Onde ficar</div>
          <div className="opt-grid">
            {STAY_CHOICES.map((o) => (
              <button key={o.id} className={`opt ${d.stay === o.id ? 'on' : ''}`} onClick={() => set({ stay: o.id })}>
                <span className="opt-emoji">{o.emoji}</span><b className="small">{o.label}</b><span className="tiny muted">{o.desc}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="card stack">
        <div className="upper tiny muted">Comida</div>
        <div className="opt-grid">
          {FOOD_STYLES.map((o) => (
            <button key={o.id} className={`opt ${d.food === o.id ? 'on' : ''}`} onClick={() => set({ food: o.id })}>
              <span className="opt-emoji">{o.emoji}</span><b className="small">{o.label}</b><span className="tiny muted">{o.desc}</span>
            </button>
          ))}
        </div>
        {d.food === 'cozinhar' && !hasKitchen(d.stay) && d.nights > 0 && <Notice tone="warn">Esse tipo de hospedagem não tem cozinha. Escolha apartamento, casa ou casa de amigo.</Notice>}
      </div>

      <div className="card stack">
        <div className="row between wrap">
          <div className="upper tiny muted">Locomoção em {city.name}</div>
          <div className="row" style={{ gap: 6 }}>
            <span className="tiny muted">Trajetos por dia</span>
            <button className="icon-btn" aria-label="Menos trajetos" onClick={() => set({ rides: Math.max(1, d.rides - 1) })}><Minus size={14} /></button>
            <b>{d.rides}</b>
            <button className="icon-btn" aria-label="Mais trajetos" onClick={() => set({ rides: Math.min(8, d.rides + 1) })}><Plus size={14} /></button>
          </div>
        </div>
        <div className="row wrap" style={{ gap: 6 }}>
          <span className="tiny muted">Todos os dias:</span>
          {LOCAL_MODES.map((m) => {
            const off = localAvailable(g, d, m.id);
            return <button key={m.id} className={`chip ${allMode === m.id ? 'on' : ''}`} disabled={!!off} title={off ?? m.desc} style={off ? { opacity: 0.4 } : undefined} onClick={() => { setAllMode(m.id); set({ local: d.local.map(() => m.id) }); }}>{m.emoji} {m.label}</button>;
          })}
        </div>
        <div className="day-modes">
          {est.perDay.map((day, i) => (
            <div key={day.t} className="day-mode">
              <div className="tiny bold">{day.label}</div>
              <div className="tiny muted">{fmtWeekdayDate(day.t)}</div>
              <select className="input" value={d.local[i]} onChange={(e) => { setAllMode(''); set({ local: d.local.map((m, k) => (k === i ? (e.target.value as LocalMode) : m)) }); }}>
                {LOCAL_MODES.map((m) => <option key={m.id} value={m.id} disabled={!!localAvailable(g, d, m.id)}>{m.emoji} {m.label}</option>)}
              </select>
              <div className="tiny">{brl(day.local)}</div>
            </div>
          ))}
        </div>
        {d.local.includes('aluguel') && (
          <button className="btn sm" onClick={() => onRent({ cityId: d.cityId, pickupAt: est.out ? est.out.arrive + HOUR : d.start + 12 * HOUR, returnAt: est.back ? est.back.depart - 2 * HOUR : tripEnd(d) + 10 * HOUR })}>
            🔑 Reservar o carro na locadora
          </button>
        )}
        <Tip as="span" className="tiny dim">Metrô e ônibus cobram por pessoa; app e táxi por carro (até 4 pessoas). A pé é de graça, mas cansa. Durante a viagem, a locomoção de cada dia é cobrada automaticamente.</Tip>
      </div>

      {allFx.length > 0 && (
        <div className="card stack">
          <div className="upper tiny muted">Jogos do seu time no período</div>
          {allFx.map((f) => (
            <label key={f.id} className="row check-row">
              <input type="checkbox" checked={d.fixtureIds.includes(f.id)} onChange={() => set({ fixtureIds: toggle(d.fixtureIds, f.id) })} />
              <span className="grow small">⚽ {clubById(f.home).short} x {clubById(f.away).short} • {fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)}</span>
              <span className="small">{brl(ticketUnit(g, f) * travelersOf(d))}</span>
            </label>
          ))}
        </div>
      )}

      {spots.length > 0 && (
        <div className="card stack">
          <div className="row between">
            <div className="upper tiny muted">Passeios ({d.spots.length})</div>
            <button className="btn sm" onClick={() => onTours(d.cityId)}>Ver detalhes</button>
          </div>
          <div className="spot-picks">
            {spots.map((sp) => (
              <button key={sp.id} className={`chip ${d.spots.includes(sp.id) ? 'on' : ''}`} onClick={() => set({ spots: toggle(d.spots, sp.id) })}>
                {sp.emoji} {sp.name} • {sp.price ? brl(sp.price) : 'grátis'}
              </button>
            ))}
          </div>
        </div>
      )}

      <Breakdown est={est} />

      <div className="card stack">
        <PayPicker value={pay} onChange={setPay} amount={est.lines.filter((l) => ['ida', 'volta', 'hospedagem'].includes(l.id)).reduce((a, l) => a + l.amount, 0)} />
        <div className="row" style={{ gap: 8 }}>
          <button className="btn" onClick={() => { if (run((s) => {
            if (planId) {
              const p = ensureTrips(s).find((x) => x.id === planId);
              if (p && p.status === 'rascunho') { p.draft = structuredClone(d); p.estimate = estimatePlan(s, d).total; return { ok: true, msg: 'Roteiro atualizado.' }; }
            }
            return savePlan(s, d);
          })) onSaved(); }}><Save size={15} /> Salvar</button>
          <button className="btn primary grow" disabled={est.blockers.length > 0} onClick={() => { if (run((s) => bookPlan(s, d, pay, { planId }))) onSaved(); }}>
            <Check size={15} /> Reservar tudo
          </button>
        </div>
        <Tip as="span" className="tiny dim">“Reservar tudo” compra ida, volta e hospedagem, o ingresso (se a venda já abriu) e agenda os passeios nos horários livres.</Tip>
      </div>
    </div>
  );
}

// ---------- Resumo de custos ----------

const LINE_ICON: Record<string, string> = { ida: '🛫', volta: '🛬', translado: '🚕', hospedagem: '🛏️', locomocao: '🚇', aluguel: '🔑', comida: '🍽️', passeios: '📸', jogos: '🎟️', imprevistos: '🧯' };

function Breakdown({ est, discount = 0 }: { est: PlanEstimate; discount?: number }) {
  const total = est.total - discount;
  const max = Math.max(1, ...est.perDay.map((x) => x.total));
  const left = est.money.balance - total;
  return (
    <div className="card stack plan-sum">
      <div className="grid g3">
        <Stat label="Total estimado" value={brl(total)} sub={`${est.days} dia(s)`} />
        <Stat label="Por pessoa" value={brl(Math.round(total / est.travelers))} sub={`${est.travelers} pessoa(s)`} />
        <Stat label="Por dia" value={brl(Math.round(total / est.days))} sub="média" />
      </div>
      {est.blockers.map((b) => <Notice key={b} tone="bad" icon={<AlertTriangle size={16} />}>{b}</Notice>)}
      <div className="plan-lines">
        {est.lines.map((l) => (
          <div key={l.id} className="plan-line">
            <span className="pl-ic">{LINE_ICON[l.id]}</span>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="small bold">{l.label}</div>
              <div className="tiny muted ellipsis">{l.detail}</div>
            </div>
            <b className="small">{l.amount ? brl(l.amount) : 'grátis'}</b>
          </div>
        ))}
        {discount > 0 && <div className="plan-line good"><span className="pl-ic">🏷️</span><div className="grow small bold">Desconto do pacote</div><b className="small">-{brl(discount)}</b></div>}
      </div>
      {est.out && est.back && (
        <div className="tiny muted">
          Ida {fmtDate(est.out.depart)} {fmtTime(est.out.depart)} → chega {fmtTime(est.out.arrive)} • Volta {fmtDate(est.back.depart)} {fmtTime(est.back.depart)} → chega {fmtTime(est.back.arrive)}
        </div>
      )}
      <div className="upper tiny muted">Dia a dia</div>
      <div className="day-bars">
        {est.perDay.map((x) => (
          <div key={x.t} className="day-bar" title={`${x.label}: ${brl(x.total)}`}>
            <div className="db-col"><i style={{ height: `${Math.max(6, (x.total / max) * 100)}%` }} /></div>
            <span className="tiny">{fmtWeekdayDate(x.t).split(',')[0]}</span>
            <span className="tiny muted">{brl(x.total)}</span>
            <span className="tiny">{LOCAL_MODES.find((m) => m.id === x.mode)!.emoji}{x.spots.length ? ' 📸' : ''}{x.fixtures.length ? ' ⚽' : ''}</span>
          </div>
        ))}
      </div>
      <Tip as="span" className="tiny dim">Barras: locomoção, comida, passeios e ingressos de cada dia (passagem e hotel à parte).</Tip>
      <Notice tone={left >= 0 ? 'good' : est.money.ok ? 'warn' : 'bad'} icon={<Wallet size={16} />}>
        Saldo {brl(est.money.balance)} • limite do cartão {brl(est.money.card)}.{' '}
        {left >= 0 ? `Sobram ${brl(left)} depois da viagem.` : est.money.ok ? `Falta ${brl(-left)} no saldo: o resto vai no cartão.` : 'Não dá para pagar essa viagem agora.'}
      </Notice>
      {est.workDays.length > 0 && <Notice tone="warn" icon={<Briefcase size={16} />}>Trabalho em {est.workDays.map((t) => fmtWeekdayDate(t)).join(', ')}. Peça folga ou férias em Trabalho, senão conta falta.</Notice>}
      {est.warnings.filter((w) => !w.includes('dia(s) de expediente')).map((w) => <Notice key={w} tone="warn">{w}</Notice>)}
    </div>
  );
}

// ---------- Meus roteiros ----------

function MyPlans({ onOpen, onTours }: { onOpen: (d: TripDraft, id?: string) => void; onTours: (cityId: string) => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const plans = g.tripPlans ?? [];
  if (!plans.length) return <Empty>Nenhum roteiro ainda. Monte um ou escolha um pacote.</Empty>;
  return (
    <div className="stack">
      {plans.map((p) => {
        const st = PLAN_STATUS[p.status];
        const d = p.draft;
        return (
          <div key={p.id} className="card stack plan-item">
            <div className="row between">
              <div style={{ minWidth: 0 }}>
                <div className="bold ellipsis">{p.name}</div>
                <div className="tiny muted">{fmtWeekdayDate(d.start)} → {fmtWeekdayDate(tripEnd(d))} • {travelersOf(d)} pessoa(s) • {GO_LABEL[d.go]}</div>
              </div>
              <span className={`chip tiny ${st.tone}`}>{st.label}</span>
            </div>
            <div className="row wrap small" style={{ gap: 12 }}>
              <span>Estimado <b>{brl(p.estimate)}</b></span>
              {p.localSpent > 0 && <span>Locomoção paga <b>{brl(p.localSpent)}</b></span>}
              {p.spent !== undefined && <span className={p.spent <= p.estimate ? 'good' : 'warn'}>Gasto real <b>{brl(p.spent)}</b></span>}
              {p.discount ? <span className="good">Desconto {brl(p.discount)}</span> : null}
            </div>
            {d.spots.length > 0 && <div className="tiny muted ellipsis">📸 {d.spots.map((id) => spotById(id)?.name).filter(Boolean).join(' • ')}</div>}
            <div className="row" style={{ gap: 6 }}>
              {p.status === 'rascunho' && <button className="btn sm primary" onClick={() => onOpen(d, p.id)}>Abrir e reservar</button>}
              {p.status !== 'rascunho' && <button className="btn sm" onClick={() => onOpen({ ...d, start: Math.max(d.start, startOfDay(g.now) + DAY) }, undefined)}>Repetir roteiro</button>}
              {(p.status === 'reservado' || p.status === 'em-viagem') && <button className="btn sm" onClick={() => onTours(d.cityId)}>Passeios</button>}
              <button className="icon-btn" aria-label="Remover roteiro" onClick={() => run((s) => removePlan(s, p.id))}><Trash2 size={15} /></button>
            </div>
          </div>
        );
      })}
      <Tip className="tiny dim">Na viagem, a locomoção escolhida para cada dia é cobrada à meia-noite e mexe com energia e estresse. No fim, o jogo compara o estimado com o gasto real.</Tip>
    </div>
  );
}
