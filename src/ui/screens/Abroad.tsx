import { venueOf } from '../../engine/world';
import { Tip } from '../tips';
import { ArrowDownRight, ArrowUpRight, BadgeCheck, Globe2, IdCard, Plane } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { cityById } from '../../data/cities';
import { FOREIGN_CLUBS, clubById } from '../../data/clubs';
import { COUNTRIES, PASSPORT_DAYS, PASSPORT_FEE, US_VISA_DAYS, US_VISA_FEE_USD, countryOf } from '../../data/international';
import { VENUES } from '../../data/world';
import { CONTINENTAL } from '../../data/competitions';
import { docCheck, ensureDocs, fmtLocal, fxRate, fxTrend, requestPassport, requestRg, requestUsVisa, rgValidAt, usVisaValidAt } from '../../engine/abroad';
import { clubFixtures, compLabel } from '../../engine/league';
import { salesOpen } from '../../engine/actions';
import { fmtDate, fmtWeekdayDate, fmtTime } from '../../engine/time';
import { brl } from '../../engine/util';
import { Card, Crest, Empty, Notice, SimTag, Stat } from '../components/ui';

/** Aviso de documentos e fronteira na hora de planejar uma viagem. */
export function IntlNotice({ from, to, when }: { from: string; to: string; when: number }) {
  const g = useGame((s) => s.game)!;
  const nav = useNav();
  const a = cityById(from);
  const b = cityById(to);
  if (a.country === b.country) return null;
  const c = countryOf(b.country === 'Brasil' ? a.country : b.country);
  const dc = docCheck(g, when, c.name);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <Notice tone={dc.ok ? 'good' : 'bad'} icon={<IdCard size={16} />}>
        <b>Viagem internacional {c.flag}</b> — {dc.ok ? `${dc.doc} vale para entrar. ` : ''}{!dc.ok && dc.msg}{' '}
        {!dc.ok && <button className="btn sm" onClick={() => nav.go('viagens', 'exterior')}>Resolver documentos</button>}
      </Notice>
      <div className="tiny muted">
        Imigração e aduana somam tempo na chegada (voo ~40 min; ônibus e carro ~1h30 na fronteira). Moeda: {c.currencyName} ({c.currency}). Compras no exterior pagam IOF de 3,5% no cartão.{c.passportOnly ? ` ${c.tip}` : ''}
        {(a.altitude ?? b.altitude ?? 0) >= 2500 || (b.altitude ?? 0) >= 2500 ? ` Destino alto: ${(b.altitude ?? 0).toLocaleString('pt-BR')} m — chegue um dia antes para aclimatar.` : ''}
      </div>
    </div>
  );
}

export function Abroad() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const nav = useNav();
  const d = ensureDocs(g);
  const my = g.character.clubId;
  const home = cityById(g.character.homeCityId);
  const rgOk = rgValidAt(d, g.now);
  const visited = new Set(g.fan.countries ?? []);
  const foreign = Object.values(COUNTRIES).filter((c) => c.name !== home.country);
  const games = clubFixtures(g.league, my).filter((f) => !f.played && f.kickoff > g.now && cityById(venueOf(f).cityId).country !== home.country).slice(0, 6);

  return (
    <div className="stack">
      <Card title="Documentos" icon={<IdCard size={20} />} aside={<SimTag>regras reais • prazos simulados</SimTag>}>
        <div className="grid g2">
          <div className="list-item" style={{ display: 'block' }}>
            <div className="bold">🪪 RG / Carteira de Identidade Nacional</div>
            <div className="small muted">Emitido em {fmtDate(d.rgIssued)}</div>
            <div className="small" style={{ margin: '4px 0' }}>{rgOk ? '✅ Vale para viajar pela América do Sul (menos de 10 anos).' : '❌ Mais de 10 anos: não vale para sair do Brasil.'}</div>
            {d.rgReadyAt && <div className="small gold">RG novo pronto em {fmtDate(d.rgReadyAt)}</div>}
            <button className="btn sm" disabled={!!d.rgReadyAt} onClick={() => run((s) => requestRg(s))}>Pedir RG novo (grátis, ~7 dias)</button>
          </div>
          <div className="list-item" style={{ display: 'block' }}>
            <div className="bold">🛂 Passaporte</div>
            {d.passport ? <div className="small muted">Nº {d.passport.number} • vale até {fmtDate(d.passport.expires)}</div> : <div className="small muted">Você ainda não tem passaporte.</div>}
            <div className="small" style={{ margin: '4px 0' }}>{d.passport && d.passport.expires > g.now ? '✅ Vale em qualquer país do mundo que aceite o documento.' : 'Obrigatório fora da América do Sul; aqui, o RG novo já resolve.'}</div>
            {d.passportReadyAt && <div className="small gold">Passaporte pronto em {fmtDate(d.passportReadyAt)}</div>}
            <button className="btn sm" disabled={!!d.passportReadyAt || !!(d.passport && d.passport.expires - g.now > 365 * 86400_000)} onClick={() => run((s) => requestPassport(s))}>Tirar passaporte ({brl(PASSPORT_FEE, true)}, ~{PASSPORT_DAYS} dias)</button>
          </div>
          <div className="list-item" style={{ display: 'block' }}>
            <div className="bold">🇺🇸 Visto americano (B1/B2)</div>
            {d.usVisa ? <div className="small muted">Vale até {fmtDate(d.usVisa.expires)}</div> : <div className="small muted">Você não tem visto americano.</div>}
            <div className="small" style={{ margin: '4px 0' }}>{usVisaValidAt(d, g.now) ? '✅ Pode entrar nos EUA (Mundial de Clubes).' : 'Exigido para brasileiros nos EUA. Precisa de passaporte; o consulado pode negar.'}</div>
            {d.usVisaReadyAt && <div className="small gold">Visto sai em {fmtDate(d.usVisaReadyAt)}</div>}
            <button className="btn sm" disabled={!!d.usVisaReadyAt || !!(d.usVisa && d.usVisa.expires - g.now > 365 * 86400_000)} onClick={() => run((s) => requestUsVisa(s))}>Pedir visto (US$ {US_VISA_FEE_USD}, ~{US_VISA_DAYS} dias)</button>
          </div>
        </div>
        <Tip className="tiny dim">Dica: peça os documentos com antecedência. A venda de ingressos abre 20 dias antes do jogo e a Libertadores não espera ninguém.</Tip>
      </Card>

      <Card title="Jogos no exterior" icon={<Plane size={20} />} aside={games.length ? `${games.length} próximos` : undefined}>
        {games.length === 0 && <Empty>Nenhum jogo do seu time fora do país nos próximos meses. Quando o time estiver na Libertadores, na Sul-Americana ou num torneio da FIFA, eles aparecem aqui.</Empty>}
        <div className="list">
          {games.map((f) => {
            const city = cityById(venueOf(f).cityId);
            const c = countryOf(city.country);
            const dc = docCheck(g, f.kickoff - 86400_000, c.name);
            const ticket = g.tickets.find((t) => t.fixtureId === f.id && t.status === 'valido');
            return (
              <div key={f.id} className="list-item">
                <Crest clubId={f.home} size={26} />
                <div className="grow">
                  <div className="small bold">{clubById(f.home).short} x {clubById(f.away).short} • {city.name} {c.flag}</div>
                  <div className="tiny muted">{compLabel(f)} • {fmtWeekdayDate(f.kickoff)} {fmtTime(f.kickoff)} • {venueOf(f).stadium}{city.altitude ? ` • ⛰️ ${city.altitude.toLocaleString('pt-BR')} m` : ''}</div>
                  <div className="tiny" style={{ color: dc.ok ? 'var(--good)' : 'var(--bad)' }}>{dc.ok ? `✓ ${dc.doc} válido` : '✕ documento não vale'}{ticket ? ' • 🎟️ ingresso comprado' : salesOpen(g, f) ? ' • vendas abertas' : ''}</div>
                </div>
                <button className="btn sm primary" onClick={() => nav.go('viagens', 'planejar', { fixture: f.id })}>Viajar</button>
              </div>
            );
          })}
        </div>
      </Card>

      <Card title="Câmbio" icon={<Globe2 size={20} />} aside={<SimTag>cotações simuladas</SimTag>}>
        <div className="table-wrap">
          <table className="t">
            <thead><tr><th>País</th><th>Moeda</th><th className="num">R$ 100 =</th><th className="num">7 dias</th><th className="hide-sm">Custo de vida</th></tr></thead>
            <tbody>
              {foreign.map((c) => {
                const rate = fxRate(c.currency, g.now);
                const tr = fxTrend(c.currency, g.now);
                return (
                  <tr key={c.name}>
                    <td>{c.flag} {c.name} {visited.has(c.name) && <BadgeCheck size={13} color="var(--good)" />}</td>
                    <td className="muted">{c.currencyName}</td>
                    <td className="num bold">{fmtLocal(rate * 100, c.currency)}</td>
                    <td className="num" style={{ color: tr >= 0 ? 'var(--good)' : 'var(--bad)' }}>{tr >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}{Math.abs(tr * 100).toFixed(1).replace('.', ',')}%</td>
                    <td className="hide-sm">{c.costLevel > 1.1 ? 'mais caro' : c.costLevel < 0.85 ? 'mais barato' : 'parecido'} que aqui</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Tip className="tiny dim">Seta verde: o real valeu mais nos últimos 7 dias (bom para comprar). Cartão no exterior paga IOF de 3,5%; refeições e ingressos aparecem em moeda local no extrato.</Tip>
      </Card>

      <Card title="Seu mapa-múndi" icon={<Globe2 size={20} />}>
        <div className="grid g3">
          <Stat label="Países visitados" value={visited.size} sub={`de ${foreign.length} no jogo`} tone="gold" />
          <Stat label="Viagens internacionais" value={g.counters['viagens-intl'] ?? 0} />
          <Stat label="Estádios no exterior" value={g.fan.stadiums.filter((st) => foreignStadiums.has(st)).length} />
        </div>
        <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
          {foreign.map((c) => <span key={c.name} className="chip" style={{ opacity: visited.has(c.name) ? 1 : 0.4 }}>{c.flag} {c.name}</span>)}
        </div>
        <Tip className="tiny dim">{CONTINENTAL.libertadores.emoji} Libertadores e {CONTINENTAL.sulamericana.emoji} Sul-Americana em Meu Time › Libertadores; 🌍 Intercontinental (Catar) e 🌐 Mundial de Clubes (EUA) em Meu Time › Mundial.</Tip>
      </Card>
    </div>
  );
}

const foreignStadiums = new Set([...FOREIGN_CLUBS.map((c) => c.stadium), ...Object.values(VENUES).map((v) => v.stadium)]);
