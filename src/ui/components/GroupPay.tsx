import '../voyage.css';
import { useGame } from '../../store/gameStore';
import { canHold, holdDeadline, payOdds, splitShares, type GroupPay, type GroupPayMode } from '../../engine/groupPay';
import { shortName } from '../../engine/people';
import { fmtDate, fmtTime } from '../../engine/time';
import { brl } from '../../engine/util';

/** Valor inicial: vindo de um plano em grupo, todos que toparam rachando e cada um paga a sua parte. */
export function initialGroupPay(companions: string[], planId?: string, eventAt?: number, now?: number): GroupPay {
  if (!companions.length) return { mode: 'sozinho', with: [] };
  const hold = eventAt && now ? canHold(now, eventAt) : true;
  return { mode: planId ? (hold ? 'parte' : 'tudo') : 'sozinho', with: companions.slice(), planId };
}

/**
 * Como pagar quando a galera vai junto: pago tudo (presente), pago tudo e racho
 * no Pix (48h) ou pago só a minha parte (reserva aguarda o Pix de cada um).
 */
export function GroupPayBox({ companions, total, eventAt, value, onChange, noHold }: { companions: string[]; total: number; eventAt: number; value: GroupPay; onChange: (g: GroupPay) => void; noHold?: string }) {
  const g = useGame((s) => s.game)!;
  if (!companions.length) return null;
  const holdOk = canHold(g.now, eventAt) && !noHold;
  const ids = value.with.filter((id) => companions.includes(id));
  const { mine, each } = splitShares(total, ids.length);
  const deadline = holdDeadline(g.now, eventAt);
  const set = (mode: GroupPayMode) => onChange({ ...value, mode, with: ids.length ? ids : companions.slice() });
  const toggle = (id: string) => onChange({ ...value, with: ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id] });
  const opts: { id: GroupPayMode; label: string; sub: string; off?: boolean }[] = [
    { id: 'parte', label: '💸 Pago só a minha parte', sub: holdOk ? `Reserva garantida até ${fmtDate(deadline)} ${fmtTime(deadline)}. Cada um paga a parte dele no Pix; quem não pagar, você decide.` : noHold ?? 'Muito perto da data: não dá para esperar 48h.', off: !holdOk },
    { id: 'tudo', label: '🤝 Pago tudo e racho no Pix', sub: 'Você paga agora e a galera te devolve em até 48h.' },
    { id: 'sozinho', label: '🎁 Pago tudo (sem racha)', sub: 'Fica por sua conta.' },
  ];
  return (
    <div className="gp-box">
      <div className="upper tiny muted">Pagamento da galera</div>
      <div className="gp-opts">
        {opts.map((o) => (
          <button key={o.id} type="button" className={`option-card ${value.mode === o.id ? 'on' : ''}`} disabled={o.off} onClick={() => set(o.id)}>
            <div className="bold small">{o.label}</div>
            <div className="tiny muted">{o.sub}</div>
          </button>
        ))}
      </div>
      {value.mode !== 'sozinho' && (
        <>
          <div className="tiny muted">Quem racha ({ids.length}/{companions.length})</div>
          <div className="row wrap" style={{ gap: 6 }}>
            {companions.map((id) => {
              const p = g.people.find((x) => x.id === id);
              if (!p) return null;
              const odds = payOdds(g, p);
              return (
                <button key={id} type="button" className={`chip ${ids.includes(id) ? 'on' : ''}`} onClick={() => toggle(id)} title={`Chance de pagar em dia: ${Math.round(odds * 100)}%`}>
                  {p.emoji} {shortName(p)} <span className={`gp-dot ${odds > 0.75 ? 'good' : odds > 0.5 ? 'mid' : 'bad'}`} />
                </button>
              );
            })}
          </div>
          {ids.length > 0 && (
            <div className="gp-sum">
              <div><span className="tiny muted">Parte de cada um</span><b>{brl(each, true)}</b></div>
              <div><span className="tiny muted">{value.mode === 'parte' ? 'Você paga agora' : 'Você paga agora (e recebe depois)'}</span><b className="gold">{brl(value.mode === 'parte' ? mine : total, true)}</b></div>
            </div>
          )}
          <div className="tiny muted">🟢 paga em dia • 🟡 pode enrolar • 🔴 risco de calote</div>
        </>
      )}
    </div>
  );
}

/** A escolha valendo só para quem está na compra agora. */
export function effectiveGroup(v: GroupPay, companions: string[]): GroupPay | undefined {
  const ids = v.with.filter((id) => companions.includes(id));
  if (v.mode === 'sozinho' || !ids.length) return undefined;
  return { ...v, with: ids };
}

/** Quanto sai do bolso agora com a escolha atual. */
export function groupPayNow(total: number, v: GroupPay, companions: string[]) {
  const e = effectiveGroup(v, companions);
  if (!e || e.mode !== 'parte') return total;
  return splitShares(total, e.with.length).mine;
}
