import st from '../../../../content/learn/data/solar-cycle-status.json';
import ss from '../../../../content/learn/data/sunspots.json';
import { C, dateText, linePath, monthName } from './chartKit';
import s from './DataChart.module.css';

/**
 * V2.3: dated Solar Cycle 25 status widget (SILSO): the latest 13-month smoothed sunspot number, the latest monthly
 * value, the Cycle 25 maximum and the months since then, with a sparkline of the smoothed curve since 2019.
 * Refresh content/learn/data/solar-cycle-status.json and sunspots.json quarterly. Server component.
 */
export function SolarCycleStatus() {
  const a = ss.months.indexOf('2019-01');
  const months = ss.months.slice(a), sm = ss.smoothed.slice(a);
  const last = sm.reduce<number>((k, v, i) => (v != null ? i : k), 0);
  const mi = months.indexOf(st.cycle25MaxMonth);
  const W = 320, H = 92, L = 4, R = 4, T = 22, Bm = 18;
  const X = (i: number) => L + (i / (months.length - 1)) * (W - L - R);
  const Y = (v: number) => T + (1 - v / 180) * (H - T - Bm);
  const years = months.map((m, i) => ({ m, i })).filter(({ m }) => /^20(19|21|23|25)-01$/.test(m));
  const asOf = monthName(st.latestSmoothedMonth, true);

  return (
    <div className={`lv ${s.root}`} style={{ padding: 0 }}>
      <div style={{ padding: '14px 16px 4px', display: 'flex', flexWrap: 'wrap', gap: '6px 12px', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <span className={s.k}>Solar Cycle 25 status</span>
        <span className={s.k} style={{ color: 'var(--green)' }}>Updated quarterly; data SILSO</span>
      </div>
      <div className={s.statusGrid}>
      <div>
      <div style={{ padding: '4px 16px 0' }}>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>
          As of <b style={{ color: '#fff' }}>{asOf}</b>: smoothed sunspot number
        </p>
        <p style={{ margin: '2px 0 0', font: '800 44px/1.05 var(--f-display)', color: 'var(--green)' }}>
          {st.latestSmoothed.toFixed(1)}
        </p>
        <p style={{ margin: '4px 0 0', fontSize: 14, lineHeight: 1.45, color: 'var(--muted)' }}>
          13-month average; monthly value {st.latestMonthly.toFixed(1)} for {monthName(st.latestMonthlyMonth, true)}
        </p>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, padding: '12px 16px 0' }}>
        <div className={s.panel} style={{ marginTop: 0 }}>
          <span className={s.k}>Cycle 25 maximum</span>
          <p style={{ margin: '2px 0 0', font: '700 24px var(--f-display)', color: '#fff' }}>{st.cycle25MaxSmoothed.toFixed(1)}</p>
          <p className={s.read} style={{ margin: 0 }}>{monthName(st.cycle25MaxMonth, true)}</p>
        </div>
        <div className={s.panel} style={{ marginTop: 0 }}>
          <span className={s.k}>Since maximum</span>
          <p style={{ margin: '2px 0 0', font: '700 24px var(--f-display)', color: '#fff' }}>{st.monthsSinceMax} months</p>
          <p className={s.read} style={{ margin: 0 }}>to {monthName(st.latestSmoothedMonth)}</p>
        </div>
      </div>
      </div>
      <div style={{ padding: '10px 16px 6px' }}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img"
          aria-label={`Sparkline of the smoothed sunspot number from January 2019 to ${asOf}: it rises from about 2 to a maximum of ${st.cycle25MaxSmoothed} in ${monthName(st.cycle25MaxMonth, true)}, then falls to ${st.latestSmoothed}.`}>
          <line x1={L} x2={W - R} y1={Y(0)} y2={Y(0)} className={s.axis} />
          <path d={linePath(months.map((_, i) => X(i)), sm.map(v => (v == null ? null : Y(v))))} fill="none" stroke={C.green} strokeWidth={2.5} strokeLinejoin="round" />
          <circle cx={X(mi)} cy={Y(st.cycle25MaxSmoothed)} r={4} fill="#fff" stroke="#000" strokeWidth={1.5} />
          <text x={X(mi) - 7} y={Y(st.cycle25MaxSmoothed) + 1} textAnchor="end" fontSize={11} className={s.val}>max</text>
          <circle cx={X(last)} cy={Y(sm[last]!)} r={3.5} fill={C.green} />
          {years.map(({ m, i }) => (
            <text key={m} x={X(i)} y={H - 3} textAnchor={i === 0 ? 'start' : 'middle'} fontSize={11} className={s.tick}>{m.slice(0, 4)}</text>
          ))}
        </svg>
      </div>
      </div>
      <p className={s.fine} style={{ margin: '0 16px 14px' }}>
        The smoothed value needs six months of data on each side, so it trails the latest monthly value by about six months.
        Retrieved {dateText(Date.parse(st.retrieved), 'long')}.
      </p>
    </div>
  );
}
