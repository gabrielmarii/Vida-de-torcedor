import { useState } from 'react';
import { Pencil, Shirt, Sparkles } from 'lucide-react';
import { useGame } from '../../store/gameStore';
import { useNav } from '../nav';
import { CharacterAvatar } from '../avatar';
import { AvatarEditor, CharacterStage, type AppearanceValue } from '../components/CharacterKit';
import { Bar, Card, Crest, Modal } from '../components/ui';
import { cityById } from '../../data/cities';
import { EDU_NAMES } from '../../data/jobs';
import { housingById } from '../../data/lifestyle';
import { PERSONALITIES } from '../../engine/newGame';
import { OUTFIT_LABEL, MOOD_EMOJI, MOOD_LABEL, attributesOf, availableOutfits, characterView, ensureAvatar, hasItem, setLook, setOutfit, type Attribute } from '../../engine/character';
import { ageAt, fmtDate } from '../../engine/time';
import { weatherOf } from '../../engine/narration';
import type { OutfitChoice } from '../../engine/types';

const SCENE_LABEL = { casa: '🏠 Em casa', trabalho: '💼 No trabalho', estadio: '🏟️ No estádio', viagem: '🧳 Viajando', rua: '🚶 Na rua', bar: '🍻 No bar' } as const;

/** Cenário vivo com o personagem, o humor do momento e a fala dele. */
export function CharacterHero() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const c = g.character;
  const view = characterView(g);
  const w = weatherOf(g.location.cityId, g.now);
  const [edit, setEdit] = useState(false);
  const look = ensureAvatar(g);
  const [draft, setDraft] = useState<AppearanceValue>({ skin: c.avatar.skin, look });
  const open = () => { setDraft({ skin: c.avatar.skin, look: { ...look } }); setEdit(true); };
  const save = () => { run((s) => setLook(s, { ...draft.look, outfit: s.character.avatar.look!.outfit, skin: draft.skin })); setEdit(false); };
  return (
    <section className="stack" style={{ gap: 10 }}>
      <CharacterStage view={view} clubId={c.clubId} now={g.now} avatar={c.avatar} gender={c.gender}>
        <div className="stage-top">
          <div className="stage-chips">
            <span className="chip">{MOOD_EMOJI[view.mood]} {MOOD_LABEL[view.mood]}</span>
            <span className="chip">{SCENE_LABEL[view.scene]}</span>
            <span className="chip">{w.icon} {w.temp}°</span>
          </div>
          <button className="btn sm primary" onClick={open}><Pencil size={14} /> Visual</button>
        </div>
        <div className="stage-bubble" key={view.line}><span className="muted tiny">{c.firstName} pensa: </span>“{view.line}”</div>
      </CharacterStage>
      <div className="row" style={{ gap: 14, alignItems: 'center' }}>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="upper tiny banner-kicker">Seu personagem</div>
          <h2 className="page-title char-name">{c.firstName} {c.lastName}</h2>
          <div className="small banner-meta">{ageAt(c.birth, g.now)} anos • nasceu em {fmtDate(c.birth)} • {OUTFIT_LABEL[view.outfit === 'pijama' ? 'casual' : view.outfit]}{view.outfit === 'pijama' ? ' (pijama)' : ''} — {view.outfitReason.toLowerCase()}</div>
        </div>
        <div className="profile-crest"><Crest clubId={c.clubId} size={50} /></div>
      </div>
      <div className="profile-facts">
        <span className="chip">📍 {cityById(c.homeCityId).name} – {cityById(c.homeCityId).state}, {c.country}</span>
        <span className="chip">🧠 {PERSONALITIES[c.personality].label}</span>
        <span className="chip">🎓 {EDU_NAMES[g.education.level]}</span>
        <span className="chip">🏠 {housingById(g.housingId).name}</span>
        <span className="chip">💼 {g.job ? g.job.title : 'Desempregado'}</span>
      </div>
      {edit && (
        <Modal title="Visual do personagem" onClose={() => setEdit(false)}>
          <AvatarEditor value={draft} onChange={setDraft} gender={c.gender} clubId={c.clubId} mood={view.mood === 'dormindo' ? 'normal' : view.mood} outfit={view.outfit === 'pijama' ? 'casual' : view.outfit} owned={{ cap: view.cap, scarf: view.scarf }} />
          <div className="row mt"><button className="btn primary" onClick={save}>Salvar visual</button><button className="btn" onClick={() => setEdit(false)}>Cancelar</button></div>
        </Modal>
      )}
    </section>
  );
}

const CHOICE_ICON: Record<OutfitChoice, string> = { auto: '✨', casual: '👕', social: '👔', novo: '🧥', 'camisa-1': '⚽', 'camisa-2': '⚽', 'camisa-retro': '🎽' };

export function Wardrobe() {
  const g = useGame((s) => s.game)!;
  const run = useGame((s) => s.run);
  const toast = useGame((s) => s.toast);
  const { go } = useNav();
  const c = g.character;
  const look = ensureAvatar(g);
  const view = characterView(g);
  const avail = availableOutfits(g);
  const all: OutfitChoice[] = ['auto', 'casual', 'social', 'novo', 'camisa-1', 'camisa-2', 'camisa-retro'];
  return (
    <Card title="Guarda-roupa" icon={<Shirt size={20} />} aside={look.outfit === 'auto' ? 'automático' : OUTFIT_LABEL[look.outfit]}>
      <p className="tiny muted" style={{ marginTop: 0 }}>No automático, {c.firstName} se veste sozinho: social no expediente, camisa do clube em dia de jogo, pijama para dormir e roupa casual no resto.</p>
      <div className="wardrobe">
        {all.map((o) => {
          const have = avail.includes(o);
          const shown = o === 'auto' ? view.outfit : (o as Exclude<OutfitChoice, 'auto'>);
          return (
            <button key={o} type="button" className={`opt-tile ${look.outfit === o ? 'on' : ''} ${have ? '' : 'locked'}`} aria-pressed={look.outfit === o}
              onClick={() => { if (have) run((s) => setOutfit(s, o)); else { toast(`Compre ${o === 'novo' ? 'Roupas novas' : 'a camisa'} na loja do clube para liberar.`); go('compras'); } }}>
              <CharacterAvatar avatar={c.avatar} gender={c.gender} clubId={c.clubId} mood="normal" outfit={shown} size={64} animate={false} />
              <span>{CHOICE_ICON[o]} {OUTFIT_LABEL[o]}</span>
              {!have && <span className="tiny dim">🔒 na loja</span>}
            </button>
          );
        })}
      </div>
      <div className="row wrap mt" style={{ gap: 6 }}>
        <span className={`chip tiny ${hasItem(g, 'bone') ? 'on' : ''}`}>🧢 Boné {hasItem(g, 'bone') ? (look.cap ? 'em uso' : 'guardado') : '— loja'}</span>
        <span className={`chip tiny ${hasItem(g, 'cachecol') ? 'on' : ''}`}>🧣 Cachecol {hasItem(g, 'cachecol') ? (look.scarf ? 'em dia de jogo' : 'guardado') : '— loja'}</span>
      </div>
    </Card>
  );
}

function Radar({ attrs }: { attrs: Attribute[] }) {
  const n = attrs.length;
  const pt = (i: number, v: number, r = 78): [number, number] => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [100 + Math.cos(a) * r * (v / 100), 100 + Math.sin(a) * r * (v / 100)];
  };
  const poly = (v: (i: number) => number) => attrs.map((_, i) => pt(i, v(i)).join(',')).join(' ');
  return (
    <svg className="radar" viewBox="-14 -14 228 228" role="img" aria-label="Gráfico de atributos">
      {[25, 50, 75, 100].map((l) => <polygon key={l} points={poly(() => l)} fill="none" stroke="var(--line2)" strokeWidth="1" opacity={l === 100 ? 1 : 0.55} />)}
      {attrs.map((_, i) => <line key={i} x1="100" y1="100" x2={pt(i, 100)[0]} y2={pt(i, 100)[1]} stroke="var(--line)" />)}
      <polygon className="r-shape" points={poly((i) => Math.max(6, attrs[i].value))} />
      {attrs.map((a, i) => { const [x, y] = pt(i, 100, 92); return <text key={a.id} x={x} y={y} fontSize="15" textAnchor="middle" dominantBaseline="central">{a.emoji}</text>; })}
    </svg>
  );
}

export function Attributes() {
  const g = useGame((s) => s.game)!;
  const attrs = attributesOf(g);
  return (
    <Card title="Atributos" icon={<Sparkles size={20} />} aside={`média ${Math.round(attrs.reduce((a, x) => a + x.value, 0) / attrs.length)}`}>
      <div className="grid g2 collapse" style={{ alignItems: 'center' }}>
        <Radar attrs={attrs} />
        <div className="stack" style={{ gap: 10 }}>
          {attrs.map((a) => (
            <div key={a.id} className="attr-row">
              <span style={{ fontSize: 20 }}>{a.emoji}</span>
              <div><div className="small bold">{a.label} <span className="tiny muted">• {a.hint}</span></div><Bar value={a.value} tone="auto" thin /></div>
              <b className="small">{a.value}</b>
            </div>
          ))}
        </div>
      </div>
      <p className="tiny dim" style={{ marginBottom: 0 }}>Os atributos mudam com as suas escolhas: dormir, comer, treinar, trabalhar, sair com os amigos e comprar itens do clube.</p>
    </Card>
  );
}

export function Trajectory() {
  const g = useGame((s) => s.game)!;
  const c = g.character;
  const mems = [...(g.memories ?? [])].sort((a, b) => b.t - a.t).slice(0, 5);
  return (
    <Card title="Trajetória" icon={<span>🧭</span>} aside={`${g.memories?.length ?? 0} memórias`}>
      <div className="timeline">
        {mems.map((m) => <div key={m.id}><div className="small bold">{m.art} {m.title}</div><div className="tiny muted">{fmtDate(m.t)}{m.place ? ` • ${m.place}` : ''}</div></div>)}
        {g.jobHistory.slice(-2).reverse().map((j, i) => <div key={'j' + i}><div className="small bold">💼 {j.title} — {j.company}</div><div className="tiny muted">{fmtDate(j.from)} a {fmtDate(j.to)} • {j.reason}</div></div>)}
        <div><div className="small bold">🎂 {c.firstName} nasceu em {cityById(c.homeCityId).name}</div><div className="tiny muted">{fmtDate(c.birth)}</div></div>
      </div>
    </Card>
  );
}
