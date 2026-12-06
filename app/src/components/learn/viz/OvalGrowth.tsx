import { globeSvg, kpModelAurora } from '../../../lib/socialGlobe';
import { OvalGrowthPlayer, type OvalLabel } from './OvalGrowthPlayer';

/**
 * V5.3 (server part): the modelled auroral oval (lib/socialGlobe kpModelAurora, after the Feldstein–Starkov
 * statistical oval) for Kp 1 to 9 on an orthographic globe looking down on the Arctic, at 00:00 UT on
 * 21 December 2024 (northern winter, magnetic midnight over the Atlantic and Europe). The land and night
 * shading are drawn once; each Kp level only adds its aurora layer (a small palette PNG), and the client
 * part switches between them.
 */
const T = Date.UTC(2024, 11, 21, 0, 0);
const SIDE = 560, ZOOM = 1.45;
const CENTER = { lat: 76, lon: -40 };
export const OVAL_KPS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const PLACES: { name: string; lat: number; lon: number; anchor?: 'start' | 'end' }[] = [
  { name: 'Tromsø', lat: 69.65, lon: 18.96 },
  { name: 'Reykjavík', lat: 64.15, lon: -21.94 },
  { name: 'Edinburgh', lat: 55.95, lon: -3.19 },
  { name: 'Oslo', lat: 59.91, lon: 10.75 },
  { name: 'Berlin', lat: 52.52, lon: 13.4 },
  { name: 'Fairbanks', lat: 64.84, lon: -147.72, anchor: 'start' },
  { name: 'Winnipeg', lat: 49.9, lon: -97.14, anchor: 'start' },
  { name: 'Montréal', lat: 45.5, lon: -73.57, anchor: 'start' },
];

/** The same orthographic projection as globeSvg (zoomed frame), for the place labels. */
function project(lat: number, lon: number): { x: number; y: number } | null {
  const RAD = Math.PI / 180, R = (SIDE / 2) * ZOOM;
  const φ0 = CENTER.lat * RAD, λ0 = CENTER.lon * RAD, φ = lat * RAD, dλ = lon * RAD - λ0;
  const cosc = Math.sin(φ0) * Math.sin(φ) + Math.cos(φ0) * Math.cos(φ) * Math.cos(dλ);
  if (cosc < 0) return null;
  const x = SIDE / 2 + R * Math.cos(φ) * Math.sin(dλ), y = SIDE / 2 - R * (Math.cos(φ0) * Math.sin(φ) - Math.sin(φ0) * Math.cos(φ) * Math.cos(dλ));
  return x > 10 && x < SIDE - 10 && y > 10 && y < SIDE - 10 ? { x: Math.round(x), y: Math.round(y) } : null;
}

async function compress(dataUrl: string): Promise<string> {
  const sharp = (await import('sharp')).default;
  const png = await sharp(Buffer.from(dataUrl.split(',')[1], 'base64')).png({ palette: true, quality: 80, effort: 8 }).toBuffer();
  return `data:image/png;base64,${png.toString('base64')}`;
}

let frames: Promise<{ base: string; layers: string[] }> | null = null;
function render() {
  frames ??= (async () => {
    const base = (await globeSvg({ side: SIDE, zoom: ZOOM, center: CENTER, t: T }))
      .replace(/ width="\d+" height="\d+"/, ' aria-hidden="true" focusable="false"')
      // Unique ids, since the SVG is inlined in the article page.
      .replace(/id="(f|g|glow)"/g, 'id="lv-og-$1"').replace(/url\(#(f|g|glow)\)/g, 'url(#lv-og-$1)');
    const layers = await Promise.all(OVAL_KPS.map(async kp => {
      const svg = await globeSvg({ side: SIDE, zoom: ZOOM, center: CENTER, t: T, field: kpModelAurora(kp, T) });
      const hrefs = [...svg.matchAll(/<image[^>]*\shref="([^"]+)"/g)].map(m => m[1]);
      return compress(hrefs[hrefs.length - 1]); // the last image is the aurora layer (the first is daylight)
    }));
    return { base, layers };
  })();
  return frames;
}

export async function OvalGrowth() {
  const { base, layers } = await render();
  const labels: OvalLabel[] = PLACES.flatMap(p => {
    const xy = project(p.lat, p.lon);
    return xy ? [{ name: p.name, ...xy, anchor: p.anchor ?? 'end' }] : [];
  });
  return <OvalGrowthPlayer base={base} layers={layers} kps={OVAL_KPS} side={SIDE} labels={labels} />;
}
