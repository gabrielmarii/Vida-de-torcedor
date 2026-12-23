/** Cores da tela inicial nova a partir das cores do clube (vale para qualquer time do jogo). */
export interface ClubPalette {
  /** cor viva: faixa do topo, botão principal, sua linha na tabela */
  accent: string;
  /** texto sobre a cor viva */
  onAccent: string;
  /** cor viva escurecida o bastante para texto branco (faixa do topo no tema escuro) */
  top: string;
  /** base da tela, painéis e abas no tema escuro */
  deep: string;
  panel: string;
  mid: string;
  /** clube preto e branco: a cor viva vem do escudo */
  neutral: boolean;
}

/** Alvinegros: a cor que dá vida está no escudo, não nas duas cores principais. */
const CREST_ACCENT: Record<string, string> = {
  corinthians: '#d3121d', vasco: '#d3121d', 'atletico-mg': '#f2b807', botafogo: '#f2b807', santos: '#d9a514',
};
const DEFAULT_ACCENT = '#d9a514';
const WHITE = [255, 255, 255];

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c: number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v * (1 - t) + b[i] * t);
const sat = (c: number[]) => { const hi = Math.max(...c); return hi ? (hi - Math.min(...c)) / hi : 0; };
const lum = (c: number[]) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
/** Contraste entre duas cores (WCAG). */
export const contrast = (a: string, b: string) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

export function clubPalette(colors: readonly string[], clubId = ''): ClubPalette {
  const own = colors.map(rgb).find((c) => sat(c) > 0.35 && Math.max(...c) > 60);
  const main = own ?? rgb(CREST_ACCENT[clubId] ?? DEFAULT_ACCENT);
  const accent = hex(main);
  const onAccent = contrast(accent, '#ffffff') >= 4 ? '#ffffff' : '#14161a';
  let top = main;
  while (contrast(hex(top), hex(WHITE)) < 4.6) top = mix(top, [10, 12, 18], 0.08);
  const base = own ? mix(top, [20, 24, 34], 0.72) : [32, 36, 44];
  return { accent, onAccent, top: hex(top), deep: hex(base), panel: hex(mix(base, own ? top : WHITE, own ? 0.3 : 0.085)), mid: hex(mix(base, own ? top : WHITE, own ? 0.55 : 0.17)), neutral: !own };
}
