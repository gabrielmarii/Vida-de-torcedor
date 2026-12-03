import { useEffect, useState } from 'react';
import { Briefcase, CalendarDays, Home, Plane, ShoppingBag, Smartphone, Trophy, User, Users, Wallet } from 'lucide-react';
import { PhoneScreen } from './screens/PhoneScreen';
import { unreadCount } from '../engine/phone';
import { useGame, TICK_MS } from '../store/gameStore';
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
import { NowWidget, TopBar } from './components/TimeControls';
import { LiveMatchHost } from './components/LiveMatch';

const NAV: { id: TabId; label: string; icon: typeof Home }[] = [
  { id: 'inicio', label: 'Início', icon: Home },
  { id: 'calendario', label: 'Calendário', icon: CalendarDays },
  { id: 'time', label: 'Meu Time', icon: Trophy },
  { id: 'trabalho', label: 'Trabalho', icon: Briefcase },
  { id: 'social', label: 'Social', icon: Users },
  { id: 'telefone', label: 'Telefone', icon: Smartphone },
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
    const id = setInterval(tick, TICK_MS);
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
  const unread = useGame((s) => (s.game ? unreadCount(s.game) : 0));
  const Screen = {
    inicio: HomeScreen, calendario: CalendarScreen, time: TeamScreen, trabalho: WorkScreen, social: SocialScreen, telefone: PhoneScreen,
    viagens: TravelScreen, financas: FinanceScreen, compras: ShopScreen, perfil: ProfileScreen,
  }[tab];
  return (
    <div className="app">
      <nav className="side-nav">
        <div className="brand"><span style={{ fontSize: 28 }}>⚽</span><b>Minha Vida,<br />Meu Futebol</b></div>
        {NAV.map((n) => (
          <button key={n.id} className={`nav-item ${tab === n.id ? 'on' : ''}`} onClick={() => go(n.id)}>
            <span className="nav-ico"><n.icon size={20} />{n.id === 'telefone' && unread > 0 && <i className="nav-badge">{unread > 99 ? '99+' : unread}</i>}</span> {n.label}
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
            <span className="nav-ico"><n.icon size={21} />{n.id === 'telefone' && unread > 0 && <i className="nav-badge">{unread > 99 ? '99+' : unread}</i>}</span> {n.label}
          </button>
        ))}
      </nav>
      <NowWidget />
      <LiveMatchHost />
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

