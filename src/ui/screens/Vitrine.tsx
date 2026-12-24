import { useEffect, useMemo, useState } from 'react';
import { Tip } from '../tips';
import { useGame } from '../../store/gameStore';
import { Card, Empty, Modal, PayPicker, Seg, Stat } from '../components/ui';
import { ColArt } from '../components/ColArt';
import { ShirtArt } from '../components/ShirtArt';
import { TicketStub } from '../components/TicketStub';
import { COL_EMOJI, COL_LABEL, subjectsOf, ALBUM_CLUBS, ALBUM_PRIZE, ALMANAC_CHAPTERS, ALMANAC_PRICE, PACK_PRICE, PACK_SIZE, STICKERS_PER_CLUB, type ColKind } from '../../data/collections';
import { RARITY_LABEL, conditionLabel } from '../../data/shirts';
import { clubById } from '../../data/clubs';
import {
  FRAME_PRICE, CHECK_PRICE, MEDALS, albumProgress, almanacChapter, almanacOf, authenticate, buyAlmanac, buyCol, claimMedals, colItems, colOffer, collectionSummary,
  ensureCollections, frameShirt, frameable, inspectOffer, openPack, readChapter, readMagazine, shirtOffers, tradeOptions, tradeShirt, tradeStickers, unframeShirt,
} from '../../engine/collections';
import { nowYear, shirtTitle, shirtWorth, shirtsOf } from '../../engine/shirts';
import { shortName } from '../../engine/people';
import { toggleDisplay } from '../../engine/actions';
import { brl } from '../../engine/util';
import { fmtDate } from '../../engine/time';
import type { PayMethod } from '../../engine/finance';
import { LendaGold } from './Lenda';
import '../collections.css';
import '../shirts.css';

type Sec = 'vitrine' | 'bolas' | 'cachecois' | 'revistas' | 'moedas' | 'figurinhas' | 'ingressos' | 'quadro' | 'troca' | 'almanaque';
const SECS: { id: Sec; label: string }[] = [
  { id: 'vitrine', label: '🗄️ Vitrine' }, { id: 'bolas', label: '⚽ Bolas' }, { id: 'cachecois', label: '🧣 Cachecóis' }, { id: 'revistas', label: '📰 Revistas e pôsteres' },
  { id: 'moedas', label: '🪙 Moedas e medalhas' }, { id: 'figurinhas', label: '📒 Figurinhas' }, { id: 'ingressos', label: '🎟️ Ingressos' }, { id: 'quadro', label: '🖼️ Quadro' },
  { id: 'troca', label: '🔄 Troca de camisa' }, { id: 'almanaque', label: '📘 Almanaque' },
];

/** Compras › Vitrine: todas as coleções do torcedor num lugar só. */
export function Vitrine() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [sec, setSec] = useState<Sec>('vitrine');
  useEffect(() => { run((s) => { const m = claimMedals(s); return { ok: true, msg: m.length ? `Medalha: ${m.join(', ')} 🏅` : '' }; }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const sum = collectionSummary(g);
  return (
    <div className="stack">
      <div className="grid g4">
        <Stat label="Bolas" value={sum.bolas} />
        <Stat label="Cachecóis" value={sum.cachecois} />
        <Stat label="Medalhas e moedas" value={sum.medalhas + sum.moedas} />
        <Stat label="Valor total" value={brl(sum.worth)} tone="gold" />
      </div>
      <div className="col-nav">{SECS.map((x) => <button key={x.id} className={`chip ${sec === x.id ? 'on' : ''}`} onClick={() => setSec(x.id)}>{x.label}</button>)}</div>
      {sec === 'vitrine' && <Case />}
      {sec === 'bolas' && <ColShop kinds={['bola']} />}
      {sec === 'cachecois' && <ColShop kinds={['cachecol']} />}
      {sec === 'revistas' && <ColShop kinds={['revista', 'poster']} />}
      {sec === 'moedas' && <><ColShop kinds={['moeda']} /><Medals /></>}
      {sec === 'figurinhas' && <Stickers />}
      {sec === 'ingressos' && <Stubs />}
      {sec === 'quadro' && <Frames />}
      {sec === 'troca' && <ShirtTrade />}
      {sec === 'almanaque' && <Almanac />}
    </div>
  );
}

function Case() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const shown = g.inventory.filter((i) => i.col && i.displayed);
  const framed = shirtsOf(g).filter((i) => i.shirt.framed);
  const all = colItems(g);
  return (
    <div className="stack">
      <LendaGold />
      <Card title="Minha vitrine" aside={`${shown.length} expostas`}>
        {shown.length === 0 ? <Empty>Vitrine vazia. Compre peças (bolas, cachecóis, moedas...) e toque em Expor.</Empty> : (
          <div className="col-case">{shown.map((i) => (
            <div key={i.id} className="slot"><ColArt kind={i.col!.kind} subject={i.col!.subject} rarity={i.col!.rarity} season={i.col!.season} size={52} /><span className="nm">{i.name}</span></div>
          ))}</div>
        )}
      </Card>
      {framed.length > 0 && <Card title="Quadros na parede"><div className="col-frame">{framed.map((i) => (
        <div key={i.id} className="fr"><ShirtArt shirt={i.shirt} size={64} /><span className="tiny">{i.shirt.signedBy ? `Autógrafo de ${i.shirt.signedBy}` : `${i.shirt.teamName} ${i.shirt.season}`}</span></div>
      ))}</div></Card>}
      <Card title="Tudo o que você guarda" aside={`${all.length} peças`}>
        {all.length === 0 && <Empty>Nada ainda. Cada coleção tem uma aba acima.</Empty>}
        <div className="list">{all.slice().reverse().map((i) => (
          <div key={i.id} className="list-item">
            <ColArt kind={i.col.kind} subject={i.col.subject} rarity={i.col.rarity} season={i.col.season} size={36} />
            <div className="grow" style={{ minWidth: 0 }}><div className="small bold ellipsis">{i.name}</div><div className="tiny muted ellipsis">{i.note} • {fmtDate(i.acquiredAt)}</div></div>
            <button className={`btn sm ${i.displayed ? 'active' : ''}`} onClick={() => run((s) => toggleDisplay(s, i.id))}>{i.displayed ? 'Exposto' : 'Expor'}</button>
          </div>
        ))}</div>
      </Card>
    </div>
  );
}

function ColShop({ kinds }: { kinds: ColKind[] }) {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const y = nowYear(g);
  const [kind, setKind] = useState<ColKind>(kinds[0]);
  const subjects = useMemo(() => subjectsOf(kind), [kind]);
  const [subj, setSubj] = useState<string>(kind === 'bola' || kind === 'moeda' ? subjects[0].id : g.character.clubId);
  const [decade, setDecade] = useState(Math.floor(y / 10) * 10);
  const [pick, setPick] = useState<number | null>(null);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const sub = subjects.find((x) => x.id === subj) ?? subjects[0];
  const years = Array.from({ length: 10 }, (_, i) => decade + i).filter((a) => sub.ok(a, y)).reverse();
  const decades = Array.from({ length: Math.floor(y / 10) - 194 }, (_, i) => 1950 + i * 10).reverse();
  const owned = colItems(g).filter((i) => i.col.kind === kind);
  const o = pick != null ? colOffer(g, kind, sub.id, pick) : null;
  const changeKind = (k: ColKind) => { setKind(k); setSubj(k === 'bola' || k === 'moeda' ? subjectsOf(k)[0].id : g.character.clubId); };
  return (
    <div className="stack">
      <Card title={`${COL_EMOJI[kind]} ${COL_LABEL[kind]}`} aside={`${owned.length} na coleção`}>
        {kinds.length > 1 && <div className="mb"><Seg value={kind} onChange={changeKind} options={kinds.map((k) => ({ id: k, label: COL_LABEL[k] }))} /></div>}
        <select className="shirt-team-select" value={sub.id} onChange={(e) => setSubj(e.target.value)}>
          {kind === 'bola' || kind === 'moeda' ? subjects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)
            : <><optgroup label="Meu clube"><option value={g.character.clubId}>{clubById(g.character.clubId).name}</option></optgroup>
              <optgroup label="Clubes">{subjects.filter((x) => x.id !== g.character.clubId).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup></>}
        </select>
        <div className="mt"><Seg value={decade} onChange={setDecade} options={decades.map((d) => ({ id: d, label: `${d}s` }))} /></div>
        <div className="shirt-years mt">
          {years.length === 0 && <Empty>Nenhuma edição nessa década.</Empty>}
          {years.map((a) => {
            const of = colOffer(g, kind, sub.id, a);
            return (
              <div key={a} className="list-item">
                <ColArt kind={kind} subject={sub.id} rarity={of.rarity} season={a} size={44} />
                <div className="grow"><div className="small bold">{of.name}</div>
                  <div className="tiny muted">{conditionLabel(of.condition)} {of.rarity !== 'comum' && <span className={`chip tiny rarity-${of.rarity}`}>{RARITY_LABEL[of.rarity]}</span>}</div></div>
                <div className="right"><b className="gold small">{brl(of.price)}</b><br /><button className="btn sm primary" disabled={!!of.err} onClick={() => setPick(a)}>{of.err ? 'Já tenho' : 'Comprar'}</button></div>
              </div>
            );
          })}
        </div>
        <Tip className="tiny dim">Peças antigas variam de estado e raridade; as raras e lendárias valorizam todo mês. Preços simulados.</Tip>
      </Card>
      {owned.length > 0 && (
        <Card title="Minhas peças">
          <div className="list">{owned.slice().reverse().map((i) => (
            <div key={i.id} className="list-item">
              <ColArt kind={i.col.kind} subject={i.col.subject} rarity={i.col.rarity} season={i.col.season} size={36} />
              <div className="grow" style={{ minWidth: 0 }}><div className="small bold ellipsis">{i.name}</div><div className="tiny muted ellipsis">{i.note}</div></div>
              {i.col.kind === 'revista' && <button className="btn sm" disabled={i.col.read} onClick={() => run((s) => readMagazine(s, i.id))}>{i.col.read ? 'Lida' : 'Ler'}</button>}
              <button className={`btn sm ${i.displayed ? 'active' : ''}`} onClick={() => run((s) => toggleDisplay(s, i.id))}>{i.displayed ? 'Exposto' : 'Expor'}</button>
            </div>
          ))}</div>
        </Card>
      )}
      {pick != null && o && (
        <Modal title={`${COL_EMOJI[kind]} ${o.name}`} onClose={() => setPick(null)}>
          <div className="shirt-row"><ColArt kind={kind} subject={sub.id} rarity={o.rarity} season={pick} size={88} />
            <div className="small"><b>{RARITY_LABEL[o.rarity]}</b><br />{conditionLabel(o.condition)}</div></div>
          {o.err ? <p className="tiny" style={{ color: 'var(--bad, #e66)' }}>{o.err}</p> : <>
            <PayPicker value={pay} onChange={setPay} amount={o.price} />
            <button className="btn primary block mt" onClick={() => { if (run((s) => buyCol(s, kind, sub.id, pick, pay))) setPick(null); }}>Pagar {brl(o.price)}</button></>}
        </Modal>
      )}
    </div>
  );
}

function Medals() {
  const g = useGame((s) => s.game)!;
  const c = ensureCollections(g);
  return (
    <Card title="🏅 Medalhas" aside={`${c.medals.length}/${MEDALS.length}`}>
      <div className="list">{MEDALS.map((m) => {
        const got = c.medals.includes(m.id);
        return (
          <div key={m.id} className="list-item" style={{ opacity: got ? 1 : 0.55 }}>
            <ColArt kind="medalha" subject={m.id} rarity={got ? 'rara' : 'comum'} size={36} />
            <div className="grow"><div className="small bold">{m.name}</div><div className="tiny muted">{m.desc}</div></div>
            <span className="chip tiny">{got ? 'Conquistada' : 'Bloqueada'}</span>
          </div>
        );
      })}</div>
      <Tip className="tiny dim">Medalha não se compra: ela chega sozinha quando você cumpre o feito.</Tip>
    </Card>
  );
}

function Stickers() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const [trade, setTrade] = useState<string | null>(null);
  const [give, setGive] = useState<string | null>(null);
  const [want, setWant] = useState<string | null>(null);
  const c = ensureCollections(g);
  const p = albumProgress(g);
  const club = (id: string) => clubById(id);
  const person = trade ? g.people.find((x) => x.id === trade) : undefined;
  const opts = person ? tradeOptions(g, person) : null;
  return (
    <div className="stack">
      <Card title={`📒 Álbum do Brasileirão ${p.year}`} aside={`${p.have}/${p.total}`}>
        <div className="row between wrap mb">
          <span className="small">Pacote com {PACK_SIZE} figurinhas: <b className="gold">{brl(PACK_PRICE)}</b> • repetidas: {p.dupes}</span>
        </div>
        <PayPicker value={pay} onChange={setPay} amount={PACK_PRICE} />
        <button className="btn primary block mt" onClick={() => run((s) => openPack(s, pay))}>Abrir pacote</button>
        <Tip className="tiny dim">Álbum completo rende {brl(ALBUM_PRIZE)} da editora e uma medalha. Escudo brilhante é raro.</Tip>
      </Card>
      {ALBUM_CLUBS.map((cl) => {
        const row = p.list.filter((d) => d.clubId === cl.id);
        const have = row.filter((d) => (c.stickers[d.slot] ?? 0) > 0).length;
        return (
          <Card key={cl.id} title={cl.name} aside={`${have}/${STICKERS_PER_CLUB}`}>
            <div className="sticker-grid">{row.map((d) => {
              const n = c.stickers[d.slot] ?? 0;
              return (
                <div key={d.slot} className={`sticker ${n > 0 ? 'got' : ''} ${d.shiny ? 'shiny' : ''}`} style={{ ['--c1' as string]: cl.colors[0], ['--c2' as string]: cl.colors[1] }}>
                  <span>{n > 0 ? (d.shiny ? '🛡️' : '👤') : d.n}</span><span>{n > 0 ? d.name.split(' ').slice(-1)[0] : '?'}</span>{n > 1 && <span className="dup">x{n}</span>}
                </div>
              );
            })}</div>
          </Card>
        );
      })}
      <Card title="🔄 Trocar repetidas com amigos" aside={`${p.dupes} repetidas`}>
        {g.people.length === 0 ? <Empty>Sem amigos para trocar ainda.</Empty> : (
          <div className="list">{g.people.slice(0, 12).map((x) => (
            <div key={x.id} className="list-item"><div className="grow small bold">{shortName(x)}</div><button className="btn sm" disabled={p.dupes === 0} onClick={() => { setTrade(x.id); setGive(null); setWant(null); }}>Trocar</button></div>
          ))}</div>
        )}
      </Card>
      {person && opts && (
        <Modal title={`🔄 Troca com ${shortName(person)}`} onClose={() => setTrade(null)}>
          <div className="small bold">Você dá (repetida que ele não tem):</div>
          <div className="row wrap mt">{opts.give.length === 0 ? <span className="tiny muted">Nada que sirva.</span> : opts.give.map((d) => <button key={d.slot} className={`chip ${give === d.slot ? 'on' : ''}`} onClick={() => setGive(d.slot)}>{club(d.clubId).short} {d.name}</button>)}</div>
          <div className="small bold mt">Você recebe (ele tem, você não):</div>
          <div className="row wrap mt">{opts.want.length === 0 ? <span className="tiny muted">Nada que falte pra você.</span> : opts.want.map((d) => <button key={d.slot} className={`chip ${want === d.slot ? 'on' : ''}`} onClick={() => setWant(d.slot)}>{club(d.clubId).short} {d.name}</button>)}</div>
          <button className="btn primary block mt" disabled={!give || !want} onClick={() => { if (give && want && run((s) => tradeStickers(s, person.id, give, want))) setTrade(null); }}>Fechar a troca</button>
        </Modal>
      )}
    </div>
  );
}

function Stubs() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const list = g.inventory.filter((i) => i.stub).slice().reverse();
  return (
    <Card title="🎟️ Ingressos antigos" aside={`${list.length} guardados`}>
      {list.length === 0 && <Empty>Guarde o ingresso de lembrança depois de ir ao estádio.</Empty>}
      <div className="list" style={{ gap: 14 }}>{list.map((i) => (
        <TicketStub key={i.id} stub={i.stub!}>
          <span className="tiny muted grow">{fmtDate(i.acquiredAt)}</span>
          <button className={`btn sm ${i.displayed ? 'active' : ''}`} onClick={() => run((s) => toggleDisplay(s, i.id))}>{i.displayed ? 'Exposto' : 'Expor'}</button>
        </TicketStub>
      ))}</div>
    </Card>
  );
}

function Frames() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const shirts = shirtsOf(g).filter((i) => frameable(i) || i.shirt.framed);
  const unchecked = shirtsOf(g).filter((i) => !i.shirt.checked && (i.name.includes('troca com') || i.shirt.fake));
  return (
    <div className="stack">
      <Card title="🖼️ Quadro de camisas autografadas" aside={`Moldura ${brl(FRAME_PRICE)}`}>
        {shirts.length === 0 && <Empty>Compre uma camisa autografada ou rara na Camisaria para emoldurar.</Empty>}
        <div className="col-frame">{shirts.filter((i) => i.shirt.framed).map((i) => (
          <div key={i.id} className="fr"><ShirtArt shirt={i.shirt} size={64} /><span className="tiny">{i.shirt.signedBy ? `Autógrafo de ${i.shirt.signedBy}` : shirtTitle(i.shirt)}</span>
            <button className="btn sm" onClick={() => run((s) => unframeShirt(s, i.id))}>Tirar</button></div>
        ))}</div>
        <PayPicker value={pay} onChange={setPay} amount={FRAME_PRICE} />
        <div className="list mt">{shirts.filter((i) => !i.shirt.framed).map((i) => (
          <div key={i.id} className="list-item"><ShirtArt shirt={i.shirt} size={40} />
            <div className="grow" style={{ minWidth: 0 }}><div className="small bold ellipsis">{shirtTitle(i.shirt)}</div><div className="tiny muted">{i.shirt.signedBy ? `Autógrafo de ${i.shirt.signedBy}` : RARITY_LABEL[i.shirt.rarity]} • vale {brl(shirtWorth(i))}</div></div>
            <button className="btn sm primary" onClick={() => run((s) => frameShirt(s, i.id, pay))}>Emoldurar</button></div>
        ))}</div>
        <Tip className="tiny dim">Camisa emoldurada vira peça de parede (+12% no valor) e não pode ser vestida.</Tip>
      </Card>
      {unchecked.length > 0 && (
        <Card title="🔍 Conferir autenticidade" aside={brl(CHECK_PRICE)}>
          <div className="list">{unchecked.map((i) => (
            <div key={i.id} className="list-item"><ShirtArt shirt={i.shirt} size={36} /><div className="grow small ellipsis">{shirtTitle(i.shirt)}</div>
              <button className="btn sm" onClick={() => run((s) => authenticate(s, i.id, pay))}>Conferir</button></div>
          ))}</div>
        </Card>
      )}
    </div>
  );
}

function ShirtTrade() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = ensureCollections(g);
  const offers = shirtOffers(g);
  const mine = shirtsOf(g).filter((i) => !i.shirt.framed);
  const [sel, setSel] = useState<string | null>(null);
  const [give, setGive] = useState<string | null>(null);
  const o = offers.find((x) => x.key === sel);
  return (
    <Card title="🔄 Troca de camisa entre torcedores" aside="3 ofertas por dia">
      <div className="list">{offers.map((x) => (
        <div key={x.key} className="list-item"><ShirtArt shirt={x.shirt} size={44} />
          <div className="grow"><div className="small bold">{x.fan}: {shirtTitle(x.shirt)}</div>
            <div className="tiny muted">{RARITY_LABEL[x.shirt.rarity]} • vale uns {brl(x.est)}{c.inspected[x.key] === true && <span className="col-fake"> • ⚠️ etiqueta suspeita</span>}{c.inspected[x.key] === false && ' • parece original'}</div></div>
          <div className="right"><button className="btn sm" disabled={x.key in c.inspected} onClick={() => run((s) => inspectOffer(s, x.key))}>Examinar</button><br />
            <button className="btn sm primary" disabled={c.tradedOffers.includes(x.key)} onClick={() => { setSel(x.key); setGive(null); }}>{c.tradedOffers.includes(x.key) ? 'Trocada' : 'Trocar'}</button></div></div>
      ))}</div>
      <Tip className="tiny dim">Cuidado: peça rara muitas vezes é falsificada. Examine a etiqueta (nem sempre pega) e confira a autenticidade depois na aba Quadro.</Tip>
      {o && (
        <Modal title={`🔄 Trocar com ${o.fan}`} onClose={() => setSel(null)}>
          <div className="small">Você recebe: <b>{shirtTitle(o.shirt)}</b>. Escolha qual camisa sua entra na troca:</div>
          {mine.length === 0 ? <Empty>Você não tem camisa disponível para trocar.</Empty> : <div className="list mt">{mine.map((i) => (
            <button key={i.id} className={`list-item ${give === i.id ? 'on' : ''}`} onClick={() => setGive(i.id)} style={{ textAlign: 'left', outline: give === i.id ? '2px solid var(--gold, #ffd25a)' : 'none' }}>
              <ShirtArt shirt={i.shirt} size={36} /><div className="grow small ellipsis">{shirtTitle(i.shirt)}</div><span className="tiny muted">{brl(shirtWorth(i))}</span></button>
          ))}</div>}
          <button className="btn primary block mt" disabled={!give} onClick={() => { if (give && run((s) => tradeShirt(s, o.key, give))) setSel(null); }}>Fechar a troca</button>
        </Modal>
      )}
    </Card>
  );
}

function Almanac() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const [pay, setPay] = useState<PayMethod>({ type: 'saldo' });
  const [club, setClub] = useState(g.character.clubId);
  const al = almanacOf(g);
  const read = al[club];
  const [open, setOpen] = useState<number | null>(null);
  const ch = open != null ? almanacChapter(club, open) : null;
  return (
    <Card title="📘 Almanaque do clube" aside={`${Object.keys(al).length} comprados`}>
      <select className="shirt-team-select" value={club} onChange={(e) => { setClub(e.target.value); setOpen(null); }}>
        <optgroup label="Meu clube"><option value={g.character.clubId}>{clubById(g.character.clubId).name}</option></optgroup>
        <optgroup label="Clubes">{ALBUM_CLUBS.filter((c) => c.id !== g.character.clubId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
      </select>
      {!read ? (
        <div className="mt"><p className="small">Revista de bolso com fundação, estádio, ídolos, rivais e títulos do {clubById(club).name}.</p>
          <PayPicker value={pay} onChange={setPay} amount={ALMANAC_PRICE} />
          <button className="btn primary block mt" onClick={() => run((s) => buyAlmanac(s, club, pay))}>Comprar {brl(ALMANAC_PRICE)}</button></div>
      ) : (
        <div className="mt"><div className="list">{ALMANAC_CHAPTERS.map((t, i) => (
          <div key={t} className="list-item"><span>{read.includes(i) ? '✅' : '📖'}</span><div className="grow small bold">{t}</div>
            <button className="btn sm" onClick={() => { if (read.includes(i) || run((s) => readChapter(s, club, i))) setOpen(i); }}>{read.includes(i) ? 'Reler' : 'Ler'}</button></div>
        ))}</div>
        <Tip className="tiny dim">Um capítulo novo por dia. Todos lidos viram memória.</Tip></div>
      )}
      {ch && <Modal title={`📘 ${ch.title}`} onClose={() => setOpen(null)}>{ch.lines.map((l, i) => <p key={i} className="small">{l}</p>)}</Modal>}
    </Card>
  );
}
