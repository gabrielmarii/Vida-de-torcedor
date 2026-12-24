import { useState } from 'react';
import { Tip } from '../tips';
import { Camera, Star, Trash2, Send } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { albumFacets, deletePhoto, filterAlbum, postPhoto, setCaption, toggleFav, type AlbumFilter, type AlbumPhoto } from '../../engine/album';
import { fmtDateTime } from '../../engine/time';
import { Card, Empty, Modal, Seg, Stat, usePaged } from '../components/ui';
import { useNav } from '../nav';
import { LifeAlbum } from './LifeAlbum';
import '../album.css';

const bg = (hue: number) => `linear-gradient(135deg, hsl(${hue} 55% 32%), hsl(${(hue + 50) % 360} 60% 14%))`;
const CATS: { id: AlbumFilter['cat']; label: string }[] = [
  { id: 'todas', label: 'Todas' }, { id: 'fav', label: '⭐' }, { id: 'estadio', label: 'Estádio' }, { id: 'idolo', label: 'Ídolos' }, { id: 'viagem', label: 'Viagens' }, { id: 'galera', label: 'Galera' },
];

/** Perfil › Álbum: fotos do estádio e o Álbum da vida (retrospectiva de cada temporada). */
export function Album() {
  const nav = useNav();
  const [part, setPart] = useState<'fotos' | 'vida'>(nav.params.part === 'vida' ? 'vida' : 'fotos');
  return (
    <div className="stack">
      <Seg value={part} onChange={setPart} options={[{ id: 'fotos', label: '📷 Fotos' }, { id: 'vida', label: '📔 Álbum da vida' }]} />
      {part === 'fotos' ? <Photos /> : <LifeAlbum />}
    </div>
  );
}

function Photos() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [cat, setCat] = useState<AlbumFilter['cat']>('todas');
  const [clubId, setClubId] = useState('');
  const [cityId, setCityId] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [text, setText] = useState('');
  const all = g.album ?? [];
  const list = filterAlbum(g, { cat, clubId: clubId || undefined, cityId: cityId || undefined });
  const [shown, more] = usePaged(list, 60, `${cat}|${clubId}|${cityId}`);
  const fx = albumFacets(g);
  const sel = all.find((p) => p.id === open);
  const pick = (p: AlbumPhoto) => { setOpen(p.id); setText(p.caption ?? ''); };
  return (
    <div className="stack">
      <Card title="Álbum do estádio" icon={<Camera size={20} />} aside={`${all.length} foto(s)`}>
        <Tip className="small muted" style={{ marginTop: 0 }}>Toda foto que você tira no estádio, nas viagens e com a galera fica guardada aqui. Escreva legendas, favorite e poste na Fotorcida. Com sorte, rola selfie com ídolo na saída.</Tip>
        <div className="grid g3">
          <Stat label="Fotos" value={all.length} tone="gold" />
          <Stat label="Ídolos" value={all.filter((p) => p.kind === 'idolo').length} />
          <Stat label="Favoritas" value={all.filter((p) => p.fav).length} />
        </div>
      </Card>
      <Seg value={cat} onChange={setCat} options={CATS} />
      {(fx.clubs.length > 0 || fx.cities.length > 0) && (
        <div className="album-filters">
          <select value={clubId} onChange={(e) => setClubId(e.target.value)} aria-label="Filtrar por clube"><option value="">Todos os clubes</option>{fx.clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select value={cityId} onChange={(e) => setCityId(e.target.value)} aria-label="Filtrar por cidade ou viagem"><option value="">Todas as cidades</option>{fx.cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </div>
      )}
      {list.length === 0 && <Card><Empty>{all.length ? 'Nenhuma foto com esse filtro.' : 'Sem fotos ainda. Vá a um jogo no estádio, viaje ou saia com a galera.'}</Empty></Card>}
      <div className="album-grid">
        {shown.map((p) => (
          <button key={p.id} className="album-pic" onClick={() => pick(p)} style={{ background: bg(p.hue) }}>
            <span className="album-art">{p.art}</span>
            {p.fav && <span className="album-star"><Star size={14} fill="currentColor" /></span>}
            <span className="album-cap">{p.caption || p.title}</span>
          </button>
        ))}
      </div>
      {more}
      {sel && (
        <Modal title={sel.kind === 'idolo' ? 'Selfie com ídolo' : 'Foto do álbum'} onClose={() => setOpen(null)}>
          <figure className="mem-polaroid">
            <div className="photo" style={{ background: bg(sel.hue) }}><span>{sel.art}</span></div>
            <figcaption>{sel.caption || sel.title}</figcaption>
          </figure>
          <div className="list">
            <div className="info-line"><b>{sel.title}</b></div>
            <div className="info-line">📅 {fmtDateTime(sel.t)}</div>
            {sel.place && <div className="info-line">📍 {sel.place}</div>}
            {sel.idol && <div className="info-line">🤳 {sel.idol}</div>}
          </div>
          <input className="album-input" maxLength={80} placeholder="Escreva uma legenda…" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => run((s) => setCaption(s, sel.id, text))} />
          <div className="row mt" style={{ gap: 8 }}>
            <button className="btn" onClick={() => run((s) => toggleFav(s, sel.id))}><Star size={14} /> {sel.fav ? 'Desfavoritar' : 'Favoritar'}</button>
            <button className="btn primary grow" disabled={sel.posted} onClick={() => { run((s) => setCaption(s, sel.id, text)); run((s) => postPhoto(s, sel.id)); }}><Send size={14} /> {sel.posted ? 'Já postada' : 'Postar na Fotorcida'}</button>
            <button className="btn ghost" aria-label="Apagar foto" onClick={() => { run((s) => deletePhoto(s, sel.id)); setOpen(null); }}><Trash2 size={14} /></button>
          </div>
        </Modal>
      )}
    </div>
  );
}
