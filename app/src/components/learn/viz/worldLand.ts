/**
 * Server-only: world land (Natural Earth 1:110m, from world-atlas) as one compact SVG path in the
 * equirectangular frame of geomag.ts (K px per degree). Computed once and passed to the client maps as a prop,
 * so the land outline is in the server-rendered HTML without shipping the TopoJSON to the browser.
 */
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import land110 from 'world-atlas/land-110m.json';
import { px, py } from './geomag';

let cached: string | null = null;

export function worldLandPath(): string {
  if (cached) return cached;
  const topo = land110 as unknown as Topology<{ land: GeometryCollection }>;
  const fc = feature(topo, topo.objects.land) as unknown as { features: { geometry: { type: string; coordinates: number[][][] | number[][][][] } }[] };
  const polys = fc.features.flatMap(f => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates as number[][][]] : (f.geometry.coordinates as number[][][][])));
  // Relative commands with coordinates rounded to 0.5 px (1/8°): small enough to inline in the page.
  const parts: string[] = [];
  for (const poly of polys) for (const ring of poly) {
    let x0 = 0, y0 = 0, s = '';
    ring.forEach(([lon, lat], i) => {
      const x = Math.round(px(lon) * 2) / 2, y = Math.round(py(lat) * 2) / 2;
      if (i === 0) s = `M${x} ${y}`;
      else if (x !== x0 || y !== y0) s += `l${+(x - x0).toFixed(1)} ${+(y - y0).toFixed(1)}`;
      x0 = x; y0 = y;
    });
    parts.push(s + 'z');
  }
  cached = parts.join('').replace(/ -/g, '-');
  return cached;
}
