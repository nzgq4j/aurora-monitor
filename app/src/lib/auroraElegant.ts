// Elegant Mode's aurora (an experiment, Chaser only): the OVATION field drawn on an emerald scale — deep
// emerald, jade, auroral green, glacial mint, pale luminescent highlights — with fine probability contours,
// or as the model's own 1° grid points. Restrained: a faint glow at most, no rainbow. The standard style
// (lib/auroraColor) is unchanged and stays the reference everywhere else.
import { subsolarPoint } from './astro';
import { OVAL_H, OVAL_SCALE, OVAL_W } from './ovalSmooth';

/** Colour stops: probability (%), sRGB colour, opacity. */
const STOPS: [number, [number, number, number], number][] = [
  [2, [6, 48, 36], 0],
  [6, [10, 82, 58], 0.22],
  [12, [16, 124, 88], 0.42],
  [20, [30, 172, 120], 0.58],
  [30, [72, 214, 152], 0.7],
  [45, [142, 238, 198], 0.8],
  [65, [196, 246, 224], 0.84],
  [90, [232, 252, 244], 0.9],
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
/** The probabilities the contour lines are drawn at: a few fine ones over the field, more on their own. */
export const CONTOUR_LEVELS = [10, 30, 50];
export const CONTOUR_LEVELS_FULL = [5, 10, 20, 30, 50, 70];

/** A faint halo: the field drawn once softly blurred under the sharp one, so edges read as light, not paint. */
export function glowCanvas(sharp: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = sharp.width; out.height = sharp.height;
  const ctx = out.getContext('2d')!;
  if ('filter' in ctx) {
    ctx.filter = 'blur(3px)';
    ctx.globalAlpha = 0.45;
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

/**
 * The day–night terminator (Sun on the horizon) at time t, as [lat, lon] points from 180° W to 180° E: where
 * the subsolar point is at (φs, λs), the terminator's latitude at longitude λ is atan(−cos(λ − λs) / tan φs).
 */
export function terminator(t: number, step = 1): [number, number][] {
  const s = subsolarPoint(t);
  const tanDec = Math.tan((Math.max(0.05, Math.abs(s.lat)) * Math.sign(s.lat || 1) * Math.PI) / 180);
  const out: [number, number][] = [];
  for (let lon = -180; lon <= 180; lon += step) {
    const lat = (Math.atan(-Math.cos(((lon - s.lon) * Math.PI) / 180) / tanDec) * 180) / Math.PI;
    out.push([lat, lon]);
  }
  return out;
}

/** The model's own grid cells at or above `min` %, as [lat, lon, p] (OVATION's 1° resolution, raw values). */
export function gridPoints(grid: Uint8Array, min = 3): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let r = 0; r < 181; r++) for (let c = 0; c < 360; c++) {
    const p = grid[r * 360 + c];
    if (p >= min) out.push([r - 90, c > 180 ? c - 360 : c, p]);
  }
  return out;
}
