import { clubById } from '../data/clubs';
import type { Yearbook } from '../engine/yearbook';
import { fit, rr } from './statsCardImage';

const W = 1080, H = 1920, X = 70, IW = W - X * 2;

/** Quebra o texto em até `max` linhas; a última ganha reticências se não couber. */
function lines(c: CanvasRenderingContext2D, t: string, w: number, max: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const word of t.split(' ')) {
    const next = cur ? `${cur} ${word}` : word;
    if (c.measureText(next).width <= w || !cur) { cur = next; continue; }
    out.push(cur); cur = word;
  }
  out.push(cur);
  if (out.length <= max) return out;
  let last = out[max - 1];
  while (c.measureText(`${last}…`).width > w && last.length) last = last.slice(0, -1);
  return [...out.slice(0, max - 1), `${last.trimEnd()}…`];
}

/** Retrospectiva da temporada em formato de story (1080x1920). */
export function drawYearbook(b: Yearbook, owner: string): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  const club = clubById(b.clubId);
  const accent = /^#(1{3,6}|0{3,6})$/.test(club.colors[1]) ? '#f6c400' : club.colors[1];
  const font = (w: number, s: number) => { c.font = `${w} ${s}px system-ui, sans-serif`; };
  const text = (t: string, x: number, y: number, col = '#fff') => { c.fillStyle = col; c.fillText(t, x, y); };
  const soft = 'rgba(255,255,255,.68)';
  const box = (y: number, h: number) => { rr(c, X, y, IW, h, 28); c.fillStyle = 'rgba(0,0,0,.42)'; c.fill(); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.14)'; c.stroke(); };

  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, club.colors[0]); g.addColorStop(0.5, '#14090c'); g.addColorStop(1, '#0b0709');
  c.fillStyle = g; c.fillRect(0, 0, W, H);

  // capa
  font(700, 34); text(`${owner} · ${club.name}`, X, 120, 'rgba(255,255,255,.85)');
  font(900, 210); text(String(b.year), X - 8, 310);
  c.fillStyle = accent; c.fillRect(X, 345, 160, 10);
  font(800, 58);
  let y = 435;
  for (const l of lines(c, b.headline, IW, 2)) { text(l, X, y); y += 68; }
  y += 10;

  // números
  const nums: [string, string][] = [[String(b.games.seen), 'jogos vistos'], [String(b.games.stadium), 'no estádio'], [String(b.games.v), 'vitórias'], [String(b.trips), 'viagens']];
  box(y, 190);
  nums.forEach(([v, l], i) => {
    const cx = X + (IW / 4) * (i + 0.5);
    c.textAlign = 'center'; fit(c, v, IW / 4 - 24, 84, 900); text(v, cx, y + 102); font(600, 27); text(l, cx, y + 150, soft); c.textAlign = 'left';
  });
  y += 220;

  const section = (label: string, title: string, sub: string) => {
    box(y, 170);
    font(700, 26); text(label.toUpperCase(), X + 30, y + 46, accent);
    fit(c, title, IW - 60, 44, 800); text(title, X + 30, y + 98);
    font(500, 28); text(lines(c, sub, IW - 60, 1)[0], X + 30, y + 142, soft);
    y += 194;
  };
  if (b.titles.length) section('Taças', b.titles.join(', '), `${b.pos ?? '-'}º lugar na Série ${b.division ?? 'A'}`);
  else if (b.closed && b.pos) section('Campanha', `${b.pos}º lugar na Série ${b.division ?? 'A'}`, b.plot ? b.plot.name : `${b.pts ?? 0} pontos`);
  if (b.best) section('Jogo do ano', `${b.best.label.replace(' x ', ` ${b.best.score.split(' (')[0]} `)}`, `${b.best.place}${b.best.stadium ? ', e eu estava lá' : ''}`);
  if (b.people[0]) {
    const p = b.people[0];
    section('Quem esteve comigo', b.people.map((x) => x.name).join(', '), `Com ${p.name}: ${[p.games && `${p.games} jogo(s)`, p.trips && `${p.trips} viagem(ns)`].filter(Boolean).join(' e ')}`);
  }
  const ch = b.choices.at(-1);
  if (ch) section('Decisão que marcou', ch.text, `Com ${ch.who}`);

  // momentos, no espaço que sobrar
  const room = Math.min(4, Math.floor((H - 170 - y - 50) / 62));
  if (b.moments.length && room > 0) {
    font(700, 26); text('MOMENTOS', X, y + 36, accent); y += 86;
    for (const m of b.moments.slice(-room)) { font(600, 34); text(lines(c, `${m.art}  ${m.title}`, IW, 1)[0], X, y); y += 62; }
  }
  if (b.note && y < H - 230) { font(500, 32); c.font = `italic ${c.font}`; text(`"${lines(c, b.note, IW - 40, 1)[0]}"`, X, H - 150, 'rgba(255,255,255,.9)'); }
  font(600, 30); c.textAlign = 'center'; text('⚽ Minha Vida, Meu Futebol', W / 2, H - 70, 'rgba(255,255,255,.55)'); c.textAlign = 'left';
  return cv;
}
