import type { Point2D, Site } from './types.ts';

/**
 * Euclidean distance from `point` to its nearest site in `sites`.
 */
export function nearestSiteDistance(point: Point2D, sites: readonly Site[]): number {
  if (sites.length === 0) return 0;
  let minSq = Infinity;
  for (const site of sites) {
    const dx = point.x - site.x;
    const dy = point.y - site.y;
    const dSq = dx * dx + dy * dy;
    if (dSq < minSq) {
      minSq = dSq;
    }
  }
  return Math.sqrt(minSq);
}

/**
 * Applies Fortune's *-map coordinate transformation (interpolated by t in [0, 1]):
 *   *(x, y) = (x, y + t * d(x, y))
 * At t = 1:
 *   - Every site stays fixed (d(site) = 0).
 *   - Every point on the parabolic beachline at sweepY maps to y = sweepY.
 *   - Every Voronoi vertex (x_c, y_c) with circumradius r maps to its circle event (x_c, y_c + r).
 */
export function applyStarMap(point: Point2D, sites: readonly Site[], t: number): Point2D {
  if (t <= 1e-6 || sites.length === 0) {
    return point;
  }
  const d = nearestSiteDistance(point, sites);
  return {
    x: point.x,
    y: point.y + t * d,
  };
}

/**
 * Subdivides a straight segment (p0 -> p1) and maps each sample through applyStarMap,
 * smoothly curving Voronoi bisectors into hyperbolic arcs when t > 0.
 */
export function sampleStarMappedSegment(
  p0: Point2D,
  p1: Point2D,
  sites: readonly Site[],
  t: number,
  segments = 18,
): Point2D[] {
  if (t <= 1e-6 || sites.length === 0) {
    return [p0, p1];
  }
  const steps = Math.max(2, segments);
  const points: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const p: Point2D = {
      x: p0.x + u * (p1.x - p0.x),
      y: p0.y + u * (p1.y - p0.y),
    };
    points.push(applyStarMap(p, sites, t));
  }
  return points;
}
