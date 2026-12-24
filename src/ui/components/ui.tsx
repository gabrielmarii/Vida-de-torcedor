import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';
import { useFold } from '../touch';
import { Tip, useTipScope } from '../tips';
import { clubById } from '../../data/clubs';
import { useGame } from '../../store/gameStore';
import { bankById } from '../../data/banks';
import { cardAvailable, holderAvailable, type PayMethod } from '../../engine/finance';
import { brl } from '../../engine/util';
import type { CardHolder, Person } from '../../engine/types';
import { isFamilyRole, shortName } from '../../engine/people';
import { brandLogo, clubLogo, type BrandKind } from '../logos';

export function Card({ title, icon, aside, children, className = '', onClick }: { title?: ReactNode; icon?: ReactNode; aside?: ReactNode; children?: ReactNode; className?: string; onClick?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, toggle] = useFold(ref, !!title && !onClick);
  const foldable = open !== null;
  return (
    <div ref={ref} className={`card ${onClick ? 'clickable' : ''} ${className}`} data-fold={foldable ? (open ? 'open' : 'shut') : undefined} onClick={onClick}>
      {title && (
        <div className="card-title" onClick={foldable ? (e) => { if (!(e.target as Element).closest('button, a, input, select')) toggle(); } : undefined}>
          {icon && <span className="card-ico" aria-hidden>{icon}</span>}
          <h3>{title}</h3>
          {aside && <div className="aside">{aside}</div>}
          {foldable && <button type="button" className="fold-btn" aria-expanded={open} aria-label={open ? 'Fechar cartão' : 'Abrir cartão'} onClick={toggle}><ChevronDown size={20} /></button>}
        </div>
      )}
      {children}
    </div>
  );
}

/** Lista longa em partes: devolve o pedaço visível e o botão "Mostrar mais". Volta ao começo quando `reset` muda. */
export function usePaged<T>(items: T[], step: number, reset: string = ''): [T[], ReactNode] {
  const [st, setSt] = useState({ reset, n: step });
  const n = st.reset === reset ? st.n : step;
  const left = items.length - n;
  return [items.slice(0, n), left > 0 ? <button type="button" className="btn block" onClick={() => setSt({ reset, n: n + step })}>Mostrar mais ({left})</button> : null];
}

export function Bar({ value, max = 100, tone, thin }: { value: number; max?: number; tone?: 'good' | 'warn' | 'bad' | 'gold' | 'auto' | 'inverse'; thin?: boolean }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  let t = tone;
  if (tone === 'auto') t = pct > 60 ? 'good' : pct > 30 ? 'warn' : 'bad';
  if (tone === 'inverse') t = pct < 40 ? 'good' : pct < 70 ? 'warn' : 'bad';
  return (
    <div className={`bar ${t ?? ''} ${thin ? 'thin' : ''}`} data-lvl={pct > 60 ? 'high' : pct > 30 ? 'mid' : 'low'}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Meter({ label, value, tone = 'auto', icon, suffix = '' }: { label: string; value: number; tone?: 'auto' | 'inverse' | 'gold' | 'good'; icon?: ReactNode; suffix?: string }) {
  return (
    <div className="col" style={{ gap: 5 }}>
      <div className="row between small">
        <span className="row" style={{ gap: 6 }}>{icon}{label}</span>
        <b>{Math.round(value)}{suffix}</b>
      </div>
      <Bar value={value} tone={tone} thin />
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" className={`tab ${value === t.id ? 'on' : ''}`} onClick={() => onChange(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export interface TabGroup<T extends string> { id: string; label: ReactNode; items: { id: T; label: ReactNode; badge?: number }[]; badge?: number }

/** Separa o emoji do começo do rótulo ("⚽ Jogos" → ["⚽", "Jogos"]). */
export function splitIcon(label: ReactNode): [string | null, ReactNode] {
  const m = typeof label === 'string' ? /^(\p{Extended_Pictographic}\S*|\p{Regional_Indicator}{2})\s+(.+)$/u.exec(label) : null;
  return m ? [m[1], m[2]] : [null, label];
}

/** Quantas sub-abas ficam à vista: as primeiras e sempre a ativa. O resto abre em "Mais". */
export function visibleTabs(ids: string[], active: string, max: number): string[] {
  if (ids.length <= max + 1) return ids;
  const first = ids.slice(0, max);
  return first.includes(active) || !ids.includes(active) ? first : [...first.slice(0, max - 1), active];
}
const subTabsFit = () => (typeof matchMedia !== 'undefined' && matchMedia('(min-width: 700px)').matches ? 6 : 3);

/** Abas em dois níveis, sem rolagem lateral: grupos (ícone + nome, uma linha) e as abas do grupo ativo. */
export function GroupTabs<T extends string>({ groups, value, onChange }: { groups: TabGroup<T>[]; value: T; onChange: (v: T) => void }) {
  const active = groups.find((g) => g.items.some((i) => i.id === value)) ?? groups[0];
  const [openIn, setOpenIn] = useState<string | null>(null);
  const shown = visibleTabs(active.items.map((i) => i.id), value, subTabsFit());
  const open = openIn === active.id;
  const rest = active.items.filter((i) => !shown.includes(i.id));
  const restBadge = rest.reduce((n, i) => n + (i.badge ?? 0), 0);
  const choose = (id: T) => { setOpenIn(null); onChange(id); };
  return (
    <div className="gtabs">
      <div className="gtabs-main" role="tablist">
        {groups.map((g) => {
          const badge = g.badge ?? g.items.reduce((n, i) => n + (i.badge ?? 0), 0);
          const [icon, text] = splitIcon(g.label);
          return (
            <button key={g.id} role="tab" aria-selected={g === active} className={g === active ? 'on' : ''} onClick={() => g !== active && choose(g.items[0].id)}>
              {icon && <span className="gt-ico" aria-hidden>{icon}</span>}
              <span>{text}</span>{badge ? <span className="pill-badge">{badge}</span> : null}
            </button>
          );
        })}
      </div>
      {active.items.length > 1 && (
        <div className="gtabs-sub" role="tablist">
          {active.items.map((i) => (
            // as escondidas continuam na lista: deslizar para o lado passa por todas
            <button key={i.id} role="tab" hidden={!open && !shown.includes(i.id)} aria-selected={value === i.id} className={value === i.id ? 'on' : ''} onClick={() => choose(i.id)}>
              {splitIcon(i.label)[1]}{i.badge ? <span className="pill-badge">{i.badge}</span> : null}
            </button>
          ))}
          {rest.length > 0 && (
            <button type="button" className="gt-more" aria-expanded={open} onClick={() => setOpenIn(open ? null : active.id)}>
              {open ? 'Menos' : 'Mais'}{!open && restBadge ? <span className="pill-badge">{restBadge}</span> : null}<ChevronDown size={14} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function Seg<T extends string | number>({ options, value, onChange }: { options: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={String(o.id)} className={value === o.id ? 'on' : ''} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Quantas folhas/modais estão abertos (há modais dentro de modais). */
let openSheets = 0;

/** Marca o <body> enquanto há uma folha aberta: trava a rolagem do fundo e sobe os avisos para o topo. */
export function useSheetOpen() {
  useEffect(() => {
    openSheets++;
    document.body.classList.add('sheet-open');
    return () => {
      openSheets = Math.max(0, openSheets - 1);
      if (!openSheets) document.body.classList.remove('sheet-open');
    };
  }, []);
}

/**
 * Folha inferior (celular) / janela (telas largas). Renderizada direto no <body> via portal:
 * assim nenhum ancestral com transform/animação vira referência do position: fixed e ela
 * sempre cobre a tela toda, acima do menu inferior e da janelinha "Agora".
 */
export function Modal({ title, onClose, children, wide, backdrop }: { title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean; backdrop?: string }) {
  useSheetOpen();
  const [scope, help] = useTipScope();
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return createPortal(
    <div className="overlay" onClick={onClose}>
      <div className={`modal ${wide ? 'wide' : ''}`} data-cb={backdrop} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-head">
          <h2 className="grow">{title}</h2>
          {help}
          <button className="icon-btn" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
        </div>
        {scope(children)}
      </div>
    </div>,
    document.body,
  );
}

/** Escudo do clube: o real (src/assets/logos) e, se faltar ou falhar, o estilizado. */
export function Crest({ clubId, size = 48 }: { clubId: string; size?: number }) {
  const src = clubLogo(clubId);
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return <img className="crest-img" src={src} width={size} height={Math.round(size * 1.12)} alt={clubById(clubId)?.name ?? ''} loading="lazy" decoding="async" draggable={false} onError={() => setFailed(true)} />;
  }
  return <StylizedCrest clubId={clubId} size={size} />;
}

/** Escudo estilizado (sigla + cores do clube), usado como reserva. */
export function StylizedCrest({ clubId, size = 48 }: { clubId: string; size?: number }) {
  const c = clubById(clubId) ?? { name: 'Local', short: '🏟', colors: ['#555', '#999'] as [string, string] };
  const [a, b] = c.colors;
  const id = `g-${clubId}`;
  const textColor = isLight(a) ? '#111' : '#fff';
  return (
    <svg width={size} height={size * 1.12} viewBox="0 0 100 112" aria-label={c.name} role="img" style={{ flexShrink: 0 }}>
      <defs>
        <linearGradient id={id} x1="0" x2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="0.5" stopColor={a} />
          <stop offset="0.5" stopColor={b} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      </defs>
      <path d="M50 4 L94 16 L94 52 C94 80 74 98 50 108 C26 98 6 80 6 52 L6 16 Z" fill={`url(#${id})`} stroke="#fff" strokeWidth="5" />
      <rect x="14" y="40" width="72" height="28" rx="6" fill={a} opacity="0.92" />
      <text x="50" y="61" textAnchor="middle" fontFamily="'Barlow Condensed', sans-serif" fontWeight="800" fontSize="26" fill={textColor}>{c.short}</text>
    </svg>
  );
}

/**
 * Logo real de emissora/empresa numa plaquinha clara (lê bem no tema escuro).
 * Sem arquivo (ou se falhar), mostra `fallback`.
 */
export function BrandMark({ kind, id, name, height = 22, fallback, className = '' }: { kind: BrandKind; id: string; name: string; height?: number; fallback?: ReactNode; className?: string }) {
  const src = brandLogo(kind, id);
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <>{fallback ?? null}</>;
  return (
    <span className={`brand-plate ${className}`} style={{ height, ['--h' as string]: `${height}px` }} title={name}>
      <img src={src} alt={name} loading="lazy" decoding="async" draggable={false} onError={() => setFailed(true)} />
    </span>
  );
}

/** Logo da competição (Brasileirão, Copa do Brasil, Libertadores...). Sem logo: `fallback`. */
export function CompMark({ comp, group, name, height = 22, fallback, className = '' }: { comp: string; group?: string; name: string; height?: number; fallback?: ReactNode; className?: string }) {
  return <BrandMark kind="comp" id={comp === 'estadual' ? `estadual-${(group ?? '').toLowerCase()}` : comp} name={name} height={height} fallback={fallback} className={`comp-plate ${className}`} />;
}

/** Há logo real para esta empresa/emissora? */
export const hasBrandLogo = (kind: BrandKind, id: string) => !!brandLogo(kind, id);

function isLight(hex: string) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 160;
}

/** Estado vazio ilustrado (bola no gramado). */
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty art">
      <svg className="empty-art" width="96" height="64" viewBox="0 0 96 64" aria-hidden>
        <ellipse cx="48" cy="54" rx="40" ry="6" className="ea-grass" />
        <path d="M10 54 Q48 34 86 54" className="ea-line" />
        <circle cx="48" cy="34" r="15" className="ea-ball" />
        <path d="M48 24l7 5-2.6 8h-8.8L41 29z" className="ea-patch" />
        <path d="M14 20h10M72 14h12M20 8h6" className="ea-dash" />
      </svg>
      <div>{children}</div>
    </div>
  );
}

export function Notice({ tone, children, icon }: { tone?: 'bad' | 'warn' | 'good'; children: ReactNode; icon?: ReactNode }) {
  return <div className={`notice ${tone ?? ''}`}>{icon}<div>{children}</div></div>;
}

export function SimTag({ children = 'simulado' }: { children?: ReactNode }) {
  return <Tip as="span" className="sim-tag">{children}</Tip>;
}

/** Seletor de forma de pagamento: saldo, cartão à vista ou parcelado (com escolha do cartão quando há mais de um banco). */
export function PayPicker({ value, onChange, amount }: { value: PayMethod; onChange: (p: PayMethod) => void; amount: number }) {
  const g = useGame((s) => s.game)!;
  const avail = cardAvailable(g);
  const key = value.type === 'saldo' ? 'saldo' : `c${value.installments}`;
  const opts = [{ id: 'saldo', label: `Saldo (${brl(g.finance.balance)})` }, { id: 'c1', label: 'Crédito à vista' }];
  for (const n of [2, 3, 6, 10, 12]) if (amount / n >= 30) opts.push({ id: `c${n}`, label: `${n}x de ${brl(amount / n)}` });
  const cards = [{ id: 'main', h: g.finance as CardHolder }, ...(g.finance.banks ?? []).map((b) => ({ id: b.id, h: b as CardHolder }))].filter((c) => c.h.cardLimit > 0);
  const bankOf = (id: string) => bankById(id === 'main' ? g.finance.mainBank ?? 'caixa' : g.finance.banks?.find((b) => b.id === id)?.bankId ?? 'caixa').short;
  return (
    <div className="field">
      <label>Pagamento</label>
      <select className="input" value={key} onChange={(e) => onChange(e.target.value === 'saldo' ? { type: 'saldo' } : { type: 'credito', installments: Number(e.target.value.slice(1)), bankId: value.type === 'credito' ? value.bankId : undefined })}>
        {opts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      {value.type === 'credito' && cards.length > 1 && (
        <select className="input" style={{ marginTop: 6 }} value={value.bankId ?? 'auto'} onChange={(e) => onChange({ ...value, bankId: e.target.value === 'auto' ? undefined : e.target.value })}>
          <option value="auto">Cartão: automático (preferido, depois os outros)</option>
          {cards.map((c) => <option key={c.id} value={c.id}>{bankOf(c.id)} — livre {brl(holderAvailable(c.h))}</option>)}
        </select>
      )}
      <span className="tiny dim">Limite disponível nos cartões: {brl(avail)}{cards.length > 1 ? ` (${cards.length} cartões)` : ''}</span>
    </div>
  );
}

export function PersonAvatar({ p, size = 'md' }: { p: Pick<Person, 'emoji' | 'clubId'>; size?: 'sm' | 'md' | 'lg' }) {
  const c = clubById(p.clubId);
  return <div className={`avatar ${size === 'md' ? '' : size}`} style={{ background: `linear-gradient(135deg, ${c.colors[0]}, ${c.colors[1]})` }}>{p.emoji}</div>;
}

export function PeoplePicker({ value, onChange, max }: { value: string[]; onChange: (v: string[]) => void; max?: number }) {
  const g = useGame((s) => s.game)!;
  // quem já está marcado (ex.: colega que topou o plano em grupo) aparece mesmo fora dos papéis de convite
  const people = g.people.filter((p) => p.role === 'amigo' || p.role === 'parceiro' || p.role === 'conhecido' || isFamilyRole(p.role) || value.includes(p.id));
  const [q, setQ] = useState('');
  if (!people.length) return <span className="small muted">Você ainda não tem amigos para convidar.</span>;
  const many = people.length > 8;
  const shown = q.trim() ? people.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())) : people;
  const room = max ? Math.max(0, max - value.length) : Infinity;
  const addAll = (list: Person[]) => { const add = list.filter((p) => !value.includes(p.id)).slice(0, room === Infinity ? undefined : room).map((p) => p.id); if (add.length) onChange([...value, ...add]); };
  const fam = people.filter((p) => isFamilyRole(p.role) || p.role === 'parceiro');
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row wrap" style={{ gap: 6 }}>
        <button className="chip" onClick={() => addAll(people)}>👥 Toda a galera ({people.length})</button>
        {fam.length > 0 && <button className="chip" onClick={() => addAll(fam)}>👨‍👩‍👧 Toda a família ({fam.length})</button>}
        {value.length > 0 && <button className="chip" onClick={() => onChange([])}>Limpar ({value.length})</button>}
        {many && <input className="input" style={{ flex: 1, minWidth: 110, padding: '4px 8px' }} placeholder="Buscar pessoa…" value={q} onChange={(e) => setQ(e.target.value)} />}
      </div>
    <div className="row wrap" style={{ gap: 6, maxHeight: many ? 220 : undefined, overflowY: many ? 'auto' : undefined }}>
      {shown.map((p) => {
        const on = value.includes(p.id);
        return (
          <button key={p.id} className={`chip ${on ? 'on' : ''}`} onClick={() => {
            if (on) onChange(value.filter((x) => x !== p.id));
            else if (!max || value.length < max) onChange([...value, p.id]);
          }}>
            {p.emoji} {shortName(p)}
          </button>
        );
      })}
    </div>
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div className="tile">
      <div className="upper label">{label}</div>
      <div className={`value ${tone ?? ''}`}>{value}</div>
      {sub && <div className="small muted" style={{ marginTop: 4 }}>{sub}</div>}
    </div>
  );
}
