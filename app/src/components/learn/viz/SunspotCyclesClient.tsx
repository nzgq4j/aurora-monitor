'use client';

import { useState } from 'react';
import { C, linePath, monthName } from './chartKit';
import { useWidth } from './useWidth';
import s from './DataChart.module.css';

type Cycle = { cycle: number; minMonth: string; maxMonth: string; maxSmoothed: number };

/** Well-documented major storms (NOAA G-scale ratings). */
const STORMS = [
  {
    m: '2003-10', name: 'Halloween storms', when: '29–31 October 2003',
    note: 'Several large CMEs drove extreme (G5) storms. Aurora was seen far from the poles, as far south as the southern United States. They came two years after the Cycle 23 maximum.',
  },
  {
    m: '2015-03', name: 'St. Patrick’s Day storm', when: '17 March 2015',
    note: 'A CME drove a severe (G4) storm, the strongest of Cycle 24, about a year after that cycle’s modest maximum. Aurora was seen well beyond its usual range in both hemispheres.',
  },
  {
    m: '2017-09', name: 'September 2017 storm', when: '7–8 September 2017',
    note: 'A severe (G4) storm followed a burst of large flares, including the largest of Cycle 24 (X9.3, 6 September). It came late in a weak cycle, with the smoothed sunspot number below 20.',
  },
  {
    m: '2024-05', name: 'May 2024 storm', when: '10–11 May 2024',
    note: 'Several CMEs arrived in quick succession: an extreme (G5) storm with Kp 9, the strongest since 2003. Aurora was photographed far from the poles in both hemispheres.',
  },
  {
    m: '2024-10', name: 'October 2024 storm', when: '10–11 October 2024',
    note: 'A fast CME drove a severe (G4) storm in the month of the Cycle 25 smoothed maximum. Aurora was again widely seen at mid-latitudes.',
  },
];

/** V2.1 (client part): sunspot cycles chart with selectable storm markers. */
export function SunspotCyclesClient({ months, monthly, smoothed, cycles }: { months: string[]; monthly: number[]; smoothed: (number | null)[]; cycles: Cycle[] }) {
  const [sel, setSel] = useState(3);
  const [ref, w] = useWidth<HTMLDivElement>(700);
  const W = Math.round(Math.max(300, Math.min(760, w)));
  const narrow = W < 520;
  const fs = narrow ? 13 : 14;
  const n = months.length;
  const L = fs * 2.6, R = 10, laneH = 22, Top = 10 + laneH * 2 + 6, plotH = narrow ? Math.round(W * 0.62) : Math.round(W * 0.42), B = fs + 16;
  const H = Top + plotH + B;
  const X = (i: number) => L + (i / (n - 1)) * (W - L - R);
  const Y = (v: number) => Top + (1 - v / 260) * plotH;
  const idx = (m: string) => months.indexOf(m);
  const xs = months.map((_, i) => X(i));
  const lastSm = smoothed.reduce<number>((a, v, i) => (v != null ? i : a), 0);
  const yearStep = narrow ? 10 : 5;
  const years = months.map((m, i) => ({ m, i })).filter(({ m }) => m.endsWith('-01') && +m.slice(0, 4) % yearStep === 0);

  // Storm markers sit in two lanes above the plot so close events (May and October 2024) stay separate.
  const lanes = STORMS.reduce<number[]>((acc, st, k) => {
    const close = k > 0 && X(idx(st.m)) - X(idx(STORMS[k - 1].m)) < 26;
    return [...acc, close ? 1 - acc[k - 1] : 0];
  }, []);
  const marks = STORMS.map((st, k) => {
    const i = idx(st.m);
    return { ...st, i, x: X(i), y: 10 + laneH * lanes[k] + laneH / 2 };
  });
  const cur = marks[sel];

  const key = (e: React.KeyboardEvent, i: number) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(i); }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const j = (i + (e.key === 'ArrowRight' ? 1 : marks.length - 1)) % marks.length;
      setSel(j);
      (e.currentTarget.parentNode?.children[j] as SVGGElement | undefined)?.focus();
    }
  };

  return (
    <div className={`lv ${s.root}`}>
      <ul className={s.legend} style={{ margin: '0 2px 6px' }}>
        <li style={{ color: C.muted }}><i className={s.sw} style={{ borderTopWidth: 1.5 }} aria-hidden="true" /><span className={s.view}>Monthly</span></li>
        <li style={{ color: C.green }}><i className={s.sw} style={{ borderTopWidth: 4 }} aria-hidden="true" /><span className={s.view}>13-month smoothed</span></li>
        <li style={{ color: C.yellow }}><span aria-hidden="true">●</span><span className={s.view}>Major storm (select)</span></li>
      </ul>
      <div ref={ref}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="group"
          aria-label={`Sunspot number from ${monthName(months[0])} to ${monthName(months[n - 1])}: three solar cycles. ${cycles.map(c => `Cycle ${c.cycle} peaked at ${c.maxSmoothed} (smoothed) in ${monthName(c.maxMonth)}`).join('; ')}. Storm markers can be selected.`}>
          {[0, 50, 100, 150, 200, 250].map(v => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className={v === 0 ? s.axis : s.grid} />
              <text x={L - 6} y={Y(v) + fs * 0.35} textAnchor="end" fontSize={fs - 1} className={s.tick}>{v}</text>
            </g>
          ))}
          {years.map(({ m, i }) => (
            <g key={m}>
              <line x1={X(i)} x2={X(i)} y1={Y(0)} y2={Y(0) + 5} className={s.axis} />
              <text x={X(i)} y={Y(0) + fs + 6} textAnchor="middle" fontSize={fs - 1} className={s.tick}>{m.slice(0, 4)}</text>
            </g>
          ))}
          {cycles.map((c, k) => {
            const a = Math.max(0, idx(c.minMonth)), b = k + 1 < cycles.length ? idx(cycles[k + 1].minMonth) : n - 1;
            const mi = idx(c.maxMonth), mx = X(mi), my = Y(c.maxSmoothed);
            const right = mx > W * 0.7, dx = right ? -18 : 8;
            const tw = fs * 0.6 * 8, cx = Math.min(W - R - tw / 2 - 2, Math.max(X(a) + tw / 2 + 6, (X(a) + X(b)) / 2));
            return (
              <g key={c.cycle}>
                {k > 0 && <line x1={X(a)} x2={X(a)} y1={Top} y2={Y(0)} stroke={C.soft} strokeOpacity={0.35} strokeDasharray="4 5" />}
                <text x={cx} y={Y(0) - 10} textAnchor="middle" fontSize={fs} className={`${s.labHi} ${s.halo}`}>Cycle {c.cycle}</text>
                <circle cx={mx} cy={my} r={4.5} fill={C.green} stroke="#000" strokeWidth={1.5} />
                <text x={mx + dx} y={my - 22} textAnchor={right ? 'end' : 'start'} fontSize={fs - 1} className={`${s.val} ${s.halo}`}>max {c.maxSmoothed}</text>
                <text x={mx + dx} y={my - 22 + fs + 1} textAnchor={right ? 'end' : 'start'} fontSize={fs - 1} className={`${s.tick} ${s.halo}`}>{monthName(c.maxMonth)}</text>
              </g>
            );
          })}
          <path d={linePath(xs, monthly.map(Y))} fill="none" stroke={C.muted} strokeOpacity={0.75} strokeWidth={1} />
          <path d={linePath(xs, smoothed.map(v => (v == null ? null : Y(v))))} fill="none" stroke={C.green} strokeWidth={3.2} strokeLinejoin="round" />
          <line x1={X(lastSm)} x2={X(lastSm)} y1={Y(smoothed[lastSm]!) - 6} y2={Y(smoothed[lastSm]!) + 6} stroke={C.green} strokeWidth={2} />
          {/* Storm markers */}
          <g>
            {marks.map((mk, i) => (
              <g key={mk.m} tabIndex={0} role="button" aria-pressed={i === sel} aria-label={`${mk.name}, ${mk.when}`}
                className={s.focusable} onClick={() => setSel(i)} onFocus={() => setSel(i)} onKeyDown={e => key(e, i)}>
                <line x1={mk.x} x2={mk.x} y1={mk.y} y2={Y(monthly[mk.i])} stroke={C.yellow} strokeOpacity={i === sel ? 0.9 : 0.4} strokeDasharray={i === sel ? undefined : '2 3'} />
                <circle cx={mk.x} cy={Y(monthly[mk.i])} r={3} fill={C.yellow} />
                <circle cx={mk.x} cy={mk.y} r={16} fill="transparent" />
                <circle cx={mk.x} cy={mk.y} r={i === sel ? 9 : 7} fill={C.yellow} stroke={i === sel ? '#fff' : '#000'} strokeWidth={i === sel ? 2.5 : 1.5} />
              </g>
            ))}
          </g>
        </svg>
      </div>
      <div className={s.panel} aria-live="polite">
        <h3>{cur.name} <span className={s.k} style={{ marginLeft: 6 }}>{cur.when}</span></h3>
        <p>{cur.note}</p>
        <p className={s.read}>Sunspot number that month: {monthly[cur.i]} (monthly){smoothed[cur.i] != null ? `, ${smoothed[cur.i]} (smoothed)` : ''}</p>
      </div>
      <p className={s.fine}>
        Select a yellow marker (click, tap, or Tab and arrow keys) to read about each storm. The smoothed line needs six months of data on each
        side, so it ends at {monthName(months[lastSm])}; monthly values run to {monthName(months[n - 1])}. Storm ratings: NOAA G-scale.
      </p>
    </div>
  );
}
