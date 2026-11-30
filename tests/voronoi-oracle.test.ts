import { describe, expect, it } from 'vitest';
import { computeFortuneSweep } from '../src/core/fortune.ts';
import { computeClippedVoronoiCell, polygonArea } from '../src/core/geometry.ts';
import { DEFAULT_BOUNDS, createDefaultSites } from '../src/core/presets.ts';
import type { Bounds2D, Site } from '../src/core/types.ts';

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

function verifyAgainstHalfPlaneOracle(sites: readonly Site[], bounds: Bounds2D): void {
  const fortune = computeFortuneSweep(sites, bounds, Infinity);

  const boundsArea = (bounds.maxX - bounds.minX) * (bounds.maxY - bounds.minY);
  let fortuneTotalArea = 0;

  for (const site of sites) {
    const fortuneCell = fortune.cellsBySiteId.get(site.id);
    expect(fortuneCell).toBeDefined();

    // Independent O(N^2) brute-force half-plane intersection against ALL other sites
    const allOthers = sites.filter((s) => s.id !== site.id);
    const oracleCell = computeClippedVoronoiCell(site, allOthers, bounds);

    const fortuneArea = polygonArea(fortuneCell!);
    const oracleArea = polygonArea(oracleCell);
    fortuneTotalArea += fortuneArea;

    expect(fortuneArea).toBeCloseTo(oracleArea, 6);
  }

  expect(fortuneTotalArea).toBeCloseTo(boundsArea, 6);

  // Verify every Fortune vertex satisfies the empty circumcircle invariant
  const siteById = new Map(sites.map((s) => [s.id, s]));
  for (const v of fortune.vertices) {
    const [a, b, c] = v.siteIds;
    const r = Math.hypot(v.x - siteById.get(a)!.x, v.y - siteById.get(a)!.y);
    expect(Math.hypot(v.x - siteById.get(b)!.x, v.y - siteById.get(b)!.y)).toBeCloseTo(r, 6);
    expect(Math.hypot(v.x - siteById.get(c)!.x, v.y - siteById.get(c)!.y)).toBeCloseTo(r, 6);
    for (const s of sites) {
      expect(Math.hypot(v.x - s.x, v.y - s.y)).toBeGreaterThanOrEqual(r - 1e-6);
    }
  }
}

describe('Fortune vs. Half-Plane Intersection Oracle', () => {
  it('matches brute-force half-plane cells exactly on the default 10-site preset', () => {
    verifyAgainstHalfPlaneOracle(createDefaultSites(), DEFAULT_BOUNDS);
  });

  it('matches brute-force half-plane cells across 50 seeded random configurations (3..25 sites)', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const rand = mulberry32(seed * 7919);
      const count = 3 + Math.floor(rand() * 23);
      const sites: Site[] = [];
      for (let i = 0; i < count; i++) {
        sites.push({
          id: i + 1,
          x: -0.9 + rand() * 1.8,
          y: -0.9 + rand() * 1.8,
          color: '#ffffff',
        });
      }
      verifyAgainstHalfPlaneOracle(sites, DEFAULT_BOUNDS);
    }
  });

  it('matches oracle on regular grid (heavy co-circularity and co-horizontality)', () => {
    const sites: Site[] = [];
    let id = 1;
    for (let gy = -2; gy <= 2; gy++) {
      for (let gx = -2; gx <= 2; gx++) {
        sites.push({
          id: id++,
          x: gx * 0.35,
          y: gy * 0.35,
          color: '#ffffff',
        });
      }
    }
    verifyAgainstHalfPlaneOracle(sites, DEFAULT_BOUNDS);
  });
});
