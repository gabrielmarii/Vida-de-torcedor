import { useState } from 'react';
import { Tip } from '../tips';
import { ChevronLeft, ChevronRight, Heart, UserPlus, Users } from 'lucide-react';
import { PersonEditor } from './PersonEditor';
import { PersonModal } from './PersonModal';
import { GiftModal, GiftsPanel, PixModal } from './GiftPix';
import { TorcidaScreen } from './TorcidaScreen';
import { CrisisCards, FriendDebts, LevelChip, Rivalry, Stories, TripCrew } from './FriendsScreen';
import { daysSince, friendLevel, friendsSummary, isFriendly, peekBond } from '../../engine/friends';
import { cityById } from '../../data/cities';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { lifeView } from '../../engine/life';
import { clubById, isRival } from '../../data/clubs';
import { DAY, ageAt, dateParts, fmtDate, fmtTime, fmtWeekdayDate, startOfDay } from '../../engine/time';
import { MEET_PLACES } from '../../engine/social';
import { advanceRelationship, bbq, breakUp, createGroup, date, familyVisit, goMeet, hangoutNow } from '../../engine/actions';
import { NOW_HANGOUTS, hangoutById, overlapsWork, whenOptions } from '../../engine/hangouts';
import { chatForPerson, ensurePhone, playerInvite } from '../../engine/phone';
import type { GameState, HangoutKind, Person } from '../../engine/types';
import { brl } from '../../engine/util';
import { Bar, Card, Empty, Meter, Notice, PeoplePicker, PersonAvatar, Seg, Tabs } from '../components/ui';
import { FAMILY_ROLES, isFamilyRole, personCity, roleLabel, shortName } from '../../engine/people';

type Sub = 'hoje' | 'pessoas' | 'programas' | 'mais';
type Part = 'amor' | 'conhecer' | 'grupos' | 'torcida' | 'rivalidade' | 'viagem' | 'historias' | 'presentes';

/** Links antigos (amizades, amor, grupos...) continuam levando ao lugar certo. */
function resolveNav(sub: string | null, part?: string): { sub: Sub; part: Part | null } {
  if (sub === 'hoje' || sub === 'pessoas' || sub === 'programas') return { sub, part: null };
  if (sub === 'amizades') return part === 'viagem' ? { sub: 'mais', part: 'viagem' } : { sub: 'pessoas', part: null };
  if (sub === 'mais') return { sub: 'mais', part: (part as Part) ?? null };
  if (sub === 'amor' || sub === 'conhecer' || sub === 'grupos' || sub === 'torcida') return { sub: 'mais', part: sub };
  return { sub: 'hoje', part: null };
}

export function SocialScreen() {
  const nav = useNav();
  const g = useGame((s) => s.game)!;
  const init = resolveNav(nav.sub, nav.params.part);
  const [sub, setSub] = useState<Sub>(init.sub);
  const [part, setPart] = useState<Part | null>(init.part);
  const att = attention(g).length;
  const pick = (s: Sub) => { setSub(s); setPart(null); };
  return (
    <div className="stack">
      <h2 className="page-title">Vida social</h2>
      <Tabs value={sub} onChange={pick} tabs={[{ id: 'hoje', label: `Hoje${att ? ` (${att})` : ''}` }, { id: 'pessoas', label: 'Pessoas' }, { id: 'programas', label: 'Programas' }, { id: 'mais', label: 'Mais' }]} />
      {sub === 'hoje' && <Today go={(s, p) => { setSub(s); setPart(p ?? null); }} />}
      {sub === 'pessoas' && <People />}
      {sub === 'programas' && <Programs />}
      {sub === 'mais' && <More part={part} setPart={setPart} />}
    </div>
  );
}

// ---------- Hoje: o que pede atenção + ações rápidas ----------

interface Alert { id: string; emoji: string; text: string; tone?: 'warn' | 'bad'; to: Sub; part?: Part; gift?: string }

function nextBirthdayIn(p: Person, now: number): number {
  const b = dateParts(p.birth), n = dateParts(now);
  const y = n.y;
  for (const yy of [y, y + 1]) {
    const t = Date.UTC(yy, b.m - 1, b.d);
    const d = Math.round((t - startOfDay(now)) / DAY);
    if (d >= 0) return d;
  }
  return 99;
}

function attention(g: GameState): Alert[] {
  const out: Alert[] = [];
  const pend = g.phone.invites.filter((i) => i.status === 'pendente' && i.start > g.now).length;
  if (pend) out.push({ id: 'inv', emoji: '📩', text: `${pend} ${pend === 1 ? 'convite' : 'convites'} para responder`, to: 'hoje' });
  const open = (g.friends?.crises ?? []).filter((c) => c.status === 'aberta').length;
  if (open) out.push({ id: 'cri', emoji: '🆘', text: `${open} amigo(s) precisando de você`, tone: 'bad', to: 'hoje' });
  for (const p of g.people) {
    const d = nextBirthdayIn(p, g.now);
    if (d <= 7) out.push({ id: 'bd' + p.id, emoji: '🎂', text: `${shortName(p)} faz aniversário ${d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `em ${d} dias`}`, to: 'pessoas', gift: p.id });
  }
  const sum = friendsSummary(g);
  if (sum.cooling.length) out.push({ id: 'cool', emoji: '❄️', text: `${sum.cooling.slice(0, 2).map(shortName).join(', ')} ${sum.cooling.length > 1 ? 'estão' : 'está'} esfriando`, tone: 'warn', to: 'programas' });
  return out;
}

function Today({ go }: { go: (s: Sub, p?: Part) => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const others = attention(g).filter((a) => a.id !== 'cri');
  const lastSocial = Math.min(...g.people.filter(isFriendly).map((p) => daysSince(g, Math.max(p.lastContact, peekBond(g, p).last))), 99);
  const upcoming = g.phone.invites.filter((i) => i.status === 'aceito' && i.start > g.now && i.kind !== 'viagem-jogo').sort((a, b) => a.start - b.start).slice(0, 3);
  const rel = g.relationship;
  const partner = g.people.find((p) => p.id === rel.partnerId);
  const [sheet, setSheet] = useState<{ id: string; kind: 'gift' | 'pix' } | null>(null);
  return (
    <div className="stack">
      {sheet?.kind === 'gift' && <GiftModal id={sheet.id} onClose={() => setSheet(null)} onPix={() => setSheet({ id: sheet.id, kind: 'pix' })} />}
      {sheet?.kind === 'pix' && <PixModal id={sheet.id} onClose={() => setSheet(null)} onGift={() => setSheet({ id: sheet.id, kind: 'gift' })} />}
      <CrisisCards compact />
      {others.length === 0 && lastSocial <= 8 && <Notice tone="good">✅ Tudo em dia por aqui.</Notice>}
      {(others.length > 0 || lastSocial > 8) && <Card title="Precisa de atenção" aside={others.length ? `${others.length}` : undefined}>
        <div className="list">
          {others.map((a) => (
            <div key={a.id} className={`list-item small ${a.to !== 'hoje' || a.gift ? 'clickable' : ''}`} onClick={() => (a.gift ? setSheet({ id: a.gift, kind: 'gift' }) : a.to !== 'hoje' && go(a.to, a.part))}>
              <span style={{ fontSize: 20 }}>{a.emoji}</span><span className="grow">{a.text}</span>{a.gift ? <span className="chip tiny">🎁 presentear</span> : a.to !== 'hoje' && <ChevronRight size={16} />}
            </div>
          ))}
        </div>
        {lastSocial > 8 && <Notice tone="warn">Faz {lastSocial} dias sem rolê. Passou de 12, o humor cai.</Notice>}
      </Card>}
      <div className="grid g2 soc-quick">
        <button className="btn primary" onClick={() => go('programas')}>🍻 Chamar a galera</button>
        <button className="btn" onClick={() => run((s) => familyVisit(s))}>🍝 Almoço em família</button>
        <button className="btn" onClick={() => go('mais', 'conhecer')}>🤝 Conhecer gente</button>
        <button className="btn" onClick={() => go('mais', 'presentes')}>🎁 Presentes e Pix</button>
        <button className="btn" onClick={() => useNav.getState().go('telefone', 'resenha')}>💬 Abrir mensagens</button>
      </div>
      {upcoming.length > 0 && (
        <Card title="Já marcado" aside={`${upcoming.length}`}>
          {upcoming.map((i) => (
            <div key={i.id} className="list-item small">
              <span style={{ fontSize: 20 }}>{hangoutById(i.kind).emoji}</span>
              <span className="grow">{i.title}<div className="tiny muted">{fmtWeekdayDate(i.start)} às {fmtTime(i.start)}</div></span>
            </div>
          ))}
        </Card>
      )}
      <Card title="Coração" icon={<Heart size={18} />} aside={<button className="btn sm ghost" onClick={() => go('mais', 'amor')}>abrir</button>}>
        {partner
          ? <div className="row"><PersonAvatar p={partner} size="sm" /><div className="grow"><div className="small bold">{partner.name}</div><Bar value={partner.romance} tone="gold" thin /></div></div>
          : <p className="small muted" style={{ margin: 0 }}>Solteiro(a). Conheça gente nova.</p>}
      </Card>
      <FriendDebts />
    </div>
  );
}

// ---------- Pessoas: tudo numa lista só ----------

const GROUPS_ORDER: [string, Person['role'][]][] = [
  ['Família', [...FAMILY_ROLES, 'parceiro']],
  ['Amigos', ['amigo']],
  ['Conhecidos e colegas', ['conhecido', 'colega']],
  ['Rivais', ['rival']],
];

function People() {
  const g = useGame((s) => s.game)!;
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<'todos' | 'familia' | 'amigos' | 'outros'>('todos');
  const my = g.character.clubId;
  const list = g.people.filter((p) => filter === 'todos' || (filter === 'familia' ? GROUPS_ORDER[0][1].includes(p.role) : filter === 'amigos' ? p.role === 'amigo' : !GROUPS_ORDER[0][1].includes(p.role) && p.role !== 'amigo'));
  return (
    <div className="stack">
      <div className="row between wrap">
        <Seg value={filter} onChange={setFilter} options={[{ id: 'todos', label: 'Todos' }, { id: 'familia', label: 'Família' }, { id: 'amigos', label: 'Amigos' }, { id: 'outros', label: 'Outros' }]} />
        <button className="btn sm primary" onClick={() => setAdding(true)}><UserPlus size={14} /> Adicionar</button>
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
                    <div className="row between" style={{ gap: 6 }}>
                      <span className="bold small ellipsis">{shortName(p)} <span className="muted">• {roleLabel(p.role, p.gender)}</span></span>
                      {isFriendly(p) && <LevelChip lv={friendLevel(g, p)} />}
                    </div>
                    <div className="tiny muted ellipsis">{clubById(p.clubId).short}{isRival(p.clubId, my) ? ' 😈' : ''}{personCity(p, g.character.homeCityId) !== g.character.homeCityId ? ` • ${cityById(personCity(p, g.character.homeCityId)).name}` : ''}{p.inTorcida ? ' • organizada' : ''}</div>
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

// ---------- Mais: seções menos usadas ----------

const MORE: { id: Part; emoji: string; name: string; hint: string }[] = [
  { id: 'amor', emoji: '❤️', name: 'Relacionamento', hint: 'Namoro, noivado e filhos' },
  { id: 'conhecer', emoji: '🤝', name: 'Conhecer gente', hint: 'Lugares para fazer amigos' },
  { id: 'grupos', emoji: '👥', name: 'Grupos', hint: 'Churrasco e turma' },
  { id: 'torcida', emoji: '🏟️', name: 'Torcida', hint: 'Organizada e integrantes' },
  { id: 'rivalidade', emoji: '😈', name: 'Rivalidade', hint: 'Zoeira e apostas' },
  { id: 'viagem', emoji: '🚌', name: 'Viagem com a galera', hint: 'Jogos fora de casa' },
  { id: 'presentes', emoji: '🎁', name: 'Presentes e Pix', hint: 'Datas, gostos, entregas e histórico' },
  { id: 'historias', emoji: '📖', name: 'Histórias', hint: 'Piadas e linha do tempo' },
];

function More({ part, setPart }: { part: Part | null; setPart: (p: Part | null) => void }) {
  if (!part) {
    return (
      <div className="list">
        {MORE.map((m) => (
          <div key={m.id} className="list-item clickable" onClick={() => setPart(m.id)}>
            <span style={{ fontSize: 24 }}>{m.emoji}</span>
            <span className="grow"><div className="bold small">{m.name}</div><div className="tiny muted">{m.hint}</div></span>
            <ChevronRight size={18} />
          </div>
        ))}
      </div>
    );
  }
  const cur = MORE.find((m) => m.id === part)!;
  return (
    <div className="stack">
      <button className="btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setPart(null)}><ChevronLeft size={16} /> {cur.emoji} {cur.name}</button>
      {part === 'amor' && <Love />}
      {part === 'conhecer' && <Meet />}
      {part === 'grupos' && <Groups />}
      {part === 'torcida' && <Torcida />}
      {part === 'rivalidade' && <Rivalry />}
      {part === 'viagem' && <TripCrew />}
      {part === 'historias' && <Stories />}
      {part === 'presentes' && <Gifts />}
    </div>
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
      <Tip className="tiny dim">Pessoas viram amigos quando a afinidade passa de 60. Você também conhece gente no estádio, em churrascos e até discutindo com rivais. Total de contatos: {g.people.length}.</Tip>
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
        <Tip className="tiny dim">"Combinar" manda o convite pelo celular (aba Telefone). Quem topar vai para sua agenda; se você não aparecer, a amizade cai.</Tip>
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

function Gifts() {
  const [sheet, setSheet] = useState<{ id: string; kind: 'gift' | 'pix' } | null>(null);
  return (
    <>
      <GiftsPanel openGift={(id) => setSheet({ id, kind: 'gift' })} openPix={(id) => setSheet({ id, kind: 'pix' })} />
      {sheet?.kind === 'gift' && <GiftModal id={sheet.id} onClose={() => setSheet(null)} onPix={() => setSheet({ id: sheet.id, kind: 'pix' })} />}
      {sheet?.kind === 'pix' && <PixModal id={sheet.id} onClose={() => setSheet(null)} onGift={() => setSheet({ id: sheet.id, kind: 'gift' })} />}
    </>
  );
}
