import { G_SCALE } from './astro';

/**
 * The Now page's headline level. Kp is a 3-hour index that lags what the aurora is doing, so the live solar
 * wind and OVATION's hemispheric power can lift it: strongly southward Bz with high power means the
 * magnetosphere is taking in energy now, whatever the last Kp said. Storms (G1–G5) stay defined by Kp alone,
 * as NOAA's scale is. Live values only count while they're fresh.
 */
export type ActivityLevel = 'unavailable' | 'quiet' | 'unsettled' | 'active' | 'storm';
const RANK: Record<ActivityLevel, number> = { unavailable: -1, quiet: 0, unsettled: 1, active: 2, storm: 3 };

/** Solar wind older than this, or hemispheric power older than that, is ignored. */
const WIND_FRESH = 30 * 6e4, HEMI_FRESH = 90 * 6e4;

export function activityLevel(
  kp: number | null,
  wind: { t: number; bz: number | null } | null,
  hemi: { t: number; north: number } | null,
  now = Date.now(),
): { level: ActivityLevel; g: number; lifted: boolean } {
  if (kp === null) return { level: 'unavailable', g: 0, lifted: false };
  const g = G_SCALE(kp);
  if (g > 0) return { level: 'storm', g, lifted: false };
  const fromKp: ActivityLevel = kp >= 4 ? 'active' : kp >= 3 ? 'unsettled' : 'quiet';
  const bz = wind && wind.bz !== null && now - wind.t <= WIND_FRESH ? wind.bz : null;
  const hp = hemi && now - hemi.t <= HEMI_FRESH ? hemi.north : null;
  const south = bz !== null && bz <= -5;
  const fromNow: ActivityLevel = (hp !== null && hp >= 50) || (south && hp !== null && hp >= 30) ? 'active'
    : (hp !== null && hp >= 20) || south ? 'unsettled' : 'quiet';
  const lifted = RANK[fromNow] > RANK[fromKp];
  return { level: lifted ? fromNow : fromKp, g: 0, lifted };
}
