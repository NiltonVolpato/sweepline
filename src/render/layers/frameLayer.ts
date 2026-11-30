import * as THREE from 'three/webgpu';
import { Line2 } from 'three/addons/lines/webgpu/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import type { Bounds2D } from '../../core/types.ts';

export class FrameLayer {
  readonly group = new THREE.Group();
  private readonly planeMesh: THREE.Mesh;
  private readonly frameLine: Line2;
  private readonly frameMaterial: THREE.Line2NodeMaterial;
  private lastBoundsKey = '';

  constructor() {
    this.group.name = 'FrameLayer';

    const planeGeom = new THREE.PlaneGeometry(2, 2);
    const planeMat = new THREE.MeshBasicMaterial({
      color: 0x7a807b,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
    });
    this.planeMesh = new THREE.Mesh(planeGeom, planeMat);
    this.planeMesh.position.z = -0.002;
    this.group.add(this.planeMesh);

    const frameGeom = new LineGeometry();
    this.frameMaterial = new THREE.Line2NodeMaterial({
      color: 0xd99b26,
      linewidth: 3.5,
      worldUnits: false,
    });
    this.frameLine = new Line2(frameGeom, this.frameMaterial);
    this.frameLine.position.z = 0;
    this.group.add(this.frameLine);
  }

  update(bounds: Bounds2D): void {
    const key = `${bounds.minX}:${bounds.maxX}:${bounds.minY}:${bounds.maxY}`;
    if (key === this.lastBoundsKey) return;
    this.lastBoundsKey = key;

    const width = bounds.maxX - bounds.minX;
    const height = bounds.maxY - bounds.minY;
    const cx = 0.5 * (bounds.minX + bounds.maxX);
    const cy = 0.5 * (bounds.minY + bounds.maxY);

    this.planeMesh.position.set(cx, cy, -0.002);
    this.planeMesh.scale.set(width / 2, height / 2, 1);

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
    this.planeMesh.geometry.dispose();
    (this.planeMesh.material as THREE.Material).dispose();
    this.frameLine.geometry.dispose();
    this.frameMaterial.dispose();
  }
}
