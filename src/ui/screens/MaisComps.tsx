// Tabelas do Brasileirão Feminino, da Libertadores Feminina, do Brasileiro Sub-20 e das ligas da
// Argentina e do Uruguai. Participantes reais, tabela e resultados simulados. Dá para ir ao estádio:
// os jogos aparecem em Ingressos > Outros jogos e, aqui, com atalho para ingresso e viagem.
import { useState } from 'react';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import { baseClubId, clubById } from '../../data/clubs';
import { cityById } from '../../data/cities';
import { isClassic, standings } from '../../engine/league';
import { LIGA_IDS, MAIS_DEFS, MAIS_IDS, baseStars, femId, maisChampion, maisGroups, sub17Id, sub20Id, type LigaComp, type MaisComp } from '../../engine/mais';
import { venueOf } from '../../engine/world';
import { salesOpen } from '../../engine/actions';
import { fmtDate, fmtTime } from '../../engine/time';
import type { Fixture } from '../../engine/types';
import { Card, CompMark, Notice, Seg } from '../components/ui';
import { MatchDetail } from '../components/MatchDetail';
import { useNav } from '../nav';
import { Game, Rows } from './BrasilComps';

const KO: Record<MaisComp, string[]> = {
  ...Object.fromEntries(LIGA_IDS.map((l) => [l, [] as string[]])) as Record<LigaComp, string[]>,
  'fem-a1': ['Quartas de final', 'Semifinal', 'Final'],
  'fem-lib': ['Quartas de final', 'Semifinal', 'Final'],
  sub20: ['Quartas de final', 'Semifinal', 'Final'],
  'fem-a2': [],
  'copa-sub20': ['Fase de 32', 'Oitavas de final', 'Quartas de final', 'Semifinal', 'Final'],
  'copa-arg': ['Primeira fase', 'Oitavas de final', 'Quartas de final', 'Semifinal', 'Final'],
  'copa-uru': ['Oitavas de final', 'Quartas de final', 'Semifinal', 'Final'],
  argentina: ['Oitavas de final', 'Quartas de final', 'Semifinal', 'Final'],
  uruguai: ['Final'],
  sub17: ['Quartas de final', 'Semifinal', 'Final'],
  'lib-sub20': ['Quartas de final', 'Semifinal', 'Final'],
  'copa-fem': ['Fase de 32', 'Oitavas de final', 'Quartas de final', 'Semifinal', 'Final'],
};
const ADVANCE: Record<MaisComp, number> = {
  ...Object.fromEntries(LIGA_IDS.map((l) => [l, 1])) as Record<LigaComp, number>, 'fem-a1': 8, 'fem-a2': 2, 'fem-lib': 2, sub20: 8, 'copa-sub20': 0, 'copa-arg': 0, argentina: 8, 'copa-uru': 0, uruguai: 1, sub17: 8, 'lib-sub20': 2, 'copa-fem': 0 };
const CUPS_ONLY = new Set<MaisComp>(['copa-sub20', 'copa-arg', 'copa-uru', 'copa-fem']);
const BASE_COMPS = new Set<string>(['sub17', 'sub20', 'copa-sub20', 'lib-sub20']);

function MyClub({ comp, onOpen }: { comp: MaisComp; onOpen: (id: string) => void }) {
  const g = useGame((s) => s.game)!;
  const { go } = useNav();
  const my = g.character.clubId;
  const ids = new Set([femId(my), sub20Id(my), sub17Id(my)]);
  const next = g.league.fixtures.filter((f) => f.comp === comp && !f.played && (ids.has(f.home) || ids.has(f.away)) && f.kickoff > g.now).sort((a, b) => a.kickoff - b.kickoff).slice(0, 3);
  if (!next.length) return null;
  return (
    <Card title={`🎟️ ${clubById(my).short}: próximos jogos na ${MAIS_DEFS[comp].short}`}>
      <div className="list">
        {next.map((f) => {
          const v = venueOf(f);
          const away = v.cityId !== (g.location.transit ? g.character.homeCityId : g.location.cityId);
          return (
            <div key={f.id} className="list-item">
              <div className="grow small"><b>{clubById(f.home).name} x {clubById(f.away).name}</b><div className="tiny dim">{fmtDate(f.kickoff)} {fmtTime(f.kickoff)} • {v.stadium}, {cityById(v.cityId).name}</div></div>
              <button className="btn sm" onClick={() => onOpen(f.id)}>Ver</button>
              <button className="btn sm" disabled={!salesOpen(g, f)} title={salesOpen(g, f) ? '' : 'Vendas ainda não abriram'} onClick={() => go('time', 'ingressos', { fixture: f.id })}>🎟️ Ingresso</button>
              {away && <button className="btn sm" onClick={() => go('viagens', 'planejar', { fixture: f.id })}>✈️ Viagem</button>}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/** Jogos para viajar: Bombonera, Monumental, clássicos e Centenário. */
function Featured({ comp, onOpen }: { comp: MaisComp; onOpen: (id: string) => void }) {
  const g = useGame((s) => s.game)!;
  const { go } = useNav();
  const upcoming = g.league.fixtures.filter((f) => f.comp === comp && !f.played && f.kickoff > g.now).sort((a, b) => a.kickoff - b.kickoff);
  const pick: Fixture[] = [];
  const add = (f?: Fixture) => { if (f && !pick.includes(f)) pick.push(f); };
  add(upcoming.find((f) => f.home === 'boca' && !f.venue));
  add(upcoming.find((f) => f.home === 'river' && !f.venue));
  add(upcoming.find((f) => f.venue === 'centenario'));
  for (const f of upcoming.filter((x) => isClassic(x))) { if (pick.length >= 4) break; add(f); }
  if (!pick.length) return null;
  pick.sort((a, b) => a.kickoff - b.kickoff);
  return (
    <Card title="✈️ Jogos para viajar" aside="Bombonera, Monumental, Centenário e clássicos">
      <div className="list">
        {pick.map((f) => {
          const v = venueOf(f);
          return (
            <div key={f.id} className="list-item">
              <div className="grow small"><b>{clubById(f.home).name} x {clubById(f.away).name}</b><div className="tiny dim">{fmtDate(f.kickoff)} {fmtTime(f.kickoff)} • {v.stadium}, {cityById(v.cityId).name}{isClassic(f) ? ' • clássico' : ''}</div></div>
              <button className="btn sm" onClick={() => onOpen(f.id)}>Ver</button>
              <button className="btn sm" disabled={!salesOpen(g, f)} title={salesOpen(g, f) ? '' : 'Vendas ainda não abriram'} onClick={() => go('time', 'ingressos', { fixture: f.id })}>🎟️ Ingresso</button>
              <button className="btn sm" onClick={() => go('viagens', 'planejar', { fixture: f.id })}>✈️ Viagem</button>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function BaseStars() {
  const g = useGame((s) => s.game)!;
  const my = g.character.clubId;
  const stars = baseStars(g.league, my);
  return (
    <Card title={`🌱 Revelações da base do ${clubById(my).short}`}>
      {stars.length === 0 ? <p className="small muted">Sem gols da equipe sub-20 ainda. Os artilheiros da base aparecem aqui e viram notícia no fim do ano.</p> : (
        <div className="list">{stars.map((x, i) => <div key={x.name} className="list-item small"><b style={{ width: 22 }}>{i + 1}</b><span className="grow">{x.name}</span><b>{x.goals} gols</b></div>)}</div>
      )}
      <Tip className="tiny dim">Contando Brasileiro Sub-17 e Sub-20, Libertadores Sub-20, Copa do Brasil Sub-20 e Copinha.</Tip>
    </Card>
  );
}

/** Caminho da base: a campanha das equipes sub-17 e sub-20 do seu clube em cada campeonato de base. */
function BasePath() {
  const g = useGame((s) => s.game)!;
  const my = g.character.clubId;
  const ids = new Set([sub17Id(my), sub20Id(my)]);
  const rows = ['sub17', 'sub20', 'copa-sub20', 'lib-sub20', 'copinha'].map((comp) => {
    let j = 0, w = 0, e = 0, d = 0, gp = 0, gc = 0, last: Fixture | undefined;
    for (const f of g.league.fixtures) {
      if (f.comp !== comp || !f.played || !(ids.has(f.home) || ids.has(f.away))) continue;
      const h = ids.has(f.home);
      const a = h ? f.hg : f.ag, b = h ? f.ag : f.hg;
      j++; gp += a; gc += b; if (a > b) w++; else if (a === b) e++; else d++;
      if (!last || f.kickoff > last.kickoff) last = f;
    }
    return { comp, j, w, e, d, gp, gc, last };
  }).filter((r) => r.j > 0);
  const label = (c: string) => (c === 'copinha' ? '🌱 Copinha' : `${MAIS_DEFS[c as MaisComp].emoji} ${MAIS_DEFS[c as MaisComp].short}`);
  return (
    <Card title={`🌱 Caminho da base do ${clubById(my).short}`} aside="Sub-17 → Sub-20 → profissional">
      {rows.length === 0 ? <p className="small muted">As equipes de base do clube ainda não entraram em campo nesta temporada.</p> : (
        <div className="list">
          {rows.map((r) => (
            <div key={r.comp} className="list-item small">
              <b style={{ minWidth: 104 }}>{label(r.comp)}</b>
              <span className="grow">{r.j} j • {r.w}V {r.e}E {r.d}D • {r.gp}:{r.gc}</span>
              {r.last && <span className="dim">{r.last.stage ?? `R${r.last.round}`}</span>}
            </div>
          ))}
        </div>
      )}
      <Tip className="tiny dim">Os garotos do Sub-17 chegam ao Sub-20 e os melhores viram a "joia da base" do fim do ano.</Tip>
    </Card>
  );
}

export function MaisComps() {
  const g = useGame((s) => s.game)!;
  const L = g.league;
  const my = g.character.clubId;
  const [comp, setComp] = useState<MaisComp>('fem-a1');
  const [detail, setDetail] = useState<string | null>(null);
  const def = MAIS_DEFS[comp];
  const games = L.fixtures.filter((f) => f.comp === comp);
  const tags = def.tags.filter((t) => t);
  // edição atual: a primeira com jogos pendentes (ou a última)
  const current = tags.find((t) => games.some((f) => !f.played && (f.group ?? '').startsWith(t))) ?? tags[tags.length - 1];
  const [tagSel, setTagSel] = useState<string | undefined>(undefined);
  const tag = tags.includes(tagSel ?? '') ? tagSel! : current;
  const groups = maisGroups(L, comp).filter((x) => (comp === 'argentina' ? x.startsWith(`${tag} `) : comp === 'uruguai' ? false : true));
  const mineGroup = groups.find((x) => games.some((f) => !f.stage && f.group === x && baseClubId(f.home) === my)) ?? groups[0];
  const [groupSel, setGroupSel] = useState<string | undefined>(undefined);
  const group = comp === 'uruguai' ? tag : groups.includes(groupSel ?? '') ? groupSel : mineGroup;
  const rows = standings(L, comp, group);
  const champ = maisChampion(L, comp, tag ?? '');
  const hasMine = games.some((f) => baseClubId(f.home) === my || baseClubId(f.away) === my);
  const koGames = games.filter((f) => f.stage && (comp === 'argentina' ? f.group === tag : true));
  const history = (L.mais?.history ?? []).filter((h) => h.comp === comp).slice(0, 6);
  return (
    <div className="stack">
      <Card title={<><CompMark comp={comp} name={def.full} height={34} fallback={`${def.emoji} `} />{`${def.name} ${L.season}`}</>} aside={
        <select className="input" style={{ width: 'auto' }} value={comp} onChange={(e) => { setComp(e.target.value as MaisComp); setTagSel(undefined); setGroupSel(undefined); }} aria-label="Competição">
          {MAIS_IDS.map((c) => <option key={c} value={c}>{MAIS_DEFS[c].emoji} {MAIS_DEFS[c].name}</option>)}
        </select>}>
        {hasMine && <Notice tone="good">O {clubById(my).name} tem time nesta competição.</Notice>}
        {champ && <Notice tone="good">🏆 Campeão{tag ? ` do ${tag}` : ''}: {clubById(champ).name}</Notice>}
        <Tip className="tiny dim">{def.rules} Calendário: {def.when}. Participantes reais, resultados simulados.</Tip>
        {tags.length > 1 && <Seg value={tag} onChange={(v) => { setTagSel(v); setGroupSel(undefined); }} options={tags.map((t) => ({ id: t, label: t }))} />}
        {groups.length > 1 && comp !== 'uruguai' && <Seg value={group ?? groups[0]} onChange={setGroupSel} options={groups.map((x) => ({ id: x, label: comp === 'fem-lib' || comp === 'lib-sub20' ? `Grupo ${x}` : x.replace(`${tag} `, 'Zona ') }))} />}
        {!CUPS_ONLY.has(comp) && <Rows rows={rows} me={my} advance={ADVANCE[comp]} />}
        {CUPS_ONLY.has(comp) && <Tip className="small muted">Mata-mata de jogo único: os confrontos aparecem fase a fase abaixo.</Tip>}
        {comp === 'fem-a2' && <Tip className="tiny dim">Sobem: 1º e 2º. Na A1, os 2 últimos descem ao fim da temporada.</Tip>}
        {(comp === 'fem-lib' || comp === 'lib-sub20') && <p className="tiny dim">Sede simulada deste ano: {venueOf(games[0] ?? { home: 'boca-fem' }).stadium}, {cityById(venueOf(games[0] ?? { home: 'boca-fem' }).cityId).name}.</p>}
      </Card>
      <MyClub comp={comp} onOpen={setDetail} />
      {BASE_COMPS.has(comp) && <><BasePath /><BaseStars /></>}
      {(comp === 'argentina' || comp === 'uruguai' || comp === 'copa-arg' || comp === 'copa-uru') && <Featured comp={comp} onOpen={setDetail} />}
      {KO[comp].map((st) => {
        const list = koGames.filter((f) => f.stage === st);
        return (
          <Card key={st} title={st} aside={list[0] ? fmtDate(list[0].kickoff) : 'aguardando'}>
            {list.length === 0 && <span className="small muted">{comp === 'uruguai' ? 'Os campeões do Apertura e do Clausura decidem; se for o mesmo clube, ele já é o campeão.' : 'Definido ao fim da fase anterior.'}</span>}
            <div className="list">{list.map((f) => <Game key={f.id} f={f} onOpen={() => setDetail(f.id)} />)}</div>
          </Card>
        );
      })}
      {history.length > 0 && (
        <Card title="🏆 Campeões anteriores">
          <div className="list">{history.map((h) => <div key={`${h.season}${h.tag}`} className="list-item small"><b>{h.season}{h.tag ? ` ${h.tag}` : ''}</b><span className="grow">{clubById(h.champion).name}</span>{h.runnerUp && <span className="dim">vice: {clubById(h.runnerUp).short}</span>}</div>)}</div>
        </Card>
      )}
      {detail && <MatchDetail fixtureId={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}
