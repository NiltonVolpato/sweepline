import * as THREE from 'three/webgpu';
import { LineSegments2 } from 'three/addons/lines/webgpu/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { applyStarMap, sampleStarMappedSegment } from '../../core/starMap.ts';
import type { Point2D } from '../../core/types.ts';
import type { AppSnapshot } from '../../state/store.ts';

function buildPolygonFillGeometry(polygon: readonly Point2D[], z: number): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  if (polygon.length < 3) {
    geom.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
    return geom;
  }

  const positions: number[] = [];
  const p0 = polygon[0]!;
  for (let i = 1; i < polygon.length - 1; i++) {
    const p1 = polygon[i]!;
    const p2 = polygon[i + 1]!;
    positions.push(p0.x, p0.y, z, p1.x, p1.y, z, p2.x, p2.y, z);
  }
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geom;
}

export class VoronoiLayer {
  readonly group = new THREE.Group();

  private readonly completedMaterial: THREE.Line2NodeMaterial;
  private readonly activeMaterial: THREE.Line2NodeMaterial;
  private completedLines: LineSegments2 | null = null;
  private activeLines: LineSegments2 | null = null;

  private readonly hotCellMaterial: THREE.MeshBasicMaterial;
  private readonly hotCellMesh: THREE.Mesh;

  private readonly vertexGeometry: THREE.CircleGeometry;
  private readonly vertexMaterial: THREE.MeshBasicMaterial;
  private vertexMesh: THREE.InstancedMesh | null = null;

  constructor() {
    this.group.name = 'VoronoiLayer';

    this.completedMaterial = new THREE.Line2NodeMaterial({
      color: 0x6b2819, // Teller reddish-brown completed Voronoi edges
      linewidth: 2.4,
      worldUnits: false,
    });

    this.activeMaterial = new THREE.Line2NodeMaterial({
      color: 0x6cf26c, // Teller bright-green active rays during sweep
      linewidth: 2.5,
      worldUnits: false,
    });

    this.hotCellMaterial = new THREE.MeshBasicMaterial({
      color: 0xf7b8d0, // Teller translucent light-pink hot-site cell
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.hotCellMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.hotCellMaterial);
    this.hotCellMesh.visible = false;
    this.group.add(this.hotCellMesh);

    this.vertexGeometry = new THREE.CircleGeometry(0.012, 12);
    this.vertexMaterial = new THREE.MeshBasicMaterial({
      color: 0x562014,
      side: THREE.DoubleSide,
    });
  }

  update(snapshot: AppSnapshot): void {
    const { showVoronoi, hotSiteId, sites, starMapT, sweepState } = snapshot;
    this.group.visible = showVoronoi;
    if (!showVoronoi) return;

    const completedCoords: number[] = [];
    const activeCoords: number[] = [];

    for (const edge of sweepState.edges) {
      if (!edge.clipped) continue;
      const [p0, p1] = edge.clipped;
      const target = edge.status === 'active' ? activeCoords : completedCoords;
      const z = edge.status === 'active' ? 0.004 : 0.003;

      if (starMapT > 1e-5) {
        const pts = sampleStarMappedSegment(p0, p1, sites, starMapT, 20);
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i]!;
          const b = pts[i + 1]!;
          target.push(a.x, a.y, z, b.x, b.y, z);
        }
      } else {
        target.push(p0.x, p0.y, z, p1.x, p1.y, z);
      }
    }

    this.rebuildLineSegments('completed', completedCoords);
    this.rebuildLineSegments('active', activeCoords);

    // Hot-site Voronoi cell fill (fades smoothly during *-map since straight cells curve into hyperbolas)
    const showHotCell =
      hotSiteId !== null &&
      starMapT < 0.98 &&
      (sweepState.isComplete || sweepState.edges.length > 0);
    if (showHotCell) {
      const cell = sweepState.cellsBySiteId.get(hotSiteId);
      if (cell && cell.length >= 3) {
        this.hotCellMesh.geometry.dispose();
        this.hotCellMesh.geometry = buildPolygonFillGeometry(cell, 0.001);
        this.hotCellMaterial.opacity = 0.62 * (1 - starMapT);
        this.hotCellMesh.visible = true;
      } else {
        this.hotCellMesh.visible = false;
      }
    } else {
      this.hotCellMesh.visible = false;
    }

    // Voronoi vertices (lifted to circle-event heights under *-map)
    const visibleVertices: Point2D[] = [];
    for (const v of sweepState.vertices) {
      if (
        v.x >= snapshot.bounds.minX - 1e-6 &&
        v.x <= snapshot.bounds.maxX + 1e-6 &&
        v.y >= snapshot.bounds.minY - 1e-6 &&
        v.y <= snapshot.bounds.maxY + 1e-6
      ) {
        visibleVertices.push(starMapT > 1e-5 ? applyStarMap(v, sites, starMapT) : v);
      }
    }
    this.rebuildVertices(visibleVertices);
  }

  private rebuildLineSegments(kind: 'completed' | 'active', coords: number[]): void {
    const existing = kind === 'completed' ? this.completedLines : this.activeLines;
    if (existing) {
      this.group.remove(existing);
      existing.geometry.dispose();
    }

    if (coords.length === 0) {
      if (kind === 'completed') this.completedLines = null;
      else this.activeLines = null;
      return;
    }

    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(coords);
    const material = kind === 'completed' ? this.completedMaterial : this.activeMaterial;
    const mesh = new LineSegments2(geometry, material);
    this.group.add(mesh);

    if (kind === 'completed') this.completedLines = mesh;
    else this.activeLines = mesh;
  }

  private rebuildVertices(vertices: readonly Point2D[]): void {
    if (this.vertexMesh) {
      this.group.remove(this.vertexMesh);
      this.vertexMesh.dispose();
      this.vertexMesh = null;
    }
    if (vertices.length === 0) return;

    const instanced = new THREE.InstancedMesh(
      this.vertexGeometry,
      this.vertexMaterial,
      vertices.length,
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < vertices.length; i++) {
      const v = vertices[i]!;
      dummy.position.set(v.x, v.y, 0.005);
      dummy.updateMatrix();
      instanced.setMatrixAt(i, dummy.matrix);
    }
    instanced.instanceMatrix.needsUpdate = true;
    this.group.add(instanced);
    this.vertexMesh = instanced;
  }

  dispose(): void {
    if (this.completedLines) {
      this.completedLines.geometry.dispose();
    }
    if (this.activeLines) {
      this.activeLines.geometry.dispose();
    }
    if (this.vertexMesh) {
      this.vertexMesh.dispose();
    }
    this.completedMaterial.dispose();
    this.activeMaterial.dispose();
    this.hotCellMesh.geometry.dispose();
    this.hotCellMaterial.dispose();
    this.vertexGeometry.dispose();
    this.vertexMaterial.dispose();
  }
}
