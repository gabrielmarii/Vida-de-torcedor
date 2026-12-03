import { useEffect, useState } from 'react';
import { Bell, Briefcase, CalendarDays, Home, Pause, Play, Plane, ShoppingBag, SkipForward, Trophy, User, Users, Wallet, FastForward, Clock } from 'lucide-react';
import { useGame, SPEED_LABEL, type Speed } from '../store/gameStore';
import { useNav, type TabId } from './nav';
import { CharacterCreation } from './screens/CharacterCreation';
import { HomeScreen } from './screens/HomeScreen';
import { CalendarScreen } from './screens/CalendarScreen';
import { TeamScreen } from './screens/TeamScreen';
import { WorkScreen } from './screens/WorkScreen';
import { SocialScreen } from './screens/SocialScreen';
import { TravelScreen } from './screens/TravelScreen';
import { FinanceScreen } from './screens/FinanceScreen';
import { ShopScreen } from './screens/ShopScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { EventModal } from './components/EventModal';
import { NotificationsPanel } from './components/NotificationsPanel';
import { clubById } from '../data/clubs';
import { cityById } from '../data/cities';
import { WEEKDAYS_SHORT, fmtDate, fmtTime, weekday } from '../engine/time';
import { brl } from '../engine/util';
import { statusAt } from '../engine/sim';
import { advance } from '../engine/sim';
import { minutesToNext } from '../engine/calendar';

const NAV: { id: TabId; label: string; icon: typeof Home }[] = [
  { id: 'inicio', label: 'Início', icon: Home },
  { id: 'calendario', label: 'Calendário', icon: CalendarDays },
  { id: 'time', label: 'Meu Time', icon: Trophy },
  { id: 'trabalho', label: 'Trabalho', icon: Briefcase },
  { id: 'social', label: 'Social', icon: Users },
  { id: 'viagens', label: 'Viagens', icon: Plane },
  { id: 'financas', label: 'Finanças', icon: Wallet },
  { id: 'compras', label: 'Compras', icon: ShoppingBag },
  { id: 'perfil', label: 'Perfil', icon: User },
];

export function App() {
  const game = useGame((s) => s.game);
  const tick = useGame((s) => s.tick);
  const clubId = game?.character.clubId;

  useEffect(() => {
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [tick]);

  useEffect(() => {
    if (!clubId) return;
    const c = clubById(clubId);
    const root = document.documentElement;
    const dark = (hex: string) => (parseInt(hex.slice(1, 3), 16) * 299 + parseInt(hex.slice(3, 5), 16) * 587 + parseInt(hex.slice(5, 7), 16) * 114) / 1000 < 60;
    // cor do clube no tema (vermelho/vinho como padrão quando a cor é escura demais)
    root.style.setProperty('--club', dark(c.colors[0]) || c.colors[0] === '#ffffff' ? '#7a1f3d' : c.colors[0]);
    root.style.setProperty('--club2', c.colors[1]);
  }, [clubId]);

  if (!game) return <CharacterCreation />;
  return <GameShell />;
}

function GameShell() {
  const { tab, sub, go } = useNav();
  const toasts = useGame((s) => s.toasts);
  const dismiss = useGame((s) => s.dismissToast);
  const [notifOpen, setNotifOpen] = useState(false);
  const Screen = {
    inicio: HomeScreen, calendario: CalendarScreen, time: TeamScreen, trabalho: WorkScreen, social: SocialScreen,
    viagens: TravelScreen, financas: FinanceScreen, compras: ShopScreen, perfil: ProfileScreen,
  }[tab];
  return (
    <div className="app">
      <nav className="side-nav">
        <div className="brand"><span style={{ fontSize: 28 }}>⚽</span><b>Minha Vida,<br />Meu Futebol</b></div>
        {NAV.map((n) => (
          <button key={n.id} className={`nav-item ${tab === n.id ? 'on' : ''}`} onClick={() => go(n.id)}>
            <n.icon size={20} /> {n.label}
          </button>
        ))}
      </nav>
      <div className="main">
        <TopBar onBell={() => setNotifOpen(true)} />
        <main className="content" key={tab + (sub ?? '')}>
          <Screen />
        </main>
      </div>
      <nav className="bottom-nav">
        {NAV.map((n) => (
          <button key={n.id} className={`nav-item ${tab === n.id ? 'on' : ''}`} onClick={() => go(n.id)}>
            <n.icon size={21} /> {n.label}
          </button>
        ))}
      </nav>
      <EventModal />
      {notifOpen && <NotificationsPanel onClose={() => setNotifOpen(false)} />}
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.ok ? 'ok' : 'err'}`} onClick={() => dismiss(t.id)}>{t.text}</div>
        ))}
      </div>
    </div>
  );
}

const STATUS_LABEL = { trabalho: '💼 Trabalhando', sono: '😴 Dormindo', transito: '🧳 Em trânsito', atividade: '⏳ Ocupado', livre: '🙂 Livre' };

function TopBar({ onBell }: { onBell: () => void }) {
  const g = useGame((s) => s.game)!;
  const speed = useGame((s) => s.speed);
  const setSpeed = useGame((s) => s.setSpeed);
  const act = useGame((s) => s.act);
  const unread = g.notifications.filter((n) => !n.read).length;
  const st = statusAt(g);
  const label = g.activity && g.activity.until > g.now ? `⏳ ${g.activity.label}` : st.absentFromWork ? '⚠️ Faltando ao trabalho' : STATUS_LABEL[st.status];
  const speeds: Speed[] = [1, 2, 3];
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="clock grow">
          <span className="time">{fmtTime(g.now)} <span className="small muted" style={{ fontWeight: 500 }}>{WEEKDAYS_SHORT[weekday(g.now)]}, {fmtDate(g.now)}</span></span>
          <span className="date row" style={{ gap: 6 }}>
            <span className="status-pill">{label}</span>
            <span className="hide-sm">📍 {cityById(g.location.cityId).name}</span>
          </span>
        </div>
        <span className="gold bold hide-sm" style={{ fontFamily: 'Rubik' }}>{brl(g.finance.balance)}</span>
        <div className="speed">
          <button className={`icon-btn ${speed === 0 ? 'on' : ''}`} title="Pausar" onClick={() => setSpeed(0)}><Pause size={16} /></button>
          {speeds.map((sp) => (
            <button key={sp} className={`icon-btn ${speed === sp ? 'on' : ''} ${sp > 1 ? 'hide-sm' : ''}`} title={`Velocidade ${SPEED_LABEL[sp]}`} onClick={() => setSpeed(sp)}>
              {sp === 1 ? <Play size={16} /> : sp === 2 ? <FastForward size={16} /> : <span className="tiny bold">12x</span>}
            </button>
          ))}
          <button className="icon-btn" title="Avançar 1 hora" onClick={() => act((s) => advance(s, 60))}><Clock size={16} /></button>
          <button className="icon-btn" title="Avançar até o próximo compromisso" onClick={() => act((s) => advance(s, minutesToNext(s)))}><SkipForward size={16} /></button>
          <button className="icon-btn" title="Notificações" onClick={onBell}><Bell size={16} />{unread > 0 && <span className="badge">{unread > 99 ? '99+' : unread}</span>}</button>
        </div>
      </div>
    </header>
  );
}
