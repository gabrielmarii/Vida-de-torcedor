// Mapa animado da viagem em andamento: rota, veículo avançando, paradas, km e
// tempo restantes. Tudo lido do relógio do jogo (tripProgress), sem estado próprio.

import { CITIES, cityById } from '../../data/cities';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import { carStopKind } from '../../engine/roadStops';
import { pointAt, projectionFor, routeOf, tripProgress } from '../../engine/tripMap';
import { fmtDuration, fmtTime } from '../../engine/time';
import type { TravelBooking } from '../../engine/types';
import { Bar, Modal } from './ui';

const W = 340;
const VEHICLE = { aviao: '✈️', onibus: '🚌', carro: '🚗', caravana: '🚐' } as const;

export function TripMap({ booking, big }: { booking: TravelBooking; big?: boolean }) {
  const g = useGame((s) => s.game)!;
  const o = booking.option;
  const H = big ? 300 : 190;
  const route = routeOf(booking);
  const pr = tripProgress(booking, g.now);
  const { project, bounds } = projectionFor(route, W, H, big ? 40 : 30);
  const P = route.pts.map((p) => project(p.lat, p.lon));
  const a = P[0];
  const z = P[P.length - 1];

  // aviões voam num arco; estrada segue as cidades do caminho
  const len = Math.hypot(z.x - a.x, z.y - a.y) || 1;
  const ctrl = { x: (a.x + z.x) / 2 + ((z.y - a.y) / len) * len * 0.22, y: (a.y + z.y) / 2 - ((z.x - a.x) / len) * len * 0.22 };
  const bez = (t: number) => ({ x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * ctrl.x + t * t * z.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * ctrl.y + t * t * z.y });
  const at = (f: number) => {
    if (route.air) return bez(f);
    const pt = pointAt(route, f);
    return project(pt.lat, pt.lon);
  };
  const basePath = route.air ? `M${a.x},${a.y} Q${ctrl.x},${ctrl.y} ${z.x},${z.y}` : P.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const samples = Array.from({ length: Math.max(2, Math.ceil(pr.frac * 28) + 1) }, (_, i) => at((pr.frac * i) / Math.max(1, Math.ceil(pr.frac * 28))));
  const donePath = samples.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const v = at(pr.frac);

  // cidades de contexto ao redor (sem marcas, só nomes de cidades)
  const onRoute = new Set([o.fromCity, o.toCity, ...route.pts.map((p) => p.name)]);
  const context = CITIES.filter((c) => c.country === cityById(o.fromCity).country && !onRoute.has(c.name) && c.lat > bounds.minLat && c.lat < bounds.maxLat && c.lon > bounds.minLon && c.lon < bounds.maxLon)
    .map((c) => ({ c, p: project(c.lat, c.lon) }))
    .filter(({ p }) => p.x > 8 && p.x < W - 8 && p.y > 8 && p.y < H - 8 && !P.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 16))
    .slice(0, big ? 16 : 8);

  const stops = (o.roadStops ?? []).map((st) => ({ st, p: at(Math.min(1, st.km / Math.max(1, o.distanceKm))) }));
  const stopEmoji = (k: string) => (k === 'restaurante' ? '🍽️' : k === 'cidade' ? '🏘️' : k === 'descanso' ? '😴' : '⛽');
  const moving = pr.phase === 'andando';
  const pct = Math.round(pr.frac * 100);

  return (
    <div className={`tripmap ${big ? 'big' : ''}`}>
      <div className="tm-where">
        <b className="small">{VEHICLE[o.mode]} {pr.where}</b>
        {pr.phase === 'andando' && pr.speedKmh > 0 && <span className="tiny muted"> • ~{pr.speedKmh} km/h</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="tm-svg" role="img" aria-label={`Mapa da viagem: ${pr.where}`}>
        <defs>
          <pattern id={`tmgrid-${booking.id}`} width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="currentColor" strokeOpacity="0.07" /></pattern>
        </defs>
        <rect width={W} height={H} rx="14" className="tm-bg" />
        <rect width={W} height={H} rx="14" fill={`url(#tmgrid-${booking.id})`} className="tm-grid" />
        {context.map(({ c, p }) => (
          <g key={c.id} className="tm-ctx">
            <circle cx={p.x} cy={p.y} r="2" />
            {big && !P.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 44) && <text x={p.x + 4} y={p.y + 3}>{c.name}</text>}
          </g>
        ))}
        <path d={basePath} className="tm-road" fill="none" />
        <path d={donePath} className="tm-done" fill="none" />
        {moving && <path d={donePath} className={`tm-flow ${route.air ? 'air' : ''}`} fill="none" />}
        {route.pts.map((p, i) => {
          const q = P[i];
          const end = i === 0 || i === P.length - 1;
          const passed = pr.frac >= p.at - 0.001;
          const crowded = !end && P.slice(0, i).some((w, k) => (k === 0 || P[k] !== w) && Math.hypot(w.x - q.x, w.y - q.y) < 40);
          return (
            <g key={p.name + i} className={`tm-city ${end ? 'end' : ''} ${passed ? 'passed' : ''}`}>
              <circle cx={q.x} cy={q.y} r={end ? 5 : 3} />
              {(end || (big && !crowded)) && <text x={q.x} y={q.y + (q.y < H / 2 ? 16 : -9)} textAnchor="middle">{p.name}</text>}
            </g>
          );
        })}
        {stops.map(({ st, p }, i) => {
          const isNow = pr.stopped?.stop.id === st.id;
          const isNext = pr.next?.stop.id === st.id;
          const done = i < pr.done;
          return (
            <g key={st.id} className={`tm-stop ${done ? 'done' : ''} ${isNow ? 'now' : ''} ${isNext ? 'next' : ''}`}>
              <circle cx={p.x} cy={p.y} r="8" />
              <text x={p.x} y={p.y + 4} textAnchor="middle">{stopEmoji(st.kind)}</text>
            </g>
          );
        })}
        <g className="tm-vehicle" style={{ transform: `translate(${v.x.toFixed(1)}px, ${v.y.toFixed(1)}px)` }}>
          <circle r="15" className={`tm-pulse ${moving ? 'go' : pr.phase === 'parado' ? 'stop' : ''}`} />
          <text textAnchor="middle" y="6" className="tm-veh">{VEHICLE[o.mode]}</text>
          {pr.phase === 'parado' && <text textAnchor="middle" y="-14" className="tm-pause">⏸</text>}
        </g>
      </svg>
      <div className="tm-bar"><Bar value={pct} tone="gold" thin /><span className="tiny bold">{pct}%</span></div>
      <div className="tm-stats">
        <div><span className="tiny muted upper">Faltam</span><b className="small">{pr.kmLeft.toLocaleString('pt-BR')} km</b></div>
        <div><span className="tiny muted upper">Tempo</span><b className="small">{fmtDuration(pr.minutesLeft)}</b></div>
        <div><span className="tiny muted upper">Chegada</span><b className="small">{fmtTime(pr.arrive)}</b></div>
        <div><span className="tiny muted upper">Percorrido</span><b className="small">{pr.km.toLocaleString('pt-BR')} km</b></div>
      </div>
      {pr.stopped && (
        <div className="tm-note stop">
          ⏸ Parada em {pr.stopped.stop.name}: o {o.mode === 'carro' ? 'carro' : 'ônibus'} segue às {fmtTime(pr.stopped.leaveAt)} (faltam {pr.stopped.minutesLeft} min).
          {o.mode === 'carro' && <span className="tiny muted"> {carStopKind(pr.stopped.stop.kind).hint}.</span>}
        </div>
      )}
      {pr.layover && <div className="tm-note stop">🔁 Conexão em {pr.layover.airport}: próximo voo às {fmtTime(pr.layover.leaveAt)}.</div>}
      {!pr.stopped && pr.next && moving && (
        <div className="tm-note">Próxima parada: <b>{pr.next.stop.name}</b> em {pr.next.inMin} min (a {pr.next.kmTo} km), às {fmtTime(pr.next.at)}.</div>
      )}
      {big && stops.length > 0 && (
        <div className="tm-list">
          {stops.map(({ st }, i) => {
            const state = i < pr.done ? 'done' : pr.stopped?.stop.id === st.id ? 'now' : 'todo';
            return (
              <div key={st.id} className={`tm-li ${state}`}>
                <span>{state === 'done' ? '✓' : state === 'now' ? '●' : '○'}</span>
                <span className="grow ellipsis">{stopEmoji(st.kind)} {st.name}</span>
                <span className="tiny muted">km {st.km} • {st.minutes} min</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Tela cheia do mapa, aberta pela janelinha "Agora" ou pelo cartão da viagem. */
export function TripMapModal({ bookingId, onClose }: { bookingId: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const b = g.bookings.find((x) => x.id === bookingId);
  if (!b) return null;
  return (
    <Modal title={`🗺️ ${cityById(b.option.fromCity).name} → ${cityById(b.option.toCity).name}`} onClose={onClose}>
      <TripMap booking={b} big />
      <Tip className="tiny dim" style={{ marginBottom: 0 }}>O veículo acompanha o relógio do jogo: acelere o tempo para vê-lo andar.</Tip>
    </Modal>
  );
}
