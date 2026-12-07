import type { CSSProperties, ReactNode } from 'react';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { useGame } from '../../store/gameStore';
import { posterHeadline, titleKeyOf, type FinalStage, type FinalTheme } from '../../data/finalThemes';
import { finalCountdown, finalPrep, finalThemeFor, themeById, type FinalRun } from '../../engine/finalDay';
import { fmtWeekdayDate, fmtTime } from '../../engine/time';
import { compLabel, isFinal } from '../../engine/league';
import { venueOf } from '../../engine/world';
import type { Fixture } from '../../engine/types';
import { CompMark, Crest } from './ui';
import { Trophy } from './Trophy';
import { Beams, Stars, StadiumSilhouette, Waves, titlesIn } from './PosterArt';
import '../finalBanner.css';

export const themeStyle = (t: FinalTheme): CSSProperties => ({ ['--fb-c1' as string]: t.c1, ['--fb-c2' as string]: t.c2, ['--fb-ac' as string]: t.accent, ['--fb-ink' as string]: t.ink });

export type FinalVariant = 'hero' | 'wide' | 'strip' | 'mini';
interface PosterProps {
  theme: FinalTheme;
  variant?: FinalVariant;
  /** logo do campeonato: id e grupo de CompMark */
  comp: string;
  group?: string;
  /** "FINAL", "RODADA DECISIVA" */
  kicker?: string;
  home?: string;
  away?: string;
  place?: string;
  /** cidade-sede em letras grandes */
  city?: string;
  when?: string;
  season?: number;
  stage?: FinalStage;
  /** é uma final (e não uma rodada decisiva de pontos corridos) */
  final?: boolean;
  /** título do cartaz (sobrescreve o padrão do momento) */
  headline?: [string, string];
  ribbon?: string;
  result?: { text: string; champion: boolean };
  prep?: { key: string; emoji: string; label: string; done: boolean }[];
  className?: string;
  children?: ReactNode;
}

/** Tamanho (em cqw) da cidade-sede, para caber em uma linha. */
const citySize = (name: string, max: number) => Math.min(max, 88 / (Math.max(name.length, 4) * 0.56));

/** Cartaz de uma decisão, no estilo do campeonato (cores, palco de luz, troféu, escudos com estrelas, estádio). */
export function FinalPoster({ theme, variant = 'hero', comp, group, kicker, home, away, place, city, when, season, stage = 'grande', final = true, headline, ribbon, result, prep, className = '', children }: PosterProps) {
  const g = useGame((s) => s.game);
  const logo = <CompMark comp={comp} group={group} name={theme.name} height={variant === 'hero' ? 38 : 26} />;
  const tkey = titleKeyOf(theme.id);
  const cls = `fb fb-${theme.pattern} fb-${variant} fb-st-${stage} ${className}`;
  if (variant === 'strip' || variant === 'mini' || !home || !away) {
    const v = variant === 'hero' || variant === 'wide' ? 'strip' : variant;
    return (
      <div className={`fb fb-${theme.pattern} fb-${v} fb-st-${stage} ${className}`} style={themeStyle(theme)} data-theme={theme.id}>
        <div className="fb-lights" aria-hidden />
        <div className="fb-body">
          {v === 'strip' && logo}
          <div>
            <div className="fb-kicker">{kicker ?? theme.kicker}</div>
            <div className="fb-title">{theme.tagline}</div>
          </div>
          {ribbon && <span className="fb-ribbon">{ribbon}</span>}
          <span className="fb-mini-trophy" aria-hidden><Trophy kind={tkey} size={v === 'strip' ? 30 : 24} /></span>
          {children}
        </div>
      </div>
    );
  }
  const [h1, h2] = headline ?? posterHeadline(stage, final, theme.name);
  const hasTag = theme.tagline.trim().toLowerCase() !== 'final';
  const compLine = `${theme.name}${season ? ` ${season}` : ''}`;
  const cityName = city?.toUpperCase();
  const teams = (
    <>
      <div className="team"><Stars n={titlesIn(g, home, theme.id)} /><Crest clubId={home} size={variant === 'wide' ? 56 : 70} /><span>{clubById(home).short}</span></div>
      <div className="mid">VS</div>
      <div className="team"><Stars n={titlesIn(g, away, theme.id)} /><Crest clubId={away} size={variant === 'wide' ? 56 : 70} /><span>{clubById(away).short}</span></div>
    </>
  );
  if (variant === 'wide') {
    return (
      <div className={cls} style={themeStyle(theme)} data-theme={theme.id}>
        <div className="fb-lights" aria-hidden />
        <Waves clubId={home} side="l" /><Waves clubId={away} side="r" />
        <StadiumSilhouette />
        <div className="fb-wide-grid">
          <div className="fb-wide-left">
            <div className="fb-comp-row">{logo}<span className="fb-kicker">{h1} {h2}</span></div>
            {hasTag && <div className="fb-tagline">{theme.tagline}</div>}
            {cityName && <div className="fb-city" style={{ fontSize: `${citySize(cityName, 11.5)}cqw` }}>{cityName}</div>}
            <div className="fb-year">{final ? 'FINAL' : 'DECISÃO'} {season ?? ''}</div>
            <div className="fb-vs">{teams}</div>
            {when && <div className="fb-when">{when}</div>}
          </div>
          <div className="fb-trophy-wrap"><Beams /><Trophy kind={tkey} size={110} detailed /></div>
        </div>
        {ribbon && <span className="fb-ribbon fb-ribbon-abs">{ribbon}</span>}
        {result && <div className={`fb-result fb-result-abs ${result.champion ? 'camp' : ''}`}>{result.text}</div>}
        {children && <div className="fb-actions fb-actions-abs">{children}</div>}
      </div>
    );
  }
  return (
    <div className={cls} style={themeStyle(theme)} data-theme={theme.id}>
      <div className="fb-lights" aria-hidden />
      <StadiumSilhouette />
      <div className="fb-body">
        <div className="fb-top">
          {logo}
          <div className="grow">
            <div className="fb-kicker">{kicker ?? theme.kicker}</div>
            <div className="fb-tag">{compLine}</div>
          </div>
          {ribbon && <span className="fb-ribbon">{ribbon}</span>}
        </div>
        <div className="fb-headline"><span>{h1}</span><b>{h2}</b></div>
        {hasTag && <div className="fb-tagline">{theme.tagline}</div>}
        {cityName && <div className="fb-city" style={{ fontSize: `${citySize(cityName, 15)}cqw` }}>{cityName}</div>}
        <div className="fb-show">
          <Waves clubId={home} side="l" /><Waves clubId={away} side="r" />
          <div className="team"><Stars n={titlesIn(g, home, theme.id)} /><Crest clubId={home} size={70} /><span>{clubById(home).short}</span></div>
          <div className="fb-trophy-wrap"><Beams /><Trophy kind={tkey} size={96} detailed /></div>
          <div className="team"><Stars n={titlesIn(g, away, theme.id)} /><Crest clubId={away} size={70} /><span>{clubById(away).short}</span></div>
        </div>
        {(place || when) && <div className="fb-info">{when && <span>📅 {when}</span>}{place && <span>🏟️ {place}</span>}</div>}
        {result && <div className={`fb-result ${result.champion ? 'camp' : ''}`}>{result.text}</div>}
        {prep && prep.length > 0 && <div className="fb-chips">{prep.map((p) => <span key={p.key} className={`fb-chip ${p.done ? 'ok' : ''}`}>{p.done ? '✓' : p.emoji} {p.label}</span>)}</div>}
        {children && <div className="fb-actions">{children}</div>}
      </div>
    </div>
  );
}

/** Cartaz de uma partida concreta (final ou rodada decisiva). Devolve null para jogos comuns. */
export function FinalBanner({ f, variant = 'hero', children, prep = false }: { f: Fixture; variant?: FinalVariant; children?: ReactNode; prep?: boolean }) {
  const g = useGame((s) => s.game)!;
  const theme = finalThemeFor(g, f);
  if (!theme) return null;
  const run = g.finalDay?.runs.find((r) => r.fixtureId === f.id);
  const v = venueOf(f);
  const mine = f.home === g.character.clubId || f.away === g.character.clubId;
  const ribbon = f.played ? undefined : finalCountdown(g, f) || undefined;
  const left = f.kickoff - g.now;
  const stage: FinalStage = f.played ? 'encerrada' : left <= 0 ? 'ao-vivo' : left <= 7 * 86_400_000 ? 'grande' : 'definida';
  const final = isFinal(f);
  const champ = run?.outcome === 'campeao';
  return (
    <FinalPoster
      theme={theme} variant={variant} comp={f.comp} group={f.group}
      home={f.home} away={f.away} stage={stage} final={final} season={new Date(f.kickoff).getUTCFullYear()} city={cityById(v.cityId).name}
      headline={f.played && champ ? ['CAMPEÃO', theme.name.toUpperCase()] : undefined}
      place={`${v.stadium} • ${cityById(v.cityId).name}`} when={`${fmtWeekdayDate(f.kickoff)} • ${fmtTime(f.kickoff)}`}
      ribbon={ribbon}
      result={f.played && run?.outcome ? resultText(run, f) : undefined}
      prep={prep && mine && !f.played ? finalPrep(g, f) : undefined}
    >{children}</FinalPoster>
  );
}

function resultText(run: FinalRun, f: Fixture) {
  const sc = `${clubById(f.home).short} ${f.hg} x ${f.ag} ${clubById(f.away).short}`;
  if (run.outcome === 'campeao') return { text: `🏆 Campeão! ${sc}`, champion: true };
  if (run.outcome === 'vice') return { text: `💔 Vice • ${sc}`, champion: false };
  return { text: `${run.outcome === 'V' ? '✅ Vitória' : run.outcome === 'E' ? '➖ Empate' : '❌ Derrota'} • ${sc}`, champion: false };
}

/** Faixa pequena para uma partida: usada no jogo ao vivo e nos detalhes. */
export function finalLabel(f: Fixture) { return compLabel(f); }
export { themeById };
