import { peek } from '../../engine/peek';
import { Tip } from '../tips';
import { useState } from 'react';
import { Heart } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { clubById } from '../../data/clubs';
import { CUPS } from '../../data/nations';
import {
  BAG, BAG_IDS, BUDGET_CATS, BUDGET_STEPS, CHARMS, CHARM_IDS, MAX_CHARMS, bagNeeds, bagOwns, breakCharm, budgetNow, buyBagItem, charmBelief, ensureFanLife,
  mateTag, packBag, packedFor, setBagAuto, setFanBudget, toggleBudgetCat, toggleCharm, withdrawPiggy, type BagId, type CharmId,
} from '../../engine/fanLife';
import { CAT_LABEL } from '../../engine/finance';
import { PREP, fam, fanGiftIdeas, firstGameOptions, kidName, mirinsOf, passHeirloom, planFirstGame, planFor, sendFanGift, storyteller } from '../../engine/fanFamily';
import { STREET, STREET_ITEMS, braEditions, cel, planStreet, streetOf, streetQuote, titleAnniversaries, type StreetItem } from '../../engine/fanCelebrate';
import { postTbt, relive } from '../../engine/nostalgia';
import { fmtDate, fmtDateTime } from '../../engine/time';
import { brl } from '../../engine/util';
import { Bar, Card, Empty, Notice, Seg } from '../components/ui';
import '../fanlife.css';

type Tab = 'orcamento' | 'mala' | 'sorte' | 'familia' | 'celebrar';

export function FanLifeScreen() {
  const [tab, setTab] = useState<Tab>('orcamento');
  const g = useGame((s) => s.game)!;
  const log = g.fanLife?.log ?? [];
  return (
    <div className="stack">
      <Seg value={tab} onChange={setTab} options={[{ id: 'orcamento', label: '💰 Orçamento' }, { id: 'mala', label: '🎒 Mala' }, { id: 'sorte', label: '🍀 Sorte' }, { id: 'familia', label: '👨‍👧 Família' }, { id: 'celebrar', label: '🎉 Celebrar' }]} />
      {tab === 'orcamento' && <Budget />}
      {tab === 'mala' && <Bag />}
      {tab === 'sorte' && <Luck />}
      {tab === 'familia' && <Family />}
      {tab === 'celebrar' && <Celebrate />}
      {log.length > 0 && (
        <Card title="Diário de torcedor" icon={<Heart size={20} />}>
          <div className="fl-log">{log.slice(0, 12).map((l, i) => <div key={i} className="small" style={{ padding: '3px 0' }}>{l.emoji} {l.text} <span className="tiny muted">{fmtDate(l.t)}</span></div>)}</div>
        </Card>
      )}
    </div>
  );
}

// ---------- Orçamento ----------
function Budget() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const b = ensureFanLife(peek(g)).budget;
  const n = budgetNow(g);
  return (
    <>
      <Card title="Orçamento do mês" aside={<button className={`chip${b.on ? ' on' : ''}`} onClick={() => run((s) => setFanBudget(s, { on: !b.on }))}>{b.on ? 'Ligado' : 'Desligado'}</button>}>
        <Tip className="tiny muted" style={{ marginTop: 0 }}>Quanto você topa gastar por mês com jogos e viagens. Alerta em 80% e 100%, fechamento no dia 1º e cofrinho com a sobra.</Tip>
        <div className="fl-big">{brl(n.spent)} <span className="small muted">de {brl(n.limit)}</span></div>
        <Bar value={Math.min(100, n.pct * 100)} tone={n.tone === 'bad' ? 'bad' : n.tone === 'warn' ? 'warn' : 'good'} />
        <div className="tiny muted mt">{n.left >= 0 ? `Sobram ${brl(n.left)}` : `Estourou ${brl(-n.left)}`} • faltam {n.daysLeft} dia(s) no mês</div>
        {n.games > 0 && <div className="tiny mt">⚽ {n.games} jogo(s) em casa ainda sem ingresso (~{brl(n.perGame)} cada): previsão de fechar em <b>{brl(n.projected)}</b>.</div>}
        {n.projected > n.limit && b.on && <Notice tone="warn">A previsão passa do limite. Segure um jogo ou assista de casa.</Notice>}
        <div className="bold small mt">Limite mensal</div>
        <div className="fl-chips">{BUDGET_STEPS.map((v) => <button key={v} className={`chip${b.limit === v ? ' on' : ''}`} onClick={() => run((s) => setFanBudget(s, { limit: v }))}>{brl(v)}</button>)}</div>
        <div className="bold small">O que conta</div>
        <div className="fl-chips">{BUDGET_CATS.map((c) => <button key={c} className={`chip${b.cats.includes(c) ? ' on' : ''}`} onClick={() => run((s) => toggleBudgetCat(s, c))}>{CAT_LABEL[c] ?? c}</button>)}</div>
        {n.byCat.map((c) => <div key={c.cat} className="small" style={{ display: 'flex', justifyContent: 'space-between' }}><span>{c.label}</span><b>{brl(c.spent)}</b></div>)}
      </Card>
      <Card title="Cofrinho do torcedor" icon={<span>🐷</span>}>
        <div className="fl-big">{brl(b.piggy)}</div>
        <div className="tiny muted">Sequência: {b.streak} mês(es) no azul (melhor: {b.best}). Em 3, 6 e 12 meses vira memória.</div>
        <label className="small" style={{ display: 'flex', gap: 8, margin: '8px 0' }}><input type="checkbox" checked={b.autoSave} onChange={(e) => run((s) => setFanBudget(s, { autoSave: e.target.checked }))} /> Guardar a sobra do mês no cofrinho</label>
        <button className="btn sm" disabled={b.piggy <= 0} onClick={() => run((s) => withdrawPiggy(s, s.fanLife!.budget.piggy))}>Resgatar tudo</button>
        {b.closed.length > 0 && <div className="mt">{b.closed.slice(0, 6).map((c) => <div key={c.key} className="small">{c.ok ? '🟢' : '🔴'} {c.key}: {brl(c.spent)} de {brl(c.limit)}</div>)}</div>}
      </Card>
    </>
  );
}

// ---------- Mala ----------
function Bag() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const bag = ensureFanLife(peek(g)).bag;
  const games = g.tickets.filter((t) => t.status === 'valido').map((t) => g.league.fixtures.find((f) => f.id === t.fixtureId)).filter((f): f is NonNullable<typeof f> => !!f && !f.played && (f.home === g.character.clubId || f.away === g.character.clubId)).sort((a, b) => a.kickoff - b.kickoff).slice(0, 4);
  const [sel, setSel] = useState<Record<string, BagId[]>>({});
  return (
    <>
      <Card title="Mala do jogo" icon={<span>🎒</span>}>
        <Tip className="tiny muted" style={{ marginTop: 0 }}>Chuva, frio e sol mudam o dia na arquibancada. Quem tem o item e deixa em casa sofre. Capa e casaco vêm de Clima.</Tip>
        <label className="small" style={{ display: 'flex', gap: 8 }}><input type="checkbox" checked={bag.auto} onChange={(e) => run((s) => { setBagAuto(s, e.target.checked); return { ok: true, msg: e.target.checked ? 'Mala automática (15% de chance de esquecer cada item).' : 'Mala manual: você arruma antes de sair.' }; })} /> Arrumar a mala sozinho na manhã do jogo (pode esquecer)</label>
        {BAG_IDS.map((id) => {
          const d = BAG[id];
          const has = bagOwns(g, id);
          return (
            <div key={id} className="fl-row">
              <span className="fl-emoji">{d.emoji}</span>
              <div className="grow"><div className="bold small">{d.name}{has && <span className="fl-tag good">tenho</span>}</div><div className="tiny muted">{d.desc}</div></div>
              {!has && !d.climate && <button className="btn sm" onClick={() => run((s) => buyBagItem(s, id))}>{brl(d.price)}</button>}
              {!has && d.climate && <span className="tiny muted">em Clima</span>}
            </div>
          );
        })}
      </Card>
      <Card title="Arrumar para o próximo jogo">
        {games.length === 0 && <Empty>Compre um ingresso de um jogo do seu time para arrumar a mala.</Empty>}
        {games.map((f) => {
          const needs = bagNeeds(g, f);
          const packed = packedFor(g, f.id);
          const cur = sel[f.id] ?? packed;
          const owned = BAG_IDS.filter((id) => bagOwns(g, id));
          return (
            <div key={f.id} className="fl-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div className="bold small">{clubById(f.home).short} x {clubById(f.away).short} • {fmtDateTime(f.kickoff)}</div>
              <div className="tiny muted">{needs.length ? `Hoje pede: ${needs.map((n) => `${BAG[n.id].emoji} ${BAG[n.id].name} (${n.why})`).join(', ')}` : 'Tempo tranquilo.'}</div>
              <div className="fl-chips">
                {owned.length === 0 && <span className="tiny muted">Você ainda não tem itens.</span>}
                {owned.map((id) => <button key={id} className={`chip${cur.includes(id) ? ' on' : ''}`} onClick={() => setSel({ ...sel, [f.id]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] })}>{BAG[id].emoji} {BAG[id].name}</button>)}
              </div>
              <button className="btn sm primary" onClick={() => run((s) => packBag(s, f.id, cur))}>{packed.length ? 'Atualizar mala' : 'Fechar mala'}</button>
            </div>
          );
        })}
      </Card>
    </>
  );
}

// ---------- Sorte ----------
function Luck() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = ensureFanLife(peek(g)).charms;
  const next = g.league.fixtures.filter((f) => !f.played && (f.home === g.character.clubId || f.away === g.character.clubId)).sort((a, b) => a.kickoff - b.kickoff)[0];
  const broke = next ? c.broke[next.id] ?? [] : [];
  const mates = Object.entries(c.mates).map(([id, m]) => ({ p: g.people.find((x) => x.id === id), m })).filter((x) => x.p && x.m.n >= 2);
  return (
    <>
      <Card title="Superstições" icon={<span>🍀</span>} aside={<span className="tiny muted">{c.active.length}/{MAX_CHARMS}</span>}>
        <Tip className="tiny muted" style={{ marginTop: 0 }}>Rituais não mudam o placar, mas mexem com a cabeça: cinco vitórias seguidas viram lenda; quebrar o ritual e perder dá culpa.</Tip>
        {CHARM_IDS.map((id: CharmId) => {
          const d = CHARMS[id];
          const on = c.active.includes(id);
          const rec = c.rec[id];
          const belief = charmBelief(rec);
          return (
            <div key={id} className="fl-row">
              <span className="fl-emoji">{d.emoji}</span>
              <div className="grow">
                <div className="bold small">{d.name}{rec?.legend && <span className="fl-tag good">lenda</span>}{rec && rec.cold >= 4 && <span className="fl-tag bad">azarado</span>}</div>
                <div className="tiny muted">{d.desc}</div>
                {rec && <div className="tiny">{rec.v}V {rec.e}E {rec.d}D em {rec.n} jogo(s){belief != null ? ` • fé ${belief}%` : ''}{rec.broke ? ` • quebrado ${rec.broke}x` : ''}</div>}
              </div>
              <button className={`chip${on ? ' on' : ''}`} onClick={() => run((s) => toggleCharm(s, id))}>{on ? 'Valendo' : 'Usar'}</button>
            </div>
          );
        })}
      </Card>
      {next && c.active.length > 0 && (
        <Card title={`Próximo jogo: ${clubById(next.home).short} x ${clubById(next.away).short}`}>
          <Tip as="div" className="tiny muted">Quebrar o ritual hoje é por sua conta e risco.</Tip>
          <div className="fl-chips">{c.active.map((id) => <button key={id} className={`chip${broke.includes(id) ? ' on' : ''}`} onClick={() => run((s) => breakCharm(s, next.id, id))}>{CHARMS[id].emoji} {broke.includes(id) ? 'Quebrando' : 'Quebrar'}</button>)}</div>
        </Card>
      )}
      <Card title="Pé-frio e pé-quente" icon={<span>🥶</span>}>
        {mates.length === 0 && <Empty>Leve gente ao estádio: depois de 4 jogos juntos dá para saber quem é pé-frio ou pé-quente.</Empty>}
        {mates.map(({ p, m }) => { const tag = mateTag(g, p!.id); return <div key={p!.id} className="fl-row"><span className="fl-emoji">{p!.emoji}</span><div className="grow bold small">{p!.name}{tag && <span className={`fl-tag ${tag === 'frio' ? 'bad' : 'good'}`}>{tag === 'frio' ? 'pé-frio 🥶' : 'pé-quente 🔥'}</span>}</div><span className="tiny">{m.v}V em {m.n}</span></div>; })}
      </Card>
    </>
  );
}

// ---------- Família ----------
function Family() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const F = fam(peek(g));
  const kids = mirinsOf(g);
  const options = firstGameOptions(g);
  const [kid, setKid] = useState('');
  const [fx, setFx] = useState('');
  const [prep, setPrep] = useState({ abafador: true, lanche: true, camisa: true, cedo: true });
  const k = kids.find((x) => x.p.id === (kid || kids[0]?.p.id));
  const fixture = fx || options[0]?.id || '';
  const cost = (prep.abafador ? PREP.abafador.price : 0) + (prep.lanche ? PREP.lanche.price : 0) + (prep.camisa && k && !k.shirt ? PREP.camisa.price : 0);
  const marked = F.plans.filter((p) => p.status === 'marcado');
  const done = F.plans.filter((p) => p.status !== 'marcado').slice(0, 4);
  const teller = storyteller(g);
  const ideas = fanGiftIdeas(g);
  return (
    <>
      <Card title="Primeiro jogo no estádio" icon={<span>🧒</span>}>
        {kids.length === 0 && <Empty>Filho ou sobrinho de 3 a 17 anos aparece aqui. Sobrinhos chegam com o tempo, se você tem irmão ou irmã.</Empty>}
        {kids.length > 0 && (
          <>
            <div className="fl-chips">{kids.map((x) => <button key={x.p.id} className={`chip${(kid || kids[0].p.id) === x.p.id ? ' on' : ''}`} onClick={() => setKid(x.p.id)}>{x.p.emoji} {kidName(x.p)} ({x.kind}{x.games ? `, ${x.games} jogo(s)` : ''})</button>)}</div>
            {k && k.games > 0 && <Notice>{kidName(k.p)} já foi ao estádio. A estreia é só uma vez.</Notice>}
            <div className="bold small">Jogo em casa</div>
            <div className="fl-chips">{options.length === 0 && <span className="tiny muted">Sem jogo em casa nas próximas semanas.</span>}{options.map((f) => <button key={f.id} className={`chip${fixture === f.id ? ' on' : ''}`} onClick={() => setFx(f.id)}>{clubById(f.away).short} • {fmtDate(f.kickoff)}</button>)}</div>
            <div className="bold small">Preparativos</div>
            {(Object.keys(PREP) as (keyof typeof PREP)[]).map((id) => (
              <label key={id} className="small" style={{ display: 'flex', gap: 8, padding: '3px 0' }}>
                <input type="checkbox" checked={prep[id]} onChange={(e) => setPrep({ ...prep, [id]: e.target.checked })} />
                <span>{PREP[id].emoji} {PREP[id].name} {PREP[id].price ? `(${brl(PREP[id].price)})` : ''} <span className="tiny muted">{PREP[id].desc}</span></span>
              </label>
            ))}
            <div className="tiny muted">Ingresso: se você não tem, compra dois na arquibancada. Preparativos: {brl(cost)}.</div>
            <button className="btn primary block mt" disabled={!k || k.games > 0 || !fixture} onClick={() => run((s) => planFirstGame(s, k!.p.id, fixture, prep))}>Marcar a estreia</button>
          </>
        )}
        {marked.map((p) => { const f = g.league.fixtures.find((x) => x.id === p.fixtureId); const kk = g.people.find((x) => x.id === p.kidId); return <div key={p.fixtureId} className="small mt">📅 {kk ? kidName(kk) : 'Mirim'} • {f ? `${clubById(f.home).short} x ${clubById(f.away).short}, ${fmtDate(f.kickoff)}` : ''}{planFor(g, p.fixtureId) ? '' : ''}</div>; })}
        {done.map((p) => { const kk = g.people.find((x) => x.id === p.kidId); return <div key={p.fixtureId + p.at} className="small muted">{p.status === 'feito' ? '✅' : '😞'} {kk ? kidName(kk) : ''}: {p.text}{p.joy != null ? ` (${p.joy}/100)` : ''}</div>; })}
      </Card>
      <Card title="Herança e histórias" icon={<span>🧿</span>}>
        {!teller && <Empty>Sem avô ou pai por perto para contar histórias.</Empty>}
        {teller && <div className="small">{teller.emoji} {teller.name} conta histórias de vez em quando ({F.stories} até agora). {F.stories >= 3 && !F.heirloom ? 'Já está quase na hora de passar o amuleto.' : ''}</div>}
        {F.tales.slice(0, 3).map((t, i) => <div key={i} className="tiny muted" style={{ marginTop: 4 }}>“{t}”</div>)}
        {F.heirloom && (
          <div className="mt">
            <div className="bold small">{F.heirloom.emoji} {F.heirloom.name}</div>
            <div className="tiny muted">De {F.heirloom.from}, {fmtDate(F.heirloom.at)}.{F.heirloom.passedTo ? ` Hoje é de ${F.heirloom.passedName}.` : ' Guardado com você (serve de superstição).'}</div>
            {!F.heirloom.passedTo && kids.length > 0 && <div className="fl-chips">{kids.map((x) => <button key={x.p.id} className="chip" onClick={() => run((s) => passHeirloom(s, x.p.id))}>Passar para {kidName(x.p)}</button>)}</div>}
          </div>
        )}
      </Card>
      <Card title="Presentes de torcedor" icon={<span>🎁</span>}>
        <Tip as="div" className="tiny muted" style={{ marginTop: 0 }}>No seu aniversário, quem gosta de você traz algo de torcedor. Nos dos outros, aqui estão as melhores ideias pelo gosto de cada um.</Tip>
        {F.givenLog.slice(0, 4).map((x, i) => <div key={i} className="small">🎁 {x.from}: {x.item} <span className="tiny muted">{fmtDate(x.t)}</span></div>)}
        {ideas.length === 0 && <Empty>Nenhum aniversário nos próximos 21 dias.</Empty>}
        {ideas.map((i) => (
          <div key={i.personId + i.giftId} className="fl-row">
            <div className="grow"><div className="bold small">{i.name} <span className="tiny muted">{i.label}</span></div><div className="tiny">{i.gift} • {brl(i.price)}</div></div>
            <button className="btn sm" onClick={() => run((s) => sendFanGift(s, i.personId, i.giftId))}>Agendar</button>
          </div>
        ))}
      </Card>
    </>
  );
}

// ---------- Celebrar ----------
function Celebrate() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const annivs = titleAnniversaries(g).slice(0, 6);
  const eds = braEditions(g);
  const [items, setItems] = useState<StreetItem[]>(['pintura', 'bandeirinhas']);
  const [neighbors, setNeighbors] = useState(12);
  const q = streetQuote(g, items, neighbors);
  void cel;
  return (
    <>
      <Card title="Aniversário de título" icon={<span>🏆</span>}>
        <Tip className="tiny muted" style={{ marginTop: 0 }}>No dia do título, todo ano, chega o convite para o churrasco da taça. Aqui você revê a final ou posta o vídeo quando quiser.</Tip>
        {annivs.length === 0 && <Empty>Seu time ainda não ganhou um título no jogo. Quando ganhar, a data vira festa todo ano.</Empty>}
        {annivs.map((a) => (
          <div key={a.key} className="fl-row">
            <span className="fl-emoji">🏆</span>
            <div className="grow"><div className="bold small">{a.name}</div><div className="tiny muted">{a.years} ano(s) • {fmtDate(a.t)}</div></div>
            {a.fixtureId && <><button className="btn sm" onClick={() => run((s) => relive(s, a.fixtureId!))}>Rever</button><button className="btn sm" onClick={() => run((s) => postTbt(s, a.fixtureId!))}>#tbt</button></>}
          </div>
        ))}
      </Card>
      <Card title="Rua pintada para a Copa" icon={<span>🇧🇷</span>}>
        <Tip className="tiny muted" style={{ marginTop: 0 }}>Pinte a rua com os vizinhos antes da Copa. A cada jogo do Brasil que você vê em casa a rua faz festa; se o Brasil cai, a rua é desmontada.</Tip>
        {eds.length === 0 && <Empty>Nenhuma Copa do Brasil por perto. O convite chega 30 dias antes.</Empty>}
        {eds.map((e) => {
          const plan = streetOf(g, e.cup, e.year);
          return (
            <div key={e.key} className="mt">
              <div className="bold small">{CUPS[e.cup].emoji} {e.title} • {e.running ? 'rolando' : `começa ${fmtDate(e.start)}`}</div>
              {plan ? (
                <div className="small">{plan.status === 'montando' ? '🎨 Montando' : plan.status === 'pronta' ? '🟢 Rua pronta' : `⚫ Desmontada (${plan.end})`} • {plan.neighbors} vizinhos • adesão {plan.adhesion}% • {plan.games} jogo(s) com festa{plan.champion ? ' • 🏆 campeões!' : ''}</div>
              ) : (
                <>
                  <div className="fl-chips">{STREET_ITEMS.map((i) => <button key={i} className={`chip${items.includes(i) ? ' on' : ''}`} onClick={() => setItems(items.includes(i) ? items.filter((x) => x !== i) : [...items, i])}>{STREET[i].emoji} {STREET[i].name} ({brl(STREET[i].cost)})</button>)}</div>
                  <div className="small">Vizinhos no mutirão: <b>{neighbors}</b></div>
                  <input className="fl-input" type="range" min={0} max={40} value={neighbors} onChange={(ev) => setNeighbors(Number(ev.target.value))} aria-label="Vizinhos" />
                  <div className="tiny muted">Total {brl(q.total)} • sua cota {brl(q.share)} • adesão {q.adhesion}%</div>
                  <button className="btn primary block mt" disabled={!items.length} onClick={() => run((s) => planStreet(s, e.cup, e.year, items, neighbors))}>Chamar o mutirão</button>
                </>
              )}
            </div>
          );
        })}
      </Card>
    </>
  );
}
