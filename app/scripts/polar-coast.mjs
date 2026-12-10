// Coastlines for the polar views (components/PolarField): Natural Earth 1:50m coastlines (the outer edges of
// public/geo/countries-50m.json) poleward of 25°, simplified to about 0.1° and rounded, so the file stays small.
// Usage, from app/: node scripts/polar-coast.mjs
import fs from 'fs';
import { mesh } from 'topojson-client';

const world = JSON.parse(fs.readFileSync(new URL('../public/geo/countries-50m.json', import.meta.url)));
const coast = mesh(world, world.objects.countries, (a, b) => a === b);
const TOL = 0.1;
// Douglas–Peucker on [lon, lat] (degrees; good enough at this scale).
function simplify(pts) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [x1, y1] = pts[a], [x2, y2] = pts[b];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    let best = -1, far = 0;
    for (let i = a + 1; i < b; i++) {
      // Distance to the chord, or to its end when the run closes on itself (an island's ring).
      const d = len < 1e-9 ? Math.hypot(pts[i][0] - x1, pts[i][1] - y1) : Math.abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / len;
      if (d > far) { far = d; best = i; }
    }
    if (far > TOL && best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const lines = [];
for (const line of coast.coordinates) {
  // Split into runs that stay poleward of 25° (either hemisphere).
  let run = [];
  const flush = () => { if (run.length > 1) { const s = simplify(run); if (s.length > 1) lines.push(s.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100])); } run = []; };
  for (const p of line) { if (Math.abs(p[1]) >= 25) run.push(p); else flush(); }
  flush();
}
fs.writeFileSync(new URL('../public/geo/coast-polar.json', import.meta.url), JSON.stringify(lines));
console.log(lines.length, 'lines', lines.reduce((n, l) => n + l.length, 0), 'points');
