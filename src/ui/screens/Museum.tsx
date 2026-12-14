import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { nostalgiaOf, relive, postTbt } from '../../engine/nostalgia';
import { buildMuseum, type Exhibit, type Room } from '../../engine/museum';
import { Crest, Empty, Modal } from '../components/ui';
import { Trophy } from '../components/Trophy';
import { TicketStub } from '../components/TicketStub';
import '../museum.css';

const EMPTY_HINT: Record<string, string> = {
  trofeus: 'O primeiro título do jogo entra aqui sozinho.',
  jogos: 'Ainda sem finais ganhas. Conquiste um título.',
  marcos: 'Trabalhe, estude, case, tenha filhos, compre casa e carro.',
  viagens: 'Viaje e conheça estádios novos.',
  ingressos: 'Os ingressos de lembrança aparecem depois dos jogos.',
  colecao: 'Compre camisas, cachecóis e bolas na loja.',
  memorias: 'Vá ao estádio ou viaje para criar memórias.',
  medalhas: 'Conquistas desbloqueadas viram medalhas.',
};

/** Perfil › Museu (e Meu time › Títulos › Museu): as conquistas e lembranças do torcedor em salas. */
export function Museum() {
  const g = useGame((s) => s.game)!;
  const r = buildMuseum(g);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [open, setOpen] = useState<Exhibit | null>(null);
  const club = clubById(g.character.clubId);
  const room = r.rooms.find((x) => x.id === roomId);
  return (
    <div className="stack">
      <div className="museum-hero" style={{ ['--c1' as string]: club.colors[0], ['--c2' as string]: club.colors[1] }}>
        <Crest clubId={club.id} size={52} />
        <div className="grow">
          <div className="upper tiny banner-kicker">Museu de {g.character.firstName}</div>
          <h2 className="page-title">Minhas conquistas</h2>
          <div className="small banner-meta">{r.visited} de {r.rooms.length} salas abertas</div>
        </div>
      </div>
      <div className="museum-hero-stats">
        {r.hero.map((h) => <div key={h.label}><b>{h.value}</b><span>{h.label}</span></div>)}
      </div>
      {!room && (
        <div className="museum-halls">
          {r.rooms.map((x) => (
            <button key={x.id} className={`museum-door ${x.exhibits.length ? '' : 'closed'}`} style={{ ['--h' as string]: x.hue }} onClick={() => setRoomId(x.id)}>
              <span className="museum-door-emoji" aria-hidden>{x.emoji}</span>
              <span className="museum-door-name">{x.name}</span>
              <span className="museum-door-count">{x.exhibits.length ? `${x.exhibits.length} peça(s)` : 'Sala vazia'}</span>
            </button>
          ))}
        </div>
      )}
      {room && <RoomView room={room} onBack={() => setRoomId(null)} onOpen={setOpen} />}
      {open && <ExhibitModal ex={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function RoomView({ room, onBack, onOpen }: { room: Room; onBack: () => void; onOpen: (e: Exhibit) => void }) {
  return (
    <div className="stack" style={{ ['--h' as string]: room.hue }}>
      <button className="btn ghost sm museum-back" onClick={onBack}><ArrowLeft size={16} /> Voltar ao saguão</button>
      <div className="museum-room-head">
        <div className="museum-room-title">{room.emoji} {room.name}</div>
        <div className="small muted">{room.blurb}</div>
      </div>
      {room.exhibits.length === 0 && <div className="museum-wall"><Empty>{EMPTY_HINT[room.id]}</Empty></div>}
      {room.exhibits.length > 0 && (
        <div className="museum-wall">
          {room.exhibits.map((e) => (
            <button key={e.id} className="museum-frame" onClick={() => onOpen(e)} style={{ ['--h' as string]: e.hue }}>
              <span className="museum-spot" aria-hidden />
              <span className="museum-art">{e.trophy ? <Trophy kind={e.trophy} size={64} /> : e.match ? <MiniScore ex={e} /> : <span className="museum-emoji">{e.art}</span>}</span>
              <span className="museum-plate">
                <b>{e.title}</b>
                {e.sub && <i>{e.sub}</i>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function MiniScore({ ex }: { ex: Exhibit }) {
  const m = ex.match!;
  return (
    <span className="museum-mini">
      <Crest clubId={m.home} size={26} />
      <b>{m.hg} x {m.ag}</b>
      <Crest clubId={m.away} size={26} />
    </span>
  );
}

function ExhibitModal({ ex, onClose }: { ex: Exhibit; onClose: () => void }) {
  return (
    <Modal title={ex.title} onClose={onClose} wide={!!ex.stub}>
      <div className="stack" style={{ gap: 10 }}>
        {ex.trophy && <div className="center"><Trophy kind={ex.trophy} size={96} /></div>}
        {ex.stub && <TicketStub stub={ex.stub} />}
        {!ex.trophy && !ex.stub && !ex.match && <div className="center museum-big" aria-hidden>{ex.art}</div>}
        {ex.sub && <div className="small muted center">{ex.sub}</div>}
        {ex.text && <p className="small" style={{ margin: 0 }}>{ex.text}</p>}
        {ex.match && <Replay ex={ex} />}
        <div className="list">
          {ex.lines.map((l) => <div key={l.label} className="info-line"><span className="muted">{l.label}:</span> {l.value}</div>)}
        </div>
      </div>
    </Modal>
  );
}

/** Nostalgia: relembra a final ganha com narração lance a lance, fotos do dia e #tbt. */
function Replay({ ex }: { ex: Exhibit }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const m = ex.match!;
  const f = g.league.fixtures.find((x) => x.id === m.id);
  const nost = f ? nostalgiaOf(g, f) : null;
  const beats = nost?.beats ?? [];
  const [n, setN] = useState(beats.length);
  const [play, setPlay] = useState(false);
  useEffect(() => {
    if (!play) return;
    if (n >= beats.length) { setPlay(false); return; }
    const t = setTimeout(() => setN((x) => x + 1), 1300);
    return () => clearTimeout(t);
  }, [play, n, beats.length]);
  if (!nost) return null;
  const shown = beats.slice(0, n);
  const last = shown[shown.length - 1];
  const done = n >= beats.length;
  return (
    <div className="museum-replay">
      <div className="museum-board">
        <Crest clubId={m.home} size={34} />
        <b>{last ? last.hg : 0} x {last ? last.ag : 0}</b>
        <Crest clubId={m.away} size={34} />
      </div>
      <div className="tiny muted center">{nost.date} • {nost.stadium}{nost.times ? ` • relembrada ${nost.times}x` : ''}</div>
      <div className="nost-feed">
        {shown.map((b, i) => <div key={i} className={`nost-beat ${b.kind}`}>{b.kind === 'gol' || b.kind === 'cartao' ? <b>{b.minute}'</b> : null}{b.text}</div>)}
        {n === 0 && <div className="tiny muted">Fecha o olho e volta no tempo…</div>}
      </div>
      {nost.photos.length > 0 && <div className="nost-photos">{nost.photos.slice(0, 8).map((p) => <span key={p.id} title={p.title} style={{ background: `hsl(${p.hue} 50% 25%)` }}>{p.art}</span>)}</div>}
      <button className="btn primary block" onClick={() => { setN(0); setPlay(true); run((s) => relive(s, m.id)); }}>{play ? 'Relembrando…' : '▶ Relembrar a final'}</button>
      {done && nost.photos.some((p) => !p.posted) && <button className="btn block" onClick={() => run((s) => postTbt(s, m.id))}>📸 Postar #tbt na Fotorcida</button>}
    </div>
  );
}
