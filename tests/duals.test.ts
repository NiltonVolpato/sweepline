import { describe, expect, it } from 'vitest';
import { computeFortuneSweep } from '../src/core/fortune.ts';
import { orient2d } from '../src/core/geometry.ts';
import { DEFAULT_BOUNDS, createDefaultSites } from '../src/core/presets.ts';
import type { Site } from '../src/core/types.ts';

function makeSites(coords: readonly (readonly [number, number])[]): Site[] {
  return coords.map(([x, y], i) => ({
    id: i + 1,
    x,
    y,
    color: '#ffffff',
  }));
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function verifyPlanarDualsInvariants(sites: readonly Site[]): void {
  const state = computeFortuneSweep(sites, DEFAULT_BOUNDS, Infinity);
  const { duals } = state;
  const siteById = new Map(sites.map((s) => [s.id, s]));

  const N = sites.length;
  const H = duals.hullEdges.length;

  // Euler's triangulation invariants: T = 2N - 2 - H, E = 3N - 3 - H
  expect(duals.delaunayTriangleCount).toBe(2 * N - 2 - H);
  expect(duals.delaunayEdgeCount).toBe(3 * N - 3 - H);

  // Every triangle is CCW and satisfies the empty-circumcircle invariant
  for (const tri of duals.triangles) {
    const a = siteById.get(tri.siteIds[0])!;
    const b = siteById.get(tri.siteIds[1])!;
    const c = siteById.get(tri.siteIds[2])!;
    expect(orient2d(a, b, c)).toBeGreaterThan(0);

    const { x, y } = tri.circumcenter;
    const r = tri.circumradius;
    expect(Math.hypot(a.x - x, a.y - y)).toBeCloseTo(r, 6);
    expect(Math.hypot(b.x - x, b.y - y)).toBeCloseTo(r, 6);
    expect(Math.hypot(c.x - x, c.y - y)).toBeCloseTo(r, 6);

    for (const s of sites) {
      expect(Math.hypot(s.x - x, s.y - y)).toBeGreaterThanOrEqual(r - 1e-6);
    }
  }

  // Every site lies on or to the left (CCW interior) of every 2D convex hull edge
  expect(duals.hullSiteIds.length).toBe(H);
  for (const [uId, vId] of duals.hullEdges) {
    const u = siteById.get(uId)!;
    const v = siteById.get(vId)!;
    for (const s of sites) {
      expect(orient2d(u, v, s)).toBeGreaterThanOrEqual(-1e-7);
    }
  }

  // Every unbounded Voronoi ray corresponds to a 2D convex hull edge
  const hullEdgeKeys = new Set(
    duals.hullEdges.map(([u, v]) => (u < v ? `${u}:${v}` : `${v}:${u}`)),
  );
  const unboundedVoronoiKeys = new Set(
    state.edges
      .filter((e) => e.status === 'unbounded')
      .map((e) =>
        e.leftSiteId < e.rightSiteId
          ? `${e.leftSiteId}:${e.rightSiteId}`
          : `${e.rightSiteId}:${e.leftSiteId}`,
      ),
  );
  expect(unboundedVoronoiKeys).toEqual(hullEdgeKeys);
}

describe('Planar duals (Delaunay triangulation, circumcircles, 2D convex hull)', () => {
  it('handles 0, 1, 2, and 3 collinear sites gracefully', () => {
    const d0 = computeFortuneSweep([], DEFAULT_BOUNDS, Infinity).duals;
    expect(d0.delaunayEdgeCount).toBe(0);
    expect(d0.delaunayTriangleCount).toBe(0);
    expect(d0.hullSiteIds).toEqual([]);

    const d1 = computeFortuneSweep(makeSites([[0, 0]]), DEFAULT_BOUNDS, Infinity).duals;
    expect(d1.delaunayEdgeCount).toBe(0);
    expect(d1.hullSiteIds).toEqual([1]);

    const d2 = computeFortuneSweep(
      makeSites([
        [-0.4, 0],
        [0.4, 0],
      ]),
      DEFAULT_BOUNDS,
      Infinity,
    ).duals;
    expect(d2.delaunayEdgeCount).toBe(1);
    expect(d2.delaunayTriangleCount).toBe(0);
    expect(d2.hullEdges).toEqual([[1, 2]]);

    const dCollinear = computeFortuneSweep(
      makeSites([
        [-0.5, 0.2],
        [0.0, 0.2],
        [0.5, 0.2],
      ]),
      DEFAULT_BOUNDS,
      Infinity,
    ).duals;
    expect(dCollinear.delaunayEdgeCount).toBe(2);
    expect(dCollinear.delaunayTriangleCount).toBe(0);
    expect(dCollinear.hullEdges).toEqual([[1, 3]]);
  });

  it('triangulates 4 co-circular sites (square) with 1 deduplicated circumcircle and 4-edge hull', () => {
    const square = makeSites([
      [-0.5, -0.5],
      [0.5, -0.5],
      [0.5, 0.5],
      [-0.5, 0.5],
    ]);
    verifyPlanarDualsInvariants(square);

    const { duals } = computeFortuneSweep(square, DEFAULT_BOUNDS, Infinity);
    expect(duals.delaunayTriangleCount).toBe(2);
    expect(duals.delaunayEdgeCount).toBe(5);
    expect(duals.hullEdges.length).toBe(4);
    expect(duals.circumcircles.length).toBe(1);
    expect(duals.circumcircles[0]!.incidentSiteIds.length).toBe(4);
  });

  it('triangulates a 5x5 regular grid cleanly with exact Euler counts', () => {
    const grid: Site[] = [];
    let id = 1;
    for (let gy = -2; gy <= 2; gy++) {
      for (let gx = -2; gx <= 2; gx++) {
        grid.push({ id: id++, x: gx * 0.35, y: gy * 0.35, color: '#ffffff' });
      }
    }
    verifyPlanarDualsInvariants(grid);

    const { duals } = computeFortuneSweep(grid, DEFAULT_BOUNDS, Infinity);
    expect(duals.delaunayTriangleCount).toBe(32);
    expect(duals.delaunayEdgeCount).toBe(56);
    expect(duals.circumcircles.length).toBe(16);
  });

  it('satisfies Delaunay, empty-circumcircle, and hull-duality invariants on the default preset and 50 random sets', () => {
    verifyPlanarDualsInvariants(createDefaultSites());

    for (let seed = 1; seed <= 50; seed++) {
      const rand = mulberry32(seed * 104729);
      const count = 3 + Math.floor(rand() * 25);
      const sites: Site[] = [];
      for (let i = 0; i < count; i++) {
        sites.push({
          id: i + 1,
          x: -0.9 + rand() * 1.8,
          y: -0.9 + rand() * 1.8,
          color: '#ffffff',
        });
      }
      verifyPlanarDualsInvariants(sites);
    }
  });

  it('performs a clean Delaunay diagonal edge flip when dragging a site across a circumcircle', () => {
    // 4-site convex quad: vertical diagonal (1-3) when wide horizontally, horizontal diagonal (2-4) when tall vertically
    const wide = makeSites([
      [0, -0.35], // 1 bottom
      [0.6, 0], // 2 right
      [0, 0.35], // 3 top
      [-0.6, 0], // 4 left
    ]);
    const tall = makeSites([
      [0, -0.75], // 1 bottom
      [0.35, 0], // 2 right
      [0, 0.75], // 3 top
      [-0.35, 0], // 4 left
    ]);

    const wideDuals = computeFortuneSweep(wide, DEFAULT_BOUNDS, Infinity).duals;
    const tallDuals = computeFortuneSweep(tall, DEFAULT_BOUNDS, Infinity).duals;

    const hasEdge = (edges: readonly { aSiteId: number; bSiteId: number }[], a: number, b: number) =>
      edges.some(
        (e) => (e.aSiteId === a && e.bSiteId === b) || (e.aSiteId === b && e.bSiteId === a),
      );

    expect(hasEdge(wideDuals.edges, 1, 3)).toBe(true);
    expect(hasEdge(wideDuals.edges, 2, 4)).toBe(false);

    expect(hasEdge(tallDuals.edges, 2, 4)).toBe(true);
    expect(hasEdge(tallDuals.edges, 1, 3)).toBe(false);
  });

  it('exposes full duals even before the sweepline starts (sweepY = bounds.minY)', () => {
    const sites = createDefaultSites();
    const initial = computeFortuneSweep(sites, DEFAULT_BOUNDS, DEFAULT_BOUNDS.minY);
    expect(initial.edges.length).toBe(0);
    expect(initial.duals.delaunayTriangleCount).toBeGreaterThan(0);
    expect(initial.duals.hullEdges.length).toBeGreaterThanOrEqual(3);
  });
});
