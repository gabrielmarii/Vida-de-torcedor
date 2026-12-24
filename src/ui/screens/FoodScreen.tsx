import { peek } from '../../engine/peek';
import { Tip } from '../tips';
import { useState } from 'react';
import { ShoppingCart, Trash2, Utensils } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { cityById } from '../../data/cities';
import { PLACES, SLOT_LABEL, STORES, productById, storeById, type MealSlot } from '../../data/food';
import {
  cartTotal, cityFoodFactor, cookMeal, cookableMeals, dietLabel, discardLot, eatFromPantry, eatOut, ensureFood, familySize,
  hungerLabel, isOpenAt, livesWithParents, monthlyFoodEstimate, pantryPortions, placePrice, productPrice, setFoodPrefs,
  storeProducts, weeklyCart, buyGroceries, type Cart,
} from '../../engine/food';
import { conflictsWithWork } from '../../engine/actions';
import { fmtDateTime, fmtTime } from '../../engine/time';
import { brl } from '../../engine/util';
import type { FoodState } from '../../engine/types';
import { useNav } from '../nav';
import { BotecoScreen } from './Boteco';
import { Bar, Card, Meter, Modal, Notice, Seg, SimTag, Tabs } from '../components/ui';

type Sub = 'comer' | 'boteco' | 'geladeira' | 'mercado' | 'rotina';

/** Guarda ações que tomam tempo do expediente. */
function useGuard() {
  const g = useGame((s) => s.game)!;
  const [confirm, setConfirm] = useState<{ label: string; fn: () => void } | null>(null);
  const guard = (label: string, minutes: number, fn: () => void) => (conflictsWithWork(g, minutes) ? setConfirm({ label, fn }) : fn());
  const modal = confirm && (
    <Modal title="Conflito com o trabalho" onClose={() => setConfirm(null)}>
      <p>"{confirm.label}" cai no horário do expediente e conta como falta. Continuar?</p>
      <div className="row"><button className="btn danger" onClick={() => { confirm.fn(); setConfirm(null); }}>Sim, ir mesmo assim</button><button className="btn" onClick={() => setConfirm(null)}>Cancelar</button></div>
    </Modal>
  );
  return { guard, modal };
}

export function FoodScreen() {
  const g = useGame((s) => s.game)!;
  const [sub, setSub] = useState<Sub>('comer');
  const f = g.food ?? ensureFood(peek(g));
  const h = hungerLabel(g.needs.satiety);
  return (
    <div className="stack">
      <Card>
        <div className="row" style={{ gap: 14 }}>
          <span style={{ fontSize: 34 }}>{h.emoji}</span>
          <div className="grow">
            <div className="bold">{h.label}</div>
            <Bar value={g.needs.satiety} />
            <div className="tiny muted mt">Dieta: <b>{dietLabel(f.diet)}</b> ({Math.round(f.diet)}/100) • última refeição {f.lastMeal ? fmtDateTime(f.lastMeal) : '—'}</div>
          </div>
        </div>
      </Card>
      <Tabs value={sub} onChange={setSub} tabs={[{ id: 'comer', label: 'Comer' }, { id: 'boteco', label: '🍻 Boteco' }, { id: 'geladeira', label: 'Geladeira' }, { id: 'mercado', label: 'Mercado' }, { id: 'rotina', label: 'Rotina e gastos' }]} />
      {sub === 'comer' && <EatNow />}
      {sub === 'boteco' && <BotecoScreen />}
      {sub === 'geladeira' && <Fridge />}
      {sub === 'mercado' && <Market />}
      {sub === 'rotina' && <Routine />}
    </div>
  );
}

function EatNow() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const nav = useNav();
  const { guard, modal } = useGuard();
  const [marmitas, setMarmitas] = useState(0);
  const home = !g.location.transit && g.location.cityId === g.character.homeCityId;
  const parents = livesWithParents(g);
  const city = cityById(g.location.cityId);
  const fam = familySize(g);
  const P = (grp: 'cafe' | 'lanche' | 'pronto' | 'marmita') => Math.floor(pantryPortions(g, grp));
  const places = PLACES.filter((p) => p.dineIn);
  return (
    <div className="stack">
      {home ? (
        <Card title="Em casa" icon={<Utensils size={18} />} aside={parents ? 'com a família' : `${cookableMeals(g)} porções para cozinhar`}>
          {parents && <Tip className="tiny muted">Morando com os pais, a comida de casa é da família (você ajuda com uma parte das compras na conta do mês).</Tip>}
          <div className="grid auto-sm">
            <button className="option-card" onClick={() => guard('Cozinhar', 45, () => run((s) => cookMeal(s, marmitas)))}>
              <div className="bold small">🍳 Cozinhar{fam > 1 && !parents ? ` para ${fam}` : ''}</div>
              <div className="tiny muted">45 min{marmitas ? ` +${marmitas * 10} min` : ''} • +45 saciedade • arroz/macarrão + proteína (+ salada)</div>
            </button>
            <button className="option-card" disabled={!parents && !P('cafe')} onClick={() => run((s) => eatFromPantry(s, 'cafe'))}>
              <div className="bold small">☕ Café da manhã</div>
              <div className="tiny muted">15 min • +25 • {parents ? 'da casa' : `${P('cafe')} porções`}</div>
            </button>
            <button className="option-card" disabled={!P('lanche')} onClick={() => run((s) => eatFromPantry(s, 'lanche'))}>
              <div className="bold small">🍌 Lanche</div>
              <div className="tiny muted">5 min • +12 • {P('lanche')} porções</div>
            </button>
            <button className="option-card" disabled={!P('pronto')} onClick={() => run((s) => eatFromPantry(s, 'pronto'))}>
              <div className="bold small">🧀 Congelado / miojo</div>
              <div className="tiny muted">12 min • +38 • {P('pronto')} porções</div>
            </button>
            <button className="option-card" disabled={!P('marmita')} onClick={() => run((s) => eatFromPantry(s, 'marmita'))}>
              <div className="bold small">🍱 Esquentar marmita</div>
              <div className="tiny muted">15 min • +42 • {P('marmita')} prontas</div>
            </button>
          </div>
          {!parents && (
            <div className="row wrap mt" style={{ gap: 8 }}>
              <span className="tiny muted">Fazer marmitas a mais (geladeira, 3 dias):</span>
              <Seg options={[0, 1, 2, 3, 5].map((n) => ({ id: n, label: n ? `+${n}` : 'nenhuma' }))} value={marmitas} onChange={setMarmitas} />
            </div>
          )}
        </Card>
      ) : (
        <Notice tone="warn">Você está {g.location.transit ? 'em viagem' : `em ${city.name}`}: a geladeira ficou em casa. Coma fora ou peça pelo Rango.</Notice>
      )}
      <Card title={`Comer fora em ${city.name}`} icon={<span>🍽️</span>} aside={<SimTag>preços simulados</SimTag>}>
        <div className="list">
          {places.map((p) => {
            const open = isOpenAt(p, g.now);
            return (
              <div key={p.id} className="list-item" style={{ opacity: open ? 1 : 0.5 }}>
                <span style={{ fontSize: 24 }}>{p.emoji}</span>
                <span className="grow small"><b>{p.name}</b> <span className="tiny muted">• {p.kind}</span>
                  <div className="tiny muted">{p.desc} +{p.satiety} saciedade{p.health >= 2 ? ' • saudável' : p.health <= -2 ? ' • pesado' : ''} • {open ? `${p.minutes + 15} min` : `abre ${p.open}h–${p.close % 24}h${p.days ? ' (qua/dom)' : ''}`}</div>
                </span>
                <button className="btn sm primary" disabled={!open || !!g.location.transit} onClick={() => guard(p.name, p.minutes + 15, () => run((s) => eatOut(s, p.id)))}>{brl(placePrice(g.location.cityId, p))}</button>
              </div>
            );
          })}
        </div>
        <div className="row mt"><button className="btn sm" onClick={() => nav.go('telefone', 'rango')}>🛵 Pedir delivery no Rango</button></div>
      </Card>
      {modal}
    </div>
  );
}

function Fridge() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const f = g.food ?? { pantry: [] as FoodState['pantry'] };
  const lots = [...f.pantry].sort((a, b) => a.expires - b.expires);
  const days = (t: number) => Math.max(0, Math.ceil((t - g.now) / 86400000));
  return (
    <div className="stack">
      <div className="grid g4">
        <Meter label="Refeições caseiras" value={Math.min(100, cookableMeals(g) * 5)} suffix={` • ${cookableMeals(g)}`} />
        <Meter label="Cafés da manhã" value={Math.min(100, pantryPortions(g, 'cafe') * 7)} suffix={` • ${Math.floor(pantryPortions(g, 'cafe'))}`} />
        <Meter label="Verduras" value={Math.min(100, pantryPortions(g, 'verdura') * 10)} suffix={` • ${Math.floor(pantryPortions(g, 'verdura'))}`} />
        <Meter label="Marmitas" value={Math.min(100, pantryPortions(g, 'marmita') * 20)} suffix={` • ${Math.floor(pantryPortions(g, 'marmita'))}`} />
      </div>
      <Card title="Geladeira e armário" icon={<span>🧊</span>} aside={`${lots.length} itens`}>
        {!lots.length && <p className="muted small">Vazia. Passe no mercado ou ligue a reposição automática em Rotina.</p>}
        <div className="list">
          {lots.map((l) => {
            const p = productById(l.productId);
            const d = days(l.expires);
            const coming = l.arrives && l.arrives > g.now;
            return (
              <div key={l.id} className="list-item">
                <span style={{ fontSize: 22 }}>{p.emoji}</span>
                <span className="grow small"><b>{p.name}</b> <span className="tiny muted">{p.unit}</span>
                  <div className="tiny muted">{Math.round(l.portions * 10) / 10} porções • {coming ? `🛵 chega às ${fmtTime(l.arrives!)}` : d <= 1 ? <span style={{ color: 'var(--bad)' }}>vence {d ? 'amanhã' : 'hoje'}</span> : `vale ${d} dias`}</div>
                </span>
                <button className="btn sm ghost" title="Jogar fora" onClick={() => run((s) => discardLot(s, l.id))}><Trash2 size={14} /></button>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

function Market() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const { guard, modal } = useGuard();
  const [storeId, setStoreId] = useState('supermercado');
  const [cart, setCart] = useState<Cart>({});
  const st = storeById(storeId);
  const home = g.character.homeCityId;
  const open = isOpenAt(st, g.now);
  const goods = cartTotal(g, st, cart);
  const extra = (st.online?.fee ?? 0) + (st.far && !g.car ? 24 : 0);
  const n = Object.values(cart).reduce((a, b) => a + b, 0);
  const add = (id: string, d: number) => setCart((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + d) }));
  return (
    <div className="stack">
      <Card title={`Onde comprar em ${cityById(home).name}`} icon={<ShoppingCart size={18} />} aside={<SimTag>preços simulados</SimTag>}>
        <div className="grid auto-sm">
          {STORES.map((x) => (
            <button key={x.id} className={`option-card ${x.id === storeId ? 'on' : ''}`} style={x.id === storeId ? { borderColor: 'var(--accent)' } : undefined} onClick={() => { setStoreId(x.id); setCart({}); }}>
              <div className="bold small">{x.emoji} {x.name}</div>
              <div className="tiny muted">{x.desc}</div>
              <div className="tiny">{isOpenAt(x, g.now) ? <span style={{ color: 'var(--good)' }}>aberto</span> : <span style={{ color: 'var(--bad)' }}>fechado</span>} • {x.online ? 'entrega 2h' : `${x.minutes} min`} • preços {x.mult < 1 ? `${Math.round((1 - x.mult) * 100)}% menores` : x.mult > 1 ? `${Math.round((x.mult - 1) * 100)}% maiores` : 'normais'}</div>
            </button>
          ))}
        </div>
      </Card>
      <Card title={`${st.emoji} ${st.name}`} aside={<button className="btn sm" onClick={() => setCart(weeklyCart(g, st.id))}>🧺 Compra da semana</button>}>
        <div className="list">
          {storeProducts(st).map((p) => (
            <div key={p.id} className="list-item">
              <span style={{ fontSize: 22 }}>{p.emoji}</span>
              <span className="grow small"><b>{p.name}</b> <span className="tiny muted">{p.unit}</span>
                <div className="tiny muted">{brl(productPrice(home, st, p))} • {p.portions} porç. • vale {p.shelfDays >= 60 ? 'meses' : `${p.shelfDays} dias`}{p.health >= 2 ? ' • saudável' : p.health <= -2 ? ' • besteira' : ''}</div>
              </span>
              <button className="btn sm" onClick={() => add(p.id, -1)}>−</button>
              <b className="small" style={{ minWidth: 18, textAlign: 'center' }}>{cart[p.id] ?? 0}</b>
              <button className="btn sm" onClick={() => add(p.id, 1)}>+</button>
            </div>
          ))}
        </div>
        <div className="row wrap mt" style={{ justifyContent: 'space-between' }}>
          <div className="small">{n} item(ns) • <b>{brl(goods + (n ? extra : 0))}</b>{n && extra ? <span className="tiny muted"> (inclui {st.online ? 'entrega' : 'app ida e volta'} {brl(extra)})</span> : null}</div>
          <button className="btn primary" disabled={!n || !open} onClick={() => guard(st.name, st.online ? 0 : st.minutes, () => { if (run((s) => buyGroceries(s, st.id, cart))) setCart({}); })}>{open ? 'Comprar' : 'Fechado agora'}</button>
        </div>
      </Card>
      {modal}
    </div>
  );
}

const WORK_LUNCH = [
  { id: 'marmita', label: '🍱 Marmita' }, { id: 'pf', label: '🍛 PF' }, { id: 'quilo', label: '⚖️ Por quilo' }, { id: 'executivo', label: '🍽️ Executivo' },
] as const;
const HOME_MEAL = [{ id: 'cozinhar', label: '🍳 Cozinhar' }, { id: 'fora', label: '🍽️ Comer fora' }, { id: 'delivery', label: '🛵 Delivery' }] as const;

const COMBOS: [FoodState['workLunch'], FoodState['homeMeal'], string][] = [
  ['marmita', 'cozinhar', '🍱 Marmita no trabalho + cozinhar em casa'],
  ['pf', 'cozinhar', '🍛 PF no trabalho + cozinhar em casa'],
  ['quilo', 'cozinhar', '⚖️ Por quilo no trabalho + cozinhar em casa'],
  ['pf', 'fora', '🍛 PF no trabalho + comer fora'],
  ['executivo', 'fora', '🍽️ Executivo + comer fora'],
  ['pf', 'delivery', '🛵 PF no trabalho + delivery em casa'],
];

function Routine() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const f = g.food ?? ensureFood(peek(g));
  const set = (p: Parameters<typeof setFoodPrefs>[1]) => run((s) => setFoodPrefs(s, p));
  const est = (wl: FoodState['workLunch'], hm: FoodState['homeMeal']) => monthlyFoodEstimate(g, { workLunch: wl, homeMeal: hm });
  const now = est(f.workLunch, f.homeMeal);
  const cheap = est('marmita', 'cozinhar');
  const factor = cityFoodFactor(g.character.homeCityId);
  return (
    <div className="stack">
      <Card title="Rotina automática" icon={<span>⏰</span>}>
        <Tip className="tiny muted">Nos horários de refeição (7h30, 12h30 e 19h30) o personagem come sozinho seguindo esta rotina, se ainda não tiver comido.</Tip>
        <div className="stack" style={{ gap: 10 }}>
          <div><div className="tiny upper muted">Almoço em dia de trabalho</div><Seg options={WORK_LUNCH.map((x) => ({ ...x }))} value={f.workLunch} onChange={(v) => set({ workLunch: v })} /></div>
          <div><div className="tiny upper muted">Refeições nos horários livres</div><Seg options={HOME_MEAL.map((x) => ({ ...x }))} value={f.homeMeal} onChange={(v) => set({ homeMeal: v })} /></div>
          <div><div className="tiny upper muted">Sem comida em casa</div><Seg options={[{ id: 'sim', label: 'Comer fora' }, { id: 'nao', label: 'Pular (economia)' }]} value={f.fallbackOut ? 'sim' : 'nao'} onChange={(v) => set({ fallbackOut: v === 'sim' })} /></div>
          <div><div className="tiny upper muted">Em viagem</div><Seg options={[{ id: 'economico', label: '💸 Econômico' }, { id: 'medio', label: '🍽️ Médio' }, { id: 'turistao', label: '🥂 Turistão' }]} value={f.travelStyle} onChange={(v) => set({ travelStyle: v })} /></div>
          <div><div className="tiny upper muted">Reposição automática da despensa (app, +5% e taxa)</div><Seg options={[{ id: 'sim', label: 'Ligada' }, { id: 'nao', label: 'Desligada' }]} value={f.autoShop ? 'sim' : 'nao'} onChange={(v) => set({ autoShop: v === 'sim' })} /></div>
        </div>
        {f.workLunch === 'marmita' && !pantryPortions(g, 'marmita') && !livesWithParents(g) && <Notice tone="warn">Sem marmita pronta: cozinhe com marmitas a mais, senão você almoça PF.</Notice>}
      </Card>
      <Card title="Quanto custa comer por mês" icon={<span>💰</span>} aside={livesWithParents(g) ? 'casa dos pais' : `${familySize(g)} pessoa(s)`}>
        {livesWithParents(g) ? <Tip className="small muted">Morando com os pais você só ajuda na compra do mês. Os gastos aparecem quando come fora.</Tip> : (
          <>
            <div className="small">Sua rotina atual: <b>{brl(now)}</b>/mês{now > cheap ? <span className="muted"> • levando marmita e cozinhando: {brl(cheap)} (economia de {brl(now - cheap)})</span> : null}</div>
            <div className="list mt">
              {COMBOS.map(([w, h, label]) => (
                <div key={label} className="list-item">
                  <span className="grow small">{label}{w === f.workLunch && h === f.homeMeal ? <span className="chip on" style={{ marginLeft: 6 }}>atual</span> : null}</span>
                  <b className="small">{brl(est(w, h))}</b>
                </div>
              ))}
            </div>
            <Tip className="tiny dim mt">Estimativa com {g.job ? '22 dias de trabalho' : 'o mês todo livre'}; preços de {cityById(g.character.homeCityId).name} ({factor >= 1 ? '+' : ''}{Math.round((factor - 1) * 100)}% sobre a média).</Tip>
          </>
        )}
      </Card>
      <Card title="Últimas refeições" icon={<span>🧾</span>}>
        {!f.log.length && <p className="muted small">Nada ainda.</p>}
        <div className="list">
          {f.log.slice(0, 15).map((m, i) => (
            <div key={i} className="list-item">
              <span style={{ fontSize: 20 }}>{m.emoji}</span>
              <span className="grow small">{m.desc}<div className="tiny muted">{SLOT_LABEL[m.slot as MealSlot] ?? m.slot} • {fmtDateTime(m.t)}</div></span>
              <span className="small">{m.cost ? brl(m.cost) : 'em casa'}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

