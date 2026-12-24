import { useState } from 'react';
import { Tip } from '../tips';
import { Bot, Square, Play } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { AUTO_OPTS, AUTO_PRESETS, type AutoOpts, type AutoReport } from '../../engine/autopilot';
import { nextMyKickoff } from '../../engine/live';
import { DAY, HOUR, fmtDate, fmtWeekdayDate, startOfDay } from '../../engine/time';
import { brl } from '../../engine/util';
import { Modal } from './ui';

const KEY = 'vdt-auto-opts';
const loadOpts = (): AutoOpts => {
  try { return { ...AUTO_OPTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { ...AUTO_OPTS }; }
};

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Seção do Controle do tempo: pular vários dias com o personagem tocando a vida sozinho. */
export function AutoSection({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const startAuto = useGame((s) => s.startAuto);
  const [opts, setOpts] = useState<AutoOpts>(loadOpts);
  const [date, setDate] = useState('');
  const set = (p: Partial<AutoOpts>) => { const n = { ...opts, ...p }; setOpts(n); localStorage.setItem(KEY, JSON.stringify(n)); };
  const kick = nextMyKickoff(g);
  const go = (target: number, label: string) => { startAuto(target, label, opts); onClose(); };
  const base = startOfDay(g.now);
  const dayTarget = (n: number) => base + n * DAY + 7 * HOUR;
  const dateT = date ? Date.parse(date + 'T07:00:00Z') : 0;
  return (
    <div className="auto-sec">
      <div className="upper tiny muted mt">🤖 Vários dias no piloto automático</div>
      <Tip className="tiny dim" style={{ margin: '4px 0 6px' }}>O personagem trabalha, come, dorme, paga contas, cuida da saúde, treina e liga para a família sozinho. Você vê o resumo no final.</Tip>
      <div className="skip-grid auto-grid">
        {AUTO_PRESETS.map((n) => (
          <button key={n} className="btn" onClick={() => go(dayTarget(n), `${n} ${n === 1 ? 'dia' : 'dias'}`)}>{n} {n === 1 ? 'dia' : 'dias'}</button>
        ))}
        {kick && <button className="btn primary" onClick={() => go(kick, 'Até o próximo jogo')}>⚽ Até o próximo jogo ({fmtDate(kick)})</button>}
      </div>
      <div className="row auto-date" style={{ gap: 6, marginTop: 6 }}>
        <input type="date" className="input" value={date} min={iso(dayTarget(1))} onChange={(e) => setDate(e.target.value)} aria-label="Até a data" />
        <button className="btn" disabled={!date || dateT <= g.now} onClick={() => go(dateT, `Até ${fmtDate(dateT)}`)}>Até a data</button>
      </div>
      <div className="auto-opts">
        <label className="auto-opt"><input type="checkbox" checked={opts.games === 'parar'} onChange={(e) => set({ games: e.target.checked ? 'parar' : 'simular' })} /> Parar nos jogos do meu time <span className="tiny dim">(desmarcado = simula e mostra o resultado)</span></label>
        <label className="auto-opt"><input type="checkbox" checked={opts.train} onChange={(e) => set({ train: e.target.checked })} /> Treinar sozinho (3x por semana)</label>
        <label className="auto-opt"><input type="checkbox" checked={opts.social} onChange={(e) => set({ social: e.target.checked })} /> Ligar para família e amigos</label>
        <label className="auto-opt">Lazer até <input type="number" className="input auto-num" min={0} max={500} step={10} value={opts.leisureCap} onChange={(e) => set({ leisureCap: Math.max(0, Number(e.target.value) || 0) })} /> R$/dia</label>
      </div>
    </div>
  );
}

/** Faixa de progresso enquanto o piloto automático avança. */
export function AutoBar() {
  const g = useGame((s) => s.game);
  const auto = useGame((s) => s.auto);
  const stop = useGame((s) => s.stopAuto);
  if (!g || !auto) return null;
  const total = auto.target - auto.snap.from;
  const pct = Math.max(0, Math.min(1, (g.now - auto.snap.from) / total));
  return (
    <div className="auto-bar" role="status">
      <Bot size={18} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="bold small ellipsis">Piloto automático: {auto.label}</div>
        <div className="tiny muted ellipsis">{fmtWeekdayDate(g.now)} • {Math.round(pct * 100)}%</div>
        <div className="auto-prog"><span style={{ width: `${pct * 100}%` }} /></div>
      </div>
      <button className="icon-btn" title="Parar e ver o resumo" onClick={stop}><Square size={15} /></button>
    </div>
  );
}

const diff = (a: number, b: number) => (b - a > 0 ? `+${b - a}` : `${b - a}`);

/** Corpo do resumo (piloto automático e resumos semanal/mensal). */
export function ReportBody({ r }: { r: AutoReport }) {
  const stopped = r.stopped;
  const good = (k: string, d: number) => (k === 'Estresse' ? d <= 0 : d >= 0);
  return (
    <>
      {stopped && <div className="auto-stop"><b>{stopped.title}</b><div className="small">{stopped.body}</div></div>}
      <div className="small muted">{fmtWeekdayDate(r.from)} → {fmtWeekdayDate(r.to)} ({r.days} {r.days === 1 ? 'dia' : 'dias'})</div>
      <div className="upper tiny muted mt">Dinheiro</div>
      <div className="auto-money">
        <div><span className="tiny muted">Entrou</span><b className="good">{brl(r.balance.income)}</b></div>
        <div><span className="tiny muted">Gastou</span><b className="bad">{brl(r.balance.spent)}</b></div>
        <div><span className="tiny muted">Saldo</span><b>{brl(r.balance.after)}</b></div>
      </div>
      {r.balance.top.length > 0 && <div className="tiny dim">Maiores gastos: {r.balance.top.map((t) => `${t.cat} ${brl(t.v)}`).join(' • ')}</div>}
      <div className="upper tiny muted mt">Como o personagem ficou</div>
      <div className="auto-needs">
        {r.needs.map((n) => (
          <div key={n.k} className="auto-need"><span className="tiny muted">{n.k}</span><b>{n.after}</b><span className={`tiny ${good(n.k, n.after - n.before) ? "good" : "bad"}`}>{diff(n.before, n.after)}</span></div>
        ))}
      </div>
      {r.perf !== null && <div className="tiny dim">Desempenho no trabalho: {r.perf >= 0 ? '+' : ''}{r.perf}</div>}
      {r.did.length > 0 && (<><div className="upper tiny muted mt">O que ele fez sozinho</div><div className="auto-chips">{r.did.map((d) => <span key={d.k} className="chip tiny">{d.k}: {d.n}</span>)}</div></>)}
      {r.games.length > 0 && (<><div className="upper tiny muted mt">Jogos do seu time</div>{r.games.map((j, i) => <div key={i} className="small">⚽ {j.text} <span className="tiny muted">({j.how})</span></div>)}</>)}
      {r.highlights.length > 0 && (<><div className="upper tiny muted mt">Acontecimentos</div><ul className="auto-list">{r.highlights.map((h, i) => <li key={i} className="small">{h}</li>)}</ul></>)}
      {r.alerts.length > 0 && (<><div className="upper tiny muted mt">Avisos</div><ul className="auto-list">{r.alerts.map((h, i) => <li key={i} className="small">{h.kind === 'perigo' ? '🚨' : '⚠️'} {h.title}</li>)}</ul></>)}
    </>
  );
}

/** Resumo do período no piloto automático. */
export function AutoReportModal() {
  const rep = useGame((s) => s.autoReport);
  const close = useGame((s) => s.closeAutoReport);
  const startAuto = useGame((s) => s.startAuto);
  const game = useGame((s) => s.game);
  if (!rep || !game) return null;
  const r = rep.report;
  if (r.stopped?.reason === 'evento' && game.pendingEvents.length) return null; // resolve o evento primeiro
  const stopped = r.stopped;
  return (
    <Modal title={stopped ? `⏸️ ${stopped.title}` : '🤖 Resumo do período'} onClose={close}>
      <ReportBody r={r} />
      <div className="row" style={{ gap: 8, marginTop: 12 }}>
        {rep.resume && <button className="btn primary grow" onClick={() => { startAuto(rep.resume!.target, rep.resume!.label, rep.resume!.opts, rep.resume!); }}><Play size={15} /> Seguir até {fmtDate(rep.resume.target)}</button>}
        <button className="btn grow" onClick={close}>Fechar</button>
      </div>
    </Modal>
  );
}
