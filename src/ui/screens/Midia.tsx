import { useState } from 'react';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import {
  BORDOES, MEME_KINDS, POD_COST, STATIONS, STYLE_LABEL, createMeme, debateTopics, dropMeme, famPeace, keepClipping, memesNew, narratable, narrate, narrationScenes,
  nextGame, officeRival, paperEditions, paperUnread, peekMedia, podPick, podQuality, podUpcoming, postMeme, readPaper, recordEpisode, setBordao, setCohosts,
  startPodcast, stationOf, tvDebate, tvInviteActive, type Meme, type Style,
} from '../../engine/media';
import { clubById } from '../../data/clubs';
import { fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { Empty } from '../components/ui';
import { shortName } from '../../engine/people';

type Tab = 'jornal' | 'memes' | 'radio' | 'podcast' | 'tv' | 'rivais';

/** App Mídia: rádio, podcast, TV, jornal do dia seguinte, memes e as resenhas do escritório e da família. */
export function MidiaApp() {
  const g = useGame((s) => s.game)!;
  const [tab, setTab] = useState<Tab>('jornal');
  const tv = tvInviteActive(g);
  const badges: Partial<Record<Tab, number>> = { jornal: paperUnread(g), memes: memesNew(g), tv: tv ? 1 : 0 };
  const tabs: [Tab, string][] = [['jornal', '📰 Jornal'], ['memes', '😂 Memes'], ['radio', '📻 Rádio'], ['podcast', '🎙️ Podcast'], ['tv', '📺 TV'], ['rivais', '🥊 Rivais']];
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
        {tabs.map(([id, label]) => (
          <button key={id} className={`chip ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)} aria-label={label}>
            {label}{badges[id] ? <b style={{ color: 'var(--accent)' }}>•{badges[id]}</b> : null}
          </button>
        ))}
      </div>
      {tab === 'jornal' && <Jornal />}
      {tab === 'memes' && <Memes />}
      {tab === 'radio' && <Radio />}
      {tab === 'podcast' && <Podcast />}
      {tab === 'tv' && <Tv />}
      {tab === 'rivais' && <Rivais />}
    </div>
  );
}

const tone = { bom: '#2ecc71', ruim: '#e74c3c', neutro: '#95a5a6' } as const;

function Jornal() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const list = paperEditions(g);
  const waiting = peekMedia(g).paper.length - list.length;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <Tip as="div" className="tiny muted">O jornal do dia seguinte chega à banca às 6h. Leia e guarde as páginas históricas.</Tip>
      {waiting > 0 && <div className="chip tiny">🕕 {waiting} edição(ões) saindo da gráfica</div>}
      {list.length === 0 && <Empty>Nenhuma edição ainda. Jogue uma partida do seu time.</Empty>}
      {list.slice(0, 12).map((c) => (
        <div key={c.id} className="news-item" style={{ borderLeft: `4px solid ${tone[c.tone]}`, background: 'rgba(255,255,255,.04)' }}>
          <span className="tiny muted">📰 Gazeta do Torcedor • {fmtDate(c.availableAt)}{c.read ? '' : ' • NOVO'}</span>
          <b style={{ fontFamily: 'Georgia, serif', fontSize: 16, lineHeight: 1.2 }}>{c.headline}</b>
          {c.read && <span className="tiny muted">{c.sub}</span>}
          <div className="row" style={{ gap: 6, marginTop: 4 }}>
            {!c.read && <button className="btn sm primary" onClick={() => run((s) => readPaper(s, c.id))}>Ler</button>}
            <button className="btn sm" disabled={c.kept} onClick={() => run((s) => keepClipping(s, c.id))}>{c.kept ? '✂️ Guardado' : '✂️ Guardar (R$ 6)'}</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function MemeCard({ m }: { m: Meme }) {
  const run = useGame((s) => s.run);
  return (
    <div className="list-item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
      <div style={{ background: `hsl(${m.hue} 45% 22%)`, borderRadius: 12, padding: 12, textAlign: 'center' }}>
        <div className="tiny" style={{ fontWeight: 800, textTransform: 'uppercase' }}>{m.top}</div>
        <div style={{ fontSize: 44, margin: '6px 0' }}>{m.emoji}</div>
        <div className="tiny" style={{ fontWeight: 800, textTransform: 'uppercase' }}>{m.bottom}</div>
      </div>
      <div className="row" style={{ gap: 6, alignItems: 'center' }}>
        <span className="tiny muted grow">{m.status === 'postado' ? `${m.viral ? '🚀 VIRAL • ' : ''}${(m.likes ?? 0).toLocaleString('pt-BR')} curtidas` : m.status === 'novo' ? 'Novo' : m.status}</span>
        {m.status === 'novo' && (
          <>
            <button className="btn sm" onClick={() => run((s) => dropMeme(s, m.id))} aria-label="Descartar meme">🗑️</button>
            <button className="btn sm primary" onClick={() => run((s) => postMeme(s, m.id))}>Postar na Fotorcida</button>
          </>
        )}
      </div>
    </div>
  );
}

function Memes() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [kind, setKind] = useState(MEME_KINDS[0].id);
  const [top, setTop] = useState(0);
  const [bottom, setBottom] = useState(0);
  const k = MEME_KINDS.find((x) => x.id === kind)!;
  const m = peekMedia(g);
  const mine = m.memes.filter((x) => x.by === 'me');
  return (
    <div className="stack" style={{ gap: 8 }}>
      <Tip as="div" className="tiny muted">Jogos marcantes viram meme sozinhos. Poste e torça para viralizar ({m.viral} viral até agora).</Tip>
      <div className="card stack" style={{ gap: 6 }}>
        <b className="small">Criar meme do último jogo</b>
        <select className="input" value={kind} onChange={(e) => { setKind(e.target.value); setTop(0); setBottom(0); }} aria-label="Tipo de meme">
          {MEME_KINDS.map((x) => <option key={x.id} value={x.id}>{x.emoji} {x.id.replace('_', ' ')}</option>)}
        </select>
        <select className="input" value={top} onChange={(e) => setTop(Number(e.target.value))} aria-label="Frase de cima">{k.tops.map((t, i) => <option key={t} value={i}>{t}</option>)}</select>
        <select className="input" value={bottom} onChange={(e) => setBottom(Number(e.target.value))} aria-label="Frase de baixo">{k.bottoms.map((t, i) => <option key={t} value={i}>{t}</option>)}</select>
        <button className="btn sm primary" onClick={() => run((s) => createMeme(s, kind, top, bottom))}>Criar</button>
      </div>
      {mine.length === 0 && <Empty>Nenhum meme seu ainda.</Empty>}
      {mine.slice(0, 8).map((x) => <MemeCard key={x.id} m={x} />)}
    </div>
  );
}

function Radio() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const m = peekMedia(g);
  const st = stationOf(m.radio.fame);
  const games = narratable(g);
  const [fid, setFid] = useState<string>('');
  const f = games.find((x) => x.id === fid) ?? null;
  const scenes = f ? narrationScenes(g, f) : [];
  const [picks, setPicks] = useState<Style[]>([]);
  const full = scenes.map((_, i) => picks[i] ?? 'emocao');
  const choose = (i: number, v: Style) => setPicks(() => { const n = [...full]; n[i] = v; return n; });
  const next = STATIONS.find((x) => x.min > m.radio.fame);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="card"><b>{st.name}</b><div className="tiny muted">Fama {m.radio.fame}{next ? ` • próxima emissora com ${next.min}` : ''} • cachê base {brl(st.base)}</div></div>
      <div className="stack" style={{ gap: 4 }}>
        <div className="upper tiny muted">Seu bordão</div>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {BORDOES.map((b) => <button key={b} className={`chip ${m.radio.bordao === b ? 'on' : ''}`} onClick={() => run((s) => setBordao(s, b))}>{b}</button>)}
        </div>
      </div>
      <div className="upper tiny muted">Narrar um jogo (2h na cabine)</div>
      {games.length === 0 && <Empty>Sem jogo recente para narrar. Jogos aparecem por 3 semanas.</Empty>}
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {games.map((x) => <button key={x.id} className={`chip ${fid === x.id ? 'on' : ''}`} onClick={() => { setFid(x.id); setPicks([]); }}>{clubById(x.home).short} {x.hg}x{x.ag} {clubById(x.away).short}</button>)}
      </div>
      {f && (
        <div className="stack" style={{ gap: 6 }}>
          {scenes.map((sc, i) => (
            <div key={i} className="list-item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
              <span className="small"><b>{sc.minute}' • {sc.label}</b><div className="tiny muted">{sc.text}</div></span>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                {(['emocao', 'tecnico', 'humor'] as Style[]).map((v) => <button key={v} className={`chip ${full[i] === v ? 'on' : ''}`} onClick={() => choose(i, v)}>{STYLE_LABEL[v]}</button>)}
              </div>
            </div>
          ))}
          <button className="btn primary" onClick={() => run((s) => narrate(s, f.id, full))}>🎙️ Entrar no ar</button>
        </div>
      )}
      {m.radio.log.length > 0 && <div className="upper tiny muted">Últimas transmissões</div>}
      {m.radio.log.slice(0, 4).map((l, i) => <div key={i} className="tiny muted">📻 {l.title} • {l.station} • {l.audience} ouvintes • nota {l.score}/{l.max} • {brl(l.pay)}</div>)}
    </div>
  );
}

function Podcast() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const m = peekMedia(g);
  const p = m.pod;
  const friends = g.people.filter((x) => x.role === 'amigo' || x.role === 'irmao' || x.role === 'colega').sort((a, b) => b.affinity - a.affinity).slice(0, 10);
  const [name, setName] = useState('');
  const [sel, setSel] = useState<string[]>(p.cohosts);
  const toggle = (id: string) => setSel((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id].slice(0, 2)));
  const ups = podUpcoming(g);
  const [pk, setPk] = useState<Record<string, [number, number]>>({});
  const hostChips = <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{friends.map((x) => <button key={x.id} className={`chip ${sel.includes(x.id) ? 'on' : ''}`} onClick={() => toggle(x.id)}>{x.emoji} {shortName(x)}</button>)}</div>;
  if (!p.started) {
    return (
      <div className="stack" style={{ gap: 8 }}>
        <div className="tiny muted">Monte seu próprio podcast com até 2 amigos. Os ouvintes crescem conforme você acerta palpites dos jogos. Microfone e edição: {brl(POD_COST)}.</div>
        <input className="input" placeholder="Nome do podcast (ex.: Resenha da Arquibancada)" value={name} onChange={(e) => setName(e.target.value)} maxLength={32} />
        <div className="upper tiny muted">Apresentadores</div>
        {hostChips}
        <button className="btn primary" onClick={() => run((s) => startPodcast(s, name, sel))}>🎙️ Criar podcast</button>
      </div>
    );
  }
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="card"><b>🎙️ {p.name}</b>
        <div className="tiny muted">{p.listeners.toLocaleString('pt-BR')} ouvintes • {p.eps} episódios • palpites {p.hits} certos / {p.misses} errados • sequência {p.streak}</div>
        <div className="tiny muted">Qualidade {Math.round(podQuality(g) * 100)}% • patrocínio mensal a partir de 400 ouvintes{p.income ? ` • já rendeu ${brl(p.income)}` : ''}</div>
      </div>
      <div className="upper tiny muted">Apresentadores</div>
      {hostChips}
      <button className="btn sm" onClick={() => run((s) => setCohosts(s, sel))}>Salvar mesa</button>
      <button className="btn primary" onClick={() => run((s) => recordEpisode(s))}>🎧 Gravar episódio (1h30)</button>
      <div className="upper tiny muted">Palpites da rodada</div>
      {ups.length === 0 && <Empty>Sem jogos à frente.</Empty>}
      {ups.map((f) => {
        const cur = pk[f.id] ?? [p.picks[f.id]?.h ?? 1, p.picks[f.id]?.a ?? 1];
        return (
          <div key={f.id} className="list-item" style={{ gap: 6 }}>
            <span className="grow small"><b>{clubById(f.home).short} x {clubById(f.away).short}</b><div className="tiny muted">{fmtDate(f.kickoff)}{p.picks[f.id] ? ` • palpite ${p.picks[f.id].h}x${p.picks[f.id].a}` : ''}</div></span>
            <input className="input" style={{ width: 44 }} type="number" min={0} max={9} value={cur[0]} aria-label="Gols da casa" onChange={(e) => setPk({ ...pk, [f.id]: [Number(e.target.value), cur[1]] })} />
            <input className="input" style={{ width: 44 }} type="number" min={0} max={9} value={cur[1]} aria-label="Gols do visitante" onChange={(e) => setPk({ ...pk, [f.id]: [cur[0], Number(e.target.value)] })} />
            <button className="btn sm primary" onClick={() => run((s) => podPick(s, f.id, cur[0], cur[1]))}>Cravar</button>
          </div>
        );
      })}
      {p.log.slice(0, 3).map((l, i) => <div key={i} className="tiny muted">🎧 {l.title} • +{l.gain} ouvintes</div>)}
    </div>
  );
}

function Tv() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const m = peekMedia(g);
  const inv = tvInviteActive(g);
  const topics = inv ? debateTopics(g) : [];
  const [picks, setPicks] = useState<('arg' | 'pol' | 'dip')[]>([]);
  const cur = topics.map((_, i) => picks[i] ?? 'dip');
  return (
    <div className="stack" style={{ gap: 8 }}>
      <Tip as="div" className="tiny muted">Quem cresce no rádio, no podcast ou nas redes pode ser chamado para um programa de debate. Participações: {m.tv.shows} • melhor audiência: {m.tv.best}.</Tip>
      {!inv && <Empty>Sem convite agora. Cresça com podcast, rádio ou meme viral.</Empty>}
      {inv && (
        <div className="stack" style={{ gap: 8 }}>
          <div className="card"><b>📺 {inv.show}</b><div className="tiny muted">Convite vale até {fmtDate(inv.until)} • 3h no estúdio</div></div>
          {topics.map((t, i) => (
            <div key={i} className="list-item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
              <b className="small">{t.title}</b>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                {t.opts.map((o) => <button key={o.id} className={`chip ${cur[i] === o.id ? 'on' : ''}`} title={o.hint} onClick={() => setPicks(() => { const n = [...cur]; n[i] = o.id; return n; })}>{o.label}</button>)}
              </div>
              <span className="tiny muted">{t.opts.find((o) => o.id === cur[i])?.hint}</span>
            </div>
          ))}
          <button className="btn primary" onClick={() => run((s) => tvDebate(s, cur))}>🎬 Ir ao ar</button>
        </div>
      )}
      {m.tv.log.slice(0, 3).map((l, i) => <div key={i} className="tiny muted">📺 {l.show}: audiência {l.share} • {brl(l.pay)}<br />{l.line}</div>)}
    </div>
  );
}

function Rivais() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const m = peekMedia(g);
  const o = m.office;
  const rival = officeRival(g);
  const nx = nextGame(g);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="card stack" style={{ gap: 4 }}>
        <b>🏢 Rival do escritório</b>
        {rival ? (
          <>
            <div className="small">{rival.emoji} {shortName(rival)} • torce pro {clubById(rival.clubId).short}</div>
            <div className="tiny muted">Placar da firma: você {o.me} x {o.him} {shortName(rival)} • saldo das apostas {brl(o.paid)}{o.bet && nx ? ` • aposta ativa: ${brl(o.bet.stake)}` : ''}</div>
            <div className="tiny muted">Cuidado: zoeira demais chama a atenção do chefe (avisos: {o.warnings}).</div>
          </>
        ) : <div className="tiny muted">Arrume um emprego: o rival aparece na firma.</div>}
      </div>
      <div className="card stack" style={{ gap: 4 }}>
        <b>👨‍👩‍👧 Grupo da família</b>
        <div style={{ height: 8, borderRadius: 6, background: 'rgba(255,255,255,.1)', overflow: 'hidden' }}><div style={{ width: `${m.fam.peace}%`, height: '100%', background: m.fam.peace < 30 ? '#e74c3c' : m.fam.peace < 60 ? '#f1c40f' : '#2ecc71' }} /></div>
        <div className="tiny muted">Paz {Math.round(m.fam.peace)}/100 • {m.fam.fights} discussões{m.fam.silentUntil > g.now ? ' • família sem se falar 😶' : ''}</div>
        <button className="btn sm primary" onClick={() => run((s) => famPeace(s))}>🍖 Churrasco das pazes (R$ 80)</button>
      </div>
    </div>
  );
}
