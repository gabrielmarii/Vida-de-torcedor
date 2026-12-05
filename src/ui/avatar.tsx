import { useId, useState } from 'react';
import { clubById } from '../data/clubs';
import { EYE_COLORS, HAIR_COLORS, SKIN_TONES, defaultLook, kitOf, type Mood } from '../engine/character';
import type { Avatar, AvatarLook } from '../engine/types';

export type AvatarOutfit = 'casual' | 'social' | 'novo' | 'camisa-1' | 'camisa-2' | 'camisa-retro' | 'pijama';
export type AvatarPose = 'idle' | 'cheer' | 'sad';

export interface CharacterAvatarProps {
  avatar: Pick<Avatar, 'skin'> & { look?: AvatarLook; emoji?: string };
  gender?: 'm' | 'f' | 'x';
  clubId: string;
  mood?: Mood;
  outfit?: AvatarOutfit;
  cap?: boolean;
  scarf?: boolean;
  pose?: AvatarPose;
  size?: number;
  crop?: 'full' | 'head';
  animate?: boolean;
  seed?: number;
  className?: string;
  title?: string;
}

const shade = (hex: string, amt: number) => {
  const n = (i: number) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 + amt))));
  return `#${[1, 3, 5].map((i) => n(i).toString(16).padStart(2, '0')).join('')}`;
};
const CASUAL = ['#3b6ea5', '#4a8a5c', '#a8553a', '#6a5aa8', '#c9a23c', '#4c4c58'];

/** Boneco desenhado em SVG: leve, offline e animado só com CSS (respeita prefers-reduced-motion). */
export function CharacterAvatar({ avatar, gender = 'm', clubId, mood = 'normal', outfit = 'casual', cap = false, scarf = false, pose = 'idle', size = 160, crop = 'full', animate = true, seed = 0, className = '', title }: CharacterAvatarProps) {
  const uid = useId().replace(/:/g, '');
  const [poke, setPoke] = useState(0);
  const look = avatar.look ?? defaultLook(gender, avatar.emoji);
  const skin = SKIN_TONES[avatar.skin] ?? SKIN_TONES[2];
  const skinD = shade(skin, -0.14);
  const skinL = shade(skin, 0.06);
  const hair = HAIR_COLORS[look.hairColor]?.hex ?? '#3a2316';
  const hairD = shade(hair, -0.25);
  const iris = EYE_COLORS[look.eyes]?.hex ?? '#4a2c17';
  const club = clubById(clubId);
  const cheer = pose === 'cheer' || mood === 'torcendo';
  const sleeping = mood === 'dormindo';
  const sad = pose === 'sad' || mood === 'triste';
  const l = [38, 30, 20][look.build] ?? 30;
  const r = 200 - l;
  const bodyPath = `M${l} 240 C${l} 192 ${l + 30} 170 100 170 C${r - 30} 170 ${r} 192 ${r} 240 Z`;
  const viewBox = crop === 'head' ? '40 16 120 138' : '0 0 200 240';
  const h = crop === 'head' ? size * (138 / 120) : size * 1.2;

  // roupa
  const kit = outfit === 'camisa-1' || outfit === 'camisa-2' || outfit === 'camisa-retro' ? kitOf(clubId, outfit) : null;
  const tee = CASUAL[(look.hairColor * 3 + look.hairStyle + seed) % CASUAL.length];
  const shirtFill = kit ? kit.body : outfit === 'social' ? '#2b3446' : outfit === 'novo' ? '#2f4b73' : outfit === 'pijama' ? '#5a6dbd' : tee;

  const brow = (() => {
    if (cheer) return ['M74 83 Q84 77 94 83', 'M106 83 Q116 77 126 83'];
    if (mood === 'estressado') return ['M74 83 L94 90', 'M106 90 L126 83'];
    if (sad || mood === 'doente' || mood === 'cansado') return ['M74 91 L94 85', 'M106 85 L126 91'];
    return ['M74 88 Q84 83 94 88', 'M106 88 Q116 83 126 88'];
  })();
  const browW = [2.8, 4.4, 1.9][look.brows] ?? 2.8;

  const mouth = (() => {
    if (cheer) return <><ellipse cx="100" cy="131" rx="11" ry="9" fill="#5a1520" /><ellipse cx="100" cy="136" rx="6" ry="3.4" fill="#d8545e" /><path d="M90 124 Q100 128 110 124 L110 126 Q100 130 90 126Z" fill="#fff" /></>;
    if (sleeping) return <path d="M92 129 Q100 133 108 129" fill="none" stroke="#6b2d2d" strokeWidth="2.6" strokeLinecap="round" />;
    switch (mood) {
      case 'feliz': return <path d="M86 126 Q100 142 114 126" fill="none" stroke="#6b2d2d" strokeWidth="3" strokeLinecap="round" />;
      case 'triste': return <path d="M88 135 Q100 124 112 135" fill="none" stroke="#6b2d2d" strokeWidth="3" strokeLinecap="round" />;
      case 'estressado': return <path d="M87 131 Q93 126 99 131 T111 131" fill="none" stroke="#6b2d2d" strokeWidth="2.8" strokeLinecap="round" />;
      case 'faminto': return <ellipse cx="100" cy="131" rx="6.5" ry="4.5" fill="#5a1520" />;
      case 'doente': return <path d="M90 132 Q95 128 100 132 T110 132" fill="none" stroke="#6b2d2d" strokeWidth="2.6" strokeLinecap="round" />;
      case 'cansado': return <path d="M92 131 L108 131" stroke="#6b2d2d" strokeWidth="2.8" strokeLinecap="round" />;
      default: return <path d="M90 128 Q100 133 110 128" fill="none" stroke="#6b2d2d" strokeWidth="2.8" strokeLinecap="round" />;
    }
  })();

  const hs = look.hairStyle;
  const HairBack = () => {
    if (hs === 4) return <path d="M50 100 C38 36 162 36 150 100 L158 184 C142 196 126 178 126 150 L74 150 C74 178 58 196 42 184 Z" fill={hair} />;
    if (hs === 9) return <path d="M52 98 C40 38 160 38 148 98 C158 120 156 150 146 160 C138 150 130 140 126 130 L74 130 C70 140 62 150 54 160 C44 150 42 120 52 98Z" fill={hair} />;
    if (hs === 6) return <ellipse cx="100" cy="68" rx="60" ry="48" fill={hair} />;
    if (hs === 5) return <path d="M136 66 C174 56 184 112 160 148 C160 124 150 104 138 92Z" fill={hair} />;
    if (hs === 8) return <circle cx="100" cy="30" r="17" fill={hair} />;
    return null;
  };
  const HairFront = () => {
    const curto = 'M56 98 C50 52 80 36 100 36 C122 36 150 52 144 98 C140 80 128 66 100 66 C74 66 60 80 56 98 Z';
    switch (hs) {
      case 0: case 5: case 8: return <path d={curto} fill={hair} />;
      case 1: return <path d="M58 94 C56 60 80 48 100 48 C120 48 144 60 142 94 C136 76 124 68 100 68 C76 68 64 76 58 94 Z" fill={hair} opacity=".5" />;
      case 2: return <><path d="M54 100 C44 50 82 30 108 33 C138 36 154 58 146 100 C142 82 134 68 112 64 C92 70 72 66 58 84 Z" fill={hair} /><path d="M108 36 C100 46 92 56 84 64" stroke={hairD} strokeWidth="2" fill="none" /></>;
      case 3: return <g fill={hair}><circle cx="62" cy="72" r="22" /><circle cx="84" cy="52" r="25" /><circle cx="110" cy="48" r="25" /><circle cx="132" cy="58" r="22" /><circle cx="144" cy="80" r="17" /><circle cx="56" cy="94" r="11" /><circle cx="146" cy="94" r="11" /></g>;
      case 4: case 9: return <path d="M56 100 C48 50 80 34 100 34 C126 34 152 52 144 100 C142 78 128 64 106 62 C90 74 68 74 58 100 Z" fill={hair} />;
      case 6: return <path d="M60 92 C62 70 80 62 100 62 C120 62 138 70 140 92 C130 78 118 74 100 74 C82 74 70 78 60 92Z" fill={hair} />;
      default: return <ellipse cx="86" cy="62" rx="14" ry="6" fill="#fff" opacity=".16" transform="rotate(-20 86 62)" />;
    }
  };

  const mustache = <path d="M84 122 Q100 115 116 122 Q108 128 100 125 Q92 128 84 122Z" fill={hair} />;
  const beard = (() => {
    switch (look.beard) {
      case 1: return <path d="M60 108 C60 140 76 150 100 150 C124 150 140 140 140 108 C130 124 118 132 100 132 C82 132 70 124 60 108Z" fill={hair} opacity=".3" />;
      case 2: return <><path d="M58 104 C56 148 76 158 100 158 C124 158 144 148 142 104 C138 124 126 128 114 135 L86 135 C74 128 62 124 58 104Z" fill={hair} />{mustache}</>;
      case 3: return <><path d="M91 133 C91 147 109 147 109 133 C105 138 95 138 91 133Z" fill={hair} /><ellipse cx="100" cy="144" rx="9" ry="9" fill={hair} />{mustache}</>;
      case 4: return mustache;
      default: return null;
    }
  })();

  const glasses = (() => {
    if (look.glasses === 1) return <g fill="rgba(255,255,255,.14)" stroke="#2b2b33" strokeWidth="2.6"><circle cx="84" cy="100" r="11.5" /><circle cx="116" cy="100" r="11.5" /><path d="M95.5 99 Q100 96 104.5 99" fill="none" /></g>;
    if (look.glasses === 2) return <g fill="rgba(255,255,255,.14)" stroke="#2b2b33" strokeWidth="2.6"><rect x="72" y="91" width="24" height="19" rx="5" /><rect x="104" y="91" width="24" height="19" rx="5" /><path d="M96 98 L104 98" fill="none" /></g>;
    if (look.glasses === 3) return <g><rect x="71" y="91" width="26" height="19" rx="6" fill="#15151b" /><rect x="103" y="91" width="26" height="19" rx="6" fill="#15151b" /><path d="M97 97 L103 97" stroke="#15151b" strokeWidth="3" /><path d="M76 95 L84 95" stroke="#fff" strokeOpacity=".4" strokeWidth="2" strokeLinecap="round" /></g>;
    return null;
  })();

  const hatColor = club.colors[0] === '#111111' ? '#1f1f24' : club.colors[0];
  const hat = cap ? (
    <g>
      <path d="M55 74 C50 24 150 24 145 74 Q100 60 55 74Z" fill={hatColor} />
      <path d="M52 72 Q100 88 148 72 Q146 80 100 84 Q54 80 52 72Z" fill={shade(hatColor, -0.28)} />
      <circle cx="100" cy="50" r="6" fill={club.colors[1]} opacity=".9" />
    </g>
  ) : null;

  const scarfEl = scarf ? (
    <g>
      <path d="M64 162 Q100 186 136 162 L142 182 Q100 204 58 182Z" fill={club.colors[0] === '#111111' ? '#26262c' : club.colors[0]} />
      <path d="M70 168 L66 184 M88 176 L86 192 M112 176 L114 192 M130 168 L134 184" stroke={club.colors[1]} strokeWidth="5" strokeLinecap="butt" />
      <path d="M114 178 L132 220 L114 224 L104 186Z" fill={club.colors[0] === '#111111' ? '#26262c' : club.colors[0]} />
      <path d="M110 200 L126 196 M112 210 L129 206" stroke={club.colors[1]} strokeWidth="4" />
    </g>
  ) : null;

  const outfitDetail = (() => {
    if (kit) {
      const stripe = kit.stripe ?? kit.trim;
      return (
        <g clipPath={`url(#cl${uid})`}>
          {kit.pattern === 'vstripes' && [52, 76, 100, 124, 148].map((x) => <rect key={x} x={x - 5} y="160" width="10" height="90" fill={stripe} />)}
          {kit.pattern === 'hoops' && [186, 206, 226].map((y) => <rect key={y} x="0" y={y} width="200" height="10" fill={stripe} />)}
          {kit.pattern === 'sash' && <path d="M40 180 L70 170 L180 250 L150 250Z" fill={stripe} />}
          <path d="M80 170 L100 194 L120 170" fill="none" stroke={kit.trim} strokeWidth="6" strokeLinejoin="round" />
          <circle cx="122" cy="204" r="6.5" fill={kit.trim} stroke={shade(kit.body, -0.4)} strokeWidth="1.4" />
          <rect x="52" y="214" width="10" height="26" fill={kit.trim} opacity=".35" />
        </g>
      );
    }
    if (outfit === 'social') return <><path d="M84 170 L100 218 L116 170Z" fill="#f2f4f8" /><path d="M84 170 L96 184 L88 188Z M116 170 L104 184 L112 188Z" fill="#dfe4ee" /><path d="M97 182 L103 182 L106 212 L100 222 L94 212Z" fill={club.colors[0] === '#111111' ? '#7a1f3d' : club.colors[0]} /></>;
    if (outfit === 'novo') return <><path d="M86 170 L100 222 L114 170 Z" fill="#efe6d6" /><path d="M100 188 L100 240" stroke="#9fb7d6" strokeWidth="2" /><path d="M64 190 L64 240 M136 190 L136 240" stroke="#1f3350" strokeWidth="2" opacity=".6" /></>;
    if (outfit === 'pijama') return <g fill="#f3e6a1"><circle cx="60" cy="206" r="3" /><circle cx="84" cy="224" r="2.4" /><circle cx="120" cy="212" r="3" /><circle cx="142" cy="230" r="2.4" /><circle cx="100" cy="200" r="2" /></g>;
    return <path d="M82 170 Q100 188 118 170" fill="none" stroke={shade(tee, -0.25)} strokeWidth="5" strokeLinecap="round" />;
  })();

  const armsUp = cheer && pose !== 'sad';
  const sleeve = shirtFill;
  const arms = armsUp ? (
    <g strokeLinecap="round" fill="none">
      <g className="av-arm-l"><path d={`M${l + 14} 214 Q${l - 18} 168 ${l - 8} 104`} stroke={sleeve} strokeWidth="24" /><path d={`M${l - 14} 160 Q${l - 12} 132 ${l - 8} 106`} stroke={skin} strokeWidth="20" /><circle cx={l - 8} cy="98" r="12" fill={skin} stroke="none" /></g>
      <g className="av-arm-r"><path d={`M${r - 14} 214 Q${r + 18} 168 ${r + 8} 104`} stroke={sleeve} strokeWidth="24" /><path d={`M${r + 14} 160 Q${r + 12} 132 ${r + 8} 106`} stroke={skin} strokeWidth="20" /><circle cx={r + 8} cy="98" r="12" fill={skin} stroke="none" /></g>
    </g>
  ) : null;

  const tired = mood === 'cansado' || mood === 'doente';
  const eyes = sleeping ? (
    <g fill="none" stroke="#2a1a14" strokeWidth="2.6" strokeLinecap="round"><path d="M76 100 Q84 106 92 100" /><path d="M108 100 Q116 106 124 100" /></g>
  ) : (
    <g className="av-eyes">
      {[84, 116].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="100" rx="8.4" ry={cheer ? 6.6 : 5.6} fill="#fff" />
          <circle cx={x + (sad ? 0 : 0.6)} cy={sad ? 101.5 : 100.4} r="4.3" fill={iris} />
          <circle cx={x + (sad ? 0 : 0.6)} cy={sad ? 101.5 : 100.4} r="2" fill="#0d0907" />
          <circle cx={x + 2} cy="98.2" r="1.3" fill="#fff" />
          {tired && <path d={`M${x - 9} 99.6 A9 6 0 0 1 ${x + 9} 99.6 Z`} fill={skin} />}
          {tired && <path d={`M${x - 9} 99.6 L${x + 9} 99.6`} stroke={skinD} strokeWidth="1.6" />}
        </g>
      ))}
    </g>
  );

  return (
    <svg
      style={crop === 'head' ? { overflow: 'hidden' } : undefined}
      className={`char-av pose-${pose} mood-${mood} ${animate ? 'anim' : ''} ${className}`}
      viewBox={viewBox}
      width={size}
      height={h}
      role="img"
      aria-label={title ?? 'Seu personagem'}
      onClick={() => animate && setPoke((p) => p + 1)}
    >
      <defs><clipPath id={`cl${uid}`}><path d={bodyPath} /></clipPath></defs>
      <g className={poke ? 'av-all poked' : 'av-all'} key={poke}>
        <g className={animate ? 'av-bob' : ''}>
          <HairBack />
          {arms}
          <path d={bodyPath} fill={shirtFill} />
          {outfitDetail}
          <rect x="86" y="136" width="28" height="38" rx="10" fill={skinD} />
          {scarfEl}
          <g className={animate ? 'av-head' : ''}>
            <circle cx="60" cy="106" r="8.5" fill={skin} /><circle cx="140" cy="106" r="8.5" fill={skin} />
            <circle cx="60" cy="106" r="4" fill={skinD} opacity=".5" /><circle cx="140" cy="106" r="4" fill={skinD} opacity=".5" />
            <ellipse cx="100" cy="100" rx="41" ry="47" fill={skin} />
            <ellipse cx="86" cy="76" rx="22" ry="10" fill={skinL} opacity=".5" />
            {mood === 'doente' && <ellipse cx="100" cy="100" rx="41" ry="47" fill="#a8d8b0" opacity=".35" />}
            {(mood === 'feliz' || cheer) && <><circle cx="72" cy="116" r="7" fill="#e5707a" opacity=".32" /><circle cx="128" cy="116" r="7" fill="#e5707a" opacity=".32" /></>}
            {(mood === 'cansado' || mood === 'estressado') && <><ellipse cx="84" cy="109" rx="8" ry="2.6" fill="#5a3a5a" opacity=".22" /><ellipse cx="116" cy="109" rx="8" ry="2.6" fill="#5a3a5a" opacity=".22" /></>}
            <path d="M100 103 Q95 116 100 118" fill="none" stroke={skinD} strokeWidth="2.4" strokeLinecap="round" />
            {beard}
            {mouth}
            {eyes}
            <g fill="none" stroke={look.hairStyle === 7 ? hairD : shade(hair, -0.1)} strokeWidth={browW} strokeLinecap="round"><path d={brow[0]} /><path d={brow[1]} /></g>
            <HairFront />
            {glasses}
            {hat}
          </g>
          {mood === 'estressado' && <path className="av-sweat" d="M140 70 Q147 82 140 88 Q133 82 140 70Z" fill="#8fd3ff" />}
          {mood === 'doente' && <path className="av-sweat" d="M58 74 Q65 86 58 92 Q51 86 58 74Z" fill="#b9e8c6" />}
          {sleeping && <g className="av-zzz" fill="#cfd8ff" fontWeight="800" fontFamily="sans-serif"><text x="146" y="62" fontSize="22">Z</text><text x="162" y="44" fontSize="16">z</text><text x="174" y="30" fontSize="12">z</text></g>}
          {(mood === 'feliz' || cheer) && <g className="av-spark" fill="#ffd36a"><path d="M32 60 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z" /><path d="M168 76 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2z" /></g>}
        </g>
      </g>
    </svg>
  );
}
