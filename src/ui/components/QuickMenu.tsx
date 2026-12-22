import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Star } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { liveFixture } from '../../engine/live';
import { nextFixtureOf } from '../../engine/league';
import { useNav, type TabId } from '../nav';
import { NAV_INDEX, TAB_LABEL, entryByKey, entryKey, searchNav, type NavEntry } from '../navIndex';
import { useMenuPrefs, type FontScale } from '../menuPrefs';
import { getTheme, setTheme, type Theme } from '../theme';
import { Crest, Modal } from './ui';
import { left } from './TimeControls';

const TAB_ICON: Record<TabId, string> = {
  inicio: '🏠', calendario: '📅', time: '⚽', trabalho: '💼', social: '👥', telefone: '📱', viagens: '✈️', financas: '💰', compras: '🛍️', perfil: '🙂',
};
const TAB_ORDER: TabId[] = ['inicio', 'calendario', 'time', 'trabalho', 'social', 'telefone', 'viagens', 'financas', 'compras', 'perfil'];

function openEntry(e: NavEntry) { useNav.getState().go(e.tab, e.sub ?? null, e.params ?? {}); }

// ---------- Busca global ----------

export function SearchModal({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const favs = useMenuPrefs((s) => s.favs);
  const toggleFav = useMenuPrefs((s) => s.toggleFav);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  const results = useMemo(() => searchNav(q), [q]);
  const favEntries = favs.map(entryByKey).filter((e): e is NavEntry => !!e);
  const pick = (e: NavEntry) => { onClose(); openEntry(e); };
  const row = (e: NavEntry, i?: number) => {
    const k = entryKey(e);
    const on = favs.includes(k);
    return (
      <div key={k} className={`sr-row ${i === sel ? 'sel' : ''}`}>
        <button className="sr-go" onClick={() => pick(e)}>
          <span className="sr-ico">{TAB_ICON[e.tab]}</span>
          <span className="grow" style={{ minWidth: 0 }}>
            <span className="bold small ellipsis" style={{ display: 'block' }}>{e.label}</span>
            <span className="tiny muted">{TAB_LABEL[e.tab]}</span>
          </span>
        </button>
        <button className={`sr-star ${on ? 'on' : ''}`} aria-pressed={on} aria-label={on ? `Tirar ${e.label} dos favoritos` : `Favoritar ${e.label}`} onClick={() => toggleFav(k)}><Star size={16} fill={on ? 'currentColor' : 'none'} /></button>
      </div>
    );
  };
  return (
    <Modal title="🔍 Buscar telas" onClose={onClose}>
      <div className="sr-box">
        <Search size={16} />
        <input
          ref={input} className="input" type="search" placeholder="Ex.: ingresso, hotel, pix, saúde, camisa…" value={q} aria-label="Buscar telas"
          onChange={(e) => { setQ(e.target.value); setSel(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((x) => Math.min(x + 1, results.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((x) => Math.max(x - 1, 0)); }
            else if (e.key === 'Enter' && results[sel]) pick(results[sel]);
          }}
        />
      </div>
      {q.trim() ? (
        <div className="sr-list">
          {results.length === 0 && <div className="small muted" style={{ padding: 12 }}>Nada encontrado. Tente outra palavra (ex.: “passagem”, “banco”, “elenco”).</div>}
          {results.map((e, i) => row(e, i))}
        </div>
      ) : (
        <div className="sr-list">
          {favEntries.length > 0 && <><div className="upper tiny muted sr-h">⭐ Favoritos</div>{favEntries.map((e) => row(e))}</>}
          {favEntries.length === 0 && <div className="tiny muted" style={{ padding: '4px 4px 8px' }}>Toque na estrela de qualquer tela para fixá-la nos favoritos do menu.</div>}
          {TAB_ORDER.map((t) => (
            <details key={t} className="sr-group">
              <summary>{TAB_ICON[t]} {TAB_LABEL[t]}</summary>
              {NAV_INDEX.filter((e) => e.tab === t).map((e) => row(e))}
            </details>
          ))}
        </div>
      )}
      <p className="tiny dim" style={{ marginBottom: 0 }}>Atalho no notebook: Ctrl+K ou “/”. Setas e Enter escolhem.</p>
    </Modal>
  );
}

// ---------- Favoritos (no menu) ----------

export function FavoritesBar({ onPick }: { onPick: () => void }) {
  const favs = useMenuPrefs((s) => s.favs);
  const toggleFav = useMenuPrefs((s) => s.toggleFav);
  const list = favs.map(entryByKey).filter((e): e is NavEntry => !!e);
  if (list.length === 0) return null;
  return (
    <div className="fav-bar">
      <div className="upper tiny muted">⭐ Favoritos</div>
      <div className="fav-chips">
        {list.map((e) => (
          <span key={entryKey(e)} className="fav-chip">
            <button onClick={() => { onPick(); openEntry(e); }}>{TAB_ICON[e.tab]} {e.label}</button>
            <button className="x" aria-label={`Tirar ${e.label} dos favoritos`} onClick={() => toggleFav(entryKey(e))}>×</button>
          </span>
        ))}
      </div>
    </div>
  );
}

// ---------- "Ir ao jogo" em todas as telas ----------

export function GameStrip() {
  const g = useGame((s) => s.game)!;
  const skipTo = useGame((s) => s.skipTo);
  const setLiveOpen = useGame((s) => s.setLiveOpen);
  const tab = useNav((s) => s.tab);
  const on = useMenuPrefs((s) => s.gameStrip);
  if (!on || tab === 'inicio') return null;
  const live = liveFixture(g);
  const f = live ?? nextFixtureOf(g.league, g.character.clubId, g.now);
  if (!f || f.played) return null;
  const opp = f.home === g.character.clubId ? f.away : f.home;
  return (
    <div className="game-strip" role="region" aria-label="Próximo jogo">
      <Crest clubId={opp} size={20} />
      <span className="grow ellipsis small">{live ? <><span className="live-dot" /> Ao vivo: {clubById(f.home).short} x {clubById(f.away).short}</> : <>{f.home === g.character.clubId ? 'vs' : '@'} {clubById(opp).short} • em {left(f.kickoff - g.now)}</>}</span>
      {live
        ? <button className="btn sm primary" onClick={() => setLiveOpen(true)}>Assistir</button>
        : <button className="btn sm primary" onClick={() => skipTo(f.kickoff, 'Até o apito inicial')}>▶ Ir ao jogo</button>}
    </div>
  );
}

// ---------- Acessibilidade e aparência ----------

const SCALES: { v: FontScale; label: string }[] = [{ v: 100, label: 'Normal' }, { v: 115, label: 'Grande' }, { v: 130, label: 'Muito grande' }];
const THEMES: { v: Theme; label: string }[] = [{ v: 'escuro', label: '🌙 Escuro' }, { v: 'claro', label: '☀️ Claro' }, { v: 'auto', label: '🔄 Automático' }];

export function A11yPanel() {
  const a = useMenuPrefs((s) => s.a11y);
  const set = useMenuPrefs((s) => s.setA11y);
  const strip = useMenuPrefs((s) => s.gameStrip);
  const setStrip = useMenuPrefs((s) => s.setGameStrip);
  const [theme, setT] = useState<Theme>(getTheme());
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div>
        <div className="upper tiny muted">Tema</div>
        <div className="seg mt">{THEMES.map((t) => <button key={t.v} className={theme === t.v ? 'on' : ''} onClick={() => { setTheme(t.v); setT(t.v); }}>{t.label}</button>)}</div>
      </div>
      <div>
        <div className="upper tiny muted">Tamanho do texto</div>
        <div className="seg mt">{SCALES.map((s) => <button key={s.v} className={a.scale === s.v ? 'on' : ''} onClick={() => set({ scale: s.v })}>{s.label}</button>)}</div>
      </div>
      <button className="btn eco-btn" aria-pressed={a.contrast} onClick={() => set({ contrast: !a.contrast })}>
        ◐ Alto contraste: {a.contrast ? 'Ligado' : 'Desligado'}
        <small style={{ display: 'block', opacity: 0.7 }}>Textos mais fortes e bordas visíveis. Toque para alternar.</small>
      </button>
      <button className="btn eco-btn" aria-pressed={a.motion} onClick={() => set({ motion: !a.motion })}>
        🐢 Menos movimento: {a.motion ? 'Ligado' : 'Desligado'}
        <small style={{ display: 'block', opacity: 0.7 }}>Tira animações de entrada e piscadas. Toque para alternar.</small>
      </button>
      <button className="btn eco-btn" aria-pressed={strip} onClick={() => setStrip(!strip)}>
        ▶ Faixa “Ir ao jogo” nas telas: {strip ? 'Ligada' : 'Desligada'}
        <small style={{ display: 'block', opacity: 0.7 }}>Mostra o próximo jogo e o botão para avançar até ele em qualquer tela.</small>
      </button>
    </div>
  );
}

// ---------- Atalhos de teclado ----------

export const SHORTCUTS: { keys: string; what: string }[] = [
  { keys: 'Ctrl+K  ou  /', what: 'Buscar telas' },
  { keys: '1 … 9, 0', what: 'Ir para Início, Calendário, Meu Time, Trabalho, Social, Telefone, Viagens, Finanças, Compras, Perfil' },
  { keys: 'G', what: 'Ir até o jogo do seu time' },
  { keys: 'Espaço', what: 'Pausar ou continuar o tempo' },
  { keys: 'N', what: 'Abrir notificações' },
  { keys: 'M', what: 'Abrir o menu' },
  { keys: '?', what: 'Mostrar esta lista' },
  { keys: 'Esc', what: 'Fechar a janela aberta' },
  { keys: 'Jogo ao vivo: Espaço, 1 2 3', what: 'Pausar/continuar e trocar a velocidade (Normal, Rápido, Turbo)' },
];

export function ShortcutsModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="⌨️ Atalhos de teclado" onClose={onClose}>
      <div className="list">
        {SHORTCUTS.map((s) => (
          <div key={s.keys} className="list-item"><kbd className="kbd">{s.keys}</kbd><span className="grow small">{s.what}</span></div>
        ))}
      </div>
      <p className="tiny dim" style={{ marginBottom: 0 }}>Os atalhos não disparam enquanto você digita em um campo de texto.</p>
    </Modal>
  );
}

const typing = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
};

/** Atalhos do notebook. As ações vêm do GameShell. */
export function useShortcuts(a: { search: () => void; help: () => void; notif: () => void; menu: () => void }) {
  const ref = useRef(a);
  ref.current = a;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const k = e.key;
      if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'k') { e.preventDefault(); ref.current.search(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (document.body.classList.contains('sheet-open')) return;
      const st = useGame.getState();
      if (!st.game) return;
      if (k === '/') { e.preventDefault(); ref.current.search(); }
      else if (k === '?') { e.preventDefault(); ref.current.help(); }
      else if (/^[0-9]$/.test(k)) { useNav.getState().go(TAB_ORDER[(Number(k) + 9) % 10]); }
      else if (k.toLowerCase() === 'g') {
        const f = nextFixtureOf(st.game.league, st.game.character.clubId, st.game.now);
        if (f && !f.played && f.kickoff > st.game.now) st.skipTo(f.kickoff, 'Até o apito inicial');
      }
      else if (k.toLowerCase() === 'n') ref.current.notif();
      else if (k.toLowerCase() === 'm') ref.current.menu();
      else if (k === ' ' && !(e.target as HTMLElement | null)?.closest?.('button, a, summary')) { e.preventDefault(); st.setSpeed(st.speed > 0 ? 0 : 1); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
}

// ---------- Tutorial curto ----------

const STEPS: { icon: string; title: string; text: string }[] = [
  { icon: '⏱️', title: 'O tempo passa sozinho', text: 'O relógio no topo mostra a hora do jogo. Toque nele para pausar, mudar a velocidade ou pular até o próximo compromisso.' },
  { icon: '🧭', title: 'Menu e busca', text: 'Embaixo (ou na lateral, no notebook) ficam as áreas do jogo; “Mais” mostra todas. A lupa 🔍 do topo acha qualquer tela, e a estrela ⭐ fixa as suas favoritas.' },
  { icon: '⚽', title: 'Ir ao jogo', text: 'Em qualquer tela, a faixa “Ir ao jogo” avança o tempo até o apito inicial. Compre ingresso e planeje a viagem antes!' },
  { icon: '🏠', title: 'Início do seu jeito', text: 'No Início, “Personalizar” deixa você esconder ou reordenar os cartões.' },
  { icon: '🔔', title: 'Avisos e acessibilidade', text: 'O sino reúne avisos agrupados por dia e com filtros. Em Perfil › Jogo você ajusta tema, tamanho do texto e contraste.' },
];

export function TutorialModal({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <Modal title="👋 Bem-vindo ao jogo" onClose={onClose}>
      <div className="tuto">
        <div className="tuto-ico" aria-hidden>{s.icon}</div>
        <h3 style={{ margin: '6px 0' }}>{s.title}</h3>
        <p className="muted" style={{ margin: 0 }}>{s.text}</p>
        <div className="tuto-dots" aria-hidden>{STEPS.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</div>
      </div>
      <div className="row" style={{ justifyContent: 'space-between', marginTop: 12 }}>
        <button className="btn ghost" onClick={onClose}>Pular</button>
        <div className="row">
          {i > 0 && <button className="btn" onClick={() => setI(i - 1)}>Voltar</button>}
          <button className="btn primary" onClick={() => (last ? onClose() : setI(i + 1))}>{last ? 'Começar' : 'Próximo'}</button>
        </div>
      </div>
    </Modal>
  );
}
