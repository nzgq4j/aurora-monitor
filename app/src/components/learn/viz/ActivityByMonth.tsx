'use client';

import { useState } from 'react';
import ap from '../../../../content/learn/data/ap-by-month.json';
import { C } from './chartKit';
import { useWidth } from './useWidth';
import s from './DataChart.module.css';

/**
 * V12.1: geomagnetic activity by calendar month from the GFZ Potsdam Ap archive: mean daily Ap (1932–2025 bars,
 * 1996–2025 markers), or storm days (daily Ap ≥ 30) per year in each month. The data file is under 1 kB.
 */
const EQUINOX = new Set([2, 8]); // March, September
const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function ActivityByMonth() {
  const [view, setView] = useState<'ap' | 'storm'>('ap');
  const [ref, w] = useWidth<HTMLDivElement>(700);
  const W = Math.round(Math.max(300, Math.min(760, w)));
  const narrow = W < 520;
  const fs = narrow ? 13 : 14;
  const all = view === 'ap' ? ap.meanApAll : ap.stormDaysAll.map(n => n / ap.yearsAll);
  const recent = view === 'ap' ? ap.meanAp1996 : ap.stormDays1996.map(n => n / ap.years1996);
  const max = view === 'ap' ? 18 : 4.5;
  const ticks = view === 'ap' ? [0, 5, 10, 15] : [0, 1, 2, 3, 4];
  const L = fs * 2.6, R = 8, Top = fs + 16, plotH = narrow ? 240 : 260, B = fs + 16, H = Top + plotH + B;
  const cw = (W - L - R) / 12;
  const X = (i: number) => L + (i + 0.5) * cw;
  const Y = (v: number) => Top + (1 - v / max) * plotH;
  const fmt = (v: number) => v.toFixed(1);
  const unit = view === 'ap' ? 'Mean daily Ap' : 'Storm days per year (daily Ap ≥ 30)';
  const rank = (a: number[]) => a.map((v, i) => ({ v, i })).sort((p, q) => q.v - p.v);
  const top = rank(all), low = top[top.length - 1], topR = rank(recent);

  return (
    <div className={`lv ${s.root}`}>
      <div className={s.head}>
        <div className={s.seg} role="group" aria-label="Measure">
          <button type="button" aria-pressed={view === 'ap'} onClick={() => setView('ap')}>Mean Ap</button>
          <button type="button" aria-pressed={view === 'storm'} onClick={() => setView('storm')}>Storm days</button>
        </div>
        <ul className={s.legend} style={{ margin: 0 }}>
          <li style={{ color: C.green }}><i className={s.swBox} style={{ background: C.green, opacity: 0.75 }} aria-hidden="true" /><span className={s.view}>{ap.periodAll.replace('-', '–')}</span></li>
          <li style={{ color: '#fff' }}><span aria-hidden="true">◆</span><span className={s.view}>{ap.period1996.replace('-', '–')}</span></li>
        </ul>
      </div>
      <div ref={ref}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img"
          aria-label={`Bar chart of ${unit.toLowerCase()} by calendar month. Highest in ${LONG[top[0].i]} and ${LONG[top[1].i]}; lowest in ${LONG[low.i]}. The equinox months March and September stand out in both periods.`}>
          {[2, 8].map(i => (
            <g key={i}>
              <rect x={L + i * cw} y={Top - 4} width={cw} height={plotH + 4} fill="#fff" fillOpacity={0.06} rx={4} />
              <text x={X(i)} y={Top - 10} textAnchor="middle" fontSize={fs - 1} className={s.lab} style={{ fill: C.yellow }}>Equinox</text>
            </g>
          ))}
          <text x={2} y={Top - 10} fontSize={fs - 2} className={s.tick}>{view === 'ap' ? 'Ap' : 'days/yr'}</text>
          {ticks.map(v => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className={v === 0 ? s.axis : s.grid} />
              <text x={L - 6} y={Y(v) + fs * 0.35} textAnchor="end" fontSize={fs - 1} className={s.tick}>{v}</text>
            </g>
          ))}
          {all.map((v, i) => (
            <g key={i}>
              <rect x={X(i) - cw * 0.32} y={Y(v)} width={cw * 0.64} height={Y(0) - Y(v)} rx={3} fill={C.green} fillOpacity={EQUINOX.has(i) ? 0.95 : 0.6}>
                <title>{`${LONG[i]}: ${fmt(v)} (${ap.periodAll}); ${fmt(recent[i])} (${ap.period1996})`}</title>
              </rect>
              {!narrow && <text x={X(i)} y={Y(v) + fs + 3} textAnchor="middle" fontSize={fs - 3} className={s.val} style={{ fill: '#000' }}>{fmt(v)}</text>}
              <text x={X(i)} y={Top + plotH + fs + 6} textAnchor="middle" fontSize={fs - 1} className={EQUINOX.has(i) ? s.tickHi : s.tick}>
                {narrow ? LONG[i][0] : LONG[i].slice(0, 3)}
              </text>
            </g>
          ))}
          <path d={recent.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('')} fill="none" stroke="#fff" strokeOpacity={0.6} strokeWidth={1.5} />
          {recent.map((v, i) => <path key={i} d={`M${X(i)} ${Y(v) - 6}l6 6l-6 6l-6 -6z`} fill="#fff" stroke="#000" strokeWidth={1.2} />)}
        </svg>
      </div>
      <p className={s.note} aria-live="polite">
        {view === 'ap'
          ? <>Mean daily Ap is highest around the equinoxes: {LONG[2]} {fmt(all[2])} and {LONG[8]} {fmt(all[8])}, against {fmt(all[5])} in June and {fmt(all[11])} in December ({ap.periodAll.replace('-', '–')}). The quieter {ap.period1996.replace('-', '–')} period shows the same shape at a lower level.</>
          : <>Storm days (daily Ap of 30 or more) per year in each month: about {fmt(all[2])} in March and {fmt(all[9])} in October, against {fmt(all[11])} in December ({ap.periodAll.replace('-', '–')}). Since 1996 there are fewer storm days overall, and {LONG[topR[0].i]} and {LONG[topR[1].i]} lead.</>}
      </p>
      <p className={s.fine}>
        {ap.yearsAll} complete years ({ap.periodAll.replace('-', '–')}) and {ap.years1996} years ({ap.period1996.replace('-', '–')}). Storm days are
        the total days with daily Ap ≥ 30 in that month divided by the number of years.
      </p>
    </div>
  );
}
