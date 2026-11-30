import * as THREE from 'three/webgpu';
import { LineSegments2 } from 'three/addons/lines/webgpu/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import type { AppSnapshot } from '../../state/store.ts';

const CIRCLE_SEGMENTS = 72;

export class CircumcirclesLayer {
  readonly group = new THREE.Group();
  private readonly material: THREE.Line2NodeMaterial;
  private lines: LineSegments2 | null = null;

  constructor() {
    this.group.name = 'CircumcirclesLayer';
    this.material = new THREE.Line2NodeMaterial({
      color: 0xf4f258, // Teller bright yellow empty circumcircles
      linewidth: 2.1,
      worldUnits: false,
    });
  }

  update(snapshot: AppSnapshot): void {
    const { showAllCircumcircles, showSiteCircumcircles, hotSiteId, sweepState } = snapshot;
    const visible = showAllCircumcircles || (showSiteCircumcircles && hotSiteId !== null);
    this.group.visible = visible;

    if (this.lines) {
      this.group.remove(this.lines);
      this.lines.geometry.dispose();
      this.lines = null;
    }

    if (!visible) return;

    const circles = showAllCircumcircles
      ? sweepState.duals.circumcircles
      : sweepState.duals.circumcircles.filter(
          (c) => hotSiteId !== null && c.incidentSiteIds.includes(hotSiteId),
        );

    if (circles.length === 0) return;

    const coords: number[] = [];
    const step = (Math.PI * 2) / CIRCLE_SEGMENTS;
    const z = 0.0018;

    for (const c of circles) {
      for (let i = 0; i < CIRCLE_SEGMENTS; i++) {
        const a0 = i * step;
        const a1 = (i + 1) * step;
        coords.push(
          c.x + Math.cos(a0) * c.radius,
          c.y + Math.sin(a0) * c.radius,
          z,
          c.x + Math.cos(a1) * c.radius,
          c.y + Math.sin(a1) * c.radius,
          z,
        );
      }
    }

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
