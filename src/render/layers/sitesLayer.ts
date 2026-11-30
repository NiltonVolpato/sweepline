import * as THREE from 'three/webgpu';
import type { Site } from '../../core/types.ts';
import type { AppSnapshot } from '../../state/store.ts';

const HOT_SITE_COLOR = 0xffe44d; // Yellow
const NEIGHBOR_SITE_COLOR = 0x8cd6ff; // Light blue
const OTHER_SITE_COLOR = 0x264886; // Dark blue
const SITE_RADIUS = 0.025;
const BIPYRAMID_Z_SCALE = 2.6;

export class SitesLayer {
  readonly group = new THREE.Group();
  private readonly bipyramidGeometry: THREE.OctahedronGeometry;
  private readonly edgeGeometry: THREE.EdgesGeometry;
  private readonly edgeMaterial: THREE.LineBasicMaterial;
  private readonly hotRingGeometry: THREE.RingGeometry;
  private readonly hotRingMaterial: THREE.MeshBasicMaterial;
  private readonly hotRingMesh: THREE.Mesh;
  private readonly siteMeshes = new Map<
    number,
    { mesh: THREE.Mesh; outline: THREE.LineSegments; material: THREE.MeshStandardMaterial }
  >();

  constructor() {
    this.group.name = 'SitesLayer';

    // Symmetric vertical 8-facet octahedral bipyramid centered on z = 0 (visible from above, side, and below)
    this.bipyramidGeometry = new THREE.OctahedronGeometry(SITE_RADIUS, 0);
    this.bipyramidGeometry.scale(1, 1, BIPYRAMID_Z_SCALE);
    this.bipyramidGeometry.computeVertexNormals();

    this.edgeGeometry = new THREE.EdgesGeometry(this.bipyramidGeometry);
    this.edgeMaterial = new THREE.LineBasicMaterial({
      color: 0x1b2024,
      transparent: true,
      opacity: 0.65,
    });

    this.hotRingGeometry = new THREE.RingGeometry(SITE_RADIUS * 1.45, SITE_RADIUS * 1.9, 24);
    this.hotRingMaterial = new THREE.MeshBasicMaterial({
      color: HOT_SITE_COLOR,
      side: THREE.DoubleSide,
    });
    this.hotRingMesh = new THREE.Mesh(this.hotRingGeometry, this.hotRingMaterial);
    this.hotRingMesh.visible = false;
    this.group.add(this.hotRingMesh);
  }

  update(snapshot: AppSnapshot): void {
    const { sites, hotSiteId, sweepState } = snapshot;
    const neighbors = hotSiteId !== null ? sweepState.neighborsBySiteId.get(hotSiteId) : undefined;
    const activeIds = new Set<number>(sites.map((s) => s.id));

    for (const [id, entry] of this.siteMeshes) {
      if (!activeIds.has(id)) {
        this.group.remove(entry.mesh);
        this.group.remove(entry.outline);
        entry.material.dispose();
        this.siteMeshes.delete(id);
      }
    }

    let hotSite: Site | null = null;

    for (const site of sites) {
      let entry = this.siteMeshes.get(site.id);
      if (!entry) {
        const material = new THREE.MeshStandardMaterial({
          color: site.color,
          roughness: 0.36,
          metalness: 0.08,
          flatShading: true,
        });
        const mesh = new THREE.Mesh(this.bipyramidGeometry, material);
        const outline = new THREE.LineSegments(this.edgeGeometry, this.edgeMaterial);
        this.group.add(mesh);
        this.group.add(outline);
        entry = { mesh, outline, material };
        this.siteMeshes.set(site.id, entry);
      }

      const isHot = site.id === hotSiteId;
      if (isHot) {
        hotSite = site;
        entry.material.color.setHex(HOT_SITE_COLOR);
        entry.mesh.scale.setScalar(1.22);
        entry.outline.scale.setScalar(1.22);
      } else if (hotSiteId !== null) {
        if (neighbors?.has(site.id)) {
          entry.material.color.setHex(NEIGHBOR_SITE_COLOR);
        } else {
          entry.material.color.setHex(OTHER_SITE_COLOR);
        }
        entry.mesh.scale.setScalar(1.0);
        entry.outline.scale.setScalar(1.0);
      } else {
        entry.material.color.set(site.color);
        entry.mesh.scale.setScalar(1.0);
        entry.outline.scale.setScalar(1.0);
      }

      entry.mesh.position.set(site.x, site.y, 0);
      entry.outline.position.set(site.x, site.y, 0);
    }

    if (hotSite) {
      this.hotRingMesh.position.set(hotSite.x, hotSite.y, 0.001);
      this.hotRingMesh.visible = true;
    } else {
      this.hotRingMesh.visible = false;
    }
  }

  dispose(): void {
    for (const entry of this.siteMeshes.values()) {
      entry.material.dispose();
    }
    this.siteMeshes.clear();
    this.bipyramidGeometry.dispose();
    this.edgeGeometry.dispose();
    this.edgeMaterial.dispose();
    this.hotRingGeometry.dispose();
    this.hotRingMaterial.dispose();
  }
}
