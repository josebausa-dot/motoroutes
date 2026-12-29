import { MAP_BUTTONS_HEIGHT } from './PlannerMapButtons';
import { POI_BUTTON_SIZE, poiButtonsHeight } from './PlannerOptions';

/** Space between the screen edges and the column of panels. */
export const SCREEN_MARGIN = 16;
/** Space inside the map panel around its buttons and credits. */
export const MAP_INSET = 12;
const RIGHT_GAP = 12;
const LEFT_PADDING = 24;
const EDGE = 16;

/**
 * Padding for fitToCoordinates inside the map panel, so the whole route lands
 * clear of the buttons: the POI column on the right and the row at the bottom.
 */
export function routeEdgePadding() {
  return {
    top: MAP_INSET + EDGE,
    bottom: MAP_INSET + MAP_BUTTONS_HEIGHT + EDGE,
    right: POI_BUTTON_SIZE + MAP_INSET + RIGHT_GAP,
    left: LEFT_PADDING,
  };
}

/**
 * Whether the column of POI buttons fits in the map panel above the row of map
 * buttons; if not (an iPhone SE with the fields open), they go in a row.
 */
export function poiButtonsFitInColumn(mapHeight: number, withFit: boolean): boolean {
  const free = mapHeight - 2 * MAP_INSET - MAP_BUTTONS_HEIGHT - 8;
  return poiButtonsHeight(withFit) <= free;
}
