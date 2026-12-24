import { useState } from 'react';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import { BOOKS, RANKS, SHOWS, TOPIC_LABEL, allEpisodes, bookOf, buyBook, dequeue, enqueue, heard, knowledgeTotal, listenNow, peekPodcasts, rankOf, setAuto, talkLine, unlocked, type Episode, type ShowId } from '../../engine/podcasts';
import { Empty, Modal } from '../components/ui';
import { brl } from '../../engine/util';

/** App Podcasts: programas e livros fictícios (texto/cena) para ouvir em casa ou no trajeto. */
export function PodcastsApp() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const p = peekPodcasts(g);
  const [show, setShow] = useState<ShowId | 'fila'>('arquibancada');
  const [scene, setScene] = useState<Episode | null>(null);
  const eps = allEpisodes(g);
  const total = knowledgeTotal(g);
  const rank = rankOf(total);
  const talk = talkLine(g);
  const queue = p.queue.map((id) => eps.find((e) => e.id === id)).filter((e): e is Episode => !!e);
  const playing = p.playing ? eps.find((e) => e.id === p.playing!.id) : null;
  const list = eps.filter((e) => e.show === show);
  const meta = SHOWS.find((x) => x.id === show);

  const row = (e: Episode) => {
    const done = heard(g, e.id);
    const open = unlocked(g, e);
    const queued = p.queue.includes(e.id);
    return (
      <div key={e.id} className="list-item" style={{ gap: 8 }}>
        <span style={{ fontSize: 22 }}>{done ? '✅' : e.fresh ? '🆕' : meta?.emoji ?? '🎧'}</span>
        <span className="grow small">
          <b>{e.title}</b>
          <div className="tiny muted">{e.mins} min • {TOPIC_LABEL[e.topic]}{done ? ' • ouvido' : ''}</div>
        </span>
        {done && <button className="btn sm ghost" onClick={() => setScene(e)} aria-label={`Rever ${e.title}`}>Cena</button>}
        {open ? (
          <>
            <button className="btn sm" disabled={queued} onClick={() => run((s) => enqueue(s, e.id))}>{queued ? 'Na fila' : '+ Fila'}</button>
            <button className="btn sm primary" onClick={() => { if (run((s) => listenNow(s, e.id))) setScene(e); }}>{e.book ? 'Ler' : 'Ouvir'}</button>
          </>
        ) : <span className="chip tiny">🔒 compre o livro</span>}
      </div>
    );
  };

  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="list-item" style={{ gap: 8 }}>
        <span style={{ fontSize: 26 }}>🎓</span>
        <span className="grow small"><b>{rank.name}</b><div className="tiny muted">{total} episódio(s) novos ouvidos{rank.next ? ` • próximo nível com ${rank.next.min}` : ' • nível máximo'}</div></span>
      </div>
      {talk && <div className="notice good"><span>💬</span><div className="small">{talk}. Os amigos comentam no Resenha.</div></div>}
      <label className="row small" style={{ gap: 6 }}>
        <input type="checkbox" checked={p.auto} onChange={(e) => run((s) => setAuto(s, e.target.checked))} /> Ouvir sozinho no trajeto (viagem e ida ao trabalho)
      </label>
      <div className="row wrap" style={{ gap: 6 }}>
        {SHOWS.map((x) => <button key={x.id} className={`chip ${show === x.id ? 'on' : ''}`} onClick={() => setShow(x.id)}>{x.emoji} {x.name.split(' ')[0]}</button>)}
        <button className={`chip ${show === 'fila' ? 'on' : ''}`} onClick={() => setShow('fila')}>⏯️ Fila{queue.length ? ` (${queue.length})` : ''}</button>
      </div>

      {show === 'fila' ? (
        <div className="stack" style={{ gap: 6 }}>
          {playing && <div className="notice"><span>▶️</span><div className="small">Tocando: <b>{playing.title}</b> — faltam {Math.ceil(p.playing!.left)} min.</div></div>}
          {queue.length === 0 && !playing && <Empty>Fila vazia. Toque em “+ Fila” em um episódio e ele roda sozinho na próxima viagem ou ida ao trabalho.</Empty>}
          {queue.map((e) => (
            <div key={e.id} className="list-item small" style={{ gap: 8 }}>
              <span className="grow"><b>{e.title}</b><div className="tiny muted">{e.mins} min</div></span>
              <button className="btn sm ghost" onClick={() => run((s) => dequeue(s, e.id))}>Tirar</button>
            </div>
          ))}
        </div>
      ) : (
        <div className="stack" style={{ gap: 6 }}>
          {meta && <div className="small muted">{meta.desc} <span className="tiny">({meta.kind === 'livro' ? 'livros fictícios' : `com ${meta.host}`})</span></div>}
          {show === 'leitura' && (
            <div className="stack" style={{ gap: 6 }}>
              {BOOKS.map((b) => (
                <div key={b.id} className="list-item" style={{ gap: 8 }}>
                  <span style={{ fontSize: 24 }}>📕</span>
                  <span className="grow small"><b>{b.title}</b><div className="tiny muted">{b.author} • {b.blurb}</div></span>
                  {p.owned.includes(b.id) ? <span className="chip tiny">na estante</span> : <button className="btn sm primary" onClick={() => run((s) => buyBook(s, b.id))}>{brl(b.price)}</button>}
                </div>
              ))}
            </div>
          )}
          {list.length === 0 && <Empty>Nada novo por enquanto. Jogue mais uma rodada.</Empty>}
          {list.map(row)}
        </div>
      )}
      <Tip className="tiny dim">Programas, apresentadores e livros fictícios. Níveis: {RANKS.map((r) => r.name).join(' › ')}.</Tip>
      {scene && (
        <Modal title={`${scene.book ? '📚' : '🎧'} ${scene.title}`} onClose={() => setScene(null)}>
          <div className="stack" style={{ gap: 8 }}>
            <div className="tiny muted">{bookOf(scene.book)?.author ?? SHOWS.find((x) => x.id === scene.show)?.host} • {scene.mins} min</div>
            {scene.lines.map((l, i) => <p key={i} className="small" style={{ margin: 0 }}>{l}</p>)}
            <button className="btn primary" onClick={() => setScene(null)}>Fechar</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
