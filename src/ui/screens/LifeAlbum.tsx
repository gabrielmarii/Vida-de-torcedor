import { useMemo, useState } from 'react';
import { Tip } from '../tips';
import { BookHeart, ChevronLeft, ChevronRight, Send, Share2 } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { postYearbook, setBookNote, yearbooksView, type BookGame, type Yearbook } from '../../engine/yearbook';
import { clubById } from '../../data/clubs';
import { fmtDate } from '../../engine/time';
import { brlCompact } from '../../engine/util';
import { Card, Empty, Modal, Stat } from '../components/ui';
import { shareCanvas } from '../statsCardImage';
import { drawYearbook } from '../yearbookImage';

const cover = (clubId: string) => ({ background: `linear-gradient(150deg, ${clubById(clubId).colors[0]}, #14090c 75%)` });

/** Perfil › Álbum › Álbum da vida: um livro por temporada, para folhear e compartilhar. */
export function LifeAlbum() {
  const g = useGame((s) => s.game)!;
  const books = useMemo(() => yearbooksView(g), [g]);
  const [year, setYear] = useState<number | null>(null);
  const open = books.find((b) => b.year === year);
  return (
    <>
      <Card title="Álbum da vida" icon={<BookHeart size={20} />} aside={`${books.length} temporada(s)`}>
        <Tip className="small muted" style={{ margin: 0 }}>Cada temporada vira um álbum: jogos, pessoas, estradas e decisões. Fecha sozinho no fim do ano e fica guardado para sempre.</Tip>
      </Card>
      <div className="book-shelf">
        {books.map((b) => (
          <button key={b.year} className="book" style={cover(b.clubId)} onClick={() => setYear(b.year)} aria-label={`Abrir o álbum de ${b.year}`}>
            <b className="book-year">{b.year}</b>
            <span className="small">{b.headline}</span>
            <span className="tiny book-tag">{b.closed ? (b.titles.length ? `🏆 ${b.titles.length}` : `${b.pos}º lugar`) : 'Em andamento'}</span>
          </button>
        ))}
      </div>
      {open && <Book key={open.year} b={open} onClose={() => setYear(null)} />}
    </>
  );
}

const Game = ({ g, label }: { g: BookGame; label: string }) => (
  <div className={`saga-ch ${g.result === 'V' ? 'bom' : 'ruim'}`}>
    <div className="tiny muted">{label}</div>
    <b>{g.label}: {g.score}</b>
    <div className="tiny muted">{fmtDate(g.t)} • {g.place}{g.stadium ? ' • você estava lá' : ''}</div>
  </div>
);

function Book({ b, onClose }: { b: Yearbook; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [page, setPage] = useState(0);
  const [note, setNote] = useState(b.note ?? '');
  const [msg, setMsg] = useState('');
  const owner = `${g.character.firstName} ${g.character.lastName}`.trim();
  const pages = [
    {
      name: 'Capa', el: (
        <div className="book-cover" style={cover(b.clubId)}>
          <div className="small">{owner} • {clubById(b.clubId).name}</div>
          <div className="book-big">{b.year}</div>
          <b>{b.headline}</b>
          {b.note && <i className="small">"{b.note}"</i>}
        </div>
      ),
    },
    {
      name: 'Em campo', el: (
        <>
          <div className="grid g3">
            <Stat label="Jogos vistos" value={b.games.seen} tone="gold" />
            <Stat label="No estádio" value={b.games.stadium} />
            <Stat label="V / E / D" value={`${b.games.v}/${b.games.e}/${b.games.d}`} />
          </div>
          {b.closed && <p className="small">{b.titles.length ? `🏆 ${b.titles.join(', ')}. ` : ''}{b.pos}º lugar na Série {b.division}, com {b.pts} pontos.</p>}
          <div className="saga-timeline mt">
            {b.best && <Game g={b.best} label="Jogo do ano" />}
            {b.worst && <Game g={b.worst} label="O que doeu" />}
            {b.plot && <div className="saga-ch"><div className="tiny muted">Enredo</div><b>{b.plot.emoji} {b.plot.name}</b><div className="small">{b.plot.outcome}</div></div>}
            {!b.best && !b.worst && <Empty>Ainda sem vitórias ou derrotas vistas nesta temporada.</Empty>}
          </div>
        </>
      ),
    },
    {
      name: 'Pessoas', el: (
        <>
          {b.people.map((p) => <div key={p.id} className="saga-due"><span aria-hidden>{p.emoji}</span><div><b>{p.name}</b><div className="tiny muted">{[p.games && `${p.games} jogo(s) no estádio`, p.trips && `${p.trips} viagem(ns)`].filter(Boolean).join(' • ')}</div></div></div>)}
          {b.choices.length > 0 && <div className="label upper mt">Decisões que marcaram</div>}
          {b.choices.map((c, i) => <div key={i} className="saga-due"><span aria-hidden>{c.emoji}</span><div className="small">{c.text}<div className="tiny muted">{c.who} • {fmtDate(c.t)}</div></div></div>)}
          {!b.people.length && !b.choices.length && <Empty>Leve alguém ao estádio ou viva uma história em Enredo › Personagens.</Empty>}
        </>
      ),
    },
    {
      name: 'Estrada e fotos', el: (
        <>
          <div className="grid g3">
            <Stat label="Viagens" value={b.trips} />
            <Stat label="Quilômetros" value={b.km.toLocaleString('pt-BR')} />
            <Stat label="Com futebol" value={brlCompact(b.spent)} />
          </div>
          {b.stadiums.length > 0 && <p className="small">🏟️ {b.stadiums.join(', ')}</p>}
          {b.photos.length > 0 && <div className="album-grid mt">{b.photos.map((p, i) => <div key={i} className="album-pic" style={{ background: `linear-gradient(135deg, hsl(${p.hue} 55% 32%), hsl(${(p.hue + 50) % 360} 60% 14%))` }}><span className="album-art">{p.art}</span><span className="album-cap">{p.title}</span></div>)}</div>}
          {!b.trips && !b.photos.length && <Empty>A estrada deste ano ainda está em branco.</Empty>}
        </>
      ),
    },
    {
      name: 'Momentos', el: b.moments.length
        ? <div className="saga-timeline">{b.moments.map((m, i) => <div key={i} className="saga-ch"><div className="row between"><b>{m.art} {m.title}</b><span className="tiny muted">{fmtDate(m.t)}</span></div><div className="small">{m.desc}</div></div>)}</div>
        : <Empty>Os momentos marcantes do ano aparecem aqui.</Empty>,
    },
  ];
  const cur = pages[page];
  const share = async () => {
    try { setMsg((await shareCanvas(drawYearbook(b, owner), `Meu ${b.year}`, `album-da-vida-${b.year}.png`)) === 'baixado' ? 'Imagem salva.' : 'Compartilhado.'); } catch { setMsg('Não deu para gerar a imagem agora.'); }
  };
  return (
    <Modal title={`Álbum de ${b.year}`} onClose={onClose}>
      <div className="row between book-nav">
        <button className="btn sm" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Página anterior"><ChevronLeft size={16} /></button>
        <div className="small bold">{cur.name} <span className="muted">{page + 1}/{pages.length}</span></div>
        <button className="btn sm" disabled={page === pages.length - 1} onClick={() => setPage(page + 1)} aria-label="Próxima página"><ChevronRight size={16} /></button>
      </div>
      <div className="book-page">{cur.el}</div>
      {b.closed && page === 0 && (
        <div className="row mt" style={{ gap: 6 }}>
          <input className="album-input grow" style={{ margin: 0 }} maxLength={140} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Escreva uma dedicatória" aria-label="Dedicatória" />
          <button className="btn sm" onClick={() => run((s) => setBookNote(s, b.year, note))}>Salvar</button>
        </div>
      )}
      <div className="row wrap mt">
        <button className="btn primary" onClick={share}><Share2 size={16} /> Compartilhar imagem</button>
        {b.closed && <button className="btn" disabled={b.posted} onClick={() => run((s) => postYearbook(s, b.year))}><Send size={16} /> {b.posted ? 'Na Fotorcida' : 'Postar na Fotorcida'}</button>}
      </div>
      {msg && <div className="small muted mt" role="status">{msg}</div>}
    </Modal>
  );
}
