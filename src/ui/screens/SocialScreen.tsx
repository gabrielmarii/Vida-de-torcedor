import { useState } from 'react';
import { Heart, Megaphone, UserPlus, Users } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { clubById, isRival } from '../../data/clubs';
import { ageAt, fmtDate } from '../../engine/time';
import { ROLE_NAMES, MEET_PLACES } from '../../engine/social';
import { advanceRelationship, bbq, breakUp, createGroup, date, familyVisit, gift, goMeet, goOut, joinTorcida, leaveTorcida, talk } from '../../engine/actions';
import { brl } from '../../engine/util';
import type { Person } from '../../engine/types';
import { Bar, Card, Crest, Empty, Meter, Modal, PeoplePicker, PersonAvatar, Seg, Stat, Tabs } from '../components/ui';

type Sub = 'pessoas' | 'conhecer' | 'amor' | 'grupos' | 'torcida';

export function SocialScreen() {
  const nav = useNav();
  const [sub, setSub] = useState<Sub>((nav.sub as Sub) ?? 'pessoas');
  return (
    <div className="stack">
      <h2 style={{ fontSize: 24 }}>Vida social</h2>
      <Tabs value={sub} onChange={setSub} tabs={[{ id: 'pessoas', label: 'Pessoas' }, { id: 'conhecer', label: 'Conhecer gente' }, { id: 'amor', label: 'Relacionamento' }, { id: 'grupos', label: 'Grupos' }, { id: 'torcida', label: 'Torcida' }]} />
      {sub === 'pessoas' && <People />}
      {sub === 'conhecer' && <Meet />}
      {sub === 'amor' && <Love />}
      {sub === 'grupos' && <Groups />}
      {sub === 'torcida' && <Torcida />}
    </div>
  );
}

const GROUPS_ORDER: [string, Person['role'][]][] = [
  ['Família', ['pai', 'mae', 'irmao', 'parceiro', 'filho']],
  ['Amigos', ['amigo']],
  ['Conhecidos e colegas', ['conhecido', 'colega']],
  ['Rivais', ['rival']],
];

function People() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<'todos' | 'torcedores' | 'rivais'>('todos');
  const my = g.character.clubId;
  const list = g.people.filter((p) => filter === 'todos' || (filter === 'torcedores' ? p.clubId === my : isRival(p.clubId, my)));
  return (
    <div className="stack">
      <div className="row between wrap">
        <Seg value={filter} onChange={setFilter} options={[{ id: 'todos', label: 'Todos' }, { id: 'torcedores', label: 'Mesmo time' }, { id: 'rivais', label: 'Rivais' }]} />
        <button className="btn sm" onClick={() => run((s) => familyVisit(s))}>🍝 Almoço em família (3h)</button>
      </div>
      {GROUPS_ORDER.map(([label, roles]) => {
        const ps = list.filter((p) => roles.includes(p.role));
        if (!ps.length) return null;
        return (
          <Card key={label} title={label} aside={`${ps.length}`}>
            <div className="list">
              {ps.map((p) => (
                <div key={p.id} className="list-item clickable" onClick={() => setOpen(p.id)}>
                  <PersonAvatar p={p} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="bold small ellipsis">{p.name} <span className="muted">• {ROLE_NAMES[p.role]}</span></div>
                    <div className="tiny muted ellipsis">Torce para o {clubById(p.clubId).name}{isRival(p.clubId, my) ? ' (rival!)' : ''} • {p.trait}{p.inTorcida ? ' • da organizada' : ''}</div>
                    <Bar value={p.affinity} thin tone="auto" />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        );
      })}
      {list.length === 0 && <Empty>Ninguém aqui ainda.</Empty>}
      {open && <PersonModal id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function PersonModal({ id, onClose }: { id: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const p = g.people.find((x) => x.id === id);
  if (!p) return null;
  const romantic = p.romance > 0 || p.role === 'parceiro';
  const family = ['pai', 'mae', 'irmao', 'filho'].includes(p.role);
  return (
    <Modal title={p.name} onClose={onClose}>
      <div className="row">
        <PersonAvatar p={p} size="lg" />
        <div className="grow">
          <div className="small">{ROLE_NAMES[p.role]} • {ageAt(p.birth, g.now)} anos • aniversário {fmtDate(p.birth).slice(0, 5)}</div>
          <div className="row small mt" style={{ gap: 6 }}><Crest clubId={p.clubId} size={22} /> {clubById(p.clubId).name}</div>
          <div className="tiny muted">{p.trait} • último contato {fmtDate(p.lastContact)}</div>
        </div>
      </div>
      <div className="grid g2 mt">
        <Meter label="Afinidade" value={p.affinity} />
        {romantic && <Meter label="Romance" value={p.romance} tone="gold" />}
      </div>
      <div className="row wrap mt">
        <button className="btn" onClick={() => run((s) => talk(s, id))}>💬 Conversar</button>
        {p.role !== 'filho' && <button className="btn" onClick={() => run((s) => goOut(s, id))}>🍻 Sair para o bar (R$ 80)</button>}
        <button className="btn" onClick={() => run((s) => gift(s, id))}>🎁 Presente (R$ 100)</button>
        {!family && (romantic || g.relationship.status === 'solteiro') && <button className="btn" onClick={() => run((s) => date(s, id))}>🌹 Encontro (R$ 120)</button>}
        {!family && (g.relationship.partnerId === id || (g.relationship.status === 'solteiro' && p.romance > 0)) && (
          <button className="btn primary" onClick={() => run((s) => advanceRelationship(s, id))}>
            {g.relationship.status === 'solteiro' ? '❤️ Pedir em namoro' : g.relationship.status === 'namorando' ? '💍 Pedir em noivado (R$ 3.500)' : g.relationship.status === 'noivo' ? '💒 Casar' : '👶 Planejar filho'}
          </button>
        )}
      </div>
      <p className="tiny dim">Amigos com alta afinidade convidam você para eventos, jogos e viagens. Leve-os como acompanhantes em ingressos e passagens.</p>
    </Modal>
  );
}

function Meet() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  return (
    <Card title="Conhecer pessoas" icon={<UserPlus size={20} />}>
      <div className="grid auto">
        {MEET_PLACES.filter((m) => m.minutes > 0).map((m) => (
          <div key={m.id} className="tile">
            <div className="bold">{m.name}</div>
            <div className="small muted">{m.cost ? brl(m.cost) : 'Grátis'} • {m.minutes / 60}h • {Math.round(m.sameClub * 100)}% torcem pro seu time</div>
            <button className="btn sm primary mt" onClick={() => run((s) => goMeet(s, m.id))}>Ir</button>
          </div>
        ))}
      </div>
      <p className="tiny dim">Pessoas viram amigos quando a afinidade passa de 60. Você também conhece gente no estádio, em churrascos e até discutindo com rivais. Total de contatos: {g.people.length}.</p>
    </Card>
  );
}

function Love() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const rel = g.relationship;
  const partner = g.people.find((p) => p.id === rel.partnerId);
  const crushes = g.people.filter((p) => p.romance > 0 && p.id !== rel.partnerId);
  const kids = g.people.filter((p) => p.role === 'filho');
  const statusLabel = { solteiro: 'Solteiro(a)', namorando: 'Namorando', noivo: 'Noivo(a)', casado: 'Casado(a)' }[rel.status];
  return (
    <div className="stack">
      <Card title="Relacionamento" icon={<Heart size={20} />} aside={statusLabel}>
        {partner ? (
          <div className="row">
            <PersonAvatar p={partner} />
            <div className="grow">
              <div className="bold">{partner.name}</div>
              <div className="tiny muted">desde {fmtDate(rel.since)} • torce para o {clubById(partner.clubId).name}</div>
              <Meter label="Romance" value={partner.romance} tone="gold" />
            </div>
          </div>
        ) : <p className="small muted">Sem relacionamento. Conheça pessoas pelo app de encontros, bares ou estádio.</p>}
        {partner && (
          <div className="row wrap mt">
            <button className="btn" onClick={() => run((s) => date(s, partner.id))}>🌹 Encontro</button>
            <button className="btn primary" onClick={() => run((s) => advanceRelationship(s, partner.id))}>{rel.status === 'namorando' ? '💍 Noivar' : rel.status === 'noivo' ? '💒 Casar' : '👶 Ter um filho'}</button>
            <button className="btn danger" onClick={() => run((s) => breakUp(s))}>Terminar</button>
          </div>
        )}
        {g.counters['bebe'] ? <p className="small good">👶 Bebê a caminho! Previsão: {fmtDate(g.counters['bebe'])}</p> : null}
      </Card>
      {kids.length > 0 && (
        <Card title="Filhos">
          {kids.map((k) => <div key={k.id} className="list-item"><PersonAvatar p={k} size="sm" /><span className="grow small">{k.name}</span><span className="small muted">{ageAt(k.birth, g.now)} anos</span></div>)}
        </Card>
      )}
      {!partner && crushes.length > 0 && (
        <Card title="Interesses amorosos">
          {crushes.map((c) => (
            <div key={c.id} className="list-item">
              <PersonAvatar p={c} size="sm" />
              <div className="grow"><div className="small bold">{c.name}</div><Bar value={c.romance} tone="gold" thin /></div>
              <button className="btn sm" onClick={() => run((s) => date(s, c.id))}>Encontro</button>
              <button className="btn sm primary" onClick={() => run((s) => advanceRelationship(s, c.id))}>Namorar</button>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

function Groups() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [name, setName] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  return (
    <div className="stack">
      {g.groups.map((gr) => (
        <Card key={gr.id} title={gr.name} icon={<Users size={20} />} aside={`${gr.members.length} membros`}>
          <div className="row wrap">{gr.members.map((id) => { const p = g.people.find((x) => x.id === id); return p ? <span key={id} className="chip">{p.emoji} {p.name.split(' ')[0]}</span> : null; })}</div>
          <button className="btn mt" onClick={() => run((s) => bbq(s, gr.id))}>🍖 Organizar churrasco (5h)</button>
        </Card>
      ))}
      <Card title="Criar grupo de amigos">
        <div className="stack">
          <input className="input" placeholder="Nome do grupo (ex.: Resenha do Bar)" value={name} onChange={(e) => setName(e.target.value)} />
          <PeoplePicker value={members} onChange={setMembers} />
          <button className="btn primary" onClick={() => { if (run((s) => createGroup(s, name, members))) { setName(''); setMembers([]); } }}>Criar grupo</button>
        </div>
      </Card>
    </div>
  );
}

function Torcida() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const club = clubById(g.character.clubId);
  const members = g.people.filter((p) => p.inTorcida && p.clubId === club.id);
  return (
    <div className="stack">
      <div className="grid g3">
        <Stat label="Reputação" value={Math.round(g.fan.reputation)} />
        <Stat label="Caravanas" value={g.fan.caravans} />
        <Stat label="Membro" value={g.fan.torcidaMember ? 'Sim' : 'Não'} />
      </div>
      <Card title={`Torcida organizada do ${club.name}`} icon={<Megaphone size={20} />} aside="opcional">
        <p className="small muted">Participar é opcional. Membros têm 20% de desconto na arquibancada, acesso a caravanas e festas nas arquibancadas e ganham mais reputação. Mensalidade: R$ 45. (Torcida fictícia/simulada.)</p>
        <div className="row wrap">
          {g.fan.torcidaMember ? <button className="btn danger" onClick={() => run((s) => leaveTorcida(s))}>Sair da torcida</button> : <button className="btn primary" onClick={() => run((s) => joinTorcida(s))}>Entrar (adesão R$ 100)</button>}
          <button className="btn" onClick={() => run((s) => goMeet(s, 'torcida'))}>📣 Ir a um encontro de torcedores (3h)</button>
        </div>
      </Card>
      <Card title="Integrantes que você conhece">
        {members.length === 0 && <Empty>Vá a encontros de torcedores e ao estádio para conhecer integrantes.</Empty>}
        {members.map((p) => <div key={p.id} className="list-item"><PersonAvatar p={p} size="sm" /><span className="grow small">{p.name}</span><span className="tiny muted">afinidade {Math.round(p.affinity)}</span></div>)}
      </Card>
    </div>
  );
}
