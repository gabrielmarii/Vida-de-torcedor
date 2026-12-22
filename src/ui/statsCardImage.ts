import type { StatsCardData } from '../engine/statsCard';

const W = 1080, H = 1350;
const FORM = { V: '#1f8a4c', E: '#b58a1b', D: '#b3342f' } as const;

export function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
export function fit(c: CanvasRenderingContext2D, t: string, max: number, size: number, weight = 700) {
  let s = size;
  do { c.font = `${weight} ${s}px system-ui, sans-serif`; s -= 2; } while (c.measureText(t).width > max && s > 14);
}

/** Desenha o cartão em canvas (1080x1350) — sem dependências externas. */
export function drawStatsCard(d: StatsCardData): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, d.colors[0]); g.addColorStop(0.55, '#14090c'); g.addColorStop(1, '#0b0709');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,.06)';
  for (let i = -H; i < W; i += 90) { c.save(); c.translate(i, 0); c.rotate(0.5); c.fillRect(0, 0, 36, H * 2); c.restore(); }
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#fff'; fit(c, d.title.toUpperCase(), 720, 84, 900); c.fillText(d.title.toUpperCase(), 70, 150);
  c.fillStyle = d.colors[1] === '#111111' ? '#f6c400' : d.colors[1]; c.fillRect(70, 176, 160, 8);
  c.fillStyle = 'rgba(255,255,255,.85)'; c.font = '600 38px system-ui, sans-serif';
  c.fillText(`${d.club} · ${d.season}`, 70, 238);
  c.fillStyle = 'rgba(255,255,255,.6)'; c.font = '500 32px system-ui, sans-serif'; c.fillText(d.owner, 70, 284);
  // escudo simples com a sigla
  c.beginPath(); c.arc(W - 150, 190, 82, 0, Math.PI * 2); c.fillStyle = d.colors[0]; c.fill();
  c.lineWidth = 10; c.strokeStyle = d.colors[1]; c.stroke();
  c.fillStyle = '#fff'; c.textAlign = 'center'; fit(c, d.short, 110, 52, 900); c.fillText(d.short, W - 150, 208); c.textAlign = 'left';
  // tiles 2 colunas
  const tw = 460, th = 170, gx = 30, gy = 22, x0 = 70, y0 = 330;
  d.tiles.forEach((t, i) => {
    const x = x0 + (i % 2) * (tw + gx), y = y0 + Math.floor(i / 2) * (th + gy);
    rr(c, x, y, tw, th, 28); c.fillStyle = 'rgba(0,0,0,.42)'; c.fill();
    c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.14)'; c.stroke();
    c.fillStyle = 'rgba(255,255,255,.65)'; c.font = '600 28px system-ui, sans-serif'; c.fillText(t.label, x + 28, y + 50);
    c.fillStyle = '#fff'; fit(c, t.value, tw - 56, 68, 800); c.fillText(t.value, x + 28, y + 112);
    if (t.sub) { c.fillStyle = 'rgba(255,255,255,.55)'; fit(c, t.sub, tw - 56, 24, 500); c.fillText(t.sub, x + 28, y + 150); }
  });
  // forma
  const fy = y0 + 4 * (th + gy) + 30;
  c.fillStyle = 'rgba(255,255,255,.7)'; c.font = '600 28px system-ui, sans-serif'; c.fillText('Últimos jogos que vi', 70, fy);
  d.form.forEach((f, i) => {
    const cx = 100 + i * 70; c.beginPath(); c.arc(cx, fy + 56, 26, 0, Math.PI * 2); c.fillStyle = FORM[f]; c.fill();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '800 26px system-ui, sans-serif'; c.fillText(f, cx, fy + 66); c.textAlign = 'left';
  });
  if (!d.form.length) { c.fillStyle = 'rgba(255,255,255,.4)'; c.font = '500 26px system-ui, sans-serif'; c.fillText('Ainda sem jogos vistos', 70, fy + 60); }
  c.fillStyle = 'rgba(255,255,255,.5)'; c.font = '600 28px system-ui, sans-serif'; c.textAlign = 'center';
  c.fillText('⚽ ' + d.footer, W / 2, H - 50); c.textAlign = 'left';
  return cv;
}

/** Compartilha (Web Share) ou baixa a imagem. Retorna o modo usado. */
export const shareStatsCard = (d: StatsCardData) => shareCanvas(drawStatsCard(d), d.title, `${d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${d.season.replace(/\W+/g, '')}.png`);

/** Compartilha ou baixa qualquer canvas como PNG. */
export async function shareCanvas(cv: HTMLCanvasElement, title: string, name: string): Promise<'compartilhado' | 'baixado'> {
  const blob: Blob = await new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('png'))), 'image/png'));
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (x: unknown) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title }); return 'compartilhado'; } catch (e) { if ((e as Error).name === 'AbortError') return 'compartilhado'; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'baixado';
}
