import { useEffect, useMemo, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { DAY, fmtDate, fmtTime, startOfDay } from '../../engine/time';
import type { Notification } from '../../engine/types';
import { Empty, Modal } from './ui';
import { DigestModal } from './RoutinePanel';
import { unseenDigests } from '../../engine/digest';

const ICON: Record<string, string> = { info: 'ℹ️', sucesso: '🏅', alerta: '⚠️', perigo: '🚨', jogo: '⚽', viagem: '🧳', dinheiro: '💰', social: '💬', trabalho: '💼' };

type Filter = 'todas' | 'novas' | 'jogo' | 'viagem' | 'dinheiro' | 'social' | 'trabalho' | 'alertas';
const FILTERS: { id: Filter; label: string; match: (n: Notification) => boolean }[] = [
  { id: 'todas', label: 'Todas', match: () => true },
  { id: 'novas', label: 'Não lidas', match: (n) => !n.read },
  { id: 'jogo', label: '⚽ Jogo', match: (n) => n.kind === 'jogo' },
  { id: 'viagem', label: '🧳 Viagem', match: (n) => n.kind === 'viagem' },
  { id: 'dinheiro', label: '💰 Dinheiro', match: (n) => n.kind === 'dinheiro' },
  { id: 'social', label: '💬 Social', match: (n) => n.kind === 'social' },
  { id: 'trabalho', label: '💼 Trabalho', match: (n) => n.kind === 'trabalho' },
  { id: 'alertas', label: '⚠️ Alertas', match: (n) => n.kind === 'alerta' || n.kind === 'perigo' },
];

export interface NotifGroup { label: string; items: { n: Notification; count: number }[] }

/** Agrupa por dia (Hoje, Ontem, data) e junta avisos repetidos seguidos ("x3"). */
export function groupNotifications(list: Notification[], now: number): NotifGroup[] {
  const today = startOfDay(now);
  const groups: NotifGroup[] = [];
  for (const n of list) {
    const d = startOfDay(n.t);
    const label = d === today ? 'Hoje' : d === today - DAY ? 'Ontem' : fmtDate(n.t);
    let g = groups[groups.length - 1];
    if (!g || g.label !== label) { g = { label, items: [] }; groups.push(g); }
    const last = g.items[g.items.length - 1];
    if (last && last.n.title === n.title && last.n.body === n.body && last.n.kind === n.kind) last.count++;
    else g.items.push({ n, count: 1 });
  }
  return groups;
}

export function NotificationsPanel({ onClose }: { onClose: () => void }) {
  const list = useGame((s) => s.game!.notifications);
  const now = useGame((s) => s.game!.now);
  const act = useGame((s) => s.act);
  const [filter, setFilter] = useState<Filter>('todas');
  const [digest, setDigest] = useState(false);
  const unseen = useGame((s) => unseenDigests(s.game!));
  // quem já estava lido ou não ao abrir (a leitura é marcada ao fechar)
  useEffect(() => () => { act((s) => s.notifications.forEach((n) => (n.read = true))); }, [act]);
  const f = FILTERS.find((x) => x.id === filter)!;
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((x) => [x.id, list.filter(x.match).length])) as Record<Filter, number>, [list]);
  const groups = useMemo(() => groupNotifications(list.filter(f.match).slice(0, 120), now), [list, f, now]);
  return (
    <Modal title="Notificações" onClose={onClose}>
      <button className="btn" style={{ marginBottom: 8 }} onClick={() => setDigest(true)}>📰 Resumos da semana e do mês{unseen > 0 ? ` (${unseen} novo${unseen > 1 ? 's' : ''})` : ''}</button>
      {digest && <DigestModal onClose={() => setDigest(false)} />}
      {list.length === 0 && <Empty>Nenhuma notificação.</Empty>}
      {list.length > 0 && (
        <div className="notif-filters" role="tablist" aria-label="Filtrar notificações">
          {FILTERS.filter((x) => x.id === 'todas' || counts[x.id] > 0).map((x) => (
            <button key={x.id} role="tab" aria-selected={filter === x.id} className={`chip ${filter === x.id ? 'on' : ''}`} onClick={() => setFilter(x.id)}>{x.label} <span className="tiny muted">{counts[x.id]}</span></button>
          ))}
        </div>
      )}
      {list.length > 0 && groups.length === 0 && <Empty>Nada neste filtro.</Empty>}
      {groups.map((g) => (
        <section key={g.label} className="notif-group">
          <div className="upper tiny muted notif-day">{g.label}</div>
          <div className="list">
            {g.items.map(({ n, count }) => (
              <div key={n.id} className="list-item" style={{ opacity: n.read ? 0.65 : 1 }}>
                <span style={{ fontSize: 20 }}>{ICON[n.kind]}</span>
                <div className="grow">
                  <div className="bold">{n.title}{count > 1 && <span className="chip tiny" style={{ marginLeft: 6 }}>×{count}</span>}</div>
                  <div className="small muted">{n.body}</div>
                  <div className="tiny dim">{fmtTime(n.t)}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </Modal>
  );
}
