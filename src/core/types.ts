export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface Site {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  /** Hex color string (e.g. "#e8f0f2") used for the site marker and its beachline arc. */
  readonly color: string;
}

export interface Bounds2D {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export interface VoronoiVertex {
  readonly x: number;
  readonly y: number;
  readonly eventY: number;
  readonly siteIds: readonly [number, number, number];
  /** All site IDs equidistant to this vertex (3 in general position, >=4 for co-circular sites), sorted CCW. */
  readonly incidentSiteIds: readonly number[];
}

export interface DelaunayTriangle {
  readonly siteIds: readonly [number, number, number];
  readonly circumcenter: Point2D;
  readonly circumradius: number;
}

export interface DelaunayEdge {
  readonly aSiteId: number;
  readonly bSiteId: number;
  readonly isHullEdge: boolean;
}

export interface UniqueCircumcircle {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly incidentSiteIds: readonly number[];
}

export interface PlanarDuals {
  readonly triangles: readonly DelaunayTriangle[];
  readonly edges: readonly DelaunayEdge[];
  /** Ordered CCW boundary site IDs forming the 2D convex hull polygon. */
  readonly hullSiteIds: readonly number[];
  /** Ordered CCW boundary edges of the 2D convex hull. */
  readonly hullEdges: readonly (readonly [number, number])[];
  /** Deduplicated empty circumcircles (one per Voronoi vertex cluster). */
  readonly circumcircles: readonly UniqueCircumcircle[];
  readonly delaunayEdgeCount: number;
  readonly delaunayTriangleCount: number;
}

export type VoronoiEdgeStatus = 'active' | 'completed' | 'unbounded';

export interface VoronoiEdge {
  readonly id: number;
  readonly leftSiteId: number;
  readonly rightSiteId: number;
  /** Fixed start point if established by a circle event, or null if still open/infinite. */
  readonly start: Point2D | null;
  /** Fixed end point if established by a circle event, or null if still open/infinite. */
  readonly end: Point2D | null;
  /** Clipped segment ready for rendering within Bounds2D (null if completely outside bounds). */
  readonly clipped: readonly [Point2D, Point2D] | null;
  readonly status: VoronoiEdgeStatus;
}

export interface BeachlineArcSegment {
  readonly siteId: number;
  readonly site: Site;
  readonly xStart: number;
  readonly xEnd: number;
}

export interface SweepEventSummary {
  readonly kind: 'site' | 'circle';
  readonly y: number;
}

export interface SweepStats {
  readonly siteCount: number;
  readonly voronoiVertexCount: number;
  readonly voronoiEdgeCount: number;
  readonly unboundedEdgeCount: number;
}

export interface SweepState {
  readonly sweepY: number;
  readonly isComplete: boolean;
  /** Minimum and maximum y values spanning the sweep (from bounds.minY to beyond all events). */
  readonly minSweepY: number;
  readonly maxSweepY: number;
  readonly vertices: readonly VoronoiVertex[];
  readonly edges: readonly VoronoiEdge[];
  readonly beachline: readonly BeachlineArcSegment[];
  /** Discrete event y-coordinates for the full sweep (for stepping/tick marks). */
  readonly eventYs: readonly number[];
  /** Neighbor site IDs sharing a Voronoi edge (computed from the full Voronoi diagram). */
  readonly neighborsBySiteId: ReadonlyMap<number, ReadonlySet<number>>;
  /** Clipped convex Voronoi cell polygons (CCW) per site ID (from the full Voronoi diagram). */
  readonly cellsBySiteId: ReadonlyMap<number, readonly Point2D[]>;
  /** Planar duals (Delaunay triangulation, empty circumcircles, 2D convex hull) from the full diagram. */
  readonly duals: PlanarDuals;
  readonly stats: SweepStats;
}
