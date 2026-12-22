import { peek } from '../../engine/peek';
import { useMemo, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { CITIES, STATES, cityById } from '../../data/cities';
import { DWELLINGS, FURNITURE, HOME_ITEMS, ITEM_CATS, dwellingDef, hoodById, issueDef } from '../../data/housing';
import {
  backToParents, buyFurniture, buyHome, buyQuote, callLandlord, comfort, comfortLabel, effFurn, ensureHome, estimateListingCost, findListing,
  fixIssue, guarantorAvailable, homeIncome, homeValue, issueCost, leaveRented, listingsFor, monthlyHousingCost, moveOutPreview, payMortgageExtra,
  renovate, renovateCost, rentHome, rentQuote, sellHome, toggleInsurance, hoodName, type DepositMode, type Listing,
} from '../../engine/housing';
import {
  MAX_PROPERTIES, buyItem, buyProperty, itemReason, itemSellValue, makePrimary, marketRent, propertiesEquity, propertiesOf, propertyMonthlyCost, propertyValue,
  rentProperty, rentalIncome, returnProperty, sellItem, sellProperty, sellQuote, setLeasing,
} from '../../engine/properties';
import { conflictsWithWork } from '../../engine/actions';
import { fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { Bar, Card, Meter, Modal, Notice, Seg, Tabs } from '../components/ui';

type Sub = 'casa' | 'imoveis' | 'alugar' | 'comprar' | 'mobilia' | 'itens';

export function HousingScreen() {
  const g = useGame((s) => s.game)!;
  const [sub, setSub] = useState<Sub>('casa');
  const h = g.home ?? ensureHome(peek(g));
  return (
    <div className="stack">
      <Tabs value={sub} onChange={setSub} tabs={[{ id: 'casa', label: 'Minha casa' }, { id: 'imoveis', label: 'Meus imóveis' }, { id: 'alugar', label: 'Alugar' }, { id: 'comprar', label: 'Comprar' }, { id: 'mobilia', label: 'Mobília' }, { id: 'itens', label: 'Itens' }]} />
      {sub === 'casa' && <MyHome h={h} />}
      {sub === 'imoveis' && <Properties />}
      {sub === 'itens' && <Items />}
      {sub === 'alugar' && <Search mode="aluguel" />}
      {sub === 'comprar' && <Search mode="venda" />}
      {sub === 'mobilia' && <Furniture />}
    </div>
  );
}

/** Roda uma ação; se cair no expediente, pede confirmação. */
function useDo() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [msg, setMsg] = useState<{ ok: boolean; msg: string } | null>(null);
  const [confirm, setConfirm] = useState<(() => void) | null>(null);
  const go = (fn: Parameters<typeof run>[0], minutes = 0) => {
    const doIt = () => {
      let last: { ok: boolean; msg: string } = { ok: false, msg: '' };
      run((s) => { last = fn(s); return last; });
      setMsg(last);
    };
    if (minutes && conflictsWithWork(g, minutes)) setConfirm(() => doIt); else doIt();
  };
  const ui = (
    <>
      {msg && <Notice tone={msg.ok ? 'good' : 'bad'}>{msg.msg}</Notice>}
      {confirm && (
        <Modal title="Conflito com o trabalho" onClose={() => setConfirm(null)}>
          <p>A mudança ocupa o horário do seu expediente e conta como falta. Continuar?</p>
          <div className="row"><button className="btn danger" onClick={() => { confirm(); setConfirm(null); }}>Sim, faltar</button><button className="btn" onClick={() => setConfirm(null)}>Cancelar</button></div>
        </Modal>
      )}
    </>
  );
  return { go, ui };
}

function MyHome({ h }: { h: NonNullable<ReturnType<typeof ensureHome>> }) {
  const g = useGame((s) => s.game)!;
  const { go, ui } = useDo();
  const d = h.dwelling;
  const c = comfort(g);
  const leave = moveOutPreview(g);
  const [extra, setExtra] = useState('2000');
  const [sell, setSell] = useState(false);
  const city = cityById(d?.cityId ?? g.character.homeCityId);
  const open = g.finance.bills.filter((b) => !b.paid && ['aluguel', 'condominio', 'iptu', 'financiamento', 'agua', 'energia', 'internet', 'seguro'].includes(b.kind));
  return (
    <>
      {ui}
      <Card title={d ? `${dwellingDef(d.type).emoji} ${dwellingDef(d.type).name}` : '🏠 Casa dos pais'} aside={`${city.name} – ${city.state}`}>
        {d ? (
          <>
            <div className="row wrap" style={{ gap: 8 }}>
              <span className="chip">{d.owned ? '🔑 Próprio' : '📄 Alugado'}</span>
              <span className="chip">{hoodName(d.hood)}</span>
              <span className="chip">{d.area} m² • {d.rooms} quarto(s)</span>
              {d.garage && <span className="chip">🚗 garagem</span>}
              {d.furnished && <span className="chip">🪑 mobiliado</span>}
              <span className="chip">🚶 trabalho {d.commute} min</span>
              <span className="chip">🏟️ estádio {d.stadium} min</span>
              <span className="chip">🛡️ segurança {Math.round(d.safety)}</span>
            </div>
            <div className="grid auto-sm mt">
              <div className="tile"><div className="label">{d.owned ? 'Valor de mercado' : 'Aluguel'}</div><div className="value">{brl(d.owned ? homeValue(g) : d.rent)}</div></div>
              <div className="tile"><div className="label">Custo mensal total</div><div className="value">{brl(monthlyHousingCost(g))}</div></div>
              <div className="tile"><div className="label">Estado do imóvel</div><div className="value">{Math.round(d.condition)}/100</div></div>
            </div>
            {!d.owned && <p className="tiny muted mt">Contrato desde {fmtDate(d.since)}{g.now < d.contractEnd ? `, fidelidade até ${fmtDate(d.contractEnd)}` : ' (sem multa para sair)'}. Reajuste anual em {fmtDate(d.lastAdjust + 365 * 86400000)}. {d.deposit?.mode === 'caucao' ? `Caução: ${brl(d.deposit.amount)}.` : d.deposit?.mode === 'fiador' ? 'Com fiador.' : 'Com seguro-fiança.'}</p>}
          </>
        ) : (
          <p className="small">Você mora com os pais em <b>{city.name}</b>: sem aluguel, ajuda nas compras de casa e menos privacidade. Veja anúncios nas abas <b>Alugar</b> e <b>Comprar</b>.</p>
        )}
        <div className="mt"><Meter label={`Conforto — ${comfortLabel(c)}`} value={c} /></div>
        <p className="tiny muted">Conforto sobe com mobília, tipo e estado do imóvel. Mexe no descanso do sono, no humor e na validade da comida.</p>
      </Card>

      {open.length > 0 && (
        <Card title="Contas da casa em aberto" icon={<span>🧾</span>}>
          <div className="list">{open.map((b) => <div key={b.id} className="list-item"><div className="grow small">{b.name}</div><span className={`chip ${b.overdueDays ? 'bad' : ''}`}>{brl(b.amount + b.fine)}{b.overdueDays ? ` • ${b.overdueDays}d atraso` : ''}</span></div>)}</div>
          <p className="tiny muted">Pague em Finanças › Contas. Atraso gera multa; aluguel 45 dias = despejo; financiamento 120 dias = banco retoma o imóvel.</p>
        </Card>
      )}

      {h.mortgage && (
        <Card title="Financiamento" icon={<span>🏦</span>} aside={h.mortgage.bank}>
          <div className="grid auto-sm">
            <div className="tile"><div className="label">Saldo devedor</div><div className="value">{brl(h.mortgage.balance)}</div></div>
            <div className="tile"><div className="label">Parcela</div><div className="value">{brl(h.mortgage.monthly)}</div></div>
            <div className="tile"><div className="label">Faltam</div><div className="value">{h.mortgage.remaining}x</div></div>
          </div>
          <Bar value={Math.round(((h.mortgage.term - h.mortgage.remaining) / h.mortgage.term) * 100)} />
          <p className="tiny muted">Taxa {h.mortgage.rateYear}% a.a. • entrada paga {brl(h.mortgage.down)}. Amortizar reduz o prazo.</p>
          <div className="row wrap">
            <input className="input" style={{ width: 110 }} inputMode="numeric" value={extra} onChange={(e) => setExtra(e.target.value.replace(/\D/g, ''))} />
            <button className="btn" onClick={() => go((s) => payMortgageExtra(s, Number(extra) || 0))}>Amortizar</button>
            <button className="btn primary" onClick={() => go((s) => payMortgageExtra(s, 'all'))}>Quitar tudo ({brl(h.mortgage.balance)})</button>
          </div>
        </Card>
      )}

      {d && (
        <Card title="Manutenção e imprevistos" icon={<span>🛠️</span>} aside={h.issues.length ? `${h.issues.length} problema(s)` : 'tudo certo'}>
          {h.issues.length === 0 && <p className="small muted">Nenhum problema agora. Casas velhas e mal cuidadas dão mais dor de cabeça.</p>}
          <div className="list">
            {h.issues.map((i) => (
              <div key={i.id} className="list-item">
                <div className="grow"><div className="small bold">{issueDef(i.kind).emoji} {issueDef(i.kind).title}</div><div className="tiny muted">{i.payer === 'dono' ? (i.fixAt ? `Proprietário vem até ${fmtDate(i.fixAt)}` : 'Reparo do proprietário') : `Orçamento ${brl(issueCost(g, i))}`} • desde {fmtDate(i.since)}</div></div>
                {i.payer === 'dono' ? <button className="btn sm" disabled={!!i.fixAt} onClick={() => go((s) => callLandlord(s, i.id))}>Chamar</button> : <button className="btn sm" onClick={() => go((s) => fixIssue(s, i.id))}>Consertar</button>}
              </div>
            ))}
          </div>
          <div className="row wrap mt">
            <button className="btn sm" onClick={() => go((s) => toggleInsurance(s))}>{h.insured ? 'Cancelar seguro residencial' : `Contratar seguro residencial (${brl(d.owned ? 89 : 39)}/mês)`}</button>
            {d.owned && <button className="btn sm" onClick={() => go((s) => renovate(s))}>Reformar ({brl(renovateCost(g))})</button>}
          </div>
        </Card>
      )}

      <Card title="Mudar de vida" icon={<span>📦</span>}>
        {d && leave.note.map((n, i) => <p key={i} className="tiny muted">{n}</p>)}
        <div className="row wrap">
          {d && !d.owned && <button className="btn" onClick={() => go((s) => leaveRented(s), 360)}>Voltar para os pais (Itapetininga)</button>}
          {!d && g.character.homeCityId !== 'itapetininga' && <button className="btn" onClick={() => go((s) => backToParents(s), 480)}>Voltar para Itapetininga</button>}
          {d?.owned && <button className="btn danger" onClick={() => setSell(true)}>Vender imóvel</button>}
        </div>
        {sell && d && (
          <Modal title="Vender o imóvel?" onClose={() => setSell(false)}>
            {leave.note.map((n, i) => <p key={i} className="small">{n}</p>)}
            <p className="small">Líquido: <b>{brl(leave.proceeds - leave.debt)}</b>. Você volta para a casa dos pais até achar outro lugar.</p>
            <div className="row"><button className="btn danger" onClick={() => { go((s) => sellHome(s)); setSell(false); }}>Vender</button><button className="btn" onClick={() => setSell(false)}>Cancelar</button></div>
          </Modal>
        )}
      </Card>
    </>
  );
}

function Search({ mode }: { mode: 'aluguel' | 'venda' }) {
  const g = useGame((s) => s.game)!;
  const home = cityById(g.character.homeCityId);
  const [state, setState] = useState(home.state);
  const [cityId, setCityId] = useState(home.id);
  const [sort, setSort] = useState<'preco' | 'trabalho' | 'conforto'>('preco');
  const [typeF, setTypeF] = useState<string>('todos');
  const [sel, setSel] = useState<string | null>(null);
  const cities = CITIES.filter((c) => c.country === 'Brasil');
  const states = STATES.filter((st) => cities.some((c) => c.state === st));
  const list = useMemo(() => {
    const l = listingsFor(g, cityId).filter((x) => x.mode === mode && (typeF === 'todos' || x.type === typeF));
    const key = (x: Listing) => (sort === 'preco' ? (mode === 'aluguel' ? x.rent : x.price) : sort === 'trabalho' ? x.commute : -x.condition);
    return l.sort((a, b) => key(a) - key(b));
  }, [g.now, cityId, mode, sort, typeF, g.home?.index]); // eslint-disable-line react-hooks/exhaustive-deps
  const { go, ui } = useDo();
  const chosen = sel ? findListing(g, sel) : undefined;
  return (
    <>
      {ui}
      <Card title={mode === 'aluguel' ? 'Anúncios de aluguel' : 'Imóveis à venda'} icon={<span>{mode === 'aluguel' ? '📄' : '🏷️'}</span>} aside={`Renda: ${brl(homeIncome(g))}/mês`}>
        <div className="row wrap" style={{ gap: 8 }}>
          <select className="input" value={state} onChange={(e) => { setState(e.target.value); setCityId(cities.find((c) => c.state === e.target.value)!.id); }}>{states.map((st) => <option key={st}>{st}</option>)}</select>
          <select className="input" value={cityId} onChange={(e) => setCityId(e.target.value)}>{cities.filter((c) => c.state === state).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select className="input" value={typeF} onChange={(e) => setTypeF(e.target.value)}><option value="todos">Todos os tipos</option>{DWELLINGS.filter((t) => mode === 'aluguel' || t.sale).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        </div>
        <div className="mt"><Seg value={sort} onChange={setSort} options={[{ id: 'preco', label: 'Menor preço' }, { id: 'trabalho', label: 'Perto do trabalho' }, { id: 'conforto', label: 'Melhor estado' }]} /></div>
        {cityId !== g.character.homeCityId && <p className="tiny muted mt">Mudar de cidade transfere seu emprego e as viagens passam a sair de lá (exige estar em casa e sem viagens compradas).</p>}
      </Card>
      <div className="grid auto-sm">
        {list.map((l) => {
          const def = dwellingDef(l.type);
          return (
            <button key={l.id} className="option-card" onClick={() => setSel(l.id)}>
              <div className="bold small">{def.emoji} {def.name}{l.furnished ? ' • mobiliado' : ''}</div>
              <div className="gold bold">{mode === 'aluguel' ? `${brl(l.rent)}/mês` : brl(l.price)}</div>
              <div className="tiny muted">{hoodName(l.hood)} • {l.area} m² • {l.rooms} q{l.garage ? ' • garagem' : ''}</div>
              <div className="tiny muted">🚶 trabalho {l.commute} min • 🏟️ {l.stadium} min • estado {l.condition}</div>
              <div className="tiny muted">≈ {brl(estimateListingCost(g, l, mode === 'aluguel' ? l.rent : 0))}/mês com contas{mode === 'venda' ? ' (sem parcela)' : ''}</div>
            </button>
          );
        })}
        {list.length === 0 && <p className="small muted">Nenhum anúncio com esse filtro.</p>}
      </div>
      {chosen && (chosen.mode === 'aluguel' ? <RentModal l={chosen} onClose={() => setSel(null)} go={go} /> : <BuyModal l={chosen} onClose={() => setSel(null)} go={go} />)}
    </>
  );
}

type Go = (fn: Parameters<ReturnType<typeof useGame.getState>['run']>[0], minutes?: number) => void;

function Facts({ l }: { l: Listing }) {
  const def = dwellingDef(l.type);
  const hood = hoodById(l.hood);
  return (
    <>
      <p className="small">{hood.desc} {l.area} m², {l.rooms} quarto(s), {l.age} anos de construção{l.garage ? ', com garagem' : ''}{l.furnished ? ', mobiliado' : ''}.</p>
      <p className="tiny muted">Trajeto até o trabalho: {l.commute} min (ida) • até o estádio: {l.stadium} min • segurança {l.safety} • estado {l.condition}/100 • condomínio {brl(l.condo)} • IPTU {brl(l.iptu)}/mês.</p>
      <p className="tiny muted">{def.name} em {cityById(l.cityId).name}. Trajeto longo cansa: cada dia de trabalho tira energia e aumenta o estresse.</p>
    </>
  );
}

function RentModal({ l, onClose, go }: { l: Listing; onClose: () => void; go: Go }) {
  const g = useGame((s) => s.game)!;
  const [mode, setMode] = useState<DepositMode>('caucao');
  const q = rentQuote(g, l, mode);
  return (
    <Modal title={`${dwellingDef(l.type).emoji} ${dwellingDef(l.type).name} — ${brl(l.rent)}/mês`} onClose={onClose}>
      <Facts l={l} />
      <div className="mt"><Seg value={mode} onChange={setMode} options={[{ id: 'caucao', label: 'Caução (3x)' }, { id: 'seguro', label: 'Seguro-fiança' }, { id: 'fiador', label: 'Fiador' }]} /></div>
      <p className="tiny muted">{mode === 'caucao' ? 'Devolvida ao sair (menos danos).' : mode === 'seguro' ? 'Taxa de 1 aluguel, não volta.' : `Sem desembolso, mas exige parente próximo${guarantorAvailable(g) ? ' (você tem)' : ' (você não tem)'}.`} Renda exigida: {brl(q.incomeNeeded)}.</p>
      <div className="list">
        <div className="list-item"><div className="grow small">{mode === 'fiador' ? 'Garantia' : mode === 'caucao' ? 'Caução' : 'Seguro-fiança'}</div><b>{brl(q.deposit)}</b></div>
        <div className="list-item"><div className="grow small">Vistoria e contrato</div><b>{brl(q.fee)}</b></div>
        <div className="list-item"><div className="grow small">Mudança</div><b>{brl(q.move)}</b></div>
        {q.leave.note.map((n, i) => <div key={i} className="tiny muted">{n}</div>)}
        <div className="list-item"><div className="grow bold">Total agora</div><b className="gold">{brl(q.total)}</b></div>
      </div>
      {q.reason && <Notice tone="warn">{q.reason}</Notice>}
      <p className="tiny muted">Contrato de 30 meses, reajuste anual de 4 a 8%. Quebrar antes paga multa proporcional.</p>
      <div className="row"><button className="btn primary" onClick={() => { go((s) => rentHome(s, l.id, mode), 360); onClose(); }}>Assinar e morar aqui</button><button className="btn" onClick={() => { go((s) => rentProperty(s, l.id)); onClose(); }}>Alugar como imóvel extra</button><button className="btn" onClick={onClose}>Voltar</button></div>
    </Modal>
  );
}

function BuyModal({ l, onClose, go }: { l: Listing; onClose: () => void; go: Go }) {
  const g = useGame((s) => s.game)!;
  const min = Math.ceil(l.price * 0.2);
  const [down, setDown] = useState(min);
  const [months, setMonths] = useState(240);
  const q = buyQuote(g, l, down, months);
  const leave = moveOutPreview(g);
  return (
    <Modal title={`${dwellingDef(l.type).emoji} ${dwellingDef(l.type).name} — ${brl(l.price)}`} onClose={onClose}>
      <Facts l={l} />
      <label className="tiny muted">Entrada: {brl(q.down)} ({Math.round((q.down / l.price) * 100)}%)</label>
      <input type="range" min={min} max={l.price} step={1000} value={down} onChange={(e) => setDown(Number(e.target.value))} style={{ width: '100%' }} />
      <div className="mt"><Seg value={months} onChange={setMonths} options={[{ id: 120, label: '10 anos' }, { id: 240, label: '20 anos' }, { id: 360, label: '30 anos' }, { id: 420, label: '35 anos' }]} /></div>
      <div className="list mt">
        <div className="list-item"><div className="grow small">Entrada</div><b>{brl(q.down)}</b></div>
        <div className="list-item"><div className="grow small">ITBI, escritura e cartório (3,5%)</div><b>{brl(q.closing)}</b></div>
        <div className="list-item"><div className="grow small">Mudança</div><b>{brl(g.character.homeCityId === l.cityId ? 800 : 1500)}</b></div>
        {leave.note.map((n, i) => <div key={i} className="tiny muted">{n}</div>)}
        {q.financed > 0 && <div className="list-item"><div className="grow small">Financiado {brl(q.financed)} a {q.rateYear}% a.a.</div><b className="gold">{brl(q.monthly)}/mês</b></div>}
      </div>
      {q.financed > 0 && <p className="tiny muted">O banco exige parcela (com outras dívidas) até 35% da renda e score ≥ 500. {q.incomeOk ? 'Sua renda comporta.' : 'Sua renda não comporta essa parcela.'}</p>}
      {!q.incomeOk && <Notice tone="warn">Parcela alta demais para a renda de {brl(homeIncome(g))}. Aumente a entrada ou o prazo.</Notice>}
      <div className="row"><button className="btn primary" onClick={() => { go((s) => buyHome(s, l.id, down, months), 360); onClose(); }}>{q.financed > 0 ? 'Financiar e morar aqui' : 'Comprar e morar aqui'}</button><button className="btn" onClick={() => { go((s) => buyProperty(s, l.id, down, months)); onClose(); }}>Comprar como imóvel extra</button><button className="btn" onClick={onClose}>Voltar</button></div>
    </Modal>
  );
}

function Furniture() {
  const g = useGame((s) => s.game)!;
  const h = ensureHome(peek(g));
  const { go, ui } = useDo();
  const d = g.home?.dwelling;
  return (
    <>
      {ui}
      {!d && <Notice tone="warn">Na casa dos pais a mobília é da família. Alugue ou compre um lugar para montar o seu cantinho.</Notice>}
      {FURNITURE.map((f) => {
        const cur = g.home?.furniture[f.id] ?? h.furniture[f.id];
        const eff = effFurn(g, f.id);
        return (
          <Card key={f.id} title={`${f.emoji} ${f.name}`} aside={f.levels[eff].name}>
            <div className="list">
              {f.levels.map((lv, i) => {
                const cost = Math.max(0, lv.price - Math.round(f.levels[cur].price * 0.35));
                return (
                  <div key={i} className="list-item">
                    <div className="grow"><div className="small bold">{lv.name}</div><div className="tiny muted">{lv.desc}</div></div>
                    {i <= cur ? <span className="chip good">{i === cur ? 'tenho' : '✓'}</span> : <div className="row"><button className="btn sm" disabled={!d} onClick={() => go((s) => buyFurniture(s, f.id, i))}>{brl(cost)}</button>{cost >= 1500 && <button className="btn sm" disabled={!d} onClick={() => go((s) => buyFurniture(s, f.id, i, 6))}>6x</button>}</div>}
                  </div>
                );
              })}
            </div>
          </Card>
        );
      })}
    </>
  );
}

function Properties() {
  const g = useGame((s) => s.game)!;
  const { go, ui } = useDo();
  const list = propertiesOf(g);
  const [sell, setSell] = useState<string | null>(null);
  const sel = list.find((p) => p.id === sell);
  const inc = rentalIncome(g);
  return (
    <>
      {ui}
      <Card title="Meus imóveis" icon={<span>🏘️</span>} aside={`${list.length}/${MAX_PROPERTIES} extras`}>
        <div className="grid auto-sm">
          <div className="tile"><div className="label">Patrimônio líquido extra</div><div className="value">{brl(propertiesEquity(g))}</div></div>
          <div className="tile"><div className="label">Aluguel recebido/mês</div><div className="value">{brl(inc)}</div></div>
        </div>
        <p className="tiny muted mt">Compre ou alugue em <b>Comprar</b>/<b>Alugar</b> (botão “imóvel extra”) em qualquer cidade do Brasil. Contas, parcelas e aluguéis são cobrados no dia 5. Três meses sem pagar = perde o imóvel. Imóvel próprio pode ser alugado para inquilinos (renda extra, entra no IR).</p>
        {g.home?.dwelling && <p className="tiny muted">Moradia principal: {dwellingDef(g.home.dwelling.type).emoji} {dwellingDef(g.home.dwelling.type).name} em {cityById(g.home.dwelling.cityId).name}.</p>}
      </Card>
      {list.length === 0 && <p className="small muted">Você ainda não tem imóveis extras. Que tal uma casa de praia, um apê para renda ou uma chácara?</p>}
      {list.map((p) => {
        const def = dwellingDef(p.type);
        const city = cityById(p.cityId);
        return (
          <Card key={p.id} title={`${def.emoji} ${def.name}`} aside={`${city.name} – ${city.state}`}>
            <div className="row wrap" style={{ gap: 8 }}>
              <span className="chip">{p.owned ? '🔑 Próprio' : '📄 Alugado'}</span>
              <span className="chip">{hoodName(p.hood)}</span>
              <span className="chip">{p.area} m²</span>
              <span className="chip">estado {Math.round(p.condition)}</span>
              {p.tenant ? <span className="chip good">🧑‍🤝‍🧑 {p.tenant.name} • {brl(p.tenant.rent)}</span> : p.listed ? <span className="chip">📢 anunciado</span> : <span className="chip">vazio</span>}
              {p.late > 0 && <span className="chip bad">⚠️ {p.late} mês(es) atrasado</span>}
            </div>
            <div className="grid auto-sm mt">
              <div className="tile"><div className="label">{p.owned ? 'Valor de mercado' : 'Aluguel'}</div><div className="value">{brl(p.owned ? propertyValue(g, p) : p.rent)}</div></div>
              <div className="tile"><div className="label">Custo mensal</div><div className="value">{brl(propertyMonthlyCost(p))}</div></div>
              {p.owned && <div className="tile"><div className="label">Aluguel de mercado</div><div className="value">{brl(marketRent(g, p))}</div></div>}
              {p.mortgage && <div className="tile"><div className="label">Saldo devedor</div><div className="value">{brl(p.mortgage.balance)}</div></div>}
            </div>
            {p.earned > 0 && <p className="tiny muted">Já rendeu {brl(p.earned)} de aluguel.</p>}
            <div className="row wrap mt">
              <button className="btn sm" onClick={() => go((s) => makePrimary(s, p.id), 480)}>Morar aqui</button>
              {p.owned && (p.listed || p.tenant ? <button className="btn sm" onClick={() => go((s) => setLeasing(s, p.id, false))}>Parar de alugar</button> : <button className="btn sm" onClick={() => go((s) => setLeasing(s, p.id, true))}>Alugar para inquilino</button>)}
              {p.owned ? <button className="btn sm danger" onClick={() => setSell(p.id)}>Vender</button> : <button className="btn sm danger" onClick={() => go((s) => returnProperty(s, p.id))}>Devolver</button>}
            </div>
          </Card>
        );
      })}
      {sel && (() => {
        const q = sellQuote(g, sel);
        return (
          <Modal title="Vender imóvel?" onClose={() => setSell(null)}>
            <p className="small">Valor {brl(q.gross)} − comissão {brl(q.fees)}{q.debt ? ` − saldo devedor ${brl(q.debt)}` : ''} = <b>{brl(q.net)}</b>.</p>
            <div className="row"><button className="btn danger" onClick={() => { go((s) => sellProperty(s, sel.id)); setSell(null); }}>Vender</button><button className="btn" onClick={() => setSell(null)}>Cancelar</button></div>
          </Modal>
        );
      })()}
    </>
  );
}

function Items() {
  const g = useGame((s) => s.game)!;
  const { go, ui } = useDo();
  const [cat, setCat] = useState<string>('eletro');
  const own = g.home?.items ?? [];
  return (
    <>
      {ui}
      {!g.home?.dwelling && <Notice tone="warn">Na casa dos pais a decoração é da família. Alugue ou compre um lugar para montar sua casa.</Notice>}
      <Card title="Itens para a casa" icon={<span>🛍️</span>} aside={`${own.length}/${HOME_ITEMS.length} comprados • conforto ${comfort(g)}`}>
        <Seg value={cat} onChange={setCat} options={ITEM_CATS.map((c) => ({ id: c.id, label: `${c.emoji} ${c.name}` }))} />
        <div className="list mt">
          {HOME_ITEMS.filter((i) => i.cat === cat).map((i) => {
            const has = own.includes(i.id);
            const why = has ? null : itemReason(g, i.id);
            const fx = [i.comfort ? `conforto +${i.comfort}` : '', i.happy ? `humor +${i.happy}` : '', i.calm ? 'menos estresse' : '', i.safety ? `segurança +${i.safety}` : '', i.energy ? `luz ${i.energy < 0 ? '' : '+'}${Math.round(i.energy * 100)}%` : '', i.prevents ? `evita ${i.prevents}` : ''].filter(Boolean).join(' • ');
            return (
              <div key={i.id} className="list-item">
                <div className="grow"><div className="small bold">{i.emoji} {i.name}</div><div className="tiny muted">{i.desc} {fx}</div>{why && <div className="tiny muted">🔒 {why}</div>}</div>
                {has ? <div className="row"><span className="chip good">tenho</span><button className="btn sm" onClick={() => go((s) => sellItem(s, i.id))}>Vender {brl(itemSellValue(i.id))}</button></div>
                  : <div className="row"><button className="btn sm" disabled={!!why} onClick={() => go((s) => buyItem(s, i.id))}>{brl(i.price)}</button>{i.price >= 1500 && <button className="btn sm" disabled={!!why} onClick={() => go((s) => buyItem(s, i.id, 6))}>6x</button>}</div>}
              </div>
            );
          })}
        </div>
      </Card>
    </>
  );
}
