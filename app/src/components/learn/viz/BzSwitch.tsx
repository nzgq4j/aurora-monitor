'use client';

import { useId, useState } from 'react';
import s from './BzSwitch.module.css';

/**
 * V5.2: Bz switch. A simplified illustration of how the direction of the solar wind's magnetic field (Bz)
 * controls the auroral oval: northward, the fields at the dayside boundary point the same way and mostly push
 * apart, so the oval stays small and faint; southward, they point opposite ways and link (reconnection), so
 * energy gets in and the oval brightens and spreads toward the equator. The sizes are illustrative, not a model.
 */
type Dir = 'north' | 'south';

/** Oval for a direction and strength (nT): centre colatitude, width (degrees), brightness 0–1, night-side shift. */
function oval(dir: Dir, b: number) {
  if (dir === 'north') return { colat: 20 - 0.15 * b, width: 4 - 0.05 * b, bright: 0.3 - 0.008 * b, shift: 2.5 };
  return { colat: 20 + 0.6 * b, width: 4 + 0.35 * b, bright: 0.3 + 0.7 * (b / 20), shift: 2.5 + 0.2 * b };
}

const lerp = (a: number, b: number, k: number) => Math.round(a + (b - a) * k);
/** The app's aurora ramp: #a1ff85 → #fff195 → #ff9595. */
function ramp(k: number) {
  const A = [161, 255, 133], B = [255, 241, 149], C = [255, 149, 149];
  const [p, q, t] = k < 0.6 ? [A, B, k / 0.6] : [B, C, (k - 0.6) / 0.4];
  return `rgb(${lerp(p[0], q[0], t)},${lerp(p[1], q[1], t)},${lerp(p[2], q[2], t)})`;
}

function summary(dir: Dir, b: number) {
  if (b < 1) return 'Bz near zero: the solar wind and Earth’s field barely link, so little energy gets in and the oval stays near its quiet position.';
  if (dir === 'north') return `Northward Bz (+${b} nT): at the boundary facing the Sun, the solar wind’s field points the same way as Earth’s, so the two mostly push apart. Little energy gets in: the oval stays small, close to the magnetic pole, and faint.`;
  return `Southward Bz (−${b} nT): the fields point in opposite directions and link up (magnetic reconnection). Solar wind energy pours in, and the oval brightens and spreads toward the equator.${b >= 10 ? ' Values this strong, held for hours, often drive geomagnetic storms.' : ''}`;
}

export function BzSwitch() {
  const [dir, setDir] = useState<Dir>('south');
  const [b, setB] = useState(10);
  const id = useId();
  const gid = `bz${id.replace(/[^a-zA-Z0-9_-]/g, '')}`; // for url(#…) references
  const o = oval(dir, b);
  // Polar view: 90° at the centre, 40° at the rim (radius 130).
  const C = 150, scale = 130 / 50;
  const r = o.colat * scale, cy = C + o.shift * scale, w = Math.max(3, o.width * scale);
  const col = ramp(Math.max(0, (o.bright - 0.3) / 0.7));
  const south = dir === 'south' && b >= 1, north = dir === 'north' && b >= 1;

  return (
    <div className={`lv ${s.root}`}>
      <div className={s.controls}>
        <div className={s.seg} role="group" aria-label="Direction of the solar wind’s magnetic field">
          <button type="button" aria-pressed={dir === 'north'} onClick={() => setDir('north')}><span aria-hidden="true">↑</span> Northward Bz</button>
          <button type="button" aria-pressed={dir === 'south'} onClick={() => setDir('south')}><span aria-hidden="true">↓</span> Southward Bz</button>
        </div>
        <div className={s.strength}>
          <label htmlFor={id}>Strength <b>{b} nT</b></label>
          <input id={id} type="range" min={0} max={20} step={1} value={b} onChange={e => setB(+e.target.value)}
            aria-valuetext={`${b} nanotesla ${dir === 'north' ? 'northward' : 'southward'}`} />
        </div>
      </div>

      <div className={s.panels}>
        <figure className={s.panel}>
          <svg viewBox="0 0 300 300" role="img" aria-label={`Auroral oval seen from above the north magnetic pole: ${south ? 'expanded toward the equator and bright' : 'small, near the pole and faint'}`}>
            <defs>
              <radialGradient id={`${gid}-night`} cx="50%" cy="78%" r="70%">
                <stop offset="0%" stopColor="#020612" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#020612" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={`${gid}-ring`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={col} stopOpacity={0.2} />
                <stop offset="100%" stopColor={col} stopOpacity={1} />
              </linearGradient>
              <filter id={`${gid}-glow`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4" /></filter>
              <clipPath id={`${gid}-disc`}><circle cx={C} cy={C} r={130} /></clipPath>
            </defs>
            <circle cx={C} cy={C} r={130} fill="#16231b" />
            <g clipPath={`url(#${gid}-disc)`}>
              <rect x={0} y={C - 130} width={300} height={130} fill="#6f8aa3" opacity={0.28} />
              <rect x={0} y={C} width={300} height={140} fill={`url(#${gid}-night)`} />
              {[80, 70, 60, 50].map(lat => <circle key={lat} cx={C} cy={C} r={(90 - lat) * scale} className={s.grid} />)}
              <g style={{ opacity: Math.max(0.12, o.bright) }}>
                <circle cx={C} cy={cy} r={r} fill="none" stroke={`url(#${gid}-ring)`} strokeWidth={w + 8} filter={`url(#${gid}-glow)`} className={s.ring} />
                <circle cx={C} cy={cy} r={r} fill="none" stroke={`url(#${gid}-ring)`} strokeWidth={w} className={s.ring} />
              </g>
            </g>
            <circle cx={C} cy={C} r={130} fill="none" stroke="#2a302c" strokeWidth={2} />
            <circle cx={C} cy={C} r={3} fill="#fff" />
            <text x={C} y={14} textAnchor="middle" className={s.lab}>↑ Sun (day side)</text>
            <text x={C} y={296} textAnchor="middle" className={s.lab}>Night side</text>
            <text x={C + 4} y={C - (90 - 60) * scale - 4} className={s.tiny}>60°</text>
          </svg>
          <figcaption>Auroral oval, seen from above the north magnetic pole</figcaption>
        </figure>

        <figure className={s.panel}>
          <svg viewBox="0 0 320 300" role="img" aria-label={south ? 'Field lines: the southward solar wind field and Earth’s northward field link at the dayside boundary' : 'Field lines: the solar wind field and Earth’s field point the same way at the dayside boundary and push apart'}>
            <defs>
              <marker id={`${gid}-a`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M0 0L10 5L0 10z" fill="#9fd3ff" />
              </marker>
              <marker id={`${gid}-e`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M0 0L10 5L0 10z" fill="#C9D0CB" />
              </marker>
            </defs>
            {/* Solar wind field lines (left) */}
            {[30, 70, 110].map(x => (
              <line key={x} x1={x} x2={x} y1={north ? 262 : 38} y2={north ? 38 : 262} className={s.imf} markerEnd={`url(#${gid}-a)`} />
            ))}
            <text x={70} y={22} textAnchor="middle" className={s.lab}>Solar wind field</text>
            {/* Magnetopause */}
            <path d="M318 8 Q72 150 318 292" className={s.mp} />
            {/* Earth and its dayside field */}
            <path d="M270 134 C238 116 238 184 270 166" className={s.earthField} />
            <path d="M266 122 C206 84 206 216 266 178" className={s.earthField} />
            <line x1={221} x2={221} y1={166} y2={134} className={s.earthArrow} markerEnd={`url(#${gid}-e)`} />
            <circle cx={280} cy={150} r={22} fill="#16231b" stroke="#3a403c" strokeWidth={2} />
            <text x={280} y={202} textAnchor="middle" className={s.lab}>Earth</text>
            {south && <>
              <path d="M150 34 C164 90 186 122 195 150 C204 118 236 92 274 132" className={s.linked} />
              <path d="M150 266 C164 210 186 178 195 150 C204 182 236 208 274 168" className={s.linked} />
              <circle cx={195} cy={150} r={10} className={s.x} />
              <text x={184} y={286} textAnchor="middle" className={s.callout}>Opposite: fields link</text>
            </>}
            {north && <>
              <line x1={168} x2={168} y1={168} y2={132} className={s.imfNear} markerEnd={`url(#${gid}-a)`} />
              <text x={184} y={286} textAnchor="middle" className={s.calloutDim}>Same direction: fields push apart</text>
            </>}
            {!south && !north && <text x={184} y={286} textAnchor="middle" className={s.calloutDim}>Near zero: weak coupling</text>}
          </svg>
          <figcaption>Dayside boundary: the solar wind field meets Earth’s</figcaption>
        </figure>
      </div>

      <p className={s.note} aria-live="polite">{summary(dir, b)}</p>
      <p className={s.fine}>Simplified illustration. Sizes and brightness show the trend, not a forecast; in reality the oval also responds to solar wind speed and density, and with a delay of tens of minutes.</p>
    </div>
  );
}
