import * as THREE from 'three/webgpu';
import { LineSegments2 } from 'three/addons/lines/webgpu/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import {
  computeHalfspaceFacets,
  computeSingleTangentPatch,
  type HalfspaceFacet3D,
} from '../../core/lifting.ts';
import type { AppSnapshot } from '../../state/store.ts';

function buildFacetGeometry(facet: HalfspaceFacet3D): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  const verts = facet.vertices;
  if (verts.length < 3) {
    geom.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
    return geom;
  }

  const positions: number[] = [];
  const v0 = verts[0]!;
  for (let i = 1; i < verts.length - 1; i++) {
    const v1 = verts[i]!;
    const v2 = verts[i + 1]!;
    positions.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
  }

  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Slightly deepens site pastel colors for rich SGI-style polyhedral facet contrast
 * (matching the olive/purple/lime/lavender facets in Teller's 1993 video).
 */
function facetColorForSite(hexColor: string, isHot: boolean): THREE.Color {
  if (isHot) {
    return new THREE.Color(0xd8eb42);
  }
  const color = new THREE.Color(hexColor);
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl);
  color.setHSL(hsl.h, Math.min(0.85, Math.max(0.28, hsl.s * 1.15)), Math.min(0.68, hsl.l * 0.85));
  return color;
}

export class HalfspacesLayer {
  readonly group = new THREE.Group();
  private readonly allGroup = new THREE.Group();
  private readonly siteGroup = new THREE.Group();

  private readonly creaseMaterial: THREE.Line2NodeMaterial;
  private creaseLines: LineSegments2 | null = null;
  private readonly droplineMaterial: THREE.Line2NodeMaterial;
  private dropline: LineSegments2 | null = null;
  private readonly tangencyDotGeometry: THREE.SphereGeometry;
  private readonly tangencyDotMaterial: THREE.MeshBasicMaterial;
  private readonly tangencyDot: THREE.Mesh;

  private readonly allMeshes: THREE.Mesh[] = [];
  private siteMesh: THREE.Mesh | null = null;

  constructor() {
    this.group.name = 'HalfspacesLayer';
    this.group.add(this.allGroup);
    this.group.add(this.siteGroup);

    this.creaseMaterial = new THREE.Line2NodeMaterial({
      color: 0x262928,
      linewidth: 1.5,
      worldUnits: false,
    });

    this.droplineMaterial = new THREE.Line2NodeMaterial({
      color: 0xffe44d,
      linewidth: 2.0,
      worldUnits: false,
    });

    this.tangencyDotGeometry = new THREE.SphereGeometry(0.022, 14, 10);
    this.tangencyDotMaterial = new THREE.MeshBasicMaterial({ color: 0xffe44d });
    this.tangencyDot = new THREE.Mesh(this.tangencyDotGeometry, this.tangencyDotMaterial);
    this.tangencyDot.visible = false;
    this.siteGroup.add(this.tangencyDot);
  }

  update(snapshot: AppSnapshot): void {
    const { showAllHalfspaces, showSiteHalfspace, sites, hotSiteId, bounds, paraboloid, sweepState } =
      snapshot;

    this.clearAllHalfspaces();
    this.clearSiteHalfspace();

    if (showAllHalfspaces && sites.length > 0) {
      const facets = computeHalfspaceFacets(
        sites,
        sweepState.neighborsBySiteId,
        bounds,
        paraboloid,
      );
      const creaseCoords: number[] = [];

      for (const facet of facets) {
        const geom = buildFacetGeometry(facet);
        const mat = new THREE.MeshStandardMaterial({
          color: facetColorForSite(facet.color, facet.siteId === hotSiteId),
          roughness: 0.52,
          metalness: 0.05,
          flatShading: true,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geom, mat);
        this.allGroup.add(mesh);
        this.allMeshes.push(mesh);

        const verts = facet.vertices;
        for (let i = 0; i < verts.length; i++) {
          const a = verts[i]!;
          const b = verts[(i + 1) % verts.length]!;
          creaseCoords.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
      }

      if (creaseCoords.length > 0) {
        const creaseGeom = new LineSegmentsGeometry();
        creaseGeom.setPositions(creaseCoords);
        this.creaseLines = new LineSegments2(creaseGeom, this.creaseMaterial);
        this.allGroup.add(this.creaseLines);
      }
    }

    if (showSiteHalfspace && hotSiteId !== null) {
      const hotSite = sites.find((s) => s.id === hotSiteId);
      if (hotSite) {
        const patch = computeSingleTangentPatch(hotSite, bounds, paraboloid);
        if (patch) {
          const geom = buildFacetGeometry(patch);
          const mat = new THREE.MeshStandardMaterial({
            color: 0xd0e83a, // Bright yellow-lime tangent plane (matching frame_06-00)
            roughness: 0.45,
            metalness: 0.04,
            flatShading: true,
            transparent: true,
            opacity: 0.88,
            side: THREE.DoubleSide,
          });
          this.siteMesh = new THREE.Mesh(geom, mat);
          this.siteGroup.add(this.siteMesh);

          // Vertical dropline from site on z=0 up to tangency point on the paraboloid
          const dropGeom = new LineSegmentsGeometry();
          dropGeom.setPositions([
            hotSite.x,
            hotSite.y,
            0,
            patch.tangencyPoint.x,
            patch.tangencyPoint.y,
            patch.tangencyPoint.z,
          ]);
          this.dropline = new LineSegments2(dropGeom, this.droplineMaterial);
          this.siteGroup.add(this.dropline);

          this.tangencyDot.position.set(
            patch.tangencyPoint.x,
            patch.tangencyPoint.y,
            patch.tangencyPoint.z,
          );
          this.tangencyDot.visible = true;
        }
      }
    }
  }

  private clearAllHalfspaces(): void {
    for (const mesh of this.allMeshes) {
      this.allGroup.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.allMeshes.length = 0;

    if (this.creaseLines) {
      this.allGroup.remove(this.creaseLines);
      this.creaseLines.geometry.dispose();
      this.creaseLines = null;
    }
  }

  private clearSiteHalfspace(): void {
    if (this.siteMesh) {
      this.siteGroup.remove(this.siteMesh);
      this.siteMesh.geometry.dispose();
      (this.siteMesh.material as THREE.Material).dispose();
      this.siteMesh = null;
    }
    if (this.dropline) {
      this.siteGroup.remove(this.dropline);
      this.dropline.geometry.dispose();
      this.dropline = null;
    }
    this.tangencyDot.visible = false;
  }

  dispose(): void {
    this.clearAllHalfspaces();
    this.clearSiteHalfspace();
    this.creaseMaterial.dispose();
    this.droplineMaterial.dispose();
    this.tangencyDotGeometry.dispose();
    this.tangencyDotMaterial.dispose();
  }
}
