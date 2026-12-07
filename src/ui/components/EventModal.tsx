import { useGame } from '../../store/gameStore';
import { resolveEvent } from '../../engine/events';
import { doTimedAction } from '../../engine/sim';
import { Modal } from './ui';
import { FinalPoster } from './FinalBanner';
import { themeById } from '../../engine/finalDay';

export function EventModal() {
  const ev = useGame((s) => s.game?.pendingEvents[0]);
  const act = useGame((s) => s.act);
  const toast = useGame((s) => s.toast);
  const game = useGame((s) => s.game);
  if (!ev) return null;
  const comp = ev.data?.themeId ? game?.league.fixtures.find((x) => x.id === ev.data!.fixtureId) : undefined;
  const theme = ev.data?.themeId ? themeById(String(ev.data.themeId)) : undefined;
  const choose = (action: string) => {
    const msg = act((s) => {
      let pending: [string, string, number] | null = null;
      const m = resolveEvent(s, ev.id, action, (kind, label, minutes) => (pending = [kind, label, minutes]));
      if (pending) doTimedAction(s, ...(pending as [string, string, number]));
      return m;
    });
    if (msg) toast(msg, true);
  };
  return (
    <Modal title={<span>{ev.emoji} {ev.title}</span>} onClose={() => choose(ev.options.find((o) => o.action === 'ok' || o.action.endsWith(':nao') || o.action.endsWith(':recusar'))?.action ?? ev.options[0].action)}>
      {theme && <div className="ev-poster"><FinalPoster theme={theme} variant="strip" comp={comp?.comp ?? 'copa'} group={comp?.group} /></div>}
      <p style={{ marginTop: 0, lineHeight: 1.5 }}>{ev.body}</p>
      <div className="col">
        {ev.options.map((o) => (
          <button key={o.action} className="btn block" style={{ justifyContent: 'space-between' }} onClick={() => choose(o.action)}>
            <span>{o.label}</span>
            {o.hint && <span className="small muted">{o.hint}</span>}
          </button>
        ))}
      </div>
      <p className="tiny dim" style={{ marginBottom: 0 }}>O relógio fica pausado até você decidir.</p>
    </Modal>
  );
}
