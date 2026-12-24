import { Flame, Newspaper } from 'lucide-react';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { Bar, Card, Crest, Empty } from '../components/ui';
import { fmtWeekdayDate, fmtTime, fmtDate } from '../../engine/time';
import { STAGE_LABEL, classicTension, derbyInfo, nextMyClassic, stageDone, type Stage } from '../../engine/classicWeek';
import { GOALS, marketView, setSeasonGoal, type GoalId, type RumorStage } from '../../engine/market';
import '../mercado.css';

const STAGES: Stage[] = ['clima', 'escritorio', 'vespera'];
const STAGE_TXT: Record<RumorStage, string> = { boato: '🗞️ Boato', negociando: '🤝 Negociando', confirmado: '✍️ Confirmado', caiu: '💔 Caiu' };

/** Semana do clássico: nome e história do derby, tensão e etapas da semana. */
export function ClassicCard() {
  const g = useGame((s) => s.game)!;
  const f = nextMyClassic(g);
  if (!f) return null;
  const my = g.character.clubId;
  const oppId = f.home === my ? f.away : f.home;
  const info = derbyInfo(my, oppId);
  const t = classicTension(g, f);
  const days = Math.max(0, Math.ceil((f.kickoff - g.now) / 86_400_000));
  return (
    <Card title={`${info.name} ${t.emoji}`} icon={<Flame size={20} />} aside={days <= 0 ? 'Hoje' : `em ${days} ${days === 1 ? 'dia' : 'dias'}`}>
      <div className="mk-row">
        <Crest clubId={my} size={30} /><b>x</b><Crest clubId={oppId} size={30} />
        <div className="grow tiny muted">{fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)} • {f.home === my ? 'em casa' : 'fora'}</div>
      </div>
      <p className="small">{info.blurb}</p>
      <div className="mk-tension"><span className="tiny">Tensão: <b>{t.label}</b> ({t.value})</span><Bar value={t.value} tone={t.value < 45 ? 'good' : t.value < 70 ? 'warn' : 'bad'} /></div>
      {t.why.length > 0 && <div className="tiny muted">Pesa: {t.why.join(' • ')}</div>}
      <div className="mk-stages">
        {STAGES.map((st) => <span key={st} className={`chip tiny ${stageDone(g, st, f) ? 'good' : ''}`}>{stageDone(g, st, f) ? '✓' : '○'} {STAGE_LABEL[st]}</span>)}
      </div>
    </Card>
  );
}

/** Janela de transferências, boatos, torcida e palpite de meta. */
export function MarketCard() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const { m, w, open, past } = marketView(g);
  const club = clubById(g.character.clubId);
  const yr = g.league.season;
  const goal = m.goal && m.goal.year === yr ? m.goal : undefined;
  return (
    <Card title="Temporada e mercado" icon={<Newspaper size={20} />} aside={w.label + (w.daysLeft > 0 && w.open ? ` • ${w.daysLeft}d` : '')}>
      {w.pre && <div className="mk-pre">🏋️ Pré-temporada do {club.short}: o elenco se prepara e a torcida sonha.</div>}
      <div className="tiny muted">Expectativa da torcida</div>
      <Bar value={m.mood} tone={m.mood >= 60 ? 'good' : m.mood >= 40 ? 'warn' : 'bad'} />
      <div className="mk-goal">
        <div className="bold small">🎯 Seu palpite para {yr}</div>
        {goal ? (
          <div className="small">{GOALS[goal.pick].emoji} {GOALS[goal.pick].label} <span className="tiny muted">({GOALS[goal.pick].hint})</span></div>
        ) : (
          <div className="mk-goals">
            {(Object.keys(GOALS) as GoalId[]).map((id) => (
              <button key={id} className="btn sm" title={GOALS[id].hint} onClick={() => run((s) => setSeasonGoal(s, id))}>{GOALS[id].emoji} {GOALS[id].label}</button>
            ))}
          </div>
        )}
      </div>
      <div className="bold small mt">🗞️ Boatos do clube</div>
      {open.length === 0 && <Empty>{w.open ? 'Nenhum boato por enquanto. Eles aparecem durante a janela.' : 'Janela fechada: boatos voltam em dezembro e julho.'}</Empty>}
      {open.map((r) => (
        <div key={r.id} className="list-item" style={{ alignItems: 'flex-start' }}>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="bold small">{r.name} <span className="tiny muted">{r.pos} • {r.age} anos • {clubById(r.from).short}</span></div>
            <div className="tiny muted">{STAGE_TXT[r.stage]} • {r.source} • overall {r.overall}</div>
            <Bar value={r.conf} tone={r.conf >= 60 ? 'good' : 'warn'} thin />
            <div className="tiny muted">{r.stance === 'animado' ? '🤩 Você está animado' : r.stance === 'cetico' ? '🤨 Você está cético' : 'Responda no Resenha para tomar partido'}</div>
          </div>
        </div>
      ))}
      {past.length > 0 && <div className="mk-past">
        {past.map((r) => <div key={r.id} className="tiny">{STAGE_TXT[r.stage]}: {r.name} ({r.pos}) {r.closed ? `• ${fmtDate(r.closed)}` : ''}</div>)}
      </div>}
      {m.log.length > 0 && <div className="tiny dim mt">{m.log[0].emoji} {m.log[0].text}</div>}
      <Tip className="tiny dim">Você só acompanha: o clube contrata sozinho e a torcida reage. Boatos podem ou não virar contratação.</Tip>
    </Card>
  );
}
