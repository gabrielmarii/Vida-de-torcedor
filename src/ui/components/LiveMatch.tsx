import { venueOf } from '../../engine/world';
import { compLabel } from '../../engine/league';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, FastForward } from 'lucide-react';
import { useGame, type Speed } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { torcidaById } from '../../data/torcidas';
import { FIRST_HALF_END, FULL_TIME, MATCH_END, SECOND_HALF_START, ambientLine, liveFixture, liveView, type LiveView } from '../../engine/live';
import { ticketPlace } from '../../engine/stadium';
import { MIN } from '../../engine/time';
import type { Fixture, LiveItem, LiveMatch } from '../../engine/types';
import { CompMark, Crest, useSheetOpen } from './ui';
import { AnthemScene } from './AnthemScene';
import { hasAnthem, setLiveSilence } from '../../audio/soundtrack';
import { FinalPoster, themeStyle } from './FinalBanner';
import { backdropIdFor } from '../../data/compBackdrop';
import { finalThemeFor } from '../../engine/finalDay';
import { LivePitch, LineupPreview, LineupTabs, useFields, useMatchSetup, type MatchTab } from './MatchViews';
import { useNav } from '../nav';
import { GloboScore } from './GloboScore';
import { PaulistaScore } from './PaulistaScore';
import { tvScoreKind } from '../../engine/tvScore';
import { SporTVScore, BandScore, ContinentalScore, SupercopaScore, ChampionsScore, SelecaoScore, EuroScore } from './TvScores';
import { SIZES, canCarry, carriedFlag, carryFlag } from '../../engine/festa';
import { FlagArt } from '../screens/FestaScreen';
import { CHANTS, FLAGS, canPickFlag, chantReadyIn, flagOf, pickFlag, singChant, standBonus, standExtraLine } from '../../engine/stand';
import { derbyLine } from '../../engine/derby';
import { ArenaLive, ArenaPre } from './ArenaLive';
import { ShoutHost, QuizHost } from './LiveGames';
import { CoreoHost } from './CoreoHost';
import { CoverStrip, MomentHost } from './PlayMoments';
import { peekingAtWork, undercover } from '../../engine/playMoments';
import { ArcadeHost, CrowdStrip, GuessCard, GuessResult, LiveOptions, PostMatch, ReplayButton, ReplayModal, StatsPlus, useLiveCrowd } from './LiveExtras';
import { climaLabel, climaOf, planOf, standLine } from '../../engine/matchDay';

const ICON: Record<LiveItem['kind'], string> = {
  apito: '📣', gol: '⚽', penalti: '⚽', amarelo: '🟨', vermelho: '🟥', chance: '💨', trave: '🥅', defesa: '🧤',
  escanteio: '🚩', falta: '✋', impedimento: '🏳️', substituicao: '🔁', var: '📺', replay: '🎬', intervalo: '⏸️', fim: '🏁',
};

const HOW_TEXT = {
  estadio: (f: Fixture) => `🏟️ Você está no ${venueOf(f).stadium}`,
  tv: (f: Fixture) => `📺 Você assiste pela TV • ${f.broadcast.join(' / ')}`,
  bar: () => '🍻 Você assiste no bar com os amigos',
  radio: () => '📱 Você acompanha pelo celular / rádio',
  perdeu: () => '🔔 Você acompanha pelas notificações',
};

/**
 * Controla o jogo ao vivo: abre sozinho no apito inicial, pode ser
 * minimizado (a janelinha inferior mostra o placar) e mostra o resumo final.
 */
export function LiveMatchHost() {
  const g = useGame((s) => s.game)!;
  const open = useGame((s) => s.liveOpen);
  const setOpen = useGame((s) => s.setLiveOpen);
  const live = liveFixture(g);
  // guarda a narração para continuar mostrando depois do apito final
  const last = useRef<{ id: string; data: LiveMatch } | null>(null);
  if (live?.live) last.current = { id: live.id, data: live.live };
  if (!open || !last.current) return null;
  const f = g.league.fixtures.find((x) => x.id === last.current!.id);
  if (!f) return null;
  const fx: Fixture = f.live ? f : { ...f, live: last.current.data };
  // depois do fim, mostra tudo revelado
  const at = f.played ? fx.kickoff + FULL_TIME * MIN : g.now;
  return <LiveSheet f={fx} now={at} onClose={() => setOpen(false)} finished={f.played} />;
}

function LiveSheet({ f, now, onClose, finished }: { f: Fixture; now: number; onClose: () => void; finished: boolean }) {
  useSheetOpen();
  const g = useGame((s) => s.game)!;
  const speed = useGame((s) => s.speed);
  const setSpeed = useGame((s) => s.setSpeed);
  const skipTo = useGame((s) => s.skipTo);
  const stage = useGame((s) => s.liveStage);
  const setStage = useGame((s) => s.setLiveStage);
  const { go } = useNav();
  const [tab, setTab] = useState<MatchTab>('cond');
  // Atalhos no PC: Espaço pausa/continua, 1-3 trocam a velocidade (só no jogo rolando, fora de campos de texto)
  useEffect(() => {
    if (finished) return;
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || t?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const st = useGame.getState();
      if (e.key === ' ' && !t?.closest?.('button, a, summary')) { e.preventDefault(); st.setSpeed(st.speed > 0 ? 0 : 1); }
      else if (e.key === '1' || e.key === '2' || e.key === '3') st.setSpeed(Number(e.key) as Speed);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [finished]);
  const tvKind = tvScoreKind(f);
  const v = liveView(f, now)!;
  const m = useMatchSetup(f);
  const fields = useFields(f, v, m);
  const pre = stage === 'pre' && !finished && v.clock.elapsed < 1;
  useEffect(() => { setLiveSilence(!pre && !finished); }, [pre, finished]);
  const my = g.character.clubId;
  const entry = g.matchLog.find((e) => e.fixtureId === f.id);
  const how = entry?.how ?? 'tv';
  const ticket = g.tickets.find((t) => t.fixtureId === f.id && t.status === 'usado');
  const home = clubById(f.home);
  const away = clubById(f.away);
  const flash = useGoalFlash(v, f, my);
  const mySide: 0 | 1 = f.home === my ? 0 : 1;
  const [replay, setReplay] = useState(false);
  const hidden = undercover(g, f); // no meio da torcida deles: nada de puxar canto
  const crowd = useLiveCrowd(f, v, mySide, !pre && !finished, how !== 'estadio');
  const theme = finalThemeFor(g, f);
  const ambient = ambientLine(f, how, my, now, v.score, g.torcida && f.home === my ? torcidaById(g.torcida.orgId)?.short : undefined);
  const phaseSkip = v.clock.phase === '1T' ? { t: f.kickoff + FIRST_HALF_END * MIN, l: 'Intervalo' } : v.clock.phase === 'INT' ? { t: f.kickoff + SECOND_HALF_START * MIN, l: '2º tempo' } : v.clock.phase === '2T' ? { t: f.kickoff + MATCH_END * MIN, l: 'Fim de jogo' } : null;
  const result = finished ? (v.score[mySide] > v.score[1 - mySide] || (f.pens && f.pens[mySide] > f.pens[1 - mySide]) ? 'V' : v.score[mySide] === v.score[1 - mySide] && !f.pens ? 'E' : 'D') : null;

  return createPortal(
    <div className="overlay live-overlay" onClick={onClose}>
      <div className={`live-sheet${theme ? ' themed' : ''}`} style={theme ? themeStyle(theme) : undefined} data-theme={theme?.id} data-cb={backdropIdFor(f)} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Jogo ao vivo">
        <div className="live-top">
          {finished ? <span className="chip tiny">ENCERRADO</span> : <span className="live-badge"><span className="live-dot" /> AO VIVO</span>}
          <CompMark comp={f.comp} group={f.group} name={compLabel(f).split(' • ')[0]} height={20} />
          <span className="tiny muted grow ellipsis">{compLabel(f)} • {venueOf(f).stadium}</span>
          <LiveOptions />
          <button className="icon-btn" onClick={onClose} aria-label="Minimizar"><ChevronDown size={18} /></button>
        </div>

        {theme && <FinalPoster theme={theme} variant="strip" comp={f.comp} group={f.group} kicker={theme.kicker} ribbon={finished ? undefined : theme.trophy} className="live-theme-bar" />}
        <div className="live-board" style={{ ['--h' as string]: home.colors[0], ['--a' as string]: away.colors[0] }}>
          <div className="live-team"><Crest clubId={f.home} size={58} /><span>{home.short}</span>{v.cards.reds[0] > 0 && <i className="red-card">{v.cards.reds[0]}</i>}</div>
          <div className="live-score">
            <div className="nums"><span key={'h' + v.score[0]} className="pop">{v.score[0]}</span><em>x</em><span key={'a' + v.score[1]} className="pop">{v.score[1]}</span></div>
            {finished && f.pens && <div className="tiny muted">pênaltis {f.pens[0]} x {f.pens[1]}</div>}
            <div className={`minute ${v.clock.phase === 'INT' ? 'int' : ''}`}>{finished ? 'Fim de jogo' : pre ? 'Pré-jogo' : v.clock.label}</div>
          </div>
          <div className="live-team"><Crest clubId={f.away} size={58} /><span>{away.short}</span>{v.cards.reds[1] > 0 && <i className="red-card">{v.cards.reds[1]}</i>}</div>
          <div className="live-timeline">
            <span className="half" style={{ width: `${(FIRST_HALF_END / MATCH_END) * 100}%` }} />
            <span className="break" style={{ left: `${(FIRST_HALF_END / MATCH_END) * 100}%`, width: `${((SECOND_HALF_START - FIRST_HALF_END) / MATCH_END) * 100}%` }} />
            <span className="fill" style={{ width: `${v.clock.progress * 100}%` }} />
            {f.live!.feed.filter((i) => (i.kind === 'gol' || i.kind === 'penalti') && i.at <= v.clock.elapsed).map((i, k) => (
              <i key={k} className={`tl-goal ${i.side}`} style={{ left: `${(i.at / MATCH_END) * 100}%` }}>⚽</i>
            ))}
          </div>
        </div>

        {pre ? (
          <div className="live-body">
            {hidden ? <CoverStrip f={f} where={hidden} /> : <FlagPicker f={f} />}
            <GuessCard f={f} />
            <ArenaPre f={f} />
            {hasAnthem(f) && f.kickoff - now <= 3600_000 && <AnthemScene f={f} />}
            <LineupPreview f={f} now={now} actions={
              <>
                <button className="btn primary" onClick={() => { setStage('play'); setSpeed(1); }}>▶ Jogar</button>
                <button className="btn" onClick={() => { setStage('play'); skipTo(f.kickoff + FULL_TIME * MIN, 'Simulando a partida'); }}>⚡ Simular</button>
                <button className="btn" onClick={() => { onClose(); go('time'); }}>👕 Time</button>
              </>
            } />
          </div>
        ) : (
          <>
            <div className="live-body">
              <div className="live-how">
                <div className="small bold">{HOW_TEXT[how](f)}{ticket ? ` • ${ticketPlace(ticket)}` : ''}</div>
                {derbyLine(g, f) && <div className="tiny bold" style={{ color: 'var(--accent, #e8b84a)' }}>⚔️ CLÁSSICO • {derbyLine(g, f)}</div>}
                <div key={ambient} className="small muted now-line">“{ambient}”</div>
                {!finished && <CrowdStrip crowd={crowd} />}
                {hidden && !finished && <CoverStrip f={f} where={hidden} />}
                {how === 'estadio' && !finished && !hidden && <StandStrip f={f} elapsed={v.clock.elapsed} diff={v.score[mySide] - v.score[1 - mySide]} lastGoalMine={v.lastGoal && v.clock.elapsed - v.lastGoal.at < 4 ? (v.lastGoal.side === 'home' ? f.home : f.away) === my : null} />}
                {how === 'estadio' && !finished && <ArenaLive f={f} elapsed={v.clock.elapsed} />}
              </div>
              {result && (
                <div className={`live-result ${result}`}>
                  {result === 'V' ? '🎉 Vitória! O dia ficou bem melhor.' : result === 'E' ? '😐 Empate. Fica a sensação de que dava para mais.' : '😞 Derrota. Vai ser difícil dormir hoje.'}
                </div>
              )}
              <LivePitch f={f} v={v} m={m} fields={fields} live={!finished}>
                {tvKind && <div className="pitch-globo">{tvKind === 'paulista' ? <PaulistaScore f={f} v={v} finished={finished} /> : tvKind === 'champions' ? <ChampionsScore f={f} v={v} finished={finished} /> : tvKind === 'selecao' ? <SelecaoScore f={f} v={v} finished={finished} /> : tvKind === 'euro' ? <EuroScore f={f} v={v} finished={finished} /> : tvKind === 'libertadores' || tvKind === 'sulamericana' || tvKind === 'recopa' ? <ContinentalScore f={f} v={v} finished={finished} cup={tvKind} /> : tvKind === 'supercopa' ? <SupercopaScore f={f} v={v} finished={finished} /> : tvKind === 'sportv' ? <SporTVScore f={f} v={v} finished={finished} /> : tvKind === 'band' ? <BandScore f={f} v={v} finished={finished} /> : <GloboScore f={f} v={v} finished={finished} />}</div>}
                {flash && <div key={flash.key} className={`goal-flash ${flash.mine ? 'mine' : 'theirs'}`}><b>{flash.mine ? 'GOOOOOL!' : 'Gol do adversário…'}</b><span>{flash.text}</span></div>}
              </LivePitch>
              <div className="row wrap gap" style={{ padding: '0 12px' }}><ReplayButton v={v} onOpen={() => setReplay(true)} /></div>
              {finished && <><PostMatch f={f} v={v} fields={fields} mySide={mySide} /><GuessResult f={f} /></>}
              {v.feed[0] && <div className={`last-ev k-${v.feed[0].kind}`}><span>{ICON[v.feed[0].kind]}</span><span className="ellipsis2">{v.feed[0].text}</span></div>}
              <LineupTabs f={f} v={v} m={m} fields={fields} elapsed={finished ? MATCH_END : v.clock.elapsed} tab={tab} setTab={setTab}>
                {{
                  stats: <><Stats v={v} /><StatsPlus f={f} v={v} /></>,
                  feed: (
                    <div className="live-feed">
                      {v.feed.length === 0 && <div className="small muted center">Aguardando o apito inicial…</div>}
                      {v.feed.map((i, k) => {
                        const mine = i.side ? (i.side === 'home' ? 0 : 1) === mySide : false;
                        return (
                          <div key={`${i.at}-${k}-${i.kind}`} className={`feed-item k-${i.kind} ${i.side ? (mine ? 'mine' : 'opp') : ''} ${k === 0 && !finished ? 'fresh' : ''}`}>
                            <span className="feed-min">{i.kind === 'apito' && i.minute === 0 ? '0\'' : i.kind === 'intervalo' ? 'INT' : i.kind === 'fim' ? 'FIM' : i.minute > 90 ? `90+${i.minute - 90}'` : `${i.minute}'`}</span>
                            <span className="feed-ico">{ICON[i.kind]}</span>
                            <span className="feed-text">{i.text}{i.score && (i.kind === 'gol' || i.kind === 'penalti') ? <b className="feed-score"> {home.short} {i.score[0]} x {i.score[1]} {away.short}</b> : null}</span>
                          </div>
                        );
                      })}
                    </div>
                  ),
                }}
              </LineupTabs>
            </div>
          </>
        )}

        {!pre && !finished && <ArcadeHost f={f} elapsed={v.clock.elapsed} enabled={!pre} />}
        {!pre && !finished && <ShoutHost f={f} v={v} mySide={mySide} enabled={!hidden && !peekingAtWork(g, f)} />}
        {!pre && !finished && <MomentHost f={f} elapsed={v.clock.elapsed} />}
        {!pre && !finished && <CoreoHost f={f} elapsed={v.clock.elapsed} enabled={!pre} />}
        {!pre && !finished && <QuizHost f={f} v={v} enabled={!pre} />}
        {replay && <ReplayModal f={f} v={v} m={m} onClose={() => setReplay(false)} />}
        {!pre && <div className="live-controls">
          {finished ? (
            <button className="btn primary block" onClick={onClose}>Fechar</button>
          ) : (
            <>
              <div className="seg">
                {([1, 2, 3] as Speed[]).map((sp) => (
                  <button key={sp} className={speed === sp ? 'on' : ''} onClick={() => setSpeed(sp)}>{sp === 1 ? 'Normal' : sp === 2 ? 'Rápido' : 'Turbo'}</button>
                ))}
              </div>
              {phaseSkip && <button className="btn sm" onClick={() => skipTo(phaseSkip.t, phaseSkip.l)}><FastForward size={14} /> {phaseSkip.l}</button>}
            </>
          )}
        </div>}
      </div>
    </div>,
    document.body,
  );
}

function Stats({ v }: { v: LiveView }) {
  const cnt = (kind: LiveItem['kind'], side: 'home' | 'away') => v.feed.filter((i) => i.kind === kind && i.side === side).length;
  const rows: [string, number, number][] = [
    ['Finalizações', v.stats.shots[0], v.stats.shots[1]],
    ['No alvo', v.stats.onTarget[0], v.stats.onTarget[1]],
    ['Escanteios', v.stats.corners[0], v.stats.corners[1]],
    ['Defesas do goleiro', cnt('defesa', 'away'), cnt('defesa', 'home')],
    ['Faltas', cnt('falta', 'home'), cnt('falta', 'away')],
    ['Impedimentos', cnt('impedimento', 'home'), cnt('impedimento', 'away')],
    ['Cartões', v.cards.home + v.cards.reds[0], v.cards.away + v.cards.reds[1]],
    ['Substituições', cnt('substituicao', 'home'), cnt('substituicao', 'away')],
  ];
  return (
    <div className="live-stats">
      <div className="stat-row">
        <b>{v.stats.possHome}%</b><span className="tiny muted">Posse de bola</span><b>{100 - v.stats.possHome}%</b>
      </div>
      <div className="poss"><span style={{ width: `${v.stats.possHome}%` }} /></div>
      <div className="stat-grid">
        {rows.map(([l, a, b]) => (
          <div key={l} className="stat-row small"><b>{a}</b><span className="tiny muted">{l}</span><b>{b}</b></div>
        ))}
      </div>
    </div>
  );
}

/** Mostra a comemoração por alguns segundos quando sai um gol novo. */
function useGoalFlash(v: LiveView, f: Fixture, my: string) {
  const [flash, setFlash] = useState<{ key: string; mine: boolean; text: string } | null>(null);
  const seen = useRef<string | null>(null);
  const goal = v.lastGoal;
  const key = goal ? `${f.id}-${goal.at}-${goal.side}` : null;
  useEffect(() => {
    if (!key || !goal || key === seen.current) return;
    const first = seen.current === null;
    seen.current = key;
    if (first && v.clock.elapsed - goal.at > 2) return; // abriu a tela depois do gol
    const mine = (goal.side === 'home' ? f.home : f.away) === my;
    setFlash({ key, mine, text: goal.text });
    const t = setTimeout(() => setFlash(null), 2600);
    return () => clearTimeout(t);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return flash;
}

/** Faixa da arquibancada: clima do setor e o que acontece ao seu redor. */
/** Antes do apito: escolher o que levar para a arquibancada. */
function FlagPicker({ f }: { f: Fixture }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  if (!canPickFlag(g, f)) return null;
  const chosen = FLAGS.find((x) => x.id === flagOf(g, f.id));
  return (
    <div className="md-flags">
      <div className="small bold">🚩 O que levar para a arquibancada?</div>
      {chosen ? <div className="small muted">{chosen.emoji} {chosen.name} garantido: clima +{chosen.clima}.</div> : (
        <div className="row wrap gap">
          {FLAGS.map((x) => <button key={x.id} className="btn sm" title={x.desc} onClick={() => run((s) => pickFlag(s, f.id, x.id))}>{x.emoji} {x.name} · R$ {x.cost}</button>)}
        </div>
      )}
      <MyFlags f={f} />
    </div>
  );
}

/** Bandeirões personalizados (Social › Torcida) prontos para levar. */
function MyFlags({ f }: { f: Fixture }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const list = (g.festa?.flags ?? []).filter((x) => x.uses > 0);
  if (!canCarry(g, f) || list.length === 0) return null;
  const cur = carriedFlag(g, f.id);
  if (cur) return <div className="small muted" style={{ marginTop: 6 }}>🚩 Seu bandeirão "{cur.msg}" ({SIZES[cur.size].meters}) vai junto: clima +{SIZES[cur.size].clima}.</div>;
  return (
    <div className="row wrap gap" style={{ marginTop: 6 }}>
      {list.map((x) => (
        <button key={x.id} className="btn sm" disabled={x.readyAt > g.now} title={x.readyAt > g.now ? 'Ainda em confecção' : x.msg} onClick={() => run((s) => carryFlag(s, f.id, x.id))}>
          <span style={{ display: 'inline-block', verticalAlign: 'middle', marginRight: 4 }}><FlagArt pattern={x.pattern} colors={x.colors} msg="" small w={30} /></span>{x.msg.slice(0, 14)}
        </button>
      ))}
    </div>
  );
}

function StandStrip({ f, elapsed, diff, lastGoalMine }: { f: Fixture; elapsed: number; diff: number; lastGoalMine: boolean | null }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const base = (planOf(g, f.id)?.clima ?? climaOf(g, f)) + standBonus(g, f.id, elapsed);
  const clima = Math.max(0, Math.min(100, Math.round(base + diff * 6 + (lastGoalMine === true ? 12 : lastGoalMine === false ? -10 : 0))));
  const line = (lastGoalMine === null ? standExtraLine(g, f.id, elapsed) : null) ?? standLine(g, f, elapsed, diff, lastGoalMine);
  const bars = Math.max(3, Math.round(clima / 12));
  const wait = chantReadyIn(g, f.id, elapsed);
  return (
    <div className="md-stand">
      <div className="md-clima"><b>{clima}</b><i>{climaLabel(clima)}</i></div>
      <div className="md-wave" aria-hidden>{Array.from({ length: bars }, (_, i) => <span key={i} style={{ animationDelay: `${(i % 4) * 0.15}s`, animationDuration: `${1.2 - clima / 150}s` }} />)}</div>
      <div key={line} className="small now-line grow">{line}</div>
      <div className="md-chants">
        {CHANTS.map((c) => (
          <button key={c.id} className={`btn sm${c.fit === (diff < 0 ? 'perdendo' : diff > 0 ? 'ganhando' : 'empatando') ? ' primary' : ''}`} disabled={wait > 0 || elapsed < 1} title={c.desc} onClick={() => run((s) => singChant(s, f.id, c.id, elapsed, diff))}>{c.emoji} {c.name}</button>
        ))}
        {wait > 0 && <span className="tiny muted">voz descansando {wait} min</span>}
      </div>
    </div>
  );
}
