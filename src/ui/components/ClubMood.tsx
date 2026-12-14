// Card "Clima do clube" na tela inicial: festa de título ou crise (sem violência).
import { useGame } from '../../store/gameStore';
import { endBoycott, moodSummary } from '../../engine/clubMood';
import { fmtDate } from '../../engine/time';
import { Card, Meter } from './ui';
import './clubmood.css';

export function ClubMoodCard() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const m = moodSummary(g);
  if (!m.fest && !m.crisis && !m.boycottUntil) return null;
  return (
    <Card title={m.fest ? 'Festa de título' : 'Clima do clube'} icon={<span>{m.fest ? '🎊' : m.crisis && m.crisis.level >= 2 ? '📣' : '🧢'}</span>}>
      <div className="cm-card">
        {m.fest && (
          <div className="cm-row fest">
            <b>🏆 {m.fest.name}</b>
            <Meter label="Euforia da torcida" value={m.fest.euphoria} tone="gold" suffix="%" />
            <span className="muted">{m.fest.major ? 'Cidade em festa: ponto facultativo, carreata e churrasco.' : 'Carreata e bandeira nas ruas.'}</span>
          </div>
        )}
        {m.crisis && (
          <div className={`cm-row crisis l${m.crisis.level}`}>
            <b>{m.crisis.honeymoon && m.crisis.level === 0 ? 'Novo técnico, nova esperança' : `${m.crisis.label}: ${m.crisis.winless} jogos sem vencer`}</b>
            <Meter label="Pressão da torcida" value={m.crisis.level * 33} tone="inverse" suffix="%" />
            <span className="muted">Técnico: {m.crisis.coach}. Vitórias acalmam o clima.</span>
          </div>
        )}
        {m.boycottUntil && (
          <div className="cm-row">
            <span>🚫 Longe do estádio até {fmtDate(m.boycottUntil)}</span>
            <button className="btn sm" onClick={() => run((s) => endBoycott(s))}>Voltar a torcer</button>
          </div>
        )}
      </div>
    </Card>
  );
}
