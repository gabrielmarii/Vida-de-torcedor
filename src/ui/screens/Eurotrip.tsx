import { useCalmGame } from '../../store/calmGame';
import { Tip } from '../tips';
import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, Check, Minus, Plus, Save, Trash2 } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { cityById } from '../../data/cities';
import { clubById } from '../../data/clubs';
import { EURO_CITIES, EURO_PRESETS, MAX_NIGHTS, MAX_STOPS, euroCity } from '../../data/euroTrip';
import { countryOf } from '../../data/international';
import { DAY, dayKey, fmtDate, fmtTime, fmtWeekdayDate, fromDayKey } from '../../engine/time';
import { brl } from '../../engine/util';
import type { PayMethod } from '../../engine/finance';
import { FOOD_STYLES, LOCAL_MODES, STAY_CHOICES, travelersOf, type LocalMode } from '../../engine/tripPlanner';
import { bookEuro, ensureEuro, estimateEuro, euroEnd, fitModes, newEuroDraft, removeEuro, saveEuro, type EuroDraft, type EuroMode, type EuroPlan } from '../../engine/eurotrip';
import { TripCrewBox } from '../components/TripCrewBox';
import { Empty, Notice, PayPicker, Seg, SimTag, Stat } from '../components/ui';
import '../planner.css';

type View = 'montar' | 'minhas';
const MODE_LABEL: Record<EuroMode, string> = { auto: '✨ Auto', aviao: '✈️ Avião', trem: '🚆 Trem', bus: '🚌 Ônibus' };
const STATUS: Record<EuroPlan['status'], { label: string; tone: string }> = {
  rascunho: { label: 'Rascunho', tone: '' }, reservado: { label: 'Reservada', tone: 'good' }, 'em-viagem': { label: 'Em viagem', tone: 'gold' }, concluido: { label: 'Concluída', tone: '' }, cancelado: { label: 'Arquivada', tone: 'bad' },
};

export function Eurotrip() {
  const g = useCalmGame();
  const [view, setView] = useState<View>('montar');
  const [draft, setDraft] = useState<EuroDraft | null>(null);
  const [planId, setPlanId] = useState<string | undefined>();
  const active = (g.euroTrips ?? []).filter((p) => p.status === 'reservado' || p.status === 'em-viagem' || p.status === 'rascunho').length;
  const open = (p: EuroPlan) => { setDraft(structuredClone(p.draft)); setPlanId(p.status === 'rascunho' ? p.id : undefined); setView('montar'); window.scrollTo({ top: 0 }); };
  return (
    <div className="stack">
      <div className="tour-hero planner-hero">
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="upper tiny" style={{ opacity: 0.8 }}>Eurotrip 🌍</div>
            <h3 style={{ margin: '2px 0 0', fontSize: 20 }}>Várias cidades, uma só viagem</h3>
            <Tip as="div" className="tiny" style={{ opacity: 0.85 }}>Trem, FlixBus ou voo barato entre as capitais, hotel em cada parada, jogos e estádios, euro e libra, jet lag e folga no trabalho.</Tip>
          </div>
          <SimTag>preços simulados</SimTag>
        </div>
      </div>
      <Seg<View> value={view} onChange={setView} options={[{ id: 'montar', label: <>Montar Eurotrip</> }, { id: 'minhas', label: <>Minhas Eurotrips{active ? ` (${active})` : ''}</> }]} />
      {view === 'montar' && <Builder key={planId ?? 'novo'} initial={draft} planId={planId} onSaved={() => { setDraft(null); setPlanId(undefined); setView('minhas'); }} />}
      {view === 'minhas' && <MyEuro onOpen={open} />}
    </div>
  );
}

function Builder({ initial, planId, onSaved }: { initial: EuroDraft | null; planId?: string; onSaved: () => void }) {
  const g = useCalmGame();
  const run = useGame((s) => s.run);
  const [d, setD] = useState<EuroDraft>(() => initial ?? newEuroDraft(g, { stops: EURO_PRESETS[0].stops }));
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const [add, setAdd] = useState('');
  const set = (p: Partial<EuroDraft>) => setD((x) => { const n = { ...x, ...p }; n.modes = fitModes(n); return n; });
  const est = useMemo(() => estimateEuro(g, d), [g, d]);
  const n = travelersOf(d);
  const setStop = (i: number, nights: number) => set({ stops: d.stops.map((x, k) => (k === i ? { ...x, nights: Math.max(1, Math.min(MAX_NIGHTS, nights)) } : x)) });
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= d.stops.length) return;
    const stops = [...d.stops];
    [stops[i], stops[j]] = [stops[j], stops[i]];
    set({ stops, modes: stops.slice(1).map(() => 'auto') });
  };
  const drop = (i: number) => set({ stops: d.stops.filter((_, k) => k !== i), modes: d.stops.slice(1).filter((_, k) => k !== Math.max(0, i - 1)).map(() => 'auto'), matches: [] });
  const upfront = est.upfront;
  const left = est.money.balance - est.total;
  const free = EURO_CITIES.filter((c) => !d.stops.some((x) => x.cityId === c.id));
  return (
    <div className="stack">
      <div className="card stack">
        <div className="upper tiny muted">Roteiros prontos</div>
        <div className="opt-grid">
          {EURO_PRESETS.map((p) => (
            <button key={p.id} className="opt" onClick={() => set({ stops: p.stops.map((x) => ({ ...x })), modes: p.stops.slice(1).map(() => 'auto'), matches: [] })}>
              <span className="opt-emoji">{p.emoji}</span>
              <b className="small">{p.name}</b>
              <span className="tiny muted">{p.desc}</span>
              <span className="tiny">{p.stops.reduce((a, x) => a + x.nights, 0) + 1} dias</span>
            </button>
          ))}
        </div>
      </div>

      <div className="card stack">
        <div className="row between">
          <div className="upper tiny muted">Seu roteiro ({d.stops.length} cidade{d.stops.length === 1 ? '' : 's'})</div>
          <div className="field" style={{ margin: 0 }}>
            <input type="date" value={dayKey(d.start)} min={dayKey(g.now + DAY)} onChange={(e) => e.target.value && set({ start: fromDayKey(e.target.value), matches: [] })} aria-label="Dia da chegada" />
          </div>
        </div>
        <div className="tiny muted">{est.legs[0] ? `Saída de ${cityById(est.legs[0].draft.fromCityId).name} • chegada em ${fmtDate(est.start)} • volta em ${fmtDate(est.end)}` : ''}</div>
        {d.stops.map((st, i) => {
          const city = cityById(st.cityId);
          const info = euroCity(st.cityId);
          const leg = est.legs[i];
          const ida = leg?.est.out;
          return (
            <div key={`${st.cityId}-${i}`} className="stack" style={{ gap: 6 }}>
              {i > 0 && (
                <div className="card" style={{ background: 'rgba(255,255,255,.03)', padding: 8 }}>
                  <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <span className="tiny muted">{cityById(d.stops[i - 1].cityId).name} → {city.name}</span>
                    <Seg<EuroMode> value={d.modes[i - 1] ?? 'auto'} onChange={(m) => set({ modes: d.modes.map((x, k) => (k === i - 1 ? m : x)) })} options={(['auto', 'aviao', 'trem', 'bus'] as const).map((id) => ({ id, label: MODE_LABEL[id] }))} />
                  </div>
                  {ida && <div className="tiny" style={{ marginTop: 4 }}>{ida.mode === 'aviao' ? '✈️' : ida.category.startsWith('Trem') ? '🚆' : '🚌'} {ida.company} • {fmtTime(ida.depart)} → {fmtTime(ida.arrive)} • {ida.fromTerminal.split(' — ')[0]} → {ida.toTerminal.split(' — ')[0]}</div>}
                </div>
              )}
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                <span className="pl-ic">{i + 1}</span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="small bold">{city.name} <span className="tiny muted">{countryOf(city.country).flag} {city.country}</span></div>
                  <div className="tiny muted ellipsis">{info?.blurb} • {info ? `${info.tz}h à frente` : ''}</div>
                </div>
                <button className="icon-btn" aria-label="Menos uma noite" onClick={() => setStop(i, st.nights - 1)}><Minus size={14} /></button>
                <b className="small" style={{ minWidth: 54, textAlign: 'center' }}>{st.nights} noite{st.nights > 1 ? 's' : ''}</b>
                <button className="icon-btn" aria-label="Mais uma noite" onClick={() => setStop(i, st.nights + 1)}><Plus size={14} /></button>
                <button className="icon-btn" aria-label="Subir" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={14} /></button>
                <button className="icon-btn" aria-label="Descer" disabled={i === d.stops.length - 1} onClick={() => move(i, 1)}><ArrowDown size={14} /></button>
                <button className="icon-btn" aria-label="Tirar cidade" onClick={() => drop(i)}><Trash2 size={14} /></button>
              </div>
            </div>
          );
        })}
        {d.stops.length < MAX_STOPS && (
          <div className="row" style={{ gap: 8 }}>
            <select className="grow" value={add} onChange={(e) => setAdd(e.target.value)} aria-label="Adicionar cidade">
              <option value="">Adicionar cidade…</option>
              {free.map((c) => <option key={c.id} value={c.id}>{cityById(c.id).name} ({cityById(c.id).country})</option>)}
            </select>
            <button className="btn" disabled={!add} onClick={() => { set({ stops: [...d.stops, { cityId: add, nights: 2 }], modes: [...fitModes(d), 'auto'], matches: [] }); setAdd(''); }}><Plus size={15} /> Adicionar</button>
          </div>
        )}
      </div>

      <div className="card stack">
        <div className="upper tiny muted">Hospedagem, comida e passeios</div>
        <div className="field">
          <label>Hospedagem</label>
          <div className="opt-grid">
            {STAY_CHOICES.filter((x) => x.id !== 'amigos').map((x) => (
              <button key={x.id} className={`opt ${d.stay === x.id ? 'on' : ''}`} onClick={() => set({ stay: x.id })}><span className="opt-emoji">{x.emoji}</span><b className="small">{x.label}</b><span className="tiny muted">{x.desc}</span></button>
            ))}
          </div>
        </div>
        <div className="field">
          <label>Comida</label>
          <Seg value={d.food} onChange={(food) => set({ food })} options={FOOD_STYLES.map((f) => ({ id: f.id, label: `${f.emoji} ${f.label}` }))} />
        </div>
        <div className="field">
          <label>Locomoção na cidade</label>
          <Seg<LocalMode | 'auto'> value={d.local} onChange={(local) => set({ local })} options={[{ id: 'auto', label: '✨ Auto' }, ...(['metro', 'onibus', 'app', 'a-pe'] as const).map((id) => ({ id, label: `${LOCAL_MODES.find((m) => m.id === id)!.emoji} ${LOCAL_MODES.find((m) => m.id === id)!.label}` }))]} />
        </div>
        <div className="row between">
          <span className="small">Passeios por cidade (estádios e museus)</span>
          <div className="row" style={{ gap: 6 }}>
            <button className="icon-btn" aria-label="Menos passeios" onClick={() => set({ spots: Math.max(0, d.spots - 1) })}><Minus size={14} /></button>
            <b style={{ minWidth: 24, textAlign: 'center' }}>{d.spots}</b>
            <button className="icon-btn" aria-label="Mais passeios" onClick={() => set({ spots: Math.min(5, d.spots + 1) })}><Plus size={14} /></button>
          </div>
        </div>
        <label className="row check-row"><input type="checkbox" checked={d.leave} onChange={(e) => set({ leave: e.target.checked })} /><span className="grow small">💼 Pedir férias e folgas no trabalho ao reservar</span></label>
      </div>

      <div className="card stack">
        <div className="upper tiny muted">Quem vai junto ({n} pessoa{n > 1 ? 's' : ''})</div>
        <TripCrewBox ctx={{ start: est.start, end: est.end, cityId: d.stops[0]?.cityId ?? 'lisboa', perHead: Math.round(est.total / n), split: false }} value={d.companions} onChange={(companions) => set({ companions })} max={11} />
      </div>

      <div className="card stack">
        <div className="upper tiny muted">Jogos na Europa 🎟️</div>
        {est.matches.length === 0 && <div className="tiny muted">Nenhum jogo em casa dos clubes nas datas e cidades escolhidas (Madri, Barcelona, Paris, Londres, Manchester, Munique e Milão têm jogos de agosto a maio, nos dias inteiros da estadia). Mude as datas ou as noites.</div>}
        {est.matches.map((m) => (
          <label key={m.key} className="row check-row">
            <input type="checkbox" checked={d.matches.includes(m.key)} onChange={() => set({ matches: d.matches.includes(m.key) ? d.matches.filter((x) => x !== m.key) : [...d.matches, m.key] })} />
            <span className="grow small">⚽ {clubById(m.clubId).short} x {m.opponent} • {cityById(m.cityId).name} • {fmtWeekdayDate(m.t)} {fmtTime(m.t)}<span className="tiny muted"> • {m.comp} • {m.stadium}</span></span>
            <span className="small">{brl(m.unit * n)}</span>
          </label>
        ))}
        <Tip as="span" className="tiny dim">Os ingressos são comprados na reserva. Depois do apito, o estádio entra no seu passaporte e vira memória.</Tip>
      </div>

      <div className="card stack">
        <div className="upper tiny muted">Moeda, fuso e documentos</div>
        {est.fx.map((f) => (
          <div key={f.currency} className="row between small"><span>{f.info.flag} {f.info.currencyName} ({f.currency})</span><span>R$ 100 ≈ {f.info.symbol} {(100 * f.rate).toFixed(f.rate < 1 ? 1 : 0)} <span className={f.trend >= 0 ? 'good' : 'warn'}>{f.trend >= 0 ? '▲' : '▼'} {Math.abs(f.trend * 100).toFixed(1)}%</span></span></div>
        ))}
        <Tip as="div" className="tiny muted">Cartão no exterior paga IOF de 3,5%. Fuso: a Europa fica {est.tz}h à frente de Brasília — a chegada traz jet lag (energia e estresse). Passaporte é obrigatório (Viagens › Exterior).</Tip>
      </div>

      {est.blockers.map((b) => <Notice key={b} tone="bad" icon={<AlertTriangle size={16} />}>{b}</Notice>)}
      {est.warnings.map((w) => <Notice key={w} tone="warn" icon={<AlertTriangle size={16} />}>{w}</Notice>)}

      <div className="card stack plan-sum">
        <div className="grid g3">
          <Stat label="Total estimado" value={brl(est.total)} sub={`${est.days} dia(s)`} />
          <Stat label="Por pessoa" value={brl(est.perPerson)} sub={`${n} pessoa(s)`} />
          <Stat label="Sobra no saldo" value={brl(left)} sub={left < 0 ? 'falta dinheiro' : 'depois da viagem'} tone={left < 0 ? 'bad' : undefined} />
        </div>
        <div className="plan-lines">
          {est.lines.map((l) => (
            <div key={l.id} className="plan-line"><span className="pl-ic">{l.icon}</span><div className="grow" style={{ minWidth: 0 }}><div className="small bold">{l.label}</div><div className="tiny muted ellipsis">{l.detail}</div></div><b className="small">{l.amount ? brl(l.amount) : 'grátis'}</b></div>
          ))}
        </div>
        <div className="tiny muted">Por cidade: {est.legs.map((l) => `${cityById(l.stop.cityId).name} ${brl(l.est.total)}`).join(' • ')}</div>
      </div>

      <div className="card stack">
        <PayPicker value={pay} onChange={setPay} amount={upfront} />
        <div className="row" style={{ gap: 8 }}>
          <button className="btn" onClick={() => { if (run((s) => {
            if (planId) {
              const p = ensureEuro(s).find((x) => x.id === planId);
              if (p && p.status === 'rascunho') { p.draft = structuredClone(d); p.estimate = estimateEuro(s, d).total; return { ok: true, msg: 'Eurotrip atualizada.' }; }
            }
            return saveEuro(s, d);
          })) onSaved(); }}><Save size={15} /> Salvar</button>
          <button className="btn primary grow" disabled={est.blockers.length > 0} onClick={() => { if (run((s) => bookEuro(s, d, pay, planId))) onSaved(); }}><Check size={15} /> Reservar Eurotrip</button>
        </div>
        <Tip as="span" className="tiny dim">“Reservar” compra voos, trens, ônibus, hotéis e ingressos de uma vez (a locomoção local é cobrada dia a dia na viagem) e pede folga no trabalho.</Tip>
      </div>
    </div>
  );
}

function MyEuro({ onOpen }: { onOpen: (p: EuroPlan) => void }) {
  const g = useCalmGame();
  const run = useGame((s) => s.run);
  const list = g.euroTrips ?? [];
  if (!list.length) return <Empty>Nenhuma Eurotrip ainda. Monte o roteiro e reserve!</Empty>;
  return (
    <div className="stack">
      {list.map((p) => {
        const st = STATUS[p.status];
        const seen = p.tickets.filter((t) => t.status === 'visto').length;
        return (
          <div key={p.id} className="card stack">
            <div className="row between">
              <b>{p.name}</b>
              <span className={`pill ${st.tone}`}>{st.label}</span>
            </div>
            <div className="tiny muted">{fmtDate(p.draft.start)} a {fmtDate(euroEnd(p.draft))} • {p.draft.stops.map((x) => `${cityById(x.cityId).name} (${x.nights})`).join(' → ')}</div>
            <div className="small">{p.spent != null ? `Gasto real ${brl(p.spent)} (estimado ${brl(p.estimate)})` : `Estimado ${brl(p.estimate)}`}{p.tickets.length ? ` • ${p.tickets.length} jogo(s)${seen ? `, ${seen} visto(s)` : ''}` : ''}</div>
            {p.tickets.map((t) => <div key={t.key} className="tiny muted">🎟️ {t.club} x {t.opponent} • {fmtWeekdayDate(t.t)} • {t.status}</div>)}
            <div className="row" style={{ gap: 8 }}>
              <button className="btn sm" onClick={() => onOpen(p)}>{p.status === 'rascunho' ? 'Editar' : 'Ver roteiro'}</button>
              {p.status !== 'concluido' && p.status !== 'cancelado' && <button className="btn sm" onClick={() => run((s) => removeEuro(s, p.id))}><Trash2 size={14} /> {p.status === 'rascunho' ? 'Remover' : 'Arquivar'}</button>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
