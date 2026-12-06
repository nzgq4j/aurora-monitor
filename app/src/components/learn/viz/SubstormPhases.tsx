import night from '../../../../content/learn/data/substorm-night.json';
import { C, HOUR, hhmm, linePath, ms } from './chartKit';
import s from './DataChart.module.css';

/**
 * V9.3: the auroral electrojet AL index (and AE, faint) through the night of 17–18 January 2025, with the growth,
 * expansion and recovery phases of two substorms shaded from the data file's phase times (derived automatically,
 * approximate to a few minutes). NASA OMNI 2-minute means of the Kyoto AE/AL indices. Server component.
 */
const T = night.t.map(ms);
const SUBS = night.substorms.map(x => ({
  growth: ms(x.growthStart), onset: ms(x.onset), peak: ms(x.peak), end: ms(x.recoveryEnd), peakAL: x.peakAL,
}));
const PHASES = [
  { key: 'growth', name: 'Growth', fill: C.blue, op: 0.16, row: 0 },
  { key: 'expansion', name: 'Expansion', fill: C.yellow, op: 0.3, row: 1 },
  { key: 'recovery', name: 'Recovery', fill: C.pink, op: 0.14, row: 2 },
] as const;
const span = (sub: (typeof SUBS)[number], k: (typeof PHASES)[number]['key']) =>
  k === 'growth' ? [sub.growth, sub.onset] : k === 'expansion' ? [sub.onset, sub.peak] : [sub.peak, sub.end];

type Layout = { W: number; fs: number; t1: number; narrow: boolean; tickEvery: number };

function Chart({ W, fs, t1, narrow, tickEvery }: Layout) {
  const t0 = ms(night.start);
  const L = fs * 3.3, R = 10, rowH = fs + 7, Top = 6 + 3 * rowH + 6, plotH = narrow ? 300 : 270, B = fs * 2 + 18;
  const H = Top + plotH + B;
  const X = (t: number) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
  const lo = -800, hi = 900;
  const Y = (v: number) => Top + (1 - (v - lo) / (hi - lo)) * plotH;
  const idx = T.map((t, i) => (t < t1 ? i : -1)).filter(i => i >= 0);
  const xs = idx.map(i => X(T[i]));
  const ticks: number[] = [];
  for (let t = t0; t <= t1 + 1; t += tickEvery * HOUR) ticks.push(t);
  const yt = narrow ? [-800, -400, 0, 400, 800] : [-800, -600, -400, -200, 0, 200, 400, 600, 800];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`${s.svg} ${narrow ? s.narrow : s.wide}`} role="img"
      aria-label={`AL index from 18 UT on 17 January 2025: two substorms, each a slow southward-field growth phase, a sharp plunge of AL (expansion) to ${SUBS[0].peakAL} nT at ${hhmm(SUBS[0].peak)} UT and ${SUBS[1].peakAL} nT at ${hhmm(SUBS[1].peak)} UT, then recovery back toward zero.`}>
      {SUBS.map((sub, j) => PHASES.map(p => {
        const [a, b] = span(sub, p.key);
        const cx = (X(a) + X(b)) / 2, ty = 6 + (p.row + 1) * rowH - 6;
        return (
          <g key={`${j}${p.key}`}>
            <rect x={X(a)} y={Top} width={X(b) - X(a)} height={plotH} fill={p.fill} fillOpacity={p.op} />
            <line x1={cx} x2={cx} y1={ty + 4} y2={Top} stroke={p.fill} strokeOpacity={0.6} />
            <text x={cx} y={ty} textAnchor="middle" fontSize={fs} className={s.lab} style={{ fill: p.fill }}>{p.name}</text>
          </g>
        );
      }))}
      {yt.map(v => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className={v === 0 ? s.zero : s.grid} />
          <text x={L - 6} y={Y(v) + fs * 0.35} textAnchor="end" fontSize={fs - 1} className={s.tick}>{v === 0 ? '0' : String(v).replace('-', '−')}</text>
        </g>
      ))}
      <text x={L - 6} y={Top - 4} textAnchor="end" fontSize={fs - 2} className={s.tick}>nT</text>
      <path d={linePath(xs, idx.map(i => Y(night.AE[i])))} fill="none" stroke={C.soft} strokeOpacity={0.45} strokeWidth={1.2} />
      <path d={linePath(xs, idx.map(i => Y(night.AL[i])))} fill="none" stroke={C.green} strokeWidth={2.2} strokeLinejoin="round" />
      <text x={W - R - 4} y={Y(0) + fs + 4} textAnchor="end" fontSize={fs} className={`${s.labHi} ${s.halo}`} style={{ fill: C.green }}>AL</text>
      <text x={W - R - 4} y={Y(0) - 8} textAnchor="end" fontSize={fs} className={`${s.lab} ${s.halo}`} style={{ fill: C.muted }}>AE (faint)</text>
      {SUBS.map((sub, j) => (
        <g key={j}>
          <circle cx={X(sub.peak)} cy={Y(sub.peakAL)} r={4} fill={C.green} stroke="#000" strokeWidth={1.5} />
          <text x={X(sub.peak) + 7} y={Y(sub.peakAL) + 4} fontSize={fs} className={`${s.val} ${s.halo}`}>
            {String(sub.peakAL).replace('-', '−')} nT{narrow ? '' : ` at ${hhmm(sub.peak)}`}
          </text>
          <text x={X(sub.onset) - 4} y={Y(-760)} textAnchor="end" fontSize={fs - 1} className={`${s.tickHi} ${s.halo}`}>
            {narrow ? `#${j + 1}` : `Substorm ${j + 1}`}
          </text>
        </g>
      ))}
      <line x1={L} x2={W - R} y1={Top + plotH} y2={Top + plotH} className={s.axis} />
      {ticks.map(t => (
        <g key={t}>
          <line x1={X(t)} x2={X(t)} y1={Top + plotH} y2={Top + plotH + 5} className={s.axis} />
          <text x={X(t)} y={Top + plotH + fs + 6} textAnchor={t === t0 ? 'start' : 'middle'} fontSize={fs - 1} className={s.tick}>{hhmm(t)}</text>
        </g>
      ))}
      <text x={L} y={H - 6} fontSize={fs - 1} className={s.tickHi}>17 Jan 2025 (UT)</text>
      <text x={X(ms('2025-01-18T00:00Z'))} y={H - 6} textAnchor="middle" fontSize={fs - 1} className={s.tickHi}>18 Jan</text>
    </svg>
  );
}

export function SubstormPhases() {
  return (
    <div className={`lv ${s.root}`}>
      <Chart W={720} fs={13} t1={ms(night.end)} narrow={false} tickEvery={2} />
      <Chart W={420} fs={14} t1={ms('2025-01-18T00:30Z')} narrow tickEvery={2} />
      <p className={s.note}>
        AL measures the westward electric current under the aurora: the more negative, the stronger. In each
        substorm it sags slowly while energy loads (growth), plunges within about 15–30 minutes as the aurora
        breaks up and brightens (expansion), then returns toward zero over the next 40 to 80 minutes (recovery). The rest of the
        night stayed quiet: after midnight AL stayed above −100 nT.
      </p>
      <p className={s.fine}>
        Growth starts when the solar wind field (Bz) turned southward and stayed so until onset. Phase times are
        derived automatically from the data and are approximate to a few minutes. 2-minute values; times in UT. On narrow screens the chart ends at 00:30 UT.
      </p>
    </div>
  );
}
