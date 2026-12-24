import { useState } from 'react';
import { Tip } from '../tips';
import { Vote } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { clubById } from '../../data/clubs';
import { fmtDate, fmtDateTime } from '../../engine/time';
import { brl } from '../../engine/util';
import { isFriendly } from '../../engine/friends';
import { shortName } from '../../engine/people';
import {
  FUND_META, PLATFORMS, POOL_STAKE, PRIZES, TERM_DAYS, answerBox, askPlayer, campaign, donate, friendBet, isSocio, joinPool, nextHome, openTrainingNow, peekClubLife, platformOf, visitCT, vote, watchYouth,
  type PrizeId,
} from '../../engine/clubLife';
import { Card, Empty, Notice, SimTag, Stat } from '../components/ui';

type Part = 'eleicao' | 'vaquinha' | 'ct' | 'base' | 'camarote' | 'apostas' | 'atalhos';
const PARTS: { id: Part; label: string }[] = [
  { id: 'eleicao', label: '🗳️ Eleição' }, { id: 'vaquinha', label: '💰 Vaquinhas' }, { id: 'ct', label: '🥅 CT' }, { id: 'base', label: '💎 Base' },
  { id: 'camarote', label: '🥂 Camarote' }, { id: 'apostas', label: '🤝 Apostas e bolão' }, { id: 'atalhos', label: '🚌 Torcida e viagens' },
];

export function ClubLifeScreen() {
  const g = useGame((s) => s.game)!;
  const [part, setPart] = useState<Part>('eleicao');
  const c = peekClubLife(g);
  const club = clubById(g.character.clubId);
  if (!c) return <Empty>Carregando a vida do clube…</Empty>;
  return (
    <div className="stack">
      <div className="seg wrap" role="tablist">
        {PARTS.map((p) => <button key={p.id} className={part === p.id ? 'on' : ''} onClick={() => setPart(p.id)}>{p.label}</button>)}
      </div>
      {part === 'eleicao' && <Eleicao />}
      {part === 'vaquinha' && <Vaquinhas />}
      {part === 'ct' && <CT />}
      {part === 'base' && <Base />}
      {part === 'camarote' && <Camarote />}
      {part === 'apostas' && <Apostas />}
      {part === 'atalhos' && <Atalhos clubName={club.short} />}
    </div>
  );
}

function Eleicao() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = peekClubLife(g)!;
  const e = c.election;
  const socio = isSocio(g);
  return (
    <>
      {c.term && c.term.until > g.now && (
        <Card title="Mandato atual" icon={<Vote size={20} />} aside={`até ${fmtDate(c.term.until)}`}>
          <b>{c.term.winner.name}</b> <span className="muted small">({c.term.winner.nick})</span>
          <p className="small muted" style={{ margin: '4px 0 0' }}>{platformOf(c.term.winner.platform).emoji} {platformOf(c.term.winner.platform).name}: {platformOf(c.term.winner.platform).effect}</p>
        </Card>
      )}
      <Card title="Eleição do clube" icon={<Vote size={20} />} aside={<SimTag>simulado</SimTag>}>
        {e.phase === 'espera' && <p className="small muted">Próxima eleição: chapas aparecem em {fmtDate(e.opensAt - 14 * 86400000)} e a votação abre em {fmtDate(e.opensAt)}. Mandato de {TERM_DAYS / 365} anos. {socio ? 'Você é sócio e pode votar.' : 'Só sócio com mensalidade em dia vota (Meu Time › Ingressos › Sócio).'}</p>}
        {e.phase !== 'espera' && (
          <>
            <Notice tone={e.phase === 'votacao' ? 'good' : 'warn'}>{e.phase === 'votacao' ? `Urnas abertas até ${fmtDate(e.opensAt + 3 * 86400000)}.` : `Campanha em andamento. Votação abre ${fmtDate(e.opensAt)}.`} {!socio && 'Você não é sócio ativo: não pode votar.'}</Notice>
            <div className="grid auto-sm mt">
              {e.candidates.map((cd) => (
                <div key={cd.id} className={`tile ${e.voted === cd.id ? 'on' : ''}`}>
                  <div className="bold small">{cd.name}</div>
                  <div className="tiny muted">{cd.nick} • {cd.bio}</div>
                  <div className="small" style={{ marginTop: 6 }}>{platformOf(cd.platform).emoji} <b>{platformOf(cd.platform).name}</b></div>
                  <div className="tiny muted">{platformOf(cd.platform).promise}</div>
                  <div className="tiny gold">{platformOf(cd.platform).effect}</div>
                  <div className="row wrap mt" style={{ gap: 6 }}>
                    <button className="btn sm primary" disabled={e.phase !== 'votacao' || !socio || !!e.voted} onClick={() => run((s) => vote(s, cd.id))}>{e.voted === cd.id ? '✅ Seu voto' : 'Votar'}</button>
                    <button className="btn sm" disabled={e.campaigned >= 3} onClick={() => run((s) => campaign(s, 'rua', cd.id))}>Panfletar</button>
                  </div>
                </div>
              ))}
            </div>
            <div className="row mt"><button className="btn sm" disabled={!!e.debate} onClick={() => run((s) => campaign(s, 'debate'))}>🎤 Assistir ao debate</button></div>
          </>
        )}
      </Card>
      {c.history.length > 0 && (
        <Card title="Eleições passadas">
          {c.history.map((h) => <div key={h.t} className="small">{fmtDate(h.t)}: <b>{h.winner.name}</b> ({platformOf(h.winner.platform).name}) {h.pct.join('/')}% {h.myVote ? (h.hit ? '• você votou no vencedor ✅' : '• seu voto perdeu') : '• você não votou'}</div>)}
        </Card>
      )}
      <Tip className="tiny dim">{PLATFORMS.length} linhas de campanha possíveis; cada uma muda algo no jogo durante o mandato.</Tip>
    </>
  );
}

function Vaquinhas() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = peekClubLife(g)!;
  return (
    <>
      {!c.funds.length && <Empty>O clube abre vaquinhas de tempos em tempos (reforço, estádio, CT). Aviso chega nas notificações.</Empty>}
      {c.funds.map((f) => {
        const pct = Math.round((f.raised / f.goal) * 100);
        const d = FUND_META[f.kind];
        const open = !f.done && !f.failed;
        return (
          <Card key={f.id} title={`${d.emoji} ${f.title}`} aside={f.done ? '✅ meta batida' : f.failed ? 'encerrada' : `até ${fmtDate(f.endsAt)}`}>
            <div className="bar"><i style={{ width: `${Math.min(100, pct)}%` }} /></div>
            <div className="small">{brl(f.raised)} de {brl(f.goal)} ({pct}%) • sua doação: {brl(f.mine)}</div>
            <div className="tiny muted">Ao bater a meta: {d.effect}. Doe R$ 50 ou mais e ganhe um lembrete do clube.</div>
            {open && <div className="row wrap mt" style={{ gap: 6 }}>{[20, 50, 100, 500].map((v) => <button key={v} className="btn sm" onClick={() => run((s) => donate(s, f.id, v))}>{brl(v)}</button>)}</div>}
          </Card>
        );
      })}
    </>
  );
}

function CT() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = peekClubLife(g)!;
  const present = c.ct.until > g.now ? c.ct.present : [];
  const squad = g.league.squads[g.character.clubId] ?? [];
  return (
    <>
      <Card title="Treino aberto no CT" aside={openTrainingNow(g) ? '🟢 aberto agora' : 'quintas 9h-12h'}>
        <Tip className="small muted" style={{ marginTop: 0 }}>Veja o treino de perto e peça autógrafo ou foto. Sócio pode visitar a qualquer hora. Visitas: {c.ct.visits}.</Tip>
        <button className="btn primary" onClick={() => run((s) => visitCT(s))}>🥅 Ir ao CT</button>
      </Card>
      {present.length > 0 && (
        <Card title="No gramado agora">
          <div className="grid auto-sm">
            {present.map((x) => {
              const p = squad.find((q) => q.id === x.id);
              if (!p) return null;
              return (
                <div className="tile" key={x.id}>
                  <div className="bold small">{p.name}</div>
                  <div className="tiny muted">{p.pos} • camisa {p.number} • nível {p.overall}</div>
                  <div className="row wrap mt" style={{ gap: 6 }}>
                    <button className="btn sm" disabled={x.asked} onClick={() => run((s) => askPlayer(s, p.id, 'autografo'))}>✍️ Autógrafo</button>
                    <button className="btn sm" disabled={x.asked} onClick={() => run((s) => askPlayer(s, p.id, 'foto'))}>🤳 Foto</button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
      <Card title="Meus autógrafos e fotos" aside={`${c.autos.length} jogadores`}>
        {!c.autos.length ? <p className="small muted">Nada ainda. Vá ao CT.</p> : c.autos.map((a) => <div className="small" key={a.playerId}>✍️ {a.name} ×{a.count}{a.photo ? ' 🤳' : ''} <span className="tiny dim">{fmtDate(a.t)}</span></div>)}
      </Card>
    </>
  );
}

function Base() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = peekClubLife(g)!;
  return (
    <>
      <Card title="Ver a base (Sub-20)" aside={`${c.youth.seen} jogos vistos`}>
        <Tip className="small muted" style={{ marginTop: 0 }}>Jogos da base têm entrada franca. Com olho bom você acha a joia antes de todo mundo e acompanha até o profissional.</Tip>
        <button className="btn primary" onClick={() => run((s) => watchYouth(s))}>💎 Ver jogo da base</button>
      </Card>
      <Card title="Minhas joias">
        {!c.youth.joias.length ? <p className="small muted">Nenhuma ainda.</p> : c.youth.joias.map((j) => (
          <div key={j.id} className="small" style={{ marginBottom: 6 }}>
            <b>{j.name}</b> • {j.pos} • {j.age} anos • nível {j.overall} {j.status === 'base' ? `(potencial ${j.potential >= 88 ? 'altíssimo' : 'alto'})` : `— ${j.note}`}
            <div className="tiny dim">visto em {fmtDate(j.since)}</div>
          </div>
        ))}
      </Card>
    </>
  );
}

function Camarote() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = peekClubLife(g)!;
  return (
    <>
      <Card title="Convites de camarote" aside={`networking: ${c.box.points} pts`}>
        {!g.job && <Notice tone="warn">Convites chegam para quem trabalha.</Notice>}
        {!c.box.invites.length && <p className="small muted">Nenhum convite ainda. Empresas parceiras convidam de tempos em tempos.</p>}
        {c.box.invites.map((i) => {
          const f = g.league.fixtures.find((x) => x.id === i.fixtureId);
          return (
            <div key={i.id} className="tile" style={{ marginBottom: 8 }}>
              <div className="bold small">{i.company}</div>
              <div className="tiny muted">{i.host} • {f ? `${clubById(f.home).short} x ${clubById(f.away).short}, ${fmtDateTime(f.kickoff)}` : ''}</div>
              <div className="small">{{ aberto: 'Aguardando sua resposta', aceito: '✅ Aceito: ingresso em Ingressos', recusado: 'Recusado', usado: '🥂 Você foi', perdido: 'Perdido' }[i.status]}</div>
              {i.status === 'aberto' && <div className="row mt" style={{ gap: 6 }}><button className="btn sm primary" onClick={() => run((s) => answerBox(s, i.id, true))}>Aceitar</button><button className="btn sm" onClick={() => run((s) => answerBox(s, i.id, false))}>Recusar</button></div>}
            </div>
          );
        })}
      </Card>
      <Card title="Contatos do camarote">
        {!c.box.contacts.length ? <p className="small muted">Vá a um jogo no camarote para conhecer gente.</p> : c.box.contacts.map((x) => <div className="small" key={x.name}>🤝 {x.name}, {x.role} ({x.company}) • nível {x.lvl}</div>)}
        <Tip className="tiny dim">Com 3 pontos: possível reajuste. Com 6: indicação de freela.</Tip>
      </Card>
    </>
  );
}

function Apostas() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = peekClubLife(g)!;
  const f = nextHome(g);
  const [prize, setPrize] = useState<PrizeId>('cerveja');
  const [hg, setHg] = useState(2);
  const [ag, setAg] = useState(0);
  const rivals = g.people.filter((p) => isFriendly(p) && p.clubId !== g.character.clubId);
  const pool = c.pool;
  return (
    <>
      <Card title="Aposta de amizade" aside={f ? `${clubById(f.home).short} x ${clubById(f.away).short}` : 'sem jogo'}>
        <Tip className="small muted" style={{ marginTop: 0 }}>Aposte uma prenda com um amigo de outro time. Se seu time ganhar, ele paga; se perder, é você. Empate anula.</Tip>
        <div className="row wrap" style={{ gap: 6 }}>{PRIZES.map((z) => <button key={z.id} className={`btn sm ${prize === z.id ? 'primary' : ''}`} onClick={() => setPrize(z.id)}>{z.emoji} {z.name}{z.cost ? ` (${brl(z.cost)})` : ''}</button>)}</div>
        {!rivals.length && <p className="small muted mt">Nenhum amigo de outro time. Adicione em Social.</p>}
        <div className="grid auto-sm mt">
          {rivals.slice(0, 12).map((p) => {
            const done = c.bets.some((b) => b.personId === p.id && b.fixtureId === f?.id);
            return <div key={p.id} className="tile"><div className="bold small">{shortName(p)}</div><div className="tiny muted">torce pelo {p.clubId ? clubById(p.clubId).short : 'outro time'}</div><button className="btn sm mt" disabled={done || !f} onClick={() => run((s) => friendBet(s, p.id, prize))}>{done ? 'Apostado' : 'Apostar'}</button></div>;
          })}
        </div>
      </Card>
      <Card title="Bolão da firma" aside={`${brl(POOL_STAKE)} por cabeça`}>
        {pool ? <p className="small">Seu palpite: <b>{pool.hg} x {pool.ag}</b> • {pool.mates} colegas • pote {brl((pool.mates + 1) * pool.stake + pool.carry)}</p> : (
          <>
            <p className="small muted" style={{ marginTop: 0 }}>Crave o placar do próximo jogo. {c.poolCarry ? `Pote acumulado: ${brl(c.poolCarry)}.` : ''}{f ? ` ${clubById(f.home).short} x ${clubById(f.away).short}` : ''}</p>
            <div className="row" style={{ gap: 6, alignItems: 'center' }}>
              <input type="number" min={0} max={9} value={hg} onChange={(e) => setHg(Number(e.target.value))} style={{ width: 56 }} /> x
              <input type="number" min={0} max={9} value={ag} onChange={(e) => setAg(Number(e.target.value))} style={{ width: 56 }} />
              <button className="btn sm primary" onClick={() => run((s) => joinPool(s, hg, ag))}>Entrar no bolão</button>
            </div>
          </>
        )}
      </Card>
    </>
  );
}

function Atalhos({ clubName }: { clubName: string }) {
  const nav = useNav();
  const items: { t: string; d: string; go: () => void }[] = [
    { t: '🥁 Ensaio da bateria e mosaico', d: `Ensaios, oficinas, mosaico e esquenta da torcida do ${clubName}.`, go: () => nav.go('time', 'torcida') },
    { t: '🚌 Caravana para jogo fora', d: 'Alugue o ônibus, abra a lista, convide a galera e organize paradas.', go: () => nav.go('viagens', 'caravana') },
    { t: '🏛️ Estádios históricos', d: 'Roteiro pelos estádios que marcaram o futebol do país.', go: () => nav.go('viagens', 'tour') },
    { t: '🎟️ Cambista ou fila', d: 'Ingresso esgotado? Negocie com cuidado ou entre na fila virtual.', go: () => nav.go('time', 'ingressos') },
    { t: '💳 Sócio-torcedor', d: 'Planos, pontos e benefícios.', go: () => nav.go('time', 'socio') },
  ];
  return <div className="stack">{items.map((i) => <Card key={i.t} title={i.t} onClick={i.go}><p className="small muted" style={{ margin: 0 }}>{i.d}</p></Card>)}</div>;
}

export { Stat };
