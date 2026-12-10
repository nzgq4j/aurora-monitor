// "Elegant" aurora (an experiment, Chaser only, 2D map only): the same OVATION field drawn as a soft, glowing
// colour field in the manner of weather-map tools — a smooth violet → blue → teal → green → yellow → white
// scale, thin probability contours, and short streaks drifting through the oval. The standard style
// (lib/auroraColor) is unchanged and stays the reference everywhere else.
import { OVAL_H, OVAL_SCALE, OVAL_W, sampleOval } from './ovalSmooth';

/** Colour stops: probability (%), sRGB colour, opacity. */
const STOPS: [number, [number, number, number], number][] = [
  [2, [60, 34, 150], 0],
  [6, [104, 70, 230], 0.12],
  [12, [72, 112, 240], 0.3],
  [20, [40, 196, 214], 0.5],
  [30, [86, 244, 140], 0.68],
  [45, [214, 248, 112], 0.82],
  [65, [255, 232, 168], 0.9],
  [90, [255, 250, 242], 0.95],
];

/** Colour (0–255 RGB) and opacity (0–1) for a probability on the elegant scale. */
export function elegantColor(p: number): { rgb: [number, number, number]; alpha: number } {
  if (p <= STOPS[0][0]) return { rgb: STOPS[0][1], alpha: 0 };
  for (let i = 1; i < STOPS.length; i++) {
    const [p1, c1, a1] = STOPS[i];
    if (p <= p1) {
      const [p0, c0, a0] = STOPS[i - 1];
      const k = (p - p0) / (p1 - p0), s = k * k * (3 - 2 * k);
      return { rgb: c0.map((v, j) => Math.round(v + (c1[j] - v) * s)) as [number, number, number], alpha: a0 + (a1 - a0) * s };
    }
  }
  const last = STOPS[STOPS.length - 1];
  return { rgb: last[1], alpha: last[2] };
}

/** The scale as a CSS gradient for the legend (2 % → 90 %), and where its labels sit. */
export const ELEGANT_RAMP = `linear-gradient(90deg, ${STOPS.map(([p, c, a]) => `rgba(${c.join(',')},${Math.max(a, 0.15).toFixed(2)}) ${(((p - 2) / 88) * 100).toFixed(1)}%`).join(', ')})`;
export const ELEGANT_TICKS = [5, 20, 50, 90].map(p => ({ p, at: ((p - 2) / 88) * 100 }));
/** The probabilities the contour lines are drawn at. */
export const CONTOUR_LEVELS = [10, 30, 50];

/**
 * Glow: the colour field is drawn twice, once blurred and added on top (light adds up, like the aurora
 * itself) and once sharp, so bright cores bloom softly into the dark map around them.
 */
export function glowCanvas(sharp: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = sharp.width; out.height = sharp.height;
  const ctx = out.getContext('2d')!;
  if ('filter' in ctx) {
    ctx.filter = 'blur(7px)';
    ctx.globalAlpha = 0.9;
    ctx.drawImage(sharp, 0, 0);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';
  }
  ctx.drawImage(sharp, 0, 0);
  return out;
}

type Seg = [[number, number], [number, number]];

/**
 * Contour lines of the field at one probability, as [lat, lon] segments (marching squares on a 0.5° grid,
 * edges placed by linear interpolation, so the lines are smooth and stay sharp at every zoom).
 */
export function contourSegments(field: Float32Array, level: number): Seg[] {
  const step = OVAL_SCALE / 2; // 0.5°
  const cols = Math.floor(OVAL_W / step), segs: Seg[] = [];
  const v = (cx: number, cy: number) => field[Math.min(OVAL_H - 1, cy * step) * OVAL_W + ((cx * step) % OVAL_W)];
  const lat = (cy: number) => (cy * step) / OVAL_SCALE - 90;
  const lon = (cx: number) => (cx * step) / OVAL_SCALE - 180;
  // OVATION only reaches 40° of latitude or so; skip the rest of the globe.
  const rows: number[] = [];
  for (let cy = 0; lat(cy + 1) <= 90; cy++) if (Math.abs(lat(cy)) >= 38) rows.push(cy);
  for (const cy of rows) {
    for (let cx = 0; cx < cols; cx++) {
      const a = v(cx, cy), b = v(cx + 1, cy), c = v(cx + 1, cy + 1), d = v(cx, cy + 1);
      const idx = (a >= level ? 1 : 0) | (b >= level ? 2 : 0) | (c >= level ? 4 : 0) | (d >= level ? 8 : 0);
      if (idx === 0 || idx === 15) continue;
      const t = (p: number, q: number) => (p === q ? 0.5 : (level - p) / (q - p));
      // Edge points: bottom (a–b), right (b–c), top (d–c), left (a–d).
      const E: [number, number][] = [
        [lat(cy), lon(cx) + t(a, b) * 0.5], [lat(cy) + t(b, c) * 0.5, lon(cx + 1)],
        [lat(cy + 1), lon(cx) + t(d, c) * 0.5], [lat(cy) + t(a, d) * 0.5, lon(cx)],
      ];
      const pairs = CASES[idx];
      for (let i = 0; i < pairs.length; i += 2) segs.push([E[pairs[i]], E[pairs[i + 1]]]);
    }
  }
  return segs;
}
// Marching-squares edge pairs for each corner pattern (saddles split the usual way).
const CASES: number[][] = [
  [], [3, 0], [0, 1], [3, 1], [1, 2], [3, 0, 1, 2], [0, 2], [3, 2],
  [2, 3], [2, 0], [0, 1, 2, 3], [2, 1], [1, 3], [1, 0], [0, 3], [],
];

/** The minimal map interface the streaks need (a Leaflet map satisfies it). */
export interface StreakMap {
  getContainer(): HTMLElement;
  getSize(): { x: number; y: number };
  getZoom(): number;
  getBounds(): { getWest(): number; getEast(): number; getNorth(): number; getSouth(): number };
  latLngToContainerPoint(ll: [number, number]): { x: number; y: number };
  on(ev: string, fn: () => void): unknown;
  off(ev: string, fn: () => void): unknown;
}

/**
 * Short streaks that drift east or west along the oval, thicker and brighter where the aurora is more
 * likely. They are decoration: they show where the oval is, not a measured flow. Drawn on a canvas over the
 * map, cleared while it pans or zooms. Returns a function that stops them.
 */
export function startStreaks(map: StreakMap, field: () => Float32Array | null): () => void {
  const host = map.getContainer();
  const canvas = document.createElement('canvas');
  canvas.className = 'map-streaks';
  host.appendChild(canvas);
  const ctx = canvas.getContext('2d')!;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const size = () => { const s = map.getSize(); canvas.width = s.x * dpr; canvas.height = s.y * dpr; canvas.style.width = `${s.x}px`; canvas.style.height = `${s.y}px`; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  size();
  const N = window.matchMedia('(max-width: 640px)').matches ? 120 : 260;
  type P = { lat: number; lon: number; age: number; life: number; p: number };
  const ps: P[] = [];
  const spawn = (q: P | null): P | null => {
    const f = field();
    if (!f) return null;
    const b = map.getBounds();
    const w = Math.max(b.getWest(), -540), e = Math.min(b.getEast(), 540);
    const s = Math.max(b.getSouth(), -85), n = Math.min(b.getNorth(), 85);
    for (let tries = 0; tries < 30; tries++) {
      const lat = s + Math.random() * (n - s), lon = w + Math.random() * (e - w);
      const p = sampleOval(f, lat, ((lon + 540) % 360) - 180);
      if (p > 6 && Math.random() < Math.min(1, p / 35)) {
        const o = q ?? ({} as P);
        Object.assign(o, { lat, lon, age: 0, life: 30 + Math.random() * 50, p });
        return o;
      }
    }
    return null;
  };
  let moving = false, raf = 0;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    if (moving || document.hidden) return;
    const f = field();
    if (!f) return;
    // Fade what's there so each streak leaves a short tail.
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = 'rgba(0,0,0,0.86)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'lighter';
    while (ps.length < N) { const q = spawn(null); if (!q) break; ps.push(q); }
    // Degrees per frame: steady on screen at every zoom.
    const step = 0.22 / 2 ** (map.getZoom() - 2);
    const hour = new Date().getUTCHours() + new Date().getUTCMinutes() / 60;
    for (const q of ps) {
      // Evening side of the Earth drifts east, morning side west, as the auroral electrojets run; each
      // streak follows the line of equal probability it's on, so it curves with the oval.
      const solar = (((hour + q.lon / 15) % 24) + 24) % 24;
      const dir = solar >= 12 ? 1 : -1;
      const lon0 = ((q.lon + 540) % 360) - 180, cos = Math.max(0.25, Math.cos((q.lat * Math.PI) / 180));
      const dLat = sampleOval(f, q.lat + 0.25, lon0) - sampleOval(f, q.lat - 0.25, lon0);
      const dLon = (sampleOval(f, q.lat, lon0 + 0.25 / cos) - sampleOval(f, q.lat, lon0 - 0.25 / cos));
      // Tangent to the iso-line (in local east/north units), pointing the drift's way.
      let te = dLat, tn = -dLon;
      const len = Math.hypot(te, tn);
      if (len < 1e-3) { te = 1; tn = 0; } else { te /= len; tn /= len; }
      if (te * dir < 0) { te = -te; tn = -tn; }
      const a = map.latLngToContainerPoint([q.lat, q.lon]);
      const v = step * (0.5 + q.p / 80);
      q.lon += (te * v) / cos;
      q.lat += tn * v;
      q.age++;
      q.p = sampleOval(f, q.lat, ((q.lon + 540) % 360) - 180);
      const bq = map.latLngToContainerPoint([q.lat, q.lon]);
      const k = Math.sin((q.age / q.life) * Math.PI); // fade in and out
      const [r, g, bl] = elegantColor(Math.min(90, q.p + 20)).rgb;
      ctx.strokeStyle = `rgba(${r},${g},${bl},${(0.15 + 0.5 * k).toFixed(3)})`;
      ctx.lineWidth = 0.7 + Math.min(1, q.p / 50);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(bq.x, bq.y); ctx.stroke();
      // A streak that leaves the oval or the screen ends there (and starts again elsewhere).
      if (q.p < 4 || bq.x < -20 || bq.y < -20 || bq.x > canvas.width / dpr + 20 || bq.y > canvas.height / dpr + 20) q.age = q.life;
      if (q.age >= q.life) spawn(q);
    }
  };
  const clear = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); };
  const startMove = () => { moving = true; clear(); };
  const endMove = () => { moving = false; clear(); ps.length = 0; };
  const resize = () => { size(); endMove(); };
  map.on('movestart', startMove); map.on('zoomstart', startMove);
  map.on('moveend', endMove); map.on('resize', resize);
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    map.off('movestart', startMove); map.off('zoomstart', startMove);
    map.off('moveend', endMove); map.off('resize', resize);
    canvas.remove();
  };
}
