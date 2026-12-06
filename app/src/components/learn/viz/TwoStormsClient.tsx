'use client';

import { useState } from 'react';
import { C, kpText, linePath, stepPath } from './chartKit';
import { useWidth } from './useWidth';
import s from './DataChart.module.css';

type Ev = { kpH: number[]; kp: number[]; vH: number[]; v: (number | null)[] };

/** V10.1 (client part): two 72-hour Kp timelines on shared axes, with an optional solar wind speed panel. */
export function TwoStormsClient({ ch, cme, shockH }: { ch: Ev; cme: Ev; shockH: number }) {
  const [speed, setSpeed] = useState(false);
  const [ref, w] = useWidth<HTMLDivElement>(700);
  const W = Math.round(Math.max(300, Math.min(760, w)));
  const narrow = W < 520;
  const fs = narrow ? 13 : 14;
  const L = fs * 2.4, R = 10, Top = 12, kpH = narrow ? 290 : 300, gap = 36, vH = narrow ? 120 : 120, B = fs * 2 + 16;
  const H = Top + kpH + (speed ? gap + vH : 0) + B;
  const X = (h: number) => L + (h / 72) * (W - L - R);
  const Y = (k: number) => Top + (1 - k / 11.6) * kpH;
  const vTop = Top + kpH + gap;
  const V = (v: number) => vTop + (1 - (v - 300) / 800) * vH;
  const axisY = speed ? vTop + vH : Top + kpH;
  const steps = (e: Ev) => stepPath(e.kpH.map(X), e.kpH.map(h => X(h + 3)), e.kp.map(Y));
  const chPeak = Math.max(...ch.kp), cmePeak = Math.max(...cme.kp);
  const chPeakH = ch.kpH[ch.kp.indexOf(chPeak)];
  const before = cme.kp[cme.kpH.findIndex(h => h + 3 > shockH) - 1], after = cme.kp[cme.kpH.findIndex(h => h + 3 > shockH)];

  return (
    <div className={`lv ${s.root}`}>
      <div className={s.head}>
        <ul className={s.legend} style={{ margin: 0 }}>
          <li style={{ color: C.green }}><i className={s.sw} style={{ borderTopWidth: 4 }} aria-hidden="true" /><span className={s.view}>CME storm, from 12 UT 10 May 2024</span></li>
          <li style={{ color: C.yellow }}><i className={s.swDash} aria-hidden="true" /><span className={s.view}>Coronal-hole stream, from 12 UT 26 Mar 2017</span></li>
          <li style={{ color: C.muted }}><i className={s.swDash} style={{ borderTopWidth: 1 }} aria-hidden="true" /><span className={s.view}>Kp 5: storm level</span></li>
        </ul>
        <button type="button" className={s.btn} aria-pressed={speed} onClick={() => setSpeed(!speed)}>
          {speed ? 'Hide' : 'Show'} solar wind speed
        </button>
      </div>
      <div ref={ref}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img"
          aria-label={`Kp over 72 hours. Coronal-hole stream: Kp rises over about a day to a peak of ${kpText(chPeak)} and stays moderate. CME storm: Kp jumps from ${kpText(before)} to ${kpText(after)} after the shock at hour ${Math.round(shockH)}, reaches ${kpText(cmePeak)} and stays high for about a day before falling.${speed ? ' Lower panel: solar wind speed, rising gradually to about 700 km/s for the coronal-hole stream and jumping at the shock, later reaching about 1,000 km/s, for the CME.' : ''}`}>
          {[0, 3, 6, 9].map(k => (
            <g key={k}>
              <line x1={L} x2={W - R} y1={Y(k)} y2={Y(k)} className={k === 0 ? s.axis : s.grid} />
              <text x={L - 6} y={Y(k) + fs * 0.35} textAnchor="end" fontSize={fs - 1} className={s.tick}>{k}</text>
            </g>
          ))}
          <line x1={L} x2={W - R} y1={Y(5)} y2={Y(5)} stroke={C.soft} strokeOpacity={0.5} strokeDasharray="3 4" />
          <text x={L - 6} y={Top + 2} textAnchor="end" fontSize={fs - 2} className={s.tick}>Kp</text>
          {/* Shock */}
          <line x1={X(shockH)} x2={X(shockH)} y1={Y(11.6)} y2={axisY} stroke={C.green} strokeOpacity={0.7} strokeDasharray="2 4" />
          <path d={steps(ch)} fill="none" stroke={C.yellow} strokeWidth={2.6} strokeDasharray="7 4" strokeLinejoin="round" />
          <path d={steps(cme)} fill="none" stroke={C.green} strokeWidth={3.2} strokeLinejoin="round" />
          <text x={X(shockH) + 6} y={Y(11.6) + fs} fontSize={fs} className={`${s.labHi} ${s.halo}`} style={{ fill: C.green }}>
            CME: sudden jump after the shock
          </text>
          <text x={X(shockH) + 6} y={Y(11.6) + 2 * fs + 3} fontSize={fs - 1} className={`${s.lab} ${s.halo}`}>
            Kp {kpText(before)} → {kpText(after)} in one step, then up to {kpText(cmePeak)}
          </text>
          <text x={X(13)} y={Y(1.25)} fontSize={fs} className={`${s.labHi} ${s.halo}`} style={{ fill: C.yellow }}>
            Coronal hole: gradual rise,
          </text>
          <text x={X(13)} y={Y(1.25) + fs + 3} fontSize={fs} className={`${s.labHi} ${s.halo}`} style={{ fill: C.yellow }}>
            moderate peak ({kpText(chPeak)} at hour {chPeakH}–{chPeakH + 3})
          </text>
          {speed && (
            <g>
              <text x={L + 4} y={vTop - 8} fontSize={fs - 1} className={s.labHi}>Solar wind speed <tspan className={s.tick}>km/s</tspan></text>
              {[300, 700, 1100].map(v => (
                <g key={v}>
                  <line x1={L} x2={W - R} y1={V(v)} y2={V(v)} className={v === 300 ? s.axis : s.grid} />
                  <text x={L - 6} y={V(v) + fs * 0.35} textAnchor="end" fontSize={fs - 2} className={s.tick}>{v}</text>
                </g>
              ))}
              <path d={linePath(ch.vH.map(h => X(h + 0.5)), ch.v.map(v => (v == null ? null : V(v))))} fill="none" stroke={C.yellow} strokeWidth={2} strokeDasharray="6 4" />
              <path d={linePath(cme.vH.map(h => X(h + 0.5)), cme.v.map(v => (v == null ? null : V(v))))} fill="none" stroke={C.green} strokeWidth={2.2} />
            </g>
          )}
          {[0, 12, 24, 36, 48, 60, 72].map(h => (
            <g key={h}>
              <line x1={X(h)} x2={X(h)} y1={axisY} y2={axisY + 5} className={s.axis} />
              <text x={X(h)} y={axisY + fs + 6} textAnchor={h === 0 ? 'start' : h === 72 ? 'end' : 'middle'} fontSize={fs - 1} className={s.tick}>{h}</text>
            </g>
          ))}
          <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" fontSize={fs - 1} className={s.tickHi}>Hours since 12 UT on the start day</text>
        </svg>
      </div>
      <p className={s.note} aria-live="polite">
        The coronal-hole stream built up over about a day without a shock and peaked at Kp {kpText(chPeak)}, holding
        around 4 to 6 for roughly a day. The CME storm began abruptly when its shock arrived at 17:05 UT, reached Kp {kpText(cmePeak)} and
        stayed at 8− or higher for about 33 hours.
        {speed ? ' Speed: the coronal-hole wind rose from about 400 to 700 km/s over a day; the CME wind jumped at the shock and later passed 1,000 km/s (hourly values).' : ''}
      </p>
    </div>
  );
}
