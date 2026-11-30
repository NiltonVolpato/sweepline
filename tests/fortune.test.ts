import { describe, expect, it } from 'vitest';
import { computeFortuneSweep } from '../src/core/fortune.ts';
import { DEFAULT_BOUNDS, createDefaultSites } from '../src/core/presets.ts';
import type { Site } from '../src/core/types.ts';

function makeSites(coords: readonly (readonly [number, number])[]): Site[] {
  return coords.map(([x, y], index) => ({
    id: index + 1,
    x,
    y,
    color: '#ffffff',
  }));
}

describe('Fortune sweepline edge cases & invariants', () => {
  it('handles 0, 1, and 2 sites cleanly', () => {
    const s0 = computeFortuneSweep([], DEFAULT_BOUNDS, Infinity);
    expect(s0.stats).toEqual({
      siteCount: 0,
      voronoiVertexCount: 0,
      voronoiEdgeCount: 0,
      unboundedEdgeCount: 0,
    });

    const s1 = computeFortuneSweep(makeSites([[0, 0]]), DEFAULT_BOUNDS, Infinity);
    expect(s1.stats.siteCount).toBe(1);
    expect(s1.stats.voronoiVertexCount).toBe(0);
    expect(s1.stats.voronoiEdgeCount).toBe(0);
    expect(s1.cellsBySiteId.get(1)?.length).toBe(4);

    const s2 = computeFortuneSweep(
      makeSites([
        [-0.4, 0],
        [0.4, 0],
      ]),
      DEFAULT_BOUNDS,
      Infinity,
    );
    expect(s2.stats.voronoiVertexCount).toBe(0);
    expect(s2.stats.voronoiEdgeCount).toBe(1);
    expect(s2.stats.unboundedEdgeCount).toBe(1);
    expect(s2.edges[0]?.clipped).not.toBeNull();
    expect(s2.edges[0]!.clipped![0].x).toBeCloseTo(0, 8);
    expect(s2.edges[0]!.clipped![1].x).toBeCloseTo(0, 8);
  });

  it('handles 3 collinear horizontal and vertical sites with zero Voronoi vertices', () => {
    const horizontal = computeFortuneSweep(
      makeSites([
        [-0.6, 0.1],
        [0.0, 0.1],
        [0.6, 0.1],
      ]),
      DEFAULT_BOUNDS,
      Infinity,
    );
    expect(horizontal.stats.voronoiVertexCount).toBe(0);
    expect(horizontal.stats.voronoiEdgeCount).toBe(2);
    expect(horizontal.stats.unboundedEdgeCount).toBe(2);

    const vertical = computeFortuneSweep(
      makeSites([
        [0.2, -0.6],
        [0.2, 0.0],
        [0.2, 0.6],
      ]),
      DEFAULT_BOUNDS,
      Infinity,
    );
    expect(vertical.stats.voronoiVertexCount).toBe(0);
    expect(vertical.stats.voronoiEdgeCount).toBe(2);
    expect(vertical.stats.unboundedEdgeCount).toBe(2);
  });

  it('handles 4 co-circular sites (axis-aligned square) without duplicate vertices or NaNs', () => {
    const square = computeFortuneSweep(
      makeSites([
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, 0.5],
        [-0.5, 0.5],
      ]),
      DEFAULT_BOUNDS,
      Infinity,
    );
    expect(square.stats.siteCount).toBe(4);
    expect(square.stats.voronoiVertexCount).toBe(1);
    expect(square.stats.voronoiEdgeCount).toBe(4);
    expect(square.stats.unboundedEdgeCount).toBe(4);
    expect(square.vertices[0]!.x).toBeCloseTo(0, 8);
    expect(square.vertices[0]!.y).toBeCloseTo(0, 8);
  });

  it('deduplicates coincident sites gracefully', () => {
    const dup = computeFortuneSweep(
      makeSites([
        [0, 0],
        [0, 0],
        [0.5, 0.2],
        [-0.3, 0.6],
      ]),
      DEFAULT_BOUNDS,
      Infinity,
    );
    expect(dup.stats.siteCount).toBe(3);
    expect(dup.stats.voronoiVertexCount).toBe(1);
    expect(dup.stats.voronoiEdgeCount).toBe(3);
  });

  it('tracks continuous upward sweep progression across site and circle events', () => {
    const triangle = makeSites([
      [0, -0.5],
      [-0.5, 0.0],
      [0.5, 0.0],
    ]);

    // Before first site
    const before = computeFortuneSweep(triangle, DEFAULT_BOUNDS, -0.8);
    expect(before.beachline.length).toBe(0);
    expect(before.vertices.length).toBe(0);
    expect(before.edges.length).toBe(0);

    // After 1st site, before 2nd & 3rd
    const oneArc = computeFortuneSweep(triangle, DEFAULT_BOUNDS, -0.2);
    expect(oneArc.beachline.length).toBe(1);
    expect(oneArc.edges.length).toBe(0);

    // Circumcenter is (0, 0), radius 0.5 => circle event at y = 0.5
    const beforeCircle = computeFortuneSweep(triangle, DEFAULT_BOUNDS, 0.35);
    expect(beforeCircle.vertices.length).toBe(0);
    expect(beforeCircle.beachline.length).toBeGreaterThanOrEqual(3);
    expect(beforeCircle.edges.every((e) => e.status === 'active')).toBe(true);

    const afterCircle = computeFortuneSweep(triangle, DEFAULT_BOUNDS, 0.65);
    expect(afterCircle.vertices.length).toBe(1);
    expect(afterCircle.vertices[0]!.x).toBeCloseTo(0, 8);
    expect(afterCircle.vertices[0]!.y).toBeCloseTo(0, 8);
    expect(afterCircle.edges.length).toBe(3);
  });

  it('satisfies Euler invariant and empty-circumcircle property on the default 10-site preset', () => {
    const sites = createDefaultSites();
    const state = computeFortuneSweep(sites, DEFAULT_BOUNDS, Infinity);

    // Planar graph with point at infinity: E = N + V - 1
    expect(state.stats.voronoiEdgeCount).toBe(
      state.stats.siteCount + state.stats.voronoiVertexCount - 1,
    );

    // Every Voronoi vertex must be equidistant to its 3 sites and no other site strictly closer
    const byId = new Map(sites.map((s) => [s.id, s]));
    for (const v of state.vertices) {
      const [idA, idB, idC] = v.siteIds;
      const dA = Math.hypot(v.x - byId.get(idA)!.x, v.y - byId.get(idA)!.y);
      const dB = Math.hypot(v.x - byId.get(idB)!.x, v.y - byId.get(idB)!.y);
      const dC = Math.hypot(v.x - byId.get(idC)!.x, v.y - byId.get(idC)!.y);
      expect(dA).toBeCloseTo(dB, 6);
      expect(dB).toBeCloseTo(dC, 6);

      for (const s of sites) {
        const d = Math.hypot(v.x - s.x, v.y - s.y);
        expect(d).toBeGreaterThanOrEqual(dA - 1e-6);
      }
    }
  });
});
