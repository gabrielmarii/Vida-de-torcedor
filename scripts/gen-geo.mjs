// Gera src/data/geoPaths.ts (mapa offline): países do mundo (Natural Earth 110m via world-atlas)
// e estados do Brasil (GeoJSON público). Roda só no desenvolvimento: node scripts/gen-geo.mjs <world-atlas.json> <brazil-states.json>
// Coordenadas em inteiros: x = (lon+180)*S, y = (90-lat)*S, S = 20.
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';
const S = 20;
const [worldFile, brFile] = process.argv.slice(2);
const dp = (pts, tol) => {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let md = 0, mi = -1;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = pts[i], [x1, y1] = pts[a], [x2, y2] = pts[b];
      const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l));
      const d = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
};
const unwrap = (ring) => { // anel que cruza o antimeridiano: deixa contínuo (passa de 180°)
  let off = 0; const out = [];
  ring.forEach(([lo, la], i) => { if (i) { const d = lo - ring[i - 1][0]; if (d > 180) off -= 360; else if (d < -180) off += 360; } out.push([lo + off, la]); });
  return out;
};
const ringPath = (ring, tol, minArea) => {
  let pts = unwrap(ring).map(([lo, la]) => [(lo + 180) * S, (90 - la) * S]);
  pts = dp(pts, tol).map(([x, y]) => [Math.round(x), Math.round(y)]);
  pts = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
  if (pts.length < 4) return '';
  let ar = 0; for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; ar += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; }
  if (Math.abs(ar / 2) < minArea) return '';
  return 'M' + pts.map((p) => p.join(' ')).join('L') + 'Z';
};
const geomPath = (g, tol, minArea) => {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  return polys.map((p) => p.map((r) => ringPath(r, tol, minArea)).join('')).join('');
};
const topo = JSON.parse(readFileSync(worldFile, 'utf8'));
const world = feature(topo, topo.objects.countries).features;
const countries = world.filter((f) => f.properties.name !== 'Antarctica').map((f) => ({ name: f.properties.name, d: geomPath(f.geometry, 0.35, 6) })).filter((c) => c.d);
const br = JSON.parse(readFileSync(brFile, 'utf8')).features.map((f) => ({ name: f.properties.name, sigla: f.properties.sigla, d: geomPath(f.geometry, 0.5, 2) })).filter((c) => c.d);
const out = `// GERADO por scripts/gen-geo.mjs — não editar. Mapa offline: x=(lon+180)*${S}, y=(90-lat)*${S}.
// Fontes: Natural Earth 110m (domínio público, via world-atlas) e limites estaduais do Brasil (GeoJSON público).
export const GEO_SCALE = ${S};
export const WORLD_PATHS: { name: string; d: string }[] = ${JSON.stringify(countries)};
export const BRAZIL_STATES: { name: string; sigla: string; d: string }[] = ${JSON.stringify(br)};
`;
writeFileSync(new URL('../src/data/geoPaths.ts', import.meta.url), out);
console.log(countries.length, br.length, (out.length / 1024).toFixed(0) + ' KB');
