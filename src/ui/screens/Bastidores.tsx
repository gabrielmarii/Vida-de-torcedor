// Bastidores: sorteio dos grupos ao vivo, VAR polêmico e tapetão, prêmios do ano. Motor em engine/bastidores.ts.
import { useEffect, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import {
  DRAW_NAME, drawGroups, drawInfo, ensureBastidores, polemicFixture, reactPolemic, voteAward, watchCeremony, watchDraw,
  type Award, type Draw, type Polemic,
} from '../../engine/bastidores';
import { fmtDate, fmtDateTime } from '../../engine/time';
import { Card, Modal, Notice, Seg } from '../components/ui';
import '../bastidores.css';

type Page = 'sorteio' | 'var' | 'premios';

export function BastidoresScreen() {
  const g = useGame((s) => s.game)!;
  const b = ensureBastidores(structuredClone(g));
  const [page, setPage] = useState<Page>('sorteio');
  const open = b.polemics.filter((p) => p.tribunal === 'aberto').length;
  return (
    <div className="stack">
      <Card title="Bastidores do futebol" icon="🎬">
        <div className="small muted">O que rola fora de campo e que o torcedor vive: sorteio dos grupos, lances do VAR, tapetão e prêmios.</div>
        {open > 0 && <Notice tone="warn">⚖️ {open} caso(s) no tribunal esperando julgamento.</Notice>}
      </Card>
      <Seg options={[{ id: 'sorteio', label: '🎲 Sorteio' }, { id: 'var', label: '📺 VAR e tapetão' }, { id: 'premios', label: '🏅 Prêmios' }]} value={page} onChange={setPage} />
      {page === 'sorteio' && <Sorteios />}
      {page === 'var' && <Polemicas />}
      {page === 'premios' && <Premios />}
      {b.log.length > 0 && <Card title="Diário dos bastidores" icon="📒"><div className="stack" style={{ gap: 2 }}>{b.log.slice(0, 8).map((l, i) => <div key={i} className="tiny">{l.emoji} <span className="muted">{fmtDateTime(l.t)}</span> • {l.text}</div>)}</div></Card>}
    </div>
  );
}

// ---------- Sorteio ----------

function Sorteios() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const b = ensureBastidores(structuredClone(g));
  const [show, setShow] = useState<string | null>(null);
  if (!b.draws.length) return <Card><p className="small muted">Nenhum sorteio por perto. Quando seu time estiver numa fase de grupos (Libertadores, Sul-Americana ou Mundial de Clubes), o sorteio aparece aqui cerca de 10 dias antes.</p></Card>;
  return (
    <div className="stack">
      {b.draws.map((d) => {
        const nm = DRAW_NAME[d.comp];
        const live = g.now >= d.at && g.now <= d.at + 3 * 3600000;
        const started = g.now >= d.at;
        return (
          <Card key={d.id} title={`${nm.emoji} Sorteio da ${nm.name} ${d.season}`} aside={<span className="tiny muted">{live ? '🔴 AO VIVO' : fmtDateTime(d.at)}</span>}>
            {!started && <p className="small muted">Começa {fmtDateTime(d.at)}. Volte na hora para ver ao vivo.</p>}
            {started && !d.watched && !d.auto && <p className="small muted">{live ? 'Está rolando agora! Dá para acompanhar pela TV.' : 'O sorteio já passou, mas dá para ver a reprise.'}</p>}
            {(d.watched || d.auto) && d.tag && <p className="small">Seu time caiu no <b>grupo {d.group}</b>: {d.tag === 'grupo-da-morte' ? '💀 grupo da morte' : d.tag === 'grupo-facil' ? '😎 grupo mais leve' : '⚖️ grupo equilibrado'}.{d.rivalId ? ` Com ${clubById(d.rivalId).short} no caminho!` : ''}</p>}
            <div className="row wrap mt" style={{ gap: 8 }}>
              {started && !d.watched && <button className="btn primary" onClick={() => { if (run((s) => watchDraw(s, d.id))) setShow(d.id); }}>{live ? '📺 Ver ao vivo' : '📺 Ver reprise'}</button>}
              {(d.watched || d.auto) && <button className="btn" onClick={() => setShow(d.id)}>Ver os grupos</button>}
            </div>
          </Card>
        );
      })}
      {show && <DrawModal draw={b.draws.find((d) => d.id === show)!} animate={!!b.draws.find((d) => d.id === show)?.watched && g.now - b.draws.find((d) => d.id === show)!.at < 30 * 86400000} onClose={() => setShow(null)} />}
    </div>
  );
}

function DrawModal({ draw, animate, onClose }: { draw: Draw; animate: boolean; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const groups = drawGroups(g, draw.comp) ?? {};
  const letters = Object.keys(groups);
  const pots = Math.max(0, ...letters.map((l) => groups[l].length));
  const total = pots * letters.length;
  const [n, setN] = useState(animate ? 0 : total);
  useEffect(() => {
    if (n >= total) return;
    const t = setTimeout(() => setN((x) => x + 1), 650);
    return () => clearTimeout(t);
  }, [n, total]);
  const info = drawInfo(g, draw);
  const my = g.character.clubId;
  // ordem do sorteio: pote por pote, grupo por grupo
  const shown = (li: number, pi: number) => pi * letters.length + li < n;
  const justNow = n - 1;
  return (
    <Modal title={`${DRAW_NAME[draw.comp].emoji} Sorteio ${DRAW_NAME[draw.comp].name}`} onClose={onClose} wide>
      <div className="bs-groups">
        {letters.map((l, li) => (
          <div key={l} className={`bs-group ${l === draw.group ? 'me' : ''}`}>
            <h4>Grupo {l}</h4>
            {Array.from({ length: pots }).map((_, pi) => {
              const id = groups[l][pi];
              const on = shown(li, pi) && id;
              return <div key={pi} className={`bs-slot ${on && pi * letters.length + li === justNow ? 'new' : ''} ${id === my ? 'mine' : ''}`}>{on ? `${clubById(id)?.short ?? id}` : '—'}</div>;
            })}
          </div>
        ))}
      </div>
      {n >= total && (
        <Notice tone={info.tag === 'grupo-da-morte' ? 'bad' : info.tag === 'grupo-facil' ? 'good' : 'warn'}>
          {info.tag === 'grupo-da-morte' ? '💀 Grupo da morte: os adversários são mais fortes que a média.' : info.tag === 'grupo-facil' ? '😎 Grupo mais leve que a média do sorteio.' : '⚖️ Grupo equilibrado.'}
          {info.rivalId ? ` ${clubById(info.rivalId).name} é rival: prepare a resenha.` : ''}
        </Notice>
      )}
      {n < total && <button className="btn mt" onClick={() => setN(total)}>Pular animação</button>}
    </Modal>
  );
}

// ---------- VAR e tapetão ----------

const VERDICT = { 'erro-claro': 'Erro claro de arbitragem', discutivel: 'Lance discutível', certo: 'Decisão correta pelo regulamento' } as const;
const TRIB: Record<string, string> = { aberto: '⚖️ No tribunal', arquivado: '📁 Recurso arquivado', multa: '💸 Arquivado e clube multado', ganho: '🎉 Pontos ganhos no tapetão', perdido: '😱 Pontos perdidos no tapetão', nenhum: '' };

function Polemicas() {
  const g = useGame((s) => s.game)!;
  const b = ensureBastidores(structuredClone(g));
  if (!b.polemics.length) return <Card><p className="small muted">Nenhum lance polêmico ainda. Em cerca de 3 a cada 10 jogos do seu time o VAR dá o que falar: o lance aparece no ao vivo e vira debate aqui.</p></Card>;
  return <div className="stack">{b.polemics.slice(0, 10).map((p) => <PolemicCard key={p.id} p={p} />)}</div>;
}

function PolemicCard({ p }: { p: Polemic }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const f = polemicFixture(g, p);
  const title = f ? `${clubById(f.home).short} ${f.played ? `${f.hg} x ${f.ag}` : 'x'} ${clubById(f.away).short}` : 'Jogo';
  return (
    <div className={`bs-pol ${p.heat >= 70 ? 'hot' : ''}`}>
      <div className="row" style={{ justifyContent: 'space-between' }}><b>{p.label}</b><span className="tiny muted">{fmtDate(p.t)}</span></div>
      <div className="small">{title}{f?.tapetao ? ` • 🧾 placar alterado no tribunal` : ''}</div>
      <div className="small muted mt">{p.hurt === 'meu' ? 'Seu time foi prejudicado.' : 'A decisão ajudou o seu time.'} Temperatura da polêmica: {p.heat}/100.</div>
      {p.known && <div className="small mt">🎙️ Veredito: <b>{VERDICT[p.verdict]}</b>.</div>}
      {p.hurt === 'meu' && <div className="tiny muted">Pressão da torcida: {p.pressure}/100</div>}
      {p.tribunal && p.tribunal !== 'nenhum' && <div className="small mt">{TRIB[p.tribunal]}{p.tribunal === 'aberto' && p.judgeAt ? ` • julgamento em ${fmtDate(p.judgeAt)}` : ''} {p.by === 'rival' ? '(recurso do rival)' : p.by === 'meu' ? '(recurso do seu clube)' : ''}</div>}
      <div className="row wrap mt" style={{ gap: 8 }}>
        {!p.vented && <button className="btn" onClick={() => run((s) => reactPolemic(s, p.id, 'desabafar'))}>{p.hurt === 'meu' ? '😤 Desabafar no grupo' : '😅 Admitir no grupo'}</button>}
        {!p.known && <button className="btn" onClick={() => run((s) => reactPolemic(s, p.id, 'debate'))}>📺 Ver debate (35 min)</button>}
        {p.hurt === 'meu' && !p.tribunal && <button className="btn primary" onClick={() => run((s) => reactPolemic(s, p.id, 'pressionar'))}>✍️ Assinar e subir a hashtag</button>}
      </div>
      {p.hurt === 'meu' && !p.tribunal && p.res !== 'V' && <div className="tiny muted mt">Se a pressão e o erro forem grandes, o clube pode recorrer ao tribunal em 2 dias.</div>}
    </div>
  );
}

// ---------- Prêmios ----------

function Premios() {
  const g = useGame((s) => s.game)!;
  const b = ensureBastidores(structuredClone(g));
  if (!b.awards.length) return <Card><p className="small muted">Os prêmios do ano abrem quando a temporada fecha: você vota no craque e na revelação, e a cerimônia revela os vencedores.</p><div className="tiny muted mt">Votos certos: {b.stats.votosCertos}</div></Card>;
  return <div className="stack">{b.awards.map((a) => <AwardCard key={a.id} a={a} />)}</div>;
}

function AwardCard({ a }: { a: Award }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const started = g.now >= a.at;
  return (
    <Card title={`🏅 Prêmios da temporada ${a.season}`} aside={<span className="tiny muted">{a.revealed ? 'encerrada' : `cerimônia ${fmtDateTime(a.at)}`}</span>}>
      {a.cats.map((c) => (
        <div key={c.id} className="mt">
          <div className="bold small">{c.name}</div>
          {c.cands.map((p) => {
            const win = a.revealed && c.winner === p.name;
            return (
              <button key={p.name} className={`bs-cand ${c.vote === p.name ? 'on' : ''} ${win ? 'win' : ''}`} disabled={a.revealed || c.id === 'artilheiro'} onClick={() => run((s) => voteAward(s, a.id, c.id, p.name))}>
                <span className="grow">{win ? '🏆 ' : ''}<b>{p.name}</b> <span className="muted">• {clubById(p.clubId).short} • {p.pos} • {p.age} anos</span></span>
                <span className="tiny">{p.goals} gols • {p.overall}{c.vote === p.name ? ' ✅ seu voto' : ''}</span>
              </button>
            );
          })}
        </div>
      ))}
      {!a.revealed && <p className="tiny muted mt">Seu voto conta como o voto da torcida. Quanto mais forte o candidato, mais chance de vencer.</p>}
      <div className="row wrap mt" style={{ gap: 8 }}>
        {started && !a.watched && <button className="btn primary" onClick={() => run((s) => watchCeremony(s, a.id))}>📺 Assistir à cerimônia (1h)</button>}
        {a.revealed && a.hits > 0 && <span className="small">Você acertou {a.hits} voto(s)! 🎯</span>}
      </div>
    </Card>
  );
}
