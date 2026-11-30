import * as THREE from 'three/webgpu';
import { LineSegments2 } from 'three/addons/lines/webgpu/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import type { Site } from '../../core/types.ts';
import type { AppSnapshot } from '../../state/store.ts';

export class HullLayer {
  readonly group = new THREE.Group();
  private readonly material: THREE.Line2NodeMaterial;
  private lines: LineSegments2 | null = null;

  constructor() {
    this.group.name = 'HullLayer';
    this.material = new THREE.Line2NodeMaterial({
      color: 0x9cf2d0, // Teller thick mint-cyan/light-green 2D convex hull
      linewidth: 3.6,
      worldUnits: false,
    });
  }

  update(snapshot: AppSnapshot): void {
    const { showHull, sites, sweepState } = snapshot;
    this.group.visible = showHull;

    if (this.lines) {
      this.group.remove(this.lines);
      this.lines.geometry.dispose();
      this.lines = null;
    }

    if (!showHull) return;

    const siteById = new Map<number, Site>(sites.map((s) => [s.id, s]));
    const coords: number[] = [];
    for (const [uId, vId] of sweepState.duals.hullEdges) {
      const u = siteById.get(uId);
      const v = siteById.get(vId);
      if (!u || !v) continue;
      coords.push(u.x, u.y, 0.0045, v.x, v.y, 0.0045);
    }

    if (coords.length === 0) return;

    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(coords);
    this.lines = new LineSegments2(geometry, this.material);
    this.group.add(this.lines);
  }

  dispose(): void {
    if (this.lines) this.lines.geometry.dispose();
    this.material.dispose();
  }
}
