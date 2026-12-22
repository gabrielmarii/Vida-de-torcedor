import { arcsView, marksOf, type Arc } from '../../engine/arcs';
import { ARC_KIND_LABEL, scriptById, type ArcKind } from '../../data/arcs';
import { fmtDate } from '../../engine/time';
import type { GameState } from '../../engine/types';
import { Bar, Card } from './ui';
import '../saga.css';

function ArcCard({ a, g }: { a: Arc; g: GameState }) {
  const sc = scriptById(a.script);
  if (!sc) return null;
  const p = g.people.find((x) => x.id === a.personId);
  return (
    <Card title={sc.name} icon={sc.emoji} aside={a.who}>
      <div className="tiny muted">{ARC_KIND_LABEL[a.kind].label} com {p?.name ?? a.who}. {sc.blurb}</div>
      <div className="mt"><Bar value={a.steps.length} max={sc.beats.length} tone="gold" /></div>
      <div className="saga-timeline mt">
        {a.steps.map((x) => (
          <div key={x.beat} className={`saga-ch ${x.tone}`}>
            <div className="row between"><b>{x.emoji} {x.title}</b><span className="tiny muted">{fmtDate(x.t)}</span></div>
            <div className="small">{x.mark}</div>
          </div>
        ))}
        {a.end
          ? <div className={`saga-ch ${a.end.tone}`}><b>{a.end.emoji} {a.end.title}</b><div className="small">{a.end.text}</div></div>
          : <div className="saga-ch next"><b>⏳ Capítulo {a.steps.length + 1} de {sc.beats.length}</b><div className="tiny muted">A vida segue. {a.who} vai aparecer quando chegar a hora.</div></div>}
      </div>
    </Card>
  );
}

/** Enredo › Personagens: histórias em andamento, vividas e as que ainda não começaram. */
export function PeopleStories({ g }: { g: GameState }) {
  const v = arcsView(g);
  const idle = (['amigo', 'amor', 'rival'] as ArcKind[]).filter((k) => !v.active.some((a) => a.kind === k));
  return (
    <>
      <div className="saga-echo small">
        <span aria-hidden>🕰️</span>
        <div>{v.waiting > 0 ? `${v.waiting} ${v.waiting > 1 ? 'decisões suas ainda vão' : 'decisão sua ainda vai'} voltar. Pode levar meses ou anos.` : 'Suas escolhas com as pessoas podem voltar meses ou anos depois.'}{v.echoed > 0 ? ` Já ${v.echoed > 1 ? `voltaram ${v.echoed}` : 'voltou 1'}.` : ''}</div>
      </div>
      {v.active.map((a) => <ArcCard key={a.id} a={a} g={g} />)}
      {idle.length > 0 && (
        <Card title="Por vir" icon="🌱">
          {idle.map((k) => <div key={k} className="saga-due"><span aria-hidden>{ARC_KIND_LABEL[k].emoji}</span><div><b>{ARC_KIND_LABEL[k].label}</b><div className="tiny muted">{ARC_KIND_LABEL[k].wait}</div></div></div>)}
        </Card>
      )}
      {v.ended.length > 0 && <div className="label upper mt">Histórias vividas</div>}
      {v.ended.map((a) => <ArcCard key={a.id} a={a} g={g} />)}
    </>
  );
}

/** Ficha da pessoa: o que vocês já viveram, na ordem do tempo. */
export function PersonTimeline({ g, id }: { g: GameState; id: string }) {
  const marks = marksOf(g, id);
  if (!marks.length) return null;
  return (
    <details className="mt" open={marks.length <= 4}>
      <summary className="small bold">História de vocês ({marks.length})</summary>
      <div className="mt">
        {marks.slice(0, 12).map((m, i) => <div key={i} className="saga-due"><span aria-hidden>{m.emoji}</span><div className="small">{m.text}<div className="tiny muted">{fmtDate(m.t)}{m.tone === 'ruim' ? ' • ficou marcado' : ''}</div></div></div>)}
      </div>
    </details>
  );
}
