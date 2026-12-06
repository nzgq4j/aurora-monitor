'use client';

import { useState } from 'react';
import { dateText, kpText } from './chartKit';
import { useWidth } from './useWidth';
import s from './DataChart.module.css';

export type Period = { label: string; detail: string; start: number; rot0: number; day0: number; kp: number[] };

const DAY = 86_400_000;
/** Daily max Kp classes (rounded to the nearest whole Kp, so 5− counts as 5): quiet dark to storm bright. */
const BINS = [
  { label: '0–2', color: '#151b17' },
  { label: '3', color: '#24402a' },
  { label: '4', color: '#4b8a37' },
  { label: '5', color: '#a1ff85' },
  { label: '6', color: '#fff195' },
  { label: '7+', color: '#ff9595' },
];
const bin = (kp: number) => Math.max(0, Math.min(5, Math.round(kp) - 2));

/** V3.3 (client part): the 27-column rotation grid with a period toggle and a hover/keyboard day readout. */
export function RecurrenceCalendarClient({ periods }: { periods: Period[] }) {
  const [pi, setPi] = useState(0);
  const p = periods[pi];
  const [sel, setSel] = useState<number | null>(null);
  const [ref, w] = useWidth<HTMLDivElement>(700);
  const W = Math.round(Math.max(300, Math.min(760, w)));
  const narrow = W < 520;
  const labW = narrow ? 44 : 92;
  const cw = Math.min(24, Math.floor((W - labW - 4) / 27));
  const ch = narrow ? Math.max(12, cw + 2) : Math.round(cw * 0.8);
  const off = p.day0 - 1;
  const rows = Math.ceil((off + p.kp.length) / 27);
  const top = 22;
  const H = top + rows * ch + 4;
  const fs = narrow ? 11 : 12;
  const cur = sel != null && sel < p.kp.length ? sel : null;
  const pos = (i: number) => ({ r: Math.floor((off + i) / 27), c: (off + i) % 27 });

  const choose = (i: number) => { setPi(i); setSel(null); };
  const onKey = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -27, ArrowDown: 27, Home: -1e6, End: 1e6 }[e.key];
    if (step == null) return;
    e.preventDefault();
    const base = cur ?? p.kp.indexOf(Math.max(...p.kp));
    setSel(Math.max(0, Math.min(p.kp.length - 1, cur == null ? base : base + step)));
  };

  const readout = cur == null
    ? `${p.label}: ${rows} solar rotations of 27 days. Hover, tap or use the arrow keys on the grid to read a day.`
    : `${dateText(p.start + cur * DAY, 'weekday')} (rotation ${p.rot0 + pos(cur).r}, day ${pos(cur).c + 1}): daily maximum Kp ${kpText(p.kp[cur])}`;

  return (
    <div className={`lv ${s.root}`}>
      <div className={s.head}>
        <div className={s.seg} role="group" aria-label="Period">
          {periods.map((q, i) => <button key={q.label} type="button" aria-pressed={i === pi} onClick={() => choose(i)}>{q.label}</button>)}
        </div>
        <span className={s.k}>{p.detail}</span>
      </div>
      <div ref={ref}>
        <div tabIndex={0} className={s.focusable} onKeyDown={onKey} role="group"
          aria-label={`Daily maximum Kp for ${p.label} in rows of 27 days, one row per solar rotation. Arrow keys move by a day (left, right) or a rotation (up, down).`}>
          <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} aria-hidden="true" onPointerLeave={e => { if (e.pointerType === 'mouse') setSel(null); }}>
            {[1, 5, 10, 15, 20, 25].map(d => (
              <text key={d} x={labW + (d - 0.5) * cw} y={top - 8} textAnchor="middle" fontSize={fs} className={s.tick}>{d}</text>
            ))}
            {Array.from({ length: rows }, (_, r) => {
              const t = p.start + (r * 27 - off) * DAY;
              const show = narrow ? r % 3 === 0 : true;
              if (!show) return null;
              return (
                <text key={r} x={labW - 6} y={top + r * ch + ch / 2 + fs * 0.35} textAnchor="end" fontSize={fs} className={s.tick}>
                  {dateText(t, narrow ? 'monthYY' : 'day')}
                </text>
              );
            })}
            {p.kp.map((v, i) => {
              const { r, c } = pos(i);
              return (
                <rect key={i} x={labW + c * cw + 0.5} y={top + r * ch + 0.5} width={cw - 1} height={ch - 1} rx={narrow ? 1.5 : 3}
                  fill={BINS[bin(v)].color} onPointerEnter={() => setSel(i)} onClick={() => setSel(i)} />
              );
            })}
            {cur != null && (() => {
              const { r, c } = pos(cur);
              return <rect x={labW + c * cw - 1} y={top + r * ch - 1} width={cw + 2} height={ch + 2} rx={3} fill="none" stroke="#fff" strokeWidth={2} pointerEvents="none" />;
            })()}
          </svg>
        </div>
      </div>
      <ul className={s.legend}>
        <li className={s.k} style={{ marginRight: -6 }}>Daily max Kp</li>
        {BINS.map(b => (
          <li key={b.label}><i className={s.swBox} style={{ background: b.color, border: '1px solid #3A403C' }} aria-hidden="true" /><span className={s.view}>{b.label}</span></li>
        ))}
      </ul>
      <p className={s.note} aria-live="polite">{readout}</p>
      <p className={s.fine}>
        Each row is one 27-day Bartels rotation, about the time the Sun takes to turn once as seen from Earth. A coronal hole
        that lasts several rotations sends a fast stream past Earth every 27 days, so its active days line up in vertical bands.
        Daily maximum of the eight 3-hour Kp values (UT days), rounded to the nearest whole Kp for the colours.
      </p>
    </div>
  );
}
