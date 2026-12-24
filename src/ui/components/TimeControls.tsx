import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { ScreenHelp, Tip } from '../tips';
import { Sun, Bell, Search, ChevronDown, Map as MapIcon, ChevronUp, FastForward, Moon, Pause, Play, SkipForward, Square, Sunrise } from 'lucide-react';
import { useGame, SPEED_HINT, SPEED_LABEL, type Speed } from '../../store/gameStore';
import { cityById } from '../../data/cities';
import { clubById } from '../../data/clubs';
import { AGENDA_COLORS, upcoming } from '../../engine/calendar';
import { describeNow, weatherOf } from '../../engine/narration';
import { liveFixture, liveView } from '../../engine/live';
import { sleep } from '../../engine/actions';
import { DAY, HOUR, MIN, WEEKDAYS_SHORT, fmtDate, fmtDuration, fmtTime, fmtWeekdayDate, minuteOfDay, startOfDay, weekday } from '../../engine/time';
import { statusAt } from '../../engine/sim';
import { brl } from '../../engine/util';
import { Crest, Meter, Modal } from './ui';
import { ClimaSheet } from './ClimaSheet';
import { TripMap, TripMapModal } from './TripMap';
import { AutoSection } from './AutoPilot';
import { RoutineSection } from './RoutinePanel';
import { rideNow, roadTripOf } from '../../engine/caravanRoad';

const CaravanLive = lazy(() => import('./CaravanLive'));

const p2 = (n: number) => String(n).padStart(2, '0');

/** Tempo restante em formato curto ("1h20", "35min"). */
import { effectiveTheme, getTheme, setTheme, type Theme } from '../theme';
import { SoundButton } from './SoundPanel';
export const left = (ms: number) => fmtDuration(Math.max(0, Math.round(ms / MIN)));

// ---------- Barra superior ----------

export function TopBar({ onBell, onSearch }: { onBell: () => void; onSearch?: () => void }) {
  const [theme, setThemeState] = useState<Theme>(getTheme());
  useEffect(() => { const h = () => setThemeState(getTheme()); window.addEventListener('mvmf-theme', h); return () => window.removeEventListener('mvmf-theme', h); }, []);
  const g = useGame((s) => s.game)!;
  const speed = useGame((s) => s.speed);
  const skip = useGame((s) => s.skip);
  const setSpeed = useGame((s) => s.setSpeed);
  const [sheet, setSheet] = useState(false);
  const [clima, setClima] = useState(false);
  const unread = g.notifications.filter((n) => !n.read).length;
  const running = speed > 0 || !!skip;
  const lastSpeed = useRef<Speed>(1);
  if (speed > 0) lastSpeed.current = speed;
  const md = minuteOfDay(g.now);
  const w = weatherOf(g.location.cityId, g.now);
  const cycle = () => setSpeed(((speed === 0 ? lastSpeed.current : speed) % 3) + 1 as Speed);
  return (
    <>
    <header className="topbar">
      <div className="topbar-inner">
        <button className="clock grow" onClick={() => setSheet(true)} aria-label="Controle do tempo">
          <span className="time">
            <span className={`run-dot ${running ? 'on' : ''}`} />
            <span>{p2(Math.floor(md / 60))}<span className={`colon ${running ? 'blink' : ''}`}>:</span>{p2(md % 60)}</span>
            <span className="small muted clock-date">{WEEKDAYS_SHORT[weekday(g.now)]}, {fmtDate(g.now)}</span>
          </span>
          <span className="date row" style={{ gap: 6 }}>
            <span className="wx-btn" role="button" tabIndex={0} title="Clima e previsão" onClick={(e) => { e.stopPropagation(); setClima(true); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); setClima(true); } }}>{w.icon} {w.temp}°</span>
            <span className="ellipsis">📍 {cityById(g.location.cityId).name}</span>
            <span className="gold bold hide-sm">{brl(g.finance.balance)}</span>
          </span>
        </button>
        <div className="speed">
          <button className={`icon-btn ${running ? '' : 'on'}`} title={running ? 'Pausar' : 'Continuar'} onClick={() => setSpeed(running ? 0 : lastSpeed.current)}>
            {running ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button className={`icon-btn tb-extra speed-btn ${speed > 0 ? 'on' : ''}`} title="Trocar velocidade" onClick={cycle}>
            <span className="tiny bold">{SPEED_LABEL[(speed || lastSpeed.current) as Speed]}</span>
          </button>
          <button className="icon-btn" title="Pular tempo" onClick={() => setSheet(true)}><SkipForward size={16} /></button>
          <span className="tb-extra row" style={{ gap: 4 }}>
            <button className="icon-btn" title={effectiveTheme(theme) === 'claro' ? 'Tema escuro' : 'Tema claro'} aria-label="Alternar tema" onClick={() => { const n: Theme = effectiveTheme(theme) === 'claro' ? 'escuro' : 'claro'; setTheme(n); setThemeState(n); }}>{effectiveTheme(theme) === 'claro' ? <Moon size={16} /> : <Sun size={16} />}</button>
            <SoundButton />
            {onSearch && <button className="icon-btn" title="Buscar telas (Ctrl+K)" aria-label="Buscar telas" onClick={onSearch}><Search size={16} /></button>}
          </span>
          <ScreenHelp />
          <button className="icon-btn" title="Notificações" onClick={onBell}><Bell size={16} />{unread > 0 && <span className="badge">{unread > 9 ? '9+' : unread}</span>}</button>
        </div>
      </div>
      <div className="day-progress" aria-hidden><span style={{ width: `${(md / 1440) * 100}%` }} /></div>
    </header>
    {sheet && <TimeSheet onClose={() => setSheet(false)} />}
    {clima && <ClimaSheet onClose={() => setClima(false)} />}
    </>
  );
}

// ---------- Controle do tempo ----------

export function TimeSheet({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const speed = useGame((s) => s.speed);
  const setSpeed = useGame((s) => s.setSpeed);
  const skipTo = useGame((s) => s.skipTo);
  const skipMinutes = useGame((s) => s.skipMinutes);
  const run = useGame((s) => s.run);
  const lastSaved = useGame((s) => s.lastSaved);
  const items = useMemo(() => upcoming(g, 6).filter((i) => i.start > g.now && !i.allDay), [g]);
  const now = describeNow(g);
  const st = statusAt(g);
  const tomorrow7 = startOfDay(g.now) + (minuteOfDay(g.now) < 7 * 60 ? 0 : DAY) + 7 * HOUR;
  const go = (fn: () => void) => { fn(); onClose(); };
  return (
    <Modal title="⏱️ Controle do tempo" onClose={onClose}>
      <div className="time-hero">
        <div className="display">{fmtTime(g.now)}</div>
        <div className="small muted">{fmtWeekdayDate(g.now)} • {now.emoji} {now.title}</div>
        <div className="tiny dim">{lastSaved ? `Salvo automaticamente às ${new Date(lastSaved).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : 'O jogo salva sozinho enquanto você joga'}</div>
      </div>
      <div className="upper tiny muted mt">Velocidade</div>
      <div className="speed-grid">
        {([0, 1, 2, 3] as Speed[]).map((sp) => (
          <button key={sp} className={`speed-opt ${speed === sp ? 'on' : ''}`} onClick={() => setSpeed(sp)}>
            <b>{sp === 0 ? <Pause size={16} /> : SPEED_LABEL[sp]}</b>
            <span>{SPEED_HINT[sp]}</span>
          </button>
        ))}
      </div>
      <div className="upper tiny muted mt">Pular</div>
      <div className="skip-grid">
        <button className="btn" onClick={() => go(() => skipMinutes(30, '+30 minutos'))}>+30 min</button>
        <button className="btn" onClick={() => go(() => skipMinutes(60, '+1 hora'))}>+1 hora</button>
        <button className="btn" onClick={() => go(() => skipMinutes(180, '+3 horas'))}>+3 horas</button>
        {now.skippable && now.end && now.end > g.now && (
          <button className="btn primary" onClick={() => go(() => skipTo(now.end!, `Até o fim: ${now.title}`))}><FastForward size={15} /> Fim de "{now.title.split(' • ')[0]}"</button>
        )}
        {st.status !== 'trabalho' && !g.location.transit && (
          <button className="btn" onClick={() => go(() => run((s) => sleep(s)))}><Moon size={15} /> Dormir até 7h</button>
        )}
        <button className="btn" onClick={() => go(() => skipTo(tomorrow7, 'Até amanhã 7h'))}><Sunrise size={15} /> Amanhã 7h</button>
      </div>
      <AutoSection onClose={onClose} />
      <RoutineSection onClose={onClose} />
      <div className="upper tiny muted mt">Pular até o próximo acontecimento</div>
      <div className="col" style={{ marginTop: 6 }}>
        {items.length === 0 && <span className="small muted">Nada agendado nos próximos dias.</span>}
        {items.map((i) => (
          <button key={i.id} className="next-ev" onClick={() => go(() => skipTo(i.start, i.title))}>
            <span className="stripe" style={{ background: AGENDA_COLORS[i.kind] }} />
            <span className="grow" style={{ minWidth: 0, textAlign: 'left' }}>
              <span className="bold small ellipsis" style={{ display: 'block' }}>{i.title}</span>
              <span className="tiny muted">{fmtWeekdayDate(i.start)} {fmtTime(i.start)} • em {left(i.start - g.now)}</span>
            </span>
            <SkipForward size={16} />
          </button>
        ))}
      </div>
      <Tip className="tiny dim" style={{ marginBottom: 0 }}>O relógio para sozinho no apito inicial do seu time (para você acompanhar ao vivo) e quando acontece algo que pede uma decisão.</Tip>
    </Modal>
  );
}

// ---------- Janelinha "Agora" ----------

export function NowWidget() {
  const g = useGame((s) => s.game)!;
  const skip = useGame((s) => s.skip);
  const cancelSkip = useGame((s) => s.cancelSkip);
  const skipTo = useGame((s) => s.skipTo);
  const setLiveOpen = useGame((s) => s.setLiveOpen);
  const [open, setOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const info = describeNow(g);
  const tripB = g.location.transit ? g.bookings.find((x) => x.id === g.location.transit) : undefined;
  const ride = rideNow(g);
  const [rideOpen, setRideOpen] = useState(false);
  // escolheu o lugar no ônibus: entra na viagem
  const seated = ride && !roadTripOf(g, ride.id)?.back && roadTripOf(g, ride.id)?.role ? ride.id : null;
  const seatedBefore = useRef(seated);
  useEffect(() => { if (seated && seated !== seatedBefore.current) setRideOpen(true); seatedBefore.current = seated; }, [seated]);
  const live = liveFixture(g);

  if (live) {
    const v = liveView(live, g.now)!;
    return (
      <div className="now-widget live" onClick={() => setLiveOpen(true)} role="button">
        <span className="live-dot" />
        <Crest clubId={live.home} size={26} />
        <b className="now-score">{v.score[0]} <span className="muted">x</span> {v.score[1]}</b>
        <Crest clubId={live.away} size={26} />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="bold small ellipsis">{v.clock.label} • {clubById(live.home).short} x {clubById(live.away).short}</div>
          <div className="tiny muted ellipsis">{v.feed[0]?.text ?? 'Bola rolando'}</div>
        </div>
        <span className="chip tiny on">Ver</span>
        <div className="now-progress"><span style={{ width: `${v.clock.progress * 100}%` }} /></div>
      </div>
    );
  }

  const span = skip ? [skip.from, skip.target] : info.start && info.end ? [info.start, info.end] : null;
  const pct = span ? Math.max(0, Math.min(1, (g.now - span[0]) / (span[1] - span[0]))) : 0;
  const remain = span ? span[1] - g.now : 0;
  const next = upcoming(g, 3).find((i) => i.start > g.now && !i.allDay);
  // à toa não há o que mostrar: a janelinha só aparece quando algo está acontecendo
  if (!span && !ride && !tripB) return null;
  return (
    <div className={`now-widget tone-${skip ? 'skip' : info.tone} ${open ? 'open' : ''}`}>
      <div className="now-main" onClick={() => setOpen(!open)} role="button" aria-expanded={open}>
        <div className="now-ring" style={{ ['--p' as string]: `${pct * 360}deg` }}>
          <span>{skip ? '⏩' : info.emoji}</span>
        </div>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="bold small ellipsis">{skip ? `Avançando: ${skip.label}` : info.title}</div>
          <div key={skip ? 'skip' : info.line} className="tiny muted ellipsis now-line">{skip ? `${info.emoji} ${info.title}` : info.line}</div>
        </div>
        {span && <span className="tiny bold now-left">{left(remain)}</span>}
        {ride && !skip && <button className="btn sm" onClick={(e) => { e.stopPropagation(); setRideOpen(true); }}>Entrar</button>}
        {tripB && !ride && !skip && <button className="icon-btn" title="Mapa da viagem" onClick={(e) => { e.stopPropagation(); setMapOpen(true); }}><MapIcon size={15} /></button>}
        {skip ? (
          <button className="icon-btn" title="Parar" onClick={(e) => { e.stopPropagation(); cancelSkip(); }}><Square size={14} /></button>
        ) : info.skippable && info.end && info.end > g.now ? (
          <button className="icon-btn" title="Pular até o fim" onClick={(e) => { e.stopPropagation(); skipTo(info.end!, `Fim: ${info.title}`); }}><FastForward size={15} /></button>
        ) : (
          <span className="icon-btn ghost">{open ? <ChevronDown size={16} /> : <ChevronUp size={16} />}</span>
        )}
      </div>
      {span && <div className="now-progress"><span style={{ width: `${pct * 100}%` }} /></div>}
      {open && (
        <div className="now-more">
          <div className="row between tiny muted">
            <span>📍 {info.place}</span>
            {span && <span>{fmtTime(span[0])} → {fmtTime(span[1])}</span>}
          </div>
          {tripB ? <TripMap booking={tripB} /> : <p className="now-narr">“{info.line}”</p>}
          <div className="grid g3">
            <Meter label="Energia" value={g.needs.energy} />
            <Meter label="Sono" value={g.needs.sleep} />
            <Meter label="Fome" value={g.needs.satiety} />
          </div>
          {next && (
            <button className="next-ev mt" onClick={() => skipTo(next.start, next.title)}>
              <span className="stripe" style={{ background: AGENDA_COLORS[next.kind] }} />
              <span className="grow" style={{ textAlign: 'left', minWidth: 0 }}>
                <span className="tiny muted">A seguir • em {left(next.start - g.now)}</span>
                <span className="bold small ellipsis" style={{ display: 'block' }}>{next.title}</span>
              </span>
              <SkipForward size={16} />
            </button>
          )}
        </div>
      )}
      {rideOpen && ride && <Suspense fallback={null}><CaravanLive onClose={() => setRideOpen(false)} /></Suspense>}
      {mapOpen && tripB && <TripMapModal bookingId={tripB.id} onClose={() => setMapOpen(false)} />}
    </div>
  );
}
