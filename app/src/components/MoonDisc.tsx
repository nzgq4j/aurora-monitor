'use client';

import type { MoonState } from '../lib/astro';
import { useI18n } from '../i18n/I18n';

/** The Moon's disc with its lit part, mirrored for the southern hemisphere. */
export function MoonDisc({ m, south, size = 44 }: { m: MoonState; south: boolean; size?: number }) {
  const { t } = useI18n();
  const r = 20, k = m.illumination;
  const litRight = m.waxing !== south;
  const rx = Math.abs(1 - 2 * k) * r;
  // Outer limb on the lit side, then back along the terminator (bulging out for a crescent, in for gibbous).
  const limb = litRight ? 1 : 0;
  const term = (k < 0.5) === litRight ? 0 : 1;
  const d = `M24 ${24 - r} A${r} ${r} 0 0 ${limb} 24 ${24 + r} A${rx.toFixed(2)} ${r} 0 0 ${term} 24 ${24 - r}Z`;
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} role="img" aria-label={t('moon.aria', { phase: t(`moon.${m.name}`), pct: Math.round(k * 100) })} style={{ flex: 'none' }}>
      <circle cx="24" cy="24" r={r} style={{ fill: '#1b1f1c', stroke: '#3a403c' }} />
      {k > 0.01 && <path d={d} style={{ fill: '#F2F0E6' }} />}
    </svg>
  );
}
