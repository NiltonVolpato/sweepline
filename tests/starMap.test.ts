import { describe, expect, it } from 'vitest';
import { serializeSites, serializeVoronoi } from '../src/core/export.ts';
import { computeFortuneSweep } from '../src/core/fortune.ts';
import { parabolaY } from '../src/core/geometry.ts';
import { DEFAULT_BOUNDS, createDefaultSites } from '../src/core/presets.ts';
import { applyStarMap, sampleStarMappedSegment } from '../src/core/starMap.ts';

describe("Fortune's *-map coordinate transformation", () => {
  it('leaves every site fixed under t = 1', () => {
    const sites = createDefaultSites();
    for (const site of sites) {
      const mapped = applyStarMap(site, sites, 1);
      expect(mapped.x).toBeCloseTo(site.x, 12);
      expect(mapped.y).toBeCloseTo(site.y, 12);
    }
  });

  it('flattens the entire parabolic beachline onto y = sweepY at t = 1', () => {
    const sites = createDefaultSites();
    const sweepY = 0.28;
    const state = computeFortuneSweep(sites, DEFAULT_BOUNDS, sweepY);
    expect(state.beachline.length).toBeGreaterThan(2);

    for (const arc of state.beachline) {
      if (sweepY - arc.site.y <= 1e-4) continue;
      const midX = 0.5 * (arc.xStart + arc.xEnd);
      const y = parabolaY(arc.site, midX, sweepY);
      const mapped = applyStarMap({ x: midX, y }, sites, 1);
      expect(mapped.x).toBeCloseTo(midX, 10);
      expect(mapped.y).toBeCloseTo(sweepY, 6);
    }
  });

  it('maps every Voronoi vertex (x_c, y_c) up to its circle event height y_c + r at t = 1', () => {
    const sites = createDefaultSites();
    const state = computeFortuneSweep(sites, DEFAULT_BOUNDS, Infinity);
    expect(state.vertices.length).toBeGreaterThan(0);

    for (const v of state.vertices) {
      const mapped = applyStarMap(v, sites, 1);
      expect(mapped.x).toBeCloseTo(v.x, 10);
      expect(mapped.y).toBeCloseTo(v.eventY, 6);
    }
  });

  it('returns identity at t = 0 and subdivides segments smoothly for t > 0', () => {
    const sites = createDefaultSites();
    const a = { x: -0.5, y: -0.5 };
    const b = { x: 0.5, y: 0.5 };

    expect(sampleStarMappedSegment(a, b, sites, 0)).toEqual([a, b]);
    const curved = sampleStarMappedSegment(a, b, sites, 1, 12);
    expect(curved.length).toBe(13);
    expect(curved[0]!.y).toBeGreaterThan(a.y);
  });
});

describe('JSON export serializers', () => {
  it('serializes sites and complete Voronoi topology into valid JSON matching counts', () => {
    const sites = createDefaultSites();
    const full = computeFortuneSweep(sites, DEFAULT_BOUNDS, Infinity);

    const sitesJson = JSON.parse(serializeSites(sites, DEFAULT_BOUNDS));
    expect(sitesJson.format).toBe('sweepline-sites-v1');
    expect(sitesJson.sites.length).toBe(10);

    const voronoiJson = JSON.parse(serializeVoronoi(sites, DEFAULT_BOUNDS, full));
    expect(voronoiJson.format).toBe('sweepline-voronoi-v1');
    expect(voronoiJson.voronoiVertices.length).toBe(full.stats.voronoiVertexCount);
    expect(voronoiJson.voronoiEdges.length).toBe(full.stats.voronoiEdgeCount);
    expect(voronoiJson.delaunayTriangles.length).toBe(full.duals.delaunayTriangleCount);
    expect(voronoiJson.convexHullSiteIds.length).toBe(full.duals.hullSiteIds.length);
  });
});
