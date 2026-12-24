import { venueOf } from '../../engine/world';
import { Tip } from '../tips';
import { friendLevel, isFriendly, levelDef } from '../../engine/friends';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Battery, Search, X, Check, CheckCheck, Heart, MessageCircle, Pencil, Phone as PhoneIcon, Plus, Send, Settings, Signal, Sparkles, Trash2, Wifi } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { FREQ_HELP, FREQ_LABEL, freqOf } from '../../engine/chatSpont';
import { useNav } from '../nav';
import { clubById, isRival } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { PLACES } from '../../data/food';
import { hungerLabel, isOpenAt, orderDelivery, placePrice } from '../../engine/food';
import { AGENDA_COLORS, agenda } from '../../engine/calendar';
import { bankById } from '../../data/banks';
import { CAT_LABEL, budgetStatus, cardAvailable, cardHolders, mainBalance, goalsTotal, investTotal, moveSavings } from '../../engine/finance';
import { NOW_HANGOUTS, hangoutById, whenOptions } from '../../engine/hangouts';
import {
  addNote, buildFeed, chatForPerson, chatMembers, chooseReply, clearChats, likeFeed, markRead, momentAge, playerInvite, publishMany, publishPost, quickMessages, removeNote, sendQuick,
} from '../../engine/phone';
import { call } from '../../engine/actions';
import { GiftModal, PixModal } from './GiftPix';
import { bookingLabel } from '../../engine/travel';
import { ticketPlace } from '../../engine/stadium';
import { DAY, fmtDate, fmtDateTime, fmtTime, fmtWeekdayDate, minuteOfDay } from '../../engine/time';
import { brl, fmtCompact } from '../../engine/util';
import type { Chat, ChatFreq, ChatMsg, GameState, HangoutKind, MomentKind } from '../../engine/types';
import { Bar, Empty, Meter, Modal, PersonAvatar, SimTag } from '../components/ui';
import { batteryPct, airplaneMode, phoneAlerts, phoneBadges, type PhoneAppId } from '../../engine/phoneHome';
import { dreamById } from '../../data/dreamStadiums';
import { dreamCounts, dreamPoints, dreamRank, ensureDream, nextDream, toggleWish } from '../../engine/dream';
import { ensureVoyage, passportStats } from '../../engine/voyage';
import '../dream.css';
import { shortName, isFamilyRole } from '../../engine/people';
import { PersonEditor } from './PersonEditor';
import { PodcastsApp } from './Podcasts';
import { MidiaApp } from './Midia';
import { peekAlarms, upcomingAlarms } from '../../engine/roundAgenda';
import { SocioCard } from '../components/SocioCard';
import { activePlan } from '../../engine/socio';
import { BOSS, bossSuggestions, personMood, presence, sendText, typingWho } from '../../engine/conversa';
import { previewOf } from '../../engine/chatStyle';
import { getChatAI, setChatAI, testChatAI, validUrl } from '../../services/chatAI';

type AppId = PhoneAppId;

const APPS: { id: AppId; name: string; icon: string; bg: string; desc: string; dock?: boolean }[] = [
  { id: 'resenha', name: 'Resenha', icon: '💬', bg: 'linear-gradient(135deg,#1fae6b,#0d6b40)', desc: 'Conversas com amigos, família e grupos', dock: true },
  { id: 'fotorcida', name: 'Fotorcida', icon: '📸', bg: 'linear-gradient(135deg,#ff7a59,#c2185b 55%,#6a1b9a)', desc: 'Rede de fotos: poste e ganhe seguidores', dock: true },
  { id: 'banco', name: 'Meu Banco', icon: '🏦', bg: 'linear-gradient(135deg,#7b5cff,#3b1f9e)', desc: 'Saldo, Pix e poupança', dock: true },
  { id: 'carteira', name: 'Carteira', icon: '🎟️', bg: 'linear-gradient(135deg,#2b2b2b,#000)', desc: 'Ingressos e cartões de embarque', dock: true },
  { id: 'galeria', name: 'Galeria', icon: '🖼️', bg: 'linear-gradient(135deg,#3fa7d6,#1b4f72)', desc: 'Suas fotos de estádio, viagem e rolê' },
  { id: 'viagens', name: 'Viagens', icon: '🧳', bg: 'linear-gradient(135deg,#00b4a0,#005f73)', desc: 'Próxima viagem, passaporte e planos' },
  { id: 'estadios', name: 'Estádios', icon: '⭐', bg: 'linear-gradient(135deg,#f5c842,#a86b00)', desc: 'Estádio dos sonhos: desejos e selos' },
  { id: 'socio', name: 'Sócio', icon: '💳', bg: 'linear-gradient(135deg,var(--club),#111)', desc: 'Carteirinha digital de sócio-torcedor' },
  { id: 'agenda', name: 'Agenda', icon: '📅', bg: 'linear-gradient(135deg,#ff5d6c,#b3122a)', desc: 'Próximos 7 dias' },
  { id: 'rango', name: 'Rango', icon: '🛵', bg: 'linear-gradient(135deg,#ffb547,#e25b00)', desc: 'Pedir comida' },
  { id: 'saude', name: 'Saúde', icon: '🩺', bg: 'linear-gradient(135deg,#ff6b81,#a31545)', desc: 'Energia, sono, humor e atalhos' },
  { id: 'podcasts', name: 'Podcasts', icon: '🎧', bg: 'linear-gradient(135deg,#8e44ad,#3a1c71)', desc: 'Podcasts e clube de leitura do time' },
  { id: 'midia', name: 'Mídia', icon: '📻', bg: 'linear-gradient(135deg,#e8472b,#7a1230)', desc: 'Rádio, podcast, TV, jornal, memes e a resenha da família' },
  { id: 'noticias', name: 'Notícias', icon: '📰', bg: 'linear-gradient(135deg,#4a6178,#1d2b3a)', desc: 'O que rola no futebol' },
  { id: 'notas', name: 'Notas', icon: '📝', bg: 'linear-gradient(135deg,#f6d365,#d9a400)', desc: 'Lembretes' },
];

/** apps do dia a dia ficam na grade; o resto (que já existe nas abas do jogo) fica em "Mais apps" */
const SECONDARY: AppId[] = ['viagens', 'socio', 'agenda', 'saude', 'notas'];

const FAV_KEY = 'mvmf-phone-favs';
const DEFAULT_FAVS: AppId[] = ['resenha', 'fotorcida', 'banco', 'carteira'];
function loadFavs(): AppId[] {
  try {
    const v = JSON.parse(localStorage.getItem(FAV_KEY) ?? 'null');
    if (Array.isArray(v)) { const ok = v.filter((x) => APPS.some((a) => a.id === x)); if (ok.length) return ok.slice(0, 4); }
  } catch { /* ignora */ }
  return DEFAULT_FAVS;
}

const p2 = (n: number) => String(n).padStart(2, '0');

export function PhoneScreen() {
  const g = useGame((s) => s.game)!;
  const nav = useNav();
  const [app, setApp] = useState<AppId | null>((APPS.some((a) => a.id === nav.sub) ? (nav.sub as AppId) : null));
  const [q, setQ] = useState('');
  const [more, setMore] = useState(false);
  const [favs, setFavs] = useState<AppId[]>(loadFavs);
  const [editing, setEditing] = useState(false);
  const toggleFav = (id: AppId) => setFavs((f) => {
    const n = f.includes(id) ? f.filter((x) => x !== id) : f.length >= 4 ? [...f.slice(1), id] : [...f, id];
    try { localStorage.setItem(FAV_KEY, JSON.stringify(n)); } catch { /* ignora */ }
    return n;
  });
  const md = minuteOfDay(g.now);
  const club = clubById(g.character.clubId);
  const badges = phoneBadges(g);
  const alerts = phoneAlerts(g, 4);
  const bat = batteryPct(g);
  const plane = airplaneMode(g);
  const current = APPS.find((a) => a.id === app);
  const nextEv = agenda(g, g.now, g.now + 7 * DAY).filter((i) => !i.allDay && i.start > g.now).sort((a, b) => a.start - b.start)[0];
  const unread = badges.resenha ?? 0;
  const term = q.trim().toLowerCase();
  const list = term ? APPS.filter((a) => (a.name + ' ' + a.desc).toLowerCase().includes(term)) : APPS.filter((a) => !favs.includes(a.id) && !SECONDARY.includes(a.id));
  const extra = term ? [] : APPS.filter((a) => !favs.includes(a.id) && SECONDARY.includes(a.id));
  const dock = favs.map((id) => APPS.find((a) => a.id === id)!);
  const icon = (a: (typeof APPS)[number]) => (
    <button key={a.id} className="app-icon" onClick={() => { if (editing) { toggleFav(a.id); return; } setApp(a.id); setQ(''); }} title={a.desc} aria-label={`${a.name}${badges[a.id] ? `, ${badges[a.id]} aviso(s)` : ''}`}>
      <span className="app-ico" style={{ background: a.bg }}>{a.icon}{editing && <i className="app-badge" style={{ background: favs.includes(a.id) ? '#f5c842' : '#555' }}>{favs.includes(a.id) ? '★' : '☆'}</i>}{!editing && badges[a.id] ? <i className="app-badge">{badges[a.id]! > 99 ? '99+' : badges[a.id]}</i> : null}</span>
      <span className="app-name">{a.name}</span>
    </button>
  );
  return (
    <div className="stack">
      <div className="travel-head">
        <div>
          <h2>Meu telefone</h2>
          <Tip as="div" className="small muted">Conversas, rede social, banco, viagens e o resto da sua vida no bolso.</Tip>
        </div>
        <SimTag>apps fictícios</SimTag>
      </div>
      <div className="phone" style={{ ['--wall' as string]: club.colors[0] }}>
        <div className="phone-status">
          <b>{p2(Math.floor(md / 60))}:{p2(md % 60)}</b>
          {plane && <span className="tiny" title="Modo avião durante o voo">✈️ Modo avião</span>}
          <span className="grow" />
          {plane ? <span className="tiny muted">sem sinal</span> : <><Signal size={13} /> <Wifi size={13} /></>}
          <span className={`phone-bat ${bat.pct < 20 && !bat.charging ? 'low' : ''}`} title={bat.charging ? 'Carregando' : 'Bateria'}><Battery size={15} /> {bat.pct}%{bat.charging ? '⚡' : ''}</span>
        </div>
        {!current && (
          <div className="phone-home">
            <div className="phone-widget">
              <div className="tiny upper">{fmtWeekdayDate(g.now)}</div>
              <div className="phone-clock">{p2(Math.floor(md / 60))}:{p2(md % 60)}</div>
              <div className="tiny">📍 {g.location.transit ? 'Em viagem' : cityById(g.location.cityId).name} • {unread ? `${unread} mensagem(ns) nova(s)` : 'nenhuma mensagem nova'}</div>
              {nextEv && <div className="tiny phone-next">📅 {fmtWeekdayDate(nextEv.start)} {fmtTime(nextEv.start)} • {nextEv.title}</div>}
            </div>
            <label className="phone-search">
              <Search size={14} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar app…" aria-label="Buscar app" />
              {q && <button type="button" className="icon-btn" onClick={() => setQ('')} aria-label="Limpar busca"><X size={14} /></button>}
            </label>
            {!term && alerts.length > 0 && (
              <div className="phone-alerts" role="list">
                <div className="tiny upper muted">Avisos</div>
                {alerts.map((a) => (
                  <button key={a.id} role="listitem" className={`phone-alert ${a.tone}`} onClick={() => setApp(a.app)}>
                    <span>{a.emoji}</span><span className="grow small">{a.text}</span><span className="tiny">›</span>
                  </button>
                ))}
              </div>
            )}
            <div className="app-grid">
              {list.map(icon)}
            </div>
            {extra.length > 0 && (
              <>
                <button className="btn sm ghost block" onClick={() => setMore((x) => !x)} aria-expanded={more}>{more ? 'Menos apps ▴' : `Mais apps (${extra.length}) ▾`}</button>
                {more && <div className="app-grid">{extra.map(icon)}</div>}
              </>
            )}
            {term && list.length === 0 && <div className="tiny muted center">Nenhum app com “{q}”.</div>}
            {!term && <button className="btn sm ghost block" onClick={() => setEditing((x) => !x)}>{editing ? '✔ Pronto (toque num app para fixar ★ na base, máx. 4)' : '★ Editar favoritos'}</button>}
            {!term && <div className="phone-dock">{dock.map(icon)}</div>}
          </div>
        )}
        {current && (
          <div className="phone-app">
            <div className="app-bar">
              <button className="icon-btn" onClick={() => setApp(null)} aria-label="Voltar"><ArrowLeft size={18} /></button>
              <span className="app-ico sm" style={{ background: current.bg }}>{current.icon}</span>
              <b className="grow">{current.name}</b>
              <span className="tiny muted">{p2(Math.floor(md / 60))}:{p2(md % 60)}</span>
            </div>
            <div className="app-body">
              {app === 'resenha' && <ResenhaApp />}
              {app === 'fotorcida' && <FotorcidaApp />}
              {app === 'galeria' && <GalleryApp />}
              {app === 'banco' && <BankApp />}
              {app === 'carteira' && <WalletApp />}
              {app === 'viagens' && <TripsApp />}
              {app === 'estadios' && <StadiumsApp />}
              {app === 'socio' && <SocioApp />}
              {app === 'agenda' && <AgendaApp />}
              {app === 'rango' && <RangoApp />}
              {app === 'saude' && <HealthApp />}
              {app === 'podcasts' && <PodcastsApp />}
              {app === 'midia' && <MidiaApp />}
              {app === 'noticias' && <NewsApp />}
              {app === 'notas' && <NotesApp />}
            </div>
          </div>
        )}
        <div className="phone-home-bar" onClick={() => setApp(null)} />
      </div>
    </div>
  );
}

// ---------- Galeria ----------

const GAL_FILTERS: { id: 'todas' | 'novas' | MomentKind; label: string }[] = [
  { id: 'todas', label: 'Todas' }, { id: 'novas', label: 'Não postadas' }, { id: 'estadio', label: '🏟️ Estádio' }, { id: 'turismo', label: '📸 Turismo' }, { id: 'viagem', label: '✈️ Viagem' }, { id: 'social', label: '🍻 Rolê' },
];

function GalleryApp() {
  const g = useGame((s) => s.game)!;
  const [f, setF] = useState<(typeof GAL_FILTERS)[number]['id']>('todas');
  const [open, setOpen] = useState<string | null>(null);
  const [post, setPost] = useState<string | null>(null);
  const [sel, setSel] = useState<string[] | null>(null);
  const [batch, setBatch] = useState<string[] | null>(null);
  const run = useGame((s) => s.run);
  const all = g.phone.gallery;
  const list = all.filter((m) => f === 'todas' ? true : f === 'novas' ? !m.posted : m.kind === f);
  const m = all.find((x) => x.id === open);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="row between">
        <span className="tiny muted">{all.length} foto(s) • {all.filter((x) => !x.posted).length} para postar</span>
        {all.some((x) => !x.posted) && (sel ? (
          <div className="row" style={{ gap: 6 }}>
            <button className="btn sm" onClick={() => setSel(list.filter((x) => !x.posted).map((x) => x.id))}>Marcar todas</button>
            <button className="btn sm primary" disabled={!sel.length} onClick={() => setBatch(sel)}><Send size={13} /> Postar ({sel.length})</button>
            <button className="btn sm ghost" onClick={() => setSel(null)}>Cancelar</button>
          </div>
        ) : (
          <div className="row" style={{ gap: 6 }}>
            <button className="btn sm" onClick={() => setSel([])}>Selecionar</button>
            <button className="btn sm primary" onClick={() => setBatch(all.filter((x) => !x.posted).map((x) => x.id))}><Send size={13} /> Postar todas</button>
          </div>
        ))}
      </div>
      <div className="filter-row">{GAL_FILTERS.map((x) => <button key={x.id} className={`chip ${f === x.id ? 'on' : ''}`} onClick={() => setF(x.id)}>{x.label}</button>)}</div>
      {list.length === 0 && <Empty>Sem fotos aqui. Vá ao estádio, faça passeios ou saia com a galera.</Empty>}
      <div className="photo-grid">
        {list.map((x) => (
          <button key={x.id} className={`photo-cell ${sel?.includes(x.id) ? 'sel' : ''}`} onClick={() => (sel && !x.posted ? setSel(sel.includes(x.id) ? sel.filter((i) => i !== x.id) : [...sel, x.id]) : sel ? undefined : setOpen(x.id))} aria-label={x.title}>
            <Photo art={x.art} hue={x.hue} />
            <span className="photo-likes">{x.posted ? '✓ postada' : sel?.includes(x.id) ? '✔ marcada' : KIND_LABEL[x.kind]}</span>
          </button>
        ))}
      </div>
      {m && !post && (
        <Modal title={m.title} onClose={() => setOpen(null)}>
          <Photo art={m.art} hue={m.hue} big />
          <div className="small">📍 {m.place}</div>
          <div className="tiny muted">{KIND_LABEL[m.kind]} • {fmtDateTime(m.t)} • qualidade {'★'.repeat(Math.max(1, Math.min(5, Math.round(m.quality * 2.5))))}</div>
          {m.posted ? <div className="tiny good">Já está no seu perfil do Fotorcida.</div> : <button className="btn primary block" onClick={() => setPost(m.id)}><Send size={14} /> Postar no Fotorcida</button>}
        </Modal>
      )}
      {batch && (
        <Modal title={`Postar ${batch.length} foto(s)?`} onClose={() => setBatch(null)}>
          <p className="small">Cada foto vira um post no seu perfil, com a legenda do lugar.</p>
          <button className="btn primary block" onClick={() => { run((s) => publishMany(s, batch)); setBatch(null); setSel(null); }}><Send size={14} /> Postar agora</button>
          <button className="btn block" onClick={() => setBatch(null)}>Cancelar</button>
        </Modal>
      )}
      {post && (
        <Modal title="Postar no Fotorcida" onClose={() => setPost(null)}>
          <Compose initialPick={post} onDone={() => { setPost(null); setOpen(null); }} />
        </Modal>
      )}
    </div>
  );
}

// ---------- Viagens ----------

function TripsApp() {
  const g = useGame((s) => s.game)!;
  const { go } = useNav();
  const st = passportStats(g);
  const next = g.bookings.filter((b) => b.status === 'confirmada' || b.status === 'em-andamento').sort((a, b) => a.option.depart - b.option.depart)[0];
  const plan = (g.tripPlans ?? []).filter((p) => p.status === 'reservado' || p.status === 'em-viagem')[0];
  const miles = ensureVoyage(g).accounts.reduce((a, x) => a + x.miles, 0);
  return (
    <div className="stack" style={{ gap: 10 }}>
      {next ? (
        <button className="wallet-pass" style={{ ['--c' as string]: '#0b4f5e' }} onClick={() => go('viagens', 'minhas')}>
          <span className="tiny upper">{next.status === 'em-andamento' ? 'Em viagem agora' : `Próxima viagem • ${next.checkedIn ? 'check-in ✓' : 'falta o check-in'}`}</span>
          <b>{bookingLabel(next)}</b>
          <span className="tiny">{fmtWeekdayDate(next.option.depart)} • {fmtTime(next.option.depart)} → {fmtTime(next.option.arrive)}</span>
        </button>
      ) : <div className="tiny muted">Nenhuma viagem marcada. Que tal planejar a próxima?</div>}
      {plan && <div className="small">🗺️ Plano: <b>{plan.name}</b> em {cityById(plan.draft.cityId).name}</div>}
      <div className="grid g3" style={{ gap: 6 }}>
        <div className="center"><b>{st.cities}</b><div className="tiny muted">cidades</div></div>
        <div className="center"><b>{(g.fan.countries?.length ?? 0) + 1}</b><div className="tiny muted">países</div></div>
        <div className="center"><b>{miles.toLocaleString('pt-BR')}</b><div className="tiny muted">milhas</div></div>
      </div>
      <div className="row wrap" style={{ gap: 6 }}>
        <button className="btn sm primary" onClick={() => go('viagens', 'planejar')}>✈️ Passagens</button>
        <button className="btn sm" onClick={() => go('viagens', 'roteiro')}>🗺️ Planejar viagem</button>
        <button className="btn sm" onClick={() => go('viagens', 'batevolta')}>🔁 Bate e volta</button>
        <button className="btn sm" onClick={() => go('viagens', 'sonhos')}>⭐ Estádio dos sonhos</button>
        <button className="btn sm" onClick={() => go('viagens', 'passaporte')}>🛂 Passaporte</button>
        <button className="btn sm" onClick={() => go('viagens', 'milhas')}>🎫 Milhas</button>
      </div>
    </div>
  );
}

// ---------- Estádios dos sonhos ----------

function StadiumsApp() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const { go } = useNav();
  const c = dreamCounts(g);
  const next = nextDream(g);
  const d = ensureDream(g);
  const wishes = d.wishes.map((id) => dreamById(id)).filter((x): x is NonNullable<typeof x> => !!x);
  const lastStamps = Object.entries(d.stamps).sort((a, b) => b[1].t - a[1].t).slice(0, 4).map(([id, v]) => ({ d: dreamById(id), v })).filter((x) => !!x.d);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="dr-hero" style={{ padding: 12 }}>
        <b>{c.done} de {c.total} estádios conhecidos</b>
        <Bar value={c.done} max={c.total} tone="gold" thin />
        <span className="tiny">{dreamRank(dreamPoints(g)).name} • 🇧🇷 {c.brasil.done}/{c.brasil.total} • 🌍 {c.mundo.done}/{c.mundo.total}</span>
      </div>
      {next && (
        <div className="list-item" style={{ gap: 10 }}>
          <span style={{ fontSize: 28 }}>{next.emoji}</span>
          <span className="grow small"><b>Próximo sonho: {next.name}</b><div className="tiny muted">{cityById(next.cityId).name} • {next.capacity.toLocaleString('pt-BR')} lugares</div></span>
          <button className="btn sm primary" onClick={() => go('viagens', 'sonhos')}>Planejar</button>
        </div>
      )}
      <div className="upper tiny muted">Meus desejos ({wishes.length})</div>
      {wishes.length === 0 && <div className="tiny muted">Marque estádios com a ⭐ para montar sua fila de sonhos.</div>}
      {wishes.slice(0, 6).map((w, i) => (
        <div key={w.id} className="list-item small">
          <span className="muted" style={{ width: 20 }}>{i + 1}</span><span>{w.emoji}</span><span className="grow ellipsis">{w.name}<div className="tiny muted">{cityById(w.cityId).name}</div></span>
          <button className="icon-btn" aria-label="Tirar dos desejos" onClick={() => run((s) => toggleWish(s, w.id))}><X size={14} /></button>
        </div>
      ))}
      {lastStamps.length > 0 && <div className="upper tiny muted">Últimos selos</div>}
      {lastStamps.map(({ d: st, v }) => <div key={st!.id} className="list-item small"><span>{st!.emoji}</span><span className="grow ellipsis">{st!.name}</span><span className="tiny muted">{fmtDate(v.t)}</span></div>)}
      <button className="btn sm" onClick={() => go('viagens', 'sonhos')}>Abrir Estádio dos sonhos</button>
    </div>
  );
}

// ---------- Saúde ----------

function HealthApp() {
  const g = useGame((s) => s.game)!;
  const { go } = useNav();
  const n = g.needs;
  return (
    <div className="stack" style={{ gap: 10 }}>
      <Meter label="Energia" value={n.energy} />
      <Meter label="Descanso" value={n.sleep} />
      <Meter label="Alimentação" value={n.satiety} />
      <Meter label="Saúde" value={n.health} />
      <Meter label="Humor" value={n.happiness} />
      <Meter label="Estresse" value={n.stress} tone="inverse" />
      <div className="row wrap" style={{ gap: 6 }}>
        <button className="btn sm primary" onClick={() => go('perfil', 'saude')}>🩺 Saúde e rotina</button>
        <button className="btn sm" onClick={() => go('perfil', 'comida')}>🍽️ Alimentação</button>
      </div>
    </div>
  );
}

// ---------- Sócio (carteirinha digital) ----------

function SocioApp() {
  const g = useGame((s) => s.game)!;
  const { go } = useNav();
  const club = clubById(g.character.clubId);
  const plan = activePlan(g);
  const next = g.league.fixtures.filter((f) => !f.played && f.home === club.id && f.kickoff > g.now).sort((a, b) => a.kickoff - b.kickoff)[0];
  const tk = next ? g.tickets.find((t) => t.fixtureId === next.id && t.status === 'valido') : undefined;
  if (!g.socio) return (
    <div className="stack center">
      <div style={{ fontSize: 48 }}>💳</div>
      <div className="small">Você ainda não é sócio do {club.name}.</div>
      <button className="btn primary" onClick={() => go('time', 'socio')}>Conhecer os planos</button>
    </div>
  );
  return (
    <div className="stack">
      <SocioCard g={g} />
      <Tip as="div" className="tiny muted">Mostre o código na catraca. Check-in automático nos jogos em casa.</Tip>
      {next && <div className="small">🏟️ Próximo em casa: {clubById(next.home).short} x {clubById(next.away).short} • {fmtWeekdayDate(next.kickoff)} {fmtTime(next.kickoff)} • {tk ? `ingresso ${ticketPlace(tk)}` : 'sem ingresso'}</div>}
      {plan ? <div className="tiny">Benefícios: {plan.ticketOff >= 1 ? 'ingresso grátis' : `${Math.round(plan.ticketOff * 100)}% no ingresso`} • pré-venda {plan.presaleDays} dias • {Math.round(plan.shopOff * 100)}% na loja{plan.travelOff ? ` • ${Math.round(plan.travelOff * 100)}% em viagens de jogo` : ''}</div> : <div className="tiny bad">Benefícios suspensos por atraso.</div>}
      <button className="btn sm" onClick={() => go('time', 'socio')}>Pontos e plano</button>
    </div>
  );
}

// ---------- Resenha (conversas) ----------

function lastPreview(g: GameState, c: Chat) {
  const typing = typingWho(g, c.id, Date.now());
  if (typing.length) return c.kind === 'grupo' ? `${typing.length > 1 ? 'Várias pessoas' : shortName(g.people.find((p) => p.id === typing[0]))} digitando…` : 'digitando…';
  const visible = c.messages.filter((x) => !x.ai);
  const m = visible[visible.length - 1];
  if (!m) return 'Toque para conversar';
  const who = m.from === 'me' ? 'Você: ' : c.kind === 'grupo' ? `${shortName(g.people.find((p) => p.id === m.from)) ?? ''}: ` : '';
  return who + previewOf(m);
}

function ResenhaApp() {
  const g = useGame((s) => s.game)!;
  const act = useGame((s) => s.act);
  const [open, setOpen] = useState<string | null>(null);
  const [newChat, setNewChat] = useState(false);
  const [aiCfg, setAiCfg] = useState(false);
  const [wipe, setWipe] = useState(false);
  const run = useGame((s) => s.run);
  const [, setTick] = useState(0);
  useEffect(() => { const id = setInterval(() => setTick((x) => x + 1), 500); return () => clearInterval(id); }, []);
  const chats = [...g.phone.chats].sort((a, b) => b.updatedAt - a.updatedAt);
  if (open) return <ChatView chatId={open} onBack={() => setOpen(null)} />;
  const without = g.people.filter((p) => !g.phone.chats.some((c) => c.personId === p.id));
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row between">
        <button className="btn sm ghost" onClick={() => setAiCfg(true)} title="Frequência das mensagens e IA"><Settings size={14} /> {getChatAI().enabled ? 'IA ligada' : 'Ajustes'}</button>
        <div className="row" style={{ gap: 6 }}>
          <button className="btn sm ghost" onClick={() => setWipe(true)} disabled={!chats.some((c) => c.messages.length)} title="Apagar todas as mensagens"><Trash2 size={14} /> Apagar tudo</button>
          <button className="btn sm" onClick={() => setNewChat(true)}><Plus size={14} /> Nova conversa</button>
        </div>
      </div>
      {wipe && (
        <Modal title="Apagar todas as mensagens?" onClose={() => setWipe(false)}>
          <p className="small">Todas as conversas ficam vazias. Não dá para desfazer. Amizades e convites continuam como estão.</p>
          <button className="btn primary block" onClick={() => { run((s) => clearChats(s)); setWipe(false); }}><Trash2 size={14} /> Apagar tudo</button>
          <button className="btn block" onClick={() => setWipe(false)}>Cancelar</button>
        </Modal>
      )}
      {aiCfg && <ChatAIModal onClose={() => setAiCfg(false)} />}
      {chats.length === 0 && <Empty>Nenhuma conversa ainda.</Empty>}
      {chats.map((c) => {
        const p = c.personId ? g.people.find((x) => x.id === c.personId) : undefined;
        const last = c.messages[c.messages.length - 1];
        return (
          <button key={c.id} className="chat-row" onClick={() => { act((s) => markRead(s, c.id)); setOpen(c.id); }}>
            {p ? <PersonAvatar p={p} size="sm" /> : <span className={`avatar sm ${c.id === BOSS ? 'boss-av' : 'group-av'}`}>{c.emoji}</span>}
            <span className="grow" style={{ minWidth: 0 }}>
              <span className="row between"><b className="small ellipsis">{c.title}</b><span className={`tiny ${c.unread ? 'good' : 'muted'}`}>{last ? momentAge(last.t, g.now) : ''}</span></span>
              <span className="row between" style={{ gap: 6 }}><span className={`tiny ellipsis ${typingWho(g, c.id, Date.now()).length ? 'good' : 'muted'}`}>{lastPreview(g, c)}</span>{c.unread > 0 && <i className="chat-unread">{c.unread}</i>}</span>
            </span>
          </button>
        );
      })}
      {newChat && (
        <Modal title="Nova conversa" onClose={() => setNewChat(false)}>
          {without.length === 0 && <Empty>Você já conversa com todo mundo que conhece.</Empty>}
          <div className="list">
            {without.map((p) => (
              <button key={p.id} className="chat-row" onClick={() => { act((s) => chatForPerson(s, p.id)); setNewChat(false); setOpen('p-' + p.id); }}>
                <PersonAvatar p={p} size="sm" /><span className="small grow" style={{ textAlign: 'left' }}>{p.name}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

function MsgTicks({ status }: { status?: 'enviada' | 'entregue' | 'lida' }) {
  if (!status) return null;
  if (status === 'enviada') return <Check size={13} className="tick" aria-label="enviada" />;
  return <CheckCheck size={13} className={`tick ${status === 'lida' ? 'read' : ''}`} aria-label={status} />;
}

function BubbleBody({ m }: { m: ChatMsg }) {
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  if (m.media?.kind === 'sticker') return <span className="sticker" aria-label="figurinha">{m.media.emoji}</span>;
  if (m.media?.kind === 'pix') {
    return (
      <span className="pix-card">
        <span className="pix-top">💸 Pix enviado • {m.media.label} • {m.media.bank}</span>
        <span className="pix-val">{brl(m.media.amount, true)}</span>
        <span className="pix-ok">✓ Transferência concluída</span>
        {m.text && <span className="bubble-text">{m.text}</span>}
      </span>
    );
  }
  if (m.media?.kind === 'presente') {
    return (
      <span className="gift-card">
        <span className="gift-top">🎁 Presente enviado</span>
        <span className="gift-emoji">{m.media.emoji}</span>
        <span className="gift-name">{m.media.name}</span>
        {m.text && <span className="bubble-text">“{m.text}”</span>}
      </span>
    );
  }
  if (m.media?.kind === 'audio') {
    const secs = m.media.secs;
    const bars = Array.from({ length: 22 }, (_, i) => 5 + ((i * 7 + secs * 3) % 13));
    return (
      <span className="audio-msg">
        <span className="row" style={{ gap: 8, alignItems: 'center' }}>
          <button type="button" className="audio-play" aria-label={playing ? 'Pausar' : 'Ouvir'} onClick={() => { setPlaying((x) => !x); setOpen(true); }}>{playing ? '❚❚' : '▶'}</button>
          <span className={`audio-wave ${playing ? 'on' : ''}`}>{bars.map((h, i) => <i key={i} style={{ height: h }} />)}</span>
          <span className="tiny">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</span>
        </span>
        <button type="button" className="audio-tr tiny" onClick={() => setOpen((x) => !x)}>{open ? 'Ocultar transcrição' : 'Ver transcrição'}</button>
        {open && <span className="bubble-text tiny audio-text">{m.text}</span>}
      </span>
    );
  }
  return <span className="bubble-text">{m.text}</span>;
}

const STICKERS: [string, string][] = [['😂', 'kkkkkk'], ['🔥', 'VAMOOO 🔥'], ['❤️', 'te amo ❤️'], ['🤡', 'palhaçada kkk'], ['👏', 'parabéns 👏'], ['😭', 'que sofrimento'], ['🙏', 'obrigado 🙏'], ['🍻', 'bora tomar uma 🍻']];

function ChatView({ chatId, onBack }: { chatId: string; onBack: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const act = useGame((s) => s.act);
  const { go } = useNav();
  const chat = g.phone.chats.find((c) => c.id === chatId);
  const [plan, setPlan] = useState(false);
  const [pix, setPix] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [tray, setTray] = useState(false);
  const [wipe, setWipe] = useState(false);
  const [draft, setDraft] = useState('');
  const [, setTick] = useState(0);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const now = Date.now();
  const typing = chat ? typingWho(g, chatId, now) : [];
  const count = chat?.messages.filter((m) => !m.ai).length ?? 0;
  useEffect(() => { const id = setInterval(() => setTick((x) => x + 1), 300); return () => clearInterval(id); }, []);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); formRef.current?.scrollIntoView({ block: 'end' }); }, [count, typing.length]);
  useEffect(() => { if (chat?.unread) act((s) => markRead(s, chatId)); }, [count]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!chat) return null;
  const isBoss = chat.id === BOSS;
  const boss = isBoss ? g.phone.boss : undefined;
  const person = chat.personId ? g.people.find((p) => p.id === chat.personId) : undefined;
  const members = chatMembers(g, chat);
  const quick = isBoss ? [] : quickMessages(g, chat);
  const pres = presence(g, chat, now);
  const mood = person ? personMood(g, person.id) : isBoss ? personMood(g, BOSS) : null;
  const reply = (msgId: string, action: string) => {
    if (action.startsWith('nav:')) {
      const [, tab, fixture, companion] = action.split(':');
      act((s) => { const m = s.phone.chats.find((c) => c.id === chatId)?.messages.find((x) => x.id === msgId); if (m) m.answered = true; });
      if (tab === 'viagens') go('viagens', 'planejar', { fixture, companion });
      if (tab === 'mundial') go('viagens', 'roteiro', { mundial: '1' });
      return;
    }
    run((s) => chooseReply(s, chatId, msgId, action));
  };
  const send = () => {
    const text = draft.trim();
    if (!text) return;
    act((s) => sendText(s, chatId, text, Date.now()));
    setDraft('');
    inputRef.current?.focus();
  };
  const visible = chat.messages.filter((m) => !m.ai);
  return (
    <div className="chat">
      <div className="chat-head">
        <button className="icon-btn" onClick={onBack} aria-label="Voltar"><ArrowLeft size={16} /></button>
        {person ? <PersonAvatar p={person} size="sm" /> : <span className={`avatar sm ${isBoss ? 'boss-av' : 'group-av'}`}>{chat.emoji}</span>}
        <div className="grow" style={{ minWidth: 0 }}>
          <b className="small ellipsis" style={{ display: 'block' }}>{chat.title}</b>
          {pres && <span className={`tiny ellipsis chat-presence ${pres === 'online' || pres.includes('digitando') ? 'on' : ''}`}>{pres}</span>}
          <span className="tiny muted ellipsis" style={{ display: 'block' }}>
            {person ? `${clubById(person.clubId).short}${isRival(person.clubId, g.character.clubId) ? ' (rival)' : ''} • afinidade ${Math.round(person.affinity)}${isFriendly(person) ? ` • ${levelDef(friendLevel(g, person)).emoji} ${levelDef(friendLevel(g, person)).name}` : ''}${mood ? ` • ${mood.emoji} ${mood.label}` : ''}`
              : boss ? `${boss.company} • ${mood?.emoji} ${mood?.label}`
              : members.map((id) => shortName(g.people.find((p) => p.id === id))).join(', ')}
          </span>
        </div>
        <button className="icon-btn" title="Apagar mensagens" aria-label="Apagar mensagens" onClick={() => setWipe(true)} disabled={!chat.messages.length}><Trash2 size={15} /></button>
        {person && <button className="icon-btn" title="Editar contato" aria-label="Editar contato" onClick={() => setEditing(true)}><Pencil size={15} /></button>}
        {person && <button className="icon-btn" title="Ligar" onClick={() => run((s) => call(s, person.id))}><PhoneIcon size={15} /></button>}
      </div>
      {wipe && (
        <Modal title="Apagar esta conversa?" onClose={() => setWipe(false)}>
          <p className="small">Todas as mensagens de {chat.title} serão apagadas. Não dá para desfazer.</p>
          <button className="btn primary block" onClick={() => { run((s) => clearChats(s, chatId)); setWipe(false); }}><Trash2 size={14} /> Apagar mensagens</button>
          <button className="btn block" onClick={() => setWipe(false)}>Cancelar</button>
        </Modal>
      )}
      {editing && person && <PersonEditor id={person.id} onClose={() => setEditing(false)} onSaved={(saved) => { if (!saved) onBack(); }} />}
      <div className="chat-msgs">
        {visible.length === 0 && <div className="tiny muted center">Diga oi! 👋 Digite o que quiser lá embaixo.</div>}
        {visible.map((m, i) => {
          const mine = m.from === 'me';
          const sender = g.people.find((p) => p.id === m.from);
          const prev = visible[i - 1];
          const newDay = !prev || Math.floor(prev.t / DAY) !== Math.floor(m.t / DAY);
          const inv = m.inviteId ? g.phone.invites.find((x) => x.id === m.inviteId) : undefined;
          const tail = !prev || prev.from !== m.from || newDay;
          return (
            <div key={m.id}>
              {newDay && <div className="chat-day">{fmtWeekdayDate(m.t)}</div>}
              <div className={`bubble ${mine ? 'me' : ''} ${m.from === 'sys' ? 'sys' : ''} ${tail ? 'tail' : ''}`}>
                {!mine && chat.kind === 'grupo' && sender && tail && <b className="tiny bubble-who">{shortName(sender)}</b>}
                <BubbleBody m={m} />
                {inv && <span className={`chip tiny ${inv.status === 'aceito' || inv.status === 'feito' ? 'good' : inv.status === 'pendente' ? 'gold' : 'bad'}`} style={{ marginTop: 6 }}>{hangoutById(inv.kind).emoji} {inv.status === 'pendente' ? `convite • ${fmtWeekdayDate(inv.start)} ${fmtTime(inv.start)}` : inv.status}</span>}
                <span className="bubble-time">{fmtTime(m.t)}{mine && <MsgTicks status={m.status} />}</span>
                {m.reaction && <span className={`bubble-react ${mine ? 'l' : 'r'}`} title={`${shortName(g.people.find((p) => p.id === m.reaction!.by)) || 'Alguém'} reagiu`}>{m.reaction.emoji}</span>}
              </div>
              {m.replies && !m.answered && (
                <div className="reply-chips">
                  {m.replies.map((r) => <button key={r.action} className="chip on" onClick={() => reply(m.id, r.action)}>{r.label}</button>)}
                </div>
              )}
            </div>
          );
        })}
        {typing.length > 0 && (
          <div className="bubble typing tail" aria-label="digitando">
            {chat.kind === 'grupo' && <b className="tiny bubble-who">{typing.map((w) => (w === BOSS ? boss?.name.split(' ')[0] : shortName(g.people.find((p) => p.id === w)))).join(', ')}</b>}
            <span className="dots"><i /><i /><i /></span>
          </div>
        )}
        <div ref={endRef} />
      </div>
      {isBoss ? (
        <div className="chat-quick">{bossSuggestions().map((q) => <button key={q} className="chip" onClick={() => { setDraft(q); inputRef.current?.focus(); }}>{q}</button>)}</div>
      ) : (
        <div className="chat-quick">
          {quick.map((q, i) => <button key={q.label} className="chip" onClick={() => run((s) => sendQuick(s, chatId, i))}>{q.label}</button>)}
        </div>
      )}
      {!isBoss && (
        <div className="chat-actions">
          <button className="btn sm grow" onClick={() => setPlan(true)}>📅 Combinar programa</button>
          {person && <button className="btn sm" onClick={() => setGiftOpen(true)}>🎁 Presente</button>}
          {person && <button className="btn sm" onClick={() => setPix(true)}>💸 Pix</button>}
        </div>
      )}
      {tray && (
        <div className="sticker-tray">
          {STICKERS.map(([e, label]) => <button key={e} type="button" onClick={() => { act((s) => sendText(s, chatId, label, Date.now(), { kind: 'sticker', emoji: e })); setTray(false); }}>{e}</button>)}
        </div>
      )}
      <form ref={formRef} className="chat-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <textarea
          ref={inputRef} rows={1} className="input" placeholder={isBoss ? 'Mensagem para o chefe…' : 'Mensagem'} value={draft} maxLength={500}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
          aria-label="Digite sua mensagem"
        />
        <button type="button" className="icon-btn" aria-label="Figurinhas" onClick={() => setTray((x) => !x)}>😀</button>
        <button type="submit" className="send-btn" disabled={!draft.trim()} aria-label="Enviar"><Send size={17} /></button>
      </form>
      {plan && <PlanModal chat={chat} onClose={() => setPlan(false)} />}
      {pix && person && <PixModal id={person.id} onClose={() => setPix(false)} onGift={() => { setPix(false); setGiftOpen(true); }} />}
      {giftOpen && person && <GiftModal id={person.id} onClose={() => setGiftOpen(false)} onPix={() => { setGiftOpen(false); setPix(true); }} />}
    </div>
  );
}

function ChatAIModal({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const act = useGame((s) => s.act);
  const freq = freqOf(g);
  const [cfg, setCfg] = useState(getChatAI());
  const [test, setTest] = useState<{ ok: boolean; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Ajustes do Resenha" onClose={onClose}>
      <p className="small">As pessoas respondem na hora com o <b>motor offline</b> do jogo: ele entende convites, carinho, brigas, pedidos de folga, futebol e muito mais, sempre com consequências.</p>
      <div className="card" style={{ padding: 10 }}>
        <b className="small">Mensagens espontâneas</b>
        <Tip className="tiny muted">Com que frequência as pessoas puxam assunto sozinhas. Cobrança de resposta é rara e só de gente bem próxima.</Tip>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {(['off', 'baixa', 'normal', 'alta'] as ChatFreq[]).map((f) => (
            <button key={f} className={`btn sm ${freq === f ? 'primary' : ''}`} onClick={() => act((s) => { s.phone.freq = f; })}>{FREQ_LABEL[f]}</button>
          ))}
        </div>
        <p className="tiny">{FREQ_HELP[freq]}</p>
      </div>
      <div className="card" style={{ padding: 10 }}>
        <div className="row" style={{ gap: 6 }}><Sparkles size={15} /><b className="small">IA opcional (servidor próprio)</b></div>
        <Tip className="tiny muted">Para respostas ainda mais naturais, informe a URL de um servidor seu que fale com a IA. A chave da IA fica no servidor, nunca no app. As decisões (aceitar convite, Pix, briga) continuam sendo do jogo; a IA só escreve o texto. Sem internet, volta ao modo offline.</Tip>
        <input className="input" placeholder="https://seu-servidor.exemplo/chat" value={cfg.url} onChange={(e) => setCfg({ ...cfg, url: e.target.value })} />
        <label className="row tiny" style={{ gap: 6, marginTop: 8 }}>
          <input type="checkbox" checked={cfg.enabled} disabled={!validUrl(cfg.url)} onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })} /> Usar IA quando estiver online
        </label>
        {test && <p className={`tiny ${test.ok ? 'good' : 'bad'}`}>{test.msg}</p>}
        <div className="row" style={{ gap: 6, marginTop: 8 }}>
          <button className="btn sm" disabled={!validUrl(cfg.url) || busy} onClick={async () => { setBusy(true); setTest(await testChatAI(cfg.url)); setBusy(false); }}>{busy ? 'Testando…' : 'Testar'}</button>
          <button className="btn sm primary grow" onClick={() => { setChatAI({ url: cfg.url, enabled: cfg.enabled && validUrl(cfg.url) }); onClose(); }}>Salvar</button>
        </div>
      </div>
    </Modal>
  );
}

function PlanModal({ chat, onClose }: { chat: Chat; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const whens = whenOptions(g);
  const [kind, setKind] = useState<HangoutKind>('bar');
  const [when, setWhen] = useState(whens[0]?.t ?? g.now + DAY);
  const person = chat.personId ? g.people.find((p) => p.id === chat.personId) : undefined;
  const family = person ? isFamilyRole(person.role) : chat.id === 'familia';
  const options = NOW_HANGOUTS.filter((h) => (family ? h.who === 'familia' || h.who === 'todos' : h.who !== 'familia') && (h.who !== 'casal' || person?.role === 'parceiro' || (person?.romance ?? 0) > 0) && (h.who !== 'colegas' || chat.id === 'trampo' || person?.role === 'colega'));
  const h = hangoutById(kind);
  return (
    <Modal title="Combinar programa" onClose={onClose}>
      <div className="hang-grid">
        {options.map((o) => (
          <button key={o.id} className={`hang ${kind === o.id ? 'on' : ''}`} onClick={() => setKind(o.id)}>
            <span style={{ fontSize: 22 }}>{o.emoji}</span><b className="tiny">{o.name}</b><span className="tiny muted">{o.cost ? brl(o.cost) : 'grátis'} • {o.minutes / 60}h</span>
          </button>
        ))}
      </div>
      <p className="tiny muted">{h.desc}</p>
      <div className="upper tiny muted">Quando</div>
      <div className="row wrap" style={{ gap: 6 }}>{whens.map((w) => <button key={w.t} className={`chip ${when === w.t ? 'on' : ''}`} onClick={() => setWhen(w.t)}>{w.label}</button>)}</div>
      <Tip className="tiny dim">Quem topar entra na sua agenda. Se você não estiver na cidade na hora, a galera fica chateada.</Tip>
      <button className="btn primary block" onClick={() => { run((s) => playerInvite(s, chat.id, kind, when)); onClose(); }}>Mandar convite</button>
    </Modal>
  );
}

// ---------- Fotorcida (rede de fotos) ----------

function Photo({ art, hue, big }: { art: string; hue: number; big?: boolean }) {
  return <div className={`photo ${big ? 'big' : ''}`} style={{ background: `linear-gradient(135deg, hsl(${hue} 55% 32%), hsl(${(hue + 50) % 360} 60% 14%))` }}><span>{art}</span></div>;
}

const KIND_LABEL: Record<MomentKind, string> = { estadio: 'Estádio', viagem: 'Viagem', resenha: 'Texto', selfie: 'Selfie', colecao: 'Coleção', social: 'Rolê', zoeira: 'Zoeira', turismo: 'Turismo' };

function FotorcidaApp() {
  const g = useGame((s) => s.game)!;
  const act = useGame((s) => s.act);
  const [tab, setTab] = useState<'feed' | 'perfil' | 'postar'>('feed');
  const feed = useMemo(() => buildFeed(g), [g.now, g.phone.posts, g.people.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const ph = g.phone;
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="seg" style={{ alignSelf: 'stretch', display: 'flex' }}>
        {(['feed', 'perfil', 'postar'] as const).map((t) => <button key={t} style={{ flex: 1 }} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'feed' ? 'Início' : t === 'perfil' ? 'Meu perfil' : '+ Postar'}</button>)}
      </div>
      {tab === 'feed' && feed.map((it) => {
        const liked = ph.liked.includes(it.key);
        return (
          <div key={it.key} className="post">
            <div className="post-head">
              <span className="avatar sm">{it.emoji}</span>
              <div className="grow" style={{ minWidth: 0 }}><b className="small ellipsis" style={{ display: 'block' }}>{it.who}</b><span className="tiny muted">{it.place} • {momentAge(it.t, g.now)}</span></div>
            </div>
            <Photo art={it.art} hue={it.hue} />
            <div className="post-foot">
              <button className={`like ${liked ? 'on' : ''}`} onClick={() => !it.mine && act((s) => likeFeed(s, it.key, it.personId))} disabled={!!it.mine}><Heart size={18} fill={liked ? 'currentColor' : 'none'} /> {fmtCompact(it.likes + (liked ? 1 : 0))}</button>
              {it.mine && <span className="tiny muted"><MessageCircle size={12} /> {it.mine.comments.length}</span>}
            </div>
            <div className="small"><b>{it.who.split(' ')[0]}</b> {it.caption}</div>
            {it.mine?.comments.map((c, i) => <div key={i} className="tiny"><b>{c.who}</b> <span className="muted">{c.text}</span></div>)}
          </div>
        );
      })}
      {tab === 'feed' && feed.length === 0 && <Empty>Siga mais gente: conheça pessoas na aba Social.</Empty>}
      {tab === 'perfil' && <MyProfile onPost={() => setTab('postar')} />}
      {tab === 'postar' && <Compose onDone={() => setTab('perfil')} />}
    </div>
  );
}

function MyProfile({ onPost }: { onPost: () => void }) {
  const g = useGame((s) => s.game)!;
  const ph = g.phone;
  const likes = ph.posts.reduce((a, p) => a + p.likes, 0);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row fc-head">
        <span className="avatar lg">{g.character.avatar.emoji}</span>
        <div className="fc-stats grow">
          <div className="center"><b>{fmtCompact(ph.posts.length)}</b><div className="tiny muted">posts</div></div>
          <div className="center"><b>{fmtCompact(ph.followers)}</b><div className="tiny muted">seguidores</div></div>
          <div className="center"><b>{fmtCompact(likes)}</b><div className="tiny muted">curtidas</div></div>
        </div>
      </div>
      <div className="small"><b>{g.character.firstName} {g.character.lastName}</b><div className="tiny muted">Torcedor(a) do {clubById(g.character.clubId).name} • {g.fan.stadiums.length} estádio(s) • reputação {Math.round(g.fan.reputation)}</div></div>
      <Tip className="tiny dim fc-tip">💡 Fotos de estádio e viagem rendem mais. Zoar rival dá engajamento, mas pode dar polêmica.</Tip>
      {ph.posts.length === 0 && <button className="btn primary" onClick={onPost}>Fazer o primeiro post</button>}
      <div className="photo-grid">
        {ph.posts.map((p) => (
          <div key={p.id} className="photo-cell" title={p.caption}>
            <Photo art={p.art} hue={p.hue} />
            <span className="photo-likes">❤️ {fmtCompact(p.likes)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Compose({ onDone, initialPick }: { onDone: () => void; initialPick?: string }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const gallery = g.phone.gallery.filter((m) => !m.posted);
  const [pick, setPick] = useState<string | null>(initialPick ?? gallery[0]?.id ?? null);
  const [kind, setKind] = useState<MomentKind>('resenha');
  const [caption, setCaption] = useState('');
  const club = clubById(g.character.clubId);
  const m = gallery.find((x) => x.id === pick);
  const sugg = m?.kind === 'estadio' ? [`Dia de ${club.short}! 🏟️🔥`, 'Nada se compara a estar aqui ❤️', 'Mais um estádio na conta ✅'] : m?.kind === 'viagem' ? ['Onde o time for, eu vou ✈️', `Partiu ver o ${club.short} 🚌`, 'Torcedor viajante 🌎'] : m?.kind === 'turismo' ? [`Conhecendo ${m.place.split(', ').pop()} 📸`, 'Viagem de jogo também é passeio 🌎', 'Turistando antes do jogo 😎'] : kind === 'zoeira' ? ['Tá rindo de quê, rival? 😂', 'Freguês é freguês 🤡'] : ['Resenha de hoje 🍻', 'Bom demais 😄', `${club.short} até morrer ❤️`];
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="upper tiny muted">Sua galeria ({gallery.length})</div>
      {gallery.length === 0 && <div className="tiny muted">Sem fotos novas. Vá ao estádio, viaje ou saia com os amigos para tirar fotos.</div>}
      <div className="photo-grid">
        {gallery.map((x) => (
          <button key={x.id} className={`photo-cell ${pick === x.id ? 'sel' : ''}`} onClick={() => setPick(pick === x.id ? null : x.id)} title={x.title}>
            <Photo art={x.art} hue={x.hue} />
            <span className="photo-likes">{KIND_LABEL[x.kind]}</span>
          </button>
        ))}
      </div>
      {m ? <div className="tiny muted">📍 {m.place} • {m.title} • {fmtDate(m.t)}</div> : (
        <div className="row wrap" style={{ gap: 6 }}>
          <span className="tiny muted">Sem foto:</span>
          <button className={`chip ${kind === 'resenha' ? 'on' : ''}`} onClick={() => setKind('resenha')}>💬 Texto</button>
          <button className={`chip ${kind === 'zoeira' ? 'on' : ''}`} onClick={() => setKind('zoeira')}>😈 Zoar rival</button>
        </div>
      )}
      <textarea className="input" rows={2} placeholder="Escreva uma legenda..." value={caption} onChange={(e) => setCaption(e.target.value)} />
      <div className="row wrap" style={{ gap: 6 }}>{sugg.map((s) => <button key={s} className="chip" onClick={() => setCaption(s)}>{s}</button>)}</div>
      {gallery.length > 1 && <button className="btn block" onClick={() => { if (run((s) => publishMany(s))) onDone(); }}><Send size={14} /> Postar todas as {gallery.length} fotos</button>}
      <button className="btn primary block" onClick={() => { if (run((s) => publishPost(s, pick, caption, kind))) { setCaption(''); onDone(); } }}><Send size={14} /> Publicar</button>
    </div>
  );
}

// ---------- Outros apps ----------

function BankApp() {
  const g = useGame((s) => s.game)!;
  const { go } = useNav();
  const run = useGame((s) => s.run);
  const f = g.finance;
  const invoice = f.invoices.find((i) => i.status === 'fechada' || i.status === 'atrasada');
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="bank-card">
        <span className="tiny upper">Saldo total em {1 + (f.banks?.length ?? 0)} conta(s)</span>
        <b className="bank-bal">{brl(f.balance, true)}</b>
        <span className="tiny">Poupança {brl(f.savings)} • Faturas abertas {brl(cardHolders(g).reduce((a, h) => a + h.cardOpen, 0))} • Limite livre {brl(cardAvailable(g))}</span>
        <span className="tiny">Investido {brl(investTotal(g))} • Metas {brl(goalsTotal(g))}</span>
      </div>
      {(f.banks?.length ?? 0) > 0 && (
        <div className="list">
          <div className="list-item small"><span className="grow">{bankById(f.mainBank ?? 'caixa').short} (principal)</span><b>{brl(mainBalance(g), true)}</b></div>
          {f.banks!.map((a) => <div key={a.id} className="list-item small"><span className="grow">{bankById(a.bankId).short}</span><span className="muted tiny">limite {brl(a.cardLimit)}</span><b>{brl(a.balance, true)}</b></div>)}
        </div>
      )}
      <button className="btn sm" onClick={() => go('financas', 'bancos')}>Contas e limites</button>
      <button className="btn sm" onClick={() => go('financas', 'loteria')}>🍀 Mega-Sena</button>
      {budgetStatus(g).filter((b) => b.spent >= b.limit * 0.8).map((b) => (
        <div key={b.cat} className="tiny warn">⚠️ Orçamento de {CAT_LABEL[b.cat] ?? b.cat}: {brl(b.spent)} de {brl(b.limit)}</div>
      ))}
      {invoice && <div className="tiny warn">💳 Fatura de {brl(invoice.amount - invoice.paid)} vence em {fmtDate(invoice.due)} (pague em Finanças).</div>}
      <div className="row wrap" style={{ gap: 6 }}>
        <button className="btn sm" onClick={() => run((s) => { const r = moveSavings(s, 100); return { ok: r.ok, msg: r.ok ? 'R$ 100 guardados na poupança.' : r.error! }; })}>Guardar R$ 100</button>
        <button className="btn sm" onClick={() => run((s) => { const r = moveSavings(s, -100); return { ok: r.ok, msg: r.ok ? 'R$ 100 resgatados.' : r.error! }; })}>Resgatar R$ 100</button>
      </div>
      <div className="upper tiny muted">Últimas movimentações</div>
      <div className="list">
        {f.transactions.slice(0, 12).map((t) => (
          <div key={t.id} className="list-item small">
            <span className="grow ellipsis">{t.desc}<div className="tiny muted">{fmtDateTime(t.t)}{t.method === 'credito' ? ' • cartão' : ''}</div></span>
            <b className={t.amount >= 0 ? 'good' : ''}>{t.amount >= 0 ? '+' : ''}{brl(t.amount)}</b>
          </div>
        ))}
      </div>
      <div className="row wrap" style={{ gap: 6 }}>
        <button className="btn sm" onClick={() => go('financas', 'orcamento')}>Orçamento e metas</button>
        <button className="btn sm" onClick={() => go('financas', 'investir')}>Investir</button>
        <button className="btn sm" onClick={() => go('trabalho', 'renda')}>Renda extra</button>
      </div>
      <BankPix />
    </div>
  );
}

function WalletApp() {
  const g = useGame((s) => s.game)!;
  const { go } = useNav();
  const tickets = g.tickets.filter((t) => t.status === 'valido').map((t) => ({ t, f: g.league.fixtures.find((x) => x.id === t.fixtureId)! })).filter((x) => x.f).sort((a, b) => a.f.kickoff - b.f.kickoff);
  const trips = g.bookings.filter((b) => b.status === 'confirmada' || b.status === 'em-andamento').sort((a, b) => a.option.depart - b.option.depart);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="upper tiny muted">Ingressos</div>
      {tickets.length === 0 && <div className="tiny muted">Nenhum ingresso válido.</div>}
      {tickets.map(({ t, f }) => (
        <button key={t.id} className="wallet-pass" style={{ ['--c' as string]: clubById(f.home).colors[0] }} onClick={() => go('time')}>
          <span className="tiny upper">🎟️ {venueOf(f).stadium}</span>
          <b>{clubById(f.home).short} x {clubById(f.away).short}</b>
          <span className="tiny">{fmtWeekdayDate(f.kickoff)} às {fmtTime(f.kickoff)} • {ticketPlace(t)}</span>
        </button>
      ))}
      <div className="upper tiny muted">Cartões de embarque</div>
      {trips.length === 0 && <div className="tiny muted">Nenhuma viagem marcada.</div>}
      {trips.map((b) => (
        <button key={b.id} className="wallet-pass" style={{ ['--c' as string]: '#24344a' }} onClick={() => go('viagens', 'minhas')}>
          <span className="tiny upper">{b.option.company}{b.checkedIn ? ' • check-in ✓' : ''}</span>
          <b>{bookingLabel(b)}</b>
          <span className="tiny">{fmtWeekdayDate(b.option.depart)} • {fmtTime(b.option.depart)} → {fmtTime(b.option.arrive)}{b.seats.length ? ` • assento ${b.seats.join(', ')}` : ''}</span>
        </button>
      ))}
    </div>
  );
}

function AgendaApp() {
  const g = useGame((s) => s.game)!;
  const nav = useNav();
  const items = agenda(g, g.now, g.now + 7 * DAY).filter((i) => !i.allDay || i.kind !== 'contas').sort((a, b) => a.start - b.start).slice(0, 30);
  const alarms = upcomingAlarms(g, 1);
  let lastDay = '';
  return (
    <div className="stack" style={{ gap: 4 }}>
      <button className="btn sm" onClick={() => nav.go('calendario')}>📅 Abrir calendário completo / novo compromisso</button>
      <button className="btn sm ghost" onClick={() => nav.go('calendario', 'rodada')}>🔔 Agenda de rodada{peekAlarms(g).on ? (alarms[0] ? ` • próximo aviso ${fmtWeekdayDate(alarms[0].fireAt)} ${fmtTime(alarms[0].fireAt)}` : ' • sem alarmes') : ' • desligada'}</button>
      {items.length === 0 && <Empty>Semana livre!</Empty>}
      {items.map((i) => {
        const d = fmtWeekdayDate(i.start);
        const head = d !== lastDay;
        lastDay = d;
        return (
          <div key={i.id}>
            {head && <div className="chat-day" style={{ textAlign: 'left' }}>{d}</div>}
            <div className="list-item small" style={{ borderLeft: `3px solid ${AGENDA_COLORS[i.kind]}`, paddingLeft: 8 }}>
              <span className="muted" style={{ width: 44 }}>{i.allDay ? 'dia' : fmtTime(i.start)}</span>
              <span className="grow ellipsis">{i.title}{i.subtitle && <div className="tiny muted ellipsis">{i.subtitle}</div>}</span>
              {i.conflict && <span className="chip tiny bad">conflito</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function RangoApp() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const city = g.location.cityId;
  const list = PLACES.filter((p) => p.delivery);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="tiny muted">{hungerLabel(g.needs.satiety).emoji} {hungerLabel(g.needs.satiety).label} ({Math.round(g.needs.satiety)}%) • entrega em {cityById(city).name}</div>
      {g.location.transit && <div className="tiny muted">Em viagem não dá para receber pedido.</div>}
      {list.map((p) => {
        const open = isOpenAt(p, g.now);
        return (
          <div key={p.id} className="list-item" style={{ opacity: open ? 1 : 0.5 }}>
            <span style={{ fontSize: 26 }}>{p.emoji}</span>
            <span className="grow small"><b>{p.name}</b><div className="tiny muted">{p.kind} • {open ? `⏱ ${p.delivery!.eta} min` : `abre ${p.open}h`} • entrega {brl(p.delivery!.fee)} • +{p.satiety}</div></span>
            <button className="btn sm primary" disabled={!open || !!g.location.transit} onClick={() => run((s) => orderDelivery(s, p.id))}>{brl(placePrice(city, p))}</button>
          </div>
        );
      })}
      <Tip className="tiny dim">Restaurantes e preços simulados. Em casa com a família, o pedido vem para todos (a pizza já é inteira).</Tip>
    </div>
  );
}

function NewsApp() {
  const g = useGame((s) => s.game)!;
  const my = g.character.clubId;
  const [mine, setMine] = useState(true);
  const list = g.league.news.filter((n) => !mine || n.clubId === my || n.personal).slice(0, 25);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="row" style={{ gap: 6 }}>
        <button className={`chip ${mine ? 'on' : ''}`} onClick={() => setMine(true)}>{clubById(my).short}</button>
        <button className={`chip ${!mine ? 'on' : ''}`} onClick={() => setMine(false)}>Tudo</button>
      </div>
      {list.length === 0 && <Empty>Sem notícias.</Empty>}
      {list.map((n) => (
        <div key={n.id} className="news-item">
          <span className="tiny muted">{fmtDate(n.t)}{n.clubId ? ` • ${clubById(n.clubId).name}` : ''}</span>
          <b className="small">{n.title}</b>
          <span className="tiny muted">{n.body}</span>
        </div>
      ))}
    </div>
  );
}

function NotesApp() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [text, setText] = useState('');
  return (
    <div className="stack" style={{ gap: 8 }}>
      <textarea className="input" rows={3} placeholder="Ex.: comprar ingresso do clássico na segunda" value={text} onChange={(e) => setText(e.target.value)} />
      <button className="btn sm primary" style={{ alignSelf: 'flex-end' }} onClick={() => { if (run((s) => addNote(s, text))) setText(''); }}>Salvar nota</button>
      {g.phone.notes.map((n) => (
        <div key={n.id} className="note">
          <span className="grow small" style={{ whiteSpace: 'pre-wrap' }}>{n.text}<div className="tiny muted">{fmtDateTime(n.t)}</div></span>
          <button className="icon-btn" onClick={() => run((s) => removeNote(s, n.id))} aria-label="Apagar"><Trash2 size={14} /></button>
        </div>
      ))}
    </div>
  );
}


/** Pix pelo app do banco: escolhe a pessoa e abre o Pix personalizado. */
function BankPix() {
  const g = useGame((s) => s.game)!;
  const [who, setWho] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const list = g.people.filter((p) => !!p.name).sort((a, b) => b.affinity - a.affinity);
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="upper tiny muted">Enviar Pix</div>
      <div className="row" style={{ gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
        {list.slice(0, 6).map((p) => (
          <button key={p.id} className={`pix-quick ${who === p.id ? 'on' : ''}`} onClick={() => setWho(p.id)} aria-label={`Escolher ${p.name}`}>
            <PersonAvatar p={p} size="sm" /><span className="tiny ellipsis">{shortName(p)}</span>
          </button>
        ))}
      </div>
      <div className="row" style={{ gap: 6 }}>
        <select className="input grow" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Para quem">
          <option value="">Escolha a pessoa…</option>
          {list.map((p) => <option key={p.id} value={p.id}>{p.nickname ? `${p.name} (${p.nickname})` : p.name}</option>)}
        </select>
        <button className="btn sm primary" disabled={!who} onClick={() => setOpen(who)}>💸 Pix</button>
      </div>
      {open && <PixModal id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
