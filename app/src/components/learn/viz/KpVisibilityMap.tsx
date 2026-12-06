import { worldLandPath } from './worldLand';
import { KpVisibilityMapClient } from './KpVisibilityMapClient';

/** V6.1: Kp visibility map (server part: the land outline; the client part draws the Kp lines). */
export function KpVisibilityMap() {
  return <KpVisibilityMapClient land={worldLandPath()} />;
}
