// Estádios com história + diário do torcedor na estrada (passageiro de caravana, perrengues e amizades).
import { useState } from 'react';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { cityById } from '../../data/cities';
import { clubById } from '../../data/clubs';
import { TOUR_KINDS, ensureFanTrip, takeTour, gameDayHere, stadiumFacts, stadiumsHere, tourBlock, tourPrice, tourStats, type StadiumInfo, type TourKind } from '../../engine/fanTrip';
import { fmtDate } from '../../engine/time';
import { brl } from '../../engine/util';
import { Card, Empty, Notice, SimTag, Stat } from '../components/ui';

export function FanTripScreen() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const go = useNav((s) => s.go);
  const [pax, setPax] = useState(1);
  const here = stadiumsHere(g);
  const f = ensureFanTrip(g);
  const st = tourStats(g);
  const city = cityById(g.location.cityId).name;
  const visited = Object.values(g.voyage?.stadiums ?? {}).filter((v) => v.cityId !== g.location.cityId);
  const toured = Object.entries(f.tours).sort((a, b) => b[1].last - a[1].last);
  const rides = g.bookings.filter((b) => b.option.mode === 'caravana' && !b.option.caravanId && (b.status === 'confirmada' || b.status === 'em-andamento'));
  return (
    <div className="stack">
      <Card title="Estádios com história" icon={<span>🏛️</span>} aside={<SimTag>simulado</SimTag>}>
        <div className="grid g3">
          <Stat label="Estádios" value={st.stadiums} sub={`${st.total} tours`} />
          <Stat label="Quiz do guia" value={st.trivia} sub="acertos" />
          <Stat label="Na estrada" value={st.rides} sub={`${st.friends} amizades`} />
        </div>
        <Tip className="tiny muted mt">Em dia sem jogo, conheça os estádios da cidade onde você está: visita guiada, museu do clube e tour completo. Funciona das 9h às 17h30.</Tip>
      </Card>

      {rides.length > 0 && (
        <Notice icon={<span>🚌</span>} tone="good">
          Você tem {rides.length} caravana(s) como passageiro. Na viagem rolam bateria, rifa, truco e amizades; na volta o clima depende do resultado.
        </Notice>
      )}

      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <span className="small muted">📍 {city} • pessoas:</span>
        {[1, 2, 3, 4].map((n) => <button key={n} className={`chip ${pax === n ? 'on' : ''}`} onClick={() => setPax(n)}>{n}</button>)}
      </div>

      {here.length === 0 && <Empty>Nenhum estádio em {city}. Viaje para uma cidade com clube (ou volte a um estádio do seu passaporte).</Empty>}
      {here.map((info) => <StadiumCard key={info.name} info={info} pax={pax} onTour={(k) => run((s) => takeTour(s, info.name, k, pax))} />)}

      {visited.length > 0 && (
        <Card title="Estádios do seu passaporte" icon={<span>🛂</span>}>
          <div className="list">
            {visited.slice(0, 8).map((v) => (
              <div key={v.stadium} className="list-item">
                <div className="grow"><div className="bold small">{v.stadium}</div><div className="tiny muted">{cityById(v.cityId).name} • {v.visits} jogo(s)</div></div>
                <button className="btn sm" onClick={() => go('viagens', 'planejar')}>Ir até lá</button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {toured.length > 0 && (
        <Card title="Tours feitos" icon={<span>📜</span>}>
          <div className="list">
            {toured.map(([name, t]) => (
              <div key={name} className="list-item">
                <div className="grow"><div className="bold small">{name}</div><div className="tiny muted">{t.kinds.map((k) => TOUR_KINDS[k as TourKind].emoji).join(' ')} • {t.count}x • último em {fmtDate(t.last)}</div></div>
                {t.trivia > 0 && <span className="tiny gold">🧠 {t.trivia}</span>}
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card title="Diário da estrada" icon={<span>🎒</span>} aside={<span className="tiny muted">{st.mishaps} perrengue(s)</span>}>
        {f.log.length === 0 ? <Empty>Caravanas como passageiro, perrengues de hospedagem e tours aparecem aqui.</Empty> : (
          <div className="list">
            {f.log.slice(0, 12).map((l, i) => (
              <div key={i} className="list-item"><span>{l.emoji}</span><div className="grow small">{l.text}</div><span className="tiny muted">{fmtDate(l.t)}</span></div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}





function StadiumCard({ info, pax, onTour }: { info: StadiumInfo; pax: number; onTour: (k: TourKind) => void }) {
  const g = useGame((s) => s.game)!;
  const day = gameDayHere(g, info);
  const facts = stadiumFacts(info);
  return (
    <Card title={info.name} icon={<span>🏟️</span>} aside={info.capacity ? <span className="tiny muted">{info.capacity.toLocaleString('pt-BR')} lugares</span> : undefined}>
      {info.clubIds.length > 0 && <div className="tiny muted">{info.clubIds.map((c) => clubById(c).name).join(' • ')}</div>}
      {facts.map((t, i) => <p key={i} className="tiny muted" style={{ margin: '4px 0' }}>{t}</p>)}
      {day && <Notice tone="warn">Hoje tem jogo aqui: tour fechado.</Notice>}
      <div className="stack" style={{ gap: 8, marginTop: 8 }}>
        {(Object.keys(TOUR_KINDS) as TourKind[]).map((k) => {
          const block = tourBlock(g, info, k);
          const m = TOUR_KINDS[k];
          return (
            <div key={k} className="list-item">
              <span style={{ fontSize: 22 }}>{m.emoji}</span>
              <div className="grow"><div className="bold small">{m.label} • {m.minutes} min</div><div className="tiny muted">{block ?? m.desc}</div></div>
              <button className="btn sm primary" disabled={!!block} onClick={() => onTour(k)}>{brl(tourPrice(info, k, pax, g))}</button>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
