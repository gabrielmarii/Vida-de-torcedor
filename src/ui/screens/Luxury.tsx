// Finanças › Alto padrão: loja de luxo, experiências e projetos para quem tem milhões.
import { useState } from 'react';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { LUX_CATS, LUX_EXPS, LUX_ITEMS, LUX_PROJECTS, TIERS, luxItem, luxProject, type LuxCat } from '../../data/luxury';
import { buyItem, doExperience, ensureLuxury, expReady, monthlyUpkeep, owns, sellItem, startProject, statusLabel, statusOf, stopProject, tierOf, upkeepOf, wealth } from '../../engine/luxury';
import { DAY } from '../../engine/time';
import { brl } from '../../engine/util';
import { Bar, Card, Modal, Notice, Seg, Stat, usePaged } from '../components/ui';

type View = 'vitrine' | 'bens' | 'exp' | 'proj';

export function Luxury() {
  const g = useGame((s) => s.game)!;
  const nav = useNav();
  const [view, setView] = useState<View>('vitrine');
  const l = ensureLuxury(g);
  const w = wealth(g);
  const t = tierOf(g);
  const next = TIERS[t];
  const st = statusOf(g);
  return (
    <div className="stack">
      <Tip className="small">Dinheiro grande pede destino: bens que valorizam (ou pesam no bolso), experiências inesquecíveis e projetos que mudam a comunidade. Tudo simulado.</Tip>
      <div className="grid2">
        <Stat label="Patrimônio" value={brl(w)} sub={t ? `${TIERS[t - 1].emoji} ${TIERS[t - 1].name}` : 'Abaixo de R$ 1 mi'} tone="gold" />
        <Stat label="Status" value={`${Math.round(st)} pts`} sub={statusLabel(st)} />
      </div>
      {next && (
        <Card>
          <div className="small">Próxima faixa: <b>{next.emoji} {next.name}</b> em {brl(next.min)}</div>
          <Bar value={Math.min(w, next.min)} max={next.min} tone="gold" thin />
        </Card>
      )}
      <div className="small muted">Manutenção, seguros e projetos: <b>{brl(monthlyUpkeep(g))}/mês</b> (cobrados no dia 1). Gastos totais: {brl(l.spent)}.</div>
      <Seg options={[{ id: 'vitrine' as View, label: '🛍️ Loja' }, { id: 'bens' as View, label: `🗄️ Meus bens (${l.items.length})` }, { id: 'exp' as View, label: '🥂 Experiências' }, { id: 'proj' as View, label: '🤝 Projetos' }]} value={view} onChange={setView} />
      {view === 'vitrine' && <Shop />}
      {view === 'bens' && <Mine />}
      {view === 'exp' && <Experiences />}
      {view === 'proj' && <Projects />}
      <Card title="Mais para milionários">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn sm" onClick={() => nav.go('viagens', 'carro')}>🏎️ Coleção de carros (Garagem)</button>
          <button className="btn sm" onClick={() => nav.go('perfil', 'moradia')}>🏰 Mansões e imóveis</button>
          <button className="btn sm" onClick={() => nav.go('financas', 'clube')}>🏢 Comprar um clube</button>
        </div>
      </Card>
      {l.log.length > 0 && (
        <Card title="Últimos movimentos">
          {l.log.slice(0, 6).map((x, i) => <div key={i} className="tiny muted">• {x.text}</div>)}
        </Card>
      )}
    </div>
  );
}

function Shop() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const t = tierOf(g);
  const [cat, setCat] = useState<LuxCat | 'todos'>('todos');
  const [sel, setSel] = useState<string | null>(null);
  const cats = Object.keys(LUX_CATS) as LuxCat[];
  const items = LUX_ITEMS.filter((i) => cat === 'todos' || i.cat === cat).sort((a, b) => a.price - b.price);
  const [shown, more] = usePaged(items, 12, cat);
  const d = sel ? luxItem(sel) : null;
  return (
    <div className="stack">
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button className={`chip ${cat === 'todos' ? 'on' : ''}`} onClick={() => setCat('todos')}>Tudo</button>
        {cats.map((c) => <button key={c} className={`chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{LUX_CATS[c]}</button>)}
      </div>
      {shown.map((i) => {
        const locked = t < i.tier;
        return (
          <Card key={i.id} onClick={() => setSel(i.id)} className={locked ? 'dim' : ''}>
            <div className="row" style={{ gap: 12, alignItems: 'center' }}>
              <div style={{ fontSize: 30 }}>{i.emoji}</div>
              <div className="grow">
                <b>{i.name}</b> {owns(g, i.id) && <span className="chip">Meu</span>}
                <div className="tiny muted">{locked ? `🔒 Faixa ${TIERS[i.tier - 1].name} (${brl(TIERS[i.tier - 1].min)})` : i.desc}</div>
              </div>
              <b>{brl(i.price)}</b>
            </div>
          </Card>
        );
      })}
      {more}
      {d && (
        <Modal title={`${d.emoji} ${d.name}`} onClose={() => setSel(null)}>
          <div className="stack">
            <div className="small">{d.desc}</div>
            <div className="row between"><span>Preço</span><b>{brl(d.price)}</b></div>
            <div className="row between"><span>Manutenção + seguro + imposto</span><b>{brl(Math.round((d.price * d.upkeep) / 12))}/mês</b></div>
            <div className="row between"><span>{d.drift >= 0 ? 'Valoriza' : 'Desvaloriza'}</span><b>{(Math.abs(d.drift) * 100).toFixed(0)}% ao ano</b></div>
            <div className="row between"><span>Revenda</span><b>{Math.round(d.resale * 100)}% do valor</b></div>
            <div className="small">Felicidade +{d.joy}/mês • Status +{d.status}{d.fan ? ` • Reputação de torcedor +${d.fan}/mês` : ''}</div>
            <button className="btn" disabled={t < d.tier || g.finance.balance < d.price || (!!d.unique && owns(g, d.id))} onClick={() => run((s) => { const r = buyItem(s, d.id); if (r.ok) setSel(null); return r; })}>Comprar</button>
            {t < d.tier && <div className="tiny muted">Bloqueado pela faixa de patrimônio.</div>}
            {g.finance.balance < d.price && t >= d.tier && <div className="tiny muted">Saldo insuficiente.</div>}
          </div>
        </Modal>
      )}
    </div>
  );
}

function Mine() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const l = ensureLuxury(g);
  const [sel, setSel] = useState<string | null>(null);
  if (!l.items.length) return <Notice>Nada por aqui ainda. Visite a loja.</Notice>;
  const total = l.items.reduce((a, i) => a + i.value, 0);
  const o = l.items.find((i) => i.id === sel);
  const d = o ? luxItem(o.itemId) : null;
  return (
    <div className="stack">
      <Stat label="Valor da coleção" value={brl(total)} tone="gold" />
      {l.items.map((i) => {
        const x = luxItem(i.itemId)!;
        const diff = i.value - i.paid;
        return (
          <Card key={i.id} onClick={() => setSel(i.id)}>
            <div className="row" style={{ gap: 12, alignItems: 'center' }}>
              <div style={{ fontSize: 28 }}>{x.emoji}</div>
              <div className="grow"><b>{x.name}</b><div className="tiny muted">Manutenção {brl(upkeepOf(i))}/mês{i.late ? ` • ⚠️ ${i.late} mês(es) atrasado` : ''}</div></div>
              <div style={{ textAlign: 'right' }}><b>{brl(i.value)}</b><div className="tiny" style={{ color: diff >= 0 ? 'var(--good, #4caf50)' : 'var(--bad, #e57373)' }}>{diff >= 0 ? '+' : ''}{brl(diff)}</div></div>
            </div>
          </Card>
        );
      })}
      {o && d && (
        <Modal title={`${d.emoji} ${d.name}`} onClose={() => setSel(null)}>
          <div className="stack">
            <div className="small">{d.desc}</div>
            <div className="row between"><span>Valor atual</span><b>{brl(o.value)}</b></div>
            <div className="row between"><span>Venda (já com deságio)</span><b>{brl(Math.round(o.value * d.resale))}</b></div>
            <button className="btn danger" onClick={() => run((s) => { const r = sellItem(s, o.id); if (r.ok) setSel(null); return r; })}>Vender</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Experiences() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const t = tierOf(g);
  const l = ensureLuxury(g);
  return (
    <div className="stack">
      {LUX_EXPS.slice().sort((a, b) => a.price - b.price).map((e) => {
        const locked = t < e.tier;
        const wait = expReady(g, e.id);
        const n = l.exps[e.id]?.count ?? 0;
        return (
          <Card key={e.id} className={locked ? 'dim' : ''}>
            <div className="row" style={{ gap: 12, alignItems: 'center' }}>
              <div style={{ fontSize: 28 }}>{e.emoji}</div>
              <div className="grow">
                <b>{e.name}</b> {n > 0 && <span className="chip">{n}x</span>}
                <div className="tiny muted">{locked ? `🔒 Faixa ${TIERS[e.tier - 1].name} (${brl(TIERS[e.tier - 1].min)})` : e.desc}</div>
                {!locked && <div className="tiny">😊 +{e.joy} • ⭐ +{e.fan}{wait > 0 ? ` • de novo em ${Math.ceil(wait / DAY)}d` : ''}</div>}
              </div>
              <div style={{ textAlign: 'right' }}>
                <b>{brl(e.price)}</b>
                <div><button className="btn sm primary" disabled={locked || wait > 0 || g.finance.balance < e.price} onClick={() => run((s) => doExperience(s, e.id))}>Viver</button></div>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

function Projects() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const t = tierOf(g);
  const l = ensureLuxury(g);
  return (
    <div className="stack">
      <Notice>Projetos cobram todo dia 1. Se faltar verba por 2 meses seguidos, fecham e a reputação cai.</Notice>
      {LUX_PROJECTS.map((p) => {
        const on = l.projects.find((x) => x.id === p.id);
        const locked = t < p.tier;
        return (
          <Card key={p.id} className={locked ? 'dim' : ''}>
            <div className="row" style={{ gap: 12, alignItems: 'center' }}>
              <div style={{ fontSize: 28 }}>{p.emoji}</div>
              <div className="grow">
                <b>{p.name}</b> {on && <span className="chip">Ativo há {on.months} mês(es)</span>}
                <div className="tiny muted">{locked ? `🔒 Faixa ${TIERS[p.tier - 1].name}` : p.desc}</div>
                <div className="tiny">Início {brl(p.setup)} • {brl(p.monthly)}/mês • ⭐ +{p.rep}/mês</div>
              </div>
              {on
                ? <button className="btn sm danger" onClick={() => run((s) => stopProject(s, p.id))}>Encerrar</button>
                : <button className="btn sm primary" disabled={locked || g.finance.balance < p.setup} onClick={() => run((s) => startProject(s, p.id))}>Lançar</button>}
            </div>
          </Card>
        );
      })}
      <div className="tiny muted">{luxProject('fundacao')?.name} desbloqueia na faixa Magnata.</div>
    </div>
  );
}
