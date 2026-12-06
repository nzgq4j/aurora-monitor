import storm from '../../../../content/learn/data/storm-2024-05.json';
import { ms, sliceIdx } from './chartKit';
import { StormPanels, southSpells, type StormSeries } from './stormPanels';
import s from './DataChart.module.css';

/**
 * V7.1: annotated solar wind dashboard for 10 May 12 UT – 11 May 12 UT 2024 (NASA OMNI 5-minute values, time-shifted
 * to the bow shock nose): Bz, Bt, speed and density on a shared time axis, with the shock and the long strongly
 * southward Bz spells marked. Server component (static SVG).
 */
export const STORM_FROM = '2024-05-10T12:00Z';
export const STORM_TO = '2024-05-11T12:00Z';

/** The 24-hour window as plain arrays (also passed to the V7.2 replay's client part). */
export function stormWindow(): StormSeries & { kpT: number[]; kp: number[]; AE: (number | null)[]; SYMH: (number | null)[] } {
  const o = storm.omni5min;
  const [a, b] = sliceIdx(o.t, STORM_FROM, STORM_TO);
  const [ka, kb] = sliceIdx(storm.kp.t, STORM_FROM, STORM_TO);
  return {
    t: o.t.slice(a, b).map(ms),
    Bz: o.BzGSM.slice(a, b), Bt: o.Bt.slice(a, b), speed: o.speed.slice(a, b), density: o.density.slice(a, b),
    AE: o.AE.slice(a, b), SYMH: o.SYMH.slice(a, b),
    kpT: storm.kp.t.slice(ka, kb).map(ms), kp: storm.kp.values.slice(ka, kb),
  };
}

export const SHOCK = ms(storm.shockArrival);

export function StormDashboard() {
  const d = stormWindow();
  const spells = southSpells(d);
  const t0 = ms(STORM_FROM), t1 = ms(STORM_TO);
  const label = 'Four stacked charts of solar wind data from 12 UT on 10 May to 12 UT on 11 May 2024: Bz, Bt, speed and density. '
    + 'At the shock at 17:05 UT speed, density and field strength jump; from about 19:45 UT Bz stays strongly southward, down to about −44 nT, for hours at a time.';
  return (
    <div className={`lv ${s.root}`}>
      <StormPanels className={s.wide} W={720} fs={14} panelH={100} t0={t0} t1={t1} tickEvery={3} data={d} shock={SHOCK} spells={spells} label={label} />
      <StormPanels className={s.narrow} W={420} fs={15} panelH={112} t0={t0} t1={t1} tickEvery={6} data={d} shock={SHOCK} spells={spells} label={label} />
      <dl className={s.defs}>
        <dt style={{ color: '#6CFF2B' }}>Bz</dt><dd>North–south part of the magnetic field. Below zero (south, shaded) lets energy into Earth&apos;s magnetic field; the stronger and longer it stays south, the stronger the aurora tends to be.</dd>
        <dt>Bt</dt><dd>Total strength of the field. High Bt means Bz can swing far south.</dd>
        <dt style={{ color: '#fff195' }}>Speed</dt><dd>How fast the solar wind flows; it jumped at the shock.</dd>
        <dt style={{ color: '#9fd3ff' }}>Density</dt><dd>Particles per cubic centimetre; it piled up behind the shock.</dd>
      </dl>
      <p className={s.fine}>
        Pink bands: Bz at −15 nT or lower for 45 minutes or more. 5-minute values (speed and density: medians); gaps are
        missing data. Times in UT; measurements time-shifted to Earth&apos;s bow shock.
      </p>
    </div>
  );
}
