import { useState } from 'react';
import { Tip } from '../tips';
import { BookHeart } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { publishPost } from '../../engine/phone';
import { fmtDate, fmtDateTime, dateParts } from '../../engine/time';
import type { MemoryCategory, StandMemory } from '../../engine/types';
import { Card, Empty, Modal, Seg, Stat } from '../components/ui';
import '../socio.css';

const CAT: Record<MemoryCategory, string> = { estadio: 'Estádio', viagem: 'Viagem', titulo: 'Título', colecao: 'Coleção', clube: 'Clube', temporada: 'Temporada', conquista: 'Conquista', redes: 'Redes', vida: 'Vida' };
const bg = (hue: number) => `linear-gradient(135deg, hsl(${hue} 55% 32%), hsl(${(hue + 50) % 360} 60% 14%))`;

/** Perfil › Memórias de Arquibancada: a trajetória do torcedor em linha do tempo. */
export function Memories() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [filter, setFilter] = useState<'todas' | MemoryCategory>('todas');
  const [open, setOpen] = useState<string | null>(null);
  const all = [...(g.memories ?? [])].sort((a, b) => b.t - a.t);
  const list = filter === 'todas' ? all : all.filter((m) => m.category === filter || (filter === 'estadio' && m.category === 'titulo'));
  const years = Array.from(new Set(list.map((m) => dateParts(m.t).y)));
  const sel = all.find((m) => m.id === open);
  const moment = sel?.momentId ? g.phone.gallery.find((x) => x.id === sel.momentId) : undefined;
  const firstT = all.length ? all[all.length - 1].t : 0;
  return (
    <div className="stack">
      <Card title="Memórias de Arquibancada" icon={<BookHeart size={20} />} aside={`${all.length} memória(s)`}>
        <Tip className="small muted" style={{ marginTop: 0 }}>Os grandes momentos da sua vida de torcedor ficam guardados aqui automaticamente: primeiro jogo, clássicos, finais, títulos, viagens, estádios novos, camisas e temporadas marcantes.</Tip>
        <div className="grid g3">
          <Stat label="Memórias" value={all.length} tone="gold" />
          <Stat label="Títulos vistos" value={all.filter((m) => m.category === 'titulo').length} />
          <Stat label="Desde" value={firstT ? dateParts(firstT).y : '—'} sub={firstT ? fmtDate(firstT) : undefined} />
        </div>
      </Card>
      <Seg value={filter} onChange={setFilter} options={[{ id: 'todas', label: 'Todas' }, { id: 'estadio', label: 'Estádio' }, { id: 'viagem', label: 'Viagens' }, { id: 'clube', label: 'Clube' }, { id: 'colecao', label: 'Coleção' }, { id: 'temporada', label: 'Temporadas' }, { id: 'vida', label: 'Vida' }]} />
      {list.length === 0 && <Card><Empty>Nenhuma memória ainda. Vá ao estádio, viaje com o time ou vire sócio para começar a sua história.</Empty></Card>}
      <div className="mem-timeline">
        {years.map((y) => (
          <div key={y} className="stack" style={{ gap: 8 }}>
            <div className="mem-year">{y}</div>
            {list.filter((m) => dateParts(m.t).y === y).map((m) => <Item key={m.id} m={m} onOpen={() => setOpen(m.id)} />)}
          </div>
        ))}
      </div>
      {sel && (
        <Modal title={sel.title} onClose={() => setOpen(null)}>
          <figure className="mem-polaroid">
            <div className="photo" style={{ background: bg(sel.hue) }}><span>{sel.art}</span></div>
            <figcaption>{sel.place || sel.title} • {fmtDate(sel.t)}</figcaption>
          </figure>
          <div className="mem-cat">{CAT[sel.category]}</div>
          <p className="small">{sel.desc}</p>
          <div className="list">
            <div className="info-line">📅 {fmtDateTime(sel.t)}</div>
            {sel.place && <div className="info-line">📍 {sel.place}</div>}
            {sel.details.map((d) => <div key={d.label} className="info-line"><span className="muted">{d.label}:</span> {d.value}</div>)}
          </div>
          {moment && !moment.posted && <button className="btn primary block mt" onClick={() => run((s) => publishPost(s, moment.id, `${sel.title} ${sel.art} #MemóriasDeArquibancada`))}>📸 Postar na Fotorcida</button>}
          {moment?.posted && <p className="tiny muted mt">Já postada na Fotorcida.</p>}
        </Modal>
      )}
    </div>
  );
}

function Item({ m, onOpen }: { m: StandMemory; onOpen: () => void }) {
  return (
    <button className="mem-item" onClick={onOpen}>
      <div className="mem-pic" style={{ background: bg(m.hue) }}>{m.art}</div>
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="mem-cat">{CAT[m.category]} • {fmtDate(m.t)}</div>
        <div className="bold small">{m.title}</div>
        <div className="tiny muted ellipsis">{m.desc}</div>
      </div>
    </button>
  );
}
