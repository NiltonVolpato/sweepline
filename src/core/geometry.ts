import type { Bounds2D, Point2D } from './types.ts';

const EPSILON = 1e-9;

/**
 * Signed 2x area of triangle (a, b, c).
 * Positive for counter-clockwise, negative for clockwise, 0 for collinear.
 */
export function orient2d(a: Point2D, b: Point2D, c: Point2D): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

export interface Circumcircle {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/**
 * Computes the circumcircle of three 2D points, or null if they are collinear.
 */
export function circumcircle(a: Point2D, b: Point2D, c: Point2D): Circumcircle | null {
  const ax = a.x;
  const ay = a.y;
  const bx = b.x - ax;
  const by = b.y - ay;
  const cx = c.x - ax;
  const cy = c.y - ay;

  const det = 2 * (bx * cy - by * cx);
  if (Math.abs(det) < 1e-12) {
    return null;
  }

  const bSq = bx * bx + by * by;
  const cSq = cx * cx + cy * cy;

  const ux = (cy * bSq - by * cSq) / det;
  const uy = (bx * cSq - cx * bSq) / det;
  const radius = Math.hypot(ux, uy);

  return {
    x: ax + ux,
    y: ay + uy,
    radius,
  };
}

/**
 * Evaluates the y-coordinate on the downward-opening parabola with focus `site`
 * and horizontal directrix `y = sweepY` (where `site.y < sweepY`).
 */
export function parabolaY(site: Point2D, x: number, sweepY: number): number {
  const d = sweepY - site.y;
  if (d <= EPSILON) {
    return site.y;
  }
  const dx = x - site.x;
  return 0.5 * (sweepY + site.y) - (dx * dx) / (2 * d);
}

/**
 * Computes the x-coordinate of the breakpoint between `leftSite` (on the left)
 * and `rightSite` (on the right) along the upward-sweeping beachline at `sweepY`.
 */
export function breakpointX(leftSite: Point2D, rightSite: Point2D, sweepY: number): number {
  const d1 = sweepY - leftSite.y;
  const d2 = sweepY - rightSite.y;

  if (d1 <= EPSILON && d2 <= EPSILON) {
    return 0.5 * (leftSite.x + rightSite.x);
  }
  if (d1 <= EPSILON) {
    return leftSite.x;
  }
  if (d2 <= EPSILON) {
    return rightSite.x;
  }

  const a = d1 - d2;
  if (Math.abs(a) < 1e-12) {
    return 0.5 * (leftSite.x + rightSite.x);
  }

  const bHalf = d2 * leftSite.x - d1 * rightSite.x;
  const dist = Math.hypot(leftSite.x - rightSite.x, leftSite.y - rightSite.y);
  const sqrtDisc = Math.sqrt(d1 * d2) * dist;

  // Numerically stable evaluation of (-bHalf - sqrtDisc) / a
  if (-bHalf > 0) {
    const c =
      d1 * rightSite.x * rightSite.x -
      d2 * leftSite.x * leftSite.x +
      d1 * d2 * (d2 - d1);
    return c / (-bHalf + sqrtDisc);
  }
  return (-bHalf - sqrtDisc) / a;
}

/**
 * Clips a 2D line segment (p0 -> p1) to an axis-aligned bounding box using Liang-Barsky.
 * Returns null if the segment lies completely outside the box.
 */
export function clipSegmentToBounds(
  p0: Point2D,
  p1: Point2D,
  bounds: Bounds2D,
): [Point2D, Point2D] | null {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;

  let tMin = 0;
  let tMax = 1;

  const checks: readonly [number, number][] = [
    [-dx, p0.x - bounds.minX],
    [dx, bounds.maxX - p0.x],
    [-dy, p0.y - bounds.minY],
    [dy, bounds.maxY - p0.y],
  ];

  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-14) {
      if (q < -1e-12) {
        return null;
      }
      continue;
    }
    const t = q / p;
    if (p < 0) {
      if (t > tMax) return null;
      if (t > tMin) tMin = t;
    } else {
      if (t < tMin) return null;
      if (t < tMax) tMax = t;
    }
  }

  return [
    tMin === 0 ? p0 : { x: p0.x + tMin * dx, y: p0.y + tMin * dy },
    tMax === 1 ? p1 : { x: p0.x + tMax * dx, y: p0.y + tMax * dy },
  ];
}

/**
 * Clips a ray `origin + t * dir` (for t >= 0) to an axis-aligned bounding box.
 */
export function clipRayToBounds(
  origin: Point2D,
  dir: Point2D,
  bounds: Bounds2D,
): [Point2D, Point2D] | null {
  const len = Math.hypot(dir.x, dir.y);
  if (len < 1e-14) {
    return null;
  }
  const diag = Math.hypot(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
  const extent = Math.max(diag * 4, Math.hypot(origin.x, origin.y) * 4 + diag * 4);
  const farPoint: Point2D = {
    x: origin.x + (dir.x / len) * extent,
    y: origin.y + (dir.y / len) * extent,
  };
  return clipSegmentToBounds(origin, farPoint, bounds);
}

/**
 * Clips an infinite line `point + t * dir` (-Inf < t < +Inf) to an axis-aligned bounding box.
 */
export function clipLineToBounds(
  point: Point2D,
  dir: Point2D,
  bounds: Bounds2D,
): [Point2D, Point2D] | null {
  const len = Math.hypot(dir.x, dir.y);
  if (len < 1e-14) {
    return null;
  }
  const diag = Math.hypot(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
  const extent = Math.max(diag * 4, Math.hypot(point.x, point.y) * 4 + diag * 4);
  const ux = dir.x / len;
  const uy = dir.y / len;
  return clipSegmentToBounds(
    { x: point.x - ux * extent, y: point.y - uy * extent },
    { x: point.x + ux * extent, y: point.y + uy * extent },
    bounds,
  );
}

/**
 * Clips a convex CCW polygon against the half-plane { p : dot(p - origin, normal) <= 0 }
 * using Sutherland-Hodgman.
 */
export function clipPolygonByHalfPlane(
  polygon: readonly Point2D[],
  origin: Point2D,
  normal: Point2D,
): Point2D[] {
  if (polygon.length === 0) {
    return [];
  }

  const signedDist = (p: Point2D): number =>
    (p.x - origin.x) * normal.x + (p.y - origin.y) * normal.y;

  const result: Point2D[] = [];
  const count = polygon.length;

  for (let i = 0; i < count; i++) {
    const curr = polygon[i]!;
    const next = polygon[(i + 1) % count]!;
    const dCurr = signedDist(curr);
    const dNext = signedDist(next);
    const currInside = dCurr <= 1e-11;
    const nextInside = dNext <= 1e-11;

    if (currInside) {
      result.push(curr);
    }

    if (currInside !== nextInside) {
      const denom = dCurr - dNext;
      if (Math.abs(denom) > 1e-15) {
        const t = dCurr / denom;
        result.push({
          x: curr.x + t * (next.x - curr.x),
          y: curr.y + t * (next.y - curr.y),
        });
      }
    }
  }

  return result;
}

/**
 * Computes the Voronoi cell polygon for `targetSite` clipped to `bounds`,
 * by intersecting `bounds` with the bisector half-planes of `neighborSites`.
 */
export function computeClippedVoronoiCell(
  targetSite: Point2D,
  neighborSites: readonly Point2D[],
  bounds: Bounds2D,
): Point2D[] {
  let poly: Point2D[] = [
    { x: bounds.minX, y: bounds.minY },
    { x: bounds.maxX, y: bounds.minY },
    { x: bounds.maxX, y: bounds.maxY },
    { x: bounds.minX, y: bounds.maxY },
  ];

  for (const other of neighborSites) {
    const nx = other.x - targetSite.x;
    const ny = other.y - targetSite.y;
    if (nx * nx + ny * ny < 1e-16) {
      continue;
    }
    const mid: Point2D = {
      x: 0.5 * (targetSite.x + other.x),
      y: 0.5 * (targetSite.y + other.y),
    };
    poly = clipPolygonByHalfPlane(poly, mid, { x: nx, y: ny });
    if (poly.length === 0) {
      return [];
    }
  }

  return poly;
}

/**
 * Signed area of a simple polygon (positive for CCW).
 */
export function polygonArea(polygon: readonly Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return 0.5 * sum;
}
