import { Suspense, lazy } from 'react';
import { Cloud } from 'lucide-react';
import { onlineAvailable } from '../../online/config';
import { downloadSave, postponeConflict, uploadSlot, useOnline } from '../../online/online';
import { useDuel } from '../../online/duels';
import { fmtDate } from '../../engine/time';
import { listSlots } from '../../store/saves';
import { Modal } from './ui';

const DuelHost = lazy(() => import('./DuelHost').then((m) => ({ default: m.DuelHost })));
const OnlinePanel = lazy(() => import('../screens/Online').then((m) => ({ default: m.OnlinePanel })));

/** Abre o Online fora do jogo (Meus jogos e criação do personagem). Some quando não há servidor. */
export function OnlineButton({ label, center }: { label: string; center?: boolean }) {
  const setOpen = useOnline((s) => s.setOpen);
  if (!onlineAvailable()) return null;
  return <button className="btn" style={center ? { alignSelf: 'center' } : undefined} onClick={() => setOpen(true)}><Cloud size={16} /> {label}</button>;
}

/** Janelas do modo online que aparecem por cima de qualquer tela. */
export function OnlineHost() {
  const duel = useDuel((s) => !!(s.active || s.waiting || s.invite));
  return <>{duel && <Suspense fallback={null}><DuelHost /></Suspense>}<Windows /></>;
}
function Windows() {
  const open = useOnline((s) => s.open);
  const setOpen = useOnline((s) => s.setOpen);
  const conflict = useOnline((s) => s.conflict);
  const busy = useOnline((s) => s.busy);
  const error = useOnline((s) => s.error);
  if (conflict) {
    const { save, slotId } = conflict;
    const here = listSlots().find((s) => s.id === slotId);
    return (
      <Modal title="Qual jogo vale?" onClose={postponeConflict}>
        <div className="stack">
          <p style={{ margin: 0 }}>Este jogo também foi jogado em outro aparelho.</p>
          <div className="card flat"><b>☁️ Na nuvem</b><div className="small muted">Está em {fmtDate(save.gameNow)}. Enviado de: {save.device}, {new Date(save.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.</div></div>
          {here && <div className="card flat"><b>📱 Neste aparelho</b><div className="small muted">Está em {fmtDate(here.now)}. Jogado em {new Date(here.updatedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.</div></div>}
          {error && <p className="small warn" role="alert" style={{ margin: 0 }}>{error}</p>}
          <button className="btn primary block" disabled={busy} onClick={async () => { if (await downloadSave(save)) setOpen(false); }}>Abrir o da nuvem</button>
          <p className="tiny dim" style={{ margin: 0 }}>O deste aparelho continua em Meus jogos, como "(antigo)".</p>
          <button className="btn block" disabled={busy} onClick={() => void uploadSlot(slotId, true)}>Ficar com o deste aparelho</button>
          <p className="tiny dim" style={{ margin: 0 }}>O da nuvem será trocado por este e não dá para desfazer.</p>
          <button className="btn ghost block" disabled={busy} onClick={postponeConflict}>Decidir depois</button>
        </div>
      </Modal>
    );
  }
  if (!open) return null;
  return <Modal title="Online" onClose={() => setOpen(false)}><Suspense fallback={<p className="muted">Abrindo…</p>}><OnlinePanel /></Suspense></Modal>;
}
