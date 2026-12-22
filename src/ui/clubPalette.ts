/** Cores da tela inicial nova a partir das cores do clube (vale para qualquer time do jogo). */
export interface ClubPalette {
  /** cor que tinge as fotos em preto e branco; neutra para clubes alvinegros */
  tint: string;
  /** fundo dos painéis */
  deep: string;
  /** abas apagadas e cartões em destaque */
  mid: string;
  neutral: boolean;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c: number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v * (1 - t) + b[i] * t);
const sat = (c: number[]) => { const hi = Math.max(...c); return hi ? (hi - Math.min(...c)) / hi : 0; };
const lum = (c: number[]) => (c[0] * 299 + c[1] * 587 + c[2] * 114) / 1000;

export function clubPalette(colors: readonly string[]): ClubPalette {
  const main = colors.map(rgb).find((c) => sat(c) > 0.35 && Math.max(...c) > 60);
  if (!main) return { tint: '#8b8f96', deep: '#0b0c0e', mid: '#2a2d32', neutral: true };
  // cor clara (amarelo, celeste) escurece mais para o texto branco continuar legível
  const l = lum(main);
  return { tint: hex(main), deep: hex(mix(main, [4, 5, 9], 0.86)), mid: hex(mix(main, [4, 5, 9], l > 150 ? 0.62 : l > 90 ? 0.45 : 0.25)), neutral: false };
}
