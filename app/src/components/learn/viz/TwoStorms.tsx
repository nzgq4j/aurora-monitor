import data from '../../../../content/learn/data/two-storms.json';
import storm from '../../../../content/learn/data/storm-2024-05.json';
import { HOUR, ms } from './chartKit';
import { TwoStormsClient } from './TwoStormsClient';

/**
 * V10.1: Kp over 72 hours for a coronal-hole high-speed stream (from 12 UT on 26 March 2017) and the CME storm of
 * May 2024 (from 12 UT on 10 May), on shared axes in hours since the start; optional hourly solar wind speed panel.
 * Data: GFZ Potsdam Kp; NASA OMNI2 hourly speed. Server part: trims the data for the client.
 */
export function TwoStorms() {
  const ev = (id: string) => data.events.find(e => e.id === id)!;
  const pack = (id: string) => {
    const e = ev(id), t0 = ms(e.start);
    return {
      kpH: e.kp.t.map(t => (ms(t) - t0) / HOUR), kp: e.kp.values,
      vH: e.speedHourly.t.map(t => (ms(t) - t0) / HOUR), v: e.speedHourly.values as (number | null)[],
    };
  };
  const shockH = (ms(storm.shockArrival) - ms(ev('cme').start)) / HOUR;
  return <TwoStormsClient ch={pack('coronalHole')} cme={pack('cme')} shockH={shockH} />;
}
