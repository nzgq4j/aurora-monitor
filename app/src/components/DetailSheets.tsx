'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useI18n } from '../i18n/I18n';
import type { Hour24 } from '../lib/weather';
import type { Conditions } from '../app/api/conditions/route';
import { BottomSheet } from './BottomSheet';
import s from './ViewingConditions.module.css';
import c from './CloudDay.module.css';
import { usePalette } from '../lib/elegant';

/**
 * Detail sheets for the Viewing conditions tiles other than darkness, cloud and the Moon: aurora chance,
 * the Kp needed, temperature, wind, precipitation, visibility and lens dew. Each has a headline, a 24-hour
 * chart where the data is hourly (dark hours shaded), the key times, and what it means for a night out.
 */

export type Kind = 'aurora' | 'kp' | 'temp' | 'wind' | 'precip' | 'vis' | 'dew';

interface Series { values: (number | null)[]; color: string; kind: 'line' | 'bar'; dash?: boolean; width?: number }

/** An hourly chart over the next 24 hours: lines and bars on one axis, dark hours shaded. */
export function HourChart({ times, series, dark, min, max, unit, label, zero }: {
  times: number[]; series: Series[]; dark: boolean[]; min: number; max: number; unit: string; label: (t: number) => string; zero?: number;
}) {
  const C = usePalette();
  const { t } = useI18n();
  const n = times.length || 1, W = 600, top = 24, ph = 200, axis = 28, H = top + ph + axis, cw = W / n;
  const y = (v: number) => top + ph * (1 - (Math.max(min, Math.min(max, v)) - min) / (max - min || 1));
  const ticks = [min, (min + max) / 2, max].map(v => Math.round(v));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={c.chart} aria-hidden="true">
      <rect x="0" y="0" width={W} height={H} fill={C.plot} />
      {dark.map((d, i) => d && <rect key={`d${i}`} x={i * cw} y={top} width={cw + 0.6} height={ph} fill={C.darkShade} />)}
      {ticks.map(v => <g key={v}><line x1="0" x2={W} y1={y(v)} y2={y(v)} stroke={C.grid} /><text x={W - 4} y={y(v) - 4} textAnchor="end" className={c.tick}>{v}{unit}</text></g>)}
      {zero !== undefined && zero > min && zero < max && <line x1="0" x2={W} y1={y(zero)} y2={y(zero)} stroke={C.gridDash} strokeDasharray="4 4" />}
      {series.map((se, k) => se.kind === 'bar'
        ? <g key={k}>{se.values.map((v, i) => v !== null && v > min && <rect key={i} x={i * cw + cw * 0.2} y={y(v)} width={cw * 0.6} height={y(min) - y(v)} rx="3" fill={se.color} />)}</g>
        : <path key={k} d={se.values.map((v, i) => (v === null ? '' : `${i && se.values[i - 1] !== null ? 'L' : 'M'}${(i * cw + cw / 2).toFixed(1)} ${y(v).toFixed(1)}`)).join('')}
            fill="none" stroke={se.color} strokeWidth={se.width ?? 3} strokeDasharray={se.dash ? '6 5' : undefined} strokeLinejoin="round" strokeLinecap="round" />)}
      {times.map((x, i) => i % 3 === 0 && <text key={x} x={i * cw + 2} y={H - 8} className={c.tick}>{i === 0 ? t('vc.cloudSheet.nowShort') : label(x)}</text>)}
    </svg>
  );
}

function Rows({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className={s.rows}>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

function Legend({ items }: { items: [string, string, boolean?][] }) {
  return (
    <span className={s.legend}>
      {items.map(([color, text, dash]) => <span key={text} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ width: 22, borderTop: `3px ${dash ? 'dashed' : 'solid'} ${color}` }} />{text}</span>)}
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i className={s.lgDarkBox} style={{ marginLeft: 0 }} />{useI18n().t('vc.cloudSheet.legendDark')}</span>
    </span>
  );
}

export function DetailSheet({ kind, onClose, hours, dark, cond, kp, clock, hourLabel, look }: {
  kind: Kind; onClose: () => void; hours: Hour24[]; dark: boolean[]; cond: Conditions | null; kp: number | null;
  clock: (t: number) => string; hourLabel: (t: number) => string; look: 'north' | 'south';
}) {
  const C = usePalette();
  const { t, num } = useI18n();
  const times = hours.map(h => h.t);
  const at = (h: Hour24 | undefined) => (h ? clock(h.t) : '—');
  const by = (f: (h: Hour24) => number, max = false) => (hours.length ? hours.reduce((a, b) => ((max ? f(b) > f(a) : f(b) < f(a)) ? b : a)) : undefined);
  const F = (x: number) => Math.round(x * 9 / 5 + 32);
  const mph = (x: number) => Math.round(x * 0.621371);
  const now = hours[0];
  const head = (big: ReactNode, sub: ReactNode) => <div><span className={s.sheetBig}>{big}</span><span className={s.sheetSub}>{sub}</span></div>;
  const title = t(({ aurora: 'info.sky.m.aurora', kp: 'vc.d.kp.title', temp: 'vc.temp', wind: 'vc.wind', precip: 'vc.precip', vis: 'vc.visibility', dew: 'vc.dew' } as const)[kind]);
  let body: ReactNode = null;

  if (kind === 'aurora') {
    const a = cond?.aurora;
    body = <>
      {head(a ? `${a.nearby}%` : '—', t('vc.d.aurora.sub'))}
      <Rows rows={[
        [t('vc.d.aurora.overhead'), a ? `${a.overhead}%` : '—'],
        [t(`vc.d.aurora.nearby.${look}`), a ? `${a.nearby}%` : '—'],
        [t('vc.d.aurora.validFor'), a?.forecastAt ? clock(a.forecastAt) : '—'],
        [t('vc.d.kpNow'), kp === null ? '—' : num(kp, 1)],
      ]} />
      <p className={s.note}>{t('vc.d.aurora.explain')}</p>
      <Link href="/map" className={s.cta}>{t('home.openMap')}</Link>
    </>;
  } else if (kind === 'kp') {
    const need = cond?.kpNeeded ?? null;
    const gap = kp !== null && need !== null ? need - kp : null;
    body = <>
      {head(need === null ? '—' : `Kp ${need}`, t('vc.d.kp.sub'))}
      <Rows rows={[
        [t('vc.d.kp.magLat'), cond ? `${num(cond.magLat, 1)}°` : '—'],
        [t('vc.d.kpNow'), kp === null ? '—' : num(kp, 1)],
        [t('vc.d.kp.status'), gap === null ? '—' : gap <= 0 ? t('vc.d.kp.enough') : t('vc.d.kp.short', { n: num(gap, 1) })],
      ]} />
      <p className={s.note}>{t('vc.d.kp.explain')}</p>
      <span className={s.links}>
        <Link href="/learn/kp-index-explained">{t('vc.d.kp.learnKp')} →</Link>
        <Link href="/learn/where-to-see-aurora">{t('vc.d.kp.learnWhere')} →</Link>
      </span>
    </>;
  } else if (kind === 'temp' && now) {
    const lo = by(h => h.temp), hi = by(h => h.temp, true), cold = by(h => h.feels);
    const vals = hours.flatMap(h => [h.temp, h.feels]);
    const min = Math.floor(Math.min(...vals) / 5) * 5 - 5, max = Math.ceil(Math.max(...vals) / 5) * 5 + 5;
    body = <>
      {head(`${num(Math.round(now.temp))}°C`, `${num(F(now.temp))}°F · ${t('vc.feels', { c: num(Math.round(now.feels)), f: num(F(now.feels)) })}`)}
      <HourChart times={times} dark={dark} label={hourLabel} min={min} max={max} unit="°" zero={0}
        series={[{ values: hours.map(h => h.feels), color: C.blue, kind: 'line', dash: true }, { values: hours.map(h => h.temp), color: C.ink, kind: 'line' }]} />
      <Legend items={[[C.ink, t('vc.temp')], [C.blue, t('vc.d.temp.feels'), true]]} />
      <Rows rows={[
        [t('vc.d.temp.low'), lo ? `${num(Math.round(lo.temp))}°C · ${at(lo)}` : '—'],
        [t('vc.d.temp.high'), hi ? `${num(Math.round(hi.temp))}°C · ${at(hi)}` : '—'],
        [t('vc.d.temp.coldest'), cold ? `${num(Math.round(cold.feels))}°C · ${at(cold)}` : '—'],
      ]} />
      <p className={s.note}>{t('vc.d.temp.dress')}</p>
    </>;
  } else if (kind === 'wind' && now) {
    const strongest = by(h => h.gust, true), calm = by(h => h.wind);
    const max = Math.max(20, Math.ceil(Math.max(...hours.map(h => h.gust)) / 10) * 10);
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
    body = <>
      {head(<>{num(Math.round(now.wind))}<small style={{ fontSize: 20 }}> km/h</small></>, `${num(mph(now.wind))} mph · ${t('vc.wind.from', { dir: t(`sky.dir.${dirs[Math.round(now.dir / 45) % 8]}`) })} · ${t('vc.gusts', { kmh: num(Math.round(now.gust)), mph: num(mph(now.gust)) })}`)}
      <HourChart times={times} dark={dark} label={hourLabel} min={0} max={max} unit=""
        series={[{ values: hours.map(h => h.wind), color: C.orange, kind: 'bar' }, { values: hours.map(h => h.gust), color: C.ink, kind: 'line', width: 2.5 }]} />
      <Legend items={[[C.orange, t('vc.d.wind.speed')], [C.ink, t('vc.d.wind.gusts')]]} />
      <Rows rows={[
        [t('vc.d.wind.strongest'), strongest ? `${num(Math.round(strongest.gust))} km/h · ${at(strongest)}` : '—'],
        [t('vc.d.wind.calmest'), calm ? `${num(Math.round(calm.wind))} km/h · ${at(calm)}` : '—'],
      ]} />
      <p className={s.note}>{t('vc.d.wind.explain')}</p>
    </>;
  } else if (kind === 'precip' && now) {
    const total = hours.reduce((a, h) => a + h.precip, 0), snow = hours.reduce((a, h) => a + h.snow, 0);
    const wettest = by(h => h.precipProb ?? 0, true), dry = hours.find(h => (h.precipProb ?? 0) < 20 && h.precip < 0.1);
    body = <>
      {head(`${wettest?.precipProb ?? 0}%`, t('vc.d.precip.sub'))}
      <HourChart times={times} dark={dark} label={hourLabel} min={0} max={100} unit="%"
        series={[{ values: hours.map(h => h.precipProb), color: C.blue, kind: 'bar' }]} />
      <Legend items={[[C.blue, t('vc.d.precip.chance')]]} />
      <Rows rows={[
        [t('vc.d.precip.total'), `${num(total, 1)} mm`],
        [t('vc.d.precip.snow'), snow >= 0.1 ? `${num(snow, 1)} cm` : '—'],
        [t('vc.d.precip.wettest'), wettest && (wettest.precipProb ?? 0) > 0 ? `${wettest.precipProb}% · ${at(wettest)}` : '—'],
        [t('vc.d.precip.dry'), dry ? (dry === hours[0] ? t('vc.cloudSheet.nowShort') : at(dry)) : t('vc.d.none24')],
      ]} />
      <p className={s.note}>{t('vc.d.precip.explain')}</p>
    </>;
  } else if (kind === 'vis' && now) {
    const km = (h: Hour24) => (h.visibility ?? 0) / 1000;
    const worst = by(km), best = by(km, true);
    body = <>
      {head(now.visibility === null ? '—' : `${num(Math.round(km(now)))} km`, now.visibility === null ? '' : `${num(Math.round(km(now) * 0.621371))} mi`)}
      <HourChart times={times} dark={dark} label={hourLabel} min={0} max={30} unit=" km"
        series={[{ values: hours.map(h => (h.visibility === null ? null : km(h))), color: C.soft, kind: 'line' }]} />
      <Legend items={[[C.soft, t('vc.visibility')]]} />
      <Rows rows={[
        [t('vc.d.vis.worst'), worst ? `${num(km(worst), 1)} km · ${at(worst)}` : '—'],
        [t('vc.d.vis.best'), best ? `${num(Math.round(km(best)))} km · ${at(best)}` : '—'],
      ]} />
      <p className={s.note}>{t('vc.d.vis.explain')}</p>
    </>;
  } else if (kind === 'dew' && now) {
    const riskiest = by(h => h.temp - h.dew);
    const vals = hours.flatMap(h => [h.temp, h.dew]);
    const min = Math.floor(Math.min(...vals) / 5) * 5 - 5, max = Math.ceil(Math.max(...vals) / 5) * 5 + 5;
    const spread = now.temp - now.dew;
    body = <>
      {head(t(spread < 2 ? 'vc.dew.high' : spread < 4 ? 'vc.dew.some' : 'vc.dew.low'), t('vc.d.dew.sub', { d: num(spread, 1) }))}
      <HourChart times={times} dark={dark} label={hourLabel} min={min} max={max} unit="°" zero={0}
        series={[{ values: hours.map(h => h.temp), color: C.ink, kind: 'line' }, { values: hours.map(h => h.dew), color: C.blue, kind: 'line', dash: true }]} />
      <Legend items={[[C.ink, t('vc.temp')], [C.blue, t('vc.d.dew.point'), true]]} />
      <Rows rows={[
        [t('vc.d.dew.humidity'), `${now.humidity}%`],
        [t('vc.d.dew.riskiest'), riskiest ? `${at(riskiest)} · ${num(riskiest.temp - riskiest.dew, 1)}°` : '—'],
        [t('vc.d.dew.frost'), t(hours.some(h => h.temp <= 0 && h.temp - h.dew < 3) ? 'vc.d.dew.frostYes' : 'vc.d.dew.frostNo')],
      ]} />
      <p className={s.note}>{t('vc.d.dew.explain')}</p>
    </>;
  } else body = <p className={s.note}>{t('common.noData')}</p>;

  return (
    <BottomSheet title={title} onClose={onClose}>
      <div className={s.sheet}>
        {body}
      </div>
    </BottomSheet>
  );
}
