import * as THREE from 'three/webgpu';
import { LineSegments2 } from 'three/addons/lines/webgpu/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import type { ParaboloidParams } from '../../core/lifting.ts';
import type { AppSnapshot } from '../../state/store.ts';

const ANGULAR_SEGMENTS = 64;
const RADIAL_SEGMENTS = 28;
const AXIS_COLOR = 0x3b8dff;
const AXIS_HOVER_COLOR = 0x80c8ff;
const CROSSHAIR_HALF = 0.085;

function buildParaboloidGeometry(zScale: number, zLift: number, zMax: number): THREE.BufferGeometry {
  const heightSpan = Math.max(0.05, zMax - zLift);
  const maxR = Math.sqrt(heightSpan / Math.max(0.05, zScale));

  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let ir = 0; ir <= RADIAL_SEGMENTS; ir++) {
    const t = ir / RADIAL_SEGMENTS;
    // Slight clustering near vertex for smooth apex curvature
    const r = maxR * Math.pow(t, 1.12);
    const z = zLift + zScale * r * r;

    for (let ia = 0; ia <= ANGULAR_SEGMENTS; ia++) {
      const theta = (ia / ANGULAR_SEGMENTS) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const x = r * cosT;
      const y = r * sinT;

      positions.push(x, y, z);

      // Analytical outward/upward normal for z = zLift + alpha * (x^2 + y^2)
      const nx = -2 * zScale * x;
      const ny = -2 * zScale * y;
      const nz = 1;
      const nLen = Math.hypot(nx, ny, nz);
      normals.push(nx / nLen, ny / nLen, nz / nLen);
    }
  }

  const stride = ANGULAR_SEGMENTS + 1;
  for (let ir = 0; ir < RADIAL_SEGMENTS; ir++) {
    for (let ia = 0; ia < ANGULAR_SEGMENTS; ia++) {
      const a = ir * stride + ia;
      const b = a + 1;
      const c = (ir + 1) * stride + ia;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setIndex(indices);
  return geom;
}

export class ParaboloidLayer {
  readonly group = new THREE.Group();
  private readonly mesh: THREE.Mesh;
  private readonly material: THREE.MeshStandardMaterial;

  private readonly axisGroup = new THREE.Group();
  private readonly axisMaterial: THREE.Line2NodeMaterial;
  private axisLines: LineSegments2 | null = null;
  private readonly axisDot: THREE.Mesh;
  private readonly axisDotMaterial: THREE.MeshBasicMaterial;

  private lastShapeKey = '';
  private lastAxisKey = '';

  constructor() {
    this.group.name = 'ParaboloidLayer';

    this.material = new THREE.MeshStandardMaterial({
      color: 0xa2a9ac, // Smooth classic SGI neutral gray paraboloid
      roughness: 0.5,
      metalness: 0.08,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.visible = false;
    this.group.add(this.mesh);

    // Draggable blue paraboloid axis crosshair & vertical stem
    this.axisMaterial = new THREE.Line2NodeMaterial({
      color: AXIS_COLOR,
      linewidth: 2.6,
      worldUnits: false,
    });

    this.axisDotMaterial = new THREE.MeshBasicMaterial({
      color: AXIS_COLOR,
      side: THREE.DoubleSide,
    });
    this.axisDot = new THREE.Mesh(new THREE.CircleGeometry(0.02, 16), this.axisDotMaterial);
    this.axisGroup.add(this.axisDot);
    this.axisGroup.visible = false;
    this.group.add(this.axisGroup);
  }

  setAxisHovered(hovered: boolean): void {
    const hex = hovered ? AXIS_HOVER_COLOR : AXIS_COLOR;
    this.axisMaterial.color.setHex(hex);
    this.axisDotMaterial.color.setHex(hex);
  }

  update(snapshot: AppSnapshot): void {
    const { showParaboloid, showSiteHalfspace, showAllHalfspaces, paraboloid } = snapshot;
    const anyLiftingVisible = showParaboloid || showSiteHalfspace || showAllHalfspaces;

    this.mesh.visible = showParaboloid;
    this.axisGroup.visible = anyLiftingVisible;

    if (showParaboloid) {
      this.updateParaboloidMesh(paraboloid);
    }

    if (anyLiftingVisible) {
      this.updateAxisHandle(paraboloid);
    }
  }

  private updateParaboloidMesh(params: ParaboloidParams): void {
    const shapeKey = `${params.zScale.toFixed(4)}:${params.zLift.toFixed(4)}:${params.zMax.toFixed(4)}`;
    if (shapeKey !== this.lastShapeKey) {
      this.lastShapeKey = shapeKey;
      this.mesh.geometry.dispose();
      this.mesh.geometry = buildParaboloidGeometry(params.zScale, params.zLift, params.zMax);
    }
    this.mesh.position.set(params.origin.x, params.origin.y, 0);
  }

  private updateAxisHandle(params: ParaboloidParams): void {
    const { x, y } = params.origin;
    const key = `${x.toFixed(4)}:${y.toFixed(4)}:${params.zLift.toFixed(4)}`;
    if (key === this.lastAxisKey) return;
    this.lastAxisKey = key;

    if (this.axisLines) {
      this.axisGroup.remove(this.axisLines);
      this.axisLines.geometry.dispose();
    }

    const geom = new LineSegmentsGeometry();
    geom.setPositions([
      // Crosshair on z = 0
      x - CROSSHAIR_HALF, y, 0.005,
      x + CROSSHAIR_HALF, y, 0.005,
      x, y - CROSSHAIR_HALF, 0.005,
      x, y + CROSSHAIR_HALF, 0.005,
      // Vertical stem up to paraboloid apex
      x, y, 0,
      x, y, params.zLift,
    ]);
    this.axisLines = new LineSegments2(geom, this.axisMaterial);
    this.axisGroup.add(this.axisLines);
    this.axisDot.position.set(x, y, 0.0055);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    if (this.axisLines) {
      this.axisLines.geometry.dispose();
    }
    this.axisMaterial.dispose();
    this.axisDot.geometry.dispose();
    this.axisDotMaterial.dispose();
  }
}
