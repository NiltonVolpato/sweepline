import * as THREE from 'three/webgpu';
import type { Site } from '../../core/types.ts';
import type { AppSnapshot } from '../../state/store.ts';

const HOT_SITE_COLOR = 0xffe44d; // Yellow
const NEIGHBOR_SITE_COLOR = 0x8cd6ff; // Light blue
const OTHER_SITE_COLOR = 0x264886; // Dark blue
const SITE_RADIUS = 0.024;

export class SitesLayer {
  readonly group = new THREE.Group();
  private readonly sphereGeometry: THREE.SphereGeometry;
  private readonly rimGeometry: THREE.RingGeometry;
  private readonly rimMaterial: THREE.MeshBasicMaterial;
  private readonly hotRingGeometry: THREE.RingGeometry;
  private readonly hotRingMaterial: THREE.MeshBasicMaterial;
  private readonly hotRingMesh: THREE.Mesh;
  private readonly siteMeshes = new Map<number, { mesh: THREE.Mesh; rim: THREE.Mesh; material: THREE.MeshStandardMaterial }>();

  constructor() {
    this.group.name = 'SitesLayer';
    this.sphereGeometry = new THREE.SphereGeometry(SITE_RADIUS, 16, 12);
    this.rimGeometry = new THREE.RingGeometry(SITE_RADIUS * 0.95, SITE_RADIUS * 1.25, 20);
    this.rimMaterial = new THREE.MeshBasicMaterial({
      color: 0x1b2022,
      side: THREE.DoubleSide,
    });
    this.hotRingGeometry = new THREE.RingGeometry(SITE_RADIUS * 1.45, SITE_RADIUS * 1.9, 24);
    this.hotRingMaterial = new THREE.MeshBasicMaterial({
      color: 0xffe44d,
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

    // Remove deleted sites
    for (const [id, entry] of this.siteMeshes) {
      if (!activeIds.has(id)) {
        this.group.remove(entry.mesh);
        this.group.remove(entry.rim);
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
          roughness: 0.42,
          metalness: 0.08,
        });
        const mesh = new THREE.Mesh(this.sphereGeometry, material);
        const rim = new THREE.Mesh(this.rimGeometry, this.rimMaterial);
        this.group.add(mesh);
        this.group.add(rim);
        entry = { mesh, rim, material };
        this.siteMeshes.set(site.id, entry);
      }

      const isHot = site.id === hotSiteId;
      if (isHot) {
        hotSite = site;
        entry.material.color.setHex(HOT_SITE_COLOR);
        entry.mesh.scale.setScalar(1.25);
        entry.rim.scale.setScalar(1.25);
      } else if (hotSiteId !== null) {
        if (neighbors?.has(site.id)) {
          entry.material.color.setHex(NEIGHBOR_SITE_COLOR);
        } else {
          entry.material.color.setHex(OTHER_SITE_COLOR);
        }
        entry.mesh.scale.setScalar(1.0);
        entry.rim.scale.setScalar(1.0);
      } else {
        entry.material.color.set(site.color);
        entry.mesh.scale.setScalar(1.0);
        entry.rim.scale.setScalar(1.0);
      }

      entry.mesh.position.set(site.x, site.y, 0.012);
      entry.rim.position.set(site.x, site.y, 0.007);
    }

    if (hotSite) {
      this.hotRingMesh.position.set(hotSite.x, hotSite.y, 0.0075);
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
    this.sphereGeometry.dispose();
    this.rimGeometry.dispose();
    this.rimMaterial.dispose();
    this.hotRingGeometry.dispose();
    this.hotRingMaterial.dispose();
  }
}
