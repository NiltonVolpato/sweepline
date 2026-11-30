import type { Bounds2D, Site, SweepState } from './types.ts';

export interface SitesExportPayload {
  readonly format: 'sweepline-sites-v1';
  readonly bounds: Bounds2D;
  readonly sites: readonly { readonly id: number; readonly x: number; readonly y: number }[];
}

export interface VoronoiExportPayload {
  readonly format: 'sweepline-voronoi-v1';
  readonly bounds: Bounds2D;
  readonly sites: readonly { readonly id: number; readonly x: number; readonly y: number }[];
  readonly voronoiVertices: readonly {
    readonly x: number;
    readonly y: number;
    readonly incidentSiteIds: readonly number[];
  }[];
  readonly voronoiEdges: readonly {
    readonly id: number;
    readonly leftSiteId: number;
    readonly rightSiteId: number;
    readonly status: string;
    readonly start: { readonly x: number; readonly y: number } | null;
    readonly end: { readonly x: number; readonly y: number } | null;
    readonly clipped: readonly [
      { readonly x: number; readonly y: number },
      { readonly x: number; readonly y: number },
    ] | null;
  }[];
  readonly delaunayTriangles: readonly (readonly [number, number, number])[];
  readonly convexHullSiteIds: readonly number[];
}

export function serializeSites(sites: readonly Site[], bounds: Bounds2D): string {
  const payload: SitesExportPayload = {
    format: 'sweepline-sites-v1',
    bounds,
    sites: sites.map(({ id, x, y }) => ({ id, x, y })),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function serializeVoronoi(
  sites: readonly Site[],
  bounds: Bounds2D,
  fullState: SweepState,
): string {
  const payload: VoronoiExportPayload = {
    format: 'sweepline-voronoi-v1',
    bounds,
    sites: sites.map(({ id, x, y }) => ({ id, x, y })),
    voronoiVertices: fullState.vertices.map((v) => ({
      x: v.x,
      y: v.y,
      incidentSiteIds: v.incidentSiteIds,
    })),
    voronoiEdges: fullState.edges.map((e) => ({
      id: e.id,
      leftSiteId: e.leftSiteId,
      rightSiteId: e.rightSiteId,
      status: e.status,
      start: e.start,
      end: e.end,
      clipped: e.clipped,
    })),
    delaunayTriangles: fullState.duals.triangles.map((t) => t.siteIds),
    convexHullSiteIds: fullState.duals.hullSiteIds,
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}
