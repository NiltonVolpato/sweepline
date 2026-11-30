import { describe, expect, it } from 'vitest';
import {
  breakpointX,
  circumcircle,
  clipLineToBounds,
  clipRayToBounds,
  clipSegmentToBounds,
  orient2d,
  parabolaY,
  polygonArea,
  computeClippedVoronoiCell,
} from '../src/core/geometry.ts';
import type { Bounds2D, Point2D } from '../src/core/types.ts';

const UNIT_BOUNDS: Bounds2D = { minX: -1, maxX: 1, minY: -1, maxY: 1 };

describe('orient2d', () => {
  it('returns positive for CCW, negative for CW, zero for collinear', () => {
    expect(orient2d({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 })).toBeGreaterThan(0);
    expect(orient2d({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 0 })).toBeLessThan(0);
    expect(orient2d({ x: -1, y: -1 }, { x: 0, y: 0 }, { x: 2, y: 2 })).toBeCloseTo(0, 12);
  });
});

describe('circumcircle', () => {
  it('computes exact circumcircle for a right triangle', () => {
    const c = circumcircle({ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 2 });
    expect(c).not.toBeNull();
    expect(c!.x).toBeCloseTo(1, 10);
    expect(c!.y).toBeCloseTo(1, 10);
    expect(c!.radius).toBeCloseTo(Math.SQRT2, 10);
  });

  it('computes exact circumcircle for an obtuse triangle', () => {
    const a = { x: -1, y: 0 };
    const b = { x: 1, y: 0 };
    const c = { x: 0, y: 0.2 };
    const circle = circumcircle(a, b, c);
    expect(circle).not.toBeNull();
    const dA = Math.hypot(circle!.x - a.x, circle!.y - a.y);
    const dB = Math.hypot(circle!.x - b.x, circle!.y - b.y);
    const dC = Math.hypot(circle!.x - c.x, circle!.y - c.y);
    expect(dA).toBeCloseTo(circle!.radius, 10);
    expect(dB).toBeCloseTo(circle!.radius, 10);
    expect(dC).toBeCloseTo(circle!.radius, 10);
  });

  it('returns null for collinear points', () => {
    expect(circumcircle({ x: 0, y: 0 }, { x: 1, y: 2 }, { x: 2, y: 4 })).toBeNull();
  });
});

describe('parabolaY and breakpointX', () => {
  it('satisfies equidistance between focus and horizontal directrix', () => {
    const site: Point2D = { x: 0.25, y: -0.4 };
    const sweepY = 0.7;
    for (const x of [-1.2, -0.3, 0.25, 0.8, 1.5]) {
      const y = parabolaY(site, x, sweepY);
      const distToSite = Math.hypot(x - site.x, y - site.y);
      const distToDirectrix = sweepY - y;
      expect(distToSite).toBeCloseTo(distToDirectrix, 10);
    }
  });

  it('computes continuous breakpoints where left arc exceeds right arc on the left', () => {
    const p1: Point2D = { x: -0.4, y: -0.5 };
    const p2: Point2D = { x: 0.3, y: -0.1 };
    const sweepY = 0.6;

    const bp12 = breakpointX(p1, p2, sweepY);
    const bp21 = breakpointX(p2, p1, sweepY);

    // At both breakpoints, parabola values match
    expect(parabolaY(p1, bp12, sweepY)).toBeCloseTo(parabolaY(p2, bp12, sweepY), 10);
    expect(parabolaY(p1, bp21, sweepY)).toBeCloseTo(parabolaY(p2, bp21, sweepY), 10);

    // Immediately left of bp12, p1 is higher than p2; immediately right, p2 is higher than p1
    const eps = 1e-4;
    expect(parabolaY(p1, bp12 - eps, sweepY)).toBeGreaterThan(parabolaY(p2, bp12 - eps, sweepY));
    expect(parabolaY(p1, bp12 + eps, sweepY)).toBeLessThan(parabolaY(p2, bp12 + eps, sweepY));
  });

  it('stays numerically stable for nearly co-horizontal sites', () => {
    const p1: Point2D = { x: -0.5, y: 0.0 };
    const p2: Point2D = { x: 0.5, y: 1e-11 };
    const bp = breakpointX(p1, p2, 0.8);
    expect(bp).toBeCloseTo(0.0, 9);
  });

  it('handles degenerate site exactly on the sweepline', () => {
    const lower: Point2D = { x: -0.3, y: -0.4 };
    const onLine: Point2D = { x: 0.2, y: 0.5 };
    expect(breakpointX(lower, onLine, 0.5)).toBeCloseTo(0.2, 12);
    expect(breakpointX(onLine, lower, 0.5)).toBeCloseTo(0.2, 12);
  });
});

describe('clipping helpers', () => {
  it('clips interior, crossing, and exterior segments accurately', () => {
    const inside = clipSegmentToBounds({ x: -0.2, y: 0.1 }, { x: 0.5, y: 0.4 }, UNIT_BOUNDS);
    expect(inside).toEqual([
      { x: -0.2, y: 0.1 },
      { x: 0.5, y: 0.4 },
    ]);

    const crossing = clipSegmentToBounds({ x: -2, y: 0 }, { x: 2, y: 0 }, UNIT_BOUNDS);
    expect(crossing).not.toBeNull();
    expect(crossing![0].x).toBeCloseTo(-1, 10);
    expect(crossing![1].x).toBeCloseTo(1, 10);

    const outside = clipSegmentToBounds({ x: -2, y: 2 }, { x: 2, y: 2 }, UNIT_BOUNDS);
    expect(outside).toBeNull();
  });

  it('clips rays and infinite lines to bounds', () => {
    const ray = clipRayToBounds({ x: 0, y: 0 }, { x: 1, y: 1 }, UNIT_BOUNDS);
    expect(ray).not.toBeNull();
    expect(ray![0].x).toBeCloseTo(0, 10);
    expect(ray![1].x).toBeCloseTo(1, 10);
    expect(ray![1].y).toBeCloseTo(1, 10);

    const line = clipLineToBounds({ x: 0, y: 0 }, { x: 0, y: 1 }, UNIT_BOUNDS);
    expect(line).not.toBeNull();
    expect(line![0].y).toBeCloseTo(-1, 10);
    expect(line![1].y).toBeCloseTo(1, 10);
  });

  it('computes exact clipped Voronoi cell areas summing to bounds area', () => {
    const sites: Point2D[] = [
      { x: -0.5, y: -0.2 },
      { x: 0.5, y: 0.2 },
    ];
    const cell0 = computeClippedVoronoiCell(sites[0]!, [sites[1]!], UNIT_BOUNDS);
    const cell1 = computeClippedVoronoiCell(sites[1]!, [sites[0]!], UNIT_BOUNDS);
    expect(polygonArea(cell0)).toBeCloseTo(2, 8);
    expect(polygonArea(cell1)).toBeCloseTo(2, 8);
  });
});
