import type { Coordinate } from '../types/route';

/** Most points kept before simplifying, so a long ride stays cheap to draw in a list. */
const MAX_SAMPLED_POINTS = 300;

interface Point {
  x: number;
  y: number;
}

/** Distance from `point` to the segment `start`–`end`. */
function distanceToSegment(point: Point, start: Point, end: Point): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0
    ? 0
    : Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared));
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}

/** Douglas–Peucker without recursion: keeps the points that move the line more than `tolerance`. */
export function simplifyPoints<T extends Point>(points: T[], tolerance: number): T[] {
  if (points.length <= 2) return points;
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop() as [number, number];
    let farthest = -1;
    let farthestDistance = tolerance;
    for (let index = first + 1; index < last; index += 1) {
      const distance = distanceToSegment(points[index], points[first], points[last]);
      if (distance > farthestDistance) {
        farthest = index;
        farthestDistance = distance;
      }
    }
    if (farthest !== -1) {
      keep[farthest] = true;
      stack.push([first, farthest], [farthest, last]);
    }
  }
  return points.filter((_, index) => keep[index]);
}

/** Every n-th point (always the first and the last), at most `maxPoints`. */
function samplePoints<T>(points: T[], maxPoints: number): T[] {
  if (points.length <= maxPoints) return points;
  const step = (points.length - 1) / (maxPoints - 1);
  return Array.from({ length: maxPoints }, (_, index) => points[Math.round(index * step)]);
}

/**
 * SVG path of a ride drawn inside a `size` × `size` box with `padding` on
 * each side, north up and without stretching. Null if there is nothing to draw.
 */
export function rideThumbnailPath(coordinates: Coordinate[], size: number, padding: number): string | null {
  if (coordinates.length < 2) return null;
  const sampled = samplePoints(coordinates, MAX_SAMPLED_POINTS);
  const meanLatitude = sampled.reduce((total, point) => total + point.latitude, 0) / sampled.length;
  // Equirectangular projection: good enough for one ride, with longitudes shrunk by latitude.
  const xScale = Math.cos((meanLatitude * Math.PI) / 180);
  const projected = sampled.map((point) => ({ x: point.longitude * xScale, y: -point.latitude }));

  const xs = projected.map((point) => point.x);
  const ys = projected.map((point) => point.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = Math.max(...xs) - minX;
  const height = Math.max(...ys) - minY;
  const extent = Math.max(width, height);
  if (extent === 0) return null;

  const drawable = size - padding * 2;
  const scale = drawable / extent;
  const offsetX = padding + (drawable - width * scale) / 2;
  const offsetY = padding + (drawable - height * scale) / 2;
  const inBox = projected.map((point) => ({
    x: offsetX + (point.x - minX) * scale,
    y: offsetY + (point.y - minY) * scale,
  }));

  // Half a pixel of the thumbnail is invisible, so those points can go.
  return simplifyPoints(inBox, 0.5)
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
    .join(' ');
}
