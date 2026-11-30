import { computePlanarDuals } from './duals.ts';
import {
  breakpointX,
  circumcircle,
  clipLineToBounds,
  clipRayToBounds,
  clipSegmentToBounds,
  computeClippedVoronoiCell,
  orient2d,
} from './geometry.ts';
import type {
  BeachlineArcSegment,
  Bounds2D,
  Point2D,
  Site,
  SweepState,
  VoronoiEdge,
  VoronoiVertex,
} from './types.ts';

const EPS = 1e-9;
const VERTEX_MERGE_EPS = 1e-7;

interface HalfEdgeRef {
  readonly edge: MutableEdge;
  readonly endIndex: 0 | 1;
}

interface MutableEdge {
  readonly id: number;
  readonly leftSite: Site;
  readonly rightSite: Site;
  readonly points: [Point2D | null, Point2D | null];
  readonly dirs: [Point2D, Point2D];
}

interface BeachArc {
  readonly site: Site;
  prev: BeachArc | null;
  next: BeachArc | null;
  leftHalf: HalfEdgeRef | null;
  rightHalf: HalfEdgeRef | null;
  circleEvent: CircleEvent | null;
}

interface SiteEvent {
  readonly kind: 'site';
  readonly y: number;
  readonly x: number;
  readonly site: Site;
}

interface CircleEvent {
  readonly kind: 'circle';
  readonly y: number;
  readonly x: number;
  readonly center: Point2D;
  readonly arc: BeachArc;
  readonly siteIds: readonly [number, number, number];
  valid: boolean;
}

type SweepEvent = SiteEvent | CircleEvent;

class EventQueue {
  private readonly heap: SweepEvent[] = [];

  get size(): number {
    return this.heap.length;
  }

  peek(): SweepEvent | undefined {
    return this.heap[0];
  }

  push(event: SweepEvent): void {
    this.heap.push(event);
    this.siftUp(this.heap.length - 1);
  }

  pop(): SweepEvent | undefined {
    const top = this.heap[0];
    if (!top) return undefined;
    const last = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.siftDown(0);
    }
    return top;
  }

  private compare(a: SweepEvent, b: SweepEvent): number {
    if (Math.abs(a.y - b.y) > 1e-12) {
      return a.y - b.y;
    }
    // Process circle events before site events at identical y to clear disappearing arcs first.
    if (a.kind !== b.kind) {
      return a.kind === 'circle' ? -1 : 1;
    }
    return a.x - b.x;
  }

  private siftUp(index: number): void {
    let current = index;
    while (current > 0) {
      const parent = (current - 1) >> 1;
      if (this.compare(this.heap[current]!, this.heap[parent]!) >= 0) {
        break;
      }
      const tmp = this.heap[current]!;
      this.heap[current] = this.heap[parent]!;
      this.heap[parent] = tmp;
      current = parent;
    }
  }

  private siftDown(index: number): void {
    let current = index;
    const length = this.heap.length;
    while (true) {
      const left = current * 2 + 1;
      const right = left + 1;
      let smallest = current;

      if (left < length && this.compare(this.heap[left]!, this.heap[smallest]!) < 0) {
        smallest = left;
      }
      if (right < length && this.compare(this.heap[right]!, this.heap[smallest]!) < 0) {
        smallest = right;
      }
      if (smallest === current) {
        break;
      }
      const tmp = this.heap[current]!;
      this.heap[current] = this.heap[smallest]!;
      this.heap[smallest] = tmp;
      current = smallest;
    }
  }
}

/**
 * Ray direction traced by breakpoint (leftSite, rightSite) as sweepY increases (+y).
 */
function bisectorDirection(leftSite: Site, rightSite: Site): Point2D {
  return {
    x: leftSite.y - rightSite.y,
    y: rightSite.x - leftSite.x,
  };
}

function deduplicateSites(sites: readonly Site[]): Site[] {
  const unique: Site[] = [];
  for (const site of sites) {
    const duplicate = unique.some(
      (existing) => Math.hypot(existing.x - site.x, existing.y - site.y) < EPS,
    );
    if (!duplicate) {
      unique.push(site);
    }
  }
  return unique;
}

interface RawSweepOutput {
  readonly vertices: VoronoiVertex[];
  readonly edges: VoronoiEdge[];
  readonly beachline: BeachlineArcSegment[];
  readonly eventYs: number[];
  readonly hasRemainingEvents: boolean;
  readonly maxEventY: number;
}

function runFortuneEngine(
  uniqueSites: readonly Site[],
  bounds: Bounds2D,
  stopY: number,
  completeMode: boolean,
): RawSweepOutput {
  if (uniqueSites.length === 0) {
    return {
      vertices: [],
      edges: [],
      beachline: [],
      eventYs: [],
      hasRemainingEvents: false,
      maxEventY: bounds.maxY,
    };
  }

  const sortedSites = [...uniqueSites].sort((a, b) => {
    if (Math.abs(a.y - b.y) > 1e-12) return a.y - b.y;
    if (Math.abs(a.x - b.x) > 1e-12) return a.x - b.x;
    return a.id - b.id;
  });

  const queue = new EventQueue();
  for (const site of sortedSites) {
    queue.push({ kind: 'site', y: site.y, x: site.x, site });
  }

  let head: BeachArc | null = null;
  let nextEdgeId = 1;
  const mutableEdges: MutableEdge[] = [];
  const rawVertices: VoronoiVertex[] = [];
  const eventYs: number[] = [];
  let maxEventY = sortedSites[sortedSites.length - 1]!.y;

  const invalidateCircleEvent = (arc: BeachArc | null): void => {
    if (arc?.circleEvent) {
      arc.circleEvent.valid = false;
      arc.circleEvent = null;
    }
  };

  const checkCircleEvent = (arc: BeachArc | null, currentY: number): void => {
    if (!arc || !arc.prev || !arc.next) {
      return;
    }
    const leftSite = arc.prev.site;
    const midSite = arc.site;
    const rightSite = arc.next.site;

    if (leftSite.id === rightSite.id) {
      return;
    }

    // For upward sweep (+y), breakpoints (left, mid) and (mid, right) converge iff orient2d > 0.
    if (orient2d(leftSite, midSite, rightSite) <= 1e-12) {
      return;
    }

    const circle = circumcircle(leftSite, midSite, rightSite);
    if (!circle) {
      return;
    }

    const eventY = circle.y + circle.radius;
    if (eventY < currentY - EPS) {
      return;
    }

    const event: CircleEvent = {
      kind: 'circle',
      y: eventY,
      x: circle.x,
      center: { x: circle.x, y: circle.y },
      arc,
      siteIds: [leftSite.id, midSite.id, rightSite.id],
      valid: true,
    };
    arc.circleEvent = event;
    queue.push(event);
  };

  const findArcAbove = (x: number, sweepY: number): BeachArc => {
    let current = head!;
    while (current.next) {
      const bp = breakpointX(current.site, current.next.site, sweepY);
      if (x <= bp) {
        return current;
      }
      current = current.next;
    }
    return current;
  };

  const handleSiteEvent = (event: SiteEvent): void => {
    const newSite = event.site;
    eventYs.push(event.y);
    if (event.y > maxEventY) maxEventY = event.y;

    if (!head) {
      head = {
        site: newSite,
        prev: null,
        next: null,
        leftHalf: null,
        rightHalf: null,
        circleEvent: null,
      };
      return;
    }

    // Special case: co-horizontal with all currently inserted lowest sites (same y as head).
    if (Math.abs(newSite.y - head.site.y) <= EPS) {
      let tail = head;
      while (tail.next) {
        tail = tail.next;
      }
      const newArc: BeachArc = {
        site: newSite,
        prev: tail,
        next: null,
        leftHalf: null,
        rightHalf: null,
        circleEvent: null,
      };
      const edge: MutableEdge = {
        id: nextEdgeId++,
        leftSite: tail.site,
        rightSite: newSite,
        points: [null, null],
        dirs: [
          { x: 0, y: -1 },
          { x: 0, y: 1 },
        ],
      };
      mutableEdges.push(edge);
      const half: HalfEdgeRef = { edge, endIndex: 1 };
      tail.rightHalf = half;
      newArc.leftHalf = half;
      tail.next = newArc;
      return;
    }

    const target = findArcAbove(newSite.x, event.y);
    invalidateCircleEvent(target);

    // Split `target` into: leftClone(target.site) — newArc(newSite) — rightClone(target.site)
    const leftClone: BeachArc = {
      site: target.site,
      prev: target.prev,
      next: null,
      leftHalf: target.leftHalf,
      rightHalf: null,
      circleEvent: null,
    };
    const newArc: BeachArc = {
      site: newSite,
      prev: leftClone,
      next: null,
      leftHalf: null,
      rightHalf: null,
      circleEvent: null,
    };
    const rightClone: BeachArc = {
      site: target.site,
      prev: newArc,
      next: target.next,
      leftHalf: null,
      rightHalf: target.rightHalf,
      circleEvent: null,
    };

    leftClone.next = newArc;
    newArc.next = rightClone;

    if (leftClone.prev) {
      leftClone.prev.next = leftClone;
    } else {
      head = leftClone;
    }
    if (rightClone.next) {
      rightClone.next.prev = rightClone;
    }

    const dirLeft = bisectorDirection(target.site, newSite);
    const dirRight = bisectorDirection(newSite, target.site);
    const edge: MutableEdge = {
      id: nextEdgeId++,
      leftSite: target.site,
      rightSite: newSite,
      points: [null, null],
      dirs: [dirLeft, dirRight],
    };
    mutableEdges.push(edge);

    const half0: HalfEdgeRef = { edge, endIndex: 0 };
    const half1: HalfEdgeRef = { edge, endIndex: 1 };
    leftClone.rightHalf = half0;
    newArc.leftHalf = half0;
    newArc.rightHalf = half1;
    rightClone.leftHalf = half1;

    checkCircleEvent(leftClone, event.y);
    checkCircleEvent(rightClone, event.y);
  };

  const handleCircleEvent = (event: CircleEvent): void => {
    const arc = event.arc;
    const leftArc = arc.prev;
    const rightArc = arc.next;
    if (!leftArc || !rightArc) {
      return;
    }

    eventYs.push(event.y);
    if (event.y > maxEventY) maxEventY = event.y;

    invalidateCircleEvent(leftArc);
    invalidateCircleEvent(rightArc);

    const vertex: VoronoiVertex = {
      x: event.center.x,
      y: event.center.y,
      eventY: event.y,
      siteIds: event.siteIds,
      incidentSiteIds: event.siteIds,
    };
    rawVertices.push(vertex);

    if (arc.leftHalf) {
      arc.leftHalf.edge.points[arc.leftHalf.endIndex] = event.center;
    }
    if (arc.rightHalf) {
      arc.rightHalf.edge.points[arc.rightHalf.endIndex] = event.center;
    }

    // Remove `arc` from the beachline
    leftArc.next = rightArc;
    rightArc.prev = leftArc;

    // Create the new bisector edge starting at the Voronoi vertex and moving with (leftArc, rightArc)
    const dir = bisectorDirection(leftArc.site, rightArc.site);
    const newEdge: MutableEdge = {
      id: nextEdgeId++,
      leftSite: leftArc.site,
      rightSite: rightArc.site,
      points: [event.center, null],
      dirs: [{ x: -dir.x, y: -dir.y }, dir],
    };
    mutableEdges.push(newEdge);

    const half1: HalfEdgeRef = { edge: newEdge, endIndex: 1 };
    leftArc.rightHalf = half1;
    rightArc.leftHalf = half1;

    checkCircleEvent(leftArc, event.y);
    checkCircleEvent(rightArc, event.y);
  };

  // Process all valid events up to `stopY`
  while (queue.size > 0) {
    const next = queue.peek()!;
    if (next.kind === 'circle' && !next.valid) {
      queue.pop();
      continue;
    }
    if (!completeMode && next.y > stopY + 1e-12) {
      break;
    }
    const event = queue.pop()!;
    if (event.kind === 'site') {
      handleSiteEvent(event);
    } else if (event.valid) {
      handleCircleEvent(event);
    }
  }

  // Check if any valid events remain in queue
  let hasRemainingEvents = false;
  while (queue.size > 0) {
    const next = queue.peek()!;
    if (next.kind === 'circle' && !next.valid) {
      queue.pop();
      continue;
    }
    hasRemainingEvents = true;
    break;
  }

  // Record active breakpoint coordinates for open half-edges on the beachline at `stopY`
  const activeBreakpointByKey = new Map<string, Point2D>();
  const beachline: BeachlineArcSegment[] = [];

  if (head && !completeMode) {
    const effectiveY = stopY;
    const arcs: BeachArc[] = [];
    for (let cursor: BeachArc | null = head; cursor; cursor = cursor.next) {
      arcs.push(cursor);
    }

    const bps: number[] = [];
    for (let i = 0; i < arcs.length - 1; i++) {
      const leftArc = arcs[i]!;
      const rightArc = arcs[i + 1]!;
      const bx = breakpointX(leftArc.site, rightArc.site, effectiveY);
      bps.push(bx);

      // Evaluate y on whichever site is strictly below effectiveY
      const dLeft = effectiveY - leftArc.site.y;
      const dRight = effectiveY - rightArc.site.y;
      let by: number;
      if (dLeft > EPS) {
        const dx = bx - leftArc.site.x;
        by = 0.5 * (effectiveY + leftArc.site.y) - (dx * dx) / (2 * dLeft);
      } else if (dRight > EPS) {
        const dx = bx - rightArc.site.x;
        by = 0.5 * (effectiveY + rightArc.site.y) - (dx * dx) / (2 * dRight);
      } else {
        by = effectiveY;
      }

      if (leftArc.rightHalf) {
        const key = `${leftArc.rightHalf.edge.id}:${leftArc.rightHalf.endIndex}`;
        activeBreakpointByKey.set(key, { x: bx, y: by });
      }
    }

    for (let i = 0; i < arcs.length; i++) {
      const arc = arcs[i]!;
      const xStart = i === 0 ? bounds.minX : Math.max(bounds.minX, bps[i - 1]!);
      const xEnd = i === arcs.length - 1 ? bounds.maxX : Math.min(bounds.maxX, bps[i]!);
      if (xEnd >= xStart - 1e-9) {
        beachline.push({
          siteId: arc.site.id,
          site: arc.site,
          xStart,
          xEnd,
        });
      }
    }
  }

  // Deduplicate coincident Voronoi vertices (occurs for 4+ co-circular sites),
  // merging all incident site IDs sorted CCW around the circumcenter.
  const siteLookup = new Map<number, Site>(uniqueSites.map((s) => [s.id, s]));
  const vertexClusters: {
    x: number;
    y: number;
    eventY: number;
    siteIds: readonly [number, number, number];
    incidentSet: Set<number>;
  }[] = [];

  for (const v of rawVertices) {
    const existing = vertexClusters.find(
      (cluster) => Math.hypot(cluster.x - v.x, cluster.y - v.y) < VERTEX_MERGE_EPS,
    );
    if (existing) {
      for (const id of v.siteIds) {
        existing.incidentSet.add(id);
      }
    } else {
      vertexClusters.push({
        x: v.x,
        y: v.y,
        eventY: v.eventY,
        siteIds: v.siteIds,
        incidentSet: new Set(v.siteIds),
      });
    }
  }

  const vertices: VoronoiVertex[] = vertexClusters.map((cluster) => {
    const incidentSiteIds = [...cluster.incidentSet].sort((idA, idB) => {
      const a = siteLookup.get(idA)!;
      const b = siteLookup.get(idB)!;
      return Math.atan2(a.y - cluster.y, a.x - cluster.x) - Math.atan2(b.y - cluster.y, b.x - cluster.x);
    });
    return {
      x: cluster.x,
      y: cluster.y,
      eventY: cluster.eventY,
      siteIds: cluster.siteIds,
      incidentSiteIds,
    };
  });

  // Convert MutableEdges to public VoronoiEdges with clipped geometry
  const edges: VoronoiEdge[] = [];
  for (const edge of mutableEdges) {
    const p0 = edge.points[0];
    const p1 = edge.points[1];

    // Both endpoints fixed => completed finite Voronoi edge
    if (p0 && p1) {
      // Skip degenerate zero-length edges created between coincident co-circular vertices
      if (Math.hypot(p1.x - p0.x, p1.y - p0.y) < VERTEX_MERGE_EPS) {
        continue;
      }
      edges.push({
        id: edge.id,
        leftSiteId: edge.leftSite.id,
        rightSiteId: edge.rightSite.id,
        start: p0,
        end: p1,
        clipped: clipSegmentToBounds(p0, p1, bounds),
        status: 'completed',
      });
      continue;
    }

    if (completeMode) {
      // Unbounded edge in final Voronoi diagram
      let clipped: [Point2D, Point2D] | null = null;
      if (p0 && !p1) {
        clipped = clipRayToBounds(p0, edge.dirs[1], bounds);
      } else if (!p0 && p1) {
        clipped = clipRayToBounds(p1, edge.dirs[0], bounds);
      } else {
        const mid: Point2D = {
          x: 0.5 * (edge.leftSite.x + edge.rightSite.x),
          y: 0.5 * (edge.leftSite.y + edge.rightSite.y),
        };
        clipped = clipLineToBounds(mid, edge.dirs[0], bounds);
      }
      edges.push({
        id: edge.id,
        leftSiteId: edge.leftSite.id,
        rightSiteId: edge.rightSite.id,
        start: p0,
        end: p1,
        clipped,
        status: 'unbounded',
      });
      continue;
    }

    // Active mid-sweep edge: resolve open ends from live beachline breakpoints
    const bp0 = activeBreakpointByKey.get(`${edge.id}:0`) ?? null;
    const bp1 = activeBreakpointByKey.get(`${edge.id}:1`) ?? null;
    const end0 = p0 ?? bp0;
    const end1 = p1 ?? bp1;

    let clipped: [Point2D, Point2D] | null = null;
    if (end0 && end1) {
      clipped = clipSegmentToBounds(end0, end1, bounds);
    } else if (end0 && !end1) {
      clipped = clipRayToBounds(end0, edge.dirs[1], bounds);
    } else if (!end0 && end1) {
      clipped = clipRayToBounds(end1, edge.dirs[0], bounds);
    }

    edges.push({
      id: edge.id,
      leftSiteId: edge.leftSite.id,
      rightSiteId: edge.rightSite.id,
      start: end0,
      end: end1,
      clipped,
      status: 'active',
    });
  }

  return {
    vertices,
    edges,
    beachline,
    eventYs,
    hasRemainingEvents,
    maxEventY,
  };
}

/**
 * Computes Fortune's upward sweepline state at `sweepY` (or the completed diagram
 * when `sweepY === Infinity` or exceeds all events and the bounding box).
 */
export function computeFortuneSweep(
  sites: readonly Site[],
  bounds: Bounds2D,
  sweepY: number,
): SweepState {
  const uniqueSites = deduplicateSites(sites);
  const full = runFortuneEngine(uniqueSites, bounds, Infinity, true);

  const minSweepY = bounds.minY;
  // Sweep continues far enough above bounds.maxY / last circle event that all arcs exit cleanly.
  const margin = Math.max(0.35 * (bounds.maxY - bounds.minY), 0.5);
  const maxSweepY = Math.max(bounds.maxY + margin, full.maxEventY + 0.15);

  const isComplete = !Number.isFinite(sweepY) || sweepY >= maxSweepY;
  const active = isComplete
    ? full
    : runFortuneEngine(uniqueSites, bounds, sweepY, false);

  // Build neighbor graph & clipped convex Voronoi cells from the full diagram
  const siteById = new Map<number, Site>();
  const neighborsBySiteId = new Map<number, Set<number>>();
  for (const site of uniqueSites) {
    siteById.set(site.id, site);
    neighborsBySiteId.set(site.id, new Set<number>());
  }
  for (const edge of full.edges) {
    neighborsBySiteId.get(edge.leftSiteId)?.add(edge.rightSiteId);
    neighborsBySiteId.get(edge.rightSiteId)?.add(edge.leftSiteId);
  }

  const cellsBySiteId = new Map<number, readonly Point2D[]>();
  for (const site of uniqueSites) {
    const neighborIds = neighborsBySiteId.get(site.id)!;
    const neighborPoints: Point2D[] = [];
    for (const neighborId of neighborIds) {
      const neighbor = siteById.get(neighborId);
      if (neighbor) {
        neighborPoints.push(neighbor);
      }
    }
    cellsBySiteId.set(site.id, computeClippedVoronoiCell(site, neighborPoints, bounds));
  }

  const duals = computePlanarDuals(uniqueSites, full.vertices);

  const unboundedEdgeCount = active.edges.filter(
    (edge) => edge.status === 'unbounded' || edge.status === 'active',
  ).length;

  return {
    sweepY: isComplete ? maxSweepY : sweepY,
    isComplete,
    minSweepY,
    maxSweepY,
    vertices: active.vertices,
    edges: active.edges,
    beachline: isComplete ? [] : active.beachline,
    eventYs: full.eventYs,
    neighborsBySiteId,
    cellsBySiteId,
    duals,
    stats: {
      siteCount: uniqueSites.length,
      voronoiVertexCount: active.vertices.length,
      voronoiEdgeCount: active.edges.length,
      unboundedEdgeCount,
    },
  };
}
