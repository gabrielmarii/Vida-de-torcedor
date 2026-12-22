import { useState, type ReactNode } from 'react';
import { ArrowRight, Briefcase, CalendarDays, FastForward, Heart, Home, MapPin, Moon, PersonStanding, Plane, Smile, Square, Trophy, Utensils, Users, Wallet, X } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { finalThemeFor } from '../../engine/finalDay';
import { venueOf } from '../../engine/world';
import { compName } from '../../engine/league';
import { upcoming } from '../../engine/calendar';
import { describeNow, type NowInfo } from '../../engine/narration';
import { liveFixture, liveView } from '../../engine/live';
import { DAY, fmtDate, fmtTime, minuteOfDay, startOfDay, WEEKDAYS_SHORT, weekday } from '../../engine/time';
import { brl, brlCompact } from '../../engine/util';
import type { Fixture } from '../../engine/types';
import { useNav } from '../nav';
import { Bar, Crest, Modal } from './ui';
import { DayScene } from './DayScene';
import { FinalBanner } from './FinalBanner';
import { RoutineSection } from './RoutinePanel';
import { TripMapModal } from './TripMap';
import { left } from './TimeControls';
import dormindo from '../../assets/cenas/dormindo.webp';
import noite from '../../assets/cenas/noite.webp';
import dia from '../../assets/cenas/dia.webp';
import viagem from '../../assets/cenas/viagem.webp';
import arquibancada from '../../assets/cenas/arquibancada.webp';
import estadio from '../../assets/cenas/estadio.webp';

type Scene = { id: 'dormindo' | 'noite' | 'dia' | 'viagem' | 'arquibancada'; img: string };

/** Cena ilustrada do momento. O quarto é do Corinthians; outros clubes usam a cena do dia com o próprio escudo. */
export function sceneOf(kind: string, minute: number, clubId: string, atStadium = false): Scene | null {
  if (kind === 'viagem') return { id: 'viagem', img: viagem };
  if (clubId !== 'corinthians') return null;
  if (atStadium) return { id: 'arquibancada', img: arquibancada };
  if (kind === 'sono') return { id: 'dormindo', img: dormindo };
  return minute >= 330 && minute < 1110 ? { id: 'dia', img: dia } : { id: 'noite', img: noite };
}

function NowIcon({ info }: { info: NowInfo }) {
  const p = { size: 26, 'aria-hidden': true } as const;
  if (info.tone === 'sleep') return <Moon {...p} fill="currentColor" />;
  if (info.tone === 'work') return <Briefcase {...p} />;
  if (info.tone === 'travel') return <Plane {...p} />;
  if (info.tone === 'match') return <Trophy {...p} />;
  if (info.kind === 'refeicao') return <Utensils {...p} />;
  if (info.tone === 'social') return <Users {...p} />;
  return <Home {...p} />;
}

/** "Hoje • 21:30", "Amanhã • 16:00", "Sáb, 16/01 • 18:30" */
export function whenLabel(t: number, now: number) {
  const d = Math.round((startOfDay(t) - startOfDay(now)) / DAY);
  const day = d === 0 ? 'Hoje' : d === 1 ? 'Amanhã' : `${WEEKDAYS_SHORT[weekday(t)]}, ${fmtDate(t).slice(0, 5)}`;
  return `${day} • ${fmtTime(t)}`;
}

export function HomeTop({ level, next, match, routine }: { level: string; next: Fixture | null; match: ReactNode; routine: ReactNode }) {
  const g = useGame((s) => s.game)!;
  const skip = useGame((s) => s.skip);
  const skipTo = useGame((s) => s.skipTo);
  const cancelSkip = useGame((s) => s.cancelSkip);
  const setLiveOpen = useGame((s) => s.setLiveOpen);
  const { go } = useNav();
  const [exact, setExact] = useState(false);
  const [sheet, setSheet] = useState<'rotina' | 'jogo' | 'mapa' | null>(null);

  const club = clubById(g.character.clubId);
  const info = describeNow(g);
  const live = liveFixture(g);
  const v = live ? liveView(live, g.now) : null;
  const scene = sceneOf(info.kind, minuteOfDay(g.now), club.id, info.emoji === '🏟️');
  const span = skip ? [skip.from, skip.target] : info.start && info.end ? [info.start, info.end] : null;
  const pct = span ? Math.max(0, Math.min(1, (g.now - span[0]) / (span[1] - span[0]))) : 0;
  const after = upcoming(g, 3).find((i) => i.start > g.now && !i.allDay);
  const trip = g.location.transit;
  const canSkip = !skip && info.skippable && !!info.end && info.end > g.now;
  // durante a partida o cartão mostra o jogo que está rolando
  const card = live ?? next;

  return (
    <section className="qt">
      <div className="qt-panel qt-me">
        <button className="qt-id" onClick={() => go('perfil')} aria-label="Abrir perfil">
          <Crest clubId={club.id} size={52} />
          <span className="qt-name"><b className="ellipsis">{g.character.firstName} {g.character.lastName}</b><i className="ellipsis">{level}</i></span>
        </button>
        <button className="qt-money" onClick={() => setExact((x) => !x)} aria-label="Saldo: toque para ver o valor exato">
          <Wallet size={24} aria-hidden /> <b className={exact ? 'exact' : ''}>{exact ? brl(g.finance.balance) : brlCompact(g.finance.balance)}</b>
        </button>
        <div className="qt-bars">
          <div><span><Heart size={18} color="#f0364a" aria-hidden /> Paixão <b>{Math.round(g.fan.passion)}%</b></span><Bar value={g.fan.passion} /></div>
          <div><span><Smile size={18} color="var(--accent)" aria-hidden /> Felicidade <b>{Math.round(g.needs.happiness)}%</b></span><Bar value={g.needs.happiness} /></div>
        </div>
      </div>

      <div className={`qt-scene ${scene?.id === 'dia' || scene?.id === 'noite' ? 'quarto' : ''} s-${scene?.id ?? 'clube'}`}>
        {scene ? <img className="qt-img" src={scene.img} alt="" decoding="async" /> : <><DayScene /><Crest clubId={club.id} size={120} /></>}
        {/* nas cenas do quarto os botões já fazem parte do desenho: aqui fica só a área de toque */}
        <button className="qt-spot spot-trophy" onClick={() => go('time', 'estante')} aria-label="Estante de títulos"><Trophy size={20} /></button>
        <button className="qt-spot spot-cal" onClick={() => go('calendario')} aria-label="Calendário"><CalendarDays size={20} /></button>
      </div>

      <div className="qt-panel qt-now">
        <div className="qt-now-row">
          <span className="qt-now-ico"><NowIcon info={info} /></span>
          <span className="qt-now-txt">
            <span><b>{skip ? skip.label : info.title}</b>{span && <em> até {fmtTime(span[1])}</em>}</span>
            {!span && <small>{after ? `A seguir: ${after.title}, ${whenLabel(after.start, g.now)}` : info.line}</small>}
          </span>
          {span && <span className="qt-left">{left(span[1] - g.now)} restantes</span>}
          {skip && <button className="qt-mini" onClick={cancelSkip} aria-label="Parar"><Square size={14} /></button>}
          {canSkip && <button className="qt-mini" onClick={() => skipTo(info.end!, `Fim: ${info.title}`)} aria-label="Pular até o fim"><FastForward size={16} /></button>}
        </div>
        {span && <div className="qt-prog"><span style={{ transform: `scaleX(${pct})` }} /></div>}
      </div>

      {live
        ? <button className="qt-cta" onClick={() => setLiveOpen(true)}><span className="live-dot" /> Assistir ao vivo <ArrowRight size={24} /></button>
        : trip
          ? <button className="qt-cta" onClick={() => setSheet('mapa')}><MapPin size={24} /> Ver mapa da viagem <ArrowRight size={24} /></button>
          : <button className="qt-cta" onClick={() => setSheet('rotina')}><PersonStanding size={26} /> Ver rotina <ArrowRight size={24} /></button>}

      {card && (!live && finalThemeFor(g, card)
        ? <div className="qt-final" role="button" tabIndex={0} onClick={() => setSheet('jogo')} onKeyDown={(e) => { if (e.key === 'Enter') setSheet('jogo'); }}><FinalBanner f={card} prep /></div>
        : (
          <button className="qt-match" style={{ backgroundImage: `url(${estadio})` }} onClick={() => (live ? setLiveOpen(true) : setSheet('jogo'))} aria-label="Ver opções do próximo jogo">
            <span className="qt-when">{v ? <><span className="live-dot" /> {v.clock.label}</> : whenLabel(card.kickoff, g.now)}</span>
            <span className="qt-team"><Crest clubId={card.home} size={76} /><b>{clubById(card.home).name}</b></span>
            <span className="qt-x">{v ? <b>{v.score[0]} x {v.score[1]}</b> : <X size={28} strokeWidth={1.4} aria-hidden />}<small>{compName(card)}</small></span>
            <span className="qt-team"><Crest clubId={card.away} size={76} /><b>{clubById(card.away).name}</b></span>
            <span className="qt-venue"><MapPin size={17} aria-hidden /> <span className="ellipsis">{venueOf(card).stadium}</span></span>
          </button>
        ))}

      {sheet === 'mapa' && trip && <TripMapModal bookingId={trip} onClose={() => setSheet(null)} />}
      {sheet === 'jogo' && <Modal title="Próximo jogo" onClose={() => setSheet(null)}><div className="qt-sheet">{match}</div></Modal>}
      {sheet === 'rotina' && <Modal title="Minha rotina" onClose={() => setSheet(null)}><div className="qt-sheet">{routine}</div><RoutineSection onClose={() => setSheet(null)} /></Modal>}
    </section>
  );
}
