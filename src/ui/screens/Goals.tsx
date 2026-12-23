// Metas de longo prazo (Perfil › Metas) e modos de dificuldade.
import { useState } from 'react';
import { Pin, PinOff, Target } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { Bar, Card, Modal, usePaged } from '../components/ui';
import { DIFFICULTIES, DIFFICULTY_ORDER, difficultyOf, setDifficulty, type DifficultyId } from '../../engine/difficulty';
import { GOAL_GROUPS, allGoals, claimAllGoals, claimGoal, nearestGoals, togglePin, ensureGoals, type GoalGroup, type GoalView } from '../../engine/goals';
import { brl } from '../../engine/util';
import { MomentsCard } from '../components/PlayMoments';
import './goals.css';

export function DifficultyPicker({ value, onChange }: { value: DifficultyId; onChange: (d: DifficultyId) => void }) {
  return (
    <div className="grid g3 collapse diff-grid" role="radiogroup" aria-label="Modo de dificuldade">
      {DIFFICULTY_ORDER.map((id) => {
        const d = DIFFICULTIES[id];
        return (
          <button key={id} role="radio" aria-checked={value === id} className={`option-card diff diff-${id} ${value === id ? 'on' : ''}`} onClick={() => onChange(id)}>
            <div className="bold">{d.emoji} {d.label}</div>
            <div className="small muted">{d.desc}</div>
            <ul className="diff-list">{d.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
          </button>
        );
      })}
    </div>
  );
}

/** Em Perfil › Jogo: trocar o modo durante o jogo. */
export function DifficultyCard() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const cur = g.difficulty ?? 'realista';
  const [pick, setPick] = useState<DifficultyId | null>(null);
  const d = difficultyOf(g);
  return (
    <Card title="Modo de jogo" icon={<Target size={20} />} aside={`${d.emoji} ${d.label}`}>
      <p className="small muted" style={{ marginTop: 0 }}>Muda salário, contas e o ritmo da fome, sono e cansaço. Dá para trocar quando quiser: o que já foi pago ou recebido não muda.</p>
      <DifficultyPicker value={cur} onChange={(id) => id !== cur && setPick(id)} />
      {pick && (
        <Modal title={`Trocar para ${DIFFICULTIES[pick].label}?`} onClose={() => setPick(null)}>
          <p className="small">{DIFFICULTIES[pick].desc}</p>
          <ul className="diff-list">{DIFFICULTIES[pick].bullets.map((b) => <li key={b}>{b}</li>)}</ul>
          <div className="row"><button className="btn primary" onClick={() => { run((s) => setDifficulty(s, pick)); setPick(null); }}>Trocar agora</button><button className="btn" onClick={() => setPick(null)}>Cancelar</button></div>
        </Modal>
      )}
    </Card>
  );
}

const fmt = (v: GoalView, n: number) => (v.def.unit === 'brl' ? brl(n) : String(n));

export function GoalRow({ v, compact }: { v: GoalView; compact?: boolean }) {
  const run = useGame((s) => s.run);
  return (
    <div className={`goal ${v.done ? 'done' : ''} ${v.claimed ? 'claimed' : ''}`}>
      <div className="goal-ico" aria-hidden>{v.def.emoji}</div>
      <div className="goal-body">
        <div className="row between" style={{ gap: 6 }}>
          <b className="small">{v.def.name}</b>
          <span className="tiny gold">🎁 {brl(v.reward)} + {v.xp} XP</span>
        </div>
        {!compact && <div className="tiny muted">{v.def.desc}</div>}
        <Bar value={v.value} max={v.def.target} tone={v.done ? 'good' : 'gold'} thin />
        <div className="row between tiny muted">
          <span>{fmt(v, v.value)} / {fmt(v, v.def.target)} ({v.pct}%)</span>
          {!compact && !v.claimed && (
            <span className="row" style={{ gap: 6 }}>
              <button className="icon-btn" aria-label={v.pinned ? 'Desafixar meta' : 'Fixar meta'} title={v.pinned ? 'Desafixar' : 'Fixar no topo'} onClick={() => run((s) => togglePin(s, v.def.id))}>{v.pinned ? <PinOff size={14} /> : <Pin size={14} />}</button>
              {v.done && <button className="btn sm primary" onClick={() => run((s) => claimGoal(s, v.def.id))}>Resgatar</button>}
            </span>
          )}
          {v.claimed && <span className="goal-ok">✓ resgatada</span>}
        </div>
      </div>
    </div>
  );
}

export function GoalsScreen() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [grp, setGrp] = useState<GoalGroup | 'todas'>('todas');
  ensureGoals(g);
  const all = allGoals(g);
  const ready = all.filter((v) => v.done && !v.claimed);
  const claimed = all.filter((v) => v.claimed).length;
  const list = all
    .filter((v) => grp === 'todas' || v.def.group === grp)
    .sort((a, b) => Number(a.claimed) - Number(b.claimed) || Number(b.pinned) - Number(a.pinned) || Number(b.done) - Number(a.done) || b.pct - a.pct);
  const [shown, more] = usePaged(list, 10, grp);
  return (
    <div className="stack">
      <Card title="Metas de longo prazo" icon={<Target size={20} />} aside={`${claimed}/${all.length} resgatadas`}>
        <p className="small muted" style={{ marginTop: 0 }}>Projetos que levam semanas ou temporadas. O progresso conta o que você já fez no jogo. Prêmios no modo {difficultyOf(g).label}.</p>
        {ready.length > 0 && (
          <div className="row wrap" style={{ gap: 8 }}>
            <span className="small">🎉 {ready.length} meta(s) cumprida(s): {brl(ready.reduce((a, v) => a + v.reward, 0))} para resgatar.</span>
            <button className="btn sm primary" onClick={() => run((s) => claimAllGoals(s))}>Resgatar todas</button>
          </div>
        )}
        <div className="row wrap goal-tabs" style={{ gap: 6, marginTop: 8 }}>
          <button className={`chip ${grp === 'todas' ? 'on' : ''}`} onClick={() => setGrp('todas')}>Todas</button>
          {GOAL_GROUPS.map((x) => <button key={x.id} className={`chip ${grp === x.id ? 'on' : ''}`} onClick={() => setGrp(x.id)}>{x.emoji} {x.label}</button>)}
        </div>
      </Card>
      {(grp === 'aovivo' || grp === 'todas') && <MomentsCard />}
      <div className="goal-list">{shown.map((v) => <GoalRow key={v.def.id} v={v} />)}</div>
      {more}
    </div>
  );
}

/** Cartão do Início: as metas mais perto de acabar. */
export function GoalsHomeCard({ onOpen }: { onOpen: () => void }) {
  const g = useGame((s) => s.game)!;
  const near = nearestGoals(g, 3);
  const ready = allGoals(g).filter((v) => v.done && !v.claimed).length;
  return (
    <Card title="Metas" icon={<Target size={20} />} aside={ready ? `🎁 ${ready} para resgatar` : undefined}>
      <div className="stack" style={{ gap: 8 }}>{near.map((v) => <GoalRow key={v.def.id} v={v} compact />)}</div>
      <button className="btn sm" style={{ marginTop: 8 }} onClick={onOpen}>Ver todas as metas</button>
    </Card>
  );
}
