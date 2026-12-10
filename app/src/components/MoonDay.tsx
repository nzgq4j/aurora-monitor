'use client';

import { DARK_ALT, moon, moonAltitude, sunAltitude, type MoonState } from '../lib/astro';
import { useI18n } from '../i18n/I18n';
import { INTL_TAG } from '../i18n/config';
import { dayStart } from './SunDay';
import { MoonDisc } from './MoonDisc';
import s from './SunDay.module.css';
import { usePalette } from '../lib/elegant';

/**
 * The Moon through one local day at a place (midnight to midnight in its time zone): its height, when it
 * rises and sets, the hours that are dark enough for aurora, and how much of that darkness is free of
 * moonlight. Plus the dates of the coming phases and the next seven days' Moons. For the Moon detail sheet.
 */

const SYNODIC = 29.530589;

export interface MoonDayData {
  start: number; end: number;
  /** Moon altitude, and whether the sky is dark enough (Sun ≤ DARK_ALT), every 10 minutes. */
  curve: number[]; dark: boolean[];
  rise: number | null; set: number | null;
  /** Minutes that are dark enough and either moonless or lit by a thin Moon (< 25 %). */
  moonFree: number;
}

export function moonDay(lat: number, lon: number, t: number, illumination: number, tz?: string): MoonDayData {
  const start = dayStart(t, tz), end = start + 864e5;
  const curve: number[] = [], dark: boolean[] = [];
  for (let x = start; x <= end; x += 6e5) { curve.push(moonAltitude(x, lat, lon)); dark.push(sunAltitude(x, lat, lon) <= DARK_ALT); }
  let rise = null, set = null, moonFree = 0;
  let prev = moonAltitude(start, lat, lon);
  for (let x = start + 6e4; x <= end; x += 6e4) {
    const a = moonAltitude(x, lat, lon);
    if (prev < 0 && a >= 0 && rise === null) rise = x;
    if (prev >= 0 && a < 0 && set === null) set = x;
    if (sunAltitude(x, lat, lon) <= DARK_ALT && (a < 0 || illumination < 0.25)) moonFree += 1;
    prev = a;
  }
  return { start, end, curve, dark, rise, set, moonFree };
}

/** When the next new, first quarter, full and last quarter moons fall (mean synodic month from the phase now). */
export function nextPhases(now: number, phase: number) {
  const at = (target: number) => now + ((((target - phase) % 1) + 1) % 1) * SYNODIC * 864e5;
  return [
    { name: 'full' as const, t: at(0.5) }, { name: 'new' as const, t: at(0) },
    { name: 'firstQuarter' as const, t: at(0.25) }, { name: 'lastQuarter' as const, t: at(0.75) },
  ].sort((a, b) => a.t - b.t);
}

/** Index ranges [from, to] where the flags are true. */
function runs(flags: boolean[]): [number, number][] {
  const out: [number, number][] = [];
  flags.forEach((f, i) => { if (f && (i === 0 || !flags[i - 1])) out.push([i, i]); if (f) out[out.length - 1][1] = i; });
  return out;
}

export function MoonDayChart({ d, now }: { d: MoonDayData; now: number }) {
  const C = usePalette();
  const { locale } = useI18n();
  const W = 600, H = 300, pad = 26, plotH = H - pad;
  const x = (t: number) => ((t - d.start) / (d.end - d.start)) * W;
  const y = (a: number) => (1 - (Math.max(-60, Math.min(70, a)) + 60) / 130) * plotH;
  const step = W / (d.curve.length - 1);
  const path = d.curve.map((a, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)} ${y(a).toFixed(1)}`).join('');
  const nowIn = now >= d.start && now <= d.end;
  const nowAlt = d.curve[Math.round((now - d.start) / 6e5)] ?? 0;
  const label = (h: number) => new Date(Date.UTC(2000, 0, 1, h)).toLocaleTimeString(INTL_TAG[locale], { hour: 'numeric', timeZone: 'UTC' });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={s.large} aria-hidden="true">
      <defs><clipPath id="md-above"><rect x="0" y="0" width={W} height={y(0)} /></clipPath></defs>
      <rect x="0" y="0" width={W} height={plotH} fill={C.plotAlt} />
      {runs(d.dark).map(([a, b]) => <rect key={a} x={Math.max(0, a * step - step / 2)} y="0" width={(b - a + 1) * step} height={plotH} fill={C.darkShade} />)}
      {[6, 12, 18].map(h => <line key={h} x1={(h / 24) * W} x2={(h / 24) * W} y1="0" y2={plotH} stroke={C.gridDash} strokeDasharray="3 4" />)}
      <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke={C.horizon} strokeWidth="2" />
      <path d={path} fill="none" stroke={C.inkDim} strokeWidth="3" />
      <path d={path} fill="none" stroke={C.ink} strokeWidth="3.5" clipPath="url(#md-above)" />
      {nowIn && <circle cx={x(now)} cy={y(nowAlt)} r="9" fill={nowAlt > 0 ? C.ink : '#2c2c2e'} stroke="#fff" strokeWidth="2" />}
      <rect x="0" y={plotH} width={W} height={pad} fill={C.plot} />
      {[0, 6, 12, 18].map(h => <text key={h} x={(h / 24) * W + 6} y={H - 7} className={s.axis}>{label(h)}</text>)}
    </svg>
  );
}

/** The Moon at local noon on each of the next `n` days. */
export function MoonWeek({ lat, lon, from, tz, n = 7 }: { lat: number; lon: number; from: number; tz?: string; n?: number }) {
  const { locale } = useI18n();
  const days: { t: number; m: MoonState }[] = [];
  const first = dayStart(from, tz);
  for (let i = 0; i < n; i++) { const noon = first + i * 864e5 + 432e5; days.push({ t: noon, m: moon(noon, lat, lon) }); }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, gap: 4 }}>
      {days.map(({ t, m }) => (
        <div key={t} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <span style={{ font: '600 12px var(--f-mono)', color: 'var(--muted)' }}>{new Date(t).toLocaleDateString(INTL_TAG[locale], { weekday: 'short', ...(tz ? { timeZone: tz } : {}) })}</span>
          <MoonDisc m={m} south={lat < 0} size={36} />
          <span style={{ font: '600 12px var(--f-mono)', color: 'var(--soft)' }}>{Math.round(m.illumination * 100)}%</span>
        </div>
      ))}
    </div>
  );
}
