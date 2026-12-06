import type { ComponentType } from 'react';
import { CmeTransit } from './CmeTransit';
import { BzSwitch } from './BzSwitch';
import { OvalGrowth } from './OvalGrowth';
import { KpVisibilityMap } from './KpVisibilityMap';
import { GeoLatFinder } from './GeoLatFinder';
import { EyeVsCamera } from './EyeVsCamera';
import { PhotoSettings } from './PhotoSettings';

/**
 * Interactive visualizations by id (see registry.tsx). OvalGrowth, KpVisibilityMap and GeoLatFinder are server
 * components (they prepare the globe frames or the land outline) wrapping client parts; the others are client
 * components. Every one renders a meaningful default state on the server.
 */
export const INTERACTIVE: Record<string, ComponentType> = {
  'v4-3': CmeTransit,
  'v5-2': BzSwitch,
  'v5-3': OvalGrowth,
  'v6-1': KpVisibilityMap,
  'v11-1': GeoLatFinder,
  'v14-3': EyeVsCamera,
  'v15-2': PhotoSettings,
};
