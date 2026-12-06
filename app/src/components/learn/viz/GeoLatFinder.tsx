import { worldLandPath } from './worldLand';
import { GeoLatFinderClient } from './GeoLatFinderClient';

/** V11.1: geomagnetic latitude finder (server part: the land outline; the client part does the rest). */
export function GeoLatFinder() {
  return <GeoLatFinderClient land={worldLandPath()} />;
}
