import ss from '../../../../content/learn/data/sunspots.json';
import { SunspotCyclesClient } from './SunspotCyclesClient';

/**
 * V2.1: monthly and 13-month smoothed sunspot number, 1996 to the latest month (SILSO, Royal Observatory of
 * Belgium), with Cycles 23–25 and five major geomagnetic storms marked. Server part: passes the arrays.
 */
export function SunspotCycles() {
  return <SunspotCyclesClient months={ss.months} monthly={ss.monthly} smoothed={ss.smoothed} cycles={ss.cycles} />;
}
