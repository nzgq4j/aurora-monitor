// "Elegant" aurora (an experiment, Chaser only, 2D map only): the same OVATION field drawn as a soft, glowing
// colour field in the manner of weather-map tools — a smooth violet → blue → teal → green → yellow → white
// scale and thin probability contours. The standard style
// (lib/auroraColor) is unchanged and stays the reference everywhere else.
import { OVAL_H, OVAL_SCALE, OVAL_W } from './ovalSmooth';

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
