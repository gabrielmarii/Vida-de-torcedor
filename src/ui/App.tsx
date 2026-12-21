import { menuBackdropId, menuFixture } from '../data/compBackdrop';
import { setWanted, setLiveSilence, trackFor } from '../audio/soundtrack';
import { Suspense, lazy, useEffect, useState } from 'react';
import { liveFixture } from '../engine/live';
import { LayoutGrid } from 'lucide-react';
import { IcCalendario, IcCompras, IcFinancas, IcInicio, IcPerfil, IcSocial, IcTelefone, IcTime, IcTrabalho, IcViagens, type IconProps } from './icons';
import { Skeleton } from './components/Skeleton';
import { FxLayer } from './components/Fx';
import type { ComponentType } from 'react';
import { Brand } from './brand';
import { getEco, setEco, ecoActive, type EcoMode } from './perf';
import { Modal } from './components/ui';
import { Scenery, SceneryToggle } from './components/Scenery';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DeviceHealthButton } from './components/DeviceHealth';
const PhoneScreen = lazy(() => import('./screens/PhoneScreen').then((m) => ({ default: m.PhoneScreen })));
import { unreadCount } from '../engine/phone';
import { useGame, TICK_MS } from '../store/gameStore';
import { useNav, type TabId } from './nav';
import { CharacterCreation } from './screens/CharacterCreation';
import { SavesScreen } from './screens/SavesScreen';
import { listSlots, useSlotsUI } from '../store/saves';
import { HomeScreen } from './screens/HomeScreen';
const CalendarScreen = lazy(() => import('./screens/CalendarScreen').then((m) => ({ default: m.CalendarScreen })));
const TeamScreen = lazy(() => import('./screens/TeamScreen').then((m) => ({ default: m.TeamScreen })));
const WorkScreen = lazy(() => import('./screens/WorkScreen').then((m) => ({ default: m.WorkScreen })));
const SocialScreen = lazy(() => import('./screens/SocialScreen').then((m) => ({ default: m.SocialScreen })));
const TravelScreen = lazy(() => import('./screens/TravelScreen').then((m) => ({ default: m.TravelScreen })));
const FinanceScreen = lazy(() => import('./screens/FinanceScreen').then((m) => ({ default: m.FinanceScreen })));
const ShopScreen = lazy(() => import('./screens/ShopScreen').then((m) => ({ default: m.ShopScreen })));
const ProfileScreen = lazy(() => import('./screens/ProfileScreen').then((m) => ({ default: m.ProfileScreen })));
import { EventModal } from './components/EventModal';
import { NotificationsPanel } from './components/NotificationsPanel';
import { clubById } from '../data/clubs';
import { NowWidget, TopBar } from './components/TimeControls';
import { AutoBar, AutoReportModal } from './components/AutoPilot';
import { LiveMatchHost } from './components/LiveMatch';
import { applyAIText, deliverDue, needsChatUpdate } from '../engine/conversa';
import { aiReply, chatAIActive } from '../services/chatAI';

const NAV: { id: TabId; label: string; icon: ComponentType<IconProps>; hint: string }[] = [
  { id: 'inicio', label: 'Início', icon: IcInicio, hint: 'Resumo do dia' },
  { id: 'calendario', label: 'Calendário', icon: IcCalendario, hint: 'Jogos e compromissos' },
  { id: 'time', label: 'Meu Time', icon: IcTime, hint: 'Jogos, tabela e ingressos' },
  { id: 'trabalho', label: 'Trabalho', icon: IcTrabalho, hint: 'Emprego e carreira' },
  { id: 'social', label: 'Social', icon: IcSocial, hint: 'Amigos, família e namoro' },
  { id: 'telefone', label: 'Telefone', icon: IcTelefone, hint: 'Mensagens e apps' },
  { id: 'viagens', label: 'Viagens', icon: IcViagens, hint: 'Passagens e passeios' },
  { id: 'financas', label: 'Finanças', icon: IcFinancas, hint: 'Saldo, contas e renda' },
  { id: 'compras', label: 'Compras', icon: IcCompras, hint: 'Camisas, casa e mais' },
  { id: 'perfil', label: 'Perfil', icon: IcPerfil, hint: 'Você, saúde e memórias' },
];
// atalhos fixos do menu inferior no celular; o resto fica em "Mais"
const PRIMARY: TabId[] = ['inicio', 'time', 'viagens', 'telefone', 'perfil'];

export function App() {
  const game = useGame((s) => s.game);
  const tick = useGame((s) => s.tick);
  const clubId = game?.character.clubId;
  const slotsOpen = useSlotsUI((st) => st.open);
  const creating = useSlotsUI((st) => st.creating);
  useSlotsUI((st) => st.version);
  useEffect(() => { if (game && useSlotsUI.getState().creating) useSlotsUI.getState().setCreating(false); }, [game]);

  useEffect(() => {
    const id = setInterval(tick, TICK_MS);
    return () => clearInterval(id);
  }, [tick]);

  // chat livre: entrega as respostas em tempo real ("digitando…", visto, resposta)
  useEffect(() => {
    const id = setInterval(() => {
      const st = useGame.getState();
      const g = st.game;
      const now = Date.now();
      if (!g || !needsChatUpdate(g, now)) return;
      const out = st.act((s) => deliverDue(s, now, chatAIActive()));
      for (const t of out.toasts) st.toast(t, true);
      for (const job of out.ai) {
        aiReply(job.ctx).then((text) => {
          if (useGame.getState().game) useGame.getState().act((s) => applyAIText(s, job.chatId, job.msgId, text));
        });
      }
    }, 300);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!clubId) return;
    const c = clubById(clubId);
    const root = document.documentElement;
    const dark = (hex: string) => (parseInt(hex.slice(1, 3), 16) * 299 + parseInt(hex.slice(3, 5), 16) * 587 + parseInt(hex.slice(5, 7), 16) * 114) / 1000 < 60;
    // cor do clube no tema (vermelho/vinho como padrão quando a cor é escura demais)
    root.style.setProperty('--club', dark(c.colors[0]) || c.colors[0] === '#ffffff' ? '#7a1f3d' : c.colors[0]);
    root.style.setProperty('--club2', c.colors[1]);
  }, [clubId]);

  if (slotsOpen || (!game && !creating && listSlots().length > 0)) return <SavesScreen />;
  if (!game) return <CharacterCreation />;
  return <GameShell />;
}

function GameShell() {
  const { tab, sub, go } = useNav();
  const toasts = useGame((s) => s.toasts);
  const dismiss = useGame((s) => s.dismissToast);
  const [notifOpen, setNotifOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const inMore = !PRIMARY.includes(tab);
  const moreTab = NAV.find((n) => n.id === tab && inMore);
  const cbn = useGame((s) => (s.game ? menuBackdropId(s.game) : undefined));
  useEffect(() => {
    if (cbn) document.documentElement.dataset.cbn = cbn; else delete document.documentElement.dataset.cbn;
  }, [cbn]);
  const stateSeed = useGame((s) => (s.game ? menuFixture(s.game)?.group ?? '' : ''));
  useEffect(() => { setWanted(trackFor(cbn, stateSeed)); return () => setWanted(undefined); }, [cbn, stateSeed]);
  const matchLive = useGame((s) => (s.game ? !!liveFixture(s.game) : false));
  useEffect(() => { setLiveSilence(matchLive); return () => setLiveSilence(false); }, [matchLive]);
  const unread = useGame((s) => (s.game ? unreadCount(s.game) : 0));
  const Screen = {
    inicio: HomeScreen, calendario: CalendarScreen, time: TeamScreen, trabalho: WorkScreen, social: SocialScreen, telefone: PhoneScreen,
    viagens: TravelScreen, financas: FinanceScreen, compras: ShopScreen, perfil: ProfileScreen,
  }[tab];
  return (
    <div className="app">
      <Scenery tab={tab} />
      <nav className="side-nav" data-cbn={cbn}>
        <div className="brand"><Brand size="md" logo={40} /></div>
        {NAV.map((n) => (
          <button key={n.id} className={`nav-item ${tab === n.id ? 'on' : ''}`} onClick={() => go(n.id)}>
            <span className="nav-ico"><n.icon size={20} />{n.id === 'telefone' && unread > 0 && <i className="nav-badge">{unread > 99 ? '99+' : unread}</i>}</span> {n.label}
          </button>
        ))}
      </nav>
      <div className="main">
        <TopBar onBell={() => setNotifOpen(true)} />
        <AutoBar />
        <main className="content" key={tab + (sub ?? '')}>
          <ErrorBoundary key={tab + (sub ?? '')} onHome={() => go('inicio')}><Suspense fallback={<Skeleton />}><Screen /></Suspense></ErrorBoundary>
        </main>
      </div>
      <nav className="bottom-nav" aria-label="Menu principal" data-cbn={cbn}>
        {NAV.filter((n) => PRIMARY.includes(n.id)).map((n) => (
          <button key={n.id} className={`nav-item ${tab === n.id ? 'on' : ''}`} aria-current={tab === n.id ? 'page' : undefined} onClick={() => go(n.id)}>
            <span className="nav-ico"><n.icon size={21} />{n.id === 'telefone' && unread > 0 && <i className="nav-badge">{unread > 99 ? '99+' : unread}</i>}</span>
            <span className="lbl">{n.label}</span>
          </button>
        ))}
        <button className={`nav-item ${inMore ? 'on' : ''}`} aria-haspopup="dialog" onClick={() => setMoreOpen(true)}>
          <span className="nav-ico">{moreTab ? <moreTab.icon size={21} /> : <LayoutGrid size={21} />}</span>
          <span className="lbl">{moreTab ? moreTab.label : 'Mais'}</span>
        </button>
      </nav>
      {moreOpen && (
        <Modal title="Menu" onClose={() => setMoreOpen(false)} backdrop={cbn}>
          <div className="more-grid" data-cbn={cbn}>
            {NAV.map((n) => (
              <button key={n.id} className={`more-item ${tab === n.id ? 'on' : ''}`} onClick={() => { setMoreOpen(false); go(n.id); }}>
                <span className="mi-ico"><n.icon size={22} />{n.id === 'telefone' && unread > 0 && <i className="nav-badge">{unread > 99 ? '99+' : unread}</i>}</span>
                {n.label}
                <small>{n.hint}</small>
              </button>
            ))}
          </div>
          <EcoToggle />
          <DeviceHealthButton />
          <SceneryToggle />
        </Modal>
      )}
      <FxLayer />
      <NowWidget />
      <LiveMatchHost />
      <EventModal />
      <AutoReportModal />
      {notifOpen && <NotificationsPanel onClose={() => setNotifOpen(false)} />}
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.ok ? 'ok' : 'err'}`} onClick={() => dismiss(t.id)}>{t.text}</div>
        ))}
      </div>
    </div>
  );
}


const ECO_NEXT: Record<EcoMode, EcoMode> = { auto: 'on', on: 'off', off: 'auto' };
const ECO_LABEL: Record<EcoMode, string> = { auto: 'Automático', on: 'Ligado', off: 'Desligado' };

function EcoToggle() {
  const [m, setM] = useState<EcoMode>(getEco);
  return (
    <button className="btn eco-btn" onClick={() => { const n = ECO_NEXT[m]; setEco(n); setM(n); }}>
      🔋 Modo economia: {ECO_LABEL[m]}{m === 'auto' ? (ecoActive(m) ? ' (ativo neste aparelho)' : ' (inativo)') : ''}
      <small style={{ display: 'block', opacity: 0.7 }}>Menos animação e desfoque. Toque para alternar; detalhes em Aparelho.</small>
    </button>
  );
}
