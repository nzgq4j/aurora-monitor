'use client';

import { DARK_ALT, sunAltitude } from '../lib/astro';
import { useI18n } from '../i18n/I18n';
import type { CloudHour } from '../lib/weather';
import s from './CloudDay.module.css';
import { usePalette } from '../lib/elegant';

/**
 * The cloud forecast for the next 24 hours at a place, hour by hour: bars for the cloud that matters for
 * aurora (low and middle in full, high at half weight), with the hours that are dark enough for aurora
 * shaded, and a row each for low, middle and high cloud underneath.
 */

/** The hours that are dark enough at the place (Sun ≤ DARK_ALT at the middle of the hour). */
export const darkHours = (hours: { t: number }[], lat: number, lon: number) => hours.map(h => sunAltitude(h.t + 18e5, lat, lon) <= DARK_ALT);

/** The longest run of hours that are both dark and clear enough (aurora-weighted cloud ≤ 30 %). */
export function bestWindow(hours: CloudHour[], dark: boolean[]): { from: number; to: number } | null {
  let best: { a: number; b: number } | null = null, a = -1;
  hours.forEach((h, i) => {
    const ok = dark[i] && h.aurora <= 30;
    if (ok && a < 0) a = i;
    if ((!ok || i === hours.length - 1) && a >= 0) {
      const b = ok ? i : i - 1;
      if (!best || b - a > best.b - best.a) best = { a, b };
      a = -1;
    }
  });
  return best ? { from: hours[(best as { a: number }).a].t, to: hours[(best as { b: number }).b].t + 36e5 } : null;
}

const barColor = (p: number, P: { green: string; amber: string; muted: string }) => (p < 30 ? P.green : p < 60 ? P.amber : P.muted);
const layerFill = (p: number, base: string) => `${base}${(0.08 + (p / 100) * 0.85).toFixed(2)})`;

export function CloudDayChart({ hours, dark, label }: { hours: CloudHour[]; dark: boolean[]; label: (t: number) => string }) {
  const C = usePalette();
  const { t } = useI18n();
  const n = hours.length || 1;
  const W = 600, top = 10, barH = 150, rowH = 18, gap = 6, axis = 26;
  const H = top + barH + 14 + 3 * (rowH + gap) + axis;
  const cw = W / n;
  const rowsY = top + barH + 14;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={s.chart} aria-hidden="true">
      <rect x="0" y="0" width={W} height={H} fill={C.plot} />
      {hours.map((_, i) => dark[i] && <rect key={`d${i}`} x={i * cw} y={0} width={cw + 0.5} height={top + barH} fill={C.darkShade} />)}
      {[25, 50, 75].map(p => <line key={p} x1="0" x2={W} y1={top + barH * (1 - p / 100)} y2={top + barH * (1 - p / 100)} stroke={C.grid} />)}
      <line x1="0" x2={W} y1={top + barH} y2={top + barH} stroke={C.gridDash} />
      {hours.map((h, i) => {
        const bh = Math.max(2, (h.aurora / 100) * barH);
        return <rect key={i} x={i * cw + cw * 0.18} y={top + barH - bh} width={cw * 0.64} height={bh} rx={Math.min(4, cw * 0.2)} fill={barColor(h.aurora, C)} opacity={i === 0 ? 1 : 0.85} />;
      })}
      <text x={W - 4} y={top + 12} textAnchor="end" className={s.tick}>100%</text>
      {(['low', 'mid', 'high'] as const).map((k, r) => (
        <g key={k}>
          {hours.map((h, i) => <rect key={i} x={i * cw + 0.5} y={rowsY + r * (rowH + gap)} width={cw - 1} height={rowH} rx="3" fill={layerFill(h[k], C.cloudLow)} />)}
          <text x="6" y={rowsY + r * (rowH + gap) + 13} className={s.rowLabel}>{t(`vc.cloud.${k}`)}</text>
        </g>
      ))}
      {hours.map((h, i) => (i % 3 === 0) && <text key={`t${i}`} x={i * cw + 2} y={H - 8} className={s.tick}>{i === 0 ? t('vc.cloudSheet.nowShort') : label(h.t)}</text>)}
    </svg>
  );
}
