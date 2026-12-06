'use client';

import { useId, useMemo, useState } from 'react';
import {
  REGIONS, type RegionKey, contourPath, gScale, geomagContour, magLat, overheadEdge, polewardEdge, px, py, regionViewBox, viewEdge,
} from './geomag';
import { PLACES } from './places';
import { useWidth } from './useWidth';
import s from './KpVisibilityMap.module.css';

const KPS = [3, 4, 5, 6, 7, 8, 9];
const REFS = PLACES.filter(p => p.ref).map(p => ({ ...p, m: Math.abs(magLat(p.lat, p.lon)) }));
/** Labels that fit on the whole-world view; the other reference places show as dots there. */
const WORLD_LABELS = new Set(['Fairbanks', 'Winnipeg', 'New York', 'Reykjavík', 'Tromsø', 'London', 'Moscow', 'Novosibirsk', 'Hobart', 'Ushuaia', 'Cape Town']);
const list = (xs: string[]) => (xs.length ? xs.join(', ') : 'none of them');

/** Lines and the oval band for one Kp level, both hemispheres. */
function layers(kp: number) {
  const out = [1, -1].map(h => {
    const eq = geomagContour(h * overheadEdge(kp)), pole = geomagContour(h * polewardEdge(kp)), view = geomagContour(h * viewEdge(kp));
    return { band: contourPath(eq) + contourPath([...pole].reverse()).replace(/^M/, 'L') + 'Z', edge: contourPath(eq), view: contourPath(view) };
  });
  return out;
}

/** V6.1 (client part): choose Kp 3–9 and see the approximate overhead and viewing lines in both hemispheres. */
export function KpVisibilityMapClient({ land }: { land: string }) {
  const [kp, setKp] = useState(6);
  const [region, setRegion] = useState<RegionKey>('world');
  const [wrapRef, cw] = useWidth<HTMLDivElement>(728);
  const selId = useId();
  const L = useMemo(() => layers(kp), [kp]);
  const vb = regionViewBox(region);
  const u = vb.w / cw; // SVG units per screen pixel
  const labelFits = (name: string) => region !== 'world' || (cw > 600 && WORLD_LABELS.has(name));
  const over = REFS.filter(p => p.m >= overheadEdge(kp)).map(p => p.name);
  const low = REFS.filter(p => p.m < overheadEdge(kp) && p.m >= viewEdge(kp)).map(p => p.name);

  const grid: React.ReactNode[] = [];
  for (let lat = -60; lat <= 80; lat += 20) grid.push(<line key={`a${lat}`} x1={0} x2={1440} y1={py(lat)} y2={py(lat)} className={lat === 0 ? s.eq : s.grid} vectorEffect="non-scaling-stroke" />);
  for (let lon = -150; lon <= 150; lon += 30) grid.push(<line key={`o${lon}`} x1={px(lon)} x2={px(lon)} y1={0} y2={720} className={s.grid} vectorEffect="non-scaling-stroke" />);

  return (
    <div className={`lv ${s.root}`}>
      <div className={s.controls}>
        <div className={s.kps} role="group" aria-label="Kp level">
          <span className={s.k}>Kp</span>
          {KPS.map(k => (
            <button key={k} type="button" aria-pressed={k === kp} onClick={() => setKp(k)} aria-label={`Kp ${k}`}>{k}</button>
          ))}
        </div>
        <label className={s.region} htmlFor={selId}>
          <span className={s.k}>Region</span>
          <select id={selId} value={region} onChange={e => setRegion(e.target.value as RegionKey)}>
            {(Object.keys(REGIONS) as RegionKey[]).map(k => <option key={k} value={k}>{REGIONS[k].label}</option>)}
          </select>
        </label>
      </div>

      <div ref={wrapRef} className={s.mapWrap}>
        <svg viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} className={s.map} role="img"
          aria-label={`Map (${REGIONS[region].label}) of the approximate aurora viewing lines at Kp ${kp} in both hemispheres`}>
          <rect x={0} y={0} width={1440} height={720} className={s.sea} />
          <path d={land} className={s.land} vectorEffect="non-scaling-stroke" />
          {grid}
          {L.map((h, i) => (
            <g key={i}>
              <path d={h.band} className={s.band} />
              <path d={h.edge} className={s.edge} vectorEffect="non-scaling-stroke" />
              <path d={h.view} className={s.view} vectorEffect="non-scaling-stroke" />
            </g>
          ))}
          {REFS.map(p => {
            const x = px(p.lon), y = py(p.lat), right = x > vb.x + vb.w * 0.78;
            if (x < vb.x || x > vb.x + vb.w || y < vb.y || y > vb.y + vb.h) return null;
            return (
              <g key={p.name}>
                <circle cx={x} cy={y} r={3.5 * u} className={s.dot} />
                {labelFits(p.name) && <text x={x + (right ? -7 : 7) * u} y={y + 4 * u} fontSize={12 * u} strokeWidth={3 * u} textAnchor={right ? 'end' : 'start'} className={s.lbl}>{p.name}</text>}
              </g>
            );
          })}
        </svg>
      </div>

      <ul className={s.legend}>
        <li><i className={s.swBand} aria-hidden="true" />Auroral oval, night side: aurora may be overhead (from about {overheadEdge(kp)}° geomagnetic)</li>
        <li><i className={s.swView} aria-hidden="true" />Viewing line: aurora may be seen low on the poleward horizon (about {viewEdge(kp)}°)</li>
      </ul>

      <p className={s.note} aria-live="polite">
        <b>Kp {kp}</b> ({gScale(kp)}): aurora may be overhead down to about {overheadEdge(kp)}° geomagnetic latitude, and low on the
        poleward horizon down to about {viewEdge(kp)}°, in both hemispheres. Of the labelled places, overhead is possible
        at {list(over)}; low on the horizon at {list(low)}.
      </p>
      <p className={s.fine}>
        Approximate. Lines follow NOAA SWPC aurora viewline guidance (oval edge about 66° − 2 × Kp geomagnetic latitude,
        viewing line about 5° further from the pole), with corrected geomagnetic latitude (AACGM-v2, 2025). They show the
        night side near local midnight; real displays are uneven and change by the minute.
      </p>
    </div>
  );
}
