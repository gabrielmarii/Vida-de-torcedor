// Perfil › Lenda › Legado: o que fazer depois da final. Marcos de longo prazo, plano do ano e
// desafios para superar o ancestral (Jogo Novo+).
import { useState } from 'react';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import { ANCESTOR_MONEY, TIER_NAMES, ancestorViews, claimAllTiers, claimAncestor, claimTier, claimYear, currentYear, ensureLegado, legadoOpen, trackViews } from '../../engine/legado';
import { Bar, Card, Tabs } from '../components/ui';
import { brl } from '../../engine/util';
import './coreo.css';
import './goals.css';

type Tab = 'marcos' | 'ano' | 'familia';
const fmt = (n: number, unit: string) => (unit === 'R$' ? brl(n) : n.toLocaleString('pt-BR'));

export function LegadoCard() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [tab, setTab] = useState<Tab>('marcos');
  if (!legadoOpen(g)) return null;
  ensureLegado(g);
  const tracks = trackViews(g);
  const year = currentYear(g);
  const anc = ancestorViews(g);
  const pending = tracks.reduce((n, v) => n + v.claimable.length, 0) + anc.filter((a) => a.done && !a.claimed).length;
  return (
    <Card title="Legado" icon={<span aria-hidden>🧬</span>} aside={pending ? `${pending} para resgatar` : year ? `${year.years} ano(s) de lenda` : undefined}>
      <Tip className="tiny muted" style={{ marginTop: 0 }}>Depois da final o jogo continua: marcos de longo prazo medidos desde que você virou lenda, um plano novo a cada ano{anc.length ? ' e desafios para superar quem veio antes de você' : ''}.</Tip>
      <Tabs<Tab> tabs={[{ id: 'marcos', label: '🏅 Marcos' }, { id: 'ano', label: '🌟 Ano' }, ...(anc.length ? [{ id: 'familia' as Tab, label: '🧬 Família' }] : [])]} value={tab} onChange={setTab} />
      {tab === 'marcos' && (
        <div className="goal-list" style={{ marginTop: 8 }}>
          {tracks.map((v) => (
            <div key={v.t.id} className="goal">
              <div className="goal-ico" aria-hidden>{v.t.emoji}</div>
              <div className="goal-body">
                <div className="row between"><b className="small">{v.t.name}</b><span className="tiny gold">{v.tier ? TIER_NAMES[v.tier - 1] : '—'}</span></div>
                <div className="tiny muted">{fmt(v.value, v.t.unit)} {v.t.unit === 'R$' ? '' : v.t.unit} desde a final{v.next ? ` • próximo: ${fmt(v.next, v.t.unit)}` : ' • completo'}</div>
                {v.next && <Bar value={v.value} max={v.next} tone="gold" thin />}
                <div className="legado-tier">
                  {v.claimable.map((i) => <button key={i} className="btn sm primary" onClick={() => run((s) => claimTier(s, v.t.id, i))}>Resgatar {TIER_NAMES[i]} ({brl(v.t.money[i])})</button>)}
                </div>
              </div>
            </div>
          ))}
          {pending > 1 && <button className="btn sm primary" onClick={() => run((s) => claimAllTiers(s))}>Resgatar todos</button>}
        </div>
      )}
      {tab === 'ano' && year && (
        <div className="stack" style={{ marginTop: 8, gap: 8 }}>
          <div className="small"><b>Plano de {year.y}</b> — 3 desafios, prêmio {brl(year.reward.money)} + {year.reward.xp} XP{year.paid ? ' (resgatado ✓)' : ''}</div>
          {year.views.map((v) => (
            <div key={v.c.id} className={`goal ${v.done ? 'done' : ''}`}>
              <div className="goal-ico" aria-hidden>{v.done ? '✅' : v.c.emoji}</div>
              <div className="goal-body"><b className="small">{v.c.text}</b><div className="tiny muted">{fmt(Math.min(v.value, v.c.target), v.c.key === 'worth' ? 'R$' : '')} / {fmt(v.c.target, v.c.key === 'worth' ? 'R$' : '')}</div>{!v.done && <Bar value={v.value} max={v.c.target} tone="gold" thin />}</div>
            </div>
          ))}
          <button className="btn primary" disabled={year.paid || !year.views.every((v) => v.done)} onClick={() => run((s) => claimYear(s))}>{year.paid ? 'Ano de Lenda resgatado' : 'Resgatar Ano de Lenda'}</button>
          <Tip className="tiny muted" style={{ margin: 0 }}>O plano muda todo dia 1º de janeiro. Se terminar completo, o prêmio cai sozinho na virada.</Tip>
        </div>
      )}
      {tab === 'familia' && (
        <div className="stack" style={{ marginTop: 8, gap: 8 }}>
          {anc.map((a) => (
            <div key={a.id} className={`goal ${a.done ? 'done' : ''}`}>
              <div className="goal-ico" aria-hidden>{a.emoji}</div>
              <div className="goal-body">
                <b className="small">{a.text}</b>
                <div className="tiny muted">{Math.min(a.value, a.target)} / {a.target} • 🎁 {brl(ANCESTOR_MONEY)}</div>
                {a.claimed ? <span className="goal-ok">✓ resgatado</span> : a.done ? <button className="btn sm primary" onClick={() => run((s) => claimAncestor(s, a.id))}>Resgatar</button> : <Bar value={a.value} max={a.target} tone="gold" thin />}
              </div>
            </div>
          ))}
          {g.legado?.perks.length ? <div className="tiny muted">Heranças escolhidas: {g.legado.perks.join(', ')}.</div> : null}
        </div>
      )}
    </Card>
  );
}
