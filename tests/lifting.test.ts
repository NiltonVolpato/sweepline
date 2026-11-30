import { describe, expect, it } from 'vitest';
import { computeFortuneSweep } from '../src/core/fortune.ts';
import {
  DEFAULT_PARABOLOID_PARAMS,
  computeHalfspaceFacets,
  computeSingleTangentPatch,
  paraboloidZ,
  tangentPlaneZ,
  type ParaboloidParams,
} from '../src/core/lifting.ts';
import { DEFAULT_BOUNDS, createDefaultSites } from '../src/core/presets.ts';

describe('3D Paraboloid lifting and tangent-halfspace duality', () => {
  it('satisfies exact tangency and strict lower-bound property across shifted origins and z-scales', () => {
    const sites = createDefaultSites();
    const configs: ParaboloidParams[] = [
      DEFAULT_PARABOLOID_PARAMS,
      { origin: { x: 0.65, y: -0.45 }, zScale: 0.45, zLift: 0.16, zMax: 2.25 },
      { origin: { x: -0.5, y: 0.8 }, zScale: 1.6, zLift: 0.2, zMax: 2.5 },
    ];

    for (const params of configs) {
      for (const site of sites) {
        // Exact touch at the lifted site
        expect(tangentPlaneZ(site, site.x, site.y, params)).toBeCloseTo(
          paraboloidZ(site.x, site.y, params),
          10,
        );

        // Strictly below the paraboloid everywhere else: paraboloidZ - tangentPlaneZ === alpha * ||p - site||^2
        for (const probe of [
          { x: site.x + 0.3, y: site.y - 0.2 },
          { x: -0.7, y: 0.5 },
          { x: 0.1, y: 0.1 },
        ]) {
          const distSq = (probe.x - site.x) ** 2 + (probe.y - site.y) ** 2;
          const diff =
            paraboloidZ(probe.x, probe.y, params) - tangentPlaneZ(site, probe.x, probe.y, params);
          expect(diff).toBeCloseTo(params.zScale * distSq, 10);
          if (distSq > 1e-12) {
            expect(diff).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('produces water-tight 3D facets whose vertices meet at equal heights above Voronoi vertices, invariant under (x0, y0) and alpha', () => {
    const sites = createDefaultSites();
    const state = computeFortuneSweep(sites, DEFAULT_BOUNDS, Infinity);
    const siteById = new Map(sites.map((s) => [s.id, s]));

    const configs: ParaboloidParams[] = [
      DEFAULT_PARABOLOID_PARAMS,
      { origin: { x: 0.7, y: -0.5 }, zScale: 0.5, zLift: 0.16, zMax: 2.5 },
      { origin: { x: -0.4, y: 0.4 }, zScale: 1.4, zLift: 0.16, zMax: 2.5 },
    ];

    for (const params of configs) {
      const facets = computeHalfspaceFacets(sites, state.neighborsBySiteId, DEFAULT_BOUNDS, params);
      expect(facets.length).toBe(sites.length);

      // Every facet vertex respects roof clipping z <= zMax
      for (const facet of facets) {
        expect(facet.vertices.length).toBeGreaterThanOrEqual(3);
        for (const v of facet.vertices) {
          expect(v.z).toBeLessThanOrEqual(params.zMax + 1e-6);
          expect(Number.isFinite(v.z)).toBe(true);
        }
      }

      // At every finite Voronoi vertex, all 3 incident tangent planes evaluate to the EXACT same z
      // and strictly exceed (or equal) all other sites' tangent planes (upper envelope invariant)
      for (const vv of state.vertices) {
        const [a, b, c] = vv.siteIds;
        const zA = tangentPlaneZ(siteById.get(a)!, vv.x, vv.y, params);
        const zB = tangentPlaneZ(siteById.get(b)!, vv.x, vv.y, params);
        const zC = tangentPlaneZ(siteById.get(c)!, vv.x, vv.y, params);
        expect(zA).toBeCloseTo(zB, 6);
        expect(zB).toBeCloseTo(zC, 6);

        for (const other of sites) {
          const zOther = tangentPlaneZ(other, vv.x, vv.y, params);
          expect(zA).toBeGreaterThanOrEqual(zOther - 1e-6);
        }
      }
    }
  });

  it('builds a clean bounded tangent patch for a single hot site and handles empty sites', () => {
    const sites = createDefaultSites();
    const patch = computeSingleTangentPatch(sites[0]!, DEFAULT_BOUNDS, DEFAULT_PARABOLOID_PARAMS);
    expect(patch).not.toBeNull();
    expect(patch!.vertices.length).toBeGreaterThanOrEqual(3);
    for (const v of patch!.vertices) {
      expect(v.z).toBeLessThanOrEqual(DEFAULT_PARABOLOID_PARAMS.zMax + 1e-6);
    }

    expect(
      computeHalfspaceFacets([], new Map(), DEFAULT_BOUNDS, DEFAULT_PARABOLOID_PARAMS),
    ).toEqual([]);
  });
});
