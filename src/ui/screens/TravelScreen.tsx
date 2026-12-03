import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Bus, Car, Hotel, Plane, Route, Users } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { CITIES, cityById, roadKm } from '../../data/cities';
import { clubById } from '../../data/clubs';
import { AIRLINES, BAGGAGE, BUS_CATEGORIES, BUS_COMPANIES, URBAN_MODES } from '../../data/companies';
import { CARS, FUEL_PRICE } from '../../data/lifestyle';
import { DAY, HOUR, MIN, dayKey, fmtDate, fmtDateTime, fmtDuration, fmtTime, fmtWeekdayDate, startOfDay } from '../../engine/time';
import { brl } from '../../engine/util';
import { STADIUM_BASE_MIN, bookingLabel, caravansFor, carTrip, checkArrival, recommendModes, searchBuses, searchFlights, urbanCost } from '../../engine/travel';
import { searchStays, nightsOf } from '../../engine/lodging';
import { bookStay, bookTransport, buyCar, cancelBooking, cancelStay, checkIn, maintainCar, rebook, refuel, sellCar, transportTotal } from '../../engine/actions';
import { clubFixtures } from '../../engine/league';
import type { PayMethod } from '../../engine/finance';
import type { Fixture, Stay, TransportOption } from '../../engine/types';
import { Bar, Card, Empty, Modal, Notice, PayPicker, PeoplePicker, Seg, SimTag, Stat, Tabs } from '../components/ui';

type Sub = 'planejar' | 'minhas' | 'hospedagem' | 'carro';

export function TravelScreen() {
  const nav = useNav();
  const [sub, setSub] = useState<Sub>((nav.sub as Sub) ?? 'planejar');
  return (
    <div className="stack">
      <div className="row between wrap">
        <h2 style={{ fontSize: 24 }}>Viagens</h2>
        <SimTag>companhias reais • horários e preços simulados</SimTag>
      </div>
      <Tabs value={sub} onChange={setSub} tabs={[{ id: 'planejar', label: 'Planejar' }, { id: 'minhas', label: 'Minhas viagens' }, { id: 'hospedagem', label: 'Hospedagem' }, { id: 'carro', label: 'Carro e apps' }]} />
      {sub === 'planejar' && <Planner initialFixture={nav.params.fixture} />}
      {sub === 'minhas' && <MyTrips />}
      {sub === 'hospedagem' && <Lodging />}
      {sub === 'carro' && <CarAndApps />}
    </div>
  );
}

// ---------- Planejador inteligente ----------

type Mode = 'aviao' | 'onibus' | 'carro' | 'caravana';

function Planner({ initialFixture }: { initialFixture?: string }) {
  const g = useGame((s) => s.game)!;
  const my = g.character.clubId;
  const fixtures = clubFixtures(g.league, my).filter((f) => !f.played && f.kickoff > g.now).slice(0, 10);
  const [fixtureId, setFixtureId] = useState<string>(initialFixture ?? '');
  const fixture = g.league.fixtures.find((f) => f.id === fixtureId) ?? null;
  const [from, setFrom] = useState(g.location.cityId);
  const [to, setTo] = useState(fixture ? clubById(fixture.home).cityId : CITIES.find((c) => c.id !== g.location.cityId)!.id);
  const [goDate, setGoDate] = useState(dayKey(fixture ? fixture.kickoff - (roadKm(g.location.cityId, clubById(fixture.home).cityId) > 600 ? DAY : 0) : g.now + 2 * DAY));
  const [backDate, setBackDate] = useState(fixture ? dayKey(fixture.kickoff + DAY) : '');
  const [mode, setMode] = useState<Mode>('aviao');
  const [pax, setPax] = useState(1);
  const [companions, setCompanions] = useState<string[]>([]);

  const pickFixture = (id: string) => {
    setFixtureId(id);
    const f = g.league.fixtures.find((x) => x.id === id);
    if (!f) return;
    const dest = clubById(f.home).cityId;
    setTo(dest);
    const km = roadKm(from, dest);
    setGoDate(dayKey(f.kickoff - (km > 600 ? DAY : 0)));
    setBackDate(dayKey(f.kickoff + DAY));
    const rec = recommendModes(from, dest);
    setMode(rec.primary === 'aviao' ? 'aviao' : rec.primary === 'onibus' ? 'onibus' : g.car ? 'carro' : 'onibus');
  };

  const rec = recommendModes(from, to);
  const km = roadKm(from, to);
  const goTs = Date.parse(goDate + 'T00:00:00Z');
  const backTs = backDate ? Date.parse(backDate + 'T00:00:00Z') : null;

  return (
    <div className="stack">
      <Card title="Para onde vamos?" icon={<Route size={20} />}>
        <div className="stack">
          <div className="field">
            <label>Acompanhar um jogo (opcional)</label>
            <select className="input" value={fixtureId} onChange={(e) => pickFixture(e.target.value)}>
              <option value="">— Viagem livre —</option>
              {fixtures.map((f) => <option key={f.id} value={f.id}>{clubById(f.home).short} x {clubById(f.away).short} • {fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)} • {cityById(clubById(f.home).cityId).name}</option>)}
            </select>
          </div>
          <div className="grid g2 collapse">
            <div className="field"><label>Origem</label>
              <select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>{CITIES.map((c) => <option key={c.id} value={c.id}>{c.name} – {c.state}</option>)}</select>
            </div>
            <div className="field"><label>Destino</label>
              <select className="input" value={to} onChange={(e) => setTo(e.target.value)}>{CITIES.map((c) => <option key={c.id} value={c.id}>{c.name} – {c.state}</option>)}</select>
            </div>
          </div>
          <div className="grid g3 collapse">
            <div className="field"><label>Ida</label><input className="input" type="date" value={goDate} min={dayKey(g.now)} onChange={(e) => setGoDate(e.target.value)} /></div>
            <div className="field"><label>Volta (opcional)</label><input className="input" type="date" value={backDate} min={goDate} onChange={(e) => setBackDate(e.target.value)} /></div>
            <div className="field"><label>Passageiros</label><select className="input" value={pax} onChange={(e) => { setPax(Number(e.target.value)); setCompanions(companions.slice(0, Number(e.target.value) - 1)); }}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}</select></div>
          </div>
          {pax > 1 && <div className="field"><label>Quem vai com você</label><PeoplePicker value={companions} onChange={setCompanions} max={pax - 1} /></div>}
          {from !== to && (
            <Notice icon={<span>🧠</span>}>
              <b>{rec.text}</b>
              <div className="tiny muted mt">Distância rodoviária estimada: {km} km • de carro ~{fmtDuration((km / 82) * 60)} • de ônibus ~{fmtDuration((km / 68) * 60)} • de avião ~{fmtDuration(km / 1.25 / 12.5 + 40)} de voo.</div>
              {fixture && <div className="tiny mt">Jogo: {fmtDateTime(fixture.kickoff)} no {clubById(fixture.home).stadium}. O sistema verifica se a chegada + deslocamento ao estádio acontece antes do apito.</div>}
            </Notice>
          )}
          {from === to && <Notice tone="warn">Origem e destino iguais. Para ir ao estádio na mesma cidade, escolha o transporte urbano na compra do ingresso.</Notice>}
        </div>
      </Card>

      {from !== to && (
        <>
          <Seg value={mode} onChange={setMode} options={[
            { id: 'aviao', label: <span className="row" style={{ gap: 6 }}><Plane size={15} />Avião</span> },
            { id: 'onibus', label: <span className="row" style={{ gap: 6 }}><Bus size={15} />Ônibus</span> },
            { id: 'carro', label: <span className="row" style={{ gap: 6 }}><Car size={15} />Carro</span> },
            { id: 'caravana', label: <span className="row" style={{ gap: 6 }}><Users size={15} />Caravana</span> },
          ]} />
          {mode === 'aviao' && <FlightSearch from={from} to={to} date={goTs} back={backTs} pax={pax} companions={companions} fixture={fixture} />}
          {mode === 'onibus' && <BusSearch from={from} to={to} date={goTs} back={backTs} pax={pax} companions={companions} fixture={fixture} />}
          {mode === 'carro' && <CarPlan from={from} to={to} date={goTs} back={backTs} companions={companions} fixture={fixture} />}
          {mode === 'caravana' && <Caravans fixture={fixture} pax={pax} companions={companions} />}
        </>
      )}
    </div>
  );
}

function ArrivalBadge({ o, fixture }: { o: TransportOption; fixture: Fixture | null }) {
  if (!fixture || o.toCity !== clubById(fixture.home).cityId || o.depart > fixture.kickoff) return null;
  const c = checkArrival(o.arrive, o.transferMin, fixture);
  return <span className={`chip tiny ${c.level === 'ok' ? 'good' : c.level === 'apertado' ? 'warn' : 'bad'}`}>{c.level === 'ok' ? '✓ chega a tempo' : c.level === 'apertado' ? '⚠ apertado' : '✕ chega após o início'}</span>;
}

function OptionRow({ o, fixture, onPick, color }: { o: TransportOption; fixture: Fixture | null; onPick: () => void; color?: string }) {
  const g = useGame((s) => s.game)!;
  const past = o.depart <= g.now;
  return (
    <div className="list-item" style={{ opacity: past ? 0.45 : 1 }}>
      <span style={{ width: 6, alignSelf: 'stretch', borderRadius: 4, background: color ?? 'var(--accent)' }} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="row wrap" style={{ gap: 6 }}>
          <b>{fmtTime(o.depart)}</b><ArrowRight size={14} /><b>{fmtTime(o.arrive)}</b>
          {startOfDay(o.arrive) !== startOfDay(o.depart) && <span className="tiny warn">+{Math.round((startOfDay(o.arrive) - startOfDay(o.depart)) / DAY)}d</span>}
          <span className="tiny muted">{fmtDuration((o.arrive - o.depart) / MIN)}</span>
          <ArrivalBadge o={o} fixture={fixture} />
        </div>
        <div className="tiny muted ellipsis">{o.company} • {o.code} • {o.category} • {o.stops.length ? o.stops.join(', ') : 'direto'}</div>
        <div className="tiny dim ellipsis">{o.fromTerminal} → {o.toTerminal}</div>
      </div>
      <div className="right">
        <div className="gold bold">{brl(o.price)}</div>
        <button className="btn sm primary" disabled={past} onClick={onPick}>Escolher</button>
      </div>
    </div>
  );
}

function FlightSearch({ from, to, date, back, pax, companions, fixture }: { from: string; to: string; date: number; back: number | null; pax: number; companions: string[]; fixture: Fixture | null }) {
  const g = useGame((s) => s.game)!;
  const [airline, setAirline] = useState('todas');
  const [fromAp, setFromAp] = useState('todos');
  const [toAp, setToAp] = useState('todos');
  const [pick, setPick] = useState<TransportOption | null>(null);
  const filter = (list: TransportOption[], fa: string, ta: string) => list.filter((o) => (airline === 'todas' || o.company === airline) && (fa === 'todos' || o.fromTerminal.startsWith(fa)) && (ta === 'todos' || o.toTerminal.startsWith(ta)));
  const ida = useMemo(() => filter(searchFlights(from, to, date, g.now), fromAp, toAp), [from, to, date, g.now, airline, fromAp, toAp]); // eslint-disable-line
  const volta = useMemo(() => (back ? filter(searchFlights(to, from, back, g.now), toAp, fromAp) : []), [from, to, back, g.now, airline, fromAp, toAp]); // eslint-disable-line
  const color = (o: TransportOption) => AIRLINES.find((a) => a.name === o.company)?.color;
  return (
    <div className="stack">
      <Card>
        <div className="grid g3 collapse">
          <div className="field"><label>Companhia</label><select className="input" value={airline} onChange={(e) => setAirline(e.target.value)}><option value="todas">Todas</option>{AIRLINES.map((a) => <option key={a.id}>{a.name}</option>)}</select></div>
          <div className="field"><label>Aeroporto de origem</label><select className="input" value={fromAp} onChange={(e) => setFromAp(e.target.value)}><option value="todos">Todos</option>{cityById(from).airports.map((a) => <option key={a.code} value={a.code}>{a.code} – {a.name}</option>)}</select></div>
          <div className="field"><label>Aeroporto de destino</label><select className="input" value={toAp} onChange={(e) => setToAp(e.target.value)}><option value="todos">Todos</option>{cityById(to).airports.map((a) => <option key={a.code} value={a.code}>{a.code} – {a.name}</option>)}</select></div>
        </div>
      </Card>
      <Card title={`Ida • ${fmtWeekdayDate(date)}`} icon={<Plane size={20} />} aside={`${ida.length} voos`}>
        {ida.length === 0 && <Empty>Nenhum voo encontrado para esse trecho/filtro.</Empty>}
        <div className="list">{ida.map((o) => <OptionRow key={o.id} o={o} fixture={fixture} color={color(o)} onPick={() => setPick(o)} />)}</div>
      </Card>
      {back && (
        <Card title={`Volta • ${fmtWeekdayDate(back)}`} icon={<Plane size={20} style={{ transform: 'scaleX(-1)' }} />} aside={`${volta.length} voos`}>
          <div className="list">{volta.map((o) => <OptionRow key={o.id} o={o} fixture={null} color={color(o)} onPick={() => setPick(o)} />)}</div>
        </Card>
      )}
      {pick && <BookingModal option={pick} pax={pax} companions={companions} fixture={fixture} onClose={() => setPick(null)} />}
    </div>
  );
}

function BusSearch({ from, to, date, back, pax, companions, fixture }: { from: string; to: string; date: number; back: number | null; pax: number; companions: string[]; fixture: Fixture | null }) {
  const g = useGame((s) => s.game)!;
  const [cat, setCat] = useState('todas');
  const [company, setCompany] = useState('todas');
  const [pick, setPick] = useState<TransportOption | null>(null);
  const filt = (l: TransportOption[]) => l.filter((o) => (cat === 'todas' || o.category === cat) && (company === 'todas' || o.company === company));
  const ida = useMemo(() => filt(searchBuses(from, to, date, g.now)), [from, to, date, g.now, cat, company]); // eslint-disable-line
  const volta = useMemo(() => (back ? filt(searchBuses(to, from, back, g.now)) : []), [from, to, back, g.now, cat, company]); // eslint-disable-line
  const color = (o: TransportOption) => BUS_COMPANIES.find((c) => c.name === o.company)?.color;
  return (
    <div className="stack">
      <Card>
        <div className="grid g2 collapse">
          <div className="field"><label>Empresa</label><select className="input" value={company} onChange={(e) => setCompany(e.target.value)}><option value="todas">Todas</option>{BUS_COMPANIES.map((c) => <option key={c.id}>{c.name}</option>)}</select></div>
          <div className="field"><label>Tipo de ônibus</label><select className="input" value={cat} onChange={(e) => setCat(e.target.value)}><option value="todas">Todos</option>{BUS_CATEGORIES.map((c) => <option key={c.id}>{c.name}</option>)}</select></div>
        </div>
        <p className="tiny dim">Saída: {cityById(from).busStation} • Chegada: {cityById(to).busStation}</p>
      </Card>
      <Card title={`Ida • ${fmtWeekdayDate(date)}`} icon={<Bus size={20} />} aside={`${ida.length} horários`}>
        {ida.length === 0 && <Empty>Nenhuma linha encontrada. Para distâncias muito longas ou empresas sem atuação na região, tente avião.</Empty>}
        <div className="list">{ida.map((o) => <OptionRow key={o.id} o={o} fixture={fixture} color={color(o)} onPick={() => setPick(o)} />)}</div>
      </Card>
      {back && (
        <Card title={`Volta • ${fmtWeekdayDate(back)}`} icon={<Bus size={20} />} aside={`${volta.length} horários`}>
          <div className="list">{volta.map((o) => <OptionRow key={o.id} o={o} fixture={null} color={color(o)} onPick={() => setPick(o)} />)}</div>
        </Card>
      )}
      {pick && <BookingModal option={pick} pax={pax} companions={companions} fixture={fixture} onClose={() => setPick(null)} />}
    </div>
  );
}

function SeatMap({ o, selected, onToggle, max }: { o: TransportOption; selected: number[]; onToggle: (n: number) => void; max: number }) {
  const plane = o.mode === 'aviao';
  const perRow = plane ? 6 : 4;
  const rows = Math.ceil(o.seatsTotal / perRow);
  const letters = 'ABCDEF';
  return (
    <div className="seatmap" style={{ gridTemplateColumns: `repeat(${perRow + 1}, auto)` }}>
      {Array.from({ length: rows }, (_, r) =>
        Array.from({ length: perRow + 1 }, (_, c) => {
          if (c === perRow / 2) return <span key={`${r}-a`} className="aisle tiny dim center">{plane ? r + 1 : ''}</span>;
          const col = c > perRow / 2 ? c - 1 : c;
          const n = r * perRow + col + 1;
          if (n > o.seatsTotal) return <span key={`${r}-${c}`} />;
          const taken = o.seatsTaken.includes(n);
          const sel = selected.includes(n);
          const label = plane ? `${r + 1}${letters[col]}` : String(n);
          return (
            <button key={`${r}-${c}`} className={`seat ${taken ? 'taken' : ''} ${sel ? 'sel' : ''} ${plane && n <= 30 ? 'plus' : ''}`} disabled={taken} title={label}
              onClick={() => (sel || selected.length < max) && onToggle(n)}>{label}</button>
          );
        }),
      )}
    </div>
  );
}

function BookingModal({ option: o, pax, companions, fixture, onClose }: { option: TransportOption; pax: number; companions: string[]; fixture: Fixture | null; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [seats, setSeats] = useState<number[]>([]);
  const [cls, setCls] = useState('Econômica');
  const [bag, setBag] = useState('mochila');
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const total = transportTotal(o, pax, cls, bag, seats);
  const relevant = fixture && o.toCity === clubById(fixture.home).cityId && o.depart < fixture.kickoff ? checkArrival(o.arrive, o.transferMin, fixture) : null;
  const affected = g.tickets.filter((t) => t.status === 'valido').map((t) => g.league.fixtures.find((f) => f.id === t.fixtureId)!).filter((f) => f && clubById(f.home).cityId === o.toCity && o.depart < f.kickoff && f.kickoff - o.arrive < 3 * DAY);
  return (
    <Modal title={`${o.mode === 'aviao' ? '✈️' : '🚌'} ${o.company}`} onClose={onClose} wide>
      <div className="grid g2 collapse">
        <div className="stack">
          <div className="tile">
            <div className="row between"><b>{fmtTime(o.depart)}</b><span className="tiny muted">{fmtDuration((o.arrive - o.depart) / MIN)}</span><b>{fmtTime(o.arrive)}</b></div>
            <div className="row between tiny muted"><span>{o.fromTerminal}</span><span>{o.toTerminal}</span></div>
            <div className="tiny muted mt">{fmtWeekdayDate(o.depart)} • {o.code} • {o.distanceKm} km</div>
            {o.legs.length > 1 && (
              <div className="mt">
                <div className="upper tiny muted">Conexões</div>
                {o.legs.map((l, i) => <div key={i} className="small">{l.flight}: {l.from} {fmtTime(l.depart)} → {l.to} {fmtTime(l.arrive)}{i < o.legs.length - 1 ? ` • espera de ${fmtDuration((o.legs[i + 1].depart - l.arrive) / MIN)}` : ''}</div>)}
              </div>
            )}
            {o.mode === 'onibus' && o.stops.length > 0 && <div className="tiny muted mt">Paradas: {o.stops.join(' • ')}</div>}
          </div>
          {o.mode === 'aviao' && (
            <>
              <div className="field"><label>Classe</label><Seg value={cls} onChange={setCls} options={[{ id: 'Econômica', label: 'Econômica' }, { id: 'Executiva', label: 'Executiva (x2,8)' }]} /></div>
              {cls !== 'Executiva' && <div className="field"><label>Bagagem</label><select className="input" value={bag} onChange={(e) => setBag(e.target.value)}>{BAGGAGE.map((b) => <option key={b.id} value={b.id}>{b.name}{b.price ? ` (+${brl(b.price)}/pessoa)` : ''}</option>)}</select></div>}
              {cls === 'Executiva' && <p className="tiny muted">Executiva inclui 2 malas e embarque prioritário.</p>}
            </>
          )}
          {relevant && <Notice tone={relevant.level === 'ok' ? 'good' : relevant.level === 'apertado' ? 'warn' : 'bad'} icon={<AlertTriangle size={18} />}>{relevant.message}</Notice>}
          {!relevant && affected.map((f) => {
            const c = checkArrival(o.arrive, o.transferMin, f);
            return <Notice key={f.id} tone={c.level === 'ok' ? 'good' : c.level === 'apertado' ? 'warn' : 'bad'}>Jogo com ingresso ({clubById(f.home).short} x {clubById(f.away).short}): {c.message}</Notice>;
          })}
          <PayPicker value={pay} onChange={setPay} amount={total} />
          <div className="row between"><span className="muted small">{pax} passageiro(s){companions.length ? ` • com ${companions.length} amigo(s)` : ''}</span><b className="gold" style={{ fontSize: 22 }}>{brl(total)}</b></div>
          <button className="btn primary block" onClick={() => { if (run((s) => bookTransport(s, o, { passengers: pax, companions, seats, travelClass: cls, baggage: bag, pay, tripTag: fixture?.id }))) onClose(); }}>Comprar passagem</button>
        </div>
        <div>
          <div className="upper tiny muted center" style={{ marginBottom: 8 }}>Escolha {pax} assento(s) {o.mode === 'aviao' ? '• fileiras 1–5: conforto +R$ 59' : `• ${o.category}`}</div>
          <div style={{ maxHeight: 420, overflowY: 'auto' }}>
            <SeatMap o={o} selected={seats} max={pax} onToggle={(n) => setSeats(seats.includes(n) ? seats.filter((x) => x !== n) : [...seats, n])} />
          </div>
        </div>
      </div>
    </Modal>
  );
}

function CarPlan({ from, to, date, back, companions, fixture }: { from: string; to: string; date: number; back: number | null; companions: string[]; fixture: Fixture | null }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const { go } = useNav();
  const [hour, setHour] = useState(fixture ? Math.max(5, Math.min(22, Math.floor(((fixture.kickoff % DAY) / HOUR) - (roadKm(from, to) / 82) - 3))) : 8);
  const [backHour, setBackHour] = useState(10);
  if (!g.car) return <Card><Empty>Você não tem carro. <button className="btn sm" onClick={() => go('viagens', 'carro')}>Comprar carro</button></Empty></Card>;
  const trip = carTrip(g, from, to, startOfDay(date) + hour * HOUR);
  const tripBack = back ? carTrip(g, to, from, startOfDay(back) + backHour * HOUR) : null;
  const check = fixture && to === clubById(fixture.home).cityId ? checkArrival(trip.option.arrive, trip.option.transferMin, fixture, 'carro') : null;
  return (
    <Card title={`De carro: ${g.car.name}`} icon={<Car size={20} />}>
      <div className="grid g4">
        <Stat label="Distância" value={`${trip.km} km`} />
        <Stat label="Tempo" value={fmtDuration(trip.durationMin)} />
        <Stat label="Combustível" value={brl(trip.fuel)} sub={`${trip.liters.toFixed(0)} L a ${brl(FUEL_PRICE, true)}`} />
        <Stat label="Pedágios" value={brl(trip.tolls)} />
      </div>
      <div className="grid g2 collapse mt">
        <div className="field"><label>Saída (ida)</label><select className="input" value={hour} onChange={(e) => setHour(Number(e.target.value))}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h}h00</option>)}</select></div>
        {back && <div className="field"><label>Saída (volta)</label><select className="input" value={backHour} onChange={(e) => setBackHour(Number(e.target.value))}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h}h00</option>)}</select></div>}
      </div>
      <p className="small muted">Chegada prevista: {fmtDateTime(trip.option.arrive)} • Tanque: {g.car.fuel.toFixed(0)}/{g.car.tank} L (o que faltar é abastecido na estrada) • Estado do carro: {Math.round(g.car.condition)}%</p>
      {g.car.condition < 30 && <Notice tone="warn">Carro com manutenção atrasada: maior risco de quebrar na estrada.</Notice>}
      {check && <Notice tone={check.level === 'ok' ? 'good' : check.level === 'apertado' ? 'warn' : 'bad'}>{check.message}</Notice>}
      <div className="row wrap mt">
        <button className="btn primary" onClick={() => run((s) => bookTransport(s, trip.option, { passengers: 1 + companions.length, companions, seats: [], travelClass: '', baggage: '', pay: { type: 'saldo' }, tripTag: fixture?.id }))}>Confirmar ida</button>
        {tripBack && <button className="btn" onClick={() => run((s) => bookTransport(s, tripBack.option, { passengers: 1 + companions.length, companions, seats: [], travelClass: '', baggage: '', pay: { type: 'saldo' } }))}>Confirmar volta ({fmtDate(tripBack.option.depart)})</button>}
      </div>
    </Card>
  );
}

function Caravans({ fixture, pax, companions }: { fixture: Fixture | null; pax: number; companions: string[] }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  if (!fixture) return <Card><Empty>Selecione um jogo do seu time acima para ver caravanas organizadas por torcedores.</Empty></Card>;
  const list = caravansFor(g, fixture);
  return (
    <Card title="Caravanas de torcedores" icon={<Users size={20} />} aside={<SimTag>grupos fictícios</SimTag>}>
      {list.length === 0 && <Empty>Nenhuma caravana saindo da sua cidade para este jogo (jogo em casa ou distância muito curta/longa).</Empty>}
      {list.map((o) => {
        const free = Array.from({ length: o.seatsTotal }, (_, i) => i + 1).filter((n) => !o.seatsTaken.includes(n));
        return (
          <div key={o.id} className="list-item">
            <div className="grow">
              <div className="bold small">{o.company}</div>
              <div className="tiny muted">Saída {fmtDateTime(o.depart)} • {o.fromTerminal} • chegada ~{fmtTime(o.arrive)} • {o.code}</div>
              <div className="tiny muted">{free.length} vagas • ida e volta {g.fan.torcidaMember ? '• membros da torcida têm prioridade' : ''}</div>
              <ArrivalBadge o={o} fixture={fixture} />
            </div>
            <div className="right"><div className="gold bold">{brl(o.price)}</div><button className="btn sm primary" disabled={free.length < pax} onClick={() => run((s) => bookTransport(s, o, { passengers: pax, companions, seats: free.slice(0, pax), travelClass: '', baggage: '', pay: { type: 'saldo' }, tripTag: fixture.id }))}>Reservar {pax} vaga(s)</button></div>
          </div>
        );
      })}
    </Card>
  );
}

// ---------- Minhas viagens ----------

const STATUS: Record<string, [string, string]> = {
  confirmada: ['Confirmada', 'good'], 'em-andamento': ['Em andamento', 'warn'], concluida: ['Concluída', ''], cancelada: ['Cancelada', 'bad'], perdida: ['Perdida', 'bad'], remarcar: ['Remarcar', 'bad'],
};

function MyTrips() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [rebooking, setRebooking] = useState<string | null>(null);
  const list = [...g.bookings].sort((a, b) => b.option.depart - a.option.depart);
  return (
    <Card title="Minhas viagens" icon={<Route size={20} />} aside={`${g.fan.trips} viagens realizadas`}>
      {list.length === 0 && <Empty>Nenhuma viagem ainda.</Empty>}
      <div className="list">
        {list.map((b) => {
          const o = b.option;
          const [label, tone] = STATUS[b.status];
          const canCheckIn = o.mode === 'aviao' && b.status === 'confirmada' && !b.checkedIn && o.depart - g.now <= 48 * HOUR;
          return (
            <div key={b.id} className="list-item" style={{ alignItems: 'flex-start' }}>
              <div className="grow">
                <div className="row wrap" style={{ gap: 6 }}><b className="small">{bookingLabel(b)}</b><span className={`chip tiny ${tone}`}>{label}</span>{b.checkedIn && <span className="chip tiny good">check-in ok</span>}</div>
                <div className="tiny muted">{o.company} • {o.code} • {fmtDateTime(o.depart)} → {fmtDateTime(o.arrive)}{b.delayMin ? ` (+${b.delayMin} min)` : ''}</div>
                <div className="tiny muted">{b.passengers} passageiro(s){b.seats.length ? ` • assentos ${b.seats.join(', ')}` : ''} • {b.category}{b.gate ? ` • portão ${b.gate} • embarque ${fmtTime(o.depart - 40 * MIN)}` : ''} • {brl(b.price)}</div>
                {o.legs.length > 1 && <div className="tiny muted">Conexão: {o.legs.map((l) => `${l.from}→${l.to}`).join(' • ')}</div>}
                {b.incidents.map((i, k) => <div key={k} className="tiny warn">⚠ {i}</div>)}
              </div>
              <div className="col" style={{ gap: 4 }}>
                {canCheckIn && <button className="btn sm primary" onClick={() => run((s) => checkIn(s, b.id))}>Check-in</button>}
                {b.status === 'confirmada' && o.mode !== 'caravana' && <button className="btn sm" onClick={() => run((s) => cancelBooking(s, b.id))}>Cancelar</button>}
                {(b.status === 'remarcar' || b.status === 'perdida') && <button className="btn sm primary" onClick={() => setRebooking(b.id)}>Remarcar</button>}
              </div>
            </div>
          );
        })}
      </div>
      <p className="tiny dim">Check-in abre 48h antes do voo; sem ele há risco de perder o embarque. Atrasos, cancelamentos, mudanças de portão e perda de conexão são sorteados na hora da saída.</p>
      {rebooking && <RebookModal bookingId={rebooking} onClose={() => setRebooking(null)} />}
    </Card>
  );
}

function RebookModal({ bookingId, onClose }: { bookingId: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const b = g.bookings.find((x) => x.id === bookingId)!;
  const [day, setDay] = useState(dayKey(Math.max(g.now, b.option.depart)));
  const ts = Date.parse(day + 'T00:00:00Z');
  const from = g.location.transit ? b.option.fromCity : g.location.cityId === b.option.toCity ? b.option.fromCity : g.location.cityId;
  const opts = (b.option.mode === 'aviao' ? searchFlights(from, b.option.toCity, ts, g.now) : searchBuses(from, b.option.toCity, ts, g.now)).filter((o) => o.depart > g.now);
  return (
    <Modal title="Remarcar viagem" onClose={onClose}>
      <p className="small muted">{b.status === 'remarcar' ? 'A empresa cancelou: a remarcação é gratuita.' : 'Você perdeu o embarque: há taxa de remarcação.'}</p>
      <div className="field"><label>Nova data</label><input className="input" type="date" value={day} min={dayKey(g.now)} onChange={(e) => setDay(e.target.value)} /></div>
      <div className="list mt">
        {opts.length === 0 && <Empty>Sem opções nessa data.</Empty>}
        {opts.map((o) => <OptionRow key={o.id} o={o} fixture={null} onPick={() => { if (run((s) => rebook(s, bookingId, o, { type: 'saldo' }))) onClose(); }} />)}
      </div>
    </Modal>
  );
}

// ---------- Hospedagem ----------

function Lodging() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const nextTrip = g.bookings.find((b) => b.status === 'confirmada' && b.option.toCity !== g.character.homeCityId);
  const [city, setCity] = useState(nextTrip?.option.toCity ?? CITIES.find((c) => c.id !== g.character.homeCityId)!.id);
  const [inDate, setIn] = useState(dayKey(nextTrip?.option.arrive ?? g.now + DAY));
  const [outDate, setOut] = useState(dayKey((nextTrip?.option.arrive ?? g.now + DAY) + DAY));
  const [guests, setGuests] = useState(1);
  const [kind, setKind] = useState<Stay['kind'] | 'todos'>('todos');
  const [pick, setPick] = useState<Omit<Stay, 'id' | 'status'> | null>(null);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const inTs = Date.parse(inDate + 'T00:00:00Z');
  const outTs = Date.parse(outDate + 'T00:00:00Z');
  const results = outTs > inTs ? searchStays(city, inTs, outTs, guests, kind) : [];
  const mine = g.stays.filter((s) => s.status !== 'concluida' && s.status !== 'cancelada');
  return (
    <div className="stack">
      {mine.length > 0 && (
        <Card title="Minhas reservas" icon={<Hotel size={20} />}>
          {mine.map((s) => (
            <div key={s.id} className="list-item">
              <div className="grow"><div className="bold small">{s.name}</div><div className="tiny muted">{fmtDate(s.checkIn)} a {fmtDate(s.checkOut)} • {nightsOf(s)} noite(s) • {s.guests} hóspede(s) • {s.status}</div></div>
              <span className="gold small">{brl(s.total)}</span>
              {s.status === 'reservada' && <button className="btn sm" onClick={() => run((st) => cancelStay(st, s.id))}>Cancelar</button>}
            </div>
          ))}
        </Card>
      )}
      <Card title="Buscar hospedagem" icon={<Hotel size={20} />} aside={<SimTag />}>
        <div className="grid g2 collapse">
          <div className="field"><label>Cidade</label><select className="input" value={city} onChange={(e) => setCity(e.target.value)}>{CITIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div className="field"><label>Tipo</label><select className="input" value={kind} onChange={(e) => setKind(e.target.value as Stay['kind'] | 'todos')}><option value="todos">Todos</option><option value="hotel">Hotel</option><option value="pousada">Pousada</option><option value="hostel">Hostel</option><option value="apartamento">Apartamento</option></select></div>
        </div>
        <div className="grid g3 collapse mt">
          <div className="field"><label>Entrada</label><input className="input" type="date" value={inDate} min={dayKey(g.now)} onChange={(e) => setIn(e.target.value)} /></div>
          <div className="field"><label>Saída</label><input className="input" type="date" value={outDate} min={inDate} onChange={(e) => setOut(e.target.value)} /></div>
          <div className="field"><label>Hóspedes</label><select className="input" value={guests} onChange={(e) => setGuests(Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select></div>
        </div>
        <p className="tiny dim">Dormir em outra cidade sem hospedagem reduz muito a recuperação de sono e energia.</p>
        <div className="list">
          {results.map((r) => (
            <div key={r.name} className="list-item">
              <span style={{ fontSize: 22 }}>{{ hotel: '🏨', pousada: '🏡', hostel: '🛏️', apartamento: '🏢' }[r.kind]}</span>
              <div className="grow" style={{ minWidth: 0 }}><div className="bold small ellipsis">{r.name}</div><div className="tiny muted">{r.neighborhood} • {r.distanceKm} km do estádio • ⭐ {r.rating} • {brl(r.nightly)}/noite</div></div>
              <div className="right"><div className="gold bold small">{brl(r.total)}</div><button className="btn sm primary" onClick={() => setPick(r)}>Reservar</button></div>
            </div>
          ))}
        </div>
      </Card>
      {pick && (
        <Modal title="Confirmar hospedagem" onClose={() => setPick(null)}>
          <p className="bold">{pick.name}</p>
          <p className="small muted">{fmtDate(pick.checkIn)} (14h) a {fmtDate(pick.checkOut)} (11h) • {nightsOf(pick)} noite(s) • {pick.guests} hóspede(s) • {pick.neighborhood}</p>
          <PayPicker value={pay} onChange={setPay} amount={pick.total} />
          <button className="btn primary block mt" onClick={() => { if (run((s) => bookStay(s, pick, pay))) setPick(null); }}>Reservar por {brl(pick.total)}</button>
        </Modal>
      )}
    </div>
  );
}

// ---------- Carro e aplicativos ----------

function CarAndApps() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [buy, setBuy] = useState<string | null>(null);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const car = g.car;
  return (
    <div className="stack">
      {car ? (
        <Card title={car.name} icon={<Car size={20} />}>
          <div className="grid g3">
            <Stat label="Combustível" value={`${car.fuel.toFixed(0)}/${car.tank} L`} />
            <Stat label="Estado" value={`${Math.round(car.condition)}%`} tone={car.condition < 40 ? 'bad' : ''} />
            <Stat label="Rodados" value={`${car.km.toLocaleString('pt-BR')} km`} />
          </div>
          <div className="mt"><Bar value={car.condition} tone="auto" /></div>
          <div className="row wrap mt">
            <button className="btn" onClick={() => run((s) => refuel(s))}>⛽ Abastecer ({brl((car.tank - car.fuel) * FUEL_PRICE)})</button>
            <button className="btn" onClick={() => run((s) => maintainCar(s))}>🔧 Revisão</button>
            <button className="btn danger" onClick={() => run((s) => sellCar(s))}>Vender</button>
          </div>
          <p className="tiny dim">Seguro e IPVA entram nas contas mensais. Estacionamento é cobrado ao ir de carro ao estádio.</p>
        </Card>
      ) : <Notice>Você não tem carro. Com carro você pode viajar pela estrada, pagando combustível e pedágios.</Notice>}
      <Card title="Comprar veículo" icon={<Car size={20} />} aside={<SimTag>modelos genéricos</SimTag>}>
        {CARS.map((c) => (
          <div key={c.id} className="list-item">
            <div className="grow"><div className="bold small">{c.name}</div><div className="tiny muted">{c.kmPerL} km/L • tanque {c.tank} L • estado {c.condition}%</div></div>
            <span className="gold small">{brl(c.price)}</span>
            <button className="btn sm primary" onClick={() => setBuy(c.id)}>Comprar</button>
          </div>
        ))}
      </Card>
      <Card title="Aplicativos e transporte urbano" icon={<Route size={20} />}>
        <p className="small muted">Usados automaticamente para ir do terminal/casa até o estádio (você escolhe o meio na compra do ingresso). Valores para um trajeto típico de {STADIUM_BASE_MIN} min:</p>
        <div className="list">
          {URBAN_MODES.map((u) => {
            const c = urbanCost(u.id, STADIUM_BASE_MIN);
            return <div key={u.id} className="list-item small"><span className="grow">{u.name}</span><span className="muted">~{c.minutes} min</span><b className="gold">{brl(c.price)}</b></div>;
          })}
        </div>
      </Card>
      {buy && (
        <Modal title="Comprar carro" onClose={() => setBuy(null)}>
          <p className="bold">{CARS.find((c) => c.id === buy)!.name}</p>
          {car && <p className="small muted">Seu carro atual entra como parte do pagamento.</p>}
          <PayPicker value={pay} onChange={setPay} amount={CARS.find((c) => c.id === buy)!.price} />
          <button className="btn primary block mt" onClick={() => { if (run((s) => buyCar(s, buy, pay))) setBuy(null); }}>Confirmar compra</button>
        </Modal>
      )}
    </div>
  );
}
