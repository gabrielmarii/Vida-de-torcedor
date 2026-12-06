import { useState } from 'react';
import { Heart, Pencil, UserPlus, Users } from 'lucide-react';
import { PersonEditor } from './PersonEditor';
import { TorcidaScreen } from './TorcidaScreen';
import { FriendsScreen, LevelChip } from './FriendsScreen';
import { friendLevel, isFriendly } from '../../engine/friends';
import { cityById } from '../../data/cities';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { lifeView } from '../../engine/life';
import { clubById, isRival } from '../../data/clubs';
import { ageAt, fmtDate } from '../../engine/time';
import { MEET_PLACES } from '../../engine/social';
import { advanceRelationship, askFamilyMoney, bbq, breakUp, call, createGroup, date, familyVisit, gift, goMeet, goOut, hangoutNow, movieNight, provoke, talk } from '../../engine/actions';
import { NOW_HANGOUTS, hangoutById, overlapsWork, whenOptions } from '../../engine/hangouts';
import { chatForPerson, ensurePhone, playerInvite } from '../../engine/phone';
import { fmtTime, fmtWeekdayDate } from '../../engine/time';
import type { HangoutKind } from '../../engine/types';
import { brl } from '../../engine/util';
import type { Person } from '../../engine/types';
import { Bar, Card, Crest, Empty, Meter, Modal, Notice, PeoplePicker, PersonAvatar, Seg, Tabs } from '../components/ui';
import { CLOSE_FAMILY, FAMILY_ROLES, isFamilyRole, personCity, roleLabel, shortName } from '../../engine/people';

type Sub = 'pessoas' | 'amizades' | 'programas' | 'conhecer' | 'amor' | 'grupos' | 'torcida';

export function SocialScreen() {
  const nav = useNav();
  const g = useGame((s) => s.game)!;
  const [sub, setSub] = useState<Sub>((nav.sub as Sub) ?? 'pessoas');
  return (
    <div className="stack">
      <h2 className="page-title">Vida social</h2>
      <Tabs value={sub} onChange={setSub} tabs={[{ id: 'pessoas', label: 'Pessoas' }, { id: 'amizades', label: `Amizades${(g.friends?.crises ?? []).some((c) => c.status === 'aberta') ? ' •' : ''}` }, { id: 'programas', label: 'Programas' }, { id: 'conhecer', label: 'Conhecer gente' }, { id: 'amor', label: 'Relacionamento' }, { id: 'grupos', label: 'Grupos' }, { id: 'torcida', label: 'Torcida' }]} />
      {sub === 'pessoas' && <People />}
      {sub === 'amizades' && <FriendsScreen />}
      {sub === 'programas' && <Programs />}
      {sub === 'conhecer' && <Meet />}
      {sub === 'amor' && <Love />}
      {sub === 'grupos' && <Groups />}
      {sub === 'torcida' && <Torcida />}
    </div>
  );
}

const GROUPS_ORDER: [string, Person['role'][]][] = [
  ['Família', [...FAMILY_ROLES, 'parceiro']],
  ['Amigos', ['amigo']],
  ['Conhecidos e colegas', ['conhecido', 'colega']],
  ['Rivais', ['rival']],
];

function People() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<'todos' | 'torcedores' | 'rivais'>('todos');
  const my = g.character.clubId;
  const list = g.people.filter((p) => filter === 'todos' || (filter === 'torcedores' ? p.clubId === my : isRival(p.clubId, my)));
  return (
    <div className="stack">
      <div className="row between wrap">
        <Seg value={filter} onChange={setFilter} options={[{ id: 'todos', label: 'Todos' }, { id: 'torcedores', label: 'Mesmo time' }, { id: 'rivais', label: 'Rivais' }]} />
        <div className="row wrap" style={{ gap: 6 }}>
          <button className="btn sm" onClick={() => run((s) => familyVisit(s))}>🍝 Almoço em família (3h)</button>
          <button className="btn sm primary" onClick={() => setAdding(true)}><UserPlus size={14} /> Adicionar</button>
        </div>
      </div>
      <p className="tiny dim">Toque em alguém e depois em ✏️ Editar para mudar nome, apelido, parentesco, time, cidade, aniversário ou foto. Use "Adicionar" para colocar seus amigos e parentes no jogo.</p>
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
                    <div className="bold small ellipsis">{p.name}{p.nickname ? <span className="muted"> "{p.nickname}"</span> : null} <span className="muted">• {roleLabel(p.role, p.gender)}</span></div>
                    <div className="tiny muted ellipsis">Torce para o {clubById(p.clubId).name}{isRival(p.clubId, my) ? ' (rival!)' : ''}{personCity(p, g.character.homeCityId) !== g.character.homeCityId ? ` • mora em ${cityById(personCity(p, g.character.homeCityId)).name}` : ''} • {p.trait}{p.inTorcida ? ' • da organizada' : ''}</div>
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
      {adding && <PersonEditor onClose={() => setAdding(false)} />}
    </div>
  );
}

function PersonModal({ id, onClose }: { id: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const { go } = useNav();
  const [editing, setEditing] = useState(false);
  const p = g.people.find((x) => x.id === id);
  if (!p) return null;
  if (editing) return <PersonEditor id={id} onClose={() => setEditing(false)} onSaved={(saved) => { if (!saved) onClose(); }} />;
  const romantic = p.romance > 0 || p.role === 'parceiro';
  const family = isFamilyRole(p.role);
  const city = personCity(p, g.character.homeCityId);
  return (
    <Modal title={p.nickname ? `${p.name} "${p.nickname}"` : p.name} onClose={onClose}>
      <div className="row">
        <PersonAvatar p={p} size="lg" />
        <div className="grow">
          <div className="small">{roleLabel(p.role, p.gender)} • {ageAt(p.birth, g.now)} anos • aniversário {fmtDate(p.birth).slice(0, 5)}</div>
          <div className="row small mt" style={{ gap: 6 }}><Crest clubId={p.clubId} size={22} /> {clubById(p.clubId).name}</div>
          <div className="tiny muted">{p.trait} • mora em {cityById(city).name} • último contato {fmtDate(p.lastContact)}</div>
          {p.note && <div className="tiny mt">📝 {p.note}</div>}
        </div>
        <button className="btn sm" onClick={() => setEditing(true)}><Pencil size={14} /> Editar</button>
      </div>
      <div className="grid g2 mt">
        <Meter label="Afinidade" value={p.affinity} />
        {isFriendly(p) && <div className="row small" style={{ gap: 6 }}>Amizade: <LevelChip lv={friendLevel(g, p)} /></div>}
        {romantic && <Meter label="Romance" value={p.romance} tone="gold" />}
      </div>
      <div className="row wrap mt">
        <button className="btn" onClick={() => run((s) => talk(s, id))}>💬 Conversar</button>
        {p.role !== 'filho' && <button className="btn" onClick={() => run((s) => goOut(s, id))}>🍻 Sair para o bar (R$ 80)</button>}
        <button className="btn" onClick={() => run((s) => call(s, id))}>📞 Ligar</button>
        <button className="btn" onClick={() => { useGame.getState().act((s) => { ensurePhone(s); chatForPerson(s, id); }); go('telefone', 'resenha'); }}>📱 Mandar mensagem</button>
        <button className="btn" onClick={() => run((s) => gift(s, id))}>🎁 Presente (R$ 100)</button>
        {p.role !== 'filho' && <button className="btn" onClick={() => run((s) => hangoutNow(s, 'cinema', [id]))}>🎬 Cinema (R$ 50)</button>}
        {p.role !== 'filho' && !family && <button className="btn" onClick={() => run((s) => hangoutNow(s, 'pelada', [id]))}>⚽ Pelada (R$ 25)</button>}
        {p.role !== 'filho' && <button className="btn" onClick={() => run((s) => hangoutNow(s, 'jogo-casa', [id]))}>📺 Ver futebol em casa</button>}
        {p.clubId !== g.character.clubId && p.role !== 'filho' && p.role !== 'parceiro' && <button className="btn" onClick={() => run((s) => provoke(s, id))}>😈 Zoar o time dele(a)</button>}
        {CLOSE_FAMILY.includes(p.role) && <button className="btn" onClick={() => run((s) => askFamilyMoney(s, id))}>💸 Pedir uma ajuda</button>}
        {g.relationship.partnerId === id && <button className="btn" onClick={() => run((s) => movieNight(s))}>🍿 Noite de filme</button>}
        {g.relationship.partnerId === id && <button className="btn" onClick={() => run((s) => hangoutNow(s, 'jantar', [id]))}>🍷 Jantar romântico (R$ 110)</button>}
        {!family && (romantic || g.relationship.status === 'solteiro') && <button className="btn" onClick={() => run((s) => date(s, id))}>🌹 Encontro (R$ 120)</button>}
        {!family && (g.relationship.partnerId === id || (g.relationship.status === 'solteiro' && p.romance > 0)) && (
          <button className="btn primary" onClick={() => (g.relationship.status === 'noivo' || g.relationship.status === 'casado' ? (onClose(), go('perfil', 'eventos', { life: g.relationship.status === 'noivo' ? 'casamento' : 'filhos' })) : run((s) => advanceRelationship(s, id)))}>
            {g.relationship.status === 'solteiro' ? '❤️ Pedir em namoro' : g.relationship.status === 'namorando' ? '💍 Pedir em noivado (R$ 3.500)' : g.relationship.status === 'noivo' ? '💒 Planejar casamento' : '👶 Filhos e família'}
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
  const nav = useNav();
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
            {rel.status === 'namorando'
              ? <button className="btn primary" onClick={() => run((s) => advanceRelationship(s, partner.id))}>💍 Noivar (R$ 3.500)</button>
              : <button className="btn primary" onClick={() => nav.go('perfil', 'eventos', { life: rel.status === 'noivo' ? 'casamento' : 'filhos' })}>{rel.status === 'noivo' ? '💒 Planejar casamento' : '👶 Filhos e família'}</button>}
            <button className="btn danger" onClick={() => run((s) => breakUp(s))}>Terminar</button>
          </div>
        )}
        {lifeView(g).pregnancy ? <p className="small good">👶 Bebê a caminho! Previsão: {fmtDate(lifeView(g).pregnancy!.due)}</p> : null}
        {lifeView(g).wedding?.status === 'planejando' ? <p className="small good">💒 Casamento marcado para {fmtDate(lifeView(g).wedding!.date)}</p> : null}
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
          <div className="row wrap">{gr.members.map((id) => { const p = g.people.find((x) => x.id === id); return p ? <span key={id} className="chip">{p.emoji} {shortName(p)}</span> : null; })}</div>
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
  const club = clubById(g.character.clubId);
  const members = g.people.filter((p) => p.inTorcida && p.clubId === club.id);
  return (
    <div className="stack">
      <TorcidaScreen />
      <Card title="Integrantes que você conhece">
        {members.length === 0 && <Empty>Vá a encontros de torcedores e ao estádio para conhecer integrantes.</Empty>}
        {members.map((p) => <div key={p.id} className="list-item"><PersonAvatar p={p} size="sm" /><span className="grow small">{p.name}</span><span className="tiny muted">afinidade {Math.round(p.affinity)}</span></div>)}
      </Card>
    </div>
  );
}

// ---------- Programas (sair agora ou combinar) ----------

function Programs() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const nav = useNav();
  const [kind, setKind] = useState<HangoutKind>((nav.params.kind as HangoutKind) ?? 'bar');
  const [who, setWho] = useState<string[]>(nav.params.who ? [nav.params.who] : []);
  const whens = whenOptions(g);
  const h = hangoutById(kind);
  const candidates = g.people.filter((p) => p.role !== 'filho' && (h.who === 'familia' ? isFamilyRole(p.role) || p.role === 'parceiro' : h.who === 'casal' ? p.role === 'parceiro' || p.romance > 0 : h.who === 'colegas' ? p.role === 'colega' : true));
  const upcoming = g.phone.invites.filter((i) => (i.status === 'aceito' || i.status === 'pendente') && i.start > g.now && i.kind !== 'viagem-jogo').sort((a, b) => a.start - b.start);
  const busy = overlapsWork(g, g.now, h.minutes);
  const schedule = (t: number) => {
    // cria um grupo temporário de conversa com quem foi escolhido e manda o convite
    run((s) => {
      ensurePhone(s);
      if (who.length === 1) { chatForPerson(s, who[0]); return playerInvite(s, 'p-' + who[0], kind, t); }
      let grp = s.groups.find((x) => x.members.length === who.length && who.every((id) => x.members.includes(id)));
      if (!grp) { grp = { id: 'gx' + s.idSeq++, name: `${h.emoji} ${h.name}`, members: [...who], createdAt: s.now }; s.groups.push(grp); }
      s.phone.chats.some((c) => c.id === 'g-' + grp!.id) || s.phone.chats.push({ id: 'g-' + grp.id, kind: 'grupo', groupId: grp.id, title: grp.name, emoji: h.emoji, messages: [], unread: 0, updatedAt: s.now });
      return playerInvite(s, 'g-' + grp.id, kind, t);
    });
  };
  return (
    <div className="stack">
      <Card title="O que vamos fazer?" aside={<span className="tiny">afeta dinheiro, energia, humor e amizades</span>}>
        <div className="hang-grid">
          {NOW_HANGOUTS.map((o) => (
            <button key={o.id} className={`hang ${kind === o.id ? 'on' : ''}`} onClick={() => { setKind(o.id); setWho([]); }}>
              <span style={{ fontSize: 24 }}>{o.emoji}</span><b className="tiny">{o.name}</b><span className="tiny muted">{o.cost ? brl(o.cost) : 'grátis'} • {o.minutes / 60}h</span>
            </button>
          ))}
        </div>
        <p className="small muted">{h.desc} {Object.entries(h.fx).map(([k, v]) => `${({ happiness: 'alegria', stress: 'estresse', health: 'saúde', energy: 'energia', satiety: 'fome', sleep: 'sono' } as Record<string, string>)[k]} ${(v as number) > 0 ? '+' : ''}${v}`).join(' • ')} • afinidade +{h.affinity}{h.romance ? ` • romance +${h.romance}` : ''}</p>
      </Card>
      <Card title="Com quem" aside={`${who.length} escolhido(s)`}>
        {candidates.length === 0 && <Empty>{h.who === 'casal' ? 'Programa para casal: conheça alguém primeiro.' : 'Ninguém disponível para esse programa.'}</Empty>}
        <div className="row wrap" style={{ gap: 6 }}>
          {candidates.map((p) => {
            const on = who.includes(p.id);
            return <button key={p.id} className={`chip ${on ? 'on' : ''}`} onClick={() => setWho(on ? who.filter((x) => x !== p.id) : [...who, p.id])}>{p.emoji} {shortName(p)}{isRival(p.clubId, g.character.clubId) ? ' 😈' : ''}</button>;
          })}
        </div>
        <div className="row wrap mt">
          <button className="btn primary" disabled={!who.length && kind !== 'happy-hour'} onClick={() => run((s) => hangoutNow(s, kind, who))}>Ir agora ({h.minutes / 60}h)</button>
          {whens.map((w) => <button key={w.t} className="btn sm" disabled={!who.length} onClick={() => schedule(w.t)}>📱 Combinar: {w.label}</button>)}
        </div>
        {busy && <Notice tone="warn">Ir agora cai no seu horário de trabalho: conta como falta.</Notice>}
        <p className="tiny dim">"Combinar" manda o convite pelo celular (aba Telefone). Quem topar vai para sua agenda; se você não aparecer, a amizade cai.</p>
      </Card>
      <Card title="Programas marcados" aside={`${upcoming.length}`}>
        {upcoming.length === 0 && <Empty>Nada marcado. Combine algo acima ou responda convites no Telefone.</Empty>}
        {upcoming.map((i) => (
          <div key={i.id} className="list-item small">
            <span style={{ fontSize: 20 }}>{hangoutById(i.kind).emoji}</span>
            <span className="grow">{i.title}<div className="tiny muted">{fmtWeekdayDate(i.start)} às {fmtTime(i.start)} • {i.personIds.map((id) => shortName(g.people.find((p) => p.id === id))).filter(Boolean).join(', ')}</div></span>
            <span className={`chip tiny ${i.status === 'aceito' ? 'good' : 'gold'}`}>{i.status === 'aceito' ? 'confirmado' : 'responder'}</span>
          </div>
        ))}
      </Card>
    </div>
  );
}
