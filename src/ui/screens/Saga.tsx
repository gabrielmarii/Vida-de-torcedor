import { useState } from 'react';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import { DUE_LABEL, PLOTS, RARE_COUNT, sagaView } from '../../engine/saga';
import { shortName } from '../../engine/people';
import { fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { Bar, Card, Empty, Seg, Stat } from '../components/ui';
import { PeopleStories } from '../components/PersonStory';
import { useNav } from '../nav';
import '../saga.css';

type Sub = 'temporada' | 'pessoas' | 'promessas' | 'raros' | 'anos';

/** Perfil › Vida › Enredo: a história da temporada, promessas pendentes, surpresas raras e anos passados. */
export function SagaScreen() {
  const g = useGame((s) => s.game)!;
  const nav = useNav();
  const [sub, setSub] = useState<Sub>(nav.params.part === 'pessoas' ? 'pessoas' : 'temporada');
  const { g: sg, pend, season } = sagaView(g);
  const plot = season ? PLOTS[season.plot] : null;
  return (
    <div className="stack">
      <div className="saga-hero">
        <div className="saga-emoji" aria-hidden>{plot?.emoji ?? '📖'}</div>
        <div>
          <div className="label upper">Temporada {season?.year ?? g.league.season}</div>
          <div className="saga-title">{plot?.name ?? 'O enredo começa no próximo dia'}</div>
          <div className="tiny muted">{plot?.blurb}</div>
        </div>
      </div>
      <div className="grid g3">
        <Stat label="Palavras cumpridas" value={sg.stats.kept} tone="good" />
        <Stat label="Furadas / perdidas" value={sg.stats.broken} tone={sg.stats.broken ? 'bad' : ''} />
        <Stat label="Surpresas raras" value={`${Math.min(sg.stats.rare, 99)}/${RARE_COUNT}+`} />
      </div>
      <Seg value={sub} onChange={setSub} options={[{ id: 'temporada', label: 'Capítulos' }, { id: 'pessoas', label: 'Personagens' }, { id: 'promessas', label: `Promessas${pend.length ? ` (${pend.length})` : ''}` }, { id: 'raros', label: 'Raros' }, { id: 'anos', label: 'Anos' }]} />
      {sub === 'temporada' && (
        <Card title="Capítulos da temporada" icon="📚">
          {season ? (
            <>
              <Bar value={season.chapters.length} max={5} tone="gold" />
              <div className="tiny muted mt">{season.chapters.length}/5 capítulos. Seu fervor: {season.fervor}</div>
              {season.hero && <div className="tiny mt">🌟 {season.hero.name} (camisa {season.hero.number}) está no elenco.</div>}
              <div className="saga-timeline mt">
                {[...season.chapters].reverse().map((c) => (
                  <div key={c.n} className={`saga-ch ${c.mood}`}>
                    <div className="row between"><b>{c.emoji} {c.n}. {c.title}</b><span className="tiny muted">{fmtDate(c.t)}</span></div>
                    <div className="small">{c.text}</div>
                    {c.choice && <div className="tiny muted">Você: {c.choice}</div>}
                  </div>
                ))}
                {!season.done && season.chapters.length < 4 && <div className="saga-ch next"><b>⏳ Próximo capítulo</b><div className="tiny muted">Chega conforme a temporada avança.</div></div>}
              </div>
            </>
          ) : <Empty>O primeiro capítulo aparece no próximo dia.</Empty>}
        </Card>
      )}
      {sub === 'pessoas' && <PeopleStories g={g} />}
      {sub === 'promessas' && (
        <Card title="O que ainda vai voltar" icon="🧭">
          {pend.length ? pend.map((d) => {
            const p = g.people.find((x) => x.id === d.personId);
            return (
              <div key={d.id} className="saga-due">
                <span aria-hidden>{DUE_LABEL[d.kind].emoji}</span>
                <div>
                  <b>{DUE_LABEL[d.kind].label}{p ? `: ${shortName(p)}` : ''}</b>
                  <div className="tiny muted">{d.amount ? `${brl(d.amount)} · ` : ''}previsto para {fmtDate(d.at)}</div>
                </div>
              </div>
            );
          }) : <Empty>Nada pendente. Suas escolhas de hoje podem voltar semanas depois.</Empty>}
          {sg.log.length > 0 && <><div className="label upper mt">Histórico</div>{sg.log.slice(0, 8).map((l, i) => <div key={i} className="tiny">{l.emoji} {fmtDate(l.t)}: {l.text}</div>)}</>}
        </Card>
      )}
      {sub === 'raros' && (
        <Card title="Surpresas raras" icon="✨">
          <Tip as="div" className="tiny muted">Acontecem de vez em quando (ex-jogador no bar, ingresso sorteado, autógrafo no aeroporto). Nunca se repetem em menos de 4 meses.</Tip>
          {sg.rareLog.length ? sg.rareLog.map((l, i) => <div key={i} className="saga-due"><span aria-hidden>{l.emoji}</span><div><b>{l.text}</b><div className="tiny muted">{fmtDate(l.t)}</div></div></div>) : <Empty>Nenhuma ainda. Continue vivendo.</Empty>}
        </Card>
      )}
      {sub === 'anos' && (
        <Card title="Temporadas anteriores" icon="🗂️">
          {sg.past.length ? sg.past.map((a) => <div key={a.year} className="saga-due"><span aria-hidden>{PLOTS[a.plot].emoji}</span><div><b>{a.year}: {a.title}</b><div className="tiny">{a.outcome}</div></div></div>) : <Empty>Ainda sem temporadas encerradas.</Empty>}
        </Card>
      )}
    </div>
  );
}
