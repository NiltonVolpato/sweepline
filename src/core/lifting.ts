import { clipPolygonByHalfPlane, computeClippedVoronoiCell } from './geometry.ts';
import type { Bounds2D, Point2D, Site } from './types.ts';

export interface ParaboloidParams {
  readonly origin: Point2D;
  /** Curvature / vertical scale factor alpha > 0 in z = zLift + alpha * ((x - x0)^2 + (y - y0)^2). */
  readonly zScale: number;
  /** Small vertical offset above z = 0 so the paraboloid hovers cleanly over the 2D diagram. */
  readonly zLift: number;
  /** Horizontal roof clipping plane z = zMax. */
  readonly zMax: number;
}

export const DEFAULT_PARABOLOID_PARAMS: ParaboloidParams = {
  origin: { x: 0, y: 0 },
  zScale: 1.45,
  zLift: 0.16,
  zMax: 1.85,
};

export interface Point3D {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface HalfspaceFacet3D {
  readonly siteId: number;
  readonly color: string;
  readonly tangencyPoint: Point3D;
  /** Ordered CCW 3D polygon vertices lying on the site's tangent plane. */
  readonly vertices: readonly Point3D[];
}

/**
 * Evaluates the right paraboloid of revolution z(x, y) = zLift + alpha * ((x - x0)^2 + (y - y0)^2).
 */
export function paraboloidZ(x: number, y: number, params: ParaboloidParams): number {
  const dx = x - params.origin.x;
  const dy = y - params.origin.y;
  return params.zLift + params.zScale * (dx * dx + dy * dy);
}

/**
 * Evaluates the tangent plane to the paraboloid lifted from `site`.
 * Satisfies tangentPlaneZ(site, p) === paraboloidZ(p) - alpha * ||p - site||^2.
 */
export function tangentPlaneZ(
  site: Point2D,
  x: number,
  y: number,
  params: ParaboloidParams,
): number {
  const zSite = paraboloidZ(site.x, site.y, params);
  const gx = 2 * params.zScale * (site.x - params.origin.x);
  const gy = 2 * params.zScale * (site.y - params.origin.y);
  return zSite + gx * (x - site.x) + gy * (y - site.y);
}

/**
 * Clips a 2D convex polygon against the linear constraint z_plane(x, y) <= zLimit (or >= when invert = true).
 */
function clipPolygonByTangentHeight(
  polygon: readonly Point2D[],
  site: Point2D,
  params: ParaboloidParams,
  zLimit: number,
  keepBelow: boolean,
): Point2D[] {
  if (polygon.length < 3) return [];

  const zSite = paraboloidZ(site.x, site.y, params);
  const gx = 2 * params.zScale * (site.x - params.origin.x);
  const gy = 2 * params.zScale * (site.y - params.origin.y);
  const gSq = gx * gx + gy * gy;

  if (gSq < 1e-14) {
    // Horizontal tangent plane (site sits directly on paraboloid axis)
    const ok = keepBelow ? zSite <= zLimit + 1e-9 : zSite >= zLimit - 1e-9;
    return ok ? [...polygon] : [];
  }

  // Line equation: gx * x + gy * y = c
  const c = zLimit - zSite + gx * site.x + gy * site.y;
  const lineOrigin: Point2D = { x: (c * gx) / gSq, y: (c * gy) / gSq };
  const normal: Point2D = keepBelow ? { x: gx, y: gy } : { x: -gx, y: -gy };
  return clipPolygonByHalfPlane(polygon, lineOrigin, normal);
}

/**
 * Computes the water-tight 3D polyhedral facets formed by intersecting all positive tangent
 * halfspaces { z >= tangentPlaneZ(site_i, x, y) }, clipped at roof z = params.zMax.
 * Each facet's orthogonal projection onto z = 0 matches its site's 2D Voronoi cell.
 */
export function computeHalfspaceFacets(
  sites: readonly Site[],
  neighborsBySiteId: ReadonlyMap<number, ReadonlySet<number>>,
  bounds: Bounds2D,
  params: ParaboloidParams,
): HalfspaceFacet3D[] {
  if (sites.length === 0) return [];

  const siteById = new Map<number, Site>(sites.map((s) => [s.id, s]));
  const parabRadius = Math.sqrt(Math.max(0.1, (params.zMax - params.zLift) / Math.max(0.05, params.zScale)));
  const outerExtent = Math.max(
    Math.abs(bounds.maxX),
    Math.abs(bounds.minX),
    Math.abs(bounds.maxY),
    Math.abs(bounds.minY),
    parabRadius + 1.5,
  ) + 1.5;

  const outerBounds: Bounds2D = {
    minX: params.origin.x - outerExtent,
    maxX: params.origin.x + outerExtent,
    minY: params.origin.y - outerExtent,
    maxY: params.origin.y + outerExtent,
  };

  // Floor clip prevents steep planes from plunging infinitely when axis is dragged far off-center
  const zFloor = -1.25;
  const facets: HalfspaceFacet3D[] = [];

  for (const site of sites) {
    const neighborIds = neighborsBySiteId.get(site.id);
    const neighborPoints: Point2D[] = [];
    if (neighborIds) {
      for (const nid of neighborIds) {
        const n = siteById.get(nid);
        if (n) neighborPoints.push(n);
      }
    }

    let poly2D = computeClippedVoronoiCell(site, neighborPoints, outerBounds);
    poly2D = clipPolygonByTangentHeight(poly2D, site, params, params.zMax, true);
    poly2D = clipPolygonByTangentHeight(poly2D, site, params, zFloor, false);

    if (poly2D.length < 3) continue;

    const vertices: Point3D[] = poly2D.map((p) => ({
      x: p.x,
      y: p.y,
      z: tangentPlaneZ(site, p.x, p.y, params),
    }));

    facets.push({
      siteId: site.id,
      color: site.color,
      tangencyPoint: {
        x: site.x,
        y: site.y,
        z: paraboloidZ(site.x, site.y, params),
      },
      vertices,
    });
  }

  return facets;
}

/**
 * Computes a bounded 3D patch on a single site's tangent plane (for `site halfspace`),
 * touching the paraboloid at (site.x, site.y, paraboloidZ(site)) and clipped cleanly to [zFloor, zMax].
 */
export function computeSingleTangentPatch(
  site: Site,
  bounds: Bounds2D,
  params: ParaboloidParams,
): HalfspaceFacet3D | null {
  const halfSpanX = Math.max(1.25, (bounds.maxX - bounds.minX) * 0.65);
  const halfSpanY = Math.max(1.25, (bounds.maxY - bounds.minY) * 0.65);

  const cx = 0.5 * (site.x + params.origin.x);
  const cy = 0.5 * (site.y + params.origin.y);

  let poly2D: Point2D[] = [
    { x: cx - halfSpanX, y: cy - halfSpanY },
    { x: cx + halfSpanX, y: cy - halfSpanY },
    { x: cx + halfSpanX, y: cy + halfSpanY },
    { x: cx - halfSpanX, y: cy + halfSpanY },
  ];

  poly2D = clipPolygonByTangentHeight(poly2D, site, params, params.zMax, true);
  poly2D = clipPolygonByTangentHeight(poly2D, site, params, -0.45, false);

  if (poly2D.length < 3) return null;

  return {
    siteId: site.id,
    color: '#d9ee45',
    tangencyPoint: {
      x: site.x,
      y: site.y,
      z: paraboloidZ(site.x, site.y, params),
    },
    vertices: poly2D.map((p) => ({
      x: p.x,
      y: p.y,
      z: tangentPlaneZ(site, p.x, p.y, params),
    })),
  };
}
