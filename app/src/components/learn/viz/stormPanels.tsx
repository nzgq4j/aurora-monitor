import { C, HOUR, dayMon, hhmm, linePath, runs } from './chartKit';
import s from './DataChart.module.css';

/**
 * Stacked solar wind panels (Bz, Bt, speed, density) on a shared UT time axis, used by V7.1 (static, annotated)
 * and V7.2 (replay). No data import here: callers pass the trimmed arrays, so the client part stays small.
 */
export type StormSeries = { t: number[]; Bz: (number | null)[]; Bt: (number | null)[]; speed: (number | null)[]; density: (number | null)[] };
type Key = 'Bz' | 'Bt' | 'speed' | 'density';

export const PANELS: { key: Key; name: string; unit: string; min: number; max: number; ticks: number[]; color: string }[] = [
  { key: 'Bz', name: 'Bz', unit: 'nT', min: -50, max: 50, ticks: [-40, -20, 0, 20, 40], color: C.green },
  { key: 'Bt', name: 'Bt', unit: 'nT', min: 0, max: 75, ticks: [0, 25, 50, 75], color: C.soft },
  { key: 'speed', name: 'Speed', unit: 'km/s', min: 300, max: 900, ticks: [300, 500, 700, 900], color: C.yellow },
  { key: 'density', name: 'Density', unit: 'per cm³', min: 0, max: 60, ticks: [0, 20, 40, 60], color: C.blue },
];

/** Strongly southward spells: Bz at or below -15 nT for at least 45 min (gaps up to 10 min bridged). */
export function southSpells(d: StormSeries) {
  const step = d.t[1] - d.t[0];
  return runs(d.Bz, v => v <= -15, 2)
    .filter(r => (r.b - r.a + 1) * step >= 45 * 60_000)
    .map(r => ({ from: d.t[r.a], to: d.t[r.b] + step }));
}

export type PanelOpts = {
  W: number; fs: number; panelH: number; gap?: number; t0: number; t1: number; tickEvery: number;
  /** Only draw data before this time (replay). */
  revealTo?: number;
  /** A cursor line at this time (replay). */
  cursor?: number;
  shock?: number;
  /** Shade and label the strongly-south spells. */
  spells?: { from: number; to: number }[];
  className?: string;
  label: string;
};

export function StormPanels(o: PanelOpts & { data: StormSeries }) {
  const { W, fs, panelH, t0, t1, data } = o;
  const gap = o.gap ?? 12;
  const L = fs * 3.1, R = 8, T = o.shock ? fs + 12 : 6, B = fs * 2 + 16;
  const H = T + PANELS.length * panelH + (PANELS.length - 1) * gap + B;
  const X = (t: number) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
  const xs = data.t.map(X);
  const ticks: number[] = [];
  for (let t = t0; t <= t1; t += o.tickEvery * HOUR) ticks.push(t);
  const reveal = o.revealTo ?? Infinity;
  const bottom = T + PANELS.length * panelH + (PANELS.length - 1) * gap;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`${s.svg} ${o.className ?? ''}`} role="img" aria-label={o.label}>
      {PANELS.map((p, i) => {
        const top = T + i * (panelH + gap);
        const Y = (v: number) => top + (1 - (Math.max(p.min, Math.min(p.max, v)) - p.min) / (p.max - p.min)) * panelH;
        const vals = data[p.key].map((v, j) => (data.t[j] < reveal ? (v == null ? null : Y(v)) : null));
        return (
          <g key={p.key}>
            <rect x={L} y={top} width={W - L - R} height={panelH} fill="#050605" stroke={C.line2} />
            {p.key === 'Bz' && o.spells?.map(sp => (
              <rect key={sp.from} x={X(sp.from)} y={top} width={X(sp.to) - X(sp.from)} height={panelH} fill={C.pink} fillOpacity={0.14} />
            ))}
            {p.ticks.map(v => (
              <g key={v}>
                <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className={v === 0 && p.key === 'Bz' ? s.zero : s.grid} />
                {v !== p.min && <text x={L - 5} y={Y(v) + fs * 0.35} textAnchor="end" fontSize={fs - 2} className={s.tick}>{String(v).replace('-', '−')}</text>}
              </g>
            ))}
            {p.key === 'Bz' && <path d={southArea(xs, data.Bz, reveal, data.t, Y)} fill={C.green} fillOpacity={0.22} />}
            <path d={linePath(xs, vals)} fill="none" stroke={p.color} strokeWidth={p.key === 'Bz' ? 1.8 : 1.5} strokeLinejoin="round" />
            <text x={L + 6} y={top + fs + 2} fontSize={fs} className={`${s.labHi} ${s.halo}`}>
              {p.name} <tspan className={s.tick} fontSize={fs - 2}>{p.unit}</tspan>
            </text>
            {p.key === 'Bz' && (
              <>
                <text x={L + 6} y={Y(0) - 5} fontSize={fs - 2} className={`${s.tick} ${s.halo}`}>north ↑</text>
                <text x={L + 6} y={Y(0) + fs + 1} fontSize={fs - 2} className={`${s.tick} ${s.halo}`}>south ↓</text>
              </>
            )}
            {p.key === 'Bz' && o.spells && o.spells.length > 0 && (
              <text x={X(o.spells[0].from) + 4} y={top + panelH - 6} fontSize={fs - 2} className={`${s.lab} ${s.halo}`} style={{ fill: C.pink }}>
                {W < 500 ? 'strongly south' : 'strongly south (−15 nT or lower)'}
              </text>
            )}
          </g>
        );
      })}
      {o.shock && (
        <g>
          <line x1={X(o.shock)} x2={X(o.shock)} y1={T - 4} y2={bottom} stroke="#fff" strokeWidth={1.3} strokeDasharray="5 4" />
          <text x={X(o.shock)} y={T - 8} textAnchor="middle" fontSize={fs - 1} className={`${s.labHi} ${s.halo}`}>Shock {hhmm(o.shock)} UT</text>
        </g>
      )}
      {o.cursor != null && (
        <g>
          <line x1={X(o.cursor)} x2={X(o.cursor)} y1={T} y2={bottom} stroke={C.green} strokeWidth={2} />
        </g>
      )}
      {ticks.map(t => (
        <g key={t}>
          <line x1={X(t)} x2={X(t)} y1={bottom} y2={bottom + 5} className={s.axis} />
          <text x={X(t)} y={bottom + fs + 6} textAnchor={t === t0 ? 'start' : t === t1 ? 'end' : 'middle'} fontSize={fs - 1} className={s.tick}>{hhmm(t).slice(0, 2)}</text>
          {(t === t0 || new Date(t).getUTCHours() === 0) && (
            <text x={X(t)} y={bottom + 2 * fs + 10} textAnchor={t === t0 ? 'start' : 'middle'} fontSize={fs - 1} className={s.tickHi}>{dayMon(t)}</text>
          )}
        </g>
      ))}
      <text x={W - R} y={bottom + 2 * fs + 10} textAnchor="end" fontSize={fs - 1} className={s.tick}>UT</text>
    </svg>
  );
}

/** Closed area between the zero line and the negative part of Bz (breaks at gaps). */
function southArea(xs: number[], bz: (number | null)[], reveal: number, t: number[], Y: (v: number) => number) {
  let d = '', open = false, lastX = 0;
  const y0 = Math.round(Y(0) * 10) / 10;
  for (let i = 0; i < xs.length; i++) {
    const v = bz[i];
    const x = Math.round(xs[i] * 10) / 10;
    if (v == null || t[i] >= reveal) {
      if (open) { d += `L${lastX} ${y0}Z`; open = false; }
      continue;
    }
    const y = Math.round(Y(Math.min(0, v)) * 10) / 10;
    d += open ? `L${x} ${y}` : `M${x} ${y0}L${x} ${y}`;
    open = true; lastX = x;
  }
  if (open) d += `L${lastX} ${y0}Z`;
  return d;
}
