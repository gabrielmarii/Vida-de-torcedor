import { useState } from 'react';
import { Tip } from '../tips';
import { BellOff, Newspaper } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { AUTO_OPTS } from '../../engine/autopilot';
import { markDigestsSeen, setQuiet, unseenDigests, type DigestItem } from '../../engine/digest';
import { nextMilestone, setRoutine } from '../../engine/routine';
import { fmtDate, fmtWeekdayDate } from '../../engine/time';
import { Empty, Modal } from './ui';
import { ReportBody } from './AutoPilot';

/** Rotina automática, modo resumo e pulo até o próximo marco (dentro do Controle do tempo). */
export function RoutineSection({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const act = useGame((s) => s.act);
  const startAuto = useGame((s) => s.startAuto);
  const [open, setOpen] = useState(false);
  const r = g.routine ?? { on: false, opts: { ...AUTO_OPTS } };
  const o = r.opts;
  const quiet = !!g.digest?.quiet;
  const unseen = unseenDigests(g);
  const mark = nextMilestone(g);
  const patch = (p: Parameters<typeof setRoutine>[1]) => act((s) => { setRoutine(s, p); });
  return (
    <div className="routine-sec">
      <div className="upper tiny muted mt">🔁 Rotina automática</div>
      <label className="auto-opt"><input type="checkbox" checked={r.on} onChange={(e) => patch({ on: e.target.checked })} /> <b>Ligada</b> <Tip as="span" className="tiny dim">comer, dormir e trabalhar já são automáticos; ligada, ele também paga contas, treina, liga e descansa</Tip></label>
      {r.on && (
        <div className="auto-opts">
          <label className="auto-opt"><input type="checkbox" checked={o.train} onChange={(e) => patch({ train: e.target.checked })} /> Treinar (seg, qua e sex)</label>
          <label className="auto-opt"><input type="checkbox" checked={o.social} onChange={(e) => patch({ social: e.target.checked })} /> Ligar para quem esfriou</label>
          <label className="auto-opt">Lazer até <input type="number" className="input auto-num" min={0} max={500} step={10} value={o.leisureCap} onChange={(e) => patch({ leisureCap: Math.max(0, Number(e.target.value) || 0) })} /> R$/dia</label>
          <Tip className="tiny dim" style={{ margin: 0 }}>Nunca age nas 3h antes do jogo do seu time, perto de viagem ou com decisão pendente.</Tip>
        </div>
      )}
      <label className="auto-opt"><input type="checkbox" checked={quiet} onChange={(e) => act((s) => setQuiet(s, e.target.checked))} /> <BellOff size={14} /> Modo resumo <Tip as="span" className="tiny dim">(avisos leves entram lidos e viram resumo semanal e mensal)</Tip></label>
      <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
        <button className="btn" onClick={() => setOpen(true)}><Newspaper size={15} /> Resumos{unseen > 0 ? ` (${unseen} novo${unseen > 1 ? 's' : ''})` : ''}</button>
        {mark && <button className="btn primary" onClick={() => { startAuto(mark.at, `Até: ${mark.label}`, { ...AUTO_OPTS, ...o }); onClose(); }}>⏭️ Pular o tédio até {mark.label.slice(0, 28)} ({fmtDate(mark.at)})</button>}
      </div>
      {open && <DigestModal onClose={() => setOpen(false)} />}
    </div>
  );
}

const label = (d: DigestItem) => (d.kind === 'semana' ? `Semana ${fmtDate(d.report.from)} → ${fmtDate(d.report.to)}` : `Mês: ${fmtDate(d.report.from)} → ${fmtDate(d.report.to)}`);

/** Lista de resumos semanais e mensais. */
export function DigestModal({ onClose }: { onClose: () => void }) {
  const d = useGame((s) => s.game!.digest);
  const act = useGame((s) => s.act);
  const [tab, setTab] = useState<'semana' | 'mes'>('semana');
  const [sel, setSel] = useState<DigestItem | null>(null);
  const list = (tab === 'semana' ? d?.weeks : d?.months) ?? [];
  const close = () => { act((s) => { markDigestsSeen(s); }); onClose(); };
  return (
    <Modal title="📰 Resumos" onClose={close}>
      <div className="notif-filters" role="tablist">
        <button role="tab" aria-selected={tab === 'semana'} className={`chip ${tab === 'semana' ? 'on' : ''}`} onClick={() => { setTab('semana'); setSel(null); }}>Semanais</button>
        <button role="tab" aria-selected={tab === 'mes'} className={`chip ${tab === 'mes' ? 'on' : ''}`} onClick={() => { setTab('mes'); setSel(null); }}>Mensais</button>
      </div>
      {list.length === 0 && <Empty>Ainda sem resumo. O da semana sai na segunda e o do mês no dia 1.</Empty>}
      {sel ? (
        <>
          <button className="btn" onClick={() => setSel(null)}>← Voltar</button>
          <ReportBody r={sel.report} />
          {sel.silenced > 0 && <div className="tiny dim mt">🔕 {sel.silenced} avisos leves ficaram só neste resumo.</div>}
        </>
      ) : (
        <div className="list">
          {list.map((x, i) => (
            <button key={i} className="list-item" onClick={() => setSel(x)} style={{ textAlign: 'left', background: 'transparent', color: 'inherit', width: '100%', border: 'none', font: 'inherit' }}>
              <span style={{ fontSize: 20 }}>{x.kind === 'semana' ? '📰' : '📅'}</span>
              <div className="grow">
                <div className="bold small">{label(x)}{!x.seen && <span className="chip tiny" style={{ marginLeft: 6 }}>novo</span>}</div>
                <div className="tiny muted">{fmtWeekdayDate(x.report.to)} • saldo {Math.round(x.report.balance.after - x.report.balance.before).toLocaleString('pt-BR')} • {x.report.games.length} jogo(s)</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}

