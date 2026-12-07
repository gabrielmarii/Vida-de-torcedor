import type { CSSProperties, ReactNode } from 'react';
import { clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { useGame } from '../../store/gameStore';
import type { FinalTheme } from '../../data/finalThemes';
import { finalCountdown, finalPrep, finalThemeFor, themeById, type FinalRun } from '../../engine/finalDay';
import { fmtWeekdayDate, fmtTime } from '../../engine/time';
import { compLabel } from '../../engine/league';
import { venueOf } from '../../engine/world';
import type { Fixture } from '../../engine/types';
import { CompMark, Crest } from './ui';
import '../finalBanner.css';

export const themeStyle = (t: FinalTheme): CSSProperties => ({ ['--fb-c1' as string]: t.c1, ['--fb-c2' as string]: t.c2, ['--fb-ac' as string]: t.accent, ['--fb-ink' as string]: t.ink });

export type FinalVariant = 'hero' | 'strip' | 'mini';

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
  when?: string;
  ribbon?: string;
  result?: { text: string; champion: boolean };
  prep?: { key: string; emoji: string; label: string; done: boolean }[];
  className?: string;
  children?: ReactNode;
}

/** Cartaz de uma decisão, no estilo do campeonato (cores, padrão, logo, tipografia). */
export function FinalPoster({ theme, variant = 'hero', comp, group, kicker, home, away, place, when, ribbon, result, prep, className = '', children }: PosterProps) {
  const logo = <CompMark comp={comp} group={group} name={theme.name} height={variant === 'hero' ? 38 : 26} />;
  if (variant !== 'hero') {
    return (
      <div className={`fb fb-${theme.pattern} fb-${variant} ${className}`} style={themeStyle(theme)} data-theme={theme.id}>
        <div className="fb-body">
          {variant === 'strip' && logo}
          <div>
            <div className="fb-kicker">{kicker ?? theme.kicker}</div>
            <div className="fb-title">{theme.tagline}</div>
          </div>
          {ribbon && <span className="fb-ribbon">{ribbon}</span>}
          {children}
        </div>
      </div>
    );
  }
  return (
    <div className={`fb fb-${theme.pattern} ${className}`} style={themeStyle(theme)} data-theme={theme.id}>
      <div className="fb-body">
        <div className="fb-top">
          {logo}
          <div>
            <div className="fb-kicker">{kicker ?? theme.kicker}</div>
            <div className="fb-tag">{theme.trophy}</div>
          </div>
          {ribbon && <span className="fb-ribbon">{ribbon}</span>}
        </div>
        <div className="fb-title">{theme.tagline}<b>.</b></div>
        {home && away && (
          <div className="fb-vs">
            <div className="team"><Crest clubId={home} size={54} />{clubById(home).short}</div>
            <div className="mid">X<small>{theme.emoji}</small></div>
            <div className="team"><Crest clubId={away} size={54} />{clubById(away).short}</div>
          </div>
        )}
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
  return (
    <FinalPoster
      theme={theme} variant={variant} comp={f.comp} group={f.group}
      home={f.home} away={f.away}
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
