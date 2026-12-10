'use client';

import { DARK_ALT, sunAltitude } from '../lib/astro';
import { useI18n } from '../i18n/I18n';
import { INTL_TAG } from '../i18n/config';
import s from './SunDay.module.css';
import { usePalette } from '../lib/elegant';

/**
 * The Sun through one local day at a place (midnight to midnight in its time zone): the altitude curve, the
 * horizon, the line below which it is dark enough for aurora (DARK_ALT, 12° below), and now. Used small on
 * the Darkness tile and large in its detail sheet, with the day's times.
 */

const RISE = -0.833, LIGHT = -6;

/** Minutes the zone is ahead of UTC at an instant. */
function zoneOffset(t: number, tz?: string): number {
  if (!tz) return -new Date(t).getTimezoneOffset();
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - t) / 6e4;
}

/** Local midnight (as a UTC timestamp) of the day containing t in zone tz. */
export function dayStart(t: number, tz?: string): number {
  const off = zoneOffset(t, tz) * 6e4;
  const local = t + off;
  const mid = local - (((local % 864e5) + 864e5) % 864e5);
  return mid - zoneOffset(mid - off, tz) * 6e4;
}

export interface SunDayData {
  start: number;
  end: number;
  /** Altitude every 10 minutes from start to end. */
  curve: number[];
  firstLight: number | null; sunrise: number | null; sunset: number | null; lastLight: number | null;
  /** When it gets dark enough (evening) and stops being dark enough (morning), within the day. */
  darkFrom: number | null; darkUntil: number | null;
  /** Minutes of daylight (Sun above the horizon) and of darkness (below DARK_ALT) in the day. */
  daylight: number; darkness: number;
}

export function sunDay(lat: number, lon: number, t: number, tz?: string): SunDayData {
  const start = dayStart(t, tz), end = start + 864e5;
  const curve: number[] = [];
  for (let x = start; x <= end; x += 6e5) curve.push(sunAltitude(x, lat, lon));
  let firstLight = null, sunrise = null, sunset = null, lastLight = null, darkFrom = null, darkUntil = null;
  let daylight = 0, darkness = 0;
  let prev = sunAltitude(start, lat, lon);
  for (let x = start + 6e4; x <= end; x += 6e4) {
    const a = sunAltitude(x, lat, lon);
    const up = (lvl: number) => prev < lvl && a >= lvl, down = (lvl: number) => prev >= lvl && a < lvl;
    if (up(LIGHT) && firstLight === null) firstLight = x;
    if (up(RISE) && sunrise === null) sunrise = x;
    if (down(RISE)) sunset = x;
    if (down(LIGHT)) lastLight = x;
    if (prev <= DARK_ALT && a > DARK_ALT && darkUntil === null) darkUntil = x;
    if (prev > DARK_ALT && a <= DARK_ALT) darkFrom = x;
    if (a >= RISE) daylight += 1;
    if (a <= DARK_ALT) darkness += 1;
    prev = a;
  }
  return { start, end, curve, firstLight, sunrise, sunset, lastLight, darkFrom, darkUntil, daylight, darkness };
}

export function SunDayChart({ d, now, large = false }: { d: SunDayData; now: number; large?: boolean }) {
  const C = usePalette();
  const { locale } = useI18n();
  const W = large ? 600 : 220, H = large ? 300 : 84, pad = large ? 26 : 0;
  const plotH = H - pad;
  const min = -60, max = 60;
  const x = (t: number) => ((t - d.start) / (d.end - d.start)) * W;
  const y = (a: number) => (1 - (Math.max(min, Math.min(max, a)) - min) / (max - min)) * plotH;
  const pts = d.curve.map((a, i) => [(i / (d.curve.length - 1)) * W, y(a)] as const);
  const path = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join('');
  const nowIn = now >= d.start && now <= d.end;
  const nowAlt = d.curve[Math.round(((now - d.start) / 6e5))] ?? 0;
  const hours = [0, 6, 12, 18];
  const label = (h: number) => new Date(Date.UTC(2000, 0, 1, h)).toLocaleTimeString(INTL_TAG[locale], { hour: 'numeric', timeZone: 'UTC' });
  const id = large ? 'sd-l' : 'sd-s';
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={large ? s.large : s.small} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.skyTop} /><stop offset="1" stopColor={C.skyBottom} /></linearGradient>
        <clipPath id={`${id}-above`}><rect x="0" y="0" width={W} height={y(0)} /></clipPath>
      </defs>
      <rect x="0" y="0" width={W} height={y(0)} fill={`url(#${id}-sky)`} />
      <rect x="0" y={y(0)} width={W} height={y(DARK_ALT) - y(0)} fill={C.twilight} />
      <rect x="0" y={y(DARK_ALT)} width={W} height={plotH - y(DARK_ALT)} fill={C.night} />
      {large && hours.slice(1).map(h => <line key={h} x1={(h / 24) * W} x2={(h / 24) * W} y1="0" y2={plotH} stroke={C.gridDash} strokeDasharray="3 4" />)}
      <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke={C.horizon} strokeWidth={large ? 2 : 1.4} />
      <line x1="0" x2={W} y1={y(DARK_ALT)} y2={y(DARK_ALT)} stroke={C.green} strokeOpacity=".55" strokeDasharray="5 4" />
      <path d={path} fill="none" stroke={C.inkDim} strokeWidth={large ? 3 : 2} />
      <path d={path} fill="none" stroke={C.ink} strokeWidth={large ? 3.5 : 2.4} clipPath={`url(#${id}-above)`} />
      {nowIn && <circle cx={x(now)} cy={y(nowAlt)} r={large ? 9 : 5} fill={nowAlt <= DARK_ALT ? C.green : nowAlt > 0 ? C.amber : '#2c2c2e'} stroke="#fff" strokeWidth={large ? 2 : 1.5} />}
      {large && hours.map(h => <text key={h} x={(h / 24) * W + 6} y={H - 6} className={s.axis}>{label(h)}</text>)}
    </svg>
  );
}
