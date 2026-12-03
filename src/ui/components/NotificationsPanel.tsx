import { useEffect } from 'react';
import { useGame } from '../../store/gameStore';
import { fmtDateTime } from '../../engine/time';
import { Empty, Modal } from './ui';

const ICON: Record<string, string> = { info: 'ℹ️', sucesso: '🏅', alerta: '⚠️', perigo: '🚨', jogo: '⚽', viagem: '🧳', dinheiro: '💰', social: '💬', trabalho: '💼' };

export function NotificationsPanel({ onClose }: { onClose: () => void }) {
  const list = useGame((s) => s.game!.notifications);
  const act = useGame((s) => s.act);
  useEffect(() => () => { act((s) => s.notifications.forEach((n) => (n.read = true))); }, [act]);
  return (
    <Modal title="Notificações" onClose={onClose}>
      {list.length === 0 && <Empty>Nenhuma notificação.</Empty>}
      <div className="list">
        {list.slice(0, 80).map((n) => (
          <div key={n.id} className="list-item" style={{ opacity: n.read ? 0.65 : 1 }}>
            <span style={{ fontSize: 20 }}>{ICON[n.kind]}</span>
            <div className="grow">
              <div className="bold">{n.title}</div>
              <div className="small muted">{n.body}</div>
              <div className="tiny dim">{fmtDateTime(n.t)}</div>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
