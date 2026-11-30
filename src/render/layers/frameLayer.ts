import * as THREE from 'three/webgpu';
import { Line2 } from 'three/addons/lines/webgpu/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import type { Bounds2D } from '../../core/types.ts';

const FRAME_COLOR = 0xd99b26;
const FRAME_HOVER_COLOR = 0xf5c042;

export class FrameLayer {
  readonly group = new THREE.Group();
  private readonly frameLine: Line2;
  private readonly frameMaterial: THREE.Line2NodeMaterial;
  private lastBoundsKey = '';

  constructor() {
    this.group.name = 'FrameLayer';

    const frameGeom = new LineGeometry();
    this.frameMaterial = new THREE.Line2NodeMaterial({
      color: FRAME_COLOR,
      linewidth: 3.5,
      worldUnits: false,
    });
    this.frameLine = new Line2(frameGeom, this.frameMaterial);
    this.frameLine.position.z = 0;
    this.group.add(this.frameLine);
  }

  setHovered(hovered: boolean): void {
    this.frameMaterial.color.setHex(hovered ? FRAME_HOVER_COLOR : FRAME_COLOR);
  }

  update(bounds: Bounds2D): void {
    const key = `${bounds.minX}:${bounds.maxX}:${bounds.minY}:${bounds.maxY}`;
    if (key === this.lastBoundsKey) return;
    this.lastBoundsKey = key;

    const newGeom = new LineGeometry();
    newGeom.setPositions([
      bounds.minX, bounds.minY, 0,
      bounds.maxX, bounds.minY, 0,
      bounds.maxX, bounds.maxY, 0,
      bounds.minX, bounds.maxY, 0,
      bounds.minX, bounds.minY, 0,
    ]);
    this.frameLine.geometry.dispose();
    this.frameLine.geometry = newGeom;
  }

  dispose(): void {
    this.frameLine.geometry.dispose();
    this.frameMaterial.dispose();
  }
}
