'use client';

import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { CONTOUR_LEVELS, CONTOUR_LEVELS_FULL, contourSegments, elegantColor, gridPoints, terminator } from '../lib/auroraElegant';
import { GEOMAG_POLE } from '../lib/astro';
import type { OvalMode } from '../lib/elegant';
import { sampleOval, smoothOval } from '../lib/ovalSmooth';
import { useI18n } from '../i18n/I18n';

/**
 * Elegant Mode's polar view of the OVATION oval: a polar stereographic map of one hemisphere (north with
 * North America at the bottom, as on the standard Now card; south with New Zealand at the bottom), drawn
 * from the model grid itself. Obsidian sea, silver coastlines, a 10° graticule, the day–night terminator and
 * the geomagnetic pole, with the oval as a probability field, contour lines or the model's grid points.
 * Touch or hover reads the probability at any point.
 */
export type Hemisphere = 'north' | 'south';

/** Latitude at the edge of the disc. */
const EDGE = 40;
const K = Math.tan(((90 - EDGE) / 2) * (Math.PI / 180));
const rad = (d: number) => (d * Math.PI) / 180;

/** Polar stereographic: [x, y] in units of the disc radius (−1…1), or null on the other hemisphere. */
export function project(lat: number, lon: number, hemi: Hemisphere): [number, number] | null {
  const a = hemi === 'north' ? lat : -lat;
  if (a < 0) return null;
  const r = Math.tan(rad((90 - a) / 2)) / K;
  const ang = rad(hemi === 'north' ? 90 - (lon + 100) : 90 + (lon - 150));
  return [r * Math.cos(ang), r * Math.sin(ang)];
}
/** The inverse: [lat, lon] for a point in disc units. */
function unproject(x: number, y: number, hemi: Hemisphere): [number, number] {
  const r = Math.hypot(x, y);
  const colat = 2 * Math.atan(r * K) * (180 / Math.PI);
  const ang = (Math.atan2(y, x) * 180) / Math.PI;
  const lon = hemi === 'north' ? 90 - ang - 100 : ang - 90 + 150;
  const lat = hemi === 'north' ? 90 - colat : colat - 90;
  return [lat, ((((lon + 180) % 360) + 360) % 360) - 180];
}

let coastP: Promise<[number, number][][]> | null = null;
const coast = () => (coastP ??= fetch('/geo/coast-polar.json').then(r => (r.ok ? r.json() : [])).catch(() => []));
const fields = new WeakMap<Uint8Array, Float32Array>();
const fieldOf = (g: Uint8Array) => { let f = fields.get(g); if (!f) { f = smoothOval(g); fields.set(g, f); } return f; };

const REF: Record<Hemisphere, [string, number, number][]> = {
  north: [['Fairbanks', 64.84, -147.72], ['Yellowknife', 62.45, -114.37], ['Reykjavík', 64.15, -21.94], ['Tromsø', 69.65, 18.96], ['Murmansk', 68.97, 33.08], ['Edinburgh', 55.95, -3.19], ['Winnipeg', 49.9, -97.14]],
  south: [['Hobart', -42.88, 147.33], ['Invercargill', -46.41, 168.35], ['Ushuaia', -54.8, -68.3], ['Mawson', -67.6, 62.87], ['McMurdo', -77.85, 166.67]],
};

export interface PolarFieldProps {
  /** OVATION grid: 181 rows (lat −90…90) × 360 columns (lon 0…359 E), probability 0–100. */
  grid: Uint8Array | null;
  hemisphere: Hemisphere;
  mode: OvalMode;
  /** Time for the terminator (the forecast time shown). */
  time: number;
  marker?: { name: string; lat: number; lon: number } | null;
  /** Largest size in CSS pixels. */
  max?: number;
}

export function PolarField({ grid, hemisphere, mode, time, marker, max = 720 }: PolarFieldProps) {
  const { t, num } = useI18n();
  const wrap = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState(0);
  const [lines, setLines] = useState<[number, number][][] | null>(null);
  const [probe, setProbe] = useState<{ x: number; y: number; lat: number; lon: number; p: number; raw: number } | null>(null);
  useEffect(() => { let live = true; coast().then(l => { if (live) setLines(l); }); return () => { live = false; }; }, []);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize(Math.min(max, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [max]);
  const field = useMemo(() => (grid ? fieldOf(grid) : null), [grid]);

  // Base: the disc, graticule, coastlines, labels.
  useEffect(() => {
    const c = base.current;
    if (!c || !size) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = c.height = size * dpr;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const R = size / 2 - 2, cx = size / 2;
    const P = (lat: number, lon: number) => { const q = project(lat, lon, hemisphere); return q ? [cx + q[0] * R, cx + q[1] * R] as const : null; };
    ctx.clearRect(0, 0, size, size);
    const g = ctx.createRadialGradient(cx, cx, 0, cx, cx, R);
    g.addColorStop(0, '#080b0e'); g.addColorStop(1, '#030507');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cx, R, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cx, R, 0, Math.PI * 2); ctx.clip();
    // Graticule: every 10° of latitude, every 30° of longitude.
    ctx.strokeStyle = 'rgba(200,208,216,0.09)'; ctx.lineWidth = 0.6;
    for (let lat = 50; lat <= 80; lat += 10) {
      const q = P(hemisphere === 'north' ? lat : -lat, 0)!;
      ctx.beginPath(); ctx.arc(cx, cx, Math.hypot(q[0] - cx, q[1] - cx), 0, Math.PI * 2); ctx.stroke();
    }
    for (let lon = -180; lon < 180; lon += 30) {
      const a = P(hemisphere === 'north' ? 80 : -80, lon)!, b = P(hemisphere === 'north' ? EDGE : -EDGE, lon)!;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    // Coastlines.
    if (lines) {
      ctx.strokeStyle = 'rgba(176,184,192,0.55)'; ctx.lineWidth = 0.7; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (const line of lines) {
        let pen = false;
        for (const [lon, lat] of line) {
          const q = (hemisphere === 'north' ? lat : -lat) >= EDGE - 3 ? P(lat, lon) : null;
          if (!q) { pen = false; continue; }
          if (pen) ctx.lineTo(q[0], q[1]); else { ctx.moveTo(q[0], q[1]); pen = true; }
        }
      }
      ctx.stroke();
    }
    ctx.restore();
    // Rim and latitude labels.
    ctx.strokeStyle = 'rgba(200,208,216,0.18)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cx, R, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(160,168,176,0.75)'; ctx.font = `${Math.max(9, Math.round(size / 52))}px 'JetBrains Mono', monospace`;
    for (const lat of [50, 60, 70, 80]) {
      // Along a meridian clear of the geomagnetic pole (73° W in the north, 107° E in the south).
      const q = P(hemisphere === 'north' ? lat : -lat, hemisphere === 'north' ? 150 : -40)!;
      ctx.fillText(`${lat}°`, q[0] + 3, q[1] - 3);
    }
  }, [size, hemisphere, lines]);

  // Top: the oval, terminator, geomagnetic pole, references and the marker.
  useEffect(() => {
    const c = top.current;
    if (!c || !size) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = c.height = size * dpr;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const R = size / 2 - 2, cx = size / 2;
    const P = (lat: number, lon: number) => { const q = project(lat, lon, hemisphere); return q && Math.hypot(q[0], q[1]) <= 1.02 ? [cx + q[0] * R, cx + q[1] * R] as const : null; };
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cx, R, 0, Math.PI * 2); ctx.clip();
    if (field && grid) {
      if (mode === 'field') {
        // Drawn at a moderate resolution and scaled: the field is smooth, so nothing is lost.
        const n = Math.min(520, Math.round(size));
        const img = new ImageData(n, n);
        for (let py = 0; py < n; py++) for (let px = 0; px < n; px++) {
          const x = ((px + 0.5) / n) * 2 - 1, y = ((py + 0.5) / n) * 2 - 1;
          if (x * x + y * y > 1) continue;
          const [lat, lon] = unproject(x, y, hemisphere);
          const p = sampleOval(field, lat, lon);
          if (p < 2) continue;
          const { rgb, alpha } = elegantColor(p);
          const o = (py * n + px) * 4;
          img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = Math.round(alpha * 255);
        }
        const off = document.createElement('canvas'); off.width = off.height = n;
        off.getContext('2d')!.putImageData(img, 0, 0);
        ctx.imageSmoothingQuality = 'high';
        ctx.globalAlpha = 0.4; ctx.filter = 'blur(3px)'; ctx.drawImage(off, cx - R, cx - R, 2 * R, 2 * R);
        ctx.filter = 'none'; ctx.globalAlpha = 1; ctx.drawImage(off, cx - R, cx - R, 2 * R, 2 * R);
      }
      const levels = mode === 'field' ? CONTOUR_LEVELS : mode === 'contours' ? CONTOUR_LEVELS_FULL : [];
      for (const [i, level] of levels.entries()) {
        ctx.strokeStyle = mode === 'field' ? 'rgba(255,255,255,1)' : `rgb(${elegantColor(Math.max(level + 6, 14)).rgb.join(',')})`;
        ctx.globalAlpha = mode === 'field' ? [0.2, 0.32, 0.5][i] : 0.95;
        ctx.lineWidth = mode === 'field' ? 0.8 : level >= 30 ? 1.4 : 1;
        ctx.beginPath();
        for (const [a, b] of contourSegments(field, level)) {
          const qa = P(a[0], a[1]), qb = P(b[0], b[1]);
          if (!qa || !qb) continue;
          ctx.moveTo(qa[0], qa[1]); ctx.lineTo(qb[0], qb[1]);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (mode === 'points') {
        const s = size / 480;
        for (const [lat, lon, p] of gridPoints(grid, 3)) {
          const q = P(lat, lon);
          if (!q) continue;
          const { rgb, alpha } = elegantColor(Math.max(p, 8));
          ctx.fillStyle = `rgba(${rgb.join(',')},${Math.max(0.55, alpha).toFixed(2)})`;
          ctx.beginPath(); ctx.arc(q[0], q[1], (0.7 + Math.min(2, p / 35)) * s, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    // Terminator.
    ctx.strokeStyle = 'rgba(223,229,234,0.5)'; ctx.lineWidth = 1; ctx.setLineDash([2, 5]);
    ctx.beginPath();
    let pen = false;
    for (const [lat, lon] of terminator(time, 1)) {
      const q = P(lat, lon);
      if (!q) { pen = false; continue; }
      if (pen) ctx.lineTo(q[0], q[1]); else { ctx.moveTo(q[0], q[1]); pen = true; }
    }
    ctx.stroke(); ctx.setLineDash([]);
    // Geomagnetic pole.
    const gm = P(hemisphere === 'north' ? GEOMAG_POLE.lat : -GEOMAG_POLE.lat, hemisphere === 'north' ? GEOMAG_POLE.lon : GEOMAG_POLE.lon + 180);
    const font = Math.max(9, Math.round(size / 50));
    if (gm) {
      ctx.strokeStyle = 'rgba(223,229,234,0.8)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(gm[0], gm[1], 4, 0, Math.PI * 2); ctx.moveTo(gm[0] - 7, gm[1]); ctx.lineTo(gm[0] + 7, gm[1]); ctx.moveTo(gm[0], gm[1] - 7); ctx.lineTo(gm[0], gm[1] + 7); ctx.stroke();
      ctx.fillStyle = 'rgba(223,229,234,0.8)'; ctx.font = `${font}px 'JetBrains Mono', monospace`;
      ctx.fillText(t('elegant.gm'), gm[0] + 9, gm[1] - 6);
    }
    // Reference places.
    ctx.font = `600 ${font + 1}px 'Barlow', sans-serif`;
    for (const [name, lat, lon] of REF[hemisphere]) {
      const q = P(lat, lon);
      if (!q) continue;
      ctx.fillStyle = 'rgba(230,236,240,0.9)';
      ctx.beginPath(); ctx.arc(q[0], q[1], 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(200,208,216,0.75)'; ctx.fillText(name, q[0] + 5, q[1] + 4);
    }
    // The member's place.
    const m = marker ? P(marker.lat, marker.lon) : null;
    if (m && marker) {
      ctx.strokeStyle = '#7af2b8'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(m[0], m[1], 6, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(m[0], m[1], 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c8fbe3'; ctx.font = `700 ${font + 2}px 'Barlow', sans-serif`;
      ctx.fillText(marker.name.split(',')[0], m[0] + 10, m[1] + 4);
    }
    ctx.restore();
  }, [size, hemisphere, mode, field, grid, time, marker, t]);

  const inspect = (e: PointerEvent<HTMLDivElement>) => {
    if (!field || !grid || !size) return;
    const box = e.currentTarget.getBoundingClientRect();
    const R = size / 2 - 2;
    const x = (e.clientX - box.left - size / 2) / R, y = (e.clientY - box.top - size / 2) / R;
    if (x * x + y * y > 1) { setProbe(null); return; }
    const [lat, lon] = unproject(x, y, hemisphere);
    const raw = grid[Math.round(lat + 90) * 360 + ((Math.round(lon) % 360) + 360) % 360];
    setProbe({ x: e.clientX - box.left, y: e.clientY - box.top, lat, lon, p: sampleOval(field, lat, lon), raw });
  };
  const ll = (lat: number, lon: number) => `${num(Math.abs(lat), 1)}°${t(lat >= 0 ? 'dir.N' : 'dir.S')} ${num(Math.abs(lon), 1)}°${t(lon >= 0 ? 'dir.E' : 'dir.W')}`;
  return (
    <div ref={wrap} className="polar-field" style={{ maxWidth: max }}>
      <div className="polar-field-stage" style={{ width: size, height: size }} onPointerMove={inspect} onPointerDown={inspect} onPointerLeave={e => { if (e.pointerType === 'mouse') setProbe(null); }}
        role="img" aria-label={t(hemisphere === 'north' ? 'elegant.polar.n' : 'elegant.polar.s')}>
        <canvas ref={base} style={{ width: size, height: size }} />
        <canvas ref={top} style={{ width: size, height: size }} />
        {probe && (
          <>
            <span className="polar-cross" style={{ left: probe.x, top: probe.y }} aria-hidden="true" />
            <span className="polar-probe mono" style={{ left: Math.min(size - 150, Math.max(4, probe.x + 12)), top: Math.max(4, probe.y - 44) }}>
              <b>{num(Math.round(probe.p))}%</b> {t('elegant.probe.raw', { p: probe.raw })}<br />{ll(probe.lat, probe.lon)}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
