import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { PersonEditor } from './PersonEditor';
import { LevelChip } from './FriendsScreen';
import { LEVELS, collectDebt, friendLevel, isFriendly, makeUp, payDebt, peekBond } from '../../engine/friends';
import { cityById } from '../../data/cities';
import { clubById, isRival } from '../../data/clubs';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { lifeView } from '../../engine/life';
import { ageAt, fmtDate } from '../../engine/time';
import { advanceRelationship, askFamilyMoney, call, date, goOut, hangoutNow, movieNight, provoke, talk } from '../../engine/actions';
import { chatForPerson, ensurePhone } from '../../engine/phone';
import { CLOSE_FAMILY, isFamilyRole, personCity, roleLabel } from '../../engine/people';
import { brl } from '../../engine/util';
import { Crest, Meter, Modal, PersonAvatar } from '../components/ui';
import { PersonTimeline } from '../components/PersonStory';
import { GiftModal, PixModal } from './GiftPix';

/** Ficha única da pessoa: 4 ações principais; o resto fica em "Mais ações". */
export function PersonModal({ id, onClose }: { id: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const { go } = useNav();
  const [editing, setEditing] = useState(false);
  const [more, setMore] = useState(false);
  const [sheet, setSheet] = useState<'gift' | 'pix' | null>(null);
  const p = g.people.find((x) => x.id === id);
  if (!p) return null;
  if (sheet === 'gift') return <GiftModal id={id} onClose={() => setSheet(null)} onPix={() => setSheet('pix')} />;
  if (sheet === 'pix') return <PixModal id={id} onClose={() => setSheet(null)} onGift={() => setSheet('gift')} />;
  if (editing) return <PersonEditor id={id} onClose={() => setEditing(false)} onSaved={(saved) => { if (!saved) onClose(); }} />;
  const rel = g.relationship;
  const romantic = p.romance > 0 || p.role === 'parceiro';
  const family = isFamilyRole(p.role);
  const kid = p.role === 'filho';
  const friendly = isFriendly(p);
  const b = friendly ? peekBond(g, p) : null;
  const city = personCity(p, g.character.homeCityId);
  const isPartner = rel.partnerId === id;
  const canLove = !family && (isPartner || (rel.status === 'solteiro' && p.romance > 0));
  const goLife = () => { onClose(); go('perfil', 'eventos', { life: rel.status === 'noivo' ? 'casamento' : 'filhos' }); };
  const msg = () => { useGame.getState().act((s) => { ensurePhone(s); chatForPerson(s, id); }); onClose(); go('telefone', 'resenha'); };
  return (
    <Modal title={p.nickname ? `${p.name} "${p.nickname}"` : p.name} onClose={onClose}>
      <div className="row">
        <PersonAvatar p={p} size="lg" />
        <div className="grow">
          <div className="small">{roleLabel(p.role, p.gender)} • {ageAt(p.birth, g.now)} anos • 🎂 {fmtDate(p.birth).slice(0, 5)}</div>
          <div className="row small mt" style={{ gap: 6 }}><Crest clubId={p.clubId} size={20} /> {clubById(p.clubId).name}{isRival(p.clubId, g.character.clubId) ? ' 😈' : ''}</div>
          <div className="tiny muted">{p.trait} • {cityById(city).name} • contato {fmtDate(p.lastContact).slice(0, 5)}</div>
          {friendly && <div className="mt"><LevelChip lv={friendLevel(g, p)} /></div>}
          {p.note && <div className="tiny mt">📝 {p.note}</div>}
        </div>
        <button className="btn sm" onClick={() => setEditing(true)} aria-label="Editar"><Pencil size={14} /></button>
      </div>
      <div className="grid g2 mt">
        <Meter label="Afinidade" value={p.affinity} />
        {romantic && <Meter label="Romance" value={p.romance} tone="gold" />}
        {b && <Meter label="Confiança" value={b.trust} />}
        {b && b.grudge >= 8 && <Meter label="Mágoa" value={b.grudge} tone="inverse" />}
      </div>
      {b && (b.iOwe > 0 || b.owesMe > 0) && (
        <div className="row wrap mt" style={{ gap: 6 }}>
          {b.iOwe > 0 && <button className="btn sm primary" onClick={() => run((s) => payDebt(s, id))}>💸 Pagar {brl(b.iOwe)}</button>}
          {b.owesMe > 0 && <button className="btn sm" onClick={() => run((s) => collectDebt(s, id))}>🧾 Cobrar {brl(b.owesMe)}</button>}
        </div>
      )}
      <div className="row wrap mt">
        {!kid && <button className="btn primary" onClick={() => { onClose(); go('social', 'programas', { who: id }); }}>🍻 Chamar para um rolê</button>}
        <button className="btn" onClick={() => run((s) => talk(s, id))}>💬 Conversar</button>
        <button className="btn" onClick={msg}>📱 Mensagem</button>
        <button className="btn" onClick={() => run((s) => call(s, id))}>📞 Ligar</button>
        <button className="btn" onClick={() => setSheet('gift')}>🎁 Presentear</button>
        <button className="btn" onClick={() => setSheet('pix')}>💸 Enviar Pix</button>
      </div>
      <button className="btn sm ghost mt" onClick={() => setMore(!more)}>{more ? '▲ Menos ações' : '▼ Mais ações'}</button>
      {more && (
        <div className="row wrap mt">
          {!kid && <button className="btn" onClick={() => run((s) => goOut(s, id))}>🍻 Bar (R$ 80)</button>}
          {!kid && <button className="btn" onClick={() => run((s) => hangoutNow(s, 'jogo-casa', [id]))}>📺 Futebol em casa</button>}
          {friendly && !kid && <button className="btn" onClick={() => { onClose(); go('social', 'mais', { part: 'viagem', who: id }); }}>🚌 Viajar junto</button>}
          {b && b.grudge >= 8 && <button className="btn" onClick={() => run((s) => makeUp(s, id))}>🕊️ Fazer as pazes</button>}
          {p.clubId !== g.character.clubId && !kid && p.role !== 'parceiro' && <button className="btn" onClick={() => run((s) => provoke(s, id))}>😈 Zoar o time</button>}
          {CLOSE_FAMILY.includes(p.role) && <button className="btn" onClick={() => run((s) => askFamilyMoney(s, id))}>💸 Pedir ajuda</button>}
          {isPartner && <button className="btn" onClick={() => run((s) => movieNight(s))}>🍿 Noite de filme</button>}
          {isPartner && <button className="btn" onClick={() => run((s) => hangoutNow(s, 'jantar', [id]))}>🍷 Jantar (R$ 110)</button>}
          {!family && (romantic || rel.status === 'solteiro') && <button className="btn" onClick={() => run((s) => date(s, id))}>🌹 Encontro (R$ 120)</button>}
          {canLove && (
            <button className="btn primary" onClick={() => (rel.status === 'noivo' || rel.status === 'casado' ? goLife() : run((s) => advanceRelationship(s, id)))}>
              {rel.status === 'solteiro' ? '❤️ Pedir em namoro' : rel.status === 'namorando' ? '💍 Noivar (R$ 3.500)' : rel.status === 'noivo' ? '💒 Planejar casamento' : '👶 Filhos e família'}
            </button>
          )}
        </div>
      )}
      <PersonTimeline g={g} id={id} />
      {friendly && b && (
        <details className="mt">
          <summary className="small bold">Amizade: o que cada nível libera</summary>
          {b.jokes.length > 0 && <div className="mt">{b.jokes.map((j) => <div key={j} className="tiny">😂 {j}</div>)}</div>}
          <div className="mt">{LEVELS.map((l) => <div key={l.id} className={`tiny fr-perk ${friendLevel(g, p) >= l.id ? 'on' : ''}`}>{friendLevel(g, p) >= l.id ? '✅' : '🔒'} {l.emoji} <b>{l.name}</b>: {l.perk}</div>)}</div>
        </details>
      )}
      {lifeView(g).pregnancy && isPartner ? <p className="tiny good">👶 Bebê a caminho!</p> : null}
    </Modal>
  );
}
