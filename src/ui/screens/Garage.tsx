// Garagem: carro próprio (status, posto, oficina, compra, documentos, seguro, venda e ajustes).

import { peek } from '../../engine/peek';
import { Tip } from '../tips';
import { useMemo, useState } from 'react';
import { Car, FileText, Fuel, ShieldCheck, ShoppingCart, SlidersHorizontal, Tag, Wrench } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import {
  CAR_COLORS, CAR_MODELS, COVERAGE, INSURERS, LICENSING_FEE, LICENSING_MONTH, SEGMENT_LABEL, SERVICES, TOLL_TAGS, carModel, ipvaRate, type CarSegment, type Coverage, type FuelKind,
} from '../../data/cars';
import { cityById } from '../../data/cities';
import {
  DOCS_NEW, DOCS_USED, MAX_EXTRA_SPOTS, SPOT_RENT, fleetSize, releaseSpot, rentSpot, spotCapacity, spotsCheck, spotsOf, spotsUsed, switchVehicle, INSPECTION_PRICE, advertiseCar, buyUsedCar, cancelAd, carName, carValue, ensureGarage, financeQuote, homeState, loanPayoff, modelOf, orderNewCar, payOffCarLoan,
  plateFinal, sellToStore, storeOffer, tradeInNet, usedListings, inspectListing, type CarListing,
} from '../../engine/car';
import {
  appealFine, buyInsurance, cancelInsurance, cnhPoints, driveBlock, finePrice, insuranceActive, insuranceQuote, ipvaFor, ipvaStatus, licenseCar, licensed, licensingBlockers, licensingDeadline,
  licensingIrregular, monthlyCarCost, fleetMonthlyCost, payFine, recycleCourse, retrieveCar, yardCost,
} from '../../engine/carCosts';
import { carHere, chosenFuel, commuteKm, fuelKindsOf, fuelPrice, rangeKm, refuelCar, revisionDue, rodizioDay, serviceCar, serviceQuote, unitOf, warrantyOn, type ShopPlace } from '../../engine/carUse';
import { HOME_KWH } from '../../data/cars';
import { WEEKDAYS, dateParts, fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import type { GameState } from '../../engine/types';
import { Bar, Card, Empty, Modal, Notice, Seg, SimTag, Stat } from '../components/ui';
import '../garage.css';

type Tab = 'carro' | 'frota' | 'comprar' | 'docs' | 'seguro' | 'vender' | 'ajustes';

export function Garage() {
  const g = useGame((s) => s.game)!;
  const has = !!g.car;
  const [tab, setTab] = useState<Tab>(has ? 'carro' : 'comprar');
  const gar = g.garage;
  const openFines = (gar?.fines ?? []).filter((f) => f.status === 'aberta').length;
  const tabs: { id: Tab; label: string }[] = [
    { id: 'carro', label: 'Meu veículo' },
    { id: 'frota', label: `Garagem (${fleetSize(g)})` },
    { id: 'comprar', label: 'Comprar' },
    { id: 'docs', label: `Documentos${openFines ? ` (${openFines})` : ''}` },
    { id: 'seguro', label: 'Seguro' },
    { id: 'vender', label: 'Vender' },
    { id: 'ajustes', label: 'Ajustes' },
  ];
  return (
    <div className="stack garage">
      <CarHero />
      <div className="pill-tabs" role="tablist">
        {tabs.map((t) => <button key={t.id} role="tab" className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>{t.label}</button>)}
      </div>
      {tab === 'carro' && (has ? <><FuelCard /><ShopCard /><LogCard /></> : <Card><Empty>Sem veículo ativo. Veja Garagem ou Comprar.</Empty></Card>)}
      {tab === 'frota' && <FleetTab />}
      {tab === 'comprar' && <BuyTab />}
      {tab === 'docs' && <DocsTab />}
      {tab === 'seguro' && <InsuranceTab />}
      {tab === 'vender' && <SellTab />}
      {tab === 'ajustes' && <SettingsTab />}
    </div>
  );
}

export function Plate({ plate }: { plate?: string }) {
  return <span className="plate"><i>BRASIL</i>{plate ?? '-------'}</span>;
}

// ---------- Topo ----------

function CarHero() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = g.car;
  const gar = g.garage;
  const order = gar?.order;
  const block = driveBlock(g);
  if (!c) {
    return (
      <Card title="Garagem" icon={<Car size={20} />} aside={<SimTag>preços simulados</SimTag>}>
        {order ? (
          <Notice tone="good">🚚 {carName(carModel(order.modelId)!)} {order.color} a caminho: retirada na {order.dealer} em {fmtDate(order.deliveryAt)}.</Notice>
        ) : <Tip className="small muted">Sem carro você depende de ônibus, avião e aplicativo. Com carro: viagens de estrada no seu horário, corridas de app e ir trabalhar sem aperto. Mas tem IPVA, seguro, multas e oficina.</Tip>}
        {block && <Notice tone="bad">{block}</Notice>}
      </Card>
    );
  }
  const mdl = modelOf(c);
  const value = carValue(g);
  const here = carHere(g);
  const y = dateParts(g.now).y;
  const ipva = ipvaStatus(g);
  return (
    <Card className="car-hero">
      <div className="row" style={{ gap: 12, alignItems: 'center' }}>
        <div className="car-emoji">{mdl?.emoji ?? '🚗'}</div>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="tiny muted upper">{mdl?.brand} • {c.year} • {c.color}</div>
          <div className="bold">{mdl ? `${mdl.name} ${mdl.version}` : c.name}</div>
          <div className="row wrap" style={{ gap: 6, marginTop: 4 }}><Plate plate={c.plate} /><span className="tiny muted">📍 {cityById(gar?.cityId ?? g.location.cityId).name}{here ? '' : ' (longe de você)'}</span></div>
        </div>
        <div className="right"><div className="tiny muted">Tabela</div><div className="gold bold">{brl(value)}</div></div>
      </div>
      <div className="grid g4 mt">
        <Stat label="Tanque" value={`${Math.round((c.fuel / c.tank) * 100)}%`} sub={`${c.fuel.toFixed(0)}/${c.tank} ${unitOf(c)} • ~${rangeKm(g)} km`} tone={c.fuel < c.tank * 0.15 ? 'bad' : ''} />
        <Stat label="Mecânica" value={`${Math.round(c.condition)}%`} tone={c.condition < 40 ? 'bad' : ''} />
        <Stat label="Pneus" value={`${Math.round(c.tires ?? 80)}%`} tone={(c.tires ?? 80) < 25 ? 'bad' : ''} />
        <Stat label="Rodados" value={`${Math.round(c.km).toLocaleString('pt-BR')} km`} />
      </div>
      <div className="row wrap mt" style={{ gap: 6 }}>
        <span className={`chip ${warrantyOn(g) ? 'good' : ''}`}>{warrantyOn(g) ? `🛡️ Garantia até ${fmtDate(c.warrantyUntil!)}` : 'Sem garantia'}</span>
        <span className={`chip ${insuranceActive(g) ? 'good' : 'bad'}`}>{insuranceActive(g) ? `✅ Seguro ${INSURERS.find((x) => x.id === gar!.policy!.insurerId)?.name}` : '⚠️ Sem seguro'}</span>
        <span className={`chip ${ipva === 'atrasado' ? 'bad' : ipva === 'pendente' ? 'warn' : 'good'}`}>IPVA {y}: {ipva === 'sem' ? 'a lançar' : ipva}</span>
        <span className={`chip ${licensed(g) ? 'good' : licensingIrregular(g) ? 'bad' : 'warn'}`}>CRLV {y}: {licensed(g) ? 'ok' : licensingIrregular(g) ? 'vencido' : `até ${fmtDate(licensingDeadline(g))}`}</span>
        {gar?.loan && <span className="chip warn">🏦 {gar.loan.remaining}x de {brl(gar.loan.monthly)}</span>}
      </div>
      {c.impoundedAt && (
        <Notice tone="bad">🚛 Carro no pátio do Detran ({brl(yardCost(g))} até hoje). {!licensed(g) && 'Licencie primeiro (Documentos). '}<button className="btn sm" onClick={() => run((s) => retrieveCar(s))}>Retirar do pátio</button></Notice>
      )}
      {block && <Notice tone="bad">{block}</Notice>}
      {revisionDue(c, g.now) && <Notice tone="warn">🔧 Revisão atrasada: mais desgaste e risco de quebrar.</Notice>}
      {c.defect?.found && <Notice tone="warn">🛠️ Defeito conhecido: {c.defect.label}{c.defect.cost ? ` (~${brl(c.defect.cost)})` : ''}.</Notice>}
    </Card>
  );
}

// ---------- Posto ----------

function FuelCard() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = g.car!;
  const kinds = fuelKindsOf(c);
  const city = g.location.cityId;
  const auto = chosenFuel(g, city);
  const [kind, setKind] = useState<FuelKind>(auto);
  const k = kinds.includes(kind) ? kind : kinds[0];
  const elec = k === 'eletrico';
  const atHome = elec && city === g.character.homeCityId;
  const price = atHome ? HOME_KWH : fuelPrice(city, k, g.now);
  const space = c.tank - c.fuel;
  const here = carHere(g);
  const gas = fuelPrice(city, 'gasolina', g.now);
  const eta = fuelPrice(city, 'etanol', g.now);
  return (
    <Card title={elec ? 'Recarga' : 'Posto'} icon={<Fuel size={20} />} aside={<span className="tiny muted">{cityById(city).name}</span>}>
      {!here && <Notice tone="warn">Seu carro está em {cityById(g.garage?.cityId ?? city).name}.</Notice>}
      {kinds.length > 1 && (
        <>
          <div className="opt-cards">
            {kinds.map((x) => (
              <button key={x} className={`opt-card ${k === x ? 'on' : ''}`} onClick={() => setKind(x)}>
                <b>{x === 'gasolina' ? '⛽ Gasolina' : '🌱 Etanol'}</b><span className="tiny muted">{brl(fuelPrice(city, x, g.now), true)}/L</span>
              </button>
            ))}
          </div>
          <p className="tiny muted">Etanol custa {Math.round((eta / gas) * 100)}% da gasolina: {eta <= gas * 0.7 ? 'compensa etanol (abaixo de 70%).' : 'compensa gasolina (etanol rende ~70%).'}</p>
        </>
      )}
      <div className="row wrap mt">
        <button className="btn primary" disabled={!here || space < 0.5} onClick={() => run((s) => refuelCar(s, null, k))}>{elec ? (atHome ? '🔌 Carregar em casa' : '⚡ Eletroposto') : 'Encher o tanque'} ({brl(space * price)})</button>
        {!elec && [50, 100].map((v) => <button key={v} className="btn" disabled={!here || space < 0.5} onClick={() => run((s) => refuelCar(s, Math.min(space, v / price), k))}>{brl(v)}</button>)}
      </div>
      <p className="tiny dim">{elec ? `Tomada de casa a ${brl(HOME_KWH, true)}/kWh; eletroposto a ${brl(fuelPrice(city, 'eletrico', g.now), true)}/kWh. Na estrada recarrega nas paradas.` : 'Na estrada, o carro abastece sozinho na saída e nas paradas em posto. Sem parar em posto, pode faltar.'}</p>
    </Card>
  );
}

// ---------- Oficina ----------

function ShopCard() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [place, setPlace] = useState<ShopPlace>('concessionaria');
  const c = g.car!;
  const here = carHere(g);
  const sinceRev = Math.round(c.km - (c.serviceKm ?? 0));
  return (
    <Card title="Oficina" icon={<Wrench size={20} />}>
      <Seg options={[{ id: 'concessionaria', label: 'Concessionária' }, { id: 'oficina', label: 'Oficina de bairro (−40%)' }]} value={place} onChange={setPlace} />
      {place === 'oficina' && c.zeroKm && warrantyOn(g) && <Notice tone="warn">Revisão fora da concessionária faz perder a garantia de fábrica.</Notice>}
      <p className="tiny muted mt">Última revisão: {sinceRev.toLocaleString('pt-BR')} km atrás • {fmtDate(c.serviceAt ?? g.now)}. Lataria {Math.round(c.body ?? 100)}%.</p>
      <div className="list">
        {[...SERVICES, ...(c.defect?.found && c.defect.cost ? [{ id: 'defeito', label: `Consertar: ${c.defect.label}`, emoji: '🛠️', desc: warrantyOn(g) ? 'Coberto pela garantia' : 'Defeito que veio com o carro', minutes: 300 }] : [])].map((sv) => {
          const cost = serviceQuote(g, sv.id, place);
          return (
            <div key={sv.id} className="list-item">
              <span style={{ fontSize: 20 }}>{sv.emoji}</span>
              <div className="grow"><div className="bold small">{sv.label}</div><div className="tiny muted">{sv.desc}</div></div>
              <b className="gold small">{brl(cost)}</b>
              <button className="btn sm" disabled={!here || !!c.impoundedAt} onClick={() => run((s) => serviceCar(s, sv.id, place))}>Fazer</button>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function LogCard() {
  const g = useGame((s) => s.game)!;
  const list = g.garage?.log ?? [];
  if (!list.length) return null;
  return (
    <Card title="Diário do carro" icon={<FileText size={20} />}>
      <div className="list">
        {list.slice(0, 12).map((l, i) => <div key={i} className="list-item small"><span className="tiny muted">{fmtDate(l.t)}</span><span className="grow">{l.text}</span>{l.cost ? <span className="muted">{brl(l.cost)}</span> : null}</div>)}
      </div>
    </Card>
  );
}

// ---------- Comprar ----------

type BuyTarget = { kind: 'novo'; modelId: string } | { kind: 'usado'; listing: CarListing };

function BuyTab() {
  const g = useGame((s) => s.game)!;
  const [mode, setMode] = useState<'novos' | 'usados'>('usados');
  const [seg, setSeg] = useState<CarSegment | 'todos'>('todos');
  const [target, setTarget] = useState<BuyTarget | null>(null);
  const listings = useMemo(() => usedListings(peek(g)), [g.now - (g.now % (7 * 86400000)), g.garage?.sold.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const segs: (CarSegment | 'todos')[] = ['todos', 'moto', 'compacto', 'hatch', 'sedan', 'suv', 'picape', 'van', 'esportivo', 'classico'];
  const news = CAR_MODELS.filter((m) => m.onSale && (seg === 'todos' || m.segment === seg));
  const used = listings.filter((l) => seg === 'todos' || carModel(l.modelId)!.segment === seg);
  return (
    <>
      <Card>
        <Seg options={[{ id: 'usados', label: `Seminovos e usados (${listings.length})` }, { id: 'novos', label: '0 km' }]} value={mode} onChange={setMode} />
        <div className="row wrap mt" style={{ gap: 6 }}>{segs.map((x) => <button key={x} className={`chip ${seg === x ? 'on' : ''}`} onClick={() => setSeg(x)}>{x === 'todos' ? 'Todos' : SEGMENT_LABEL[x]}</button>)}</div>
        {g.garage?.order && <Notice tone="good">Seu 0 km chega em {fmtDate(g.garage.order.deliveryAt)}.</Notice>}
      </Card>
      {mode === 'novos' ? (
        <Card title="Concessionárias" icon={<ShoppingCart size={20} />} aside={<SimTag>tabela do jogo</SimTag>}>
          {news.map((m) => (
            <button key={m.id} className="list-item car-row" onClick={() => setTarget({ kind: 'novo', modelId: m.id })}>
              <span className="car-emoji sm">{m.emoji}</span>
              <div className="grow"><div className="bold small">{m.brand} {m.name}</div><div className="tiny muted">{m.version} • {m.fuel === 'eletrico' ? `${m.kmPerL} km/kWh` : `${m.kmPerL} km/L`} • {m.seats} lugares</div></div>
              <b className="gold small">{brl(m.price)}</b>
            </button>
          ))}
        </Card>
      ) : (
        <Card title="Classificados da semana" icon={<ShoppingCart size={20} />} aside={<span className="tiny muted">renova toda segunda</span>}>
          {used.length === 0 && <Empty>Nada nesse filtro esta semana.</Empty>}
          {used.map((l) => {
            const m = carModel(l.modelId)!;
            const diff = Math.round(((l.price - l.fipe) / l.fipe) * 100);
            return (
              <button key={l.id} className="list-item car-row" onClick={() => setTarget({ kind: 'usado', listing: l })}>
                <span className="car-emoji sm">{m.emoji}</span>
                <div className="grow">
                  <div className="bold small">{m.brand} {m.name} {l.year}</div>
                  <div className="tiny muted">{l.km.toLocaleString('pt-BR')} km • {l.color} • {l.seller === 'loja' ? `🏪 ${l.sellerName}` : `👤 ${l.sellerName}`}</div>
                </div>
                <div className="right"><b className="gold small">{brl(l.price)}</b><div className={`tiny ${diff > 0 ? 'muted' : 'good'}`}>{diff > 0 ? '+' : ''}{diff}% tabela</div></div>
              </button>
            );
          })}
        </Card>
      )}
      {target && <BuyModal target={target} onClose={() => setTarget(null)} />}
    </>
  );
}

function BuyModal({ target, onClose }: { target: BuyTarget; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const mdl = carModel(target.kind === 'novo' ? target.modelId : target.listing.modelId)!;
  const l = target.kind === 'usado' ? target.listing : null;
  const price = l ? l.price : mdl.price;
  const store = !l || l.seller === 'loja';
  const [plan, setPlan] = useState<'avista' | 'financiado'>('avista');
  const [trade, setTrade] = useState(false);
  const tradeVal = trade && g.car ? tradeInNet(g) : 0;
  const [downPct, setDownPct] = useState(30);
  const [months, setMonths] = useState(48);
  const [color, setColor] = useState(CAR_COLORS[0]);
  const down = Math.round((price * downPct) / 100 / 100) * 100;
  const q = plan === 'financiado' ? financeQuote(g, price, down + tradeVal, months, !!l, mdl.brand) : null;
  const docs = l ? DOCS_USED : DOCS_NEW;
  const cash = plan === 'avista' ? Math.max(0, price - tradeVal) + docs : down + docs;
  const inspected = l && g.garage?.inspected.includes(l.id);
  const ipvaNew = !l ? mdl.price * ipvaRate(homeState(g), mdl.segment) * ((13 - dateParts(g.now).m) / 12) : 0;
  const buy = () => run((s) => {
    const p = { kind: plan, down, months, pay: { type: 'saldo' as const }, tradeIn: trade };
    return target.kind === 'novo' ? orderNewCar(s, mdl.id, color, p) : buyUsedCar(s, target.listing.id, p);
  });
  return (
    <Modal title={`${mdl.brand} ${mdl.name}${l ? ` ${l.year}` : ' 0 km'}`} onClose={onClose}>
      <div className="stack" style={{ gap: 10 }}>
        <div className="grid g3">
          <Stat label="Preço" value={brl(price)} sub={l ? `Tabela ${brl(l.fipe)}` : 'Tabela 0 km'} />
          <Stat label="Consumo" value={`${mdl.kmPerL}`} sub={mdl.fuel === 'eletrico' ? 'km/kWh' : mdl.fuel === 'diesel' ? 'km/L diesel' : 'km/L (flex)'} />
          <Stat label="IPVA/ano" value={brl(price * ipvaRate(homeState(g), mdl.segment))} sub={`${(ipvaRate(homeState(g), mdl.segment) * 100).toLocaleString('pt-BR')}% em ${homeState(g)}`} />
        </div>
        <p className="small muted">{mdl.version} • {SEGMENT_LABEL[mdl.segment]} • {mdl.seats} lugares • tanque {mdl.tank} {mdl.fuel === 'eletrico' ? 'kWh' : 'L'}{l ? ` • ${l.km.toLocaleString('pt-BR')} km • mecânica ~${l.condition}% • ${l.color}` : ''}</p>
        {l && (
          <>
            <Notice tone={l.seller === 'loja' ? 'good' : 'warn'}>{l.seller === 'loja' ? `🏪 ${l.sellerName}: garantia de 90 dias, aceita troca e financia.` : `👤 ${l.sellerName} (particular): mais barato, sem garantia, só à vista. Pode esconder defeito.`}</Notice>
            {inspected ? <Notice tone={l.defect ? 'bad' : 'good'}>Vistoria cautelar: {l.defect ? `${l.defect.label}${l.defect.cost ? ` (~${brl(l.defect.cost)})` : ''}` : 'aprovada, sem problemas.'}</Notice>
              : <button className="btn sm" onClick={() => run((s) => inspectListing(s, l.id))}>🔍 Vistoria cautelar ({brl(INSPECTION_PRICE)})</button>}
          </>
        )}
        {!l && <div className="field"><label>Cor</label><div className="row wrap" style={{ gap: 6 }}>{CAR_COLORS.map((c) => <button key={c} className={`chip ${color === c ? 'on' : ''}`} onClick={() => setColor(c)}>{c}</button>)}</div></div>}
        {store && <Seg options={[{ id: 'avista', label: 'À vista' }, { id: 'financiado', label: 'Financiado' }]} value={plan} onChange={setPlan} />}
        {g.car && store && (
          <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={trade} onChange={(e) => setTrade(e.target.checked)} /> Dar meu {g.car.name} na troca ({brl(storeOffer(g))}{loanPayoff(g) ? ` − ${brl(loanPayoff(g))} do financiamento` : ''})</label>
        )}
        {spotsCheck(g, mdl.id, trade && !!g.car) && <Notice tone="bad">{spotsCheck(g, mdl.id, trade && !!g.car)}</Notice>}
        {g.car && !trade && !spotsCheck(g, mdl.id, false) && <p className="tiny muted">Seu {g.car.name} fica guardado na garagem (vaga {spotsOf(g.car.modelId) === 0.5 ? '1/2' : '1'}).</p>}
        {plan === 'financiado' && (
          <>
            <div className="field"><label>Entrada: {brl(down)} ({downPct}%){tradeVal ? ` + troca ${brl(tradeVal)}` : ''}</label><input type="range" min={0} max={80} step={5} value={downPct} onChange={(e) => setDownPct(Number(e.target.value))} /></div>
            <Seg options={[12, 24, 36, 48, 60].map((n) => ({ id: n, label: `${n}x` }))} value={months} onChange={setMonths} />
            {q && (q.ok ? (
              <div className="price-box" style={{ marginTop: 0 }}>
                <div className="row between small"><span className="muted">{q.bank} • {(q.rate * 100).toFixed(2)}% a.m.</span><span>{months}x de <b className="gold">{brl(q.monthly, true)}</b></span></div>
                <div className="row between small"><span className="muted">IOF e cadastro</span><span>{brl(q.fees)}</span></div>
                <div className="row between small"><span className="muted">Total pago no fim</span><span>{brl(q.total)}</span></div>
              </div>
            ) : <Notice tone="bad">{q.reason}</Notice>)}
          </>
        )}
        <div className="price-box" style={{ marginTop: 0 }}>
          <div className="row between small"><span className="muted">{l ? 'Transferência e vistoria' : 'Emplacamento'}</span><span>{brl(docs)}</span></div>
          {!l && <div className="row between small"><span className="muted">IPVA proporcional (conta em 30 dias)</span><span>{brl(ipvaNew)}</span></div>}
          <div className="row between"><b>Sai do saldo agora</b><b className="gold">{brl(cash)}</b></div>
          {plan === 'avista' && tradeVal > price && <div className="row between small"><span className="muted">A loja te paga a diferença da troca</span><span className="good">+{brl(tradeVal - price)}</span></div>}
        </div>
        {!l && <Tip className="tiny muted">Entrega em 3 a 9 dias. Garantia de 3 anos com revisões na concessionária.</Tip>}
        <button className="btn primary block" disabled={plan === 'financiado' && !q?.ok} onClick={() => { if (buy()) onClose(); }}>{l ? 'Fechar negócio' : 'Fazer pedido'}</button>
      </div>
    </Modal>
  );
}

// ---------- Frota ----------

function FleetTab() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const gar = g.garage;
  const list = [
    ...(g.car ? [{ car: g.car, loan: gar?.loan ?? null, cityId: gar?.cityId ?? g.location.cityId, idx: -1 }] : []),
    ...(gar?.stash ?? []).map((v, idx) => ({ car: v.car, loan: v.loan, cityId: v.cityId, idx })),
  ];
  const cap = spotCapacity(g);
  const used = spotsUsed(g);
  const d = g.home?.dwelling;
  return (
    <>
      <Card title="Vagas" icon={<Car size={20} />}>
        <Bar value={used} max={cap} tone={used >= cap ? 'bad' : 'good'} thin />
        <p className="small muted">{used.toLocaleString('pt-BR')} de {cap} vagas ocupadas (carro = 1, moto = 0,5, van grande = 2). {d ? `Sua moradia (${d.garage ? 'com' : 'sem'} garagem) dá ${cap - (gar?.extraSpots ?? 0)}.` : 'Na casa dos pais cabem 2.'}</p>
        <div className="row wrap" style={{ gap: 6 }}>
          <button className="btn sm" disabled={(gar?.extraSpots ?? 0) >= MAX_EXTRA_SPOTS} onClick={() => run((s) => rentSpot(s))}>+ Alugar vaga ({brl(SPOT_RENT)}/mês)</button>
          {!!gar?.extraSpots && <button className="btn sm" onClick={() => run((s) => releaseSpot(s))}>Devolver vaga ({gar.extraSpots} alugada{gar.extraSpots > 1 ? 's' : ''})</button>}
        </div>
      </Card>
      <Card title="Meus veículos" icon={<Car size={20} />} aside={<span className="tiny muted">{list.length} na garagem</span>}>
        {list.length === 0 && <Empty>Nenhum veículo. Veja a aba Comprar.</Empty>}
        {list.map((v) => {
          const mdl = carModel(v.car.modelId);
          const active = v.idx < 0;
          return (
            <div key={v.car.plate ?? v.idx} className="list-item car-row">
              <span className="car-emoji sm">{mdl?.emoji ?? '🚗'}</span>
              <div className="grow">
                <div className="bold small">{v.car.name} {v.car.year}{active ? ' • em uso' : ''}</div>
                <div className="row wrap" style={{ gap: 6 }}><Plate plate={v.car.plate} /><span className="tiny muted">📍 {cityById(v.cityId).name} • {Math.round(v.car.km).toLocaleString('pt-BR')} km</span></div>
                <div className="tiny muted">Tabela {brl(carValue(g, v.car))}{v.loan ? ` • 🏦 ${v.loan.remaining}x de ${brl(v.loan.monthly)}` : ''}</div>
              </div>
              {!active && <button className="btn sm" onClick={() => run((s) => switchVehicle(s, v.idx))}>Usar este</button>}
            </div>
          );
        })}
        <Tip className="tiny muted">Só o veículo em uso entra nas viagens, no trabalho e nas corridas. Os parados continuam pagando IPVA, seguro e parcelas. Para vender, dar na troca ou abastecer outro, passe a usá-lo antes (precisa estar na cidade onde ele está).</Tip>
      </Card>
    </>
  );
}

// ---------- Documentos ----------

function DocsTab() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const gar = g.garage;
  const c = g.car;
  const y = dateParts(g.now).y;
  const cnh = cnhPoints(g);
  const fines = (gar?.fines ?? []).filter((f) => f.status !== 'a-caminho');
  const blockers = c ? licensingBlockers(g) : [];
  return (
    <>
      <Card title="CNH" icon={<FileText size={20} />}>
        <div className="row between small"><span>{cnh.points} de {cnh.limit} pontos (12 meses)</span><span className="muted">{cnh.grav} gravíssima(s)</span></div>
        <Bar value={cnh.points} max={cnh.limit} tone="inverse" />
        <Tip className="tiny muted">Limite: 40 pontos sem gravíssima, 30 com uma, 20 com duas ou mais. Passou: 6 meses de suspensão + curso de reciclagem.</Tip>
        {driveBlock(g) && <Notice tone="bad">{driveBlock(g)}</Notice>}
        {gar?.needsCourse && <button className="btn" onClick={() => run((s) => recycleCourse(s))}>📚 Curso de reciclagem (R$ 480)</button>}
      </Card>
      {c && (
        <Card title={`Impostos ${y}`} icon={<FileText size={20} />}>
          <div className="list">
            <div className="list-item small"><span className="grow">IPVA {y} ({(ipvaRate(homeState(g), modelOf(c)?.segment ?? 'hatch') * 100).toLocaleString('pt-BR')}% de {homeState(g)})</span><b>{brl(ipvaFor(g, y))}</b><span className={`chip ${ipvaStatus(g) === 'atrasado' ? 'bad' : ipvaStatus(g) === 'pendente' ? 'warn' : 'good'}`}>{ipvaStatus(g) === 'sem' ? 'em janeiro' : ipvaStatus(g)}</span></div>
            <div className="list-item small"><span className="grow">Licenciamento (placa final {plateFinal(c.plate)}, mês {LICENSING_MONTH[plateFinal(c.plate)]})</span><b>{brl(LICENSING_FEE)}</b>
              {licensed(g) ? <span className="chip good">ok</span> : <button className="btn sm primary" disabled={blockers.length > 0} onClick={() => run((s) => licenseCar(s))}>Licenciar</button>}
            </div>
          </div>
          {!licensed(g) && blockers.length > 0 && <p className="tiny muted">Antes de licenciar: {blockers.join(' e ')}.</p>}
          {licensingIrregular(g) && <Notice tone="bad">Licenciamento vencido: blitz manda o carro para o pátio.</Notice>}
          <Tip className="tiny dim">As parcelas do IPVA aparecem em Finanças › Contas (com débito automático, se ligado).</Tip>
        </Card>
      )}
      <Card title="Multas" icon={<FileText size={20} />} aside={<span className="tiny muted">valores do CTB</span>}>
        {fines.length === 0 && <Empty>Nenhuma multa. Continue assim.</Empty>}
        {fines.map((f) => (
          <div key={f.id} className="list-item">
            <div className="grow">
              <div className="bold small">{f.desc}</div>
              <div className="tiny muted">{fmtDate(f.at)} • {cityById(f.cityId).name} • {f.level} • {f.points} pts{f.status === 'aberta' ? ` • vence ${fmtDate(f.due)}` : ''}{f.status === 'recurso' ? ` • resposta até ${fmtDate(f.appealUntil!)}` : ''}</div>
            </div>
            {f.status === 'aberta' ? (
              <div className="right">
                <b className="gold small">{brl(finePrice(g, f), true)}</b>
                <div className="row" style={{ gap: 4, marginTop: 4 }}>
                  <button className="btn sm primary" onClick={() => run((s) => payFine(s, f.id))}>Pagar</button>
                  {!f.appealDenied && g.now <= f.due && <button className="btn sm" onClick={() => run((s) => appealFine(s, f.id))}>Recorrer</button>}
                </div>
              </div>
            ) : <span className={`chip ${f.status === 'paga' || f.status === 'cancelada' ? 'good' : 'warn'}`}>{f.status}</span>}
          </div>
        ))}
        <Tip className="tiny dim">Pagando pelo app até o vencimento: 40% de desconto. Recurso: 25% de chance; se negar, fica 20%.</Tip>
      </Card>
      {gar?.loan && (
        <Card title="Financiamento" icon={<FileText size={20} />}>
          <div className="grid g3">
            <Stat label="Parcela" value={brl(gar.loan.monthly)} sub={`${gar.loan.months - gar.loan.remaining}/${gar.loan.months} pagas`} />
            <Stat label="Próxima" value={fmtDate(gar.loan.nextDue)} sub={gar.loan.bank} />
            <Stat label="Quitar hoje" value={brl(loanPayoff(g))} sub="sem juros futuros" />
          </div>
          {gar.loan.late > 0 && <Notice tone="bad">{gar.loan.late} parcela(s) atrasada(s). Com 3, o banco toma o carro.</Notice>}
          <button className="btn mt" onClick={() => run((s) => payOffCarLoan(s))}>Quitar financiamento</button>
        </Card>
      )}
    </>
  );
}

// ---------- Seguro ----------

function InsuranceTab() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [cov, setCov] = useState<Coverage>('completo');
  const c = g.car;
  const gar = g.garage;
  if (!c) return <Card><Empty>Compre um carro para cotar seguro.</Empty></Card>;
  const p = gar?.policy;
  return (
    <>
      {p && insuranceActive(g) ? (
        <Card title={`Seguro ${INSURERS.find((x) => x.id === p.insurerId)?.name}`} icon={<ShieldCheck size={20} />}>
          <div className="grid g3">
            <Stat label="Cobertura" value={COVERAGE[p.coverage].label} />
            <Stat label="Franquia" value={p.franquia ? brl(p.franquia) : '—'} />
            <Stat label="Vence" value={fmtDate(p.end).slice(0, 5)} sub={`${fmtDate(p.end).slice(6)} • bônus ${gar!.bonus}`} />
          </div>
          <p className="small muted">{COVERAGE[p.coverage].desc}. {INSURERS.find((x) => x.id === p.insurerId)?.perk}.</p>
          <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={p.autoRenew} onChange={(e) => run((s) => { if (s.garage?.policy) s.garage.policy.autoRenew = e.target.checked; return { ok: true, msg: e.target.checked ? 'Renovação automática ligada.' : 'Renovação automática desligada.' }; })} /> Renovar automaticamente</label>
          <button className="btn danger sm mt" onClick={() => run((s) => cancelInsurance(s))}>Cancelar seguro</button>
        </Card>
      ) : (
        <Card title="Cotar seguro" icon={<ShieldCheck size={20} />} aside={<SimTag>preços simulados</SimTag>}>
          <Seg options={(Object.keys(COVERAGE) as Coverage[]).map((k) => ({ id: k, label: COVERAGE[k].label }))} value={cov} onChange={setCov} />
          <p className="tiny muted mt">{COVERAGE[cov].desc}. Preço depende do carro, da sua idade, da cidade e da classe de bônus ({gar?.bonus ?? 0}).</p>
          <div className="list">
            {INSURERS.map((ins) => {
              const q = insuranceQuote(g, ins.id, cov)!;
              return (
                <div key={ins.id} className="list-item">
                  <i className="dot" style={{ background: ins.color, width: 10, height: 10, borderRadius: 99 }} />
                  <div className="grow"><div className="bold small">{ins.name}</div><div className="tiny muted">{ins.perk}{q.franquia ? ` • franquia ${brl(q.franquia)}` : ''}</div></div>
                  <div className="right">
                    <b className="gold small">{brl(q.premium)}/ano</b>
                    <div className="row" style={{ gap: 4, marginTop: 4 }}>
                      <button className="btn sm" onClick={() => run((s) => buyInsurance(s, ins.id, cov, 'mensal'))}>12x {brl(q.monthly)}</button>
                      <button className="btn sm primary" onClick={() => run((s) => buyInsurance(s, ins.id, cov, 'avista'))}>À vista −7%</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
      <Notice>Sem seguro: batida, roubo e guincho saem do seu bolso. Com financiamento, as parcelas continuam mesmo se o carro for roubado.</Notice>
    </>
  );
}

// ---------- Vender ----------

function SellTab() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = g.car;
  const fipe = c ? carValue(g) : 0;
  const [price, setPrice] = useState(Math.round(fipe / 100) * 100);
  if (!c) return <Card><Empty>Nada para vender.</Empty></Card>;
  const ad = g.garage?.ad;
  const offer = storeOffer(g);
  const payoff = loanPayoff(g);
  return (
    <>
      <Card title="Vender para a loja" icon={<Tag size={20} />}>
        <div className="grid g3">
          <Stat label="Tabela" value={brl(fipe)} />
          <Stat label="Loja paga" value={brl(offer)} sub="na hora" />
          <Stat label="Você recebe" value={brl(offer - payoff)} sub={payoff ? `quita ${brl(payoff)}` : 'livre'} tone={offer - payoff < 0 ? 'bad' : ''} />
        </div>
        <button className="btn danger mt" onClick={() => run((s) => sellToStore(s))}>Vender agora</button>
      </Card>
      <Card title="Anunciar (particular)" icon={<Tag size={20} />}>
        {ad ? (
          <>
            <p className="small">No ar por <b className="gold">{brl(ad.price)}</b> desde {fmtDate(ad.since)} • {ad.views} visualizações • {ad.offers} proposta(s).</p>
            <Tip className="tiny muted">Propostas chegam como notificação. Preço acima da tabela demora mais.</Tip>
            <button className="btn sm" onClick={() => run((s) => cancelAd(s))}>Tirar anúncio</button>
          </>
        ) : (
          <>
            <div className="field"><label>Preço pedido ({Math.round((price / Math.max(1, fipe)) * 100)}% da tabela)</label><input className="input" type="number" value={price} step={500} onChange={(e) => setPrice(Number(e.target.value))} /></div>
            <button className="btn primary" onClick={() => run((s) => advertiseCar(s, price))}>Anunciar por 30 dias (R$ 39,90)</button>
          </>
        )}
      </Card>
    </>
  );
}


// ---------- Ajustes ----------

function SettingsTab() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const gar = g.garage ?? ensureGarage(peek(g));
  const set = (fn: (s: GameState) => void, msg: string) => run((s) => { ensureGarage(s); fn(s); return { ok: true, msg }; });
  const cost = monthlyCarCost(g);
  const fleet = fleetMonthlyCost(g);
  const flex = g.car && modelOf(g.car)?.fuel === 'flex';
  const rod = rodizioDay(g);
  const nextYear = dateParts(g.now).y + 1;
  return (
    <>
      <Card title="Jeito de dirigir" icon={<SlidersHorizontal size={20} />}>
        <Seg options={[{ id: 'calmo', label: '🐢 Calmo' }, { id: 'normal', label: '🚗 Normal' }, { id: 'apressado', label: '🏎️ Apressado' }]} value={gar.style} onChange={(v) => set((s) => { s.garage!.style = v; }, 'Jeito de dirigir atualizado.')} />
        <p className="tiny muted mt">{gar.style === 'calmo' ? 'Viagens ~6% mais longas, gasta menos, quase não leva multa.' : gar.style === 'apressado' ? 'Chega ~8% antes, mas gasta mais, gasta o carro, leva muita multa e bate mais.' : 'Equilíbrio entre tempo, gasto e risco.'}</p>
      </Card>
      <Card title="Rotina" icon={<Car size={20} />}>
        <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={gar.commute} onChange={(e) => set((s) => { s.garage!.commute = e.target.checked; }, e.target.checked ? 'Agora você vai trabalhar de carro.' : 'Voltou para o transporte público.')} /> Ir ao trabalho de carro ({commuteKm(g)} km/dia{cityById(g.character.homeCityId).metro ? ' + estacionamento R$ 18' : ''})</label>
        <Tip className="tiny muted">Desligado: paga o bilhete mensal de transporte (R$ 198) nas contas.</Tip>
        {rod !== null && <p className="tiny muted">🚦 Rodízio de São Paulo: placa final {plateFinal(g.car?.plate)} não roda {WEEKDAYS[rod].toLowerCase()} de pico. Nesse dia você vai de metrô.</p>}
        {flex && (
          <div className="field mt"><label>Combustível no posto</label>
            <Seg options={[{ id: 'auto', label: 'Regra dos 70%' }, { id: 'gasolina', label: 'Gasolina' }, { id: 'etanol', label: 'Etanol' }]} value={gar.fuelPref} onChange={(v) => set((s) => { s.garage!.fuelPref = v; }, 'Preferência salva.')} />
          </div>
        )}
        <div className="field mt"><label>Tag de pedágio</label>
          <select className="input" value={gar.tag ?? ''} onChange={(e) => set((s) => { s.garage!.tag = e.target.value || null; }, e.target.value ? 'Tag ativada: 5% off nos pedágios e sem multa de free flow.' : 'Tag cancelada.')}>
            <option value="">Sem tag (paga na cabine)</option>
            {TOLL_TAGS.map((t) => <option key={t.id} value={t.id}>{t.name} — {brl(t.monthly, true)}/mês</option>)}
          </select>
        </div>
        <div className="field mt"><label>IPVA de {nextYear}</label>
          <Seg options={[{ id: 'parcelado', label: '3 parcelas' }, { id: 'cota-unica', label: 'Cota única (−3%)' }]} value={gar.ipvaMode} onChange={(v) => set((s) => { s.garage!.ipvaMode = v; }, 'Forma do IPVA salva.')} />
        </div>
      </Card>
      {g.car && (
        <Card title="Quanto custa ter esse carro" icon={<Car size={20} />}>
          <div className="list">
            <div className="list-item small"><span className="grow">IPVA (média mensal)</span><span>{brl(cost.ipva)}</span></div>
            <div className="list-item small"><span className="grow">Seguro</span><span>{brl(cost.seguro)}</span></div>
            <div className="list-item small"><span className="grow">Financiamento</span><span>{brl(cost.parcela)}</span></div>
            <div className="list-item small"><span className="grow">Licenciamento + tag</span><span>{brl(cost.licenca + cost.tag)}</span></div>
            <div className="list-item"><b className="grow">Fixo por mês (sem combustível e oficina)</b><b className="gold">{brl(cost.total)}</b></div>
          </div>
          {fleet > 0 && <p className="small">Veículos parados + vagas alugadas: <b className="gold">{brl(fleet)}</b>/mês.</p>}
          <Tip className="tiny dim">Desvalorização: o carro perde valor todo mês na tabela (veja em Meu carro).</Tip>
        </Card>
      )}
    </>
  );
}
