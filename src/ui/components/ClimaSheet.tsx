import { useGame } from '../../store/gameStore';
import { Tip } from '../tips';
import { cityById } from '../../data/cities';
import { daySummary, forecastWeek, gearNeeded, gearTip, seasonOf, weatherOf } from '../../engine/climate';
import { GEAR_NAME, GEAR_PRICE, buyGear, gearWorn, setOutfit, type Outfit } from '../../engine/climateLife';
import { WEEKDAYS_SHORT, weekday } from '../../engine/time';
import { brl } from '../../engine/util';
import { Modal, Notice, Seg } from './ui';

const OUTFITS: { id: Outfit; label: string }[] = [
  { id: 'auto', label: '🤖 Automático' }, { id: 'leve', label: '👕 Leve' }, { id: 'casaco', label: '🧥 Casaco' }, { id: 'capa', label: '☔ Capa' },
];

export function ClimaSheet({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const city = g.location.cityId;
  const w = weatherOf(city, g.now);
  const sum = daySummary(city, g.now);
  const season = seasonOf(city, g.now);
  const week = forecastWeek(city, g.now, 7);
  const owned = g.climate?.owned ?? { casaco: false, capa: false };
  const outfit = g.climate?.outfit ?? 'auto';
  const worn = gearWorn(g);
  const need = gearNeeded(city, g.now);
  const exposed = need.filter((x) => !worn[x]);
  return (
    <Modal title="Clima e estação" onClose={onClose}>
      <div className="clima-now">
        <span className="clima-ico">{w.icon}</span>
        <div className="grow">
          <div className="clima-temp">{w.temp}° <span className="small muted">sensação {w.feels}°</span></div>
          <div className="small">{cityById(city).name} • {w.text}</div>
          <div className="tiny muted">{season.emoji} {season.label} • hoje {sum.min}° a {sum.max}°{sum.rainy ? ` • chuva das ${sum.rainStart}h às ${sum.rainEnd}h` : ''}</div>
        </div>
      </div>
      <div className="small mt">{gearTip(city, g.now)}</div>
      {exposed.length > 0 && <Notice tone="warn">Sem {exposed.map((x) => GEAR_NAME[x].toLowerCase()).join(' e ')} hoje: risco de pegar resfriado.</Notice>}

      <div className="bold mt">Previsão (7 dias)</div>
      <div className="clima-week">
        {week.map((d) => (
          <div key={d.day} className={`clima-day ${d.rainPct >= 60 ? 'wet' : ''}`}>
            <b>{d.daysAhead === 0 ? 'Hoje' : WEEKDAYS_SHORT[weekday(d.day)]}</b>
            <span className="clima-dico">{d.icon}</span>
            <span className="tiny">{d.max}°<em>/{d.min}°</em></span>
            <span className="tiny muted">{d.rainPct}%</span>
          </div>
        ))}
      </div>
      <Tip as="div" className="tiny muted">Quanto mais longe, menos certa a previsão. % = chance de chuva.</Tip>

      <div className="bold mt">Roupa</div>
      <Seg options={OUTFITS} value={outfit} onChange={(o) => run((s) => { setOutfit(s, o); return { ok: true, msg: '' }; })} />
      <Tip as="div" className="tiny muted">Automático usa o que você tem para o clima do dia. Casaco protege do frio; capa, da chuva.</Tip>
      <div className="clima-gear">
        {(['casaco', 'capa'] as const).map((k) => (
          <div key={k} className="clima-gear-row">
            <span>{k === 'casaco' ? '🧥' : '☔'} {GEAR_NAME[k]}</span>
            {owned[k] ? <em className="good small">Você tem</em> : <button className="btn small" onClick={() => run((s) => buyGear(s, k))}>Comprar {brl(GEAR_PRICE[k])}</button>}
          </div>
        ))}
      </div>
    </Modal>
  );
}
