// Cidade viva: mapa ilustrado do Início. Cada lugar mostra o que está acontecendo agora e
// abre as ações que já existem no jogo. A luz muda com a hora e o estádio acende em dia de jogo.
import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { cityById } from '../../data/cities';
import { cityLight, cityPlaces, cineText, whereInCity, type CineId, type CityLight, type PlaceId } from '../../engine/cityMap';
import { conflictsWithWork, eat, leisure, sleep } from '../../engine/actions';
import { liveFixture } from '../../engine/live';
import { matchDayFixture } from '../../engine/matchDay';
import { weatherOf } from '../../engine/narration';
import { MIN, fmtTime, fmtWeekdayDate } from '../../engine/time';
import { isFlex } from '../../engine/work';
import { homeOfficeActive, startHomeOffice } from '../../engine/workFlex';
import { hasCine, useCine } from './Cine';
import { MatchDayPlanner } from './MatchDay';
import type { GameState } from '../../engine/types';
import diaP from '../../assets/cidade/cidade-dia-p.webp';
import diaL from '../../assets/cidade/cidade-dia-l.webp';
import tardeP from '../../assets/cidade/cidade-tarde-p.webp';
import tardeL from '../../assets/cidade/cidade-tarde-l.webp';
import noiteP from '../../assets/cidade/cidade-noite-p.webp';
import noiteL from '../../assets/cidade/cidade-noite-l.webp';
import jogoP from '../../assets/cidade/cidade-jogo-p.webp';
import jogoL from '../../assets/cidade/cidade-jogo-l.webp';
import './city.css';

const ART: Record<CityLight, [string, string]> = { dia: [diaP, diaL], tarde: [tardeP, tardeL], noite: [noiteP, noiteL], jogo: [jogoP, jogoL] };
const WIDE = '(orientation: landscape), (min-width: 700px)';
/** posição de cada lugar na imagem, em %: [retrato, paisagem] (saem da câmera 3D que gerou a arte) */
const PINS: Record<PlaceId, [[number, number], [number, number]]> = {
  casa: [[80.8, 67.8], [62.6, 66.4]],
  trabalho: [[21, 39], [33, 38]],
  boteco: [[27, 70], [39.2, 72.6]],
  mercado: [[73.5, 42.3], [59.5, 37.8]],
  estadio: [[43.7, 11.5], [46, 14.4]],
  praca: [[49, 58.7], [48.1, 56.2]],
};

function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const m = window.matchMedia(WIDE);
    const h = () => setWide(m.matches);
    m.addEventListener('change', h);
    return () => m.removeEventListener('change', h);
  }, []);
  return wide;
}

export function CityMap() {
  // o mapa só recalcula a cada 5 minutos do jogo ou quando algo do personagem muda
  const slot = useGame((s) => Math.floor(s.game!.now / (5 * MIN)));
  const me = useGame((s) => { const g = s.game!; return `${g.location.cityId}|${g.location.transit}|${g.activity?.label}|${Math.round(g.needs.energy / 5)}|${Math.round(g.needs.satiety / 5)}|${g.job?.title}`; });
  const view = useMemo(() => {
    const g = useGame.getState().game!;
    return { light: cityLight(g), places: cityPlaces(g), here: whereInCity(g), sky: weatherOf(g.character.homeCityId, g.now) };
  }, [slot, me]); // eslint-disable-line react-hooks/exhaustive-deps
  const cityId = useGame((s) => s.game!.character.homeCityId);
  const wide = useWide();
  const [sel, setSel] = useState<PlaceId | null>(null);
  const [plan, setPlan] = useState(false);
  const [artP, artL] = ART[view.light];
  const pin = (id: PlaceId) => PINS[id][wide ? 1 : 0];
  const place = view.places.find((p) => p.id === sel);
  // aproxima o lugar tocado e o deixa na parte livre, fora do painel de ações
  const Z = 1.9;
  const shift = (at: number, to: number) => Math.min(0, Math.max(100 - 100 * Z, to - at * Z));
  const zoom = sel ? `translate(${shift(pin(sel)[0], wide ? 27 : 50)}%, ${shift(pin(sel)[1] + 6, wide ? 50 : 32)}%) scale(${Z})` : undefined;
  const now = slot * 5 * MIN;

  return (
    <section className={`city light-${view.light} ${sel ? 'zoomed' : ''}`} aria-label={`Mapa de ${cityById(cityId).name}`}>
      <div className="city-world" style={{ transform: zoom }}>
        <img key={view.light} src={wide ? artL : artP} alt="" className="city-img" decoding="async" onClick={() => setSel(null)} />
        {view.places.map((p) => (
          <button key={p.id} className={`city-pin ${p.tone} ${p.hot ? 'hot' : ''} ${sel === p.id ? 'on' : ''}`} style={{ left: `${pin(p.id)[0]}%`, top: `${pin(p.id)[1]}%` }} onClick={() => setSel(p.id)} aria-label={`${p.name}: ${p.status}`}>
            <span className="cp-ico" aria-hidden>{p.emoji}</span>
            <span className="cp-txt"><b>{p.name}</b>{(p.hot || view.here === p.id) && <small>{p.status}</small>}</span>
            {view.here === p.id && <span className="cp-me">Você</span>}
          </button>
        ))}
      </div>
      {(view.sky.cond === 'chuva' || view.sky.cond === 'tempestade') && <i className="city-rain" aria-hidden />}
      {!sel && (
        <div className="city-head">
          <b>{cityById(cityId).name}</b>
          <span>{fmtTime(now)} • {fmtWeekdayDate(now)}</span>
          {!view.here && <span className="city-away">Você está fora da cidade</span>}
        </div>
      )}
      {place && (
        <div className="city-sheet">
          <div className="cs-head">
            <button className="icon-btn" onClick={() => setSel(null)} aria-label="Voltar ao mapa"><ChevronLeft size={20} /></button>
            <div className="grow"><b>{place.name}</b><small className={place.tone}>{place.status}</small></div>
          </div>
          <PlaceActions id={place.id} away={!view.here} onPlan={() => setPlan(true)} />
        </div>
      )}
      {plan && <Planner onClose={() => setPlan(false)} />}
    </section>
  );
}

function Planner({ onClose }: { onClose: () => void }) {
  const f = matchDayFixture(useGame((s) => s.game)!);
  return f ? <MatchDayPlanner f={f} onClose={onClose} /> : null;
}

interface Act { label: string; main?: boolean; off?: string | false; fn: () => void }

function PlaceActions({ id, away, onPlan }: { id: PlaceId; away: boolean; onPlan: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const setLiveOpen = useGame((s) => s.setLiveOpen);
  const go = useNav((s) => s.go);
  const push = useCine((s) => s.push);
  const [ask, setAsk] = useState<string | null>(null);
  const busy = !!g.activity && g.activity.until > g.now;
  const far: string | false = away ? 'Você está fora da cidade.' : busy ? `Você está ocupado: ${g.activity!.label}.` : false;
  /** ação que gasta tempo: avisa uma vez se cair no expediente */
  const timed = (label: string, minutes: number, fn: (s: GameState) => { ok: boolean; msg: string }, main = false): Act => ({
    label: ask === label ? 'Conta como falta. Ir mesmo?' : label, main, off: far,
    fn: () => { if (ask !== label && conflictsWithWork(g, minutes)) setAsk(label); else { setAsk(null); run(fn); } },
  });
  const f = id === 'estadio' ? matchDayFixture(g) : undefined;

  const acts: Record<PlaceId, () => Act[]> = {
    casa: () => [
      timed('😴 Dormir', 8 * 60, (s) => sleep(s), true),
      timed('🍳 Cozinhar', 45, (s) => eat(s, 'casa')),
      timed('🛋️ Descansar', 120, (s) => leisure(s, 'descansar')),
      { label: '🏠 Moradia', fn: () => go('perfil', 'moradia') },
    ],
    trabalho: () => [
      { label: g.job ? '💼 Meu emprego' : '🔎 Procurar vaga', main: true, fn: () => go('trabalho') },
      ...(g.job && isFlex(g.job) && !homeOfficeActive(g) ? [{ label: '💻 Home office', off: far as Act['off'], fn: () => { run((s) => startHomeOffice(s, 4)); } }] : []),
    ],
    boteco: () => [
      { label: '🍻 Entrar', main: true, fn: () => go('perfil', 'comida', { sub: 'boteco' }) },
      { label: '👥 Chamar galera', fn: () => go('social') },
    ],
    mercado: () => [
      { label: '🛒 Fazer compras', main: true, fn: () => go('perfil', 'comida', { sub: 'mercado' }) },
      { label: '🧊 Ver geladeira', fn: () => go('perfil', 'comida', { sub: 'geladeira' }) },
    ],
    estadio: () => [
      ...(liveFixture(g) ? [{ label: '🔴 Ver o jogo', main: true, fn: () => setLiveOpen(true) }] : f && !f.played ? [{ label: '🚶 Ir ao jogo', main: true, fn: onPlan }] : []),
      { label: '🎟️ Ingressos', fn: () => go('time', 'ingressos') },
      { label: '👕 Meu time', fn: () => go('time') },
      ...(f && hasCine(g.character.clubId) ? [{ label: '🎬 Ver cenas', fn: () => (['chegada', 'hino', 'gol', 'festa'] as CineId[]).forEach((c) => push({ id: c, key: `previa-${c}`, text: previewText(g, c) })) }] : []),
    ],
    praca: () => [
      { label: '👥 Ver a galera', main: true, fn: () => go('social') },
      { label: '💬 Convites', fn: () => go('telefone', 'resenha') },
    ],
  };
  const list = acts[id]();
  const why = list.find((a) => a.off)?.off;
  return (
    <>
      <div className="cs-acts">{list.map((a) => <button key={a.label} className={`btn ${a.main ? 'primary' : ''}`} disabled={!!a.off} onClick={a.fn}>{a.label}</button>)}</div>
      {why && <div className="tiny muted">{why}</div>}
    </>
  );
}

/** Prévia sem inventar placar: usa o próximo jogo e textos neutros. */
function previewText(g: GameState, id: CineId) {
  const f = matchDayFixture(g)!;
  const t = cineText(g, f, id);
  return id === 'festa' ? { kicker: 'Prévia', title: t.title, line: 'É assim que a rua fica depois de uma vitória.' } : id === 'gol' ? { ...t, kicker: 'Prévia', line: 'Aparece na hora em que seu time marca.' } : t;
}
