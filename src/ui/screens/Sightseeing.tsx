import { useMemo, useState } from 'react';
import { BookOpen, CalendarClock, Camera, MapPin, Trash2 } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { CITIES, cityById } from '../../data/cities';
import { clubById } from '../../data/clubs';
import { ACHIEVEMENTS } from '../../data/progression';
import { KIND_META, isFood, spotById, spotsIn, type Spot } from '../../data/attractions';
import { DAY, HOUR, MIN, fmtDuration, fmtTime, fmtWeekdayDate, startOfDay } from '../../engine/time';
import { brl } from '../../engine/util';
import {
  cancelVisit, cityProgress, energyCost, fitsHours, freeSlots, hoursLabel, isOpenAt, rideCost, scheduleVisit, scheduledVisits,
  slotsFor, tourCost, tourMinutes, tourismStats, tripWindows, visitNow, visitsOf, type TripWindow,
} from '../../engine/tourism';
import { Bar, Empty, Modal, Notice, SimTag, Stat } from '../components/ui';

type Filter = 'todos' | 'pontos' | 'comida';

const TOURISM_ACH = ['primeiro-passeio', 'turista-3', 'turista-8', 'cidade-completa', 'gastronomo', 'lembrancas-10', 'passeios-25'];

export function Sightseeing({ initialCity }: { initialCity?: string }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const home = g.character.homeCityId;
  const windows = useMemo(() => tripWindows(g), [g]);
  const firstCity = initialCity ?? windows[0]?.cityId ?? (g.location.cityId !== home ? g.location.cityId : CITIES.find((c) => c.id !== home && spotsIn(c.id).length)!.id);
  const [cityId, setCityId] = useState(firstCity);
  const [filter, setFilter] = useState<Filter>('todos');
  const [pick, setPick] = useState<Spot | null>(null);
  const [passport, setPassport] = useState(false);
  const stats = tourismStats(g);
  const here = !g.location.transit && g.location.cityId === cityId;
  const win = windows.find((w) => w.cityId === cityId);
  const list = spotsIn(cityId).filter((sp) => filter === 'todos' || (filter === 'comida' ? isFood(sp) : !isFood(sp)));
  const prog = cityProgress(g, cityId);
  const planned = scheduledVisits(g);
  const otherCities = CITIES.filter((c) => spotsIn(c.id).length && !windows.some((w) => w.cityId === c.id));

  return (
    <div className="stack">
      <div className="tour-hero">
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="upper tiny" style={{ opacity: 0.8 }}>Passaporte de turista</div>
            <h3 style={{ margin: '2px 0 0', fontSize: 20 }}>Viagem de jogo também é passeio</h3>
            <div className="tiny" style={{ opacity: 0.85 }}>Conheça a cidade nas horas livres entre a chegada, o hotel, o jogo e a volta.</div>
          </div>
          <SimTag>lugares reais • horários e preços simulados</SimTag>
        </div>
        <div className="grid g3 mt tour-stats">
          <Stat label="Cidades" value={stats.cities.length} />
          <Stat label="Passeios" value={stats.visits} sub={`${stats.spots}/${stats.totalSpots} lugares`} />
          <Stat label="Lembranças" value={stats.souvenirs} />
        </div>
        <button className="btn sm mt" onClick={() => setPassport(true)}><BookOpen size={14} /> Ver coleção de turista</button>
      </div>

      {planned.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <div className="upper tiny muted">Passeios agendados</div>
          {planned.map((c) => {
            const sp = spotById(String(c.payload?.spotId));
            return (
              <div key={c.id} className="tour-planned" style={{ ['--g' as string]: sp ? KIND_META[sp.kind].grad : undefined }}>
                <span className="stay-emoji">{sp?.emoji ?? '📸'}</span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="bold small ellipsis">{sp?.name ?? c.title}</div>
                  <div className="tiny muted">{fmtWeekdayDate(c.start)} • {fmtTime(c.start)}–{fmtTime(c.end)} • {cityById(c.cityId).name}</div>
                </div>
                <button className="icon-btn" aria-label="Cancelar passeio" onClick={() => run((s) => cancelVisit(s, c.id))}><Trash2 size={15} /></button>
              </div>
            );
          })}
        </div>
      )}

      <div className="filter-row">
        {windows.map((w) => (
          <button key={w.cityId + w.from} className={`chip ${cityId === w.cityId ? 'on' : ''}`} onClick={() => setCityId(w.cityId)}>
            {w.current ? '📍 Agora' : `✈️ ${fmtWeekdayDate(w.from).split(',')[0]}`}: {cityById(w.cityId).name}
          </button>
        ))}
        <span className="filter-sep" />
        <select className="chip" value={windows.some((w) => w.cityId === cityId) ? '' : cityId} onChange={(e) => e.target.value && setCityId(e.target.value)} aria-label="Outra cidade">
          <option value="">{windows.length ? 'Outra cidade…' : 'Escolha a cidade…'}</option>
          {otherCities.map((c) => <option key={c.id} value={c.id}>{c.name} – {c.state}</option>)}
        </select>
      </div>

      {win ? <WindowCard w={win} /> : (
        <Notice icon={<MapPin size={16} />}>
          {cityId === home ? 'Esta é a sua cidade. ' : ''}Você não tem viagem marcada para {cityById(cityId).name}. Dá para conhecer os passeios e planejar; para agendar, compre a passagem em <b>Passagens</b>.
        </Notice>
      )}

      <div className="row between small">
        <span><b>{cityById(cityId).name}</b> <span className="muted">• {prog.done}/{prog.total} conhecidos</span></span>
        {prog.done === prog.total && <span className="chip tiny gold">🏙️ Cidade completa</span>}
      </div>
      <Bar value={prog.done} max={prog.total} tone="gold" thin />

      <div className="filter-row">
        {(['todos', 'pontos', 'comida'] as const).map((k) => (
          <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{k === 'todos' ? 'Tudo' : k === 'pontos' ? '📸 Pontos turísticos' : '🍽️ Comida e bares'}</button>
        ))}
      </div>

      <div className="stay-grid">
        {list.map((sp) => <SpotCard key={sp.id} sp={sp} here={here} onSchedule={() => setPick(sp)} onGo={() => run((s) => visitNow(s, sp.id))} />)}
      </div>
      {list.length === 0 && <Empty>Nada nesta categoria por aqui.</Empty>}
      <p className="tiny dim">Cada passeio custa dinheiro, tempo e energia, e rende felicidade, menos estresse, XP, fotos para postar na Fotorcida e, na primeira visita, uma lembrança para a coleção. Quem viajou com você vai junto. Os lugares existem de verdade; horários, preços e tempos de deslocamento são simulados.</p>

      {pick && <ScheduleModal sp={pick} win={win} onClose={() => setPick(null)} />}
      {passport && <PassportModal onClose={() => setPassport(false)} />}
    </div>
  );
}

function WindowCard({ w }: { w: TripWindow }) {
  const g = useGame((s) => s.game)!;
  const slots = freeSlots(g, w);
  const rows: [string, string, string][] = [];
  if (w.arrive) rows.push(['🛬', 'Chegada', `${fmtWeekdayDate(w.from)} ${fmtTime(w.from)}`]);
  else if (w.current) rows.push(['📍', 'Você está aqui', 'agora']);
  if (w.stay) rows.push(['🏨', w.stay.name.split(' — ')[0], `check-in ${fmtWeekdayDate(w.stay.checkIn)} 14h • saída ${fmtWeekdayDate(w.stay.checkOut)} 11h`]);
  if (w.fixture) {
    const t = g.tickets.some((x) => x.fixtureId === w.fixture!.id && x.status === 'valido');
    rows.push(['⚽', `${clubById(w.fixture.home).short} x ${clubById(w.fixture.away).short}${t ? ' 🎟️' : ''}`, `${fmtWeekdayDate(w.fixture.kickoff)} ${fmtTime(w.fixture.kickoff)} • chegar 1h30 antes`]);
  }
  if (w.leave) rows.push(['🛫', 'Saída para a volta', `${fmtWeekdayDate(w.to)} ${fmtTime(w.to)} (já com o tempo até o terminal)`]);
  else rows.push(['❔', 'Volta não comprada', 'considerando 2 dias na cidade']);
  const total = slots.reduce((a, [x, y]) => a + (y - x), 0) / HOUR;
  return (
    <div className="card flat tour-window">
      <div className="row between"><b className="small"><CalendarClock size={14} /> Sua viagem a {cityById(w.cityId).name}</b><span className="chip tiny good">{Math.round(total)}h livres</span></div>
      <div className="tour-timeline">
        {rows.map(([e, a, b]) => <div key={a} className="tl-row"><span>{e}</span><div><b className="small">{a}</b><div className="tiny muted">{b}</div></div></div>)}
      </div>
      <div className="upper tiny muted">Horários livres (8h–23h)</div>
      <div className="row wrap" style={{ gap: 6 }}>
        {slots.length === 0 && <span className="tiny muted">Sem folga nessa viagem: a agenda está cheia.</span>}
        {slots.slice(0, 8).map(([a, b]) => <span key={a} className="chip tiny">{fmtWeekdayDate(a).split(',')[0]} {fmtTime(a)}–{fmtTime(b)}</span>)}
      </div>
    </div>
  );
}

function SpotCard({ sp, here, onSchedule, onGo }: { sp: Spot; here: boolean; onSchedule: () => void; onGo: () => void }) {
  const g = useGame((s) => s.game)!;
  const visits = visitsOf(g, sp.id);
  const meta = KIND_META[sp.kind];
  const ride = rideCost(sp);
  const cost = tourCost(sp);
  const canNow = here && fitsHours(sp, g.now);
  const openNow = isOpenAt(sp, g.now);
  return (
    <div className={`stay-card spot-card ${visits ? 'visited' : ''}`}>
      <div className="stay-cover" style={{ background: meta.grad }}>
        <span className="stay-emoji big">{sp.emoji}</span>
        <span className="stay-kind">{meta.label}</span>
        {sp.star === 3 && <span className="stay-rate">⭐ Cartão-postal</span>}
        {visits > 0 && <span className="stay-tag">✓ Visitado{visits > 1 ? ` ${visits}x` : ''}</span>}
        {here && <span className={`spot-open ${openNow ? 'on' : ''}`}>{openNow ? 'Aberto agora' : 'Fechado agora'}</span>}
      </div>
      <div className="stay-body">
        <b>{sp.name}</b>
        <span className="tiny muted">{sp.desc}</span>
        <div className="spot-meta">
          <span>🕘 {hoursLabel(sp)}</span>
          <span>⏱ {fmtDuration(sp.minutes)}</span>
          <span>{ride.mode === 'a pé' ? '🚶' : '🚕'} {sp.travelMin} min</span>
          <span>⚡ −{energyCost(sp)}</span>
        </div>
        {sp.souvenir && !visits && <span className="tiny gold">🧲 Lembrança: {sp.souvenir}</span>}
        <div className="stay-price">
          <div>
            <b className="gold">{cost ? brl(cost) : 'Grátis'}</b>
            <div className="tiny muted">{sp.price ? `entrada ${brl(sp.price)}` : 'entrada grátis'}{ride.price ? ` + app ${brl(ride.price)}` : ''} • total {fmtDuration(tourMinutes(sp))}</div>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn sm" onClick={onSchedule}>Agendar</button>
            {here && <button className="btn sm primary" disabled={!canNow} onClick={onGo} title={canNow ? '' : 'Fechado ou fecha antes de terminar'}><Camera size={14} /> Ir agora</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

function ScheduleModal({ sp, win, onClose }: { sp: Spot; win?: TripWindow; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const days = useMemo(() => {
    const from = startOfDay(Math.max(g.now, win?.from ?? g.now));
    const to = win ? win.to : g.now + 6 * DAY;
    const out: number[] = [];
    for (let d = from; d <= to && out.length < 7; d += DAY) out.push(d);
    return out;
  }, [g.now, win]);
  const [day, setDay] = useState(days.find((d) => slotsFor(g, sp, d).some((x) => !x.clashes.some((c) => c.hard))) ?? days[0]);
  const slots = slotsFor(g, sp, day);
  const firstOk = slots.find((x) => !x.clashes.length) ?? slots.find((x) => !x.clashes.some((c) => c.hard));
  const [t, setT] = useState<number | null>(firstOk?.t ?? null);
  const cur = slots.find((x) => x.t === t);
  const pickDay = (d: number) => {
    setDay(d);
    const s2 = slotsFor(g, sp, d);
    setT((s2.find((x) => !x.clashes.length) ?? s2.find((x) => !x.clashes.some((c) => c.hard)))?.t ?? null);
  };
  return (
    <Modal title="Agendar passeio" onClose={onClose}>
      <div className="tour-planned" style={{ ['--g' as string]: KIND_META[sp.kind].grad }}>
        <span className="stay-emoji">{sp.emoji}</span>
        <div className="grow"><div className="bold">{sp.name}</div><div className="tiny muted">{cityById(sp.cityId).name} • {hoursLabel(sp)} • {fmtDuration(tourMinutes(sp))} com deslocamento</div></div>
      </div>
      <div className="upper tiny muted mt">Dia</div>
      <div className="filter-row">
        {days.map((d) => <button key={d} className={`chip ${d === day ? 'on' : ''}`} onClick={() => pickDay(d)}>{fmtWeekdayDate(d)}</button>)}
      </div>
      <div className="upper tiny muted mt">Saída do hotel</div>
      {slots.length === 0 ? <Notice tone="warn">Fechado nesse dia ou sem horário que caiba antes de fechar.</Notice> : (
        <div className="slot-grid">
          {slots.map((x) => {
            const hard = x.clashes.some((c) => c.hard);
            const soft = !hard && x.clashes.length > 0;
            return <button key={x.t} disabled={hard} className={`slot ${t === x.t ? 'on' : ''} ${hard ? 'bad' : soft ? 'warn' : 'good'}`} onClick={() => setT(x.t)}>{fmtTime(x.t)}</button>;
          })}
        </div>
      )}
      {slots.some((x) => x.clashes.some((c) => c.hard)) && <div className="tiny muted mt">Horários riscados batem com viagem, jogo, outro compromisso ou você não estará na cidade.</div>}
      {cur && (
        <div className="pass-fields mt" style={{ padding: 0 }}>
          <div><span className="tiny muted upper">Sai</span><b className="small">{fmtTime(cur.t)}</b></div>
          <div><span className="tiny muted upper">Chega lá</span><b className="small">{fmtTime(cur.t + sp.travelMin * MIN)}</b></div>
          <div><span className="tiny muted upper">Volta</span><b className="small">{fmtTime(cur.t + tourMinutes(sp) * MIN)}</b></div>
          <div><span className="tiny muted upper">Energia</span><b className="small">−{energyCost(sp)}</b></div>
        </div>
      )}
      {cur?.clashes.map((c) => <Notice key={c.title} tone={c.hard ? 'bad' : 'warn'}>{c.title}</Notice>)}
      <div className="buy-bar">
        <div><span className="tiny muted">cobrado na hora do passeio</span><b className="gold">{tourCost(sp) ? brl(tourCost(sp)) : 'Grátis'}</b></div>
        <button className="btn primary" disabled={!t || !!cur?.clashes.some((c) => c.hard)} onClick={() => { if (t && run((s) => scheduleVisit(s, sp.id, t))) onClose(); }}>Agendar</button>
      </div>
    </Modal>
  );
}

function PassportModal({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const stats = tourismStats(g);
  const cities = CITIES.filter((c) => spotsIn(c.id).length).sort((a, b) => cityProgress(g, b.id).done - cityProgress(g, a.id).done || a.name.localeCompare(b.name));
  const souvenirs = g.inventory.filter((i) => i.category === 'lembranca').slice().reverse();
  return (
    <Modal title="Coleção de turista" onClose={onClose} wide>
      <div className="grid g3 tour-stats">
        <Stat label="Cidades" value={stats.cities.length} />
        <Stat label="Completas" value={stats.complete.length} tone="gold" />
        <Stat label="Lembranças" value={stats.souvenirs} />
      </div>
      <div className="upper tiny muted mt">Conquistas de turista</div>
      <div className="row wrap" style={{ gap: 6 }}>
        {ACHIEVEMENTS.filter((a) => TOURISM_ACH.includes(a.id)).map((a) => (
          <span key={a.id} className={`chip tiny ${g.achievements[a.id] ? 'gold' : ''}`} title={a.desc} style={g.achievements[a.id] ? undefined : { opacity: 0.55 }}>{a.emoji} {a.name}</span>
        ))}
      </div>
      <div className="upper tiny muted mt">Carimbos por cidade</div>
      <div className="stack" style={{ gap: 8 }}>
        {cities.map((c) => {
          const p = cityProgress(g, c.id);
          return (
            <div key={c.id} className="passport-row">
              <div className="row between small"><b>{c.name} <span className="tiny muted">{c.state}</span></b><span className={`tiny ${p.done === p.total ? 'gold bold' : 'muted'}`}>{p.done}/{p.total}</span></div>
              <div className="row wrap" style={{ gap: 4 }}>
                {spotsIn(c.id).map((sp) => <span key={sp.id} className={`stamp ${visitsOf(g, sp.id) ? '' : 'off'}`} title={sp.name}>{sp.emoji}</span>)}
              </div>
            </div>
          );
        })}
      </div>
      <div className="upper tiny muted mt">Lembranças</div>
      {souvenirs.length === 0 ? <Empty>Faça passeios para trazer lembranças. Elas aparecem na coleção e podem ser expostas no quarto.</Empty> : (
        <div className="list">
          {souvenirs.map((i) => <div key={i.id} className="list-item small"><span style={{ fontSize: 20 }}>🧲</span><div className="grow" style={{ minWidth: 0 }}><div className="bold ellipsis">{i.name}</div><div className="tiny muted ellipsis">{i.note}</div></div>{i.displayed && <span className="chip tiny good">no quarto</span>}</div>)}
        </div>
      )}
    </Modal>
  );
}
