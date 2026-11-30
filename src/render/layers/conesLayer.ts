import * as THREE from 'three/webgpu';
import type { AppSnapshot } from '../../state/store.ts';

const CONE_SEGMENTS = 56;
const CONE_HEIGHT = 1.65;

/**
 * Builds an open-top 45-degree right circular cone in z-up coordinates:
 * apex at (0, 0, 0), circular rim at z = height with radius = height.
 * Viewing all colored cones from underneath z = 0 reveals the exact Voronoi diagram as their lower envelope.
 */
function buildZUpConeGeometry(height: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const invSqrt2 = Math.SQRT1_2;

  // Vertex 0: apex
  positions.push(0, 0, 0);
  normals.push(0, 0, -1);

  for (let i = 0; i <= CONE_SEGMENTS; i++) {
    const theta = (i / CONE_SEGMENTS) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    positions.push(height * cosT, height * sinT, height);
    normals.push(cosT * invSqrt2, sinT * invSqrt2, -invSqrt2);
  }

  for (let i = 1; i <= CONE_SEGMENTS; i++) {
    indices.push(0, i, i + 1);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setIndex(indices);
  return geom;
}

export class ConesLayer {
  readonly group = new THREE.Group();
  private readonly coneGeometry: THREE.BufferGeometry;
  private readonly coneMeshes: THREE.Mesh[] = [];

  constructor() {
    this.group.name = 'ConesLayer';
    this.coneGeometry = buildZUpConeGeometry(CONE_HEIGHT);
  }

  update(snapshot: AppSnapshot): void {
    const { showAllCones, showSiteCone, sites, hotSiteId } = snapshot;

    for (const mesh of this.coneMeshes) {
      this.group.remove(mesh);
      (mesh.material as THREE.Material).dispose();
    }
    this.coneMeshes.length = 0;

    if (showAllCones) {
      for (const site of sites) {
        const isHot = site.id === hotSiteId;
        const material = new THREE.MeshStandardMaterial({
          color: isHot ? 0xffe44d : site.color,
          roughness: 0.48,
          metalness: 0.05,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(this.coneGeometry, material);
        mesh.position.set(site.x, site.y, 0);
        this.group.add(mesh);
        this.coneMeshes.push(mesh);
      }
      return;
    }

    if (showSiteCone && hotSiteId !== null) {
      const hotSite = sites.find((s) => s.id === hotSiteId);
      if (hotSite) {
        const material = new THREE.MeshStandardMaterial({
          color: 0xffe44d,
          roughness: 0.42,
          metalness: 0.06,
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(this.coneGeometry, material);
        mesh.position.set(hotSite.x, hotSite.y, 0);
        this.group.add(mesh);
        this.coneMeshes.push(mesh);
      }
    }
  }

  dispose(): void {
    for (const mesh of this.coneMeshes) {
      (mesh.material as THREE.Material).dispose();
    }
    this.coneMeshes.length = 0;
    this.coneGeometry.dispose();
  }
}
