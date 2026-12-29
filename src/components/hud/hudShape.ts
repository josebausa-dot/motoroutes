/** A corner of a HUD shape: top-left, top-right, bottom-right, bottom-left. */
export type HudCorner = 'tl' | 'tr' | 'br' | 'bl';

/** The cut of the HUD sheet: top right and bottom left. */
export const DEFAULT_CUT_CORNERS: readonly HudCorner[] = ['tr', 'bl'];

/**
 * SVG path of a rectangle with some corners cut in a 45° diagonal, inset by
 * `inset` so a stroke of twice that width stays inside the box.
 */
export function cutCornerPath(
  width: number,
  height: number,
  cut: number,
  corners: readonly HudCorner[] = DEFAULT_CUT_CORNERS,
  inset = 0,
): string {
  const c = Math.max(0, Math.min(cut, width / 2, height / 2));
  const has = (corner: HudCorner) => corners.includes(corner);
  const left = inset;
  const top = inset;
  const right = width - inset;
  const bottom = height - inset;
  const points: [number, number][] = [];
  if (has('tl')) points.push([left, top + c], [left + c, top]);
  else points.push([left, top]);
  if (has('tr')) points.push([right - c, top], [right, top + c]);
  else points.push([right, top]);
  if (has('br')) points.push([right, bottom - c], [right - c, bottom]);
  else points.push([right, bottom]);
  if (has('bl')) points.push([left + c, bottom], [left, bottom - c]);
  else points.push([left, bottom]);
  return `M ${points.map(([x, y]) => `${round(x)} ${round(y)}`).join(' L ')} Z`;
}

/** Triangles that cover the cut corners (to hide what is under them, like a map). */
export function cornerMaskPath(width: number, height: number, cut: number, corners: readonly HudCorner[] = DEFAULT_CUT_CORNERS): string {
  const c = Math.max(0, Math.min(cut, width / 2, height / 2));
  const triangles: Record<HudCorner, [number, number][]> = {
    tl: [[0, 0], [c, 0], [0, c]],
    tr: [[width - c, 0], [width, 0], [width, c]],
    br: [[width, height - c], [width, height], [width - c, height]],
    bl: [[0, height - c], [c, height], [0, height]],
  };
  return corners
    .map((corner) => `M ${triangles[corner].map(([x, y]) => `${round(x)} ${round(y)}`).join(' L ')} Z`)
    .join(' ');
}

const round = (value: number) => Math.round(value * 100) / 100;
