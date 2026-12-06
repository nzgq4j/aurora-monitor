'use client';

import { useId, useState } from 'react';
import { HOUR, dayMon, hhmm, kpText } from './chartKit';
import { StormPanels, type StormSeries } from './stormPanels';
import { useWidth } from './useWidth';
import s from './DataChart.module.css';

/**
 * V7.2 (client part): step through 24 hours of the May 2024 storm. Hour h covers 12+h UT on 10 May onwards; the
 * traces are revealed up to the end of that hour. Callout texts were written from the data (NASA OMNI 5-minute
 * values; Kp from GFZ Potsdam).
 */
type Moment = { from: number; to: number; title: string; what: string; view: string };
const MOMENTS: Moment[] = [
  {
    from: 0, to: 4, title: 'Quiet before the storm',
    what: 'Speed about 400–450 km/s, Bt under 5 nT and Bz within about 3 nT of zero. Density crept up from about 3 to 17 per cm³ after 15 UT.',
    view: 'Nothing unusual yet: aurora only at its usual high latitudes.',
  },
  {
    from: 5, to: 5, title: 'Shock arrival, 17:05 UT',
    what: 'Within minutes speed jumped from about 450 to 600–700 km/s, density from about 17 to 40 per cm³ and Bt from 4 to about 19 nT. Bz swung south, to −26 nT by 17:35 UT.',
    view: 'The storm had begun, and alerts went out. Europe was still in daylight.',
  },
  {
    from: 6, to: 7, title: 'Bz turns strongly south',
    what: 'Bz reached −39 nT in the 18 UT hour. Kp was 9− for 18–21 UT, and the auroral electrojet index (AE) peaked near 3,500 nT around 19:45 UT.',
    view: 'The auroral oval was expanding fast toward mid-latitudes while Europe was in evening twilight.',
  },
  {
    from: 8, to: 9, title: 'Hours of southward field',
    what: 'From 19:45 to 22:30 UT Bz stayed between about −20 and −41 nT. This long southward spell is what drives a great storm.',
    view: 'As darkness fell in Europe, aurora was widely reported and photographed far south of its usual range.',
  },
  {
    from: 10, to: 11, title: 'A brief northward swing',
    what: 'In the 22 UT hour Bt peaked near 70 nT and Bz swung from −38 to +43 nT, then stayed mostly northward until midnight (some data missing after 23:10 UT).',
    view: 'Activity can ease when Bz turns north, but the storm was far from over.',
  },
  {
    from: 12, to: 15, title: 'Peak of the storm',
    what: 'Bz fell to −44 nT at 00:40 UT and stayed far south until about 04:25 UT. Kp reached 9 (00–03 UT), and the ring current index SYM-H bottomed out near −500 nT around 02:15 UT: the strongest storm since 2003.',
    view: 'Night over the Americas: aurora was widely reported across North America, far south of its usual range.',
  },
  {
    from: 16, to: 17, title: 'A short pause',
    what: 'Bz turned north from about 04:25 to 06:10 UT.',
    view: 'Dawn was approaching in the Americas.',
  },
  {
    from: 18, to: 23, title: 'Still stormy, then slowly recovering',
    what: 'Bz went strongly south again (06:10–07:25 and 08:25–10:35 UT, down to −38 nT) and Kp was back at 9 for 09–12 UT. Kp did not drop below 5 until 06 UT on 12 May; recovery took until 12–13 May.',
    view: 'Daylight in Europe and the Americas, but evening in New Zealand and Australia, where aurora australis was widely seen.',
  },
];

const KEYS: { key: keyof Omit<StormSeries, 't'>; name: string; unit: string }[] = [
  { key: 'Bz', name: 'Bz', unit: 'nT' }, { key: 'Bt', name: 'Bt', unit: 'nT' }, { key: 'speed', name: 'Speed', unit: 'km/s' }, { key: 'density', name: 'Density', unit: '/cm³' },
];

export function StormReplayClient({ t0, t1, shock, data, kpT, kp }: { t0: number; t1: number; shock: number; data: StormSeries; kpT: number[]; kp: number[] }) {
  const N = Math.round((t1 - t0) / HOUR);
  const [h, setH] = useState(5);
  const id = useId();
  const [ref, w] = useWidth<HTMLDivElement>(700);
  const W = Math.round(Math.max(300, Math.min(760, w)));
  const narrow = W < 520;
  const a = t0 + h * HOUR, b = a + HOUR;
  const m = MOMENTS.find(x => h >= x.from && h <= x.to)!;
  const ki = kpT.findIndex(t => a >= t && a < t + 3 * HOUR);

  const stat = (k: keyof Omit<StormSeries, 't'>) => {
    const v = data[k].filter((x, i): x is number => x != null && data.t[i] >= a && data.t[i] < b);
    if (!v.length) return null;
    return { min: Math.min(...v), max: Math.max(...v) };
  };
  const range = (k: keyof Omit<StormSeries, 't'>) => {
    const r = stat(k);
    if (!r) return 'no data';
    const f = (n: number) => (k === 'density' || k === 'Bz' || k === 'Bt' ? Math.round(n) : Math.round(n / 10) * 10).toString().replace('-', '−');
    return f(r.min) === f(r.max) ? f(r.min) : `${f(r.min)} to ${f(r.max)}`;
  };
  const when = `${hhmm(a)}–${hhmm(b)} UT, ${dayMon(a)} 2024`;

  return (
    <div className={`lv ${s.root}`}>
      <div className={s.head}>
        <span className={s.k}>Hour {h + 1} of {N}</span>
        <span className={s.when}>{when}</span>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button type="button" className={s.btn} onClick={() => setH(Math.max(0, h - 1))} disabled={h === 0} aria-label="Previous hour">◀ Prev</button>
        <label htmlFor={id} className="sr-only">Hour</label>
        <input id={id} type="range" min={0} max={N - 1} step={1} value={h} className={s.range} onChange={e => setH(+e.target.value)}
          aria-valuetext={when} style={{ flex: 1 }} />
        <button type="button" className={s.btn} onClick={() => setH(Math.min(N - 1, h + 1))} disabled={h === N - 1} aria-label="Next hour">Next ▶</button>
      </div>

      <div ref={ref} style={{ marginTop: 10 }}>
        <StormPanels W={W} fs={13} panelH={narrow ? 74 : 70} gap={8} t0={t0} t1={t1} tickEvery={narrow ? 6 : 3}
          data={data} revealTo={b} cursor={b} shock={b > shock ? shock : undefined}
          label={`Solar wind Bz, Bt, speed and density from 12 UT on 10 May 2024, shown up to ${hhmm(b)} UT ${dayMon(b)}.`} />
      </div>

      <div className={s.head} style={{ marginTop: 10, marginBottom: 0 }}>
        <div className={s.seg} role="group" aria-label="Key moments">
          {MOMENTS.map(x => (
            <button key={x.from} type="button" aria-pressed={x === m} onClick={() => setH(x.from)} title={x.title}
              aria-label={`${hhmm(t0 + x.from * HOUR)} UT: ${x.title}`}
              style={{ padding: narrow ? '6px 9px' : undefined }}>
              {hhmm(t0 + x.from * HOUR)}
            </button>
          ))}
        </div>
      </div>

      <div className={s.panel} aria-live="polite">
        <h3>{m.title}</h3>
        <p className={s.read}>
          {when}: {KEYS.map(k => `${k.name} ${range(k.key)} ${k.unit}`).join(' · ')}
          {ki >= 0 ? ` · Kp ${kpText(kp[ki])} (${hhmm(kpT[ki])}–${hhmm(kpT[ki] + 3 * HOUR)} UT)` : ''}
        </p>
        <p>{m.what}</p>
        <p className={s.view}><b>What it meant for viewers:</b> {m.view}</p>
      </div>
      <p className={s.fine}>
        Use the buttons, the slider (arrow keys) or the key-moment times. Readings are the range of 5-minute values in the
        selected hour; Kp is for its 3-hour block. Times in UT.
      </p>
    </div>
  );
}
