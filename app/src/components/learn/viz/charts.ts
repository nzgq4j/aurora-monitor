import type { ComponentType } from 'react';
import { DarknessHeatmap } from './DarknessHeatmap';
import { SunspotCycles } from './SunspotCycles';
import { SolarCycleStatus } from './SolarCycleStatus';
import { RecurrenceCalendar } from './RecurrenceCalendar';
import { KpVsHp30 } from './KpVsHp30';
import { StormDashboard } from './StormDashboard';
import { StormReplay } from './StormReplay';
import { SubstormPhases } from './SubstormPhases';
import { TwoStorms } from './TwoStorms';
import { NightIntensity } from './NightIntensity';
import { ActivityByMonth } from './ActivityByMonth';

/**
 * Data-chart visualizations by id (see registry.tsx). Static charts are server components (SVG built on the server,
 * with a desktop and a phone layout); interactive ones pass trimmed arrays to a small client part.
 */
export const CHARTS: Record<string, ComponentType> = {
  'v2-1': SunspotCycles,
  'v2-3': SolarCycleStatus,
  'v3-3': RecurrenceCalendar,
  'v6-3': KpVsHp30,
  'v7-1': StormDashboard,
  'v7-2': StormReplay,
  'v9-3': SubstormPhases,
  'v10-1': TwoStorms,
  'v10-3': NightIntensity,
  'v12-1': ActivityByMonth,
  'v12-2': DarknessHeatmap,
};
