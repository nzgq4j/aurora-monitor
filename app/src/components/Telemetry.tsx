'use client';

import { useEffect, useState } from 'react';
import type { SolarActivity } from '../app/api/solar/route';
import type { KpPoint } from '../lib/feeds';
import { useI18n } from '../i18n/I18n';
import { INTL_TAG } from '../i18n/config';
import type { MessageKey } from '../i18n/core';

/**
 * Elegant Mode's space-weather telemetry: the numbers behind the oval in one compact table — planetary Kp,
 * solar wind speed, the interplanetary magnetic field (Bz, By, Bt), proton density and hemispheric power —
 * each with its last 24 hours as a fine sparkline, tabular figures and its source.
 */
type Row = { key: MessageKey; unit: string; value: number | null; digits: number; series: (number | null)[]; zero?: boolean; tone?: 'south' | 'calm' | null };

function Spark({ values, zero }: { values: (number | null)[]; zero?: boolean }) {
  const W = 120, H = 26, pad = 2;
  const xs = values.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] !== null);
  if (xs.length < 2) return <svg className="tele-spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" />;
  let lo = Math.min(...xs.map(p => p[1])), hi = Math.max(...xs.map(p => p[1]));
  if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  if (hi - lo < 1e-6) { hi += 1; lo -= 1; }
  const n = values.length - 1 || 1;
  const X = (i: number) => pad + (i / n) * (W - 2 * pad), Y = (v: number) => pad + (1 - (v - lo) / (hi - lo)) * (H - 2 * pad);
  const d = xs.map(([i, v], k) => `${k ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  const [li, lv] = xs[xs.length - 1];
  return (
    <svg className="tele-spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {zero && <line x1={pad} x2={W - pad} y1={Y(0)} y2={Y(0)} className="tele-zero" />}
      <path d={d} className="tele-line" />
      <circle cx={X(li)} cy={Y(lv)} r="1.8" className="tele-dot" />
    </svg>
  );
}

export function Telemetry({ kp, kpSeries, forecast }: { kp: number | null; kpSeries: KpPoint[]; forecast: number | null }) {
  const { t, num, locale } = useI18n();
  const [data, setData] = useState<SolarActivity | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const load = () => fetch('/api/solar').then(r => (r.ok ? r.json() : Promise.reject())).then((d: SolarActivity) => { if (live) { setData(d); setFailed(false); } }).catch(() => { if (live) setFailed(true); });
    load();
    const id = setInterval(load, 3e5);
    return () => { live = false; clearInterval(id); };
  }, []);
  const wind = data?.wind ?? [], hemi = data?.hemi ?? [];
  const last = <K extends 'speed' | 'bz' | 'by' | 'bt' | 'density'>(k: K) => { for (let i = wind.length - 1; i >= 0; i--) { const v = wind[i][k]; if (v !== null) return v; } return null; };
  // Hourly samples keep the sparklines fine-lined without 288 points each.
  const hourly = (k: 'speed' | 'bz' | 'by' | 'bt' | 'density') => wind.filter((_, i) => i % 6 === 0 || i === wind.length - 1).map(p => p[k]);
  const dayAgo = Date.now() - 864e5;
  const kpPast = kpSeries.filter(p => p.kind !== 'predicted' && p.t >= dayAgo - 3 * 36e5);
  const bz = last('bz');
  const rows: Row[] = [
    { key: 'tele.kp', unit: '', value: kp, digits: 2, series: kpPast.map(p => p.kp) },
    { key: 'tele.speed', unit: 'km/s', value: last('speed'), digits: 0, series: hourly('speed') },
    { key: 'tele.bz', unit: 'nT', value: bz, digits: 1, series: hourly('bz'), zero: true, tone: bz === null ? null : bz <= -5 ? 'south' : null },
    { key: 'tele.by', unit: 'nT', value: last('by'), digits: 1, series: hourly('by'), zero: true },
    { key: 'tele.bt', unit: 'nT', value: last('bt'), digits: 1, series: hourly('bt') },
    { key: 'tele.density', unit: 'p/cm³', value: last('density'), digits: 1, series: hourly('density') },
    { key: 'tele.hpN', unit: 'GW', value: hemi.length ? hemi[hemi.length - 1].north : null, digits: 0, series: hemi.filter((_, i) => i % 6 === 0 || i === hemi.length - 1).map(p => p.north) },
    { key: 'tele.hpS', unit: 'GW', value: hemi.length ? hemi[hemi.length - 1].south : null, digits: 0, series: hemi.filter((_, i) => i % 6 === 0 || i === hemi.length - 1).map(p => p.south) },
  ];
  const utc = (ms: number) => new Date(ms).toLocaleTimeString(INTL_TAG[locale], { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' });
  const windAt = wind.length ? wind[wind.length - 1].t : null;
  return (
    <section className="telemetry" aria-labelledby="telemetry-h">
      <div className="tele-head">
        <h2 id="telemetry-h" className="tele-title">{t('tele.title')}</h2>
        <span className="tele-span mono">{t('tele.span')}</span>
      </div>
      <div className="tele-rows" role="table" aria-label={t('tele.title')}>
        {rows.map(r => (
          <div key={r.key} className={'tele-row' + (r.tone ? ` ${r.tone}` : '')} role="row">
            <span className="tele-label" role="rowheader">{t(r.key)}</span>
            <span className="tele-value mono" role="cell">
              {r.value === null ? '—' : `${r.value > 0 && r.zero ? '+' : ''}${num(r.value, r.digits)}`}<small>{r.unit}</small>
            </span>
            <span role="cell"><Spark values={r.series} zero={r.zero} /></span>
          </div>
        ))}
      </div>
      <p className="tele-source mono">
        {failed && !data ? t('tele.unavailable') : t('tele.source', { wind: windAt ? utc(windAt) : '—', forecast: forecast ? utc(forecast) : '—' })}
      </p>
    </section>
  );
}
