import storm from '../../../../content/learn/data/storm-2024-05.json';
import { C, HOUR, hhmm, linePath, ms, sliceIdx } from './chartKit';
import s from './DataChart.module.css';

/**
 * V10.3: auroral activity through one storm night, 10 May 18 UT – 11 May 06 UT 2024, using the AE index
 * (5-minute values from NASA OMNI) as the intensity measure: no hemispheric power data is available for this
 * night. Peaks are found in a 35-minute running mean (local maxima standing at least 400 nT above the lowest value
 * within 2 hours on both sides). Server component.
 */
const FROM = '2024-05-10T18:00Z', TO = '2024-05-11T06:00Z';
const o = storm.omni5min;
const [A, Bi] = sliceIdx(o.t, FROM, TO);
const T = o.t.slice(A, Bi).map(ms);
const AE = o.AE.slice(A, Bi) as (number | null)[];
const SM = AE.map((_, i) => {
  let sum = 0, n = 0;
  for (let j = i - 3; j <= i + 3; j++) { const v = AE[j]; if (v != null) { sum += v; n++; } }
  return n ? sum / n : null;
});
const PEAKS = SM.flatMap((v, i) => {
  if (v == null || i < 4 || i > SM.length - 5) return [];
  for (let j = i - 6; j <= i + 6; j++) if (j !== i && (SM[j] ?? 0) > v) return [];
  const lo = (a: number, b: number) => Math.min(...SM.slice(Math.max(0, a), b).filter((x): x is number => x != null));
  const prom = v - Math.max(lo(i - 24, i), lo(i + 1, i + 25));
  return prom >= 400 ? [{ t: T[i], v }] : [];
});
const MAX = Math.max(...AE.filter((x): x is number => x != null));
const MAX_T = T[AE.indexOf(MAX)];

type Layout = { W: number; fs: number; narrow: boolean; plotH: number };

function Chart({ W, fs, narrow, plotH }: Layout) {
  const t0 = ms(FROM), t1 = ms(TO);
  const L = fs * 3.4, R = 10, Top = fs + 14, B = fs * 2 + 18, H = Top + plotH + B;
  const X = (t: number) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
  const Y = (v: number) => Top + (1 - v / 4000) * plotH;
  const xs = T.map(X);
  const raw = linePath(xs, AE.map(v => (v == null ? null : Y(v))));
  const sm = linePath(xs, SM.map(v => (v == null ? null : Y(v))));
  const ticks: number[] = [];
  for (let t = t0; t <= t1; t += (narrow ? 3 : 2) * HOUR) ticks.push(t);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`${s.svg} ${narrow ? s.narrow : s.wide}`} role="img"
      aria-label={`AE index from 18 UT on 10 May to 06 UT on 11 May 2024. Activity rises and falls in surges, with main peaks near ${PEAKS.map(p => hhmm(p.t)).join(', ')} UT and quieter stretches between; the highest 5-minute value is ${MAX.toLocaleString('en-US')} nT at ${hhmm(MAX_T)} UT.`}>
      {[0, 1000, 2000, 3000, 4000].map(v => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className={v === 0 ? s.axis : s.grid} />
          <text x={L - 6} y={Y(v) + fs * 0.35} textAnchor="end" fontSize={fs - 1} className={s.tick}>{v.toLocaleString('en-US')}</text>
        </g>
      ))}
      <text x={L - 6} y={Top - fs + 1} textAnchor="end" fontSize={fs - 2} className={s.tick}>nT</text>
      <path d={raw} fill="none" stroke={C.green} strokeOpacity={0.4} strokeWidth={1} />
      <path d={sm} fill="none" stroke={C.green} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
      {PEAKS.map((p, i) => (
        <g key={p.t}>
          <path d={`M${X(p.t)} ${Y(p.v) - 8}l-6 -10h12z`} fill={C.yellow} />
          <text x={X(p.t)} y={Y(p.v) - 24} textAnchor="middle" fontSize={fs} className={`${s.val} ${s.halo}`}>
            {narrow ? hhmm(p.t) : `Surge ${i + 1} · ${hhmm(p.t)}`}
          </text>
        </g>
      ))}
      <text x={X(MAX_T) + 8} y={Y(MAX) + 4} fontSize={fs - 1} className={`${s.tick} ${s.halo}`}>{MAX.toLocaleString('en-US')} nT</text>
      {ticks.map(t => (
        <g key={t}>
          <line x1={X(t)} x2={X(t)} y1={Top + plotH} y2={Top + plotH + 5} className={s.axis} />
          <text x={X(t)} y={Top + plotH + fs + 6} textAnchor={t === t0 ? 'start' : t === t1 ? 'end' : 'middle'} fontSize={fs - 1} className={s.tick}>{hhmm(t)}</text>
        </g>
      ))}
      <text x={L} y={H - 6} fontSize={fs - 1} className={s.tickHi}>10 May 2024 (UT)</text>
      <text x={X(ms('2024-05-11T00:00Z'))} y={H - 6} textAnchor="middle" fontSize={fs - 1} className={s.tickHi}>11 May</text>
    </svg>
  );
}

export function NightIntensity() {
  return (
    <div className={`lv ${s.root}`}>
      <p className={s.when} style={{ margin: '0 2px 6px' }}>Brightness comes in surges</p>
      <Chart W={720} fs={13} narrow={false} plotH={280} />
      <Chart W={420} fs={14} narrow plotH={290} />
      <ul className={s.legend}>
        <li style={{ color: C.green }}><i className={s.sw} aria-hidden="true" /><span className={s.view}>AE, 35-minute running mean</span></li>
        <li style={{ color: C.green }}><i className={s.sw} style={{ borderTopWidth: 1, opacity: 0.5 }} aria-hidden="true" /><span className={s.view}>5-minute values</span></li>
        <li style={{ color: C.yellow }}><span aria-hidden="true">▼</span><span className={s.view}>main surges</span></li>
      </ul>
      <p className={s.note}>
        Even in the strongest storm since 2003, activity did not stay level: it surged near{' '}
        {PEAKS.map(p => hhmm(p.t)).join(', ').replace(/, ([^,]*)$/, ' and $1')} UT, with smaller bursts and calmer spells between.
      </p>
      <p className={s.fine}>
        AE index (auroral electrojet), a measure of auroral activity; NASA OMNI. Used here because hemispheric power
        is not available for this night. In very strong storms the aurora can move south of the AE stations, so AE
        understates the activity.
      </p>
    </div>
  );
}
