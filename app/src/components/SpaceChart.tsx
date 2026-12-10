'use client';

import { useId } from 'react';
import { useI18n } from '../i18n/I18n';
import { ticks, useWidth } from './Charts';
import { ShareButton } from './ShareButton';
import { dataCardBlob } from '../lib/shareCard';
import { sharePost, shareStamp } from '../lib/share';
import { SITE } from '../lib/site';
import { usePalette } from '../lib/elegant';

const f = (n: number) => Math.round(n * 10) / 10;
/** A gap longer than this breaks the line rather than joining across missing data. */
const GAP = 12e5;

export interface Series {
  points: { t: number; v: number | null }[];
  color: string;
  /** Dashed throughout (a secondary line, such as Bt). */
  dashed?: boolean;
  /** Fill between the line and zero where the value is negative (Bz south). */
  fillNegative?: boolean;
  /** Fill under the line, fading down. */
  area?: boolean;
  /** Graduated colour by value: the line (and its fill) blends from stop to stop; outside them it keeps the end colour. */
  stops?: { v: number; color: string }[];
  /** Values after now are a forecast, drawn dashed. */
  forecast?: boolean;
}
export interface Threshold { v: number; color: string; label: string }
export interface LegendItem { color: string; label: string; dash?: boolean }

/**
 * A space-weather chart in a rounded card: labelled grid, dashed threshold lines, a blue Now line, then a
 * legend and a one-line caption under the card. Times are UT, as in the rest of the solar data.
 */
export function SpaceChart({ title, unit, decimals = 0, series, thresholds = [], zero, legend, caption, now }: {
  title: string; unit: string; decimals?: number; series: Series[]; thresholds?: Threshold[]; zero?: boolean;
  legend: LegendItem[]; caption: string; now: number;
}) {
  const C = usePalette();
  const [ref, W] = useWidth<HTMLDivElement>();
  const i18n = useI18n();
  const { t, num } = i18n;
  const uid = useId().replace(/:/g, '');
  const H = 200, X0 = 40, X1 = W - 14, TOP = 26, BOT = 172;
  const all = series.flatMap(s => s.points).filter((p): p is { t: number; v: number } => p.v !== null);
  const main = series[0].points.filter((p): p is { t: number; v: number } => p.v !== null);
  const last = [...main].reverse().find(p => p.t <= now) ?? main[main.length - 1];

  let lo = Math.min(...all.map(p => p.v), ...thresholds.map(x => x.v)), hi = Math.max(...all.map(p => p.v), ...thresholds.map(x => x.v));
  if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  const pad = (hi - lo) * 0.08 || 1;
  lo -= pad; hi += pad;
  if (!zero && lo < 0 && Math.min(...all.map(p => p.v)) >= 0) lo = 0;
  const ys = ticks(lo, hi);
  lo = Math.min(lo, ys[0]); hi = Math.max(hi, ys[ys.length - 1]);
  const t0 = all.length ? Math.min(...all.map(p => p.t)) : now - 864e5;
  const t1 = Math.max(now, ...all.map(p => p.t));
  const x = (v: number) => X0 + ((v - t0) / (t1 - t0 || 1)) * (X1 - X0);
  const y = (v: number) => BOT - ((v - lo) / (hi - lo || 1)) * (BOT - TOP);

  // Runs of points without long gaps, each split where the forecast starts.
  const runs = (s: Series) => {
    const pts = s.points.filter((p): p is { t: number; v: number } => p.v !== null);
    const out: { pts: typeof pts; dashed: boolean }[] = [];
    let cur: (typeof out)[number] | null = null;
    pts.forEach((p, i) => {
      const dashed = !!s.dashed || (!!s.forecast && p.t > now);
      const gap = i > 0 && p.t - pts[i - 1].t > GAP;
      if (!cur || gap || cur.dashed !== dashed) {
        cur = { pts: cur && !gap ? [pts[i - 1], p] : [p], dashed };
        out.push(cur);
      } else cur.pts.push(p);
    });
    return out;
  };
  const line = (pts: { t: number; v: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${f(x(p.t))} ${f(y(p.v))}`).join(' ');
  const every = (W < 480 ? 6 : 3) * 36e5;
  const hours: number[] = [];
  for (let h = Math.ceil(t0 / every) * every; h <= t1; h += every) hours.push(h);
  const nowX = x(now);

  return (
    <section className="space-chart">
      <div className="space-chart-head">
        <h3>{title}</h3>
        <span className="space-chart-aside">
          {last && <span className="mono" style={{ color: series[0].stops ? colorAt(series[0], last.v) : series[0].color }}>{num(last.v, decimals)} {unit}</span>}
          <ShareButton label={`${t('tonight.share')}: ${title}`} name={`polar-lights-${title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}.png`}
            text={sharePost(t, title, `${last ? `${num(last.v, decimals)} ${unit}. ` : ''}${caption}`)} url={`${SITE.url}/sun`}
            stamp={`${last?.t}|${last?.v}|${i18n.locale}`}
            draw={async () => {
              const svg = ref.current?.querySelector('svg');
              return dataCardBlob({
                kicker: last ? `${shareStamp(i18n, last.t)} · ${num(last.v, decimals)} ${unit}` : shareStamp(i18n, now), title, title2: '', line: caption, source: 'NOAA SWPC', site: SITE.domain,
                body: { kind: 'chart', image: svg ? await chartImage(svg) : null, aspect: svg ? svg.viewBox.baseVal.width / svg.viewBox.baseVal.height : 3, legend },
              });
            }} />
        </span>
      </div>
      <div className="space-chart-card" ref={ref}>
        {W > 0 && main.length > 1 ? (
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }} role="img"
            aria-label={`${title}, ${t('chart.lastHours', { n: 24 })}${last ? `, ${t('chart.latest', { value: `${num(last.v, decimals)} ${unit}` })}` : ''}`}>
            <defs>
              {series.map((s, i) => s.stops && (
                <linearGradient key={i} id={`${uid}-g${i}`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={BOT} y2={TOP}>
                  {gradStops(s, lo, hi).map((g, k) => <stop key={k} offset={g.o} stopColor={g.c} />)}
                </linearGradient>
              ))}
              <linearGradient id={`${uid}-fade`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={TOP} y2={BOT}>
                <stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#fff" stopOpacity=".06" />
              </linearGradient>
              <mask id={`${uid}-fadem`} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}><rect x="0" y="0" width={W} height={H} fill={`url(#${uid}-fade)`} /></mask>
              <clipPath id={`${uid}-neg`}><rect x={X0} y={y(0)} width={Math.max(0, X1 - X0)} height={Math.max(0, BOT - y(0))} /></clipPath>
            </defs>
            {ys.map(v => (
              <g key={v}>
                <line x1={X0} x2={X1} y1={f(y(v))} y2={f(y(v))} stroke="#fff" strokeOpacity={zero && v === 0 ? .4 : .09} strokeDasharray={zero && v === 0 ? '3 3' : undefined} />
                <text x={X0 - 8} y={f(y(v)) + 4} className="space-chart-tick" textAnchor="end">{num(v, String(v).split('.')[1]?.length ?? 0)}</text>
              </g>
            ))}
            {hours.map(h => (
              <g key={h}>
                <line x1={f(x(h))} x2={f(x(h))} y1={TOP} y2={BOT} stroke="#fff" strokeOpacity=".08" strokeDasharray="2 4" />
                <text x={f(x(h))} y={BOT + 20} className="space-chart-tick" textAnchor="middle">{new Date(h).toISOString().slice(11, 16)}</text>
              </g>
            ))}
            {thresholds.map(th => (
              <g key={th.v}>
                <line x1={X0} x2={X1} y1={f(y(th.v))} y2={f(y(th.v))} stroke={th.color} strokeWidth="1.4" strokeDasharray="6 5" />
                <text x={X0 + 6} y={f(y(th.v)) - 6} fill={th.color} className="space-chart-label">{th.label}</text>
              </g>
            ))}
            {series.map((s, i) => runs(s).map((r, k) => {
              const d = line(r.pts);
              const base = `L${f(x(r.pts[r.pts.length - 1].t))} ${f(s.fillNegative ? y(0) : BOT)} L${f(x(r.pts[0].t))} ${f(s.fillNegative ? y(0) : BOT)} Z`;
              const stroke = s.stops ? `url(#${uid}-g${i})` : s.color;
              return (
                <g key={`${i}-${k}`}>
                  {s.area && !r.dashed && <path d={`${d} ${base}`} fill={stroke} mask={`url(#${uid}-fadem)`} />}
                  {s.fillNegative && <path d={`${d} ${base}`} fill={stroke} fillOpacity=".3" clipPath={`url(#${uid}-neg)`} />}
                  <path d={d} fill="none" stroke={stroke} strokeWidth={s.dashed ? 2 : 2.4} strokeDasharray={r.dashed ? '5 4' : undefined} strokeLinejoin="round" strokeLinecap="round" />
                </g>
              );
            }))}
            <line x1={f(nowX)} x2={f(nowX)} y1={TOP - 6} y2={BOT} stroke={C.now} strokeWidth="2.5" />
            <g transform={`translate(${f(Math.min(nowX, X1 - 22))} 0)`}>
              <rect x="-24" y="2" width="48" height="20" rx="5" fill={C.nowBg} />
              <text x="0" y="16" textAnchor="middle" className="space-chart-now">{t('chart.now')}</text>
            </g>
          </svg>
        ) : W > 0 ? (
          <div style={{ height: H, display: 'grid', placeItems: 'center', color: C.muted, fontWeight: 600 }}>{t('chart.noRecent')}</div>
        ) : <div style={{ height: H }} />}
      </div>
      <ul className="space-chart-legend">
        {legend.map(l => (
          <li key={l.label}><i className={l.dash ? 'dash' : ''} style={{ background: l.dash ? `repeating-linear-gradient(90deg, ${l.color} 0 5px, transparent 5px 8px)` : l.color }} aria-hidden="true" />{l.label}</li>
        ))}
      </ul>
      <p className="space-chart-caption">{caption}</p>
    </section>
  );
}

/**
 * The chart's SVG as a picture for a share card: a copy with the page's styles written onto its text (an SVG
 * drawn as an image has no access to the page's CSS or web fonts), drawn at twice its size.
 */
async function chartImage(svg: SVGSVGElement): Promise<CanvasImageSource | null> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const src = svg.querySelectorAll('text'), dst = copy.querySelectorAll('text');
  src.forEach((el, i) => {
    const cs = getComputedStyle(el);
    dst[i].setAttribute('fill', cs.fill);
    dst[i].setAttribute('font-size', cs.fontSize);
    dst[i].setAttribute('font-weight', cs.fontWeight);
    dst[i].setAttribute('font-family', "'Barlow', 'Helvetica Neue', Arial, sans-serif");
  });
  const vb = svg.viewBox.baseVal;
  copy.setAttribute('width', String(vb.width * 2)); copy.setAttribute('height', String(vb.height * 2));
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}

const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = (c: number[]) => `#${c.map(n => Math.round(n).toString(16).padStart(2, '0')).join('')}`;

/** The colour a graduated line has at `v`: blended between the stops either side, or the end colour outside them. */
export function colorAt(s: Series, v: number) {
  const st = s.stops ?? [];
  if (!st.length) return s.color;
  if (v <= st[0].v) return st[0].color;
  for (let i = 1; i < st.length; i++) {
    if (v <= st[i].v) {
      const k = (v - st[i - 1].v) / (st[i].v - st[i - 1].v || 1), a = rgb(st[i - 1].color), b = rgb(st[i].color);
      return hex(a.map((n, j) => n + (b[j] - n) * k));
    }
  }
  return st[st.length - 1].color;
}

/** The graduated colour sampled up the plot, as gradient offsets from the bottom (lo) to the top (hi). */
function gradStops(s: Series, lo: number, hi: number) {
  const N = 32;
  return Array.from({ length: N + 1 }, (_, k) => ({ o: k / N, c: colorAt(s, lo + ((hi - lo) * k) / N) }));
}
