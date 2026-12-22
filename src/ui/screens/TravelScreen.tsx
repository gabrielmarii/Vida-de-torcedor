import { venueOf } from '../../engine/world';
import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
const PlacesMapScreen = lazy(() => import('./PlacesMap').then((m) => ({ default: m.PlacesMapScreen })));
import { AlertTriangle, ArrowLeftRight, Landmark, Repeat, CalendarRange, BookOpen, Building2, Bus, Camera, Car, Clock, Gift, Hotel, KeyRound, Globe2, Map as MapIcon, MapPin, Minus, Plane, Plus, Route, Star, Ticket, Users } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { CITIES, cityById, roadKm } from '../../data/cities';
import { clubById } from '../../data/clubs';
import { AIRLINES, BAGGAGE, BUS_CATEGORIES, BUS_COMPANIES, URBAN_MODES } from '../../data/companies';
import { FUEL_PRICE } from '../../data/lifestyle';
import { DAY, HOUR, MIN, WEEKDAYS_SHORT, dateParts, dayKey, fmtDate, fmtDateTime, fmtDuration, fmtTime, fmtWeekdayDate, startOfDay, weekday } from '../../engine/time';
import { brl } from '../../engine/util';
import { planAllRoutes, type PlannedRoute } from '../../engine/allRoutes';
import { IDEAL_REST_HOURS, STADIUM_BASE_MIN, WORKFIT_TONE, caravansFor, carTrip, checkArrival, recommendModes, returnSuggestions, searchBuses, searchFlights, urbanCost, workFit, type WorkFit } from '../../engine/travel';
import { searchStays, nightsOf } from '../../engine/lodging';
import { stayOff, travelOff } from '../../engine/socio';
import { CLASS_MULT, bagPerkDiscount, bookRentalTrip, bookStay, bookTransport, cancelBooking, cancelStay, rebook, transportTotal } from '../../engine/actions';
import { clubFixtures } from '../../engine/league';
import { createRng, hashSeed } from '../../engine/rng';
import type { PayMethod } from '../../engine/finance';
import type { Fixture, GameState, Stay, TransportOption, TravelBooking } from '../../engine/types';
import { CaravanScreen } from './CaravanScreen';
import { FanTripScreen } from './FanTrip';
import { activeCaravans } from '../../engine/caravan';
import { BrandMark, Card, Empty, GroupTabs, Modal, Notice, PayPicker, PeoplePicker, SimTag, Stat, usePaged } from '../components/ui';
import type { BrandKind } from '../logos';
import { Sightseeing } from './Sightseeing';
import { DayTrips, Highlights } from './Destinations';
import { DreamStadiums } from './DreamStadiums';
import { TripPlanner } from './TripPlanner';
import { Eurotrip } from './Eurotrip';
import { SeasonPassScreen } from './SeasonPassScreen';
import { activePass } from '../../engine/seasonPass';
import { Abroad, IntlNotice } from './Abroad';
import { AccessPicker, GroupScreen, MilesScreen, PassportScreen, TerminalsScreen } from './Voyage';
import { ensureDream } from '../../engine/dream';
import { awardQuote, busVouchers, connectionInfo, ensureVoyage, perksFor } from '../../engine/voyage';
import { BUS_VOUCHER_CAP } from '../../data/loyalty';
import { airportInfo, busStationInfo } from '../../data/terminals';
import type { AccessMode } from '../../engine/types';
import { scheduledVisits } from '../../engine/tourism';
import { BoardingCardModal, CheckInModal, CompareModal, InsuranceModal, PreparoScreen, StayGalleryModal } from './TripExtras';
import { insuranceOf, nextTripChecklist, seatLabel, stayProfile } from '../../engine/tripExtras';
import { CarRental, GROUP_EMOJI, RentalBadge, type RentPrefill } from './CarRental';
import { PICKUP_MIN, placeForArrival, placeKey, placeLabel, rentalPlaces, rentalPrice, rentalsFor, searchRentals, type RentalQuote } from '../../engine/rental';
import { RENTAL_COMPANIES, RENTAL_GROUPS } from '../../data/rentals';
import { CAR_KMH, CAR_STOP_KINDS, TIRING_STRETCH_MIN, carRoadStops, carStopKind, carStopSlots, longestStretchMin, nextRoadStop, stopsMinutes, type CarStopPick } from '../../engine/roadStops';
import { BUS_STOP_MENU } from '../../engine/roadStopsRun';
import { TripMap, TripMapModal } from '../components/TripMap';
import { TripCrewBox } from '../components/TripCrewBox';
import { GroupPayBox, effectiveGroup, groupPayNow, initialGroupPay } from '../components/GroupPay';
import { canHold } from '../../engine/groupPay';
import { Garage } from './Garage';
import { carTripBlock, rangeKm, unitOf } from '../../engine/carUse';

type Sub = 'planejar' | 'batevolta' | 'imperdiveis' | 'sonhos' | 'roteiro' | 'minhas' | 'passeios' | 'hospedagem' | 'aluguel' | 'exterior' | 'passaporte' | 'milhas' | 'grupo' | 'terminais' | 'carro' | 'mapa' | 'passe' | 'eurotrip' | 'caravana' | 'tour' | 'preparo';
type Mode = 'aviao' | 'onibus' | 'carro' | 'caravana';

const MODE_ICON = { aviao: '✈️', onibus: '🚌', carro: '🚗', caravana: '🚐' };

export function TravelScreen() {
  const nav = useNav();
  const g = useGame((s) => s.game)!;
  const [sub, setSub] = useState<Sub>((nav.sub as Sub) ?? 'planejar');
  const upcomingTrips = g.bookings.filter((b) => b.status === 'confirmada' || b.status === 'em-andamento' || b.status === 'remarcar').length;
  const activeStays = g.stays.filter((st) => st.status === 'reservada' || st.status === 'ativa').length;
  const [tourCity, setTourCity] = useState<string | undefined>(nav.params.city);
  const tours = scheduledVisits(g).length;
  const openTours = (cityId: string) => { setTourCity(cityId); setSub('passeios'); window.scrollTo({ top: 0 }); };
  const [rent, setRent] = useState<RentPrefill | undefined>(nav.params.rentCity ? { cityId: nav.params.rentCity } : undefined);
  const openRent = (p: RentPrefill) => { setRent(p); setSub('aluguel'); window.scrollTo({ top: 0 }); };
  const rentals = (g.rentals ?? []).filter((r) => r.status === 'reservada' || r.status === 'ativa').length;
  const [dayCity, setDayCity] = useState<string | undefined>(nav.params.dayCity);
  const openDayTrip = (cityId: string) => { setDayCity(cityId); setSub('batevolta'); window.scrollTo({ top: 0 }); };
  const [planFor, setPlanFor] = useState<{ cityId: string; nights: number } | undefined>(nav.params.planCity ? { cityId: nav.params.planCity, nights: 3 } : undefined);
  const openPlan = (cityId: string, nights: number) => { setPlanFor({ cityId, nights }); setSub('roteiro'); window.scrollTo({ top: 0 }); };
  const [gameFix, setGameFix] = useState<string | undefined>(nav.params.fixture);
  const openGame = (fixtureId: string) => { setGameFix(fixtureId); setSub('planejar'); window.scrollTo({ top: 0 }); };
  const dayTrips = (g.dayTrips ?? []).filter((t) => t.status === 'marcado').length;
  const TRAVEL_GROUPS: { id: string; label: string; ids: Sub[] }[] = [
    { id: 'p', label: '✈️ Passagens', ids: ['planejar', 'caravana', 'passe', 'batevolta', 'minhas', 'preparo', 'grupo'] },
    { id: 'r', label: '🧭 Roteiros', ids: ['roteiro', 'eurotrip', 'imperdiveis', 'sonhos', 'passeios', 'tour', 'mapa'] },
    { id: 'h', label: '🏨 Estadia e carro', ids: ['hospedagem', 'aluguel', 'carro'] },
    { id: 'd', label: '🛂 Documentos', ids: ['exterior', 'passaporte', 'milhas', 'terminais'] },
  ];
  const tabs: { id: Sub; label: string; icon: typeof Plane; badge?: number }[] = [
    { id: 'planejar', label: 'Passagens', icon: Plane },
    { id: 'caravana', label: 'Minha caravana', icon: Bus, badge: activeCaravans(g).length },
    { id: 'passe', label: 'Passe e lote', icon: Ticket, badge: activePass(g) ? 1 : 0 },
    { id: 'batevolta', label: 'Bate e volta', icon: Repeat, badge: dayTrips },
    { id: 'imperdiveis', label: 'Imperdíveis', icon: Landmark },
    { id: 'sonhos', label: 'Estádio dos sonhos', icon: Star, badge: ensureDream(g).wishes.length },
    { id: 'roteiro', label: 'Planejar viagem', icon: CalendarRange, badge: (g.tripPlans ?? []).filter((p) => p.status === 'reservado' || p.status === 'em-viagem').length },
    { id: 'eurotrip', label: 'Eurotrip', icon: Globe2, badge: (g.euroTrips ?? []).filter((p) => p.status === 'reservado' || p.status === 'em-viagem').length },
    { id: 'minhas', label: 'Minhas viagens', icon: Route, badge: upcomingTrips },
    { id: 'preparo', label: 'Preparo', icon: BookOpen, badge: nextTripChecklist(g)?.pending ?? 0 },
    { id: 'mapa', label: 'Meu mapa', icon: MapIcon },
    { id: 'tour', label: 'Estádios históricos', icon: Landmark },
    { id: 'passeios', label: 'Passeios', icon: Camera, badge: tours },
    { id: 'hospedagem', label: 'Hospedagem', icon: Hotel, badge: activeStays },
    { id: 'aluguel', label: 'Aluguel de carro', icon: KeyRound, badge: rentals },
    { id: 'exterior', label: 'Exterior', icon: Globe2 },
    { id: 'passaporte', label: 'Passaporte', icon: BookOpen },
    { id: 'milhas', label: 'Milhas', icon: Gift },
    { id: 'grupo', label: 'Em grupo', icon: Users, badge: ensureVoyage(g).plans.filter((p) => p.status === 'aberto').length },
    { id: 'terminais', label: 'Terminais', icon: Building2 },
    { id: 'carro', label: 'Garagem', icon: Car },
  ];
  return (
    <div className="stack">
      <div className="travel-head">
        <div>
          <h2>Viagens</h2>
          <div className="small muted">Passagens, hotéis e estrada para seguir o time onde ele for.</div>
        </div>
        <SimTag>companhias reais • preços simulados</SimTag>
      </div>
      <GroupTabs value={sub} onChange={(v) => setSub(v)} groups={TRAVEL_GROUPS.map((g) => ({ id: g.id, label: g.label, items: g.ids.map((id) => { const t = tabs.find((x) => x.id === id)!; return { id, label: t.label, badge: t.badge }; }) }))} />
      {sub === 'planejar' && <Planner key={`${nav.params.plan ?? 'livre'}-${gameFix ?? ''}`} initialFixture={gameFix} initialCompanion={nav.params.companion} planId={nav.params.plan} />}
      {sub === 'caravana' && <CaravanScreen />}
      {sub === 'tour' && <FanTripScreen />}
      {sub === 'passe' && <SeasonPassScreen />}
      {sub === 'batevolta' && <DayTrips key={dayCity ?? 'livre'} initialCity={dayCity} onTours={openTours} onPlan={openPlan} />}
      {sub === 'imperdiveis' && <Highlights onTours={openTours} onPlan={openPlan} onDayTrip={openDayTrip} onDocs={() => { setSub('exterior'); window.scrollTo({ top: 0 }); }} />}
      {sub === 'sonhos' && <DreamStadiums onTours={openTours} onPlan={openPlan} onDayTrip={openDayTrip} onDocs={() => { setSub('exterior'); window.scrollTo({ top: 0 }); }} onGame={openGame} />}
      {sub === 'roteiro' && <TripPlanner key={planFor ? `${planFor.cityId}-${planFor.nights}` : 'livre'} initialCity={planFor} onRent={openRent} onTours={openTours} />}
      {sub === 'eurotrip' && <Eurotrip />}
      {sub === 'mapa' && <Suspense fallback={<div className="small muted">Carregando mapa…</div>}><PlacesMapScreen /></Suspense>}
      {sub === 'preparo' && <PreparoScreen onGo={(id) => { setSub(id as Sub); window.scrollTo({ top: 0 }); }} />}
      {sub === 'minhas' && <MyTrips onTours={openTours} onRent={openRent} />}
      {sub === 'passeios' && <Sightseeing key={tourCity ?? 'auto'} initialCity={tourCity} />}
      {sub === 'hospedagem' && <Lodging key={nav.params.plan ?? 'livre'} prefill={nav.params.stayCity ? { city: nav.params.stayCity, inDate: nav.params.stayIn, outDate: nav.params.stayOut, guests: Number(nav.params.stayGuests) || 1, plan: nav.params.plan } : undefined} />}
      {sub === 'aluguel' && <CarRental key={rent ? JSON.stringify(rent) : 'livre'} prefill={rent} />}
      {sub === 'exterior' && <Abroad />}
      {sub === 'passaporte' && <PassportScreen />}
      {sub === 'milhas' && <MilesScreen />}
      {sub === 'grupo' && <GroupScreen />}
      {sub === 'terminais' && <TerminalsScreen />}
      {sub === 'carro' && <CarAndApps />}
    </div>
  );
}

// ---------- Helpers visuais ----------

const termCode = (o: TransportOption, side: 'from' | 'to') => {
  const t = side === 'from' ? o.fromTerminal : o.toTerminal;
  if (o.mode === 'aviao') return t.slice(0, 3);
  return cityById(side === 'from' ? o.fromCity : o.toCity).name;
};

const carrierColor = (o: TransportOption) =>
  o.mode === 'aviao' ? AIRLINES.find((a) => a.name === o.company)?.color ?? 'var(--accent)'
    : o.mode === 'onibus' ? BUS_COMPANIES.find((c) => c.name === o.company)?.color ?? 'var(--accent)'
      : o.mode === 'caravana' ? 'var(--club)' : o.rentalId ? RENTAL_COMPANIES.find((c) => o.company.startsWith(c.name))?.color ?? '#4a6178' : '#4a6178';

/** Empresa da opção de transporte (para achar o logo real). */
const carrierRef = (o: TransportOption): { kind: BrandKind; id: string } | null => {
  const id = o.mode === 'aviao' ? AIRLINES.find((a) => a.name === o.company)?.id
    : o.mode === 'onibus' ? BUS_COMPANIES.find((c) => c.name === o.company)?.id
      : o.rentalId ? RENTAL_COMPANIES.find((c) => o.company.startsWith(c.name))?.id : undefined;
  return id ? { kind: o.mode === 'aviao' ? 'air' : o.mode === 'onibus' ? 'bus' : 'car', id } : null;
};

function Carrier({ o, size = 38 }: { o: TransportOption; size?: number }) {
  const al = AIRLINES.find((a) => a.name === o.company);
  const label = o.mode === 'aviao' ? al?.code ?? '✈' : o.mode === 'onibus' ? o.company.replace('Viação ', '').slice(0, 2).toUpperCase() : MODE_ICON[o.mode];
  const badge = <span className="carrier" style={{ width: size, height: size, background: carrierColor(o) }}>{label}</span>;
  const ref = carrierRef(o);
  return ref ? <BrandMark kind={ref.kind} id={ref.id} name={o.company} height={size} className="carrier-logo" fallback={badge} /> : badge;
}

function ArrivalBadge({ o, fixture }: { o: TransportOption; fixture: Fixture | null }) {
  if (!fixture || o.toCity !== venueOf(fixture).cityId || o.depart > fixture.kickoff) return null;
  const c = checkArrival(o.arrive, o.transferMin, fixture);
  return <span className={`chip tiny ${c.level === 'ok' ? 'good' : c.level === 'apertado' ? 'warn' : 'bad'}`}>{c.level === 'ok' ? '✓ chega a tempo do jogo' : c.level === 'apertado' ? '⚠ chegada apertada' : '✕ chega após o início'}</span>;
}

/** Cartão de resultado (voo/ônibus) no estilo de app de passagens. */
function TripCard({ o, fixture, onPick, tags = [], fit }: { o: TransportOption; fixture: Fixture | null; onPick: () => void; tags?: string[]; fit?: WorkFit | null }) {
  const g = useGame((s) => s.game)!;
  const past = o.depart <= g.now;
  const days = Math.round((startOfDay(o.arrive) - startOfDay(o.depart)) / DAY);
  const free = o.seatsTotal - o.seatsTaken.length;
  return (
    <button className={`trip-card ${past ? 'past' : ''}`} disabled={past} onClick={onPick} style={{ ['--c' as string]: carrierColor(o) }}>
      <div className="trip-top">
        <Carrier o={o} size={30} />
        <span className="small bold grow ellipsis">{o.company}</span>
        {tags.map((t) => <span key={t} className={`chip tiny ${t === 'Mais barato' ? 'good' : 'gold'}`}>{t}</span>)}
      </div>
      <div className="trip-line">
        <div className="tl-end">
          <b>{fmtTime(o.depart)}</b>
          <span className="ellipsis">{termCode(o, 'from')}</span>
        </div>
        <div className="tl-mid">
          <span className="tiny muted">{fmtDuration((o.arrive - o.depart) / MIN)}</span>
          <div className="tl-track"><i /><span>{MODE_ICON[o.mode]}</span><i /></div>
          <span className={`tiny ${o.stops.length ? 'warn' : 'good'}`}>{o.mode === 'aviao' ? (o.legs.length > 1 ? `1 conexão • ${o.legs[0].to}` : 'Direto') : o.stops.length ? `${o.stops.length} parada(s)` : 'Direto'}</span>
        </div>
        <div className="tl-end right">
          <b>{fmtTime(o.arrive)}{days > 0 && <sup className="warn">+{days}</sup>}</b>
          <span className="ellipsis">{termCode(o, 'to')}</span>
        </div>
      </div>
      <div className="trip-foot">
        <span className="tiny muted ellipsis grow">{o.category}{o.mode === 'onibus' ? '' : ` • ${o.code}`}{free < 15 ? ` • só ${free} lugares` : ''}</span>
        <ArrivalBadge o={o} fixture={fixture} />
        {fit && <span className={`chip tiny ${WORKFIT_TONE[fit.level]}`} title={fit.detail}>💼 {fit.label}</span>}
        <span className="trip-price"><small>por pessoa</small>{brl(o.price)}</span>
      </div>
    </button>
  );
}

// ---------- Planejador ----------

/** Máximo de pessoas numa compra de passagem (você + 9). */
const MAX_PAX = 5000;

function Planner({ initialFixture, initialCompanion, planId }: { initialFixture?: string; initialCompanion?: string; planId?: string }) {
  const g = useGame((s) => s.game)!;
  const my = g.character.clubId;
  const fixtures = clubFixtures(g.league, my).filter((f) => !f.played && f.kickoff > g.now).slice(0, 10);
  const [fixtureId, setFixtureId] = useState<string>(initialFixture ?? '');
  const fixture = g.league.fixtures.find((f) => f.id === fixtureId) ?? null;
  const [from, setFrom] = useState(g.location.cityId);
  const [to, setTo] = useState(fixture ? venueOf(fixture).cityId : CITIES.find((c) => c.id !== g.location.cityId)!.id);
  const [goDate, setGoDate] = useState(dayKey(fixture ? fixture.kickoff - (roadKm(g.location.cityId, venueOf(fixture).cityId) > 600 ? DAY : 0) : g.now + 2 * DAY));
  const [backDate, setBackDate] = useState(fixture ? dayKey(fixture.kickoff + DAY) : '');
  const [mode, setMode] = useState<Mode>(() => {
    const rec = recommendModes(g.location.cityId, fixture ? venueOf(fixture).cityId : to);
    return rec.primary === 'onibus' ? 'onibus' : rec.primary === 'carro' ? (g.car ? 'carro' : 'onibus') : 'aviao';
  });
  const initialIds = (initialCompanion ?? '').split(',').filter((id) => id && g.people.some((p) => p.id === id)).slice(0, MAX_PAX - 1);
  const [pax, setPax] = useState(1 + initialIds.length);
  const [companions, setCompanions] = useState<string[]>(initialIds);
  const plan = planId ? ensureVoyage(g).plans.find((p) => p.id === planId) : undefined;
  const [want, setWant] = useState<string | null>(null);

  const pickFixture = (id: string) => {
    setFixtureId(id);
    const f = g.league.fixtures.find((x) => x.id === id);
    if (!f) return;
    const dest = venueOf(f).cityId;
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
  const today = dayKey(g.now);
  const fc = cityById(from);
  const tc = cityById(to);

  // "a partir de" para cada meio de transporte
  const summary = useMemo(() => {
    if (from === to) return null;
    const fl = searchFlights(from, to, goTs, g.now);
    const bu = searchBuses(from, to, goTs, g.now);
    const minP = (l: TransportOption[]) => (l.length ? Math.min(...l.map((o) => o.price)) : null);
    const minD = (l: TransportOption[]) => (l.length ? Math.min(...l.map((o) => o.arrive - o.depart)) / MIN : null);
    const car = carTrip(g, from, to, goTs + 8 * HOUR);
    const cv = fixture ? caravansFor(g, fixture) : [];
    // sem carro próprio: estimativa com o carro alugado mais barato (econômico)
    let rent: number | null = null;
    const place = rentalPlaces(from).find((p) => p.kind === 'loja') ?? rentalPlaces(from)[0];
    if (!g.car && place) {
      const back = backTs ? backTs + 20 * HOUR : goTs + 8 * HOUR + car.durationMin * MIN + HOUR;
      const drop = backTs ? place : rentalPlaces(to).find((p) => p.kind === 'loja');
      const q = drop ? searchRentals(place, drop, goTs + 7 * HOUR, back, g.now).filter((x) => x.available) : [];
      if (q.length) rent = Math.min(...q.map((x) => rentalPrice(x, place, { protection: 'basica', extraDriver: false }).total)) + car.fuel + car.tolls * (backTs ? 2 : 1) + (backTs ? car.fuel : 0);
    }
    return {
      aviao: { price: minP(fl), dur: minD(fl), n: fl.length },
      onibus: { price: minP(bu), dur: minD(bu), n: bu.length },
      carro: { price: g.car ? car.fuel + car.tolls : rent, dur: car.durationMin, n: g.car || rent !== null ? 1 : 0, rented: !g.car },
      caravana: { price: minP(cv), dur: minD(cv), n: cv.length },
    };
  }, [from, to, goTs, backTs, dayKey(g.now), fixture?.id, !!g.car]); // eslint-disable-line react-hooks/exhaustive-deps

  const MODES: { id: Mode; name: string; icon: typeof Plane }[] = [
    { id: 'aviao', name: 'Avião', icon: Plane },
    { id: 'onibus', name: 'Ônibus', icon: Bus },
    { id: 'carro', name: 'Carro', icon: Car },
    { id: 'caravana', name: 'Caravana', icon: Users },
  ];

  return (
    <div className="stack">
      <div className="search-hero">
        <div className="field">
          <label>⚽ Seguir um jogo do {clubById(my).short}</label>
          <select className="input" value={fixtureId} onChange={(e) => pickFixture(e.target.value)}>
            <option value="">Viagem livre (sem jogo)</option>
            {fixtures.map((f) => <option key={f.id} value={f.id}>{clubById(f.home).short} x {clubById(f.away).short} • {fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)} • {cityById(venueOf(f).cityId).name}</option>)}
          </select>
        </div>
        <div className="route-box">
          <label className="route-end">
            <span className="tiny muted upper">De</span>
            <b className="ellipsis">{fc.name}</b>
            <span className="tiny muted ellipsis">{fc.state} • {fc.airports.map((a) => a.code).join(' · ')}</span>
            <select value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Origem">{CITIES.map((c) => <option key={c.id} value={c.id}>{c.name} – {c.state}</option>)}</select>
          </label>
          <button className="swap" onClick={() => { setFrom(to); setTo(from); }} aria-label="Inverter origem e destino"><ArrowLeftRight size={16} /></button>
          <label className="route-end right">
            <span className="tiny muted upper">Para</span>
            <b className="ellipsis">{tc.name}</b>
            <span className="tiny muted ellipsis">{tc.state} • {tc.airports.map((a) => a.code).join(' · ')}</span>
            <select value={to} onChange={(e) => setTo(e.target.value)} aria-label="Destino">{CITIES.map((c) => <option key={c.id} value={c.id}>{c.name} – {c.state}</option>)}</select>
          </label>
        </div>
        <div className="date-row">
          <label className="date-tile">
            <span className="tiny muted upper">Ida</span>
            <b>{fmtWeekdayDate(goTs)}</b>
            <input type="date" value={goDate} min={today} onChange={(e) => e.target.value && setGoDate(e.target.value)} />
          </label>
          <label className="date-tile">
            <span className="tiny muted upper">Volta</span>
            <b>{backTs ? fmtWeekdayDate(backTs) : 'Só ida'}</b>
            <input type="date" value={backDate} min={goDate} onChange={(e) => setBackDate(e.target.value)} />
          </label>
          <div className="date-tile pax">
            <span className="tiny muted upper">Pessoas</span>
            <div className="stepper">
              <button onClick={() => { const n = Math.max(1, pax - 1); setPax(n); setCompanions(companions.slice(0, n - 1)); }} aria-label="Menos"><Minus size={14} /></button>
              <b>{pax}</b>
              <button onClick={() => setPax(Math.min(MAX_PAX, pax + 1))} aria-label="Mais"><Plus size={14} /></button>
              <button onClick={() => setPax(Math.min(MAX_PAX, pax + 10))} aria-label="Mais 10">+10</button>
            </div>
          </div>
        </div>
        {backDate && <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => setBackDate('')}>Remover volta</button>}
        {plan && <div className="tiny" style={{ color: 'var(--gold)' }}>👥 Plano em grupo: {plan.title} • {companions.length} amigo(s) que toparam já selecionados.</div>}
        <div className="field"><label>Quem vai com você</label><TripCrewBox ctx={{ start: goTs, end: backTs, cityId: to, perHead: Math.round(roadKm(from, to) * (mode === 'aviao' ? 0.5 : 0.22) + 80), split: true, fixtureId: fixtureId || null }} value={companions} onChange={(v) => { setCompanions(v); setPax(Math.max(1, 1 + v.length)); }} max={MAX_PAX - 1} /></div>
      </div>

      {from === to && <Notice tone="warn">Origem e destino iguais. Para ir ao estádio na mesma cidade, escolha o transporte urbano na compra do ingresso.</Notice>}

      {from !== to && summary && (
        <>
          <IntlNotice from={from} to={to} when={goTs} />
          <div className="reco">
            <span className="reco-ico">🧠</span>
            <div className="grow">
              <div className="small bold">{rec.text}</div>
              <div className="tiny muted">{km} km de estrada{fixture ? ` • jogo ${fmtWeekdayDate(fixture.kickoff)} às ${fmtTime(fixture.kickoff)} no ${venueOf(fixture).stadium}` : ''}</div>
            </div>
          </div>
          {!backDate && g.job && from === g.character.homeCityId && (
            <div className="reco">
              <span className="reco-ico">💼</span>
              <div className="grow">
                <div className="small bold">Adicione a volta</div>
                <div className="tiny muted">Eu sugiro horários que te deixam em casa {IDEAL_REST_HOURS}h antes do trabalho, e mostro as opções mais apertadas com o risco de cada uma.</div>
              </div>
              <button className="btn sm" onClick={() => setBackDate(dayKey((fixture ? fixture.kickoff : goTs) + DAY))}>+ Volta</button>
            </div>
          )}
          <AllRoutes from={from} to={to} goTs={goTs} backTs={backTs} fixture={fixture} pax={pax} onPick={(r) => {
            if (r.mode === 'caravana') { setMode('caravana'); return; }
            setMode(r.mode);
            if (r.mode !== 'carro') setWant(r.go.id);
          }} />
          <div className="mode-cards">
            {MODES.map((m) => {
              const info = summary[m.id];
              const off = info.n === 0;
              return (
                <button key={m.id} className={`mode-card ${mode === m.id ? 'on' : ''} ${off ? 'off' : ''}`} onClick={() => setMode(m.id)}>
                  <m.icon size={20} />
                  <b>{m.name}</b>
                  <span className="tiny">{off ? (m.id === 'carro' ? 'sem carro' : m.id === 'caravana' ? (fixture ? 'indisponível' : 'escolha um jogo') : 'sem opções') : m.id === 'carro' && 'rented' in info && info.rented ? `alugado ~${brl(info.price!)}` : `a partir de ${brl(info.price!)}`}</span>
                  {!off && info.dur && <span className="tiny muted"><Clock size={10} /> {fmtDuration(info.dur)}</span>}
                  {rec.primary === m.id && <i className="rec-flag">indicado</i>}
                </button>
              );
            })}
          </div>
          {(mode === 'aviao' || mode === 'onibus') && (
            <Results mode={mode} from={from} to={to} date={goTs} back={backTs} pax={pax} companions={companions} fixture={fixture} planId={planId} want={want} onDate={(t) => setGoDate(dayKey(t))} onBack={(t) => setBackDate(dayKey(t))} />
          )}
          {mode === 'carro' && <CarPlan from={from} to={to} date={goTs} back={backTs} companions={companions} fixture={fixture} />}
          {mode === 'caravana' && <Caravans fixture={fixture} pax={pax} companions={companions} planId={planId} />}
        </>
      )}
    </div>
  );
}

/** Todos os roteiros possíveis, já calculados: ida, volta e encaixe com o trabalho. */
function AllRoutes({ from, to, goTs, backTs, fixture, pax, onPick }: { from: string; to: string; goTs: number; backTs: number | null; fixture: Fixture | null; pax: number; onPick: (r: PlannedRoute) => void }) {
  const g = useGame((s) => s.game)!;
  const [open, setOpen] = useState(true);
  const [all, setAll] = useState(false);
  const [cmp, setCmp] = useState<string[]>([]);
  const [showCmp, setShowCmp] = useState(false);
  const routes = useMemo(() => planAllRoutes(g, from, to, goTs, backTs, fixture, pax), [from, to, goTs, backTs, fixture?.id, pax, dayKey(g.now), !!g.car, g.job?.title]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!routes.length) return null;
  const shown = all ? routes : routes.slice(0, 5);
  return (
    <div className="ret-box" data-testid="all-routes">
      <div className="row between" style={{ gap: 8 }}>
        <b className="small">🧭 Todos os roteiros ({routes.length})</b>
        <button className="btn ghost sm" onClick={() => setOpen(!open)}>{open ? 'Recolher' : 'Ver'}</button>
      </div>
      {open && <div className="tiny muted">{backTs ? 'Ida e volta' : 'Só ida'} • valores por pessoa{g.job && backTs ? ` • meta: em casa ${IDEAL_REST_HOURS}h antes do trabalho` : ''}. Toque para reservar.</div>}
      {open && shown.map((r) => {
        const tone = r.fit ? WORKFIT_TONE[r.fit.level] : 'good';
        return (
          <div key={r.id} className="row" style={{ gap: 4, alignItems: 'stretch' }}>
          <label className="te-pick" title="Comparar" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label="Comparar roteiro" checked={cmp.includes(r.id)} onChange={() => setCmp(cmp.includes(r.id) ? cmp.filter((x) => x !== r.id) : [...cmp, r.id].slice(-3))} /></label>
          <button className={`ret-row ${tone}`} style={{ flex: 1 }} onClick={() => onPick(r)}>
            <span className="ret-tag">{r.title}{r.rented ? ' alugado' : ''}</span>
            <span className="ret-main">
              <b>{fmtShort(r.go.depart)} {fmtTime(r.go.depart)} → {fmtTime(r.go.arrive)}{r.back ? ` • volta ${fmtShort(r.back.depart)} ${fmtTime(r.back.depart)} → ${fmtTime(r.back.arrive)}` : ''}</b>
              <span className="tiny muted">{r.go.company}{r.back && r.back.company !== r.go.company ? ` / ${r.back.company}` : ''} • {brl(r.perPerson)} • {fmtDuration(r.travelMin)} na estrada/ar</span>
              {r.arrival && <span className="tiny">{r.arrival.message}</span>}
              {r.fit && <span className="tiny">{r.fit.detail}</span>}
              {r.tags.length > 0 && <span className="tiny">{r.tags.join(' • ')}</span>}
            </span>
            {r.fit && <span className={`chip tiny ${tone}`}>{r.fit.label}</span>}
          </button>
          </div>
        );
      })}
      {open && cmp.length >= 2 && (
        <div className="te-cmp-bar"><span className="small">{cmp.length} roteiros marcados</span><span className="row" style={{ gap: 6 }}><button className="btn ghost sm" onClick={() => setCmp([])}>Limpar</button><button className="btn primary sm" data-testid="compare-btn" onClick={() => setShowCmp(true)}>⚖️ Comparar lado a lado</button></span></div>
      )}
      {showCmp && <CompareModal routes={routes.filter((r) => cmp.includes(r.id))} pax={pax} onClose={() => setShowCmp(false)} />}
      {open && routes.length > 5 && <button className="btn ghost sm" onClick={() => setAll(!all)}>{all ? 'Mostrar menos' : `Ver os outros ${routes.length - 5}`}</button>}
    </div>
  );
}

type Sort = 'horario' | 'preco' | 'rapido';

function Results({ mode, from, to, date, back, pax, companions, fixture, planId, want, onDate, onBack }: { mode: 'aviao' | 'onibus'; from: string; to: string; date: number; back: number | null; pax: number; companions: string[]; fixture: Fixture | null; planId?: string; want?: string | null; onDate: (t: number) => void; onBack: (t: number) => void }) {
  const g = useGame((s) => s.game)!;
  const [carrier, setCarrier] = useState('todas');
  const [cat, setCat] = useState('todas');
  const [sort, setSort] = useState<Sort>('horario');
  const [leg, setLeg] = useState<'ida' | 'volta'>('ida');
  const fitOf = (o: TransportOption) => { const f = workFit(g, o); return leg === 'volta' || f?.level === 'perde' ? f : null; };
  const [pick, setPick] = useState<TransportOption | null>(null);
  const day = dayKey(g.now);
  const search = mode === 'aviao' ? searchFlights : searchBuses;
  const carriers = mode === 'aviao' ? AIRLINES.map((a) => ({ id: a.id, kind: 'air' as const, name: a.name, color: a.color, short: a.name.split(' ')[0] })) : BUS_COMPANIES.map((c) => ({ id: c.id, kind: 'bus' as const, name: c.name, color: c.color, short: c.name.replace('Viação ', '') }));

  // faixa de datas com o menor preço de cada dia
  const strip = useMemo(() => {
    const start = Math.max(startOfDay(g.now), date - 3 * DAY);
    return Array.from({ length: 7 }, (_, i) => {
      const d = start + i * DAY;
      const l = search(from, to, d, g.now).filter((o) => o.depart > g.now);
      return { d, min: l.length ? Math.min(...l.map((o) => o.price)) : null };
    });
  }, [mode, from, to, date, day]); // eslint-disable-line react-hooks/exhaustive-deps
  const cheapestDay = Math.min(...strip.filter((x) => x.min !== null).map((x) => x.min!));

  const list = useMemo(() => {
    const raw = leg === 'ida' ? search(from, to, date, g.now) : back ? search(to, from, back, g.now) : [];
    return raw.filter((o) => (carrier === 'todas' || o.company === carrier) && (cat === 'todas' || o.category === cat));
  }, [mode, from, to, date, back, leg, carrier, cat, day]); // eslint-disable-line react-hooks/exhaustive-deps
  const avail = list.filter((o) => o.depart > g.now);
  const cheapest = avail.length ? avail.reduce((a, b) => (b.price < a.price ? b : a)).id : null;
  const fastest = avail.length ? avail.reduce((a, b) => (b.arrive - b.depart < a.arrive - a.depart ? b : a)).id : null;
  const sorted = [...list].sort((a, b) => (sort === 'preco' ? a.price - b.price : sort === 'rapido' ? (a.arrive - a.depart) - (b.arrive - b.depart) : a.depart - b.depart));
  const [shownOpts, moreOpts] = usePaged(sorted, 10, `${mode}|${from}|${to}|${date}|${sort}`);
  const backHome = !!back && from === g.character.homeCityId && !!g.job;
  useEffect(() => {
    if (!want) return;
    const o = search(from, to, date, g.now).find((x) => x.id === want);
    if (o) { setLeg('ida'); setPick(o); }
  }, [want]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="stack">
      {back && (
        <div className="seg" style={{ alignSelf: 'flex-start' }}>
          <button className={leg === 'ida' ? 'on' : ''} onClick={() => setLeg('ida')}>Ida • {fmtShort(date)}</button>
          <button className={leg === 'volta' ? 'on' : ''} onClick={() => setLeg('volta')}>Volta • {fmtShort(back)}</button>
        </div>
      )}
      {backHome && leg === 'ida' && (
        <button className="reco clickable" style={{ textAlign: 'left' }} onClick={() => setLeg('volta')}>
          <span className="reco-ico">🏠</span>
          <div className="grow"><div className="small bold">Volta sugerida para o trabalho</div><div className="tiny muted">Toque para ver os horários que te deixam em casa {IDEAL_REST_HOURS}h antes do expediente.</div></div>
        </button>
      )}
      {leg === 'volta' && back && <ReturnAdvisor list={list} mode={mode} from={from} to={to} go={date} back={back} onPick={setPick} onBack={onBack} />}
      {leg === 'ida' && (
        <div className="date-strip">
          {strip.map((x) => (
            <button key={x.d} className={`${startOfDay(date) === x.d ? 'on' : ''} ${x.min === cheapestDay ? 'cheap' : ''}`} onClick={() => onDate(x.d)}>
              <span className="tiny">{WEEKDAYS_SHORT[weekday(x.d)]}</span>
              <b>{dateParts(x.d).d}</b>
              <span className="tiny">{x.min ? brl(x.min) : '—'}</span>
            </button>
          ))}
        </div>
      )}
      <div className="filter-row">
        {(['horario', 'preco', 'rapido'] as Sort[]).map((s) => (
          <button key={s} className={`chip ${sort === s ? 'on' : ''}`} onClick={() => setSort(s)}>{s === 'horario' ? 'Horário' : s === 'preco' ? 'Mais barato' : 'Mais rápido'}</button>
        ))}
        <span className="filter-sep" />
        <button className={`chip ${carrier === 'todas' ? 'on' : ''}`} onClick={() => setCarrier('todas')}>Todas</button>
        {carriers.map((c) => (
          <button key={c.name} className={`chip ${carrier === c.name ? 'on' : ''}`} onClick={() => setCarrier(carrier === c.name ? 'todas' : c.name)}>
            <BrandMark kind={c.kind} id={c.id} name={c.name} height={18} fallback={<><i className="dot" style={{ background: c.color }} />{c.short}</>} />
          </button>
        ))}
        {mode === 'onibus' && (
          <select className="chip" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Tipo de ônibus">
            <option value="todas">Todo tipo</option>
            {BUS_CATEGORIES.map((c) => <option key={c.id}>{c.name}</option>)}
          </select>
        )}
      </div>
      <div className="small muted">
        {list.length} {mode === 'aviao' ? 'voo(s)' : 'horário(s)'} • {leg === 'ida' ? `${cityById(from).name} → ${cityById(to).name}` : `${cityById(to).name} → ${cityById(from).name}`}
        {mode === 'onibus' && ` • saída: ${cityById(leg === 'ida' ? from : to).busStation}`}
      </div>
      {sorted.length === 0 && <Card><Empty>{mode === 'aviao' ? 'Nenhum voo para esse trecho/filtro. Tente outra data ou companhia.' : 'Nenhuma linha encontrada. Para distâncias muito longas ou empresas sem atuação na região, tente avião.'}</Empty></Card>}
      <div className="trip-list">
        {shownOpts.map((o) => (
          <TripCard key={o.id} o={o} fit={fitOf(o)} fixture={leg === 'ida' ? fixture : null} onPick={() => setPick(o)} tags={[...(o.id === cheapest ? ['Mais barato'] : []), ...(o.id === fastest && o.id !== cheapest ? ['Mais rápido'] : [])]} />
        ))}
      </div>
      {moreOpts}
      {pick && <BookingModal option={pick} pax={pax} companions={companions} fixture={leg === 'ida' ? fixture : null} planId={planId} onClose={() => setPick(null)} />}
    </div>
  );
}

/** Painel que compara as voltas com a escala de trabalho. */
function ReturnAdvisor({ list, mode, from, to, go, back, onPick, onBack }: { list: TransportOption[]; mode: 'aviao' | 'onibus'; from: string; to: string; go: number; back: number; onPick: (o: TransportOption) => void; onBack: (t: number) => void }) {
  const g = useGame((s) => s.game)!;
  const sug = returnSuggestions(g, list);
  const search = mode === 'aviao' ? searchFlights : searchBuses;
  const day = dayKey(g.now);
  // se não houver volta ideal na data escolhida, procura nos dias anteriores
  const earlier = useMemo(() => {
    if (sug.latestIdeal || !g.job) return null;
    for (let d = 1; d <= 2; d++) {
      const t = back - d * DAY;
      if (t < startOfDay(g.now) || t < startOfDay(go)) break;
      const alt = returnSuggestions(g, search(to, from, t, g.now)).latestIdeal;
      if (alt) return { t, o: alt.o, fit: alt.fit };
    }
    return null;
  }, [back, go, mode, from, to, day, !!sug.latestIdeal]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!g.job) return <Notice tone="good">💼 Você está sem emprego: pode voltar no horário que quiser.</Notice>;
  if (from !== g.character.homeCityId) return null;
  const Row = ({ o, fit, tag }: { o: TransportOption; fit: WorkFit; tag: string }) => (
    <button className={`ret-row ${WORKFIT_TONE[fit.level]}`} onClick={() => onPick(o)}>
      <span className="ret-tag">{tag}</span>
      <span className="ret-main">
        <b>{fmtTime(o.depart)} → {fmtTime(o.arrive)}</b> <span className="tiny muted">{o.company} • {brl(o.price)}</span>
        <span className="tiny">{fit.detail}</span>
      </span>
      <span className={`chip tiny ${WORKFIT_TONE[fit.level]}`}>{fit.label}</span>
    </button>
  );
  return (
    <div className="ret-box">
      <div className="row between" style={{ gap: 8 }}>
        <b className="small">🏠 Volta x trabalho</b>
        <span className="tiny muted">meta: em casa {IDEAL_REST_HOURS}h antes do expediente</span>
      </div>
      {sug.latestIdeal && <Row o={sug.latestIdeal.o} fit={sug.latestIdeal.fit} tag="Recomendada" />}
      {sug.cheapestIdeal && <Row o={sug.cheapestIdeal.o} fit={sug.cheapestIdeal.fit} tag="Recomendada mais barata" />}
      {!sug.latestIdeal && sug.any && <div className="tiny warn">Nenhuma volta nesta data te deixa em casa {IDEAL_REST_HOURS}h antes do trabalho.</div>}
      {earlier && (
        <button className="ret-row good" onClick={() => onBack(earlier.t)}>
          <span className="ret-tag">Voltar antes</span>
          <span className="ret-main"><b>{fmtWeekdayDate(earlier.t)} {fmtTime(earlier.o.depart)} → {fmtTime(earlier.o.arrive)}</b><span className="tiny">{earlier.fit.detail} Toque para mudar a data da volta.</span></span>
          <span className="chip tiny good">{earlier.fit.label}</span>
        </button>
      )}
      {sug.tight.length > 0 && <div className="upper tiny muted" style={{ marginTop: 4 }}>Opções mais apertadas</div>}
      {sug.tight.map((x) => <Row key={x.o.id} o={x.o} fit={x.fit} tag={x.fit.level === 'ok' ? 'Pouco sono' : x.fit.level === 'apertado' ? 'Apertada' : 'Arriscada'} />)}
      {sug.lost > 0 && <div className="tiny bad">✕ {sug.lost} horário(s) desta data fazem você perder o trabalho.</div>}
    </div>
  );
}

const fmtShort = (t: number) => `${WEEKDAYS_SHORT[weekday(t)]} ${dateParts(t).d}/${dateParts(t).m}`;

// ---------- Compra ----------

function PassHeader({ o, children }: { o: TransportOption; children?: React.ReactNode }) {
  return (
    <div className="pass" style={{ ['--c' as string]: carrierColor(o) }}>
      <div className="pass-head">
        <Carrier o={o} size={28} />
        <b className="grow ellipsis">{o.company}</b>
        {children}
      </div>
      <div className="pass-route">
        <div><span className={`code ${o.mode === 'aviao' ? '' : 'city'}`}>{termCode(o, 'from')}</span><span className="tiny muted ellipsis">{o.mode === 'aviao' ? o.fromTerminal.slice(6) : o.fromTerminal}</span><b>{fmtTime(o.depart)}</b></div>
        <div className="pass-mid"><span className="tiny muted">{fmtDuration((o.arrive - o.depart) / MIN)}</span><div className="tl-track"><i /><span>{MODE_ICON[o.mode]}</span><i /></div><span className="tiny muted">{o.distanceKm} km</span></div>
        <div className="right"><span className={`code ${o.mode === 'aviao' ? '' : 'city'}`}>{termCode(o, 'to')}</span><span className="tiny muted ellipsis">{o.mode === 'aviao' ? o.toTerminal.slice(6) : o.toTerminal}</span><b>{fmtTime(o.arrive)}</b></div>
      </div>
    </div>
  );
}

function BookingModal({ option: o, pax, companions, fixture, planId, onClose }: { option: TransportOption; pax: number; companions: string[]; fixture: Fixture | null; planId?: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [seats, setSeats] = useState<number[]>([]);
  const [cls, setCls] = useState('Econômica');
  const [bag, setBag] = useState('mochila');
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const [useMiles, setUseMiles] = useState(false);
  const [useVoucher, setUseVoucher] = useState(false);
  const terminalTrip = o.mode === 'aviao' || o.mode === 'onibus';
  const [accessFrom, setAccessFrom] = useState<AccessMode>('app');
  const [accessTo, setAccessTo] = useState<AccessMode>('app');
  const [showTerm, setShowTerm] = useState(false);
  const [gp, setGp] = useState(() => initialGroupPay(companions, planId, o.depart, g.now));
  const perks = o.mode === 'aviao' ? perksFor(g, o.company) : null;
  const conn = connectionInfo(o);
  const full0 = transportTotal(o, pax, cls, bag, seats);
  const bagDisc = bagPerkDiscount(g, o, pax, cls, bag);
  const full = Math.max(0, full0 - bagDisc);
  const socioOff = travelOff(g, fixture?.id);
  const cashAll = socioOff ? Math.round(full * (1 - socioOff)) : full;
  const fare = o.price * (CLASS_MULT[cls] ?? 1) * pax;
  const award = o.mode === 'aviao' ? awardQuote(g, o, pax, fare) : null;
  const milesCash = award ? Math.round(award.tax + Math.max(0, cashAll - Math.round(fare * (1 - socioOff)))) : 0;
  const vouchers = o.mode === 'onibus' ? busVouchers(g, o.company) : 0;
  const voucherOff = useVoucher && vouchers > 0 ? Math.min(cashAll, BUS_VOUCHER_CAP) : 0;
  const total = useMiles && award ? milesCash : cashAll - voucherOff;
  const relevant = fixture && o.toCity === venueOf(fixture).cityId && o.depart < fixture.kickoff ? checkArrival(o.arrive, o.transferMin, fixture) : null;
  const affected = g.tickets.filter((t) => t.status === 'valido').map((t) => g.league.fixtures.find((f) => f.id === t.fixtureId)!).filter((f) => f && venueOf(f).cityId === o.toCity && o.depart < f.kickoff && f.kickoff - o.arrive < 3 * DAY);
  const base = transportTotal(o, pax, cls, 'mochila', []);
  return (
    <Modal title={o.mode === 'aviao' ? 'Sua passagem aérea' : 'Sua passagem de ônibus'} onClose={onClose} wide>
      <div className="grid g2 collapse">
        <div className="stack">
          <PassHeader o={o}><span className="tiny">{fmtWeekdayDate(o.depart)}</span></PassHeader>
          {o.legs.length > 1 && (
            <div className="legs">
              {o.legs.map((l, i) => (
                <div key={i} className="leg">
                  <span className="tiny bold">{l.flight}</span>
                  <span className="small">{l.from} {fmtTime(l.depart)} → {l.to} {fmtTime(l.arrive)}</span>
                  {i < o.legs.length - 1 && <span className="tiny warn">⏱ espera de {fmtDuration((o.legs[i + 1].depart - l.arrive) / MIN)} em {l.to}</span>}
                </div>
              ))}
              {conn && <div className={`vy-conn ${conn.level}`}>🔁 {conn.label} em {conn.airport} ({fmtDuration(conn.layoverMin)}). {conn.level === 'curta' ? `Risco de perder a conexão: ${Math.round(conn.missChance * 100)}% (mesmo sem atraso) e a mala pode não acompanhar.` : conn.level === 'ok' ? 'Um atraso de saída já ameaça a conexão.' : 'Atrasos de até 1h não atrapalham.'}</div>}
            </div>
          )}
          {perks && perks.acc && perks.idx > 0 && <Notice tone="good">✨ {perks.program.name} {perks.tier.name}: {[perks.tier.freeBag ? 'mala de 23 kg grátis' : null, perks.tier.priority ? 'embarque prioritário' : null, perks.tier.bonus ? `+${Math.round(perks.tier.bonus * 100)}% de ${perks.program.unit}` : null].filter(Boolean).join(' • ')}</Notice>}
          {terminalTrip && (
            <>
              <div className="row" style={{ gap: 6 }}>
                <button className="btn sm" onClick={() => setShowTerm(!showTerm)}>{showTerm ? 'Ocultar' : 'Ver'} {o.mode === 'aviao' ? 'aeroportos' : 'rodoviárias'} e acesso</button>
              </div>
              {showTerm && (
                <div className="stack" style={{ gap: 10 }}>
                  <AccessPicker o={o} side="from" value={accessFrom} onChange={setAccessFrom} passengers={pax} />
                  <AccessPicker o={o} side="to" value={accessTo} onChange={setAccessTo} passengers={pax} />
                  <div className="tiny muted">{(o.mode === 'aviao' ? airportInfo(o.toTerminal.slice(0, 3)) : busStationInfo(o.toCity)).tip}</div>
                </div>
              )}
            </>
          )}
          {o.mode === 'onibus' && <BusStopsInfo o={o} pax={pax} />}
          {o.mode === 'aviao' && (
            <>
              <div className="opt-cards">
                {[{ id: 'Econômica', d: 'Assento padrão' }, { id: 'Executiva', d: '2 malas, embarque prioritário (x2,8)' }].map((c) => (
                  <button key={c.id} className={`opt-card ${cls === c.id ? 'on' : ''}`} onClick={() => setCls(c.id)}><b>{c.id}</b><span className="tiny muted">{c.d}</span></button>
                ))}
              </div>
              {cls !== 'Executiva' && (
                <div className="opt-cards three">
                  {BAGGAGE.map((b) => (
                    <button key={b.id} className={`opt-card ${bag === b.id ? 'on' : ''}`} onClick={() => setBag(b.id)}>
                      <span>{b.id === 'mochila' ? '🎒' : b.id === 'mala23' ? '🧳' : '🧳🧳'}</span>
                      <span className="tiny">{b.name}</span>
                      <b className="tiny gold">{b.price ? `+${brl(b.price)}` : 'incluso'}</b>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {(() => { const f = workFit(g, o); return f && (f.level !== 'ideal' || o.toCity === g.character.homeCityId) ? <Notice tone={WORKFIT_TONE[f.level]}>💼 {f.label}: {f.detail}</Notice> : null; })()}
          {relevant && <Notice tone={relevant.level === 'ok' ? 'good' : relevant.level === 'apertado' ? 'warn' : 'bad'} icon={<AlertTriangle size={18} />}>{relevant.message}</Notice>}
          {!relevant && affected.map((f) => {
            const c = checkArrival(o.arrive, o.transferMin, f);
            return <Notice key={f.id} tone={c.level === 'ok' ? 'good' : c.level === 'apertado' ? 'warn' : 'bad'}>Jogo com ingresso ({clubById(f.home).short} x {clubById(f.away).short}): {c.message}</Notice>;
          })}
        </div>
        <div>
          <div className="upper tiny muted center" style={{ marginBottom: 8 }}>Escolha {pax} assento(s) {o.mode === 'aviao' ? '• fileiras 1–5: conforto +R$ 59' : `• ${o.category}`}</div>
          <div className="seat-box">
            <div className="seat-nose">{o.mode === 'aviao' ? '✈ frente' : '🚌 motorista'}</div>
            <SeatMap o={o} selected={seats} max={pax} onToggle={(n) => setSeats(seats.includes(n) ? seats.filter((x) => x !== n) : [...seats, n])} />
          </div>
          <div className="tiny muted center mt">{seats.length}/{pax} escolhido(s) • sem escolha, o assento é marcado no check-in</div>
        </div>
      </div>
      <div className="price-box">
        <div className="row between small"><span className="muted">Tarifa ({pax}x {o.mode === 'aviao' ? cls.toLowerCase() : o.category.toLowerCase()})</span><span>{brl(base)}</span></div>
        {full - base > 0 && <div className="row between small"><span className="muted">Bagagem e assentos</span><span>{brl(full - base)}</span></div>}
        {bagDisc > 0 && <div className="row between small"><span className="muted">✨ Mala grátis pela categoria</span><span className="good">-{brl(bagDisc)}</span></div>}
        {socioOff > 0 && <div className="row between small"><span className="muted">💳 Desconto de sócio ({Math.round(socioOff * 100)}%)</span><span className="good">-{brl(full - cashAll)}</span></div>}
        {award && (
          <label className="vy-check" style={{ margin: '6px 0' }}>
            <input type="checkbox" checked={useMiles} disabled={!award.enough} onChange={(e) => setUseMiles(e.target.checked)} />
            <span>Pagar com {award.miles.toLocaleString('pt-BR')} {award.program.unit} + {brl(milesCash)} em taxas e extras <span className="tiny muted">(saldo {award.balance.toLocaleString('pt-BR')}{award.enough ? '' : ' — insuficiente'})</span></span>
          </label>
        )}
        {vouchers > 0 && (
          <label className="vy-check" style={{ margin: '6px 0' }}>
            <input type="checkbox" checked={useVoucher} onChange={(e) => setUseVoucher(e.target.checked)} />
            <span>🎟️ Usar passagem grátis da viação (até {brl(BUS_VOUCHER_CAP)}) — você tem {vouchers}</span>
          </label>
        )}
        <GroupPayBox companions={companions} total={total} eventAt={o.depart} value={gp} onChange={setGp} noHold={useMiles ? 'Com milhas a emissão é de uma vez só.' : undefined} />
        <PayPicker value={pay} onChange={setPay} amount={groupPayNow(total, gp, companions)} />
      </div>
      <div className="buy-bar">
        <div><span className="tiny muted">Total{companions.length ? ` • você + ${companions.length}` : ''}{groupPayNow(total, gp, companions) < total ? ` • agora ${brl(groupPayNow(total, gp, companions), true)}` : ''}</span><b className="gold">{brl(total)}</b>{useMiles && award && <span className="tiny muted"> + {award.miles.toLocaleString('pt-BR')} {award.program.unit}</span>}</div>
        <button className="btn primary" onClick={() => { const group = effectiveGroup(useMiles && gp.mode === 'parte' ? { ...gp, mode: 'tudo' } : gp, companions); if (run((s) => bookTransport(s, o, { passengers: pax, companions, seats, travelClass: cls, baggage: bag, pay, tripTag: fixture?.id, useMiles: useMiles && !!award, voucher: useVoucher && vouchers > 0, group, ...(terminalTrip ? { accessFrom, accessTo } : {}) }))) onClose(); }}>{gp.mode === 'parte' && companions.length && !useMiles ? 'Reservar e pagar minha parte' : 'Comprar passagem'}</button>
      </div>
    </Modal>
  );
}

// ---------- Minhas viagens ----------

const STATUS: Record<string, [string, string]> = {
  confirmada: ['Confirmada', 'good'], 'em-andamento': ['Em andamento', 'warn'], concluida: ['Concluída', ''], cancelada: ['Cancelada', 'bad'], perdida: ['Perdida', 'bad'], remarcar: ['Remarcar', 'bad'],
};

function MyTrips({ onTours, onRent }: { onTours: (cityId: string) => void; onRent: (p: RentPrefill) => void }) {
  const g = useGame((s) => s.game)!;
  const [rebooking, setRebooking] = useState<string | null>(null);
  const active = g.bookings.filter((b) => ['confirmada', 'em-andamento', 'remarcar', 'perdida'].includes(b.status) && (b.status !== 'perdida' || b.option.depart > g.now - 2 * DAY)).sort((a, b) => a.option.depart - b.option.depart);
  const past = g.bookings.filter((b) => !active.includes(b)).sort((a, b) => b.option.depart - a.option.depart);
  return (
    <div className="stack">
      <div className="grid g3">
        <Stat label="Viagens feitas" value={g.fan.trips} />
        <Stat label="Caravanas" value={g.fan.caravans} />
        <Stat label="Estádios" value={g.fan.stadiums.length} />
      </div>
      <div className="upper tiny muted">Próximas</div>
      {active.length === 0 && <Card><Empty>Nenhuma viagem marcada. Que tal seguir o time no próximo jogo fora?</Empty></Card>}
      {active.map((b) => <BoardingPass key={b.id} b={b} onRebook={() => setRebooking(b.id)} onTours={b.option.toCity !== g.character.homeCityId ? () => onTours(b.option.toCity) : undefined} onRent={rentAfter(g, b, onRent)} />)}
      {past.length > 0 && (
        <>
          <div className="upper tiny muted">Histórico</div>
          <div className="card flat" style={{ padding: 8 }}>
            {past.slice(0, 20).map((b) => {
              const [label, tone] = STATUS[b.status];
              return (
                <div key={b.id} className="list-item small">
                  <Carrier o={b.option} size={26} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="bold ellipsis">{cityById(b.option.fromCity).name} → {cityById(b.option.toCity).name}</div>
                    <div className="tiny muted">{fmtDate(b.option.depart)} • {b.option.company}{b.delayMin ? ` • atraso ${b.delayMin} min` : ''}</div>
                  </div>
                  <span className={`chip tiny ${tone}`}>{label}</span>
                </div>
              );
            })}
          </div>
        </>
      )}
      <p className="tiny dim">Check-in abre 48h antes do voo; sem ele há risco de perder o embarque. Atrasos, cancelamentos, mudanças de portão e perda de conexão são sorteados na hora da saída.</p>
      {rebooking && <RebookModal bookingId={rebooking} onClose={() => setRebooking(null)} />}
    </div>
  );
}

/** Botão "Alugar carro" no destino de um voo/ônibus: retirada na chegada, devolução antes da próxima saída. */
function rentAfter(g: GameState, b: TravelBooking, onRent: (p: RentPrefill) => void) {
  const o = b.option;
  if (o.mode === 'carro' || o.mode === 'caravana' || o.toCity === g.character.homeCityId) return undefined;
  if (b.status !== 'confirmada' && b.status !== 'em-andamento') return undefined;
  if ((g.rentals ?? []).some((r) => (r.status === 'reservada' || r.status === 'ativa') && r.pickup.cityId === o.toCity && Math.abs(r.pickupAt - o.arrive) < DAY)) return undefined;
  const place = placeForArrival(o.toCity, o);
  if (!place) return undefined;
  const next = g.bookings
    .filter((x) => x.option.fromCity === o.toCity && x.option.depart > o.arrive && ['confirmada', 'em-andamento'].includes(x.status))
    .sort((x, y) => x.option.depart - y.option.depart)[0];
  const pickupAt = Math.ceil((b.actualArrive ?? o.arrive) / (30 * MIN)) * 30 * MIN + (o.mode === 'aviao' ? 30 * MIN : 0);
  const lead = next ? (next.option.mode === 'aviao' ? 2 * HOUR : HOUR) : 0;
  const ret = next ? placeForArrival(o.toCity, next.option) : place;
  const returnAt = next ? Math.floor((next.option.depart - lead) / (30 * MIN)) * 30 * MIN : pickupAt + 2 * DAY;
  return () => onRent({ cityId: o.toCity, place: placeKey(place), pickupAt, returnCityId: o.toCity, returnPlace: ret ? placeKey(ret) : undefined, returnAt });
}

function BoardingPass({ b, onRebook, onTours, onRent }: { b: TravelBooking; onRebook: () => void; onTours?: () => void; onRent?: () => void }) {
  const g = useGame((s) => s.game)!;
  const [mapBig, setMapBig] = useState(false);
  const [ciOpen, setCiOpen] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [insOpen, setInsOpen] = useState(false);
  const run = useGame((s) => s.run);
  const o = b.option;
  const [label, tone] = STATUS[b.status];
  const canCheckIn = o.mode === 'aviao' && b.status === 'confirmada' && !b.checkedIn && o.depart - g.now <= 48 * HOUR;
  const dep = b.status === 'em-andamento' ? b.actualDepart : o.depart;
  const arr = b.status === 'em-andamento' ? b.actualArrive : o.arrive;
  const prog = b.status === 'em-andamento' ? Math.max(0, Math.min(1, (g.now - dep) / (arr - dep))) : 0;
  const fields: [string, string][] = [
    ['Data', fmtWeekdayDate(o.depart)],
    [o.mode === 'aviao' ? 'Embarque' : 'Saída', fmtTime(o.mode === 'aviao' ? o.depart - 40 * MIN : o.depart)],
    ...(b.gate ? [['Portão', b.gate] as [string, string]] : []),
    ...(b.seats.length ? [['Assento', (o.mode === 'aviao' ? b.seats.map(seatLabel) : b.seats).join(', ')] as [string, string]] : []),
    ['Classe', b.category || '—'],
    ['Pessoas', String(b.passengers)],
  ];
  return (
    <div className="pass big" style={{ ['--c' as string]: carrierColor(o) }}>
      <div className="pass-head">
        <Carrier o={o} size={28} />
        <div className="grow" style={{ minWidth: 0 }}>
          <b className="ellipsis" style={{ display: 'block' }}>{o.company}</b>
          <span className="tiny" style={{ opacity: 0.8 }}>{o.code}</span>
        </div>
        <span className={`chip tiny ${tone}`}>{label}</span>
      </div>
      <div className="pass-route">
        <div><span className={`code ${o.mode === 'aviao' ? '' : 'city'}`}>{termCode(o, 'from')}</span><span className="tiny muted ellipsis">{cityById(o.fromCity).name}</span><b>{fmtTime(dep)}</b></div>
        <div className="pass-mid">
          <span className="tiny muted">{fmtDuration((arr - dep) / MIN)}</span>
          <div className="tl-track live"><i /><span style={b.status === 'em-andamento' ? { left: `${prog * 100}%` } : undefined}>{MODE_ICON[o.mode]}</span><i /></div>
          <span className="tiny muted">{b.status === 'em-andamento' ? `${Math.round(prog * 100)}% do trajeto` : o.legs.length > 1 ? `via ${o.legs[0].to}` : 'direto'}</span>
        </div>
        <div className="right"><span className={`code ${o.mode === 'aviao' ? '' : 'city'}`}>{termCode(o, 'to')}</span><span className="tiny muted ellipsis">{cityById(o.toCity).name}</span><b>{fmtTime(arr)}</b></div>
      </div>
      <div className="pass-cut" />
      <div className="pass-fields">
        {fields.map(([k, v]) => <div key={k}><span className="tiny muted upper">{k}</span><b className="small">{v}</b></div>)}
      </div>
      {b.delayMin > 0 && <div className="tiny warn" style={{ padding: '0 14px' }}>⏱ Atraso de {b.delayMin} min</div>}
      {(o.mode === 'aviao' || o.mode === 'onibus') && <div className="tiny muted" style={{ padding: '0 14px' }}>📍 {o.mode === 'aviao' ? airportInfo(o.fromTerminal.slice(0, 3)).name : o.fromTerminal}{b.accessFrom ? ` • acesso: ${b.accessFrom}` : ''}</div>}
      {b.paidMiles ? <div className="tiny gold" style={{ padding: '0 14px' }}>✈️ Emitida com {b.paidMiles.toLocaleString('pt-BR')} milhas/pontos</div> : b.milesEarned ? <div className="tiny good" style={{ padding: '0 14px' }}>+{b.milesEarned.toLocaleString('pt-BR')} milhas/pontos creditados</div> : null}
      {b.incidents.map((i, k) => <div key={k} className="tiny warn" style={{ padding: '2px 14px' }}>⚠ {i}</div>)}
      {b.status === 'em-andamento' && <div style={{ padding: '6px 14px' }}><TripMap booking={b} /></div>}
      <PassStops b={b} />
      <div className="pass-actions">
        <span className="gold bold">{brl(b.price)}</span>
        <span className="grow" />
        {b.checkedIn && <span className="chip tiny good">✓ check-in feito</span>}
        {canCheckIn && <button className="btn sm primary" onClick={() => setCiOpen(true)}>Check-in e assento</button>}
        {(b.checkedIn || o.mode === 'onibus') && b.status !== 'cancelada' && <button className="btn sm" onClick={() => setCardOpen(true)}>🎫 Cartão</button>}
        {(o.mode === 'aviao' || o.mode === 'onibus') && ['confirmada', 'em-andamento', 'concluida'].includes(b.status) && (insuranceOf(g, b.id) || b.status === 'confirmada') && <button className="btn sm" onClick={() => setInsOpen(true)}>🛡️ {insuranceOf(g, b.id) ? 'Seguro' : 'Seguro viagem'}</button>}
        {o.mode === 'aviao' && b.status === 'confirmada' && !b.checkedIn && !canCheckIn && <span className="tiny muted">check-in abre 48h antes</span>}
        {b.status === 'confirmada' && o.mode !== 'caravana' && <button className="btn sm" onClick={() => run((s) => cancelBooking(s, b.id))}>Cancelar</button>}
        {(b.status === 'remarcar' || b.status === 'perdida') && <button className="btn sm primary" onClick={onRebook}>Remarcar</button>}
        {b.status === 'em-andamento' && <button className="btn sm primary" onClick={() => setMapBig(true)}>🗺️ Mapa grande</button>}
        {onRent && <button className="btn sm" onClick={onRent}><KeyRound size={14} /> Alugar carro</button>}
        {onTours && <button className="btn sm" onClick={onTours}><Camera size={14} /> Passeios</button>}
      </div>
      {mapBig && <TripMapModal bookingId={b.id} onClose={() => setMapBig(false)} />}
      {ciOpen && <CheckInModal bookingId={b.id} onClose={() => setCiOpen(false)} />}
      {cardOpen && <BoardingCardModal bookingId={b.id} onClose={() => setCardOpen(false)} />}
      {insOpen && <InsuranceModal bookingId={b.id} onClose={() => setInsOpen(false)} />}
    </div>
  );
}

// ---------- Hospedagem ----------

const STAY_META = {
  hotel: { emoji: '🏨', label: 'Hotel', grad: 'linear-gradient(135deg, #3a2a6b, #1b0f33)' },
  pousada: { emoji: '🏡', label: 'Pousada', grad: 'linear-gradient(135deg, #1f5e47, #0f2b22)' },
  hostel: { emoji: '🛏️', label: 'Hostel', grad: 'linear-gradient(135deg, #7a4a12, #2e1a06)' },
  apartamento: { emoji: '🏢', label: 'Apartamento', grad: 'linear-gradient(135deg, #1d4f7a, #0d2133)' },
  casa: { emoji: '🏘️', label: 'Casa p/ grupo', grad: 'linear-gradient(135deg, #7a2d4f, #2e0f1f)' },
};
const AMENITIES = ['📶 Wi-Fi', '☕ Café da manhã', '❄️ Ar-condicionado', '🅿️ Estacionamento', '🏊 Piscina', '📺 TV a cabo', '🧺 Lavanderia', '🍳 Cozinha', '🕒 Recepção 24h'];

function amenitiesOf(name: string, kind: Stay['kind']) {
  const r = createRng(hashSeed('amen', name));
  if (kind === 'casa') return ['🍖 Churrasqueira', '🍳 Cozinha', '🅿️ Estacionamento', '📶 Wi-Fi', '❄️ Ar-condicionado', '🏊 Piscina', '🧺 Lavanderia'].filter(() => r.chance(0.6)).slice(0, 5);
  const pool = AMENITIES.filter((a) => (kind === 'apartamento' ? a !== '☕ Café da manhã' && a !== '🕒 Recepção 24h' : a !== '🍳 Cozinha'));
  return pool.filter(() => r.chance(kind === 'hotel' ? 0.6 : 0.4)).slice(0, 4);
}

function Lodging({ prefill }: { prefill?: { city: string; inDate: string; outDate: string; guests: number; plan?: string } }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const nextTrip = g.bookings.find((b) => b.status === 'confirmada' && b.option.toCity !== g.character.homeCityId);
  const [city, setCity] = useState(prefill?.city ?? nextTrip?.option.toCity ?? CITIES.find((c) => c.id !== g.character.homeCityId)!.id);
  const [inDate, setIn] = useState(prefill?.inDate ?? dayKey(nextTrip?.option.arrive ?? g.now + DAY));
  const [outDate, setOut] = useState(prefill?.outDate ?? dayKey((nextTrip?.option.arrive ?? g.now + DAY) + DAY));
  const [guests, setGuests] = useState(prefill?.guests ?? 1);
  const [kind, setKind] = useState<Stay['kind'] | 'todos'>(prefill && prefill.guests > 4 ? 'casa' : 'todos');
  const plan = prefill?.plan ? ensureVoyage(g).plans.find((p) => p.id === prefill.plan) : undefined;
  const crew = plan ? plan.members.filter((m) => m.status === 'topou').map((m) => m.personId) : [];
  const [splitWith, setSplitWith] = useState<string[]>(crew);
  const [gp, setGp] = useState(() => initialGroupPay(crew, plan?.id, Date.parse((prefill?.inDate ?? dayKey(g.now + DAY)) + 'T00:00:00Z'), g.now));
  const [sort, setSort] = useState<'preco' | 'nota' | 'perto'>('preco');
  const [pick, setPick] = useState<Omit<Stay, 'id' | 'status'> | null>(null);
  const [gallery, setGallery] = useState<Omit<Stay, 'id' | 'status'> | null>(null);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const inTs = Date.parse(inDate + 'T00:00:00Z');
  const outTs = Date.parse(outDate + 'T00:00:00Z');
  const results = (outTs > inTs ? searchStays(city, inTs, outTs, Math.min(guests, 24), kind) : []).sort((a, b) => (sort === 'preco' ? a.total - b.total : sort === 'nota' ? b.rating - a.rating : a.distanceKm - b.distanceKm));
  const mine = g.stays.filter((s) => s.status !== 'concluida' && s.status !== 'cancelada');
  const nights = Math.max(1, Math.round((outTs - inTs) / DAY));
  const club = g.league.fixtures.find((f) => !f.played && venueOf(f).cityId === city && (f.home === g.character.clubId || f.away === g.character.clubId) && f.kickoff >= inTs && f.kickoff <= outTs + DAY);
  const socioStay = stayOff(g, city, inTs, outTs);
  // grupo grande: reserva mais unidades (quartos/casas) em vez de bloquear
  const party = Math.max(splitWith.length + 1, 1);
  const unitCap = pick ? Math.max(1, pick.capacity ?? pick.guests) : 1;
  const rooms = pick ? Math.max(1, Math.ceil(party / unitCap)) : 1;
  const eff = pick ? (rooms > 1 || party > pick.guests ? { ...pick, guests: Math.max(pick.guests, party), nightly: pick.nightly * rooms, total: pick.total * rooms, name: rooms > 1 ? `${pick.name} (${rooms} unidades)` : pick.name } : pick) : null;
  return (
    <div className="stack">
      {mine.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <div className="upper tiny muted">Minhas reservas</div>
          {mine.map((s) => (
            <div key={s.id} className="stay-booked" style={{ ['--g' as string]: STAY_META[s.kind].grad }}>
              <span className="stay-emoji">{STAY_META[s.kind].emoji}</span>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="bold small ellipsis">{s.name}</div>
                <div className="tiny muted">{fmtWeekdayDate(s.checkIn)} 14h → {fmtWeekdayDate(s.checkOut)} 11h • {nightsOf(s)} noite(s) • {s.guests} hósp.</div>
                <div className="tiny"><span className={`chip tiny ${s.status === 'ativa' ? 'good' : ''}`}>{s.status === 'ativa' ? 'hospedado agora' : 'reservada'}</span> <span className="gold bold">{brl(s.total)}</span></div>
              </div>
              {s.status === 'reservada' && <button className="btn sm" onClick={() => run((st) => cancelStay(st, s.id))}>Cancelar</button>}
            </div>
          ))}
        </div>
      )}
      <div className="search-hero">
        <div className="field">
          <label><MapPin size={12} /> Cidade</label>
          <select className="input" value={city} onChange={(e) => setCity(e.target.value)}>{CITIES.map((c) => <option key={c.id} value={c.id}>{c.name} – {c.state}</option>)}</select>
        </div>
        <div className="date-row">
          <label className="date-tile">
            <span className="tiny muted upper">Check-in</span>
            <b>{fmtWeekdayDate(inTs)}</b>
            <input type="date" value={inDate} min={dayKey(g.now)} onChange={(e) => e.target.value && setIn(e.target.value)} />
          </label>
          <label className="date-tile">
            <span className="tiny muted upper">Check-out</span>
            <b>{fmtWeekdayDate(outTs)}</b>
            <input type="date" value={outDate} min={inDate} onChange={(e) => e.target.value && setOut(e.target.value)} />
          </label>
          <div className="date-tile pax">
            <span className="tiny muted upper">Hóspedes</span>
            <div className="stepper">
              <button onClick={() => setGuests(Math.max(1, guests - 1))} aria-label="Menos"><Minus size={14} /></button>
              <b>{guests}</b>
              <button onClick={() => setGuests(Math.min(500, guests + 1))} aria-label="Mais"><Plus size={14} /></button>
            </div>
          </div>
        </div>
        {club && <div className="tiny" style={{ color: 'var(--gold)' }}>⚽ Seu time joga aqui em {fmtWeekdayDate(club.kickoff)} às {fmtTime(club.kickoff)} ({venueOf(club).stadium}).</div>}
      </div>
      <div className="filter-row">
        {(['todos', 'hotel', 'pousada', 'hostel', 'apartamento', 'casa'] as const).map((k) => (
          <button key={k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{k === 'todos' ? 'Todos' : `${STAY_META[k].emoji} ${STAY_META[k].label}`}</button>
        ))}
        <span className="filter-sep" />
        {(['preco', 'nota', 'perto'] as const).map((k) => (
          <button key={k} className={`chip ${sort === k ? 'on' : ''}`} onClick={() => setSort(k)}>{k === 'preco' ? 'Menor preço' : k === 'nota' ? 'Melhor nota' : 'Perto do estádio'}</button>
        ))}
      </div>
      <div className="small muted">{results.length} opções em {cityById(city).name} • {nights} noite(s) • dormir fora sem hospedagem reduz muito a recuperação de sono e energia.{guests > 4 ? ' Mais de 4 pessoas: casas para grupo; se não couber, reservamos mais unidades.' : ''}</div>
      {socioStay > 0 && <Notice tone="good">💳 Sócio-torcedor: {Math.round(socioStay * 100)}% off na hospedagem por causa do jogo do seu time em {cityById(city).name}.</Notice>}
      {outTs <= inTs && <Notice tone="warn">A data de saída precisa ser depois da entrada.</Notice>}
      <div className="stay-grid">
        {results.map((r) => (
          <div key={r.name} className="stay-card">
            <div className="stay-cover" style={{ background: STAY_META[r.kind].grad }}>
              <span className="stay-emoji big">{STAY_META[r.kind].emoji}</span>
              <span className="stay-kind">{STAY_META[r.kind].label}</span>
              <span className="stay-rate"><Star size={11} fill="currentColor" /> {r.rating.toFixed(1)}</span>
              {r.neighborhood === 'Perto do estádio' && <span className="stay-tag">⚽ Perto do estádio</span>}
            </div>
            <div className="stay-body">
              <b className="ellipsis">{r.name.split(' — ')[0]}</b>
              <span className="tiny muted">{r.neighborhood} • {r.distanceKm} km do estádio</span>
              <div className="row wrap" style={{ gap: 4 }}>{amenitiesOf(r.name, r.kind).map((a) => <span key={a} className="amen">{a}</span>)}</div>
              <div className="stay-price">
                <div><b className="gold">{brl(r.nightly)}</b><span className="tiny muted"> /noite</span><div className="tiny muted">{brl(r.total)} no total</div></div>
                <button className="btn sm primary" onClick={() => setPick(r)}>Reservar</button>
              </div>
              <button className="btn ghost sm" data-testid="stay-photos" onClick={() => setGallery(r)}>📷 Fotos e avaliações • {stayProfile(r.name, r.kind, r.rating).verdict}</button>
            </div>
          </div>
        ))}
      </div>
      {gallery && <StayGalleryModal stay={gallery} onClose={() => setGallery(null)} onReserve={() => setPick(gallery)} />}
      {pick && eff && (
        <Modal title="Confirmar hospedagem" onClose={() => setPick(null)}>
          <div className="stay-booked" style={{ ['--g' as string]: STAY_META[pick.kind].grad }}>
            <span className="stay-emoji">{STAY_META[pick.kind].emoji}</span>
            <div className="grow">
              <div className="bold">{pick.name}</div>
              <div className="tiny muted">⭐ {pick.rating.toFixed(1)} • {pick.neighborhood} • {pick.distanceKm} km do estádio{pick.capacity ? ` • até ${pick.capacity} hóspedes • ${pick.bedrooms} quartos` : ''}</div>
            </div>
          </div>
          <div className="pass-fields mt" style={{ padding: 0 }}>
            <div><span className="tiny muted upper">Check-in</span><b className="small">{fmtWeekdayDate(pick.checkIn)} 14h</b></div>
            <div><span className="tiny muted upper">Check-out</span><b className="small">{fmtWeekdayDate(pick.checkOut)} 11h</b></div>
            <div><span className="tiny muted upper">Noites</span><b className="small">{nightsOf(pick)}</b></div>
            <div><span className="tiny muted upper">Hóspedes</span><b className="small">{eff.guests}</b></div>
          </div>
          {socioStay > 0 && <div className="row between small mt"><span className="muted">💳 Desconto de sócio ({Math.round(socioStay * 100)}%)</span><span className="good">-{brl(eff.total - Math.round(eff.total * (1 - socioStay)))}</span></div>}
          <div className="mt">
            <div className="upper tiny muted" style={{ marginBottom: 6 }}>Quem fica com você{plan ? ' (galera que topou já marcada)' : ''}</div>
            <PeoplePicker value={splitWith} onChange={(v) => { setSplitWith(v); setGp((x) => ({ ...x, with: v, mode: x.mode === 'sozinho' && !plan && v.length ? 'tudo' : x.mode })); }}/>
            {rooms > 1 && <div className="tiny" style={{ color: 'var(--gold)', marginTop: 4 }}>Vocês são {splitWith.length + 1}: reservamos {rooms} {pick.kind === 'casa' ? 'casas' : 'quartos/unidades'} para todo mundo caber (valores já somados).</div>}
            <GroupPayBox companions={splitWith} total={Math.round(eff.total * (1 - socioStay))} eventAt={pick.checkIn} value={gp} onChange={setGp} />
          </div>
          <div className="mt"><PayPicker value={pay} onChange={setPay} amount={groupPayNow(Math.round(eff.total * (1 - socioStay)), gp, splitWith)} /></div>
          <div className="buy-bar">
            <div><span className="tiny muted">{nightsOf(pick)}x {brl(eff.nightly)}{pick.kind === 'casa' ? ' + limpeza' : ''}{groupPayNow(Math.round(eff.total * (1 - socioStay)), gp, splitWith) < Math.round(eff.total * (1 - socioStay)) ? ` • agora ${brl(groupPayNow(Math.round(eff.total * (1 - socioStay)), gp, splitWith), true)}` : ''}</span><b className="gold">{brl(Math.round(eff.total * (1 - socioStay)))}</b></div>
            <button className="btn primary" onClick={() => { const group = effectiveGroup(gp, splitWith); if (run((s) => bookStay(s, eff, pay, group ?? []))) setPick(null); }}>{gp.mode === 'parte' && splitWith.length ? 'Reservar e pagar minha parte' : 'Reservar'}</button>
          </div>
        </Modal>
      )}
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


/** Paradas de uma viagem de ônibus (fixas da empresa; você escolhe o que fazer em cada uma). */
function BusStopsInfo({ o, pax }: { o: TransportOption; pax: number }) {
  const list = o.roadStops ?? [];
  if (!list.length) return <div className="tiny good">🛣️ Viagem curta: direto, sem parada em posto.</div>;
  return (
    <div className="road-stops">
      <div className="tiny bold">🛑 {list.length} parada{list.length > 1 ? 's' : ''} em posto de estrada • {stopsMinutes(list)} min parados (já na chegada)</div>
      {list.map((x) => <div key={x.id} className="tiny muted">{x.kind === 'restaurante' ? '🍽️' : '⛽'} {x.name} • km {x.km} • {x.minutes} min</div>)}
      <div className="tiny dim">Em cada parada você escolhe: banheiro (~{brl(BUS_STOP_MENU.wc.cost * pax)}), lanche (~{brl(BUS_STOP_MENU.lanche.cost * pax)}), prato feito (~{brl(BUS_STOP_MENU.refeicao.cost * pax)}) ou ficar no ônibus.</div>
    </div>
  );
}

/** No cartão de embarque: paradas, próxima parada e o que você fez em cada uma. */
function PassStops({ b }: { b: TravelBooking }) {
  const g = useGame((s) => s.game)!;
  const list = b.option.roadStops ?? [];
  if (!list.length || (b.option.mode !== 'onibus' && b.option.mode !== 'carro')) return null;
  const next = b.status === 'em-andamento' ? nextRoadStop(b) : null;
  const done = b.stopsDone ?? 0;
  return (
    <div className="road-stops" style={{ padding: '2px 14px' }}>
      <div className="tiny muted">🛑 {list.map((x, i) => `${b.status === 'concluida' || i < done ? '✓ ' : ''}${x.name} (km ${x.km})`).join(' • ')}</div>
      {next && <div className="tiny gold">Próxima parada: {next.stop.name} às {fmtTime(next.at)} ({Math.max(0, Math.round((next.at - g.now) / MIN))} min)</div>}
      {(b.stopLog ?? []).map((l, k) => <div key={k} className="tiny good">✓ {l}</div>)}
    </div>
  );
}

/** Escolha de onde parar numa viagem de carro: sem parada, posto, restaurante, cidade no caminho ou descanso. */
function CarStopPicker({ from, to, km, picks, onChange, passengers, title }: { from: string; to: string; km: number; picks: (CarStopPick | undefined)[]; onChange: (p: (CarStopPick | undefined)[]) => void; passengers: number; title: string }) {
  const slots = carStopSlots(from, to, km);
  const stops = carRoadStops(from, to, km, picks);
  const stretch = longestStretchMin(km, stops);
  const driveMin = Math.round((km / CAR_KMH) * 60);
  if (!slots.length) return <div className="tiny good">🛣️ {title}: viagem curta ({fmtDuration(driveMin)} de estrada). Dá para ir direto, sem parar.</div>;
  const cost = stops.reduce((a, x) => a + carStopKind(x.kind).cost, 0) * passengers;
  const set = (i: number, v: CarStopPick) => { const n = [...picks]; for (let k = 0; k < slots.length; k++) if (n[k] === undefined) n[k] = 'posto'; n[i] = v; onChange(n); };
  return (
    <div className="road-stops stack" style={{ gap: 8 }}>
      <div className="small bold">🛑 Paradas na estrada — {title}</div>
      {slots.map((sl) => {
        const cur = picks[sl.index] === undefined ? 'posto' : picks[sl.index];
        return (
          <div key={sl.index} className="stop-row">
            <span className="tiny muted grow">Km {sl.km} • ~{fmtDuration(sl.driveMin)} de estrada{sl.city ? ` • perto de ${sl.city.name}` : ''}</span>
            <select className="input" value={cur ?? 'nenhuma'} onChange={(e) => set(sl.index, e.target.value === 'nenhuma' ? null : (e.target.value as CarStopPick))} aria-label={`Parada no km ${sl.km}`}>
              <option value="nenhuma">Sem parada</option>
              {CAR_STOP_KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.emoji} {k.kind === 'cidade' ? sl.city?.name ?? 'Cidade' : k.kind === 'posto' ? 'Posto' : k.kind === 'restaurante' ? 'Restaurante' : 'Descanso'} • {k.minutes}min</option>)}
            </select>
          </div>
        );
      })}
      <div className="tiny muted">{stops.length ? `${stops.length} parada(s) • +${stopsMinutes(stops)} min na viagem • ~${brl(cost)} em comida (combustível já está no custo)` : 'Sem paradas: você vai direto.'}</div>
      {stretch > TIRING_STRETCH_MIN && <Notice tone="warn">Mais de {Math.floor(stretch / 60)}h dirigindo sem parar: você chega cansado. Faça uma parada para descansar e comer.</Notice>}
    </div>
  );
}

function CarPlan({ from, to, date, back, companions, fixture }: { from: string; to: string; date: number; back: number | null; companions: string[]; fixture: Fixture | null }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const { go } = useNav();
  const [hour, setHour] = useState(fixture ? Math.max(5, Math.min(22, Math.floor(((fixture.kickoff % DAY) / HOUR) - (roadKm(from, to) / 82) - 3))) : 8);
  const bestBack = useMemo(() => {
    if (!back || !g.job) return null;
    let best: number | null = null;
    for (let h = 0; h < 24; h++) {
      const f = workFit(g, carTrip(g, to, from, startOfDay(back) + h * HOUR).option);
      if (f && f.level === 'ideal' && startOfDay(back) + h * HOUR > g.now) best = h;
    }
    return best;
  }, [back, from, to, !!g.job, dayKey(g.now)]); // eslint-disable-line react-hooks/exhaustive-deps
  const [backHour, setBackHour] = useState(bestBack ?? 10);
  const departTs = startOfDay(date) + hour * HOUR;
  const backTs = back ? startOfDay(back) + backHour * HOUR : null;
  // carros alugados que já estarão com você na saída
  const myRentals = rentalsFor(g, from, departTs);
  const [veh, setVeh] = useState<string>(g.car ? 'proprio' : myRentals[0]?.id ?? 'alugar');
  const rental = myRentals.find((r) => r.id === veh) ?? (g.rentals ?? []).find((r) => r.id === veh);
  const mode: 'proprio' | 'alugado' | 'alugar' = veh === 'proprio' && g.car ? 'proprio' : rental ? 'alugado' : 'alugar';

  // alugar agora: retirada antes de sair, devolução na volta (ou no destino, se for só ida)
  const places = rentalPlaces(from);
  const [placeK, setPlaceK] = useState('');
  const pickup = places.find((p) => placeKey(p) === placeK) ?? places.find((p) => p.kind === 'loja') ?? places[0];
  const dropoff = back ? pickup : rentalPlaces(to).find((p) => p.kind === 'loja') ?? rentalPlaces(to)[0];
  const [groupId, setGroupId] = useState('economico');
  const [protection, setProtection] = useState<'basica' | 'completa'>('completa');

  const kmPerLRent = RENTAL_GROUPS.find((x) => x.id === groupId)!.kmPerL;
  const vehicle = mode === 'proprio' ? undefined : mode === 'alugado' ? { name: `${rental!.company} • ${rental!.group}`, kmPerL: rental!.kmPerL, rentalId: rental!.id } : { name: 'Carro alugado', kmPerL: kmPerLRent };
  const [picksGo, setPicksGo] = useState<(CarStopPick | undefined)[]>([]);
  const [picksBack, setPicksBack] = useState<(CarStopPick | undefined)[]>([]);
  const trip = carTrip(g, from, to, departTs, vehicle, picksGo);
  const tripBack = backTs ? carTrip(g, to, from, backTs, vehicle, picksBack) : null;
  const pickupAt = departTs - PICKUP_MIN * MIN;
  const returnAt = (tripBack ? tripBack.option.arrive : trip.option.arrive) + HOUR;
  const quotes = useMemo(
    () => (mode === 'alugar' && pickup && dropoff ? searchRentals(pickup, dropoff, pickupAt, returnAt, g.now) : []),
    [mode, pickup && placeKey(pickup), dropoff && placeKey(dropoff), pickupAt, returnAt, dayKey(g.now)], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const bestOf = (gid: string): RentalQuote | undefined => quotes.filter((q) => q.groupId === gid && q.available).sort((a, b) => a.daily - b.daily)[0];
  const quote = bestOf(groupId);
  const rentPrice = quote && pickup ? rentalPrice(quote, pickup, { protection, extraDriver: false }) : null;

  const check = fixture && to === venueOf(fixture).cityId ? checkArrival(trip.option.arrive, trip.option.transferMin, fixture, 'carro') : null;
  const fuelTotal = trip.fuel + trip.tolls + (tripBack ? tripBack.fuel + tripBack.tolls : 0);
  const passengers = 1 + companions.length;
  const nCars = Math.max(1, Math.ceil(passengers / Math.max(1, RENTAL_GROUPS.find((x) => x.id === groupId)?.seats ?? 5)));
  const rentalWindowBad = mode === 'alugado' && rental && ((tripBack ?? trip).option.arrive > rental.returnAt);

  if (!g.car && !myRentals.length && !places.length) return <Card><Empty>Você não tem carro e nenhuma locadora atende em {cityById(from).name}. <button className="btn sm" onClick={() => go('viagens', 'carro')}>Comprar carro</button></Empty></Card>;
  return (
    <Card title="De carro" icon={<Car size={20} />}>
      <div className="veh-row">
        {g.car && <button className={`chip ${mode === 'proprio' ? 'on' : ''}`} onClick={() => setVeh('proprio')}>🚗 {g.car.name}</button>}
        {myRentals.map((r) => <button key={r.id} className={`chip ${veh === r.id ? 'on' : ''}`} onClick={() => setVeh(r.id)}><i className="dot" style={{ background: RENTAL_COMPANIES.find((c) => c.id === r.companyId)?.color }} />Alugado: {r.company} {r.group}</button>)}
        {places.length > 0 && <button className={`chip ${mode === 'alugar' ? 'on' : ''}`} onClick={() => setVeh('alugar')}><KeyRound size={13} /> Alugar um carro</button>}
      </div>
      <div className="grid g4 mt">
        <Stat label="Distância" value={`${trip.km} km`} />
        <Stat label="Tempo" value={fmtDuration(trip.durationMin)} />
        <Stat label="Combustível" value={brl(trip.fuel)} sub={mode === 'proprio' && g.car ? `~${trip.liters.toFixed(0)} ${unitOf(g.car)} • pago nos postos` : `${trip.liters.toFixed(0)} L a ${brl(FUEL_PRICE, true)}`} />
        <Stat label="Pedágios" value={brl(trip.tolls)} />
      </div>
      <div className="grid g2 collapse mt">
        <div className="field"><label>Saída (ida)</label><select className="input" value={hour} onChange={(e) => setHour(Number(e.target.value))}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h}h00</option>)}</select></div>
        {back && <div className="field"><label>Saída (volta)</label><select className="input" value={backHour} onChange={(e) => setBackHour(Number(e.target.value))}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h}h00</option>)}</select></div>}
      </div>
      <div className="stack mt" style={{ gap: 10 }}>
        <CarStopPicker from={from} to={to} km={trip.km} picks={picksGo} onChange={setPicksGo} passengers={passengers} title={`ida (${cityById(from).name} → ${cityById(to).name})`} />
        {tripBack && <CarStopPicker from={to} to={from} km={tripBack.km} picks={picksBack} onChange={setPicksBack} passengers={passengers} title="volta" />}
      </div>
      {mode === 'proprio' && g.car && (
        <>
          <p className="small muted">Chegada prevista: {fmtDateTime(trip.option.arrive)} • Tanque: {g.car.fuel.toFixed(0)}/{g.car.tank} {unitOf(g.car)} (~{rangeKm(g)} km) • Mecânica {Math.round(g.car.condition)}% • Na reserva paga só os pedágios ({brl(trip.tolls)}); o combustível sai nos postos (na saída e nas paradas em posto).</p>
          {(() => { const e = carTripBlock(g, trip.option, passengers); return e ? <Notice tone="bad">{e}</Notice> : null; })()}
          {g.car.condition < 30 && <Notice tone="warn">Carro com manutenção atrasada: maior risco de quebrar na estrada. Que tal alugar um para essa viagem?</Notice>}
          {g.garage?.style === 'apressado' && <Notice tone="warn">🏎️ Dirigindo apressado: chega antes, mas a chance de multa na estrada é bem maior.</Notice>}
        </>
      )}
      {mode === 'alugado' && rental && (
        <p className="small muted">Chegada prevista: {fmtDateTime(trip.option.arrive)} • {rental.carName} • devolução {fmtWeekdayDate(rental.returnAt)} {fmtTime(rental.returnAt)} em {rental.dropoff.name}</p>
      )}
      {rentalWindowBad && <Notice tone="bad">A viagem termina depois da devolução do carro alugado. Saia mais cedo ou faça uma nova reserva com mais dias.</Notice>}
      {mode === 'alugar' && (
        <div className="stack mt" style={{ gap: 10 }}>
          <div className="field">
            <label>Retirar em {cityById(from).name}</label>
            <div className="place-chips">{places.map((p) => <button key={placeKey(p)} className={`chip ${pickup && placeKey(p) === placeKey(pickup) ? 'on' : ''}`} onClick={() => setPlaceK(placeKey(p))}>{placeLabel(p)}</button>)}</div>
          </div>
          <div className="tiny muted">
            🔑 Retirada {fmtWeekdayDate(pickupAt)} {fmtTime(pickupAt)} ({PICKUP_MIN} min antes de sair) • devolução {fmtWeekdayDate(returnAt)} {fmtTime(returnAt)} {dropoff ? `em ${dropoff.name}` : ''}{!back ? ' (só ida: devolve no destino)' : ''}
          </div>
          {!dropoff && <Notice tone="warn">Nenhuma locadora recebe o carro em {cityById(to).name}. Adicione a volta para devolver na origem.</Notice>}
          <div className="rent-pick">
            {RENTAL_GROUPS.map((grp) => {
              const q = bestOf(grp.id);
              return (
                <button key={grp.id} className={`rent-row ${groupId === grp.id ? 'on' : ''} ${q ? '' : 'off'}`} disabled={!q} onClick={() => setGroupId(grp.id)}>
                  <span style={{ fontSize: 22 }}>{GROUP_EMOJI[grp.id]}</span>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <b className="small">{grp.name}</b>{grp.seats > 5 ? <span className="tiny gold"> • {grp.seats} lugares</span> : null}
                    <span className="tiny muted ellipsis" style={{ display: 'block' }}>{q ? `${q.company} • ${grp.kmPerL} km/L` : 'esgotado'}</span>
                  </span>
                  {q && <RentalBadge companyId={q.companyId} size={24} />}
                  {q && <span className="right"><b className="gold small">{brl(q.daily)}</b><span className="tiny muted">/dia</span></span>}
                </button>
              );
            })}
          </div>
          {nCars > 1 && <Notice tone="warn">Vocês são {passengers}: vamos alugar {nCars} carros desta categoria (diárias e caução somadas).</Notice>}
          <div className="opt-cards">
            <button className={`opt-card ${protection === 'basica' ? 'on' : ''}`} onClick={() => setProtection('basica')}><b>Proteção básica</b><span className="tiny muted">Inclusa, com franquia</span></button>
            <button className={`opt-card ${protection === 'completa' ? 'on' : ''}`} onClick={() => setProtection('completa')}><b>Proteção completa</b><span className="tiny muted">Sem franquia</span></button>
          </div>
          {quote && rentPrice && (
            <div className="price-box" style={{ marginTop: 0 }}>
              <div className="row between small"><span className="muted">Aluguel ({quote.days} diária{quote.days > 1 ? 's' : ''}, {quote.company})</span><span>{brl(rentPrice.total)}</span></div>
              <div className="row between small"><span className="muted">Combustível e pedágios ({tripBack ? 'ida e volta' : 'ida'})</span><span>{brl(fuelTotal)}</span></div>
              <div className="row between small"><span className="muted">Caução (bloqueio no cartão, volta no fim)</span><span>{brl(quote.deposit)}</span></div>
              <div className="row between"><b>Total</b><b className="gold">{brl(rentPrice.total + fuelTotal)}</b></div>
            </div>
          )}
        </div>
      )}
      {check && <Notice tone={check.level === 'ok' ? 'good' : check.level === 'apertado' ? 'warn' : 'bad'}>{check.message}</Notice>}
      {(() => { const f = workFit(g, trip.option); return f?.level === 'perde' ? <Notice tone="bad">💼 Ida: {f.detail}</Notice> : null; })()}
      {tripBack && (() => {
        const f = workFit(g, tripBack.option);
        return f ? (
          <Notice tone={WORKFIT_TONE[f.level]}>
            💼 Volta às {backHour}h00: {f.label}. {f.detail}
            {bestBack !== null && bestBack !== backHour && <> <button className="btn sm" style={{ marginLeft: 6 }} onClick={() => setBackHour(bestBack)}>Usar {bestBack}h00 (sugerido)</button></>}
            {bestBack === null && <> Nenhum horário de saída nesse dia te deixa {IDEAL_REST_HOURS}h antes do trabalho; volte um dia antes.</>}
          </Notice>
        ) : null;
      })()}
      <div className="row wrap mt">
        {mode === 'alugar' ? (
          <button className="btn primary" disabled={!quote || !pickup || !dropoff} onClick={() => quote && pickup && dropoff && run((s) => bookRentalTrip(s, quote, { pickup, dropoff, pickupAt, returnAt, protection, extraDriver: false, cars: nCars, pay: { type: 'saldo' } }, [{ from, to, depart: departTs, picks: picksGo }, ...(backTs ? [{ from: to, to: from, depart: backTs, picks: picksBack }] : [])], { companions, tripTag: fixture?.id }))}>
            <KeyRound size={15} /> Alugar e marcar {tripBack ? 'ida e volta' : 'a ida'}
          </button>
        ) : (
          <>
            <button className="btn primary" onClick={() => run((s) => bookTransport(s, trip.option, { passengers, companions, seats: [], travelClass: '', baggage: '', pay: { type: 'saldo' }, tripTag: fixture?.id }))}>Confirmar ida</button>
            {tripBack && <button className="btn" onClick={() => run((s) => bookTransport(s, tripBack.option, { passengers, companions, seats: [], travelClass: '', baggage: '', pay: { type: 'saldo' } }))}>Confirmar volta ({fmtDate(tripBack.option.depart)})</button>}
          </>
        )}
      </div>
      {mode === 'alugar' && <p className="tiny dim">Quer outro horário, outra loja ou ficar mais dias com o carro? Use a aba Aluguel de carro.</p>}
    </Card>
  );
}


function Caravans({ fixture, pax, companions, planId }: { fixture: Fixture | null; pax: number; companions: string[]; planId?: string }) {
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
              <div className="tiny muted">{free.length} vagas • ida e volta {o.orgId ? '• exclusiva dos filiados da organizada' : ''}</div>
              <ArrivalBadge o={o} fixture={fixture} />
            </div>
            <div className="right"><div className="gold bold">{brl(travelOff(g, fixture.id) ? Math.round(o.price * (1 - travelOff(g, fixture.id))) : o.price)}</div>{travelOff(g, fixture.id) > 0 && <div className="tiny muted">💳 sócio -{Math.round(travelOff(g, fixture.id) * 100)}%</div>}<button className="btn sm primary" disabled={free.length < pax} onClick={() => run((s) => bookTransport(s, o, { passengers: pax, companions, seats: free.slice(0, pax), travelClass: '', baggage: '', pay: { type: 'saldo' }, tripTag: fixture.id, group: planId && companions.length ? { mode: canHold(s.now, o.depart) ? 'parte' : 'tudo', with: companions, planId } : undefined }))}>Reservar {pax} vaga(s){planId && companions.length && canHold(g.now, o.depart) ? ' • só minha parte' : ''}</button></div>
          </div>
        );
      })}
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
      <div className="trip-list mt">
        {opts.length === 0 && <Empty>Sem opções nessa data.</Empty>}
        {opts.map((o) => <TripCard key={o.id} o={o} fixture={null} onPick={() => { if (run((s) => rebook(s, bookingId, o, { type: 'saldo' }))) onClose(); }} />)}
      </div>
    </Modal>
  );
}


// ---------- Carro e aplicativos ----------

function CarAndApps() {
  return (
    <div className="stack">
      <Garage />
      <Card title="Aplicativos e transporte urbano" icon={<Route size={20} />}>
        <p className="small muted">Usados automaticamente para ir do terminal/casa até o estádio (você escolhe o meio na compra do ingresso). Valores para um trajeto típico de {STADIUM_BASE_MIN} min:</p>
        <div className="list">
          {URBAN_MODES.map((u) => {
            const c = urbanCost(u.id, STADIUM_BASE_MIN);
            return <div key={u.id} className="list-item small"><span className="grow">{u.name}</span><span className="muted">~{c.minutes} min</span><b className="gold">{brl(c.price)}</b></div>;
          })}
        </div>
      </Card>
    </div>
  );
}
