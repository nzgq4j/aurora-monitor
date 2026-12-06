/**
 * Small helpers shared by the Learn data charts (server and client): time parsing, Kp notation and SVG paths.
 * Times in the data files are ISO strings in UT, such as "2024-05-10T17:05Z".
 */

export const C = {
  green: '#6CFF2B',
  lightGreen: '#a1ff85',
  yellow: '#fff195',
  pink: '#ff9595',
  blue: '#9fd3ff',
  soft: '#C9D0CB',
  muted: '#9AA39D',
  line2: '#2A302C',
  line3: '#3A403C',
} as const;

/** Milliseconds since the epoch for a data-file time ("2024-05-10T17:05Z"). */
export const ms = (iso: string) => Date.parse(iso);
export const HOUR = 3600_000;

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "17:05" (UT) from a time in ms. */
export function hhmm(t: number) {
  const d = new Date(t);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}
/** "10 May" (UT). */
export function dayMon(t: number) {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
}
/** "2024-10" -> "Oct 2024" (or "October 2024" with long). */
export function monthName(ym: string, long = false) {
  const [y, m] = ym.split('-').map(Number);
  return `${(long ? MONTH_LONG : MON)[m - 1]} ${y}`;
}

/** Kp (or Hp30) as a decimal of thirds -> the usual notation: 4.667 -> "5−", 5 -> "5", 5.333 -> "5+". */
export function kpText(v: number) {
  const n = Math.round(v * 3) / 3;
  const base = Math.round(n);
  const d = n - base;
  return d < -0.1 ? `${base}−` : d > 0.1 ? `${base}+` : `${base}`;
}

const f1 = (n: number) => Math.round(n * 10) / 10;

/** A polyline through (x, y) points; null y values break the line (data gaps). */
export function linePath(xs: number[], ys: (number | null)[]) {
  let d = '', pen = false;
  for (let i = 0; i < xs.length; i++) {
    const y = ys[i];
    if (y == null || !Number.isFinite(y)) { pen = false; continue; }
    d += `${pen ? 'L' : 'M'}${f1(xs[i])} ${f1(y)}`;
    pen = true;
  }
  return d;
}

/** A step line: value ys[i] held from x0s[i] to x1s[i]; null breaks it. */
export function stepPath(x0s: number[], x1s: number[], ys: (number | null)[]) {
  let d = '', pen = false;
  for (let i = 0; i < ys.length; i++) {
    const y = ys[i];
    if (y == null) { pen = false; continue; }
    d += `${pen ? 'L' : 'M'}${f1(x0s[i])} ${f1(y)}H${f1(x1s[i])}`;
    pen = true;
  }
  return d;
}

/** Contiguous runs where pred(value) holds; gaps (null) of up to `bridge` samples inside a run are kept in it. */
export function runs(values: (number | null)[], pred: (v: number) => boolean, bridge = 0) {
  const out: { a: number; b: number }[] = [];
  let start = -1, lastIn = -1;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    const yes = v != null && pred(v);
    if (yes) {
      if (start < 0) start = i;
      else if (i - lastIn - 1 > bridge) { out.push({ a: start, b: lastIn }); start = i; }
      lastIn = i;
    }
  }
  if (start >= 0) out.push({ a: start, b: lastIn });
  return out;
}

/** Index range [a, b) of the times (ISO strings) within [from, to). */
export function sliceIdx(t: string[], from: string, to: string) {
  const f = ms(from), e = ms(to);
  let a = t.findIndex(x => ms(x) >= f);
  if (a < 0) a = t.length;
  let b = t.findIndex(x => ms(x) >= e);
  if (b < 0) b = t.length;
  return [a, b] as const;
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Locale-independent UT dates (same text on server and client): "4 Jan 2016", "Mon 4 Jan 2016", "Jan '16". */
export function dateText(t: number, form: 'day' | 'weekday' | 'monthYY' | 'long' = 'day') {
  const d = new Date(t), y = d.getUTCFullYear(), m = d.getUTCMonth();
  if (form === 'monthYY') return `${MON[m]} '${String(y).slice(2)}`;
  if (form === 'long') return `${d.getUTCDate()} ${MONTH_LONG[m]} ${y}`;
  return `${form === 'weekday' ? `${WD[d.getUTCDay()]} ` : ''}${d.getUTCDate()} ${MON[m]} ${y}`;
}
