/**
 * Shared, client-safe geomagnetic helpers for the Learn visuals (V6.1 Kp visibility map, V11.1 geomagnetic
 * latitude finder). Geomagnetic latitude is the corrected (AACGM-v2) latitude at 110 km for 2025, from a 2°×4°
 * grid made with the aacgmv2 package (content/learn/data/aacgm-grid.json, scripts/learn-aacgm.py), bilinearly
 * interpolated; near the geomagnetic equator, where AACGM is undefined, it falls back to the tilted dipole
 * (lib/astro magLat). Everything here is approximate.
 *
 * Kp rules of thumb (NOAA SWPC guidance, as used in the articles where-to-see-aurora and kp-index-explained):
 * - the night-side equatorward edge of the auroral oval, where aurora may be overhead: about 66° − 2·Kp
 *   geomagnetic (Kp 3 ≈ 60°, Kp 5 ≈ 56°, Kp 7 ≈ 52°, Kp 9 ≈ 48°);
 * - the viewing line, where aurora may be seen low on the poleward horizon: about 5° further equatorward
 *   (aurora at 100–300 km altitude is visible a few hundred kilometres away);
 * - the oval's poleward edge near magnetic midnight: about 73° − 0.6·Kp (as in lib/socialGlobe kpModelAurora).
 */
import { magLat as dipoleLat } from '../../../lib/astro';
import grid from '../../../../content/learn/data/aacgm-grid.json';

const G = grid as { lat0: number; dlat: number; lon0: number; dlon: number; mlat: (number | null)[][] };
const NLAT = G.mlat.length, NLON = G.mlat[0].length;
const cell = (i: number, j: number) => G.mlat[Math.max(0, Math.min(NLAT - 1, i))][((j % (NLON - 1)) + (NLON - 1)) % (NLON - 1)];

/** Corrected geomagnetic latitude (AACGM-v2, 110 km, 2025) at a place, in degrees. */
export function magLat(lat: number, lon: number): number {
  const y = (Math.max(-88, Math.min(88, lat)) - G.lat0) / G.dlat, x = (((lon + 540) % 360) - 180 - G.lon0) / G.dlon;
  const i = Math.min(NLAT - 2, Math.floor(y)), j = Math.floor(x), fy = y - i, fx = x - j;
  const v = [cell(i, j), cell(i, j + 1), cell(i + 1, j), cell(i + 1, j + 1)];
  if (v.some(n => n === null)) return dipoleLat(lat, lon);
  const [a, b, c, d] = v as number[];
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

/** IGRF 2025 dipole north pole (same values as lib/astro). */
export const POLE = { lat: 80.8, lon: -72.6 };

export const overheadEdge = (kp: number) => 66 - 2 * kp;
export const VIEW_OFFSET = 5;
export const viewEdge = (kp: number) => overheadEdge(kp) - VIEW_OFFSET;
export const polewardEdge = (kp: number) => 73 - 0.6 * kp;

/** Lowest whole Kp at which a place at geomagnetic latitude |m| may see aurora overhead (can be ≤ 0 or > 9). */
export const kpForOverhead = (m: number) => Math.ceil((66 - Math.abs(m)) / 2 - 1e-9);
/** Lowest whole Kp at which aurora may be seen low on the poleward horizon. */
export const kpForHorizon = (m: number) => Math.ceil((66 - VIEW_OFFSET - Math.abs(m)) / 2 - 1e-9);

/** Readable "Kp needed" text for a whole Kp value from the functions above. */
export function kpText(kp: number): string {
  if (kp <= 1) return 'Kp 0–1 (quiet nights)';
  if (kp > 9) return 'Beyond Kp 9 (exceptional storms only)';
  return `Kp ${kp}`;
}

/** NOAA G-scale name for a Kp level. */
export const gScale = (kp: number) => (kp >= 9 ? 'G5 extreme storm' : kp >= 8 ? 'G4 severe storm' : kp >= 7 ? 'G3 strong storm' : kp >= 6 ? 'G2 moderate storm' : kp >= 5 ? 'G1 minor storm' : kp >= 4 ? 'active, below storm level' : kp >= 3 ? 'unsettled' : 'quiet');

/**
 * Geographic latitude at each longitude where the corrected geomagnetic latitude equals `m` (degrees, signed),
 * as [lon, lat] pairs from −180° to 180°: along each meridian, scanning from the pole of that hemisphere
 * toward the equator, the first crossing of `m`, linearly interpolated.
 */
export function geomagContour(m: number, step = 2): [number, number][] {
  const out: [number, number][] = [];
  const north = m >= 0;
  for (let lon = -180; lon <= 180; lon += step) {
    let prev: { lat: number; v: number } | null = null, hit: number | null = null;
    for (let k = 0; k <= 176; k += 1) {
      const lat = north ? 88 - k : -88 + k;
      const v = magLat(lat, lon);
      if (prev && (north ? v <= m && prev.v > m : v >= m && prev.v < m)) {
        hit = prev.lat + ((m - prev.v) / (v - prev.v)) * (lat - prev.lat);
        break;
      }
      prev = { lat, v };
    }
    if (hit !== null) out.push([lon, hit]);
  }
  return out;
}

/** Equirectangular map frame in pixels: K pixels per degree, from 180°W at x = 0 and 90°N at y = 0. */
export const K = 4;
export const px = (lon: number) => (lon + 180) * K;
export const py = (lat: number) => (90 - lat) * K;

export const fmtLat = (lat: number) => `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'}`;
export const fmtLon = (lon: number) => `${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}`;

/** A contour as an SVG path in the map frame. */
export const contourPath = (pts: [number, number][]) => pts.map(([lon, lat], i) => `${i ? 'L' : 'M'}${px(lon).toFixed(1)} ${py(lat).toFixed(1)}`).join('');

/** Map regions (bounds in degrees) for zooming the world map on phones. */
export const REGIONS = {
  world: { label: 'World', w: -180, e: 180, n: 84, s: -62 },
  na: { label: 'North America', w: -170, e: -50, n: 75, s: 22 },
  eu: { label: 'Europe', w: -28, e: 45, n: 72, s: 34 },
  asia: { label: 'Northern Asia', w: 40, e: 180, n: 78, s: 28 },
  oc: { label: 'Australia & NZ', w: 105, e: 180, n: -8, s: -56 },
  sa: { label: 'South America & Africa', w: -90, e: 40, n: -5, s: -60 },
} as const;
export type RegionKey = keyof typeof REGIONS;
export const regionViewBox = (k: RegionKey) => {
  const r = REGIONS[k];
  return { x: px(r.w), y: py(r.n), w: (r.e - r.w) * K, h: (r.n - r.s) * K };
};
