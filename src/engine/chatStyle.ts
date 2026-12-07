// Jeito de digitar de cada pessoa no Resenha: abreviações, risada própria,
// erro de digitação com correção, mensagens em sequência, áudio e figurinha.
// Tudo determinístico por pessoa (o "estilo" não muda de um dia pro outro).

import { hashSeed } from './rng';
import { ageAt } from './time';
import type { ChatMedia, GameState, Person } from './types';
import type { Rng } from './rng';

export interface Style {
  /** começa as frases em minúscula */
  lower: boolean;
  /** vc, tb, pq, blz... */
  abbr: boolean;
  /** tira os acentos */
  noAccent: boolean;
  /** chance de errar uma palavra (e corrigir depois com *) */
  typo: number;
  laugh: 'kkkk' | 'KKKKK' | 'kkkkkkk' | 'rsrs' | 'haha' | 'kkk';
  /** 0 = quase nunca usa emoji, 1 = enche de emoji */
  emoji: number;
  /** chance de quebrar a resposta em várias mensagens */
  burst: number;
  /** chance de mandar áudio quando o texto é longo */
  audio: number;
  /** chance de mandar figurinha de reação */
  sticker: number;
  /** pontua certinho, frases completas */
  formal: boolean;
  /** GRITA quando está animado */
  shout: boolean;
}

const LAUGHS: Style['laugh'][] = ['kkkk', 'KKKKK', 'kkkkkkk', 'rsrs', 'haha', 'kkk'];
const ELDER = new Set(['mae', 'pai', 'avo', 'tio']);

export function styleOf(s: GameState, p: Person | undefined, boss = false): Style {
  if (boss || !p) return { lower: false, abbr: false, noAccent: false, typo: 0.01, laugh: 'haha', emoji: 0.1, burst: 0.1, audio: 0, sticker: 0, formal: true, shout: false };
  const h = hashSeed('estilo', p.id);
  const bit = (n: number) => ((h >>> n) & 15) / 15; // 0..1 estável por pessoa
  const elder = ELDER.has(p.role) || ageAt(p.birth, s.now) >= 50;
  const young = ageAt(p.birth, s.now) < 32;
  const partner = p.role === 'parceiro';
  return {
    lower: !elder && bit(1) > (young ? 0.35 : 0.6),
    abbr: !elder && bit(5) > (young ? 0.3 : 0.65),
    noAccent: !elder && bit(9) > 0.7,
    typo: elder ? 0.16 : 0.03 + bit(13) * 0.08,
    laugh: elder ? 'haha' : LAUGHS[h % LAUGHS.length],
    emoji: elder ? 0.7 + bit(3) * 0.3 : partner ? 0.8 : 0.15 + bit(7) * 0.75,
    burst: elder ? 0.05 : partner ? 0.5 : 0.25 + bit(11) * 0.45,
    audio: elder ? 0.32 : partner ? 0.12 : 0.03 + bit(15) * 0.1,
    sticker: elder ? 0.05 : 0.1 + bit(2) * 0.2,
    formal: elder,
    shout: !elder && bit(6) > 0.8,
  };
}

const ABBR: [RegExp, string][] = [
  [/(?<![\p{L}])vocês(?![\p{L}])/giu, 'vcs'], [/(?<![\p{L}])você(?![\p{L}])/giu, 'vc'], [/(?<![\p{L}])também(?![\p{L}])/giu, 'tb'], [/(?<![\p{L}])porque(?![\p{L}])/giu, 'pq'], [/(?<![\p{L}])beleza(?![\p{L}])/giu, 'blz'], [/(?<![\p{L}])valeu(?![\p{L}])/giu, 'vlw'],
  [/(?<![\p{L}])muito(?![\p{L}])/giu, 'mt'], [/(?<![\p{L}])estou(?![\p{L}])/giu, 'tô'], [/(?<![\p{L}])está(?![\p{L}])/giu, 'tá'], [/(?<![\p{L}])comigo(?![\p{L}])/giu, 'cmg'], [/(?<![\p{L}])hoje(?![\p{L}])/giu, 'hj'], [/(?<![\p{L}])não(?![\p{L}])/giu, 'n'], [/(?<![\p{L}])quando(?![\p{L}])/giu, 'qnd'],
  [/(?<![\p{L}])falou(?![\p{L}])/giu, 'flw'], [/(?<![\p{L}])obrigado(?![\p{L}])/giu, 'obg'],
];

const strip = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '');
const EMOJI = /\p{Extended_Pictographic}️?/gu;

export function matchCase(from: string, to: string) { return from[0] === from[0].toUpperCase() && from[0] !== from[0].toLowerCase() ? to[0].toUpperCase() + to.slice(1) : to; }

/** Aplica o jeito de digitar da pessoa a uma frase pronta. */
export function stylize(text: string, st: Style, r: Rng, mood = 0): string {
  let t = text;
  // risada própria
  t = t.replace(/[Kk]{3,}/g, () => {
    const base = st.laugh;
    if (base === 'rsrs' || base === 'haha') return base;
    return r.chance(0.5) ? base : base + base.slice(0, r.int(0, 2));
  });
  if (st.abbr) for (const [rx, to] of ABBR) t = t.replace(rx, (m) => (to === 'n' && r.chance(0.5) ? m : matchCase(m, to)));
  if (st.noAccent && r.chance(0.8)) t = strip(t);
  // emojis: quem não curte tira, quem adora põe
  if (st.emoji < 0.35 && r.chance(0.7)) t = t.replace(EMOJI, '').replace(/\s{2,}/g, ' ').trim();
  else if (st.emoji > 0.8 && !EMOJI.test(t) && t.length < 80 && r.chance(0.4)) t += ' ' + r.pick(mood < -8 ? ['😕', '🙁'] : ['😊', '😉', '🙏']);
  EMOJI.lastIndex = 0;
  // pontuação
  if (st.formal) { if (!/[.!?…]$|\p{Extended_Pictographic}$/u.test(t)) t += '.'; }
  else t = t.replace(/([^.])\.$/, '$1');
  if (st.lower && /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]/.test(t) && !/^(Deus|Brasil)/.test(t)) t = t[0].toLowerCase() + t.slice(1);
  if (st.shout && (t.match(/!/g)?.length ?? 0) >= 2 && r.chance(0.5)) t = t.toUpperCase();
  if (st.abbr && r.chance(0.3)) t = t.replace(/^(Oi|Opa|Ei|oi|opa|ei)\b/, (m) => m + m[m.length - 1].repeat(r.int(1, 3)));
  return t;
}

/** Troca duas letras de uma palavra. Devolve o texto com o erro e a palavra certa (para "*certa"). */
export function withTypo(t: string, r: Rng): { text: string; fix: string } | null {
  const words = [...t.matchAll(/[A-Za-zÀ-ÿ]{5,}/g)];
  if (!words.length) return null;
  const w = r.pick(words);
  const i = r.int(1, w[0].length - 3);
  const bad = w[0].slice(0, i) + w[0][i + 1] + w[0][i] + w[0].slice(i + 2);
  if (bad === w[0]) return null;
  return { text: t.slice(0, w.index!) + bad + t.slice(w.index! + w[0].length), fix: '*' + w[0].toLowerCase() };
}

export interface OutMsg { text: string; media?: ChatMedia; /** o que ela digita até mandar (ms) */ typeMs: number; /** pausa antes de começar a digitar (ms) */ gapMs: number }

/** Tempo que alguém leva digitando (varia com o tamanho). */
export const typeTime = (text: string, r: Rng) => Math.max(900, Math.min(7000, text.length * r.int(38, 70)));


/** Quebra uma resposta em mensagens separadas, com erro de digitação, áudio e figurinha. */
export function shape(lines: string[], st: Style, r: Rng, opts: { mood: number; canAudio: boolean; sticker?: string; allowTypo?: boolean }): OutMsg[] {
  const out: OutMsg[] = [];
  const parts: string[] = [];
  for (const raw of lines) {
    const t = stylize(raw, st, r, opts.mood);
    const sentences = t.length > 42 ? t.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚa-z¿¡])/) : [t];
    if (sentences.length > 1 && r.chance(st.burst)) parts.push(...sentences.slice(0, 3).map((x) => x.replace(/\.$/, '')), ...(sentences.length > 3 ? [sentences.slice(3).join(' ')] : []));
    else parts.push(t);
  }
  const joined = parts.join(' ');
  // áudio: texto longo de quem curte mandar áudio
  if (opts.canAudio && joined.length > 70 && r.chance(st.audio)) {
    const secs = Math.max(4, Math.min(58, Math.round(joined.length / 13) + r.int(0, 4)));
    out.push({ text: joined.replace(EMOJI, '').trim() || joined, media: { kind: 'audio', secs }, typeMs: secs * 330, gapMs: r.int(600, 1800) });
  } else {
    parts.forEach((t, i) => {
      let text = t;
      let fix: string | null = null;
      if (opts.allowTypo !== false && i === 0 && t.length > 14 && r.chance(st.typo)) {
        const ty = withTypo(t, r);
        if (ty) { text = ty.text; fix = ty.fix; }
      }
      out.push({ text, typeMs: typeTime(text, r), gapMs: i === 0 ? 0 : r.int(500, 2200) });
      if (fix) out.push({ text: fix, typeMs: 700, gapMs: r.int(300, 900) });
    });
  }
  if (opts.sticker) out.push({ text: opts.sticker, media: { kind: 'sticker', emoji: opts.sticker }, typeMs: 500, gapMs: r.int(500, 1500) });
  return out;
}

export function previewOf(m: { text: string; media?: ChatMedia }) {
  if (!m.media) return m.text;
  if (m.media.kind === 'audio') return `🎤 Áudio (${Math.floor(m.media.secs / 60)}:${String(m.media.secs % 60).padStart(2, '0')})`;
  if (m.media.kind === 'sticker') return `${m.media.emoji} Figurinha`;
  if (m.media.kind === 'pix') return `💸 Pix de R$ ${m.media.amount.toFixed(2).replace('.', ',')}`;
  if (m.media.kind === 'presente') return `🎁 ${m.media.name}`;
  return `📷 Foto`;
}

// ---------- Assuntos que a pessoa lembra ----------

const TOPICS: [string, RegExp, string][] = [
  ['saude', /(doente|gripe|gripad|febre|dor de|virose|resfriad|tosse|machucou|machuquei|lesao)/, 'saúde'],
  ['trampo', /(trampo|trabalho|chefe|reuniao|prazo|demiss|promocao|aumento|entrevista)/, 'trabalho'],
  ['estudo', /(prova|faculdade|tcc|estudar|curso|vestibular|concurso)/, 'estudos'],
  ['viagem', /(viagem|viajar|viajo|passagem|hotel|aviao|rodoviaria)/, 'viagem'],
  ['grana', /(sem grana|to duro|to liso|apertad|divida|conta atrasada|endividad)/, 'grana'],
  ['humor', /(triste|cansad|estressad|ansios|deprimid|sozinh|chateado|desanimad|sem animo)/, 'humor'],
  ['casa', /(mudanca|me mudar|apartamento|aluguel|casa nova|reforma)/, 'moradia'],
  ['carro', /(carro|moto|oficina|multa|ipva)/, 'carro'],
];

/** Guarda assuntos pessoais que você mencionou, para a pessoa puxar de novo depois. */
export function detectTopics(n: string): { k: string; label: string }[] {
  return TOPICS.filter(([, rx]) => rx.test(n)).map(([k, , label]) => ({ k, label }));
}

export const FOLLOW_UP: Record<string, string[]> = {
  saude: ['E aí, melhorou? Fiquei pensando em você', 'Já tá se sentindo melhor? Se cuida, hein', 'Conseguiu descansar? Tava preocupado(a) com aquela história de saúde'],
  trampo: ['E o trampo, como ficou aquilo que você me contou?', 'Resolveu a situação lá no trabalho?', 'Aquilo do serviço, deu certo?'],
  estudo: ['E os estudos, como tão? Lembrei de você', 'Aquela prova/entrega que você falou, como foi?', 'Tá conseguindo estudar? Força aí'],
  viagem: ['E a viagem, saiu do papel ou ainda tá só no planejamento?', 'Conseguiu organizar aquela viagem?', 'Já fechou a viagem que você falou?'],
  grana: ['Tá mais folgado(a) agora? Lembrei que você tava apertado(a)', 'As contas deram uma aliviada?', 'Se precisar de ajuda com a grana, fala comigo'],
  humor: ['Tava pensando em você... melhorou o astral?', 'Como você tá se sentindo hoje, de verdade?', 'Você falou que tava meio pra baixo. Tá melhor?'],
  casa: ['E a história da casa, resolveu?', 'Como tá a questão da moradia?'],
  carro: ['E o carro, deu tudo certo?', 'Resolveu o perrengue do carro?'],
};

export const LATE_OPENERS = ['foi mal, só vi agora 😅', 'desculpa a demora, tava na correria', 'vi tarde, me perdoa', 'caiu o app aqui e só agora vi', 'tava sem celular, mals'];

export const STICKER: Record<string, string[]> = {
  riso: ['😂', '💀', '🤣'], carinho: ['🥰', '❤️', '😘'], vitoria: ['🔥', '🏆', '🙌'], derrota: ['😭', '🤦', '😮‍💨'],
  zoa: ['🤡', '😈', '🐔'], ok: ['👍', '🤝', '🫡'], festa: ['🎉', '🥳', '🍻'], susto: ['😳', '🙈', '😱'],
};
