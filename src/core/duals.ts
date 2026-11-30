import { orient2d } from './geometry.ts';
import type {
  DelaunayEdge,
  DelaunayTriangle,
  PlanarDuals,
  Site,
  UniqueCircumcircle,
  VoronoiVertex,
} from './types.ts';

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

/**
 * Computes the straight-line planar duals (Delaunay triangulation, empty circumcircles,
 * and 2D convex hull) directly from the full Fortune Voronoi vertices.
 */
export function computePlanarDuals(
  uniqueSites: readonly Site[],
  fullVertices: readonly VoronoiVertex[],
): PlanarDuals {
  if (uniqueSites.length <= 1) {
    return {
      triangles: [],
      edges: [],
      hullSiteIds: uniqueSites.map((s) => s.id),
      hullEdges: [],
      circumcircles: [],
      delaunayEdgeCount: 0,
      delaunayTriangleCount: 0,
    };
  }

  const siteById = new Map<number, Site>(uniqueSites.map((s) => [s.id, s]));

  // Degenerate case: 2 sites or all sites collinear (no finite Voronoi vertices)
  if (fullVertices.length === 0) {
    const ordered = [...uniqueSites].sort((a, b) =>
      Math.abs(a.x - b.x) > 1e-12 ? a.x - b.x : a.y - b.y,
    );
    const edges: DelaunayEdge[] = [];
    for (let i = 0; i < ordered.length - 1; i++) {
      edges.push({
        aSiteId: ordered[i]!.id,
        bSiteId: ordered[i + 1]!.id,
        isHullEdge: true,
      });
    }
    const firstId = ordered[0]!.id;
    const lastId = ordered[ordered.length - 1]!.id;
    return {
      triangles: [],
      edges,
      hullSiteIds: firstId === lastId ? [firstId] : [firstId, lastId],
      hullEdges: firstId === lastId ? [] : [[firstId, lastId]],
      circumcircles: [],
      delaunayEdgeCount: edges.length,
      delaunayTriangleCount: 0,
    };
  }

  const triangles: DelaunayTriangle[] = [];
  const circumcircles: UniqueCircumcircle[] = [];

  // Track undirected edge incidence counts and directed half-edges for hull extraction
  const edgeCounts = new Map<string, { a: number; b: number; count: number }>();
  const directedEdges: [number, number][] = [];

  const recordEdge = (u: number, v: number): void => {
    const key = edgeKey(u, v);
    const existing = edgeCounts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      edgeCounts.set(key, {
        a: Math.min(u, v),
        b: Math.max(u, v),
        count: 1,
      });
    }
    directedEdges.push([u, v]);
  };

  for (const vertex of fullVertices) {
    const ids = vertex.incidentSiteIds;
    if (ids.length < 3) continue;

    const firstSite = siteById.get(ids[0]!);
    if (!firstSite) continue;
    const radius = Math.hypot(vertex.x - firstSite.x, vertex.y - firstSite.y);

    circumcircles.push({
      x: vertex.x,
      y: vertex.y,
      radius,
      incidentSiteIds: ids,
    });

    // Fan-triangulate the CCW co-circular polygon (single triangle when ids.length === 3)
    const id0 = ids[0]!;
    const p0 = siteById.get(id0)!;
    for (let i = 1; i < ids.length - 1; i++) {
      const id1 = ids[i]!;
      const id2 = ids[i + 1]!;
      const p1 = siteById.get(id1);
      const p2 = siteById.get(id2);
      if (!p1 || !p2) continue;

      // Ensure strict CCW orientation
      const isCCW = orient2d(p0, p1, p2) >= 0;
      const triIds: readonly [number, number, number] = isCCW
        ? [id0, id1, id2]
        : [id0, id2, id1];

      triangles.push({
        siteIds: triIds,
        circumcenter: { x: vertex.x, y: vertex.y },
        circumradius: radius,
      });

      recordEdge(triIds[0], triIds[1]);
      recordEdge(triIds[1], triIds[2]);
      recordEdge(triIds[2], triIds[0]);
    }
  }

  // Extract Delaunay edges and identify convex hull boundary edges (belonging to exactly 1 triangle)
  const edges: DelaunayEdge[] = [];
  for (const entry of edgeCounts.values()) {
    edges.push({
      aSiteId: entry.a,
      bSiteId: entry.b,
      isHullEdge: entry.count === 1,
    });
  }

  // Chain CCW boundary half-edges into the ordered 2D convex hull polygon
  const nextHullMap = new Map<number, number>();
  for (const [u, v] of directedEdges) {
    const entry = edgeCounts.get(edgeKey(u, v));
    if (entry && entry.count === 1) {
      nextHullMap.set(u, v);
    }
  }

  const hullSiteIds: number[] = [];
  const hullEdges: [number, number][] = [];
  if (nextHullMap.size > 0) {
    // Deterministic start: lowest-y (then lowest-x) hull vertex
    let startId: number | null = null;
    for (const id of nextHullMap.keys()) {
      const s = siteById.get(id)!;
      if (startId === null) {
        startId = id;
      } else {
        const best = siteById.get(startId)!;
        if (s.y < best.y - 1e-12 || (Math.abs(s.y - best.y) <= 1e-12 && s.x < best.x)) {
          startId = id;
        }
      }
    }

    if (startId !== null) {
      const visited = new Set<number>();
      let curr: number | undefined = startId;
      while (curr !== undefined && !visited.has(curr)) {
        visited.add(curr);
        hullSiteIds.push(curr);
        const next = nextHullMap.get(curr);
        if (next !== undefined) {
          hullEdges.push([curr, next]);
        }
        curr = next;
      }
    }
  }

  return {
    triangles,
    edges,
    hullSiteIds,
    hullEdges,
    circumcircles,
    delaunayEdgeCount: edges.length,
    delaunayTriangleCount: triangles.length,
  };
}
