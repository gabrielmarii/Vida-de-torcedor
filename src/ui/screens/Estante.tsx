import { useMemo, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { CLUBS, clubById } from '../../data/clubs';
import { clubTitles, totalTitles, type TitleGroup } from '../../engine/titles';
import { Crest, Modal } from '../components/ui';
import { Trophy } from '../components/Trophy';
import { FinalPoster } from '../components/FinalBanner';
import { themeById } from '../../engine/finalDay';
import { isFinal } from '../../engine/league';
import { venueOf } from '../../engine/world';
import { cityById } from '../../data/cities';
import { fmtWeekdayDate, fmtTime } from '../../engine/time';
import { BRA_F, BRA_M } from '../../data/nations';
import { LendaGold } from './Lenda';
import '../estante.css';

const PER_SHELF = 3;

/** Meu time › Estante: troféus do clube, com ano em plaquinha; títulos do jogo entram sozinhos. */
export function Estante() {
  const g = useGame((s) => s.game)!;
  const mine = g.character.clubId;
  const [clubId, setClubId] = useState(mine);
  const [open, setOpen] = useState<TitleGroup | null>(null);
  const club = clubById(clubId);
  // save de um campeonato só: os times dele
  const clubs = g.focus ? Array.from(new Set([mine, ...g.focus.clubs])) : CLUBS.map((c) => c.id);
  const groups = useMemo(() => clubTitles(g, clubId), [g, clubId, g.league.titles]);
  const total = totalTitles(groups);
  const last = groups.reduce<TitleGroup | null>((a, t) => (!a || t.latest > a.latest ? t : a), null);
  const shelves: TitleGroup[][] = [];
  for (let i = 0; i < groups.length; i += PER_SHELF) shelves.push(groups.slice(i, i + PER_SHELF));
  if (shelves.length === 0) shelves.push([]);
  const gameCount = groups.reduce((a, t) => a + t.game.length, 0);
  return (
    <div className="stack">
      <div className="estante" style={{ ['--c1' as string]: club.colors[0], ['--c2' as string]: club.colors[1] }}>
        <div className="estante-top">
          <select className="input estante-pick" value={clubId} onChange={(e) => setClubId(e.target.value)} aria-label="Clube da estante">
            {clubs.map((id) => <option key={id} value={id}>{id === mine ? `★ ${clubById(id).name}` : clubById(id).name}</option>)}
            {!g.focus && <><option value={BRA_M}>🇧🇷 Seleção Brasileira (masculina)</option>
            <option value={BRA_F}>🇧🇷 Seleção Brasileira (feminina)</option></>}
          </select>
          <div className="estante-count"><b>{total}</b> títulos{gameCount > 0 && <span> • {gameCount} no jogo</span>}</div>
        </div>
        {clubId === mine && <LendaGold compact />}
        <div className="estante-case">
          {shelves.map((row, i) => (
            <div key={i} className="estante-shelf">
              {row.map((t) => (
                <button key={t.key + t.label} className={`estante-item ${t.game.length ? 'new' : ''}`} onClick={() => setOpen(t)} aria-label={`${t.label}: ${t.total} título(s)`}>
                  <span className="estante-glow" />
                  <Trophy kind={t.key} />
                  {t.total > 1 && <span className="estante-n">×{t.total}</span>}
                  <span className="estante-plate">{t.latest || '—'}</span>
                  <span className="estante-name">{t.label}</span>
                </button>
              ))}
              {row.length === 0 && <div className="estante-empty">Ainda sem troféus.<br />O primeiro título do jogo entra aqui sozinho.</div>}
              <div className="estante-board" />
            </div>
          ))}
          <div className="estante-base">
            <Crest clubId={clubId} size={54} />
            <span className="estante-credit">{club.name}</span>
          </div>
        </div>
        <div className="estante-motto">
          {last ? <>ÚLTIMA CONQUISTA: <b>{last.label} {last.latest}</b></> : 'A HISTÓRIA COMEÇA AQUI.'}
        </div>
        <div className="tiny dim center" style={{ padding: '0 6px 6px' }}>A estante começou zerada: só contam os títulos conquistados a partir de 2027, e eles entram sozinhos.</div>
      </div>
      {clubId === mine && <FinalsPlayed />}
      {open && (
        <Modal title={`${open.label} • ${open.total}×`} onClose={() => setOpen(null)}>
          <div className="stack" style={{ gap: 10 }}>
            <div className="center"><Trophy kind={open.key} size={96} /></div>
            <div className="row wrap" style={{ gap: 6 }}>
              {open.years.map((yr, i) => <span key={`${yr}-${i}`} className={`chip ${open.game.includes(yr) ? 'on' : ''}`}>{yr}{open.game.includes(yr) ? ' ⭐' : ''}</span>)}
            </div>
            {open.total > open.years.length && <div className="tiny dim">Mostrando só os anos mais recentes: {open.total} títulos no total.</div>}
          </div>
        </Modal>
      )}
    </div>
  );
}

/** Cartazes das decisões que o seu time disputou no jogo (campeão ou vice, com o gasto da semana). */
function FinalsPlayed() {
  const g = useGame((s) => s.game)!;
  const runs = (g.finalDay?.runs ?? []).filter((r) => r.outcome).slice().reverse();
  if (!runs.length) return null;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="small bold">🎟️ Decisões que você viveu</div>
      {runs.map((r) => {
        const th = themeById(r.themeId);
        const f = g.league.fixtures.find((x) => x.id === r.fixtureId);
        const camp = r.outcome === 'campeao';
        return (
          <FinalPoster key={r.fixtureId} theme={th} variant={f ? 'wide' : 'strip'} comp={f?.comp ?? 'copa'} group={f?.group} kicker={`${th.finalName} ${r.season}`}
            home={f?.home} away={f?.away} stage="encerrada" final={!!f && isFinal(f)} season={r.season}
            city={f ? cityById(venueOf(f).cityId).name : undefined}
            when={f ? `${fmtWeekdayDate(f.kickoff)} • ${fmtTime(f.kickoff)}` : undefined}
            headline={camp ? ['CAMPEÃO', th.name.toUpperCase()] : r.outcome === 'vice' ? ['VICE', th.name.toUpperCase()] : undefined}
            result={r.score ? { text: `${camp ? '🏆 Campeão' : r.outcome === 'vice' ? '💔 Vice' : r.outcome === 'V' ? '✅ Vitória' : r.outcome === 'E' ? '➖ Empate' : '❌ Derrota'} • ${r.score}`, champion: camp } : undefined}
            ribbon={f ? undefined : camp ? '🏆 Campeão' : r.outcome === 'vice' ? 'Vice' : r.outcome === 'V' ? 'Vitória' : r.outcome === 'E' ? 'Empate' : 'Derrota'} />
        );
      })}
      <div className="tiny dim">{runs.map((r) => `${r.score ?? ''}${r.spent ? ` • gastou R$ ${Math.round(r.spent)}` : ''}${r.via === 'cambista' ? ' • cambista' : r.via === 'fila' ? ' • fila virtual' : ''}`).join(' | ')}</div>
    </div>
  );
}
