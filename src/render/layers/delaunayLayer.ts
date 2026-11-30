import * as THREE from 'three/webgpu';
import { LineSegments2 } from 'three/addons/lines/webgpu/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import type { Site } from '../../core/types.ts';
import type { AppSnapshot } from '../../state/store.ts';

export class DelaunayLayer {
  readonly group = new THREE.Group();
  private readonly incidentMaterial: THREE.Line2NodeMaterial;
  private readonly otherMaterial: THREE.Line2NodeMaterial;
  private incidentLines: LineSegments2 | null = null;
  private otherLines: LineSegments2 | null = null;

  constructor() {
    this.group.name = 'DelaunayLayer';

    this.incidentMaterial = new THREE.Line2NodeMaterial({
      color: 0xe6fff8, // Teller white/mint-cyan Delaunay edges incident to hot site
      linewidth: 2.8,
      worldUnits: false,
    });

    this.otherMaterial = new THREE.Line2NodeMaterial({
      color: 0x4f70cc, // Teller blue Delaunay edges
      linewidth: 2.0,
      worldUnits: false,
    });
  }

  update(snapshot: AppSnapshot): void {
    const { showDelaunay, hotSiteId, sites, sweepState } = snapshot;
    this.group.visible = showDelaunay;
    if (!showDelaunay) return;

    const siteById = new Map<number, Site>(sites.map((s) => [s.id, s]));
    const incidentCoords: number[] = [];
    const otherCoords: number[] = [];

    for (const edge of sweepState.duals.edges) {
      const a = siteById.get(edge.aSiteId);
      const b = siteById.get(edge.bSiteId);
      if (!a || !b) continue;

      const isIncident =
        hotSiteId !== null && (edge.aSiteId === hotSiteId || edge.bSiteId === hotSiteId);
      if (isIncident) {
        incidentCoords.push(a.x, a.y, 0.0028, b.x, b.y, 0.0028);
      } else {
        otherCoords.push(a.x, a.y, 0.0022, b.x, b.y, 0.0022);
      }
    }

    this.rebuild('incident', incidentCoords);
    this.rebuild('other', otherCoords);
  }

  private rebuild(kind: 'incident' | 'other', coords: number[]): void {
    const prev = kind === 'incident' ? this.incidentLines : this.otherLines;
    if (prev) {
      this.group.remove(prev);
      prev.geometry.dispose();
    }

    if (coords.length === 0) {
      if (kind === 'incident') this.incidentLines = null;
      else this.otherLines = null;
      return;
    }

    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(coords);
    const material = kind === 'incident' ? this.incidentMaterial : this.otherMaterial;
    const mesh = new LineSegments2(geometry, material);
    this.group.add(mesh);

    if (kind === 'incident') this.incidentLines = mesh;
    else this.otherLines = mesh;
  }

  dispose(): void {
    if (this.incidentLines) this.incidentLines.geometry.dispose();
    if (this.otherLines) this.otherLines.geometry.dispose();
    this.incidentMaterial.dispose();
    this.otherMaterial.dispose();
  }
}
