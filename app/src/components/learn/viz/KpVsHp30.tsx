import storm from '../../../../content/learn/data/storm-2024-05.json';
import { C, HOUR, hhmm, dayMon, kpText, ms, stepPath } from './chartKit';
import s from './DataChart.module.css';

/**
 * V6.3: the 10–12 May 2024 storm in 3-hourly Kp (steps) and 30-minute Hp30 (finer steps), same 0–12 scale.
 * Hp30 is open-ended (it went above 9); Kp stops at 9. Data: GFZ Potsdam. Server component (static SVG).
 */
const T0 = ms(storm.start), T1 = ms(storm.end);
const kpT = storm.kp.t.map(ms), kpV = storm.kp.values;
const hpT = storm.hp30.t.map(ms), hpV = storm.hp30.values;
const hpMaxI = hpV.indexOf(Math.max(...hpV));
const hpAbove9 = hpV.filter(v => v > 9.1).length;
const shock = ms(storm.shockArrival);

type Layout = { W: number; H: number; fs: number; tickEvery: number; narrow: boolean };
const LAYOUTS: Layout[] = [
  { W: 720, H: 400, fs: 14, tickEvery: 6, narrow: false },
  { W: 420, H: 390, fs: 15, tickEvery: 12, narrow: true },
];

function Chart({ W, H, fs, tickEvery, narrow }: Layout) {
  const L = 34, R = 10, T = 16, B = 50;
  const X = (t: number) => L + ((t - T0) / (T1 - T0)) * (W - L - R);
  const Y = (v: number) => T + (1 - v / 12) * (H - T - B);
  const ticks: number[] = [];
  for (let t = T0; t <= T1; t += tickEvery * HOUR) ticks.push(t);
  const kp = stepPath(kpT.map(X), kpT.map(t => X(t + 3 * HOUR)), kpV.map(Y));
  const hp = stepPath(hpT.map(X), hpT.map(t => X(t + 0.5 * HOUR)), hpV.map(Y));
  const px = X(hpT[hpMaxI] + 0.25 * HOUR), py = Y(hpV[hpMaxI]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`${s.svg} ${narrow ? s.narrow : s.wide}`} role="img"
      aria-label="Step chart of Kp and Hp30 from 10 to 12 May 2024 on a 0 to 12 scale. Kp rises from about 2 to 9 in 3-hour blocks; Hp30 follows in 30-minute steps and goes above 9 several times, up to 11+.">
      {[0, 3, 6, 9, 12].map(v => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className={v === 0 ? s.axis : s.grid} />
          <text x={L - 8} y={Y(v) + fs * 0.35} textAnchor="end" fontSize={fs} className={s.tick}>{v}</text>
        </g>
      ))}
      {/* Kp 9 cap */}
      <line x1={L} x2={W - R} y1={Y(9)} y2={Y(9)} stroke={C.soft} strokeWidth={1.2} strokeDasharray="6 5" />
      <text x={W - R} y={Y(9) - 6} textAnchor="end" fontSize={fs - 1} className={`${s.lab} ${s.halo}`}>Kp scale ends at 9</text>
      <text x={W - R} y={Y(12) + fs + 2} textAnchor="end" fontSize={fs - 1} className={`${s.tick} ${s.halo}`}>Hp30 has no upper limit</text>
      {/* Days */}
      {[0, 1, 2].map(d => (
        <g key={d}>
          {d > 0 && <line x1={X(T0 + d * 24 * HOUR)} x2={X(T0 + d * 24 * HOUR)} y1={T} y2={H - B + 6} className={s.axis} />}
          <text x={X(T0 + (d + 0.5) * 24 * HOUR)} y={H - 8} textAnchor="middle" fontSize={fs} className={s.labHi}>{dayMon(T0 + d * 24 * HOUR)} 2024</text>
        </g>
      ))}
      {ticks.map(t => (
        <text key={t} x={X(t)} y={H - B + fs + 8} textAnchor={t === T0 ? 'start' : t === T1 ? 'end' : 'middle'} fontSize={fs - 1} className={s.tick}>{hhmm(t).slice(0, 2)}</text>
      ))}
      {/* Shock */}
      <line x1={X(shock)} x2={X(shock)} y1={Y(12)} y2={Y(0)} stroke={C.muted} strokeDasharray="2 4" />
      <text x={X(shock) - 5} y={Y(1.2)} textAnchor="end" fontSize={fs - 1} className={`${s.tick} ${s.halo}`}>{narrow ? 'Shock' : 'Shock 17:05'}</text>
      <path d={hp} fill="none" stroke={C.yellow} strokeWidth={1.6} strokeLinejoin="round" />
      <path d={kp} fill="none" stroke={C.green} strokeWidth={3.5} strokeLinejoin="round" />
      <circle cx={px} cy={py} r={4.5} fill={C.yellow} stroke="#000" strokeWidth={1.5} />
      <text x={narrow ? px - 8 : px + 8} y={py + 4} textAnchor={narrow ? 'end' : 'start'} fontSize={fs} className={`${s.val} ${s.halo}`}>Hp30 {kpText(hpV[hpMaxI])}{narrow ? '' : `, ${hhmm(hpT[hpMaxI])} UT`}</text>
    </svg>
  );
}

export function KpVsHp30() {
  return (
    <div className={`lv ${s.root}`}>
      {LAYOUTS.map(l => <Chart key={l.W} {...l} />)}
      <ul className={s.legend}>
        <li style={{ color: C.green }}><i className={s.sw} style={{ borderTopWidth: 4 }} aria-hidden="true" /><span className={s.view}>Kp, 3-hour blocks</span></li>
        <li style={{ color: C.yellow }}><i className={s.sw} style={{ borderTopWidth: 2 }} aria-hidden="true" /><span className={s.view}>Hp30, 30-minute blocks</span></li>
      </ul>
      <p className={s.note}>
        Same storm, two indices. Kp gives one value per 3 hours and stops at 9. Hp30 updates every 30 minutes and is
        open-ended: it was above 9 in {hpAbove9} half-hours, peaking at {kpText(hpV[hpMaxI])} at {hhmm(hpT[hpMaxI])} UT
        on {dayMon(hpT[hpMaxI])}. Times in UT.
      </p>
    </div>
  );
}
