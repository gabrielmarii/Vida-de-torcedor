// Meu mapa: todos os lugares que o personagem já visitou (cidades, estádios, passeios,
// viagens, memórias e fotos). Mapa SVG offline próprio (data/geoPaths.ts), sem APIs externas.

import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Minus, Plus, Locate } from 'lucide-react';
import '../placesmap.css';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { BRAZIL_STATES, GEO_SCALE, WORLD_PATHS } from '../../data/geoPaths';
import { CITIES, cityById, haversineKm } from '../../data/cities';
import { COUNTRY_GEO, FILTERS, buildPlaces, clubName, matchesFilter, placeStats, type MapPlace, type MapRoute, type PlaceFilter, type PlaceKind } from '../../engine/placesMap';
import { fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { Card, Crest, Empty, Modal, Seg, Stat } from '../components/ui';
import { OfflineMaps } from './TripExtras';

const W = 360;
const S = GEO_SCALE;
const gx = (lon: number) => (lon + 180) * S;
const gy = (lat: number) => (90 - lat) * S;
const MODE_EMOJI = { aviao: '✈️', onibus: '🚌', carro: '🚗', caravana: '🚐' } as const;
const KIND_EMOJI: Record<PlaceKind | 'casa', string> = { estadio: '🏟️', passeio: '📸', viagem: '🧳', memoria: '📖', casa: '🏠' };
const PRIORITY: PlaceKind[] = ['estadio', 'passeio', 'memoria', 'viagem'];

type Scope = 'brasil' | 'mundo';
interface View { k: number; tx: number; ty: number }

/** Enquadramento inicial de cada escopo (caixa em lon/lat). */
const BOX: Record<Scope, { lon0: number; lon1: number; lat0: number; lat1: number; h: number }> = {
  brasil: { lon0: -74, lon1: -34, lat0: 6, lat1: -34, h: 360 },
  mundo: { lon0: -180, lon1: 180, lat0: 78, lat1: -58, h: 200 },
};
function fit(scope: Scope): View {
  const b = BOX[scope];
  const k = Math.min(W / (gx(b.lon1) - gx(b.lon0)), b.h / (gy(b.lat1) - gy(b.lat0)));
  return { k, tx: W / 2 - ((gx(b.lon0) + gx(b.lon1)) / 2) * k, ty: b.h / 2 - ((gy(b.lat0) + gy(b.lat1)) / 2) * k };
}

const dominant = (p: MapPlace, f: PlaceFilter): PlaceKind | 'casa' => {
  if (f !== 'tudo') return f;
  const k = PRIORITY.find((x) => p.kinds.includes(x));
  return k ?? 'casa';
};

export function PlacesMapScreen() {
  const g = useGame((s) => s.game)!;
  const { places, routes } = useMemo(() => buildPlaces(g), [g]);
  const stats = useMemo(() => placeStats(g, places), [g, places]);
  const abroad = places.some((p) => p.country !== 'Brasil');
  const [scope, setScope] = useState<Scope>('brasil');
  const [filter, setFilter] = useState<PlaceFilter>('tudo');
  const [view, setView] = useState<View>(() => fit('brasil'));
  const [ghosts, setGhosts] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const H = BOX[scope].h;
  const base = useMemo(() => fit(scope), [scope]);

  const changeScope = (sc: Scope) => { setScope(sc); setView(fit(sc)); };
  const zoom = (f: number, cx = W / 2, cy = H / 2) => setView((v) => {
    const k = Math.max(base.k, Math.min(base.k * 22, v.k * f));
    const r = k / v.k;
    return { k, tx: cx - (cx - v.tx) * r, ty: cy - (cy - v.ty) * r };
  });
  const toUnits = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const onDown = (e: RPointerEvent<SVGSVGElement>) => { drag.current = { x: e.clientX, y: e.clientY, moved: false }; };
  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    d.moved = true;
    const r = svgRef.current!.getBoundingClientRect();
    const sx = W / r.width;
    d.x = e.clientX; d.y = e.clientY;
    setView((v) => ({ ...v, tx: v.tx + dx * sx, ty: v.ty + dy * sx }));
  };
  const onUp = () => { setTimeout(() => { drag.current = null; }, 0); };
  const onWheel = (e: React.WheelEvent) => { const p = toUnits(e); zoom(e.deltaY < 0 ? 1.25 : 0.8, p.x, p.y); };
  const tap = (fn: () => void) => () => { if (!drag.current?.moved) fn(); };

  const pt = (lat: number, lon: number) => ({ x: gx(lon) * view.k + view.tx, y: gy(lat) * view.k + view.ty });
  const shown = places.filter((p) => matchesFilter(p, filter));
  const visitedIds = new Set(places.map((p) => p.cityId));
  const geoVisited = new Set(stats.countries.map((c) => COUNTRY_GEO[c]).filter(Boolean));
  const stateVisited = new Set(stats.brStates);
  const stateName: Record<string, string> = {};
  for (const c of CITIES) if (c.country === 'Brasil') stateName[c.state] = c.state;

  // rótulos: gananciosos, sem sobrepor pins já rotulados
  const labeled: { x: number; y: number }[] = [];
  const labelOf = (p: MapPlace, x: number, y: number) => {
    if (view.k < base.k * 1.7 && !p.home) return false;
    if (labeled.some((l) => Math.abs(l.x - x) < 52 && Math.abs(l.y - y) < 12)) return false;
    labeled.push({ x, y }); return true;
  };
  const arc = (r: MapRoute) => {
    const a = pt(cityById(r.from).lat, cityById(r.from).lon), z = pt(cityById(r.to).lat, cityById(r.to).lon);
    if (r.mode !== 'aviao') return `M${a.x},${a.y} L${z.x},${z.y}`;
    const len = Math.hypot(z.x - a.x, z.y - a.y) || 1;
    return `M${a.x},${a.y} Q${(a.x + z.x) / 2 + ((z.y - a.y) / len) * len * 0.2},${(a.y + z.y) / 2 - ((z.x - a.x) / len) * len * 0.2} ${z.x},${z.y}`;
  };
  const showRoutes = filter === 'tudo' || filter === 'viagem';
  const sel = open ? places.find((p) => p.cityId === open) : undefined;
  const ghost = open && !sel ? cityById(open) : undefined;
  const home = cityById(g.character.homeCityId);

  return (
    <div className="stack pm">
      <Card title="🗺️ Meu mapa" aside={<span className="tiny muted">{stats.places} lugares</span>}>
        <div className="pm-stats">
          <Stat label="Cidades" value={stats.places} />
          <Stat label="Países" value={stats.countries.length} sub={abroad ? stats.countries.join(', ') : 'só Brasil'} />
          <Stat label="Estados" value={`${stats.brStates.length}/27`} sub={`${stats.brStatesPct}% do Brasil`} />
          <Stat label="Estádios" value={stats.stadiums} />
          <Stat label="Passeios" value={stats.spots} />
          <Stat label="Km viajados" value={stats.km.toLocaleString('pt-BR')} sub={stats.farthest && stats.farthest.km > 0 ? `mais longe: ${stats.farthest.name}` : undefined} />
        </div>
      </Card>

      <div className="pm-bar">
        <Seg options={[{ id: 'brasil' as Scope, label: '🇧🇷 Brasil' }, { id: 'mundo' as Scope, label: '🌎 Mundo' }]} value={scope} onChange={changeScope} />
      </div>
      <div className="pill-tabs" role="tablist">
        {FILTERS.map((f) => (
          <button key={f.id} role="tab" className={filter === f.id ? 'on' : ''} onClick={() => setFilter(f.id)}>{f.emoji} {f.label}</button>
        ))}
      </div>

      <div className="pm-wrap">
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="pm-svg" role="img" aria-label="Mapa dos lugares visitados"
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp} onWheel={onWheel}>
          <rect width={W} height={H} className="pm-sea" />
          <g transform={`translate(${view.tx} ${view.ty}) scale(${view.k})`}>
            {WORLD_PATHS.map((c) => (
              <path key={c.name} d={c.d} className={`pm-land ${geoVisited.has(c.name) ? 'seen' : ''} ${scope === 'brasil' && c.name === 'Brazil' ? 'hide' : ''}`} vectorEffect="non-scaling-stroke" />
            ))}
            {scope === 'brasil' && BRAZIL_STATES.map((st) => (
              <path key={st.sigla} d={st.d} className={`pm-land state ${stateVisited.has(st.sigla) ? 'seen' : ''}`} vectorEffect="non-scaling-stroke" />
            ))}
          </g>
          {showRoutes && routes.map((r) => (
            <path key={`${r.from}${r.to}${r.mode}`} d={arc(r)} className={`pm-route ${r.mode}`} style={{ strokeWidth: Math.min(3, 1 + r.n * 0.35) }} fill="none" />
          ))}
          {ghosts && scope === 'brasil' && CITIES.filter((c) => c.country === 'Brasil' && !visitedIds.has(c.id)).map((c) => {
            const p = pt(c.lat, c.lon);
            return <circle key={c.id} cx={p.x} cy={p.y} r={2.6} className="pm-ghost" onClick={tap(() => setOpen(c.id))} />;
          })}
          {shown.map((p) => {
            const { x, y } = pt(p.lat, p.lon);
            const kind = dominant(p, filter);
            const n = filter === 'estadio' ? p.stadiums.length : filter === 'passeio' ? p.spots.length : filter === 'memoria' ? p.memories.length : 0;
            const lbl = labelOf(p, x, y);
            return (
              <g key={p.cityId} className={`pm-pin ${kind}`} transform={`translate(${x} ${y})`} onClick={tap(() => setOpen(p.cityId))} role="button" aria-label={p.name}>
                <circle r={9} className="pm-hit" />
                <circle r={7.5} className="pm-dot" />
                <text y={3.6} textAnchor="middle" className="pm-emoji">{KIND_EMOJI[kind]}</text>
                {n > 1 && <g transform="translate(6 -6)"><circle r={5} className="pm-count" /><text y={2.6} textAnchor="middle" className="pm-n">{n}</text></g>}
                {lbl && <text y={-12} textAnchor="middle" className="pm-name">{p.name}</text>}
              </g>
            );
          })}
        </svg>
        <div className="pm-zoom">
          <button className="icon-btn" aria-label="Aproximar" onClick={() => zoom(1.6)}><Plus size={16} /></button>
          <button className="icon-btn" aria-label="Afastar" onClick={() => zoom(1 / 1.6)}><Minus size={16} /></button>
          <button className="icon-btn" aria-label="Recentralizar" onClick={() => setView(fit(scope))}><Locate size={16} /></button>
        </div>
      </div>
      <div className="pm-legend tiny muted">
        <span>🏟️ estádio</span><span>📸 passeio</span><span>📖 memória</span><span>🧳 viagem</span><span>🏠 casa</span>
        {scope === 'brasil' && <label className="pm-ghost-toggle"><input type="checkbox" checked={ghosts} onChange={(e) => setGhosts(e.target.checked)} /> cidades a conhecer</label>}
      </div>

      <Card title={`Lugares ${filter === 'tudo' ? 'visitados' : FILTERS.find((f) => f.id === filter)!.label.toLowerCase()}`}>
        {shown.filter((p) => !(p.home && p.kinds.length === 0)).length === 0 ? (
          <Empty>Nada por aqui ainda. Vá a jogos, faça passeios e viaje: os pins aparecem sozinhos.</Empty>
        ) : (
          <div className="pm-list">
            {shown.filter((p) => !(p.home && p.kinds.length === 0)).map((p) => (
              <button key={p.cityId} className="pm-row" onClick={() => setOpen(p.cityId)}>
                <span className="pm-row-ico">{KIND_EMOJI[dominant(p, filter)]}</span>
                <span className="grow col" style={{ gap: 1 }}>
                  <b className="small">{p.name}{p.state ? ` • ${p.state}` : ''}</b>
                  <span className="tiny muted">
                    {[p.stadiums.length ? `${p.stadiums.length} estádio${p.stadiums.length > 1 ? 's' : ''}` : '', p.spots.length ? `${p.spots.length} passeio${p.spots.length > 1 ? 's' : ''}` : '', p.memories.length ? `${p.memories.length} memória${p.memories.length > 1 ? 's' : ''}` : '', p.nights ? `${p.nights} noite${p.nights > 1 ? 's' : ''}` : ''].filter(Boolean).join(' • ') || 'visitada'}
                  </span>
                </span>
                <span className="tiny muted">{fmtDate(p.last)}</span>
              </button>
            ))}
          </div>
        )}
      </Card>

      <OfflineMaps />

      {sel && <PlaceModal p={sel} onClose={() => setOpen(null)} />}
      {ghost && (
        <GhostModal id={ghost.id} name={ghost.name} state={ghost.state} km={Math.round(haversineKm(home, ghost))} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}

function GhostModal({ id, name, state, km, onClose }: { id: string; name: string; state: string; km: number; onClose: () => void }) {
  const go = useNav((s) => s.go);
  return (
    <Modal title={`📍 ${name}${state ? ` • ${state}` : ''}`} onClose={onClose}>
      <p className="small">Você ainda não conhece este lugar. Fica a cerca de {km.toLocaleString('pt-BR')} km de casa (em linha reta).</p>
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn primary" onClick={() => { onClose(); go('viagens', 'roteiro', { planCity: id }); }}>Planejar viagem</button>
        <button className="btn" onClick={() => { onClose(); go('viagens', 'passeios', { city: id }); }}>Ver passeios</button>
      </div>
    </Modal>
  );
}

function PlaceModal({ p, onClose }: { p: MapPlace; onClose: () => void }) {
  const go = useNav((s) => s.go);
  return (
    <Modal title={`${p.home ? '🏠' : '📍'} ${p.name}${p.state ? ` • ${p.state}` : ''}`} onClose={onClose}>
      <div className="pm-facts small">
        <span>Primeira vez: <b>{fmtDate(p.first)}</b></span>
        <span>Última: <b>{fmtDate(p.last)}</b></span>
        {p.visits > 0 && <span>Visitas: <b>{p.visits}</b></span>}
        {p.nights > 0 && <span>Noites: <b>{p.nights}</b></span>}
        {p.spent > 0 && <span>Gasto aprox.: <b>{brl(p.spent)}</b></span>}
        <span>{p.country}</span>
      </div>
      {p.stadiums.length > 0 && (
        <section className="pm-sec"><h4>🏟️ Estádios</h4>
          {p.stadiums.map((e) => (
            <div key={e.stadium} className="pm-item">
              <Crest clubId={e.clubId} size={30} />
              <span className="grow col" style={{ gap: 1 }}>
                <b className="small">{e.stadium}</b>
                <span className="tiny muted">{clubName(e.clubId)} • {e.visits} jogo{e.visits > 1 ? 's' : ''} • {e.w}V {e.d}E {e.l}D • {fmtDate(e.first)}</span>
              </span>
              {e.rating ? <span className="tiny">⭐ {e.rating}</span> : null}
            </div>
          ))}
        </section>
      )}
      {p.spots.length > 0 && (
        <section className="pm-sec"><h4>📸 Passeios</h4>
          {p.spots.map((e) => (
            <div key={e.spotId} className="pm-item">
              <span className="pm-item-ico">{e.emoji}</span>
              <span className="grow col" style={{ gap: 1 }}>
                <b className="small">{e.name}</b>
                <span className="tiny muted">{e.times}x • {fmtDate(e.last)}{e.with.length ? ` • com ${e.with.join(', ')}` : ' • sozinho'}{e.spent ? ` • ${brl(e.spent)}` : ''}</span>
              </span>
            </div>
          ))}
        </section>
      )}
      {p.trips.length > 0 && (
        <section className="pm-sec"><h4>🧳 Viagens até aqui</h4>
          {p.trips.slice(-6).reverse().map((t) => (
            <div key={t.id} className="pm-item">
              <span className="pm-item-ico">{MODE_EMOJI[t.mode]}</span>
              <span className="grow col" style={{ gap: 1 }}>
                <b className="small">{t.from} → {t.to}</b>
                <span className="tiny muted">{fmtDate(t.at)} • {t.km.toLocaleString('pt-BR')} km{t.price ? ` • ${brl(t.price)}` : ''}</span>
              </span>
            </div>
          ))}
        </section>
      )}
      {p.memories.length > 0 && (
        <section className="pm-sec"><h4>📖 Memórias e fotos</h4>
          {p.memories.map((m) => (
            <div key={m.id} className="pm-item">
              <span className="pm-item-ico">{m.art}</span>
              <span className="grow col" style={{ gap: 1 }}>
                <b className="small">{m.title}</b>
                <span className="tiny muted">{fmtDate(m.t)}{m.photo ? ' • 📷 foto no Telefone' : ''}</span>
              </span>
            </div>
          ))}
          <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
            <button className="btn" onClick={() => { onClose(); go('perfil', 'memorias'); }}>Abrir Memórias</button>
          </div>
        </section>
      )}
      {p.stadiums.length + p.spots.length + p.trips.length + p.memories.length === 0 && <p className="small muted">{p.home ? 'Sua cidade. Daqui saem todas as viagens.' : 'Você passou por aqui.'}</p>}
    </Modal>
  );
}
