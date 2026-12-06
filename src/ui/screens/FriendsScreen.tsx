import { useState } from 'react';
import { Users } from 'lucide-react';
import './friends.css';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { cityById } from '../../data/cities';
import { clubById } from '../../data/clubs';
import { venueOf } from '../../engine/world';
import { DAY, fmtDate, fmtWeekdayDate, fmtTime } from '../../engine/time';
import { brl } from '../../engine/util';
import { talk } from '../../engine/actions';
import { shortName } from '../../engine/people';
import {
  LEVELS, TAUNTS, betNext, callCrew, collectDebt, daysSince, friendDebts, friendLevel, friendsSummary, isFriendly, levelDef, levelProgress, makeUp, payDebt, peekBond, taunt,
} from '../../engine/friends';
import { CRISIS, answerCrisis } from '../../engine/friendsCrises';
import type { Person } from '../../engine/types';
import { Bar, Card, Crest, Empty, Meter, Modal, Notice, PersonAvatar, Seg } from '../components/ui';

type Part = 'galera' | 'rivalidade' | 'viagem' | 'historia';

export function FriendsScreen() {
  const nav = useNav();
  const [part, setPart] = useState<Part>((nav.params.part as Part) ?? 'galera');
  return (
    <div className="stack friends">
      <Seg value={part} onChange={setPart} options={[{ id: 'galera', label: '🤝 Galera' }, { id: 'rivalidade', label: '😈 Rivalidade' }, { id: 'viagem', label: '🚌 Viagem' }, { id: 'historia', label: '📖 Histórias' }]} />
      {part === 'galera' && <Crew />}
      {part === 'rivalidade' && <Rivalry />}
      {part === 'viagem' && <TripCrew />}
      {part === 'historia' && <Stories />}
    </div>
  );
}

export function LevelChip({ lv }: { lv: number }) {
  const d = levelDef(lv);
  return <span className={`chip fr-lv fr-lv${lv}`}>{d.emoji} {d.name}</span>;
}

// ---------- Crises abertas (também usadas no Início) ----------

export function CrisisCards({ compact = false }: { compact?: boolean }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const open = (g.friends?.crises ?? []).filter((c) => c.status === 'aberta');
  if (!open.length) return null;
  return (
    <>
      {open.map((c) => {
        const p = g.people.find((x) => x.id === c.personId);
        if (!p) return null;
        const def = CRISIS[c.kind];
        const left = Math.max(0, Math.ceil((c.expires - g.now) / (60 * 60000)));
        return (
          <Card key={c.id} className="fr-crisis" title={<span>{def.emoji} {shortName(p)}: {def.title}</span>} aside={<span className="tiny muted">some em {left}h</span>}>
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <PersonAvatar p={p} size="sm" />
              <p className="small grow" style={{ margin: 0 }}>{def.text(p, c)}</p>
            </div>
            <div className="row wrap mt">
              {def.opts.map((o) => <button key={o.id} className="btn sm" title={o.hint} onClick={() => run((s) => answerCrisis(s, c.id, o.id))}>{o.label}</button>)}
            </div>
            {!compact && <div className="tiny muted mt">{def.opts.map((o) => `${o.label}: ${o.hint}`).join(' • ')}</div>}
          </Card>
        );
      })}
    </>
  );
}

// ---------- Dívidas entre amigos (também usadas em Finanças) ----------

export function FriendDebts() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const debts = friendDebts(g);
  if (!debts.length) return null;
  return (
    <Card title="Entre amigos" aside={<span className="tiny muted">empréstimos</span>}>
      <div className="list">
        {debts.map((d) => (
          <div key={d.person.id} className="list-item">
            <PersonAvatar p={d.person} size="sm" />
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="small bold ellipsis">{shortName(d.person)}</div>
              <div className={`tiny ${d.iOwe > 0 ? 'bad' : 'good'}`}>{d.iOwe > 0 ? `Você deve ${brl(d.iOwe)}` : `Te deve ${brl(d.owesMe)}`} • há {d.days} dia(s){d.iOwe > 0 && d.days > 21 ? ' ⚠️ atrasado' : ''}</div>
            </div>
            {d.iOwe > 0
              ? <button className="btn sm primary" onClick={() => run((s) => payDebt(s, d.person.id))}>Pagar</button>
              : <button className="btn sm" onClick={() => run((s) => collectDebt(s, d.person.id))}>Cobrar</button>}
          </div>
        ))}
      </div>
      <p className="tiny dim">Dívida em dia fortalece a amizade. Passou de 45 dias, vira calote e a mágoa aparece.</p>
    </Card>
  );
}

// ---------- Galera ----------

function Crew() {
  const g = useGame((s) => s.game)!;
  const nav = useNav();
  const [open, setOpen] = useState<string | null>(null);
  const sum = friendsSummary(g);
  const list = [...sum.list].sort((a, b) => peekBond(g, b).depth - peekBond(g, a).depth);
  const lastSocial = Math.min(...g.people.filter((p) => isFriendly(p)).map((p) => daysSince(g, Math.max(p.lastContact, peekBond(g, p).last))), 99);
  return (
    <>
      <Card title="Sua galera" icon={<Users size={20} />} aside={<span className="tiny muted">{list.length} pessoas</span>}>
        <div className="row wrap" style={{ gap: 6 }}>
          {LEVELS.map((l, i) => <span key={l.id} className={`chip fr-lv fr-lv${l.id}`}>{l.emoji} {l.name}: {sum.byLevel[i]}</span>)}
        </div>
        {lastSocial > 8 && <Notice tone="warn">Faz {lastSocial} dias sem rolê ou resenha. Passou de 12 dias, o humor começa a cair. Chame a galera!</Notice>}
        {sum.cooling.length > 0 && (
          <div className="mt">
            <div className="small bold">Esfriando ❄️</div>
            <div className="row wrap" style={{ gap: 6 }}>
              {sum.cooling.slice(0, 4).map((p) => (
                <button key={p.id} className="chip" onClick={() => nav.go('social', 'programas', { who: p.id })}>{p.emoji} {shortName(p)} • {daysSince(g, peekBond(g, p).last)}d sem rolê</button>
              ))}
            </div>
          </div>
        )}
        <p className="tiny dim">A amizade sobe com o que vocês vivem juntos: rolês, jogos, viagens, ajuda em hora ruim e papo em dia. Some por mais de 3 semanas e ela esfria. Quanto mais fundo, mais favores o amigo faz por você.</p>
      </Card>
      <CrisisCards />
      <FriendDebts />
      <Card title="Amizades" aside={<span className="tiny muted">toque para abrir</span>}>
        {list.length === 0 && <Empty>Conheça pessoas em Social › Conhecer gente.</Empty>}
        <div className="list">
          {list.map((p) => <FriendRow key={p.id} p={p} onOpen={() => setOpen(p.id)} />)}
        </div>
      </Card>
      {open && <FriendModal id={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function FriendRow({ p, onOpen }: { p: Person; onOpen: () => void }) {
  const g = useGame((s) => s.game)!;
  const b = peekBond(g, p);
  const pr = levelProgress(g, p);
  return (
    <div className="list-item clickable" onClick={onOpen}>
      <PersonAvatar p={p} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="row between" style={{ gap: 6 }}>
          <span className="bold small ellipsis">{shortName(p)}</span>
          <LevelChip lv={pr.lv} />
        </div>
        <div className="tiny muted ellipsis">🍻 {b.hangouts} • 🏟️ {b.games} • ✈️ {b.trips} • 🤝 {b.helped}{b.iOwe > 0 ? ' • você deve' : ''}{b.owesMe > 0 ? ' • te deve' : ''}{b.grudge >= 25 ? ' • 😤 magoado(a)' : ''}</div>
        <Bar value={pr.pct} thin tone="gold" />
        <div className="tiny dim">{pr.next ? `Próximo: ${pr.next.emoji} ${pr.next.name}${pr.capped ? ' (aguardando afinidade subir)' : ''}` : 'Nível máximo'}</div>
      </div>
    </div>
  );
}

function FriendModal({ id, onClose }: { id: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const nav = useNav();
  const p = g.people.find((x) => x.id === id);
  if (!p) return null;
  const b = peekBond(g, p);
  const lv = friendLevel(g, p);
  const mine = p.clubId === g.character.clubId;
  return (
    <Modal title={`${p.emoji} ${p.name}`} onClose={onClose}>
      <div className="row">
        <PersonAvatar p={p} size="lg" />
        <div className="grow">
          <LevelChip lv={lv} />
          <div className="row small mt" style={{ gap: 6 }}><Crest clubId={p.clubId} size={20} /> {clubById(p.clubId).name}{mine ? '' : ' (outro time)'}</div>
          <div className="tiny muted">{p.trait} • amigos desde {fmtDate(b.since)}</div>
        </div>
      </div>
      <div className="grid g2 mt">
        <Meter label="Profundidade" value={b.depth} tone="gold" />
        <Meter label="Confiança" value={b.trust} />
        <Meter label="Afinidade" value={p.affinity} />
        <Meter label="Mágoa" value={b.grudge} tone="inverse" />
      </div>
      <div className="row wrap mt" style={{ gap: 6 }}>
        <button className="btn primary" onClick={() => { onClose(); nav.go('social', 'programas', { who: p.id }); }}>🍻 Chamar para um rolê</button>
        <button className="btn" onClick={() => run((s) => talk(s, p.id))}>💬 Bater papo</button>
        <button className="btn" onClick={() => { onClose(); nav.go('social', 'amizades', { part: 'viagem', who: p.id }); }}>🚌 Chamar para viajar</button>
        {b.grudge >= 8 && <button className="btn" onClick={() => run((s) => makeUp(s, p.id))}>🕊️ Fazer as pazes</button>}
        {b.iOwe > 0 && <button className="btn" onClick={() => run((s) => payDebt(s, p.id))}>💸 Pagar {brl(b.iOwe)}</button>}
        {b.owesMe > 0 && <button className="btn" onClick={() => run((s) => collectDebt(s, p.id))}>🧾 Cobrar {brl(b.owesMe)}</button>}
      </div>
      {b.jokes.length > 0 && (
        <div className="mt"><div className="small bold">Piadas internas</div>{b.jokes.map((j) => <div key={j} className="tiny">😂 {j}</div>)}</div>
      )}
      <div className="mt">
        <div className="small bold">O que cada nível libera</div>
        {LEVELS.map((l) => <div key={l.id} className={`tiny fr-perk ${lv >= l.id ? 'on' : ''}`}>{lv >= l.id ? '✅' : '🔒'} {l.emoji} <b>{l.name}</b>: {l.perk}</div>)}
      </div>
    </Modal>
  );
}

// ---------- Rivalidade ----------

function Rivalry() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const my = g.character.clubId;
  const rivals = g.people.filter((p) => isFriendly(p) && p.clubId !== my).sort((a, b) => peekBond(g, b).z.heat - peekBond(g, a).z.heat);
  const next = g.league.fixtures.filter((f) => !f.played && (f.home === my || f.away === my) && f.kickoff > g.now).sort((a, b) => a.kickoff - b.kickoff)[0];
  const [stake, setStake] = useState(50);
  const today = Math.floor(g.now / DAY);
  return (
    <>
      <Card title="Placar da zoeira 😈" aside={<span className="tiny muted">contra amigos de outros times</span>}>
        <p className="tiny dim">Cada jogo do seu time contra o clube deles entra no placar. Zoar demais esquenta o clima: com a zoeira lá em cima, qualquer exagero vira briga e a amizade cai. Amigos "Resenha boa" aguentam melhor.</p>
        {next && <div className="small">Próximo jogo: <b>{clubById(next.home).short} x {clubById(next.away).short}</b> • {fmtWeekdayDate(next.kickoff)} {fmtTime(next.kickoff)}</div>}
        <div className="row small mt" style={{ gap: 6 }}>Aposta: {[20, 50, 100, 200].map((v) => <button key={v} className={`chip ${stake === v ? 'on' : ''}`} onClick={() => setStake(v)}>{brl(v)}</button>)}</div>
      </Card>
      {rivals.length === 0 && <Empty>Você só tem amigos do seu time. Conheça torcedores rivais para ter zoeira de verdade.</Empty>}
      {rivals.map((p) => {
        const b = peekBond(g, p);
        const used = g.counters['zoa-' + p.id] === today;
        const bet = next && g.counters[`aposta-${p.id}-${next.id}`];
        return (
          <Card key={p.id} title={<span>{p.emoji} {shortName(p)} <span className="muted tiny">• {clubById(p.clubId).short}</span></span>} aside={<LevelChip lv={friendLevel(g, p)} />}>
            <div className="row between small">
              <span>Seu time x {clubById(p.clubId).short}: <b className="good">{b.z.w}V</b> <b>{b.z.d}E</b> <b className="bad">{b.z.l}D</b></span>
              <span className="tiny muted">{p.trait}</span>
            </div>
            <Meter label="Temperatura da zoeira" value={b.z.heat} tone="inverse" />
            <div className="row wrap mt" style={{ gap: 6 }}>
              {TAUNTS.map((t) => <button key={t.id} className="btn sm" disabled={used} title={t.desc} onClick={() => run((s) => taunt(s, p.id, t.id))}>{t.emoji} {t.label}</button>)}
              <button className="btn sm" disabled={!next || !!bet} onClick={() => run((s) => betNext(s, p.id, stake))}>{bet ? `💸 Apostado ${brl(Number(bet))}` : `💸 Apostar ${brl(stake)}`}</button>
            </div>
            {used && <div className="tiny muted mt">Já zoou hoje. Amanhã tem mais.</div>}
          </Card>
        );
      })}
    </>
  );
}


// ---------- Viagem com a galera ----------

function TripCrew() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const nav = useNav();
  const my = g.character.clubId;
  const fixtures = g.league.fixtures.filter((f) => !f.played && f.away === my && f.kickoff > g.now + DAY && venueOf(f).cityId !== g.character.homeCityId).sort((a, b) => a.kickoff - b.kickoff).slice(0, 5);
  const [fid, setFid] = useState<string>(fixtures[0]?.id ?? '');
  const [who, setWho] = useState<string[]>(nav.params.who ? [nav.params.who] : []);
  const candidates = g.people.filter((p) => isFriendly(p) && friendLevel(g, p) >= 2 && p.role !== 'rival').sort((a, b) => peekBond(g, b).depth - peekBond(g, a).depth);
  const crew = g.friends?.crews?.[fid] ?? [];
  const f = fixtures.find((x) => x.id === fid);
  return (
    <>
      <Card title="Viajar com a galera 🚌" aside={<span className="tiny muted">jogos fora de casa</span>}>
        {fixtures.length === 0 ? <Empty>Sem jogos fora de casa por perto. Quando tiver, chame a galera aqui.</Empty> : (
          <>
            <div className="row wrap" style={{ gap: 6 }}>
              {fixtures.map((x) => <button key={x.id} className={`chip ${fid === x.id ? 'on' : ''}`} onClick={() => setFid(x.id)}>{clubById(x.home).short} x {clubById(x.away).short} • {cityById(venueOf(x).cityId).name} • {fmtDate(x.kickoff)}</button>)}
            </div>
            <div className="small mt">Quem você quer chamar?</div>
            <div className="row wrap" style={{ gap: 6 }}>
              {candidates.length === 0 && <span className="tiny muted">Só amigos a partir de "Colega de resenha" topam viajar.</span>}
              {candidates.map((p) => {
                const on = who.includes(p.id);
                const in_ = crew.includes(p.id);
                return <button key={p.id} className={`chip ${on || in_ ? 'on' : ''}`} disabled={in_} onClick={() => setWho(on ? who.filter((x) => x !== p.id) : [...who, p.id])}>{p.emoji} {shortName(p)} {levelDef(friendLevel(g, p)).emoji}{in_ ? ' ✅' : ''}</button>;
              })}
            </div>
            <div className="row wrap mt">
              <button className="btn primary" disabled={!who.length || !fid} onClick={() => { if (run((s) => callCrew(s, fid, who))) setWho([]); }}>📱 Chamar a galera</button>
              {crew.length > 0 && f && <button className="btn" onClick={() => nav.go('viagens', 'planejar', { fixture: fid, companion: crew.join(',') })}>✈️ Planejar viagem com {crew.length} amigo(s)</button>}
            </div>
            <p className="tiny dim">Cada amigo decide sozinho: quanto mais próximo, mais fácil topar. Quem for com você vira história (e amizade mais funda). Perrengues e rachas de conta aparecem na estrada.</p>
          </>
        )}
      </Card>
    </>
  );
}

// ---------- Histórias ----------

function Stories() {
  const g = useGame((s) => s.game)!;
  const log = g.friends?.log ?? [];
  const jokes = g.people.flatMap((p) => peekBond(g, p).jokes.map((j) => ({ p, j })));
  return (
    <>
      <Card title="Piadas internas 😂">
        {jokes.length === 0 && <Empty>Rolês, viagens e zoeira criam piadas que só a galera entende.</Empty>}
        <div className="list">{jokes.slice(0, 10).map(({ p, j }, i) => <div key={i} className="list-item small"><PersonAvatar p={p} size="sm" /><span className="grow">{j}<div className="tiny muted">com {shortName(p)}</div></span></div>)}</div>
      </Card>
      <Card title="Linha do tempo">
        {log.length === 0 && <Empty>Nada por aqui ainda.</Empty>}
        <div className="list">{log.slice(0, 15).map((l, i) => <div key={i} className="list-item small"><span style={{ fontSize: 20 }}>{l.emoji}</span><span className="grow">{l.text}<div className="tiny muted">{fmtDate(l.t)}</div></span></div>)}</div>
      </Card>
    </>
  );
}
