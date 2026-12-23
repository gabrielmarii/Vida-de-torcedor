import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { Bell, LayoutGrid, Pause, Play, Search, SkipForward } from 'lucide-react';
import { useGame, SPEED_LABEL, type Speed } from '../../store/gameStore';
import { useNav, type TabId } from '../nav';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { divisionInfo } from '../../engine/brasil';
import { compName, nextFixtureOf, standings } from '../../engine/league';
import { zoneAt, zonesOf, type HubComp } from '../../engine/compHub';
import { venueOf } from '../../engine/world';
import { liveFixture } from '../../engine/live';
import { upcoming } from '../../engine/calendar';
import { buildToday } from '../../engine/today';
import { paperEditions } from '../../engine/media';
import { unreadCount } from '../../engine/phone';
import { weatherOf } from '../../engine/narration';
import { DAY, dateParts, fmtDate, fmtTime, fmtWeekdayDate } from '../../engine/time';
import { brlCompact } from '../../engine/util';
import type { Fixture, GameState } from '../../engine/types';
import { BrandMark, CompMark, Crest, hasBrandLogo } from './ui';
import { TimeSheet, left } from './TimeControls';
import { HomeScreen } from '../screens/HomeScreen';
import { clubPalette } from '../clubPalette';
import { compCard } from '../../data/compCard';
import tunel from '../../assets/console/tunel.webp';
import mesa from '../../assets/console/mesa.webp';
import cachecol from '../../assets/console/cachecol.webp';
import microfones from '../../assets/console/microfones.webp';
import '../console.css';

const TABS: { id: TabId; label: string }[] = [
  { id: 'inicio', label: 'Início' },
  { id: 'time', label: 'Meu time' },
  { id: 'viagens', label: 'Viagens' },
  { id: 'trabalho', label: 'Trabalho' },
  { id: 'financas', label: 'Dinheiro' },
  { id: 'telefone', label: 'Telefone' },
  { id: 'social', label: 'Amigos' },
  { id: 'perfil', label: 'Minha vida' },
];

interface Story { id: string; t: number; title: string; body: string; art: 'coletiva' | 'tunel'; to: [TabId, string?] }

/** "COR 2 x 0 VAS" vira "Corinthians 2 x 0 Vasco da Gama": na tela inicial há espaço para o nome. */
function spellNames(g: GameState, fixtureId: string, text: string) {
  const f = g.league.fixtures.find((x) => x.id === fixtureId);
  if (!f) return text;
  return [f.home, f.away].map(clubById).reduce((t, c) => t.replace(new RegExp(`\\b${c.short}\\b`, 'g'), c.name), text);
}

/** "1 convite(s)" vira "1 convite"; "3 convite(s)" vira "3 convites". */
const plural = (t: string) => t.replace(/^1 (.*?)\(s\)/, '1 $1').replace(/\(s\)/g, 's');

/** Manchetes do seu clube: jornal do dia seguinte e notícias que não são só placar. */
function stories(g: GameState): Story[] {
  const paper: Story[] = paperEditions(g).slice(0, 3).map((c, i) => ({ id: c.id, t: c.t, title: spellNames(g, c.fixtureId, c.headline), body: c.sub, art: i % 2 ? 'tunel' : 'coletiva', to: ['telefone'] }));
  const seen = new Set(paperEditions(g).map((c) => c.t));
  const news: Story[] = g.league.news
    .filter((n) => n.clubId === g.character.clubId && !(n.kind === 'resultado' && seen.has(n.t)))
    .slice(0, 3)
    .map((n) => ({ id: n.id, t: n.t, title: n.title, body: n.body, art: n.kind === 'resultado' || n.kind === 'titulo' ? 'tunel' : 'coletiva', to: ['time'] }));
  return [...paper, ...news].sort((a, b) => b.t - a.t).slice(0, 4);
}

function useMedia(q: string) {
  return useSyncExternalStore((fn) => { const m = matchMedia(q); m.addEventListener('change', fn); return () => m.removeEventListener('change', fn); }, () => matchMedia(q).matches, () => false);
}

export default function ConsoleHome({ onBell, onSearch, onMore }: { onBell: () => void; onSearch: () => void; onMore: () => void }) {
  const g = useGame((s) => s.game)!;
  const { go } = useNav();
  const club = clubById(g.character.clubId);
  const pal = useMemo(() => clubPalette(club.colors, club.id), [club]);
  const div = divisionInfo(g.league, club.id);
  const unread = unreadCount(g);
  const vars = { '--k-accent': pal.accent, '--k-onaccent': pal.onAccent, '--k-top': pal.top, '--c-deep': pal.deep, '--c-panel': pal.panel, '--c-mid': pal.mid, '--k-mask': `url(${cachecol})` } as CSSProperties;
  useEffect(() => {
    document.documentElement.dataset.home = 'console';
    // as outras fotos já ficam prontas: trocar de manchete não pisca
    for (const src of [tunel, mesa]) new Image().src = src;
    return () => { delete document.documentElement.dataset.home; };
  }, []);
  return (
    <div className="k" style={vars}>
      <div className="k-bg" aria-hidden><i /><i /><i /></div>
      <div className="k-screen">
        <header className="k-head">
          <button className="k-club" onClick={() => go('time')}>
            <Crest clubId={club.id} size={50} />
            <span><b>{club.name}</b><small>{div.label} {g.league.season}</small></span>
          </button>
          <Clock onBell={onBell} onSearch={onSearch} />
        </header>
        <nav className="k-tabs" aria-label="Menu principal" data-noswipe>
          {TABS.map((t) => (
            <button key={t.id} className={t.id === 'inicio' ? 'on' : ''} aria-current={t.id === 'inicio' ? 'page' : undefined} onClick={() => go(t.id)}>
              <span>{t.label}{t.id === 'telefone' && unread > 0 && <i>{unread > 99 ? '99+' : unread}</i>}</span>
            </button>
          ))}
          <button aria-label="Mais telas" onClick={onMore}><span><LayoutGrid size={16} /></span></button>
        </nav>
        <Games g={g} />
        <DayPanel g={g} />
        <TablePanel g={g} />
        <NewsPanel g={g} />
      </div>
      <div className="k-rest"><HomeScreen embedded /></div>
    </div>
  );
}

function Clock({ onBell, onSearch }: { onBell: () => void; onSearch: () => void }) {
  const g = useGame((s) => s.game)!;
  const speed = useGame((s) => s.speed);
  const skip = useGame((s) => s.skip);
  const setSpeed = useGame((s) => s.setSpeed);
  const [sheet, setSheet] = useState(false);
  const [last, setLast] = useState<Speed>(1);
  const running = speed > 0 || !!skip;
  const w = weatherOf(g.location.cityId, g.now);
  const unread = g.notifications.filter((n) => !n.read).length;
  const cycle = () => { const n = ((speed || last) % 3 + 1) as Speed; setLast(n); setSpeed(n); };
  return (
    <div className="k-clock">
      <button className="k-time" onClick={() => setSheet(true)} aria-label="Controle do tempo">
        <b>{fmtTime(g.now)}</b>
        <small>{fmtWeekdayDate(g.now)}<br />{cityById(g.location.cityId).name}, {w.temp}°</small>
      </button>
      <div className="k-ctl">
        <button className={running ? '' : 'on'} aria-label={running ? 'Pausar' : 'Continuar'} onClick={() => setSpeed(running ? 0 : last)}>{running ? <Pause size={17} /> : <Play size={17} />}</button>
        <button aria-label="Trocar velocidade" onClick={cycle}><b>{SPEED_LABEL[(speed || last) as Speed]}</b></button>
        <button aria-label="Pular tempo" onClick={() => setSheet(true)}><SkipForward size={17} /></button>
        <button aria-label="Buscar telas" onClick={onSearch}><Search size={17} /></button>
        <button aria-label="Notificações" onClick={onBell}><Bell size={17} />{unread > 0 && <i>{unread > 99 ? '99+' : unread}</i>}</button>
      </div>
      {sheet && <TimeSheet onClose={() => setSheet(false)} />}
    </div>
  );
}

/** Próximos quatro jogos. O primeiro traz as ações; em pé ele fica maior. */
function Games({ g }: { g: GameState }) {
  const { go } = useNav();
  const skipTo = useGame((s) => s.skipTo);
  const setLiveOpen = useGame((s) => s.setLiveOpen);
  const my = g.character.clubId;
  const live = liveFixture(g);
  const next = live ?? nextFixtureOf(g.league, my, g.now);
  const games = useMemo(
    () => (next ? [next, ...g.league.fixtures.filter((f) => (f.home === my || f.away === my) && !f.played && f.id !== next.id && f.kickoff > next.kickoff).sort((a, b) => a.kickoff - b.kickoff).slice(0, 3)] : []),
    [g.league.fixtures, next, my],
  );
  if (!next) return <section className="k-games"><div className="k-game first"><p className="k-none">Sem jogo marcado. O calendário da próxima temporada sai em breve.</p></div></section>;
  const has = (f: Fixture) => g.tickets.some((t) => t.fixtureId === f.id && t.status === 'valido');
  const away = venueOf(next).cityId !== g.character.homeCityId;
  return (
    <section className="k-games" data-noswipe aria-label="Próximos jogos">
      {games.slice(0, 1).map((f) => card(f, 0))}
      <div className="k-next">
        {games.slice(1).map((f, i) => card(f, i + 1))}
        <Wallet g={g} next={next} />
      </div>
    </section>
  );

  function card(f: Fixture, i: number) {
        const d = dateParts(f.kickoff);
        const color = compCard(f);
        return (
          <div key={f.id} className={`k-game ${i === 0 ? 'first' : ''}`} style={{ '--g-bg': color.bg, '--g-tag': color.tag } as CSSProperties}>
            <span className="k-comp"><b>{compName(f)}</b>{i === 0 && <em>{live ? 'Ao vivo' : `Em ${left(f.kickoff - g.now)}`}</em>}</span>
            <button className="k-match" onClick={() => go('time', has(f) ? 'jogos' : 'ingressos', { fixture: f.id })}>
              <Crest clubId={f.home} size={56} />
              <span className="k-when">
                <CompMark comp={f.comp} group={f.group} name={compName(f)} height={i === 0 ? 30 : 28} />
                <b>{fmtTime(f.kickoff)}</b>
              </span>
              <Crest clubId={f.away} size={56} />
              <small className="k-where">{venueOf(f).stadium}<br />{i === 0 ? fmtWeekdayDate(f.kickoff) : `${d.d}/${d.m}/${d.y}`}{has(f) ? ', ingresso na mão' : ''}</small>
            </button>
            {i === 0 && (
              <div className="k-acts">
                {live
                  ? <button className="k-btn go" onClick={() => setLiveOpen(true)}>Assistir ao vivo</button>
                  : <button className="k-btn go" onClick={() => skipTo(f.kickoff, 'Até o apito inicial')}>Ir até o jogo</button>}
                {!live && !has(f) && <button className="k-btn" onClick={() => go('time', 'ingressos', { fixture: f.id })}>Ingresso</button>}
                {!live && away && <button className="k-btn" onClick={() => go('viagens', 'planejar', { fixture: f.id })}>Viagem</button>}
              </div>
            )}
          </div>
        );
  }
}

function Wallet({ g, next }: { g: GameState; next: Fixture }) {
  const { go } = useNav();
  const tv = next.broadcast.filter((b) => hasBrandLogo('tv', b)).slice(0, 3);
  return (
    <div className="k-game k-wallet">
      <button onClick={() => go('financas')}><small>Na conta</small><b>{brlCompact(g.finance.balance)}</b></button>
      <button onClick={() => go('telefone')}><small>Seguidores</small><b>{g.phone.followers.toLocaleString('pt-BR')}</b></button>
      <div><small>Na TV</small><span className="k-tv">{tv.length ? tv.map((b) => <BrandMark key={b} kind="tv" id={b} name={b} height={26} />) : next.broadcast.slice(0, 2).join(', ')}</span></div>
    </div>
  );
}

/** Seu dia: o que pede atenção hoje; sem pendência, os próximos compromissos. */
function DayPanel({ g }: { g: GameState }) {
  const { go } = useNav();
  const f = nextFixtureOf(g.league, g.character.clubId, g.now);
  const matchDay = !!f && f.kickoff - g.now < DAY / 2;
  const today = buildToday(g).map((i) => ({ id: i.id, text: plural(f ? spellNames(g, f.id, i.text.replace(' · ', ', ')) : i.text), sub: '', tone: i.tone as string, to: i.to as [TabId, string?] }));
  const later = upcoming(g, 6).filter((i) => i.start > g.now && !i.kind.startsWith('jogo')).map((i) => ({ id: i.id, text: i.title, sub: `${fmtDate(i.start)}${i.allDay ? '' : `, ${fmtTime(i.start)}`}`, tone: 'info', to: ['calendario'] as [TabId, string?] }));
  const list = [...today, ...later].slice(0, 3);
  return (
    <section className="k-panel k-day">
      <div className="k-art" aria-hidden style={{ backgroundImage: `url(${matchDay ? tunel : mesa})` }}>{!matchDay && !clubPalette(clubById(g.character.clubId).colors).neutral && <i />}</div>
      <div className="k-cap">
        <h2>{matchDay ? 'Hoje tem jogo' : 'Seu dia'}</h2>
        {list.length === 0 && <p>Dia livre, sem pendências. Bom para chamar a galera.</p>}
        {list.map((i) => <button key={i.id} className={i.tone} onClick={() => go(i.to[0], i.to[1])}>{i.text}{i.sub && <small>{i.sub}</small>}</button>)}
      </div>
    </section>
  );
}

function TablePanel({ g }: { g: GameState }) {
  const { go } = useNav();
  const my = g.character.clubId;
  const low = useMedia('(max-height: 520px)');
  const tiny = useMedia('(max-height: 380px)');
  const wide = useMedia('(min-width: 1000px) and (min-height: 700px)');
  const f = nextFixtureOf(g.league, my, g.now);
  const div = divisionInfo(g.league, my);
  const uf = f?.comp === 'estadual' ? f.group : undefined;
  const rows = useMemo(() => (uf ? standings(g.league, 'estadual', uf) : standings(g.league, div.comp, div.group)), [g.league, uf, div.comp, div.group]);
  const zones = zonesOf((uf ? 'estadual' : div.comp) as HubComp, rows.length);
  const size = wide ? 10 : tiny ? 4 : low ? 6 : 8;
  const pos = rows.findIndex((r) => r.clubId === my);
  const from = Math.max(0, Math.min(rows.length - size, pos - Math.floor(size / 2)));
  return (
    <section className="k-panel k-table">
      <button onClick={() => go('time', 'tabela')} aria-label="Abrir classificação">
        <h2>{uf && f ? compName(f) : div.label}</h2>
        <ol>
          {rows.slice(from, from + size).map((r, i) => (
            <li key={r.clubId} className={r.clubId === my ? 'me' : ''} title={zoneAt(zones, from + i + 1)?.label} style={{ ['--zone' as string]: zoneAt(zones, from + i + 1)?.color }}>
              <i>{from + i + 1}</i><Crest clubId={r.clubId} size={20} /><span>{clubById(r.clubId).name}</span><b>{r.pts}</b>
            </li>
          ))}
        </ol>
      </button>
    </section>
  );
}

function NewsPanel({ g }: { g: GameState }) {
  const { go } = useNav();
  const list = stories(g);
  const [at, setAt] = useState(0);
  const my = clubById(g.character.clubId);
  const s = list[Math.min(at, list.length - 1)] ?? { id: '0', t: g.now, title: `A temporada do ${my.name} está começando`, body: 'As manchetes do seu time aparecem aqui depois de cada jogo.', art: 'tunel' as const, to: ['time'] as [TabId, string?] };
  return (
    <section className="k-panel k-news">
      {s.art === 'coletiva' ? (
        <div className="k-wall" aria-hidden>
          <div>{Array.from({ length: 28 }, (_, i) => <span key={i}><Crest clubId={my.id} size={46} /></span>)}</div>
          <img src={microfones} alt="" />
        </div>
      ) : <div className="k-art" aria-hidden style={{ backgroundImage: `url(${tunel})` }} />}
      <button className="k-cap" onClick={() => go(s.to[0], s.to[1])}>
        <h2>{s.title}</h2>
        <p>{s.body}</p>
      </button>
      {list.length > 1 && (
        <div className="k-dots">
          {list.map((x, i) => <button key={x.id} className={x.id === s.id ? 'on' : ''} aria-label={`Manchete ${i + 1}`} onClick={() => setAt(i)} />)}
        </div>
      )}
    </section>
  );
}
