'use client';

import { useId, useState } from 'react';
import { useWidth } from './useWidth';
import s from './CmeTransit.module.css';

/**
 * V4.3: CME transit time estimator. Simplified model:
 * - Constant speed: 1 AU ÷ launch speed.
 * - With solar wind drag: the empirical CME acceleration of Gopalswamy et al. (2001, "Predicting the 1-AU arrival
 *   times of coronal mass ejections", JGR 106, 29207): a [m/s²] = 2.193 − 0.0054·u [km/s], acting out to 0.76 AU
 *   and then constant speed. Fast CMEs slow down and slow ones speed up; here the change stops once the cloud
 *   reaches the ambient solar wind speed (taken as 400 km/s), so a CME is never slowed below the wind around it.
 * Results: about 4 days at 500 km/s, 2.5 days at 1,000 km/s, 1 day at 2,000 km/s and 18 hours near
 * 2,700 km/s (the 1859 Carrington CME took about 17.6 hours).
 */
const AU = 1.496e8; // km
const D_STOP = 0.76 * AU;
const WIND = 400; // km/s

export function transit(u: number): { hours: number; arrival: number; constant: number } {
  const a = (2.193 - 0.0054 * u) / 1000; // km/s²
  let t = 0, d = 0, v = u;
  if (Math.abs(a) > 1e-9) {
    // Phase 1: constant acceleration until 0.76 AU, or until the speed reaches the solar wind's.
    const toward = (a < 0 && u > WIND) || (a > 0 && u < WIND);
    const vEnd = Math.sqrt(Math.max(0, u * u + 2 * a * D_STOP));
    const capped = toward && (a < 0 ? vEnd < WIND : vEnd > WIND);
    v = capped ? WIND : vEnd;
    d = capped ? (v * v - u * u) / (2 * a) : D_STOP;
    t = (v - u) / a;
  }
  t += (AU - d) / v; // phase 2: constant speed
  return { hours: t / 3600, arrival: v, constant: AU / u / 3600 };
}

const PRESETS = [
  { u: 400, label: 'Slow', note: '400' },
  { u: 1000, label: 'Fast', note: '1,000' },
  { u: 2000, label: 'Very fast', note: '2,000' },
  { u: 2700, label: 'Carrington-class', note: '~2,700' },
];

const MAX_H = 144; // axis: 6 days
const fmtDays = (h: number) => (h < 24 ? `${Math.round(h)} hours` : `${(h / 24).toFixed(1)} days`);
const fmtNum = (n: number) => Math.round(n).toLocaleString('en-US');

export function CmeTransit() {
  const [u, setU] = useState(1000);
  const id = useId();
  const r = transit(u);
  const [chartRef, cw] = useWidth<HTMLDivElement>(660);
  const W = Math.round(Math.max(300, Math.min(700, cw))), L = 14, Rr = 14, axisW = W - L - Rr, X = (h: number) => L + (Math.min(h, MAX_H) / MAX_H) * axisW;
  const verdict = r.hours < r.constant - 1 ? 'The solar wind speeds a slow CME up, so it arrives sooner than at its launch speed.'
    : r.hours > r.constant + 1 ? 'Pushing through the slower solar wind holds a fast CME back, so it arrives later than at constant speed.'
      : 'Near the solar wind’s own speed, drag changes little.';

  return (
    <div className={`lv ${s.root}`}>
      <div className={s.top}>
        <label htmlFor={id} className={s.lab}>CME launch speed</label>
        <output htmlFor={id} className={s.speed}>{fmtNum(u)} <small>km/s</small></output>
      </div>
      <input id={id} type="range" min={300} max={3000} step={50} value={u} className={s.range}
        aria-valuetext={`${fmtNum(u)} kilometres per second`} onChange={e => setU(+e.target.value)} />
      <div className={s.scale} aria-hidden="true">
        {[300, 1000, 2000, 3000].map(v => <span key={v} style={{ left: `${((v - 300) / 2700) * 100}%` }}>{fmtNum(v)}</span>)}
      </div>
      <div className={s.presets} role="group" aria-label="Example speeds">
        {PRESETS.map(p => (
          <button key={p.u} type="button" className={s.chip} aria-pressed={u === p.u} onClick={() => setU(p.u)}>
            {p.label} <span>{p.note}</span>
          </button>
        ))}
      </div>

      <div className={s.results}>
        <div className={s.big}>
          <span className={s.k}>With solar wind drag</span>
          <b>≈ {fmtDays(r.hours)}</b>
          <span className={s.sub}>{Math.round(r.hours)} h · arrives near {fmtNum(Math.round(r.arrival / 10) * 10)} km/s</span>
        </div>
        <div className={s.small}>
          <span className={s.k}>Constant speed</span>
          <b>{fmtDays(r.constant)}</b>
          <span className={s.sub}>{Math.round(r.constant)} h</span>
        </div>
      </div>

      <div ref={chartRef} className={s.chartWrap}>
      <svg viewBox={`0 0 ${W} 150`} className={s.chart} role="img"
        aria-label={`Timeline from launch to 6 days: with drag about ${Math.round(r.hours)} hours, constant speed ${Math.round(r.constant)} hours; most CMEs take 1 to 4 days.`}>
        <rect x={X(24)} y={8} width={X(96) - X(24)} height={98} className={s.band} />
        <text x={(X(24) + X(96)) / 2} y={26} textAnchor="middle" className={s.bandTxt}>Most CMEs: 1–4 days</text>
        <line x1={X(17.6)} x2={X(17.6)} y1={8} y2={106} className={s.carr} />
        <text x={X(17.6) - 5} y={26} textAnchor="end" className={s.carrTxt}>1859</text>
        <rect x={L} y={42} width={X(r.constant) - L} height={22} rx={6} className={s.barConst} />
        <rect x={L} y={72} width={X(r.hours) - L} height={26} rx={6} className={s.barDrag} />
        <text x={Math.min(X(r.constant) + 6, W - 90)} y={58} className={s.barTxt}>constant</text>
        <text x={Math.min(X(r.hours) + 6, W - 90)} y={90} className={s.barTxtOn}>with drag</text>
        <line x1={L} x2={W - Rr} y1={112} y2={112} className={s.axis} />
        {[0, 1, 2, 3, 4, 5, 6].map(d => (
          <g key={d}>
            <line x1={X(d * 24)} x2={X(d * 24)} y1={112} y2={118} className={s.axis} />
            <text x={X(d * 24)} y={138} textAnchor={d === 0 ? 'start' : d === 6 ? 'end' : 'middle'} className={s.tick}>{d === 0 ? (W < 440 ? '0' : 'Launch') : `${d} d`}</text>
          </g>
        ))}
      </svg>
      </div>

      <p className={s.note} aria-live="polite">
        At {fmtNum(u)} km/s, the estimate is about {fmtDays(r.hours)} ({Math.round(r.hours)} hours) to reach Earth,
        compared with {fmtDays(r.constant)} at constant speed. {verdict}
      </p>
      <p className={s.fine}>
        Simplified estimate; real arrivals often differ by several hours. Model: empirical CME acceleration
        (Gopalswamy et al. 2001) out to 0.76 AU, stopping once the CME matches a 400 km/s solar wind, then
        constant speed. The 1859 Carrington CME arrived in about 17.6 hours.
      </p>
    </div>
  );
}
