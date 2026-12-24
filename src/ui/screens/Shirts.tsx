import { useMemo, useState } from 'react';
import { Tip } from '../tips';
import { Shirt } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { Card, Empty, Modal, PayPicker, Seg, Stat } from '../components/ui';
import { ShirtArt } from '../components/ShirtArt';
import { PRINT_FEE, checkPrint, KIND_LABEL, NATIONAL_TEAMS, RARITY_LABEL, SIZES, canSign, conditionLabel, rarityOf, retroCondition, shirtPrice, shirtTeam, shirtTeams, signerOf, type ShirtKind, type ShirtSize } from '../../data/shirts';
import { buyShirt, shirtTotal, mySize, nowYear, shirtCheck, shirtCost, shirtSummary, shirtWorth, shirtsOf, wearShirt, ownsShirt } from '../../engine/shirts';
import { clubById } from '../../data/clubs';
import { shortName } from '../../engine/people';
import { brl } from '../../engine/util';
import { fmtDate } from '../../engine/time';
import { toggleDisplay } from '../../engine/actions';
import type { PayMethod } from '../../engine/finance';
import '../shirts.css';

const KINDS: ShirtKind[] = ['titular', 'reserva', 'retro', 'autografada'];

/** Aba Camisaria: escolhe time, tipo e temporada; compra com tamanho. */
export function ShirtShop() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const mine = g.character.clubId;
  const [team, setTeam] = useState(mine);
  const [kind, setKind] = useState<ShirtKind>('titular');
  const [decade, setDecade] = useState(1990);
  const [pick, setPick] = useState<{ season: number } | null>(null);
  const [custom, setCustom] = useState<{ season: number } | null>(null);
  const [size, setSize] = useState<ShirtSize>(mySize(g));
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const y = nowYear(g);
  const teams = useMemo(() => shirtTeams(), []);
  const clubs = teams.filter((t) => !t.national);
  const t = shirtTeam(team);
  const sum = shirtSummary(g);
  const years = Array.from({ length: 10 }, (_, i) => decade + i).filter((a) => a >= 1950 && a < y - 2).reverse();
  const decades = Array.from({ length: Math.floor((y - 3 - 1950) / 10) + 1 }, (_, i) => 1950 + i * 10).reverse();
  const open = pick ? pick.season : null;
  const info = open != null ? { season: open, price: shirtCost(g, team, open, kind), list: shirtPrice(team, open, kind, y), rarity: rarityOf(team, open, kind), err: shirtCheck(g, team, open, kind) } : null;

  const row = (season: number) => {
    const r = rarityOf(team, season, kind);
    const owned = ownsShirt(g, team, season, kind);
    return (
      <div key={season} className="list-item">
        <ShirtArt shirt={{ teamId: team, kind, rarity: r, season }} size={44} />
        <div className="grow"><div className="small bold">{kind === 'retro' ? `Camisa retrô ${season}` : `${KIND_LABEL[kind]} ${season}`}</div>
          <div className="tiny muted">{kind === 'retro' ? conditionLabel(retroCondition(team, season)) : kind === 'autografada' ? `Autógrafo de ${signerOf(team, season)}` : 'Nova com etiqueta'} {r !== 'comum' && <span className={`chip tiny rarity-${r}`}>{RARITY_LABEL[r]}</span>}</div></div>
        <div className="right"><b className="gold small">{brl(shirtCost(g, team, season, kind))}</b><br />
          <button className="btn sm primary" disabled={owned && kind !== 'titular' && kind !== 'reserva'} onClick={() => { setSize(mySize(g)); setPick({ season }); }}>{owned && kind !== 'titular' && kind !== 'reserva' ? 'Já tenho' : 'Comprar'}</button></div>
      </div>
    );
  };

  return (
    <div className="stack">
      <div className="grid g4">
        <Stat label="Camisas" value={sum.total} />
        <Stat label="Raras" value={sum.rare} />
        <Stat label="Autografadas" value={sum.signed} />
        <Stat label="Valor da coleção" value={brl(sum.worth)} tone="gold" />
      </div>
      <Card title="Camisaria" icon={<Shirt size={20} />} aside={`Seu tamanho: ${mySize(g)}`}>
        <select className="shirt-team-select" value={team} onChange={(e) => { setTeam(e.target.value); if (kind === 'autografada' && !canSign(e.target.value)) setKind('titular'); }}>
          <optgroup label="Meu clube"><option value={mine}>{clubById(mine).name}</option></optgroup>
          <optgroup label="Seleções">{NATIONAL_TEAMS.map((n) => <option key={n.id} value={n.id}>{n.emoji} {n.name}</option>)}</optgroup>
          <optgroup label="Clubes">{clubs.filter((c) => c.id !== mine).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
        </select>
        <div className="mt"><Seg value={kind} onChange={setKind} options={KINDS.filter((k) => k !== 'autografada' || canSign(team)).map((k) => ({ id: k, label: KIND_LABEL[k] }))} /></div>
        {kind === 'retro' && <div className="mt"><Seg value={decade} onChange={setDecade} options={decades.map((d) => ({ id: d, label: `${d}s` }))} /></div>}
        <div className="shirt-years mt">
          {kind === 'retro' ? years.map(row) : row(y)}
        </div>
        {kind === 'retro' && <Tip className="tiny dim">Retrôs variam de estado e raridade; peças raras e lendárias valorizam com o tempo.</Tip>}
        {kind === 'autografada' && <Tip className="tiny dim">Edição da temporada, assinada por um dos astros do elenco.</Tip>}
        {team === mine && <p className="tiny gold">💳 Desconto de sócio vale para camisas do seu clube.</p>}
        <p className="tiny dim">Produtos e preços simulados.</p>
      </Card>
      {pick && info && (
        <Modal title={`👕 ${t.name} ${info.season}`} onClose={() => setPick(null)}>
          <div className="shirt-row"><ShirtArt shirt={{ teamId: team, kind, rarity: info.rarity, season: info.season, signedBy: signerOf(team, info.season) }} size={96} />
            <div className="small"><b>{KIND_LABEL[kind]}</b> • {RARITY_LABEL[info.rarity]}<br />{kind === 'retro' ? conditionLabel(retroCondition(team, info.season)) : 'Nova com etiqueta'}{kind === 'autografada' && <><br />Autógrafo: {signerOf(team, info.season)}</>}</div></div>
          <div className="small mt">Tamanho (o seu é {mySize(g)}; tamanho errado não serve para vestir):</div>
          <div className="shirt-sizes mt">{SIZES.map((z) => <button key={z} className={`btn sm ${size === z ? 'active' : ''}`} onClick={() => setSize(z)}>{z}</button>)}</div>
          {info.price < info.list && <p className="tiny gold">💳 Desconto de sócio aplicado ({brl(info.list)} → {brl(info.price)}).</p>}
          {info.err ? <p className="tiny" style={{ color: 'var(--bad, #e66)' }}>{info.err}</p> : <><PayPicker value={pay} onChange={setPay} amount={info.price} />
            <button className="btn primary block mt" onClick={() => { if (run((s) => buyShirt(s, team, info.season, kind, size, pay))) setPick(null); }}>Pagar {brl(info.price)}</button>
            {(kind === 'titular' || kind === 'reserva') && <button className="btn block mt" onClick={() => { setPick(null); setCustom({ season: info.season }); }}>✍️ Personalizar com nome e número (+{brl(PRINT_FEE)})</button>}</>}
        </Modal>
      )}
      {custom && <CustomShirtModal teamId={team} kind={kind === 'reserva' ? 'reserva' : 'titular'} season={custom.season} onClose={() => setCustom(null)} />}
      <MyShirts />
    </div>
  );
}

/** Camisa personalizada (nome e número) para você, amigos, família ou filhos. */
export function CustomShirtModal({ teamId, kind, season, forId, onClose }: { teamId?: string; kind?: ShirtKind; season?: number; forId?: string; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const team = teamId ?? g.character.clubId;
  const k: ShirtKind = kind === 'reserva' ? 'reserva' : 'titular';
  const y = season ?? nowYear(g);
  const [who, setWho] = useState(forId ?? 'eu');
  const person = g.people.find((p) => p.id === who);
  const [name, setName] = useState(person ? shortName(person).toUpperCase() : g.character.firstName.toUpperCase());
  const [number, setNumber] = useState(10);
  const [size, setSize] = useState<ShirtSize>(mySize(g));
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const chk = checkPrint(name, number);
  const price = shirtTotal(g, team, y, k, true);
  const err = chk.error ?? shirtCheck(g, team, y, k);
  const pick = (id: string) => {
    setWho(id);
    const p = g.people.find((x) => x.id === id);
    setName(p ? shortName(p).toUpperCase() : g.character.firstName.toUpperCase());
  };
  const t = shirtTeam(team);
  return (
    <Modal title={`✍️ Camisa personalizada — ${t.name}`} onClose={onClose}>
      <div className="shirt-row"><ShirtArt shirt={{ teamId: team, kind: k, rarity: 'comum', season: y, printName: chk.name, printNumber: number }} size={96} />
        <div className="small"><b>{KIND_LABEL[k]} {y}</b><br />{chk.name || '—'} {number}<br /><span className="tiny dim">Personalização: {brl(PRINT_FEE)}</span></div></div>
      <div className="field mt"><label className="small bold">Para quem</label>
        <select className="shirt-team-select" value={who} onChange={(e) => pick(e.target.value)}>
          <option value="eu">Para mim</option>
          {g.people.map((p) => <option key={p.id} value={p.id}>{p.role === 'filho' ? '🧒 ' : ''}{shortName(p)} ({p.role})</option>)}
        </select></div>
      <div className="row mt" style={{ gap: 8 }}>
        <input className="input" style={{ flex: 1 }} value={name} maxLength={12} placeholder="NOME" onChange={(e) => setName(e.target.value)} />
        <input className="input" style={{ width: 70 }} type="number" min={0} max={99} value={number} onChange={(e) => setNumber(Math.round(Number(e.target.value)))} />
      </div>
      {who === 'eu' && <><div className="small mt">Tamanho (o seu é {mySize(g)}):</div>
        <div className="shirt-sizes mt">{SIZES.map((z) => <button key={z} className={`btn sm ${size === z ? 'active' : ''}`} onClick={() => setSize(z)}>{z}</button>)}</div></>}
      {err ? <p className="tiny" style={{ color: 'var(--bad, #e66)' }}>{err}</p> : <>
        <PayPicker value={pay} onChange={setPay} amount={price} />
        <button className="btn primary block mt" onClick={() => { if (run((s) => buyShirt(s, team, y, k, who === 'eu' ? size : 'M', pay, { print: { name, number }, forId: who === 'eu' ? undefined : who }))) onClose(); }}>{who === 'eu' ? 'Pagar' : 'Presentear'} {brl(price)}</button></>}
    </Modal>
  );
}

/** Estante de camisas: vestir, expor e ver estado/valor. */
export function MyShirts() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const list = shirtsOf(g).slice().reverse();
  return (
    <Card title="Minhas camisas" aside={`${list.length}`}>
      {list.length === 0 && <Empty>Nenhuma camisa na coleção ainda. Compre a titular do seu time!</Empty>}
      <div className="list">
        {list.map((i) => (
          <div key={i.id} className="list-item">
            <ShirtArt shirt={i.shirt} size={44} />
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="small bold">{i.name}</div>
              <div className="tiny muted">{RARITY_LABEL[i.shirt.rarity]} • tam. {i.shirt.size} • {conditionLabel(i.shirt.condition)} • vale {brl(shirtWorth(i))} • {fmtDate(i.acquiredAt)}{i.shirt.worn ? ` • vestida ${i.shirt.worn}x` : ''}</div>
            </div>
            <button className="btn sm" onClick={() => run((s) => wearShirt(s, i.id))}>Vestir</button>
            <button className={`btn sm ${i.displayed ? 'active' : ''}`} onClick={() => run((s) => toggleDisplay(s, i.id))}>{i.displayed ? 'Exposta' : 'Expor'}</button>
          </div>
        ))}
      </div>
    </Card>
  );
}
