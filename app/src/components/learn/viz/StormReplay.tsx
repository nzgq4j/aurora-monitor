import { STORM_FROM, STORM_TO, SHOCK, stormWindow } from './StormDashboard';
import { ms } from './chartKit';
import { StormReplayClient } from './StormReplayClient';

/** V7.2: guided hour-by-hour replay of 10 May 12 UT – 11 May 12 UT 2024 (server part: trims the data). */
export function StormReplay() {
  const d = stormWindow();
  return (
    <StormReplayClient
      t0={ms(STORM_FROM)} t1={ms(STORM_TO)} shock={SHOCK}
      data={{ t: d.t, Bz: d.Bz, Bt: d.Bt, speed: d.speed, density: d.density }}
      kpT={d.kpT} kp={d.kp}
    />
  );
}
