// Antes e depois do jogo: churrasco, bar, rádio, palpite, mesa, reação, ressaca moral,
// rituais, estrada (música e carona) e o humor da semana. Motor em engine/preAfter.ts.
import { useState } from 'react';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { squadFor } from '../../engine/brasil';
import {
  BARS, BBQ_MENUS, CLIP_CAPTIONS, REMEDIES, SONGS, STATIONS, barById, bbqAt, bbqCost, cancelBbq, cancelRide, clipsLive, crew, doRemedy,
  friendHasCar, formationsList, legendsList, makePrediction, mesaDebate, mesaPacify, mesaPick, moralActive, offerRide, peekPreAfter,
  pickBar, planBbq, postClip, predOf, predOpen, requestRide, requestSong, setRecording, songContext, suggestXI, tuneRadio, upcoming, weekMood,
  barDiscount, carpoolOf, type BbqMenu,
} from '../../engine/preAfter';
import type { FormationId } from '../../engine/lineup';
import { shortName } from '../../engine/people';
import { fmtDate, fmtTime, fmtWeekdayDate } from '../../engine/time';
import { venueOf } from '../../engine/world';
import { brl } from '../../engine/util';
import type { Fixture } from '../../engine/types';
import { Bar, Card, Notice, PeoplePicker, Seg } from '../components/ui';
import '../preafter.css';

type Page = 'churrasco' | 'bar' | 'radio' | 'palpite' | 'mesa' | 'reacao' | 'ressaca' | 'rituais' | 'estrada';
const PAGES: { id: Page; label: string }[] = [
  { id: 'churrasco', label: '🍖 Churrasco' }, { id: 'bar', label: '🍺 Bar' }, { id: 'radio', label: '📻 Rádio' }, { id: 'palpite', label: '🧠 Palpite' },
  { id: 'mesa', label: '🍻 Mesa' }, { id: 'reacao', label: '🎥 Reação' }, { id: 'ressaca', label: '😶‍🌫️ Ressaca' }, { id: 'rituais', label: '🍀 Rituais' }, { id: 'estrada', label: '🚌 Estrada' },
];

const label = (f: Fixture) => `${clubById(f.home).short} x ${clubById(f.away).short} • ${fmtWeekdayDate(f.kickoff)} ${fmtTime(f.kickoff)}`;

export function PreAfterScreen() {
  const g = useGame((s) => s.game)!;
  const [page, setPage] = useState<Page>('churrasco');
  const games = upcoming(g, 5);
  const [fxId, setFxId] = useState<string>('');
  const fx = games.find((f) => f.id === fxId) ?? games[0];
  const mood = weekMood(g);
  const a = peekPreAfter(g);
  const moral = moralActive(g);
  const badge: Partial<Record<Page, number>> = { mesa: a.mesa.filter((m) => m.status === 'aberta').length, reacao: clipsLive(g).length, ressaca: moral ? 1 : 0 };
  return (
    <div className="stack">
      <Card title="Humor da semana" icon={<span>{mood.emoji}</span>} aside={<span className="chip">{mood.label}</span>}>
        <div className="pa-mood">
          <Bar value={(mood.score + 100) / 2} tone={mood.score >= 20 ? 'good' : mood.score <= -20 ? 'bad' : 'warn'} thin />
          <div className="row between tiny muted"><span>Luto</span><span>{mood.score > 0 ? '+' : ''}{mood.score}</span><span>Euforia</span></div>
        </div>
        <div className="small mt">{mood.note}</div>
        <Tip as="div" className="tiny muted mt">O resultado do jogo mexe no seu humor, no rendimento no trabalho e na paciência dos colegas durante a semana.</Tip>
        {a.week.slice(0, 4).length > 0 && (
          <div className="pa-form mt">{a.week.slice(0, 5).map((e, i) => <span key={i} className={`pa-dot ${e.res}`} title={e.label}>{e.res}</span>)}</div>
        )}
      </Card>

      <div className="pa-pages" role="tablist">
        {PAGES.map((p) => (
          <button key={p.id} role="tab" aria-selected={page === p.id} className={page === p.id ? 'on' : ''} onClick={() => setPage(p.id)}>
            {p.label}{badge[p.id] ? <span className="pill-badge">{badge[p.id]}</span> : null}
          </button>
        ))}
      </div>

      {['churrasco', 'bar', 'palpite', 'reacao', 'estrada'].includes(page) && (
        games.length ? (
          <select className="pa-select" value={fx?.id} onChange={(e) => setFxId(e.target.value)} aria-label="Jogo">
            {games.map((f) => <option key={f.id} value={f.id}>{label(f)}</option>)}
          </select>
        ) : <Notice>Sem jogo marcado do seu time por enquanto.</Notice>
      )}

      {page === 'churrasco' && fx && <Bbq f={fx} />}
      {page === 'bar' && fx && <BarPick f={fx} />}
      {page === 'radio' && <Radio />}
      {page === 'palpite' && fx && <Predict f={fx} />}
      {page === 'mesa' && <Mesa />}
      {page === 'reacao' && <Reaction f={fx} />}
      {page === 'ressaca' && <Moral />}
      {page === 'rituais' && <Rituals />}
      {page === 'estrada' && <Road f={fx} />}
    </div>
  );
}

// ---------- Churrasco ----------

function Bbq({ f }: { f: Fixture }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const a = peekPreAfter(g);
  const [menu, setMenu] = useState<BbqMenu>('completo');
  const [ids, setIds] = useState<string[]>([]);
  const [split, setSplit] = useState(true);
  const booked = a.bbq.find((b) => b.fixtureId === f.id && b.status === 'marcado');
  const home = venueOf(f).cityId === g.character.homeCityId || f.home === g.character.clubId;
  const done = a.bbq.filter((b) => b.status === 'feito');
  return (
    <div className="stack">
      <Card title="Churrasco pré-jogo na sua casa" icon="🍖">
        {booked ? (
          <>
            <div className="bold">Marcado para {fmtWeekdayDate(booked.at)} às {fmtTime(booked.at)}</div>
            <div className="small muted">{BBQ_MENUS.find((m) => m.id === booked.menu)!.name} • {booked.guests.length} confirmado(s): {booked.guests.map((id) => shortName(g.people.find((p) => p.id === id))).join(', ')}{booked.declined.length ? ` • ${booked.declined.length} não pôde(ram)` : ''}</div>
            <div className="tiny muted mt">Fique em casa na hora: quem chega e não encontra ninguém não perdoa.</div>
            <button className="btn mt" onClick={() => run((d) => cancelBbq(d, booked.id))}>Cancelar churrasco</button>
          </>
        ) : !home ? <Notice tone="warn">Esse jogo não é na sua cidade. Escolha um jogo em casa para receber a galera.</Notice> : (
          <>
            <Tip as="div" className="small muted">Começa {Math.round((f.kickoff - bbqAt(f)) / 3600000)}h antes do apito, dura 2h. Quem você chama pode topar ou não.</Tip>
            <div className="pa-grid mt">
              {BBQ_MENUS.map((m) => (
                <button key={m.id} className={`pa-opt ${menu === m.id ? 'on' : ''}`} onClick={() => setMenu(m.id)}>
                  <span className="pa-emoji">{m.emoji}</span><b>{m.name}</b><span className="tiny muted">{m.desc}</span><span className="tiny">{brl(m.per)}/pessoa</span>
                </button>
              ))}
            </div>
            <div className="mt"><PeoplePicker value={ids} onChange={setIds} /></div>
            <label className="row small mt" style={{ gap: 8 }}><input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} /> Rachar a conta no Pix (a galera devolve ~55%)</label>
            <div className="row between mt">
              <span className="small">Custo estimado: <b>{brl(bbqCost(menu, ids.length))}</b>{split ? ' (antes do rateio)' : ''}</span>
              <button className="btn primary" disabled={!ids.length} onClick={() => run((d) => planBbq(d, f.id, ids, menu, split))}>Marcar churrasco</button>
            </div>
          </>
        )}
      </Card>
      {done.length > 0 && (
        <Card title="Churrascos já feitos">
          {done.slice(0, 5).map((b) => <div key={b.id} className="small">🍖 {fmtDate(b.at)} • {b.guests.length} convidados • {brl(b.cost ?? 0)}{b.note ? <span className="muted"> • {b.note}</span> : null}</div>)}
        </Card>
      )}
    </div>
  );
}

// ---------- Bar ----------

function BarPick({ f }: { f: Fixture }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const a = peekPreAfter(g);
  const cur = barById(a.barPick[f.id]);
  return (
    <div className="stack">
      <Card title="Onde ver o jogo fora de casa?" icon="🍺">
        <Tip as="div" className="small muted">Vale para quando você marcar “No bar com a galera” no plano do dia de jogo. Cada bar muda preço, clima e o que acontece no apito final.</Tip>
        <div className="stack mt">
          {BARS.map((b) => {
            const st = a.bars[b.id];
            const disc = barDiscount(g, b.id) < 1;
            return (
              <button key={b.id} className={`pa-bar ${cur.id === b.id ? 'on' : ''}`} onClick={() => run((d) => pickBar(d, f.id, b.id))}>
                <span className="pa-emoji">{b.emoji}</span>
                <span className="grow">
                  <b>{b.name}</b> <span className="tiny muted">{'📺'.repeat(b.tv)} • preço x{b.price.toFixed(2).replace('.', ',')}{disc ? ' (fiel −8%)' : ''}</span>
                  <span className="tiny muted" style={{ display: 'block' }}>{b.vibe}{b.risk ? ` ${b.risk}` : ''}</span>
                  {st && <span className="tiny" style={{ display: 'block' }}>{st.visits} jogos • {st.wins}V {st.losses}D</span>}
                </span>
                {cur.id === b.id && <span className="chip">escolhido</span>}
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

// ---------- Rádio ----------

function Radio() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const a = peekPreAfter(g);
  return (
    <div className="stack">
      <Card title="Rádio a caminho do estádio" icon="📻" aside={<span className="chip">{a.radio.hours.toFixed(1).replace('.', ',')} h ouvidas</span>}>
        <Tip as="div" className="small muted">Ligue o ritual “Pré-jogo no rádio” no plano do dia de jogo e vá de carro, app, táxi ou ônibus: a estação toca durante o caminho e solta uma dica de escalação.</Tip>
        <div className="stack mt">
          {STATIONS.map((st) => (
            <button key={st.id} className={`pa-bar ${a.radio.station === st.id ? 'on' : ''}`} onClick={() => run((d) => tuneRadio(d, st.id))}>
              <span className="pa-emoji">{st.emoji}</span>
              <span className="grow"><b>{st.name}</b> <span className="tiny muted">{st.dial}</span><span className="tiny muted" style={{ display: 'block' }}>{st.vibe}</span><span className="tiny" style={{ display: 'block' }}>Dica certeira: {Math.round(st.tipChance * 100)}%</span></span>
              {a.radio.station === st.id && <span className="chip">sintonizada</span>}
            </button>
          ))}
        </div>
      </Card>
      {a.radio.lines.length > 0 && <Card title="Última resenha no rádio">{a.radio.lines.slice(0, 4).map((l, i) => <div key={i} className="small">{l}</div>)}</Card>}
    </div>
  );
}

// ---------- Palpite ----------

function Predict({ f }: { f: Fixture }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const a = peekPreAfter(g);
  const pred = predOf(g, f.id);
  const squad = squadFor(g.league, g.character.clubId);
  const [formation, setFormation] = useState<FormationId>(pred?.formation ?? '4-3-3');
  const [xi, setXi] = useState<string[]>(pred?.xi ?? []);
  const open = predOpen(g, f);
  const tips = a.radio.tips[f.id] ?? [];
  const toggle = (id: string) => setXi((v) => (v.includes(id) ? v.filter((x) => x !== id) : v.length >= 11 ? v : [...v, id]));
  const rows = Object.values(a.rank.friends).map((x) => ({ name: x.name, pts: x.pts, games: x.games })).concat([{ name: 'Você', pts: a.rank.pts, games: a.rank.games }]).sort((x, y) => y.pts - x.pts);
  const POS = ['GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA'] as const;
  return (
    <div className="stack">
      <Card title="Qual será a escalação?" icon="🧠" aside={<span className="chip">{xi.length}/11</span>}>
        {pred?.done ? (
          <Notice tone={pred.hits! >= 8 ? 'good' : undefined}>Resultado: {pred.hits}/11 titulares{pred.formHit ? ' + formação certa' : ''} = {pred.score} pts.</Notice>
        ) : !open ? <Notice tone="warn">O palpite deste jogo já fechou (1 hora antes do apito).</Notice> : (
          <>
            <Tip as="div" className="small muted">Escolha 11 titulares (1 goleiro) e a formação. Cada acerto vale 10 pontos, a formação 15 e acertar tudo dá +50. Sua galera também palpita.</Tip>
            {tips.length > 0 && <Notice icon="📻">Rádio: {tips.map((t) => `${t.name}${t.sure ? ' (fonte segura)' : ' (dizem por aí)'}`).join(' • ')}</Notice>}
            <div className="row wrap mt" style={{ gap: 6 }}>
              <Seg options={formationsList.map((x) => ({ id: x, label: x }))} value={formation} onChange={(v) => setFormation(v as FormationId)} />
              <button className="btn" onClick={() => setXi(suggestXI(g, formation))}>✨ Sugerir</button>
              <button className="btn" onClick={() => setXi([])}>Limpar</button>
            </div>
            {POS.map((pos) => (
              <div key={pos} className="mt">
                <div className="tiny muted upper">{pos}</div>
                <div className="pa-chips">
                  {squad.filter((p) => p.pos === pos).sort((x, y) => y.overall - x.overall).slice(0, 8).map((p) => (
                    <button key={p.id} className={`pa-chip ${xi.includes(p.id) ? 'on' : ''}`} onClick={() => toggle(p.id)}>{p.name.split(' ').slice(-1)[0]} <i>{p.overall}</i></button>
                  ))}
                </div>
              </div>
            ))}
            <button className="btn primary block mt" disabled={xi.length !== 11} onClick={() => run((d) => makePrediction(d, f.id, xi, formation))}>{pred ? 'Atualizar palpite' : 'Salvar palpite'}</button>
          </>
        )}
      </Card>
      <Card title={`Ranking da galera • temporada ${a.rank.season}`} icon="🏅">
        {a.rank.games === 0 ? <div className="small muted">Faça palpites para entrar no ranking.</div> : (
          <>
            {rows.map((r, i) => <div key={r.name} className={`row between small pa-rank ${r.name === 'Você' ? 'me' : ''}`}><span>{i + 1}º {r.name}</span><span>{r.pts} pts • {r.games} jogos</span></div>)}
            <div className="tiny muted mt">Melhor rodada: {a.rank.best}/11 • Perfeitos: {a.rank.perfect}</div>
          </>
        )}
        {a.rankHistory.length > 0 && <div className="tiny muted mt">Temporadas anteriores: {a.rankHistory.map((h) => `${h.season}: ${h.pts} pts (líder: ${h.leader})`).join(' • ')}</div>}
      </Card>
    </div>
  );
}

// ---------- Mesa ----------

function Mesa() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const a = peekPreAfter(g);
  const open = a.mesa.filter((m) => m.status === 'aberta');
  const closed = a.mesa.filter((m) => m.status === 'encerrada').slice(0, 6);
  return (
    <div className="stack">
      <Card title="Mesa do bar" icon="🍻" aside={<span className="chip">{a.mesaScore.right} certos • {a.mesaScore.wrong} errados</span>}>
        <Tip as="div" className="small muted">Depois dos jogos nascem discussões que duram semanas. Escolha seu lado: o veredito sai quando o time jogar o que a mesa previu.</Tip>
      </Card>
      {open.length === 0 && <Notice>Nenhum assunto quente. A mesa espera o próximo jogo.</Notice>}
      {open.map((m) => (
        <Card key={m.id} title={m.title} icon={m.emoji} aside={<span className="chip">🔥 {Math.round(m.heat)}</span>}>
          <Bar value={m.heat} tone={m.heat >= 70 ? 'bad' : m.heat >= 40 ? 'warn' : 'good'} thin />
          <div className="row mt" style={{ gap: 8 }}>
            {m.options.map((o, i) => <button key={o} className={`btn ${m.mine === i ? 'primary' : ''}`} onClick={() => run((d) => mesaPick(d, m.id, i as 0 | 1))}>{o}</button>)}
          </div>
          <div className="tiny muted mt">{Object.entries(m.stances).map(([id, st]) => `${shortName(g.people.find((p) => p.id === id))}: ${m.options[st]}`).join(' • ') || 'Ninguém opinou ainda.'}</div>
          <div className="row mt" style={{ gap: 8 }}>
            <button className="btn" onClick={() => run((d) => mesaDebate(d, m.id))}>🗣️ Discutir (1h)</button>
            <button className="btn" onClick={() => run((d) => mesaPacify(d, m.id))}>🍻 Pagar rodada (R$ 40)</button>
          </div>
          <div className="tiny muted mt">Veredito após {m.need} jogos do time.</div>
        </Card>
      ))}
      {closed.length > 0 && (
        <Card title="Vereditos">
          {closed.map((m) => <div key={m.id} className="small">{m.emoji} {m.title} → <b>{m.verdict}</b> {m.mine === null ? '' : m.right ? '✅ você acertou' : '❌ você errou'}</div>)}
        </Card>
      )}
    </div>
  );
}

// ---------- Reação ao gol ----------

function Reaction({ f }: { f?: Fixture }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const a = peekPreAfter(g);
  const clips = clipsLive(g);
  const [cap, setCap] = useState(CLIP_CAPTIONS[0]);
  return (
    <div className="stack">
      {f && (
        <Card title="Gravar a reação ao gol" icon="🎥">
          <Tip as="div" className="small muted">Com o celular na mão, cada gol do seu time vira um vídeo. No estádio, no gol dos acréscimos e em clássico a qualidade sobe; com muita cerveja a imagem treme. Dura 3 dias para postar.</Tip>
          <label className="row small mt" style={{ gap: 8 }}><input type="checkbox" checked={!!a.rec[f.id]} onChange={(e) => run((d) => setRecording(d, f.id, e.target.checked))} /> Gravar a reação em {label(f)}</label>
        </Card>
      )}
      <Card title="Vídeos para postar" icon="📱">
        {clips.length === 0 ? <div className="small muted">Nenhum vídeo guardado. Ative a gravação antes do jogo.</div> : (
          <>
            <div className="pa-chips">{CLIP_CAPTIONS.map((c) => <button key={c} className={`pa-chip ${cap === c ? 'on' : ''}`} onClick={() => setCap(c)}>{c}</button>)}</div>
            {clips.map((c) => (
              <div key={c.id} className="row between mt pa-clip">
                <div><div className="bold small">🎥 {c.label}</div><div className="tiny muted">Qualidade {Math.round(c.quality * 50)}% • vence em {Math.max(1, Math.ceil((c.expires - g.now) / 86400000))} dia(s)</div></div>
                <button className="btn primary" onClick={() => run((d) => postClip(d, c.id, cap))}>Postar</button>
              </div>
            ))}
          </>
        )}
      </Card>
    </div>
  );
}

// ---------- Ressaca moral ----------

function Moral() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const m = moralActive(g);
  const [ids, setIds] = useState<string[]>([]);
  const a = peekPreAfter(g);
  if (!m) return <Card title="Ressaca moral" icon="😶‍🌫️"><div className="small muted">Você está bem. A ressaca moral aparece depois de goleada, clássico perdido, final escapando ou quando o favorito cai. {a.moralCount > 0 ? `Já passou por ${a.moralCount}.` : ''}</div></Card>;
  const fx = g.league.fixtures.find((x) => x.id === m.fixtureId);
  return (
    <div className="stack">
      <Card title="Ressaca moral" icon="😶‍🌫️" aside={<span className="chip">nível {m.level}</span>}>
        <div className="bold">{m.cause}{fx ? ` • ${label(fx).split(' • ')[0]}` : ''}</div>
        <Tip as="div" className="small muted">Enquanto durar: humor e rendimento no trabalho caem. Passa sozinha em {Math.max(1, Math.ceil((m.until - g.now) / 86400000))} dia(s) ou antes se você se cuidar. Uma vitória também ajuda.</Tip>
        <div className="mt"><Bar value={m.relief} tone="good" thin /><div className="tiny muted">Alívio {Math.round(m.relief)}/100</div></div>
      </Card>
      <Card title="Como se cuidar">
        <div className="mt"><PeoplePicker value={ids} onChange={setIds} /></div>
        {REMEDIES.map((r) => (
          <div key={r.id} className="row between mt pa-clip">
            <div><div className="bold small">{r.emoji} {r.name}</div><div className="tiny muted">{r.desc} • +{r.relief} alívio{r.cost ? ` • ${brl(r.cost)}` : ''}</div></div>
            <button className="btn" onClick={() => run((d) => doRemedy(d, r.id, ids))}>Fazer</button>
          </div>
        ))}
      </Card>
    </div>
  );
}

// ---------- Rituais ----------

function Rituals() {
  const g = useGame((s) => s.game)!;
  const list = legendsList(g);
  return (
    <Card title="Camisa da sorte e rituais" icon="🍀">
      <Tip as="div" className="small muted">Cada combinação de camisa e ritual do dia de jogo tem retrospecto. Com 4 vitórias e 70% de aproveitamento ela vira lenda e acalma seus nervos. Perder duas vezes aposenta o ritual.</Tip>
      {list.length === 0 ? <Notice>Monte um ritual no plano do dia de jogo (camisa, café, rádio, reza) e jogue para ver o histórico.</Notice> : list.map((l) => (
        <div key={l.key} className={`pa-ritual ${l.legend ? 'legend' : ''}`}>
          <div className="row between"><b className="small">{l.legend ? '🍀 ' : l.retired ? '💀 ' : '🎽 '}{l.name}</b><span className="tiny muted">{l.v}V {l.e}E {l.d}D</span></div>
          <div className="tiny muted">{l.legend ? `LENDA • melhor sequência ${l.best}` : l.retired ? 'Aposentado' : `Sequência ${l.streak} • melhor ${l.best}`}{l.broken ? ` • quebrado ${l.broken}x` : ''}</div>
        </div>
      ))}
    </Card>
  );
}

// ---------- Estrada: música no ônibus e carona ----------

function Road({ f }: { f?: Fixture }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const a = peekPreAfter(g);
  const ctx = songContext(g);
  const [ids, setIds] = useState<string[]>([]);
  const [per, setPer] = useState(15);
  const cp = f ? carpoolOf(g, f.id) : undefined;
  const friendsCar = crew(g).filter((p) => friendHasCar(p.id) && p.affinity >= 30).slice(0, 5);
  return (
    <div className="stack">
      <Card title="Pedido de música no ônibus" icon="🎶" aside={<span className="chip">{a.songs.played}/{a.songs.asked} tocadas</span>}>
        {ctx ? <Notice tone="good">{ctx.label}: peça até 3 músicas.</Notice> : <div className="small muted">Entre em uma caravana ou ônibus de viagem para o jogo (ou vá de ônibus urbano) para pedir música.</div>}
        <div className="pa-grid mt">
          {SONGS.map((s) => (
            <button key={s.id} className="pa-opt" disabled={!ctx} onClick={() => run((d) => requestSong(d, s.id))}>
              <span className="pa-emoji">{s.emoji}</span><b>{s.name}</b><span className="tiny muted">{Math.round(s.hit * 100)}% de chance base</span>
            </button>
          ))}
        </div>
        {a.songs.log.slice(0, 3).map((l, i) => <div key={i} className="tiny muted mt">{l}</div>)}
      </Card>
      {f && (
        <Card title="Carona solidária" icon="🚗">
          {cp ? (
            <>
              <div className="bold small">{cp.mode === 'dar' ? 'Você dá carona' : 'Você pega carona'}: {cp.ids.map((id) => shortName(g.people.find((p) => p.id === id))).join(', ')}</div>
              <div className="tiny muted">{cp.mode === 'dar' ? `Eles pagam ${brl(cp.per)} cada.` : `Você paga ${brl(cp.per)} de gasolina.`}{cp.done ? ' • já realizada' : ''}</div>
              {!cp.done && <button className="btn mt" onClick={() => run((d) => cancelRide(d, f.id))}>Cancelar carona</button>}
            </>
          ) : (
            <>
              <Tip as="div" className="small muted">Para {label(f)}. Dividir carro economiza e todo mundo chega junto: mas atrasos acontecem.</Tip>
              <div className="bold small mt">Dar carona {g.car ? `(${g.car.name})` : '(precisa de carro próprio)'}</div>
              <PeoplePicker value={ids} onChange={setIds} max={4} />
              <div className="row between mt">
                <label className="small">Pix por pessoa: <b>{brl(per)}</b> <input type="range" min={0} max={40} step={5} value={per} onChange={(e) => setPer(+e.target.value)} /></label>
                <button className="btn primary" disabled={!g.car || !ids.length} onClick={() => run((d) => offerRide(d, f.id, ids, per))}>Oferecer</button>
              </div>
              <div className="bold small mt">Pegar carona com um amigo</div>
              {friendsCar.length === 0 ? <div className="tiny muted">Nenhum amigo próximo com carro.</div> : <div className="pa-chips">{friendsCar.map((p) => <button key={p.id} className="pa-chip" onClick={() => run((d) => requestRide(d, f.id, p.id))}>{p.emoji} {shortName(p)}</button>)}</div>}
            </>
          )}
        </Card>
      )}
    </div>
  );
}
