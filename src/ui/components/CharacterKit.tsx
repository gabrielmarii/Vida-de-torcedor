import { useState } from 'react';
import { Dices } from 'lucide-react';
import { CharacterAvatar, type AvatarOutfit, type AvatarPose } from '../avatar';
import { clubById } from '../../data/clubs';
import {
  BEARD_STYLES, BROW_STYLES, BUILDS, EYE_COLORS, GLASSES_STYLES, HAIR_COLORS, HAIR_STYLES, SKIN_TONES, randomLook,
  type CharacterView, type Mood,
} from '../../engine/character';
import { hourOf } from '../../engine/time';
import { useGame } from '../../store/gameStore';
import { characterView } from '../../engine/character';
import type { Avatar, AvatarLook } from '../../engine/types';

// ---------- Cenário atrás do personagem ----------

export function CharacterStage({ view, clubId, now, avatar, gender, pose = 'idle', size = 210, children }: {
  view: CharacterView; clubId: string; now: number;
  avatar: Pick<Avatar, 'skin' | 'look' | 'emoji'>; gender: 'm' | 'f' | 'x'; pose?: AvatarPose; size?: number; children?: React.ReactNode;
}) {
  const h = hourOf(now);
  const club = clubById(clubId);
  const c0 = club.colors[0] === '#111111' ? '#3a3a44' : club.colors[0];
  const sky = view.night ? ['#0b1030', '#2a1650'] : h < 8 || h >= 17 ? ['#f08a5d', '#6a4a8e'] : view.rain ? ['#6f8296', '#a9b8c6'] : ['#5fa8ec', '#cfe8ff'];
  const indoors = view.scene === 'casa' || view.scene === 'trabalho' || view.scene === 'bar';
  return (
    <div className={`char-stage scene-${view.scene}`} aria-hidden={false}>
      <svg className="stage-bg" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <defs>
          <linearGradient id="stg-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={sky[0]} /><stop offset="1" stopColor={sky[1]} /></linearGradient>
          <linearGradient id="stg-in" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={view.night ? '#2a1424' : '#6b3a3a'} /><stop offset="1" stopColor={view.night ? '#170a14' : '#3d1e26'} /></linearGradient>
        </defs>
        <rect width="400" height="260" fill={indoors ? 'url(#stg-in)' : 'url(#stg-sky)'} />
        {view.scene !== 'estadio' && view.night && !indoors && [[40, 30], [90, 60], [170, 24], [250, 50], [330, 28], [370, 70], [300, 90], [60, 100]].map(([x, y], i) => <circle key={i} className="stg-star" style={{ animationDelay: `${i * 0.4}s` }} cx={x} cy={y} r="1.6" fill="#fff" />)}
        {!indoors && (view.night ? <circle cx="330" cy="50" r="16" fill="#f4efd6" /> : !view.rain && <circle className="stg-sun" cx="330" cy="54" r="20" fill="#ffd96a" />)}
        {view.scene === 'casa' && (
          <g>
            <rect x="26" y="40" width="96" height="86" rx="6" fill="rgba(0,0,0,.35)" /><rect x="32" y="46" width="84" height="74" rx="3" fill={view.night ? '#162044' : '#8cc6f4'} />
            <path d="M74 46 V120 M32 83 H116" stroke="rgba(0,0,0,.4)" strokeWidth="4" />
            <rect x="268" y="150" width="120" height="50" rx="14" fill="#6e2a3c" /><rect x="262" y="136" width="30" height="64" rx="12" fill="#5a2232" />
          </g>
        )}
        {view.scene === 'trabalho' && (
          <g>
            <rect x="0" y="176" width="400" height="84" fill="#2a1a20" /><rect x="236" y="156" width="150" height="16" rx="4" fill="#7b5a43" />
            <rect x="262" y="104" width="62" height="44" rx="4" fill="#12141c" /><rect x="266" y="108" width="54" height="34" fill="#4a7cc7" opacity=".7" /><rect x="288" y="148" width="10" height="10" fill="#12141c" />
            <rect x="30" y="50" width="70" height="50" rx="3" fill="rgba(255,255,255,.12)" />
          </g>
        )}
        {view.scene === 'bar' && (
          <g>
            <rect x="262" y="54" width="110" height="66" rx="6" fill="#0d0d12" /><rect x="268" y="60" width="98" height="54" fill="#1e7a3e" /><path d="M317 60 V114" stroke="#fff" strokeOpacity=".5" />
            <rect x="0" y="190" width="400" height="70" fill="#3a1e12" /><rect x="40" y="170" width="16" height="30" rx="3" fill="#e8b84a" /><rect x="40" y="166" width="16" height="8" fill="#fff" opacity=".8" />
          </g>
        )}
        {view.scene === 'estadio' && (
          <g>
            <path d="M0 150 L0 90 Q200 60 400 90 L400 150Z" fill={c0} opacity=".55" />
            {Array.from({ length: 36 }).map((_, i) => <circle key={i} className="stg-fan" style={{ animationDelay: `${(i % 7) * 0.15}s` }} cx={14 + (i % 12) * 34} cy={100 + Math.floor(i / 12) * 16} r="6" fill={i % 3 === 0 ? club.colors[1] : '#f1d4b8'} opacity=".85" />)}
            <rect x="0" y="190" width="400" height="70" fill="#1d6b36" />{[0, 1, 2, 3].map((i) => <rect key={i} x={i * 100} y="190" width="50" height="70" fill="#1a6030" />)}
            <rect x="40" y="30" width="14" height="60" fill="#44444e" /><circle cx="47" cy="28" r="14" fill="#fff8d0" opacity={view.night ? 1 : 0.45} />
            <rect x="346" y="30" width="14" height="60" fill="#44444e" /><circle cx="353" cy="28" r="14" fill="#fff8d0" opacity={view.night ? 1 : 0.45} />
          </g>
        )}
        {view.scene === 'viagem' && (
          <g>
            <path d="M0 150 L120 120 L190 140 L290 110 L400 140 V260 H0Z" fill="#244d3a" opacity=".7" />
            <rect x="0" y="196" width="400" height="64" fill="#2b2b33" /><path className="stg-road" d="M-20 228 H420" stroke="#f3d36a" strokeWidth="4" strokeDasharray="28 22" />
          </g>
        )}
        {view.scene === 'rua' && (
          <g fill="#241322" opacity=".8">
            <rect x="10" y="90" width="60" height="110" /><rect x="84" y="60" width="52" height="140" /><rect x="150" y="110" width="70" height="90" /><rect x="236" y="76" width="56" height="124" /><rect x="306" y="100" width="84" height="100" />
            <rect x="0" y="196" width="400" height="64" fill="#2b2b33" />
          </g>
        )}
        {view.rain && Array.from({ length: 22 }).map((_, i) => <path key={i} className="stg-rain" style={{ animationDelay: `${(i % 9) * 0.12}s` }} d={`M${(i * 19) % 400} -10 l-4 14`} stroke="#bcd6f2" strokeWidth="1.6" opacity=".7" />)}
      </svg>
      <div className="stage-fig"><CharacterAvatar avatar={avatar} gender={gender} clubId={clubId} mood={view.mood} outfit={view.outfit} cap={view.cap} scarf={view.scarf} pose={pose} size={size} /></div>
      {children}
    </div>
  );
}

// ---------- Editor de aparência ----------

type Part = 'rosto' | 'cabelo' | 'pelos' | 'acessorios' | 'corpo';
const PARTS: { id: Part; label: string }[] = [{ id: 'rosto', label: 'Rosto' }, { id: 'cabelo', label: 'Cabelo' }, { id: 'pelos', label: 'Barba' }, { id: 'acessorios', label: 'Acessórios' }, { id: 'corpo', label: 'Corpo' }];

export interface AppearanceValue { skin: number; look: AvatarLook }

export function AvatarEditor({ value, gender, clubId, onChange, mood = 'feliz', outfit = 'casual', owned }: {
  value: AppearanceValue; gender: 'm' | 'f' | 'x'; clubId: string; onChange: (v: AppearanceValue) => void;
  mood?: Mood; outfit?: AvatarOutfit; owned?: { cap: boolean; scarf: boolean };
}) {
  const [part, setPart] = useState<Part>('rosto');
  const { look, skin } = value;
  const set = (patch: Partial<AvatarLook>) => onChange({ skin, look: { ...look, ...patch } });
  const av = (l: AvatarLook) => ({ skin, look: l });
  const Opt = ({ label, on, onClick, children }: { label: string; on: boolean; onClick: () => void; children: React.ReactNode }) => (
    <button type="button" className={`opt-tile ${on ? 'on' : ''}`} onClick={onClick} aria-label={label} aria-pressed={on} title={label}>{children}<span>{label}</span></button>
  );
  const Swatch = ({ hex, name, on, onClick }: { hex: string; name: string; on: boolean; onClick: () => void }) => (
    <button type="button" className={`swatch ${on ? 'on' : ''}`} style={{ background: hex }} onClick={onClick} aria-label={name} aria-pressed={on} title={name} />
  );
  const head = (l: AvatarLook) => <CharacterAvatar avatar={av(l)} gender={gender} clubId={clubId} mood="normal" outfit="casual" size={50} crop="head" animate={false} />;
  return (
    <div className="avatar-editor">
      <div className="ae-preview">
        <CharacterAvatar avatar={av(look)} gender={gender} clubId={clubId} mood={mood} outfit={outfit} cap={!!owned?.cap} scarf={!!owned?.scarf} size={170} />
        <button type="button" className="btn sm" onClick={() => onChange(randomLook(gender))}><Dices size={15} /> Sortear</button>
      </div>
      <div className="ae-panel">
        <div className="seg ae-tabs">{PARTS.map((p) => <button key={p.id} type="button" className={part === p.id ? 'on' : ''} onClick={() => setPart(p.id)}>{p.label}</button>)}</div>
        {part === 'rosto' && (
          <div className="stack ae-body">
            <div className="field"><label>Tom de pele</label><div className="row wrap">{SKIN_TONES.map((c, i) => <Swatch key={c} hex={c} name={`Pele ${i + 1}`} on={skin === i} onClick={() => onChange({ skin: i, look })} />)}</div></div>
            <div className="field"><label>Olhos</label><div className="row wrap">{EYE_COLORS.map((c, i) => <Swatch key={c.hex} hex={c.hex} name={c.name} on={look.eyes === i} onClick={() => set({ eyes: i })} />)}</div></div>
            <div className="field"><label>Sobrancelhas</label><div className="row wrap">{BROW_STYLES.map((n, i) => <button key={n} type="button" className={`chip ${look.brows === i ? 'on' : ''}`} onClick={() => set({ brows: i })}>{n}</button>)}</div></div>
          </div>
        )}
        {part === 'cabelo' && (
          <div className="stack ae-body">
            <div className="field"><label>Estilo</label><div className="ae-grid">{HAIR_STYLES.map((n, i) => <Opt key={n} label={n} on={look.hairStyle === i} onClick={() => set({ hairStyle: i })}>{head({ ...look, hairStyle: i })}</Opt>)}</div></div>
            <div className="field"><label>Cor do cabelo</label><div className="row wrap">{HAIR_COLORS.map((c, i) => <Swatch key={c.hex} hex={c.hex} name={c.name} on={look.hairColor === i} onClick={() => set({ hairColor: i })} />)}</div></div>
          </div>
        )}
        {part === 'pelos' && (
          <div className="stack ae-body">
            <div className="field"><label>Barba e bigode</label><div className="ae-grid">{BEARD_STYLES.map((n, i) => <Opt key={n} label={n} on={look.beard === i} onClick={() => set({ beard: i })}>{head({ ...look, beard: i })}</Opt>)}</div></div>
          </div>
        )}
        {part === 'acessorios' && (
          <div className="stack ae-body">
            <div className="field"><label>Óculos</label><div className="ae-grid">{GLASSES_STYLES.map((n, i) => <Opt key={n} label={n} on={look.glasses === i} onClick={() => set({ glasses: i })}>{head({ ...look, glasses: i })}</Opt>)}</div></div>
            <div className="field">
              <label>Itens do clube</label>
              <div className="row wrap">
                <button type="button" className={`chip ${look.cap ? 'on' : ''}`} onClick={() => set({ cap: !look.cap })}>🧢 Boné {look.cap ? 'ligado' : 'desligado'}</button>
                <button type="button" className={`chip ${look.scarf ? 'on' : ''}`} onClick={() => set({ scarf: !look.scarf })}>🧣 Cachecol {look.scarf ? 'ligado' : 'desligado'}</button>
              </div>
              <span className="tiny dim">Aparecem quando você compra o boné e o cachecol na loja do clube. O cachecol entra em dia de jogo.</span>
            </div>
          </div>
        )}
        {part === 'corpo' && (
          <div className="stack ae-body">
            <div className="field"><label>Porte</label><div className="row wrap">{BUILDS.map((n, i) => <button key={n} type="button" className={`chip ${look.build === i ? 'on' : ''}`} onClick={() => set({ build: i })}>{n}</button>)}</div></div>
          </div>
        )}
      </div>
    </div>
  );
}

/** O personagem do jogador, vestido e com o humor do momento (cabeçalhos, celular, jogo ao vivo). */
export function SelfAvatar({ size = 44, crop = 'head', pose = 'idle', animate = false }: { size?: number; crop?: 'full' | 'head'; pose?: AvatarPose; animate?: boolean }) {
  const g = useGame((s) => s.game)!;
  const c = g.character;
  const v = characterView(g);
  return <CharacterAvatar avatar={c.avatar} gender={c.gender} clubId={c.clubId} mood={v.mood} outfit={v.outfit} cap={v.cap} scarf={v.scarf} pose={pose} size={size} crop={crop} animate={animate} />;
}
