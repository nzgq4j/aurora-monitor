import s from './DarknessHeatmap.module.css';

/**
 * V12.2: hours of astronomical darkness (Sun more than 18° below the horizon) by latitude and month, for
 * both hemispheres, on the 15th of each month. Calculated from the solar declination (a standard
 * approximation, ignoring refraction and the equation of time, which change the totals by minutes).
 */
const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const LATS = Array.from({ length: 29 }, (_, i) => 70 - i * 5); // 70°N to 70°S

const rad = Math.PI / 180;
function declination(dayOfYear: number) {
  return -23.44 * Math.cos(((360 / 365) * (dayOfYear + 10)) * rad);
}
export function darkHours(lat: number, dayOfYear: number) {
  const d = declination(dayOfYear) * rad, p = lat * rad, h0 = -18 * rad;
  const cosH = (Math.sin(h0) - Math.sin(p) * Math.sin(d)) / (Math.cos(p) * Math.cos(d));
  if (cosH >= 1) return 24; // never above -18°: dark all day
  if (cosH <= -1) return 0; // never below -18°: no astronomical darkness
  return 24 - (2 * Math.acos(cosH)) / rad / 15;
}

const color = (h: number) => {
  // 0 h (no darkness) pale twilight blue-grey -> 24 h near black, with the app's night palette.
  const t = Math.min(1, h / 14);
  const mix = (a: number, b: number) => Math.round(a + (b - a) * t);
  return `rgb(${mix(111, 6)},${mix(138, 12)},${mix(163, 28)})`;
};

export function DarknessHeatmap() {
  const cw = 50, ch = 22, left = 70, top = 40;
  const W = left + cw * 12 + 20, H = top + ch * LATS.length + 70;
  const day = (m: number) => Math.round(m * 30.44 + 15);
  return (
    <div className={`lv ${s.root}`}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Heatmap of hours of astronomical darkness by latitude (70°N to 70°S) and month" className={s.svg}>
        <rect width={W} height={H} fill="#000" />
        {MONTHS.map((m, i) => <text key={i} x={left + i * cw + cw / 2} y={top - 12} className={s.axis} textAnchor="middle">{m}</text>)}
        {LATS.map((lat, r) => (
          <g key={lat}>
            {lat % 10 === 0 && <text x={left - 10} y={top + r * ch + ch / 2 + 6} className={s.axis} textAnchor="end">{lat === 0 ? '0°' : `${Math.abs(lat)}°${lat > 0 ? 'N' : 'S'}`}</text>}
            {MONTHS.map((_, c) => {
              const h = darkHours(lat, day(c));
              return <rect key={c} x={left + c * cw + 1} y={top + r * ch + 1} width={cw - 2} height={ch - 2} rx={3} fill={color(h)}>
                <title>{`${Math.abs(lat)}°${lat >= 0 ? 'N' : 'S'}, ${['January','February','March','April','May','June','July','August','September','October','November','December'][c]}: ${h.toFixed(1)} h of astronomical darkness`}</title>
              </rect>;
            })}
          </g>
        ))}
        <line x1={left} x2={left + cw * 12} y1={top + 14 * ch} y2={top + 14 * ch} stroke="#3A403C" strokeDasharray="4 4" />
        {/* Legend */}
        {[0, 4, 8, 12, 14].map((h, i) => (
          <g key={h}>
            <rect x={left + i * 90} y={H - 46} width={80} height={16} rx={4} fill={color(h)} stroke="#2A302C" />
            <text x={left + i * 90 + 40} y={H - 14} className={s.axis} textAnchor="middle">{h === 14 ? "14+ h" : `${h} h`}</text>
          </g>
        ))}
      </svg>
      <p className={s.note} aria-live="polite">
        Hours of full darkness (Sun more than 18° below the horizon) on the 15th of each month. Near 70° there is
        none from about April to August in the north, and October to February in the south. Calculated; approximate.
      </p>
    </div>
  );
}
