import { useMemo, useState } from 'react';
import { Tip } from '../tips';
import { KeyRound } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { CITIES, cityById, roadKm } from '../../data/cities';
import { DEDUCTIBLE, EXTRA_DRIVER_DAY, FULL_PROTECTION_DAY, RENTAL_COMPANIES, RENTAL_GROUPS, RENTAL_MIN_AGE, rentalCompanyById } from '../../data/rentals';
import { DAY, HOUR, MIN, dayKey, fmtDuration, fmtTime, fmtWeekdayDate, startOfDay } from '../../engine/time';
import { brl } from '../../engine/util';
import { cardAvailable, type PayMethod } from '../../engine/finance';
import { bookRental, cancelRental, depositSource, placeKey, placeLabel, rentalPlaces, rentalPrice, searchRentals, type RentalQuote } from '../../engine/rental';
import type { CarRental as Rental, RentalPlace } from '../../engine/types';
import { BrandMark, Card, Empty, Modal, Notice, PayPicker, SimTag } from '../components/ui';

export interface RentPrefill {
  cityId: string;
  place?: string;
  pickupAt?: number;
  returnCityId?: string;
  returnPlace?: string;
  returnAt?: number;
}

export const GROUP_EMOJI: Record<string, string> = { economico: '🚗', compacto: '🚙', seda: '🚘', suv: '🛻', minivan: '🚐' };

const STATUS: Record<Rental['status'], [string, string]> = {
  reservada: ['Reservado', 'good'], ativa: ['Com você', 'warn'], devolvida: ['Devolvido', ''], cancelada: ['Cancelado', 'bad'], 'nao-retirada': ['Não retirado', 'bad'],
};

/** Horários de meia em meia hora (valor em minutos do dia). */
const SLOTS = Array.from({ length: 48 }, (_, i) => i * 30);
const slotLabel = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}h${String(m % 60).padStart(2, '0')}`;
const toSlot = (t: number) => Math.min(47 * 30, Math.ceil(((t % DAY) / MIN) / 30) * 30);

export function RentalBadge({ companyId, size = 30 }: { companyId: string; size?: number }) {
  const co = rentalCompanyById(companyId);
  const badge = <span className="carrier" style={{ width: size, height: size, background: co.color }}>{co.short}</span>;
  return <BrandMark kind="car" id={co.id} name={co.name} height={size} className="carrier-logo" fallback={badge} />;
}

function PlacePicker({ cityId, value, onChange, label }: { cityId: string; value: string; onChange: (k: string) => void; label: string }) {
  const places = rentalPlaces(cityId);
  return (
    <div className="field">
      <label>{label}</label>
      {places.length === 0 ? <div className="tiny warn">Nenhuma locadora atende em {cityById(cityId).name}.</div> : (
        <div className="place-chips">
          {places.map((p) => (
            <button key={placeKey(p)} className={`chip ${value === placeKey(p) ? 'on' : ''}`} onClick={() => onChange(placeKey(p))}>{placeLabel(p)}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function When({ label, date, slot, min, onDate, onSlot }: { label: string; date: string; slot: number; min: string; onDate: (d: string) => void; onSlot: (m: number) => void }) {
  const ts = Date.parse(date + 'T00:00:00Z');
  return (
    <div className="date-row two">
      <label className="date-tile">
        <span className="tiny muted upper">{label}</span>
        <b>{fmtWeekdayDate(ts)}</b>
        <input type="date" value={date} min={min} onChange={(e) => e.target.value && onDate(e.target.value)} />
      </label>
      <label className="date-tile">
        <span className="tiny muted upper">Horário</span>
        <b>{slotLabel(slot)}</b>
        <select value={slot} onChange={(e) => onSlot(Number(e.target.value))} aria-label={`Horário de ${label.toLowerCase()}`}>
          {SLOTS.map((m) => <option key={m} value={m}>{slotLabel(m)}</option>)}
        </select>
      </label>
    </div>
  );
}

export function CarRental({ prefill }: { prefill?: RentPrefill }) {
  const g = useGame((s) => s.game)!;
  const [pCity, setPCity] = useState(prefill?.cityId ?? g.location.cityId);
  const [pPlace, setPPlace] = useState(prefill?.place ?? '');
  const startPick = prefill?.pickupAt ?? startOfDay(g.now) + 2 * DAY + 9 * HOUR;
  const startBack = prefill?.returnAt ?? startPick + 2 * DAY;
  const [pDate, setPDate] = useState(dayKey(startPick));
  const [pSlot, setPSlot] = useState(toSlot(startPick));
  const [same, setSame] = useState(!prefill?.returnCityId || prefill.returnCityId === prefill.cityId);
  const [rCity, setRCity] = useState(prefill?.returnCityId ?? pCity);
  const [rPlace, setRPlace] = useState(prefill?.returnPlace ?? '');
  const [rDate, setRDate] = useState(dayKey(startBack));
  const [rSlot, setRSlot] = useState(toSlot(startBack));
  const [company, setCompany] = useState('todas');
  const [pick, setPick] = useState<RentalQuote | null>(null);

  const pPlaces = rentalPlaces(pCity);
  const pickup = pPlaces.find((p) => placeKey(p) === pPlace) ?? pPlaces[0];
  const rPlaces = rentalPlaces(same ? pCity : rCity);
  const dropoff = same ? pickup : rPlaces.find((p) => placeKey(p) === rPlace) ?? rPlaces.find((p) => p.kind === 'loja') ?? rPlaces[0];
  const pickupAt = Date.parse(pDate + 'T00:00:00Z') + pSlot * MIN;
  const returnAt = Date.parse(rDate + 'T00:00:00Z') + rSlot * MIN;
  const day = dayKey(g.now);

  const quotes = useMemo(
    () => (pickup && dropoff ? searchRentals(pickup, dropoff, pickupAt, returnAt, g.now) : []),
    [pickup && placeKey(pickup), dropoff && placeKey(dropoff), pickupAt, returnAt, day], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const shown = quotes.filter((q) => company === 'todas' || q.companyId === company);
  const cheapest = shown.filter((q) => q.available).sort((a, b) => a.daily - b.daily)[0];
  const days = quotes[0]?.days ?? 0;
  const oneWayKm = pickup && dropoff && pickup.cityId !== dropoff.cityId ? roadKm(pickup.cityId, dropoff.cityId) : 0;

  const mine = (g.rentals ?? []).filter((r) => r.status === 'reservada' || r.status === 'ativa' || (r.returnedAt ?? r.returnAt) > g.now - 3 * DAY).sort((a, b) => a.pickupAt - b.pickupAt);

  return (
    <div className="stack">
      {mine.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <div className="upper tiny muted">Meus aluguéis</div>
          {mine.map((r) => <RentalCard key={r.id} r={r} />)}
        </div>
      )}

      <div className="search-hero">
        <div className="row between" style={{ gap: 8 }}>
          <b className="small"><KeyRound size={14} /> Alugar um carro</b>
          <SimTag>locadoras reais • preços simulados</SimTag>
        </div>
        <div className="field">
          <label>Cidade de retirada</label>
          <select className="input" value={pCity} onChange={(e) => { setPCity(e.target.value); setPPlace(''); if (same) setRCity(e.target.value); }}>
            {CITIES.map((c) => <option key={c.id} value={c.id}>{c.name} – {c.state}</option>)}
          </select>
        </div>
        <PlacePicker cityId={pCity} value={pickup ? placeKey(pickup) : ''} onChange={setPPlace} label="Local de retirada" />
        <When label="Retirada" date={pDate} slot={pSlot} min={day} onDate={(d) => { setPDate(d); if (d > rDate) setRDate(dayKey(Date.parse(d + 'T00:00:00Z') + DAY)); }} onSlot={setPSlot} />
        <label className="row small" style={{ gap: 8, cursor: 'pointer' }}>
          <input type="checkbox" checked={same} onChange={(e) => { setSame(e.target.checked); setRCity(pCity); setRPlace(''); }} />
          Devolver no mesmo local
        </label>
        {!same && (
          <>
            <div className="field">
              <label>Cidade de devolução</label>
              <select className="input" value={rCity} onChange={(e) => { setRCity(e.target.value); setRPlace(''); }}>
                {CITIES.map((c) => <option key={c.id} value={c.id}>{c.name} – {c.state}</option>)}
              </select>
            </div>
            <PlacePicker cityId={rCity} value={dropoff ? placeKey(dropoff) : ''} onChange={setRPlace} label="Local de devolução" />
          </>
        )}
        <When label="Devolução" date={rDate} slot={rSlot} min={pDate} onDate={setRDate} onSlot={setRSlot} />
      </div>

      {returnAt <= pickupAt && <Notice tone="warn">A devolução precisa ser depois da retirada.</Notice>}
      {pickupAt <= g.now && <Notice tone="warn">Esse horário de retirada já passou.</Notice>}
      {returnAt > pickupAt && (
        <div className="reco">
          <span className="reco-ico">🔑</span>
          <div className="grow">
            <div className="small bold">{days} diária{days > 1 ? 's' : ''} • {fmtDuration((returnAt - pickupAt) / MIN)} com o carro</div>
            <Tip as="div" className="tiny muted">
              Diária = 24h com 1h de tolerância. Km livre. Retire com tanque cheio: o combustível e o pedágio de cada viagem são pagos quando você marca a viagem de carro.
              {oneWayKm > 0 && ` Devolução em ${cityById(dropoff!.cityId).name} (${oneWayKm} km): a locadora cobra taxa de retorno.`}
            </Tip>
          </div>
        </div>
      )}

      <div className="filter-row">
        <button className={`chip ${company === 'todas' ? 'on' : ''}`} onClick={() => setCompany('todas')}>Todas</button>
        {RENTAL_COMPANIES.map((c) => (
          <button key={c.id} className={`chip ${company === c.id ? 'on' : ''}`} onClick={() => setCompany(company === c.id ? 'todas' : c.id)}>
            <i className="dot" style={{ background: c.color }} />{c.name}
          </button>
        ))}
      </div>

      {pickup && quotes.length === 0 && returnAt > pickupAt && <Card><Empty>Nenhuma locadora faz essa retirada/devolução. Tente devolver na mesma cidade ou em outra loja.</Empty></Card>}
      <div className="rent-grid">
        {RENTAL_GROUPS.map((grp) => {
          const list = shown.filter((q) => q.groupId === grp.id).sort((a, b) => a.daily - b.daily);
          if (!list.length) return null;
          return (
            <div key={grp.id} className="rent-card">
              <div className="rent-head">
                <span className="rent-emoji">{GROUP_EMOJI[grp.id]}</span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <b>{grp.name}</b>
                  <div className="tiny muted ellipsis">{grp.car}</div>
                  <div className="tiny muted">👤 {grp.seats} • 🧳 {grp.bags} • {grp.auto ? 'automático' : 'manual'} • {grp.kmPerL} km/L</div>
                </div>
              </div>
              {list.map((q) => {
                const total = pickup ? rentalPrice(q, pickup, { protection: 'basica', extraDriver: false }).total : 0;
                return (
                  <button key={q.companyId} className={`rent-row ${q.available ? '' : 'off'}`} disabled={!q.available || pickupAt <= g.now} onClick={() => setPick(q)}>
                    <RentalBadge companyId={q.companyId} size={26} />
                    <span className="grow small bold ellipsis">{q.company}</span>
                    {cheapest && q === cheapest && <span className="chip tiny good">Mais barato</span>}
                    <span className="right">
                      {q.available ? <><b className="gold">{brl(q.daily)}</b><span className="tiny muted">/dia</span><div className="tiny muted">{brl(total)} no total</div></> : <span className="tiny bad">esgotado</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      <Tip className="tiny dim">Exigências das locadoras: {RENTAL_MIN_AGE} anos, CNH há 2 anos e caução (bloqueio no cartão de crédito; sem cartão, a caução sai do saldo e volta na devolução). Atrasar a devolução mais de 1h cobra horas extras.</Tip>
      {pick && pickup && dropoff && <RentModal q={pick} pickup={pickup} dropoff={dropoff} pickupAt={pickupAt} returnAt={returnAt} onClose={() => setPick(null)} />}
    </div>
  );
}

function RentModal({ q, pickup, dropoff, pickupAt, returnAt, onClose }: { q: RentalQuote; pickup: RentalPlace; dropoff: RentalPlace; pickupAt: number; returnAt: number; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [protection, setProtection] = useState<'basica' | 'completa'>('completa');
  const [extraDriver, setExtraDriver] = useState(false);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const price = rentalPrice(q, pickup, { protection, extraDriver });
  const dep = depositSource(g, q.deposit, price.total, pay);
  return (
    <Modal title="Reservar carro" onClose={onClose}>
      <div className="stack">
        <div className="rent-head" style={{ ['--c' as string]: rentalCompanyById(q.companyId).color }}>
          <RentalBadge companyId={q.companyId} size={38} />
          <div className="grow" style={{ minWidth: 0 }}>
            <b>{q.company} • {q.group}</b>
            <div className="tiny muted ellipsis">{GROUP_EMOJI[q.groupId]} {q.car}</div>
          </div>
        </div>
        <div className="pass-fields" style={{ padding: 0 }}>
          <div><span className="tiny muted upper">Retirada</span><b className="small">{fmtWeekdayDate(pickupAt)} {fmtTime(pickupAt)}</b><span className="tiny muted ellipsis">{pickup.name}</span></div>
          <div><span className="tiny muted upper">Devolução</span><b className="small">{fmtWeekdayDate(returnAt)} {fmtTime(returnAt)}</b><span className="tiny muted ellipsis">{dropoff.name}</span></div>
          <div><span className="tiny muted upper">Diárias</span><b className="small">{q.days} x {brl(q.daily)}</b></div>
        </div>
        <div className="opt-cards">
          <button className={`opt-card ${protection === 'basica' ? 'on' : ''}`} onClick={() => setProtection('basica')}><b>Proteção básica</b><span className="tiny muted">Inclusa. Franquia de {brl(DEDUCTIBLE.basica)} se bater o carro.</span></button>
          <button className={`opt-card ${protection === 'completa' ? 'on' : ''}`} onClick={() => setProtection('completa')}><b>Proteção completa</b><span className="tiny muted">+{brl(FULL_PROTECTION_DAY)}/dia. Sem franquia, vidros e pneus cobertos.</span></button>
        </div>
        <label className="row small" style={{ gap: 8, cursor: 'pointer' }}>
          <input type="checkbox" checked={extraDriver} onChange={(e) => setExtraDriver(e.target.checked)} />
          Condutor adicional (+{brl(EXTRA_DRIVER_DAY)}/dia): reveza o volante e você chega menos cansado
        </label>
        {ageNotice(g)}
      </div>
      <div className="price-box">
        <div className="row between small"><span className="muted">Diárias</span><span>{brl(price.base)}</span></div>
        {price.protection > 0 && <div className="row between small"><span className="muted">Proteção completa</span><span>{brl(price.protection)}</span></div>}
        {price.driver > 0 && <div className="row between small"><span className="muted">Condutor adicional</span><span>{brl(price.driver)}</span></div>}
        {price.airportFee > 0 && <div className="row between small"><span className="muted">Taxa de serviço (aeroporto, 12%)</span><span>{brl(price.airportFee)}</span></div>}
        {price.oneWayFee > 0 && <div className="row between small"><span className="muted">Taxa de retorno ({cityById(dropoff.cityId).name})</span><span>{brl(price.oneWayFee)}</span></div>}
        <div className="row between small"><span className="muted">Caução {dep === 'cartao' ? '(bloqueio no cartão)' : '(sai do saldo, volta no fim)'}</span><span>{brl(q.deposit)}</span></div>
        {!dep && <div className="tiny bad">Sem limite ({brl(cardAvailable(g))}) nem saldo para a caução.</div>}
        <PayPicker value={pay} onChange={setPay} amount={price.total} />
      </div>
      <div className="buy-bar">
        <div><span className="tiny muted">Total do aluguel</span><b className="gold">{brl(price.total)}</b></div>
        <button className="btn primary" onClick={() => { if (run((s) => bookRental(s, q, { pickup, dropoff, pickupAt, returnAt, protection, extraDriver, pay }))) onClose(); }}>Reservar carro</button>
      </div>
    </Modal>
  );
}

function ageNotice(g: { character: { birth: number }; now: number }) {
  const age = Math.floor((g.now - g.character.birth) / (365.25 * DAY));
  return age < RENTAL_MIN_AGE ? <Notice tone="bad">Você tem {age} anos: as locadoras só alugam a partir dos {RENTAL_MIN_AGE}.</Notice> : null;
}

export function RentalCard({ r }: { r: Rental }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [label, tone] = STATUS[r.status];
  const trips = g.bookings.filter((b) => b.option.rentalId === r.id && b.status !== 'cancelada');
  const extra = r.extraCharges.reduce((a, c) => a + c.amount, 0);
  const left = r.status === 'ativa' ? r.returnAt - g.now : 0;
  return (
    <div className="pass big" style={{ ['--c' as string]: rentalCompanyById(r.companyId).color }}>
      <div className="pass-head">
        <RentalBadge companyId={r.companyId} size={28} />
        <div className="grow" style={{ minWidth: 0 }}>
          <b className="ellipsis" style={{ display: 'block' }}>{r.company} • {r.group}</b>
          <span className="tiny" style={{ opacity: 0.8 }}>{GROUP_EMOJI[r.groupId]} {r.carName}</span>
        </div>
        <span className={`chip tiny ${tone}`}>{label}</span>
      </div>
      <div className="pass-fields">
        <div><span className="tiny muted upper">Retirada</span><b className="small">{fmtWeekdayDate(r.pickupAt)} {fmtTime(r.pickupAt)}</b><span className="tiny muted ellipsis">{r.pickup.name}</span></div>
        <div><span className="tiny muted upper">Devolução</span><b className="small">{fmtWeekdayDate(r.returnAt)} {fmtTime(r.returnAt)}</b><span className="tiny muted ellipsis">{r.dropoff.name}</span></div>
        <div><span className="tiny muted upper">Proteção</span><b className="small">{r.protection === 'completa' ? 'Completa' : 'Básica'}</b></div>
        <div><span className="tiny muted upper">Rodados</span><b className="small">{r.kmDriven.toLocaleString('pt-BR')} km</b></div>
      </div>
      {trips.length > 0 && <div className="tiny muted" style={{ padding: '0 14px' }}>🛣️ {trips.map((b) => `${cityById(b.option.fromCity).name} → ${cityById(b.option.toCity).name} (${fmtWeekdayDate(b.option.depart)} ${fmtTime(b.option.depart)})`).join(' • ')}</div>}
      {r.status === 'reservada' && trips.length === 0 && <Tip as="div" className="tiny muted" style={{ padding: '0 14px' }}>Para pegar a estrada com ele, marque a viagem em Passagens › Carro.</Tip>}
      {left > 0 && left < 6 * HOUR && <div className="tiny warn" style={{ padding: '2px 14px' }}>⏱ Devolva em {fmtDuration(left / MIN)} em {r.dropoff.name}</div>}
      {r.extraCharges.map((c, i) => <div key={i} className="tiny warn" style={{ padding: '2px 14px' }}>⚠ {c.desc}: {brl(c.amount)}</div>)}
      <div className="pass-actions">
        <span className="gold bold">{brl(r.total + extra)}</span>
        <span className="tiny muted">caução {brl(r.deposit)} {r.depositFrom === 'cartao' ? 'no cartão' : 'no saldo'}</span>
        <span className="grow" />
        {r.status === 'reservada' && <button className="btn sm" onClick={() => run((s) => cancelRental(s, r.id))}>Cancelar</button>}
      </div>
    </div>
  );
}
