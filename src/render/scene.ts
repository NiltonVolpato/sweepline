import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Point2D, Site } from '../core/types.ts';
import type { AppSnapshot, ViewMode } from '../state/store.ts';
import { FrameLayer } from './layers/frameLayer.ts';
import { SitesLayer } from './layers/sitesLayer.ts';
import { SweepLayer } from './layers/sweepLayer.ts';
import { VoronoiLayer } from './layers/voronoiLayer.ts';

export type RendererBackendKind = 'WebGPU' | 'WebGL2';

const DEFAULT_3D_POSITION = new THREE.Vector3(0, -1.55, 2.55);
const FLAT_POSITION = new THREE.Vector3(0, -0.0005, 3.15);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);
const XY_PLANE = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

interface CameraTransition {
  readonly startPos: THREE.Vector3;
  readonly endPos: THREE.Vector3;
  readonly startTarget: THREE.Vector3;
  readonly endTarget: THREE.Vector3;
  elapsed: number;
  readonly duration: number;
}

export class ViewportScene {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: THREE.WebGPURenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;

  private readonly frameLayer = new FrameLayer();
  private readonly voronoiLayer = new VoronoiLayer();
  private readonly sweepLayer = new SweepLayer();
  private readonly sitesLayer = new SitesLayer();

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly projVec = new THREE.Vector3();
  private readonly resizeObserver: ResizeObserver;
  private transition: CameraTransition | null = null;
  private isOrbitInteracting = false;
  private backendKind: RendererBackendKind = 'WebGPU';

  constructor(private readonly container: HTMLElement) {
    this.renderer = new THREE.WebGPURenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'viewport-canvas';
    this.canvas.setAttribute('aria-label', "Interactive 3D Fortune's sweepline Voronoi canvas");
    this.container.appendChild(this.canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x828884); // Classic SGI mid-gray backdrop

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 80);
    this.camera.up.set(0, 0, 1);
    this.camera.position.copy(DEFAULT_3D_POSITION);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.target.copy(DEFAULT_TARGET);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.minDistance = 0.7;
    this.controls.maxDistance = 12;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    this.controls.addEventListener('start', () => {
      this.isOrbitInteracting = true;
      this.transition = null;
    });
    this.controls.addEventListener('end', () => {
      this.isOrbitInteracting = false;
    });
    this.controls.update();

    // Lighting for 3D sites and future paraboloid/halfspaces
    const hemi = new THREE.HemisphereLight(0xf6f8f5, 0x454a48, 1.35);
    hemi.position.set(0, 0, 6);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.1);
    keyLight.position.set(2.5, -2.5, 5.0);
    this.scene.add(keyLight);

    // Mount geometry layers
    this.scene.add(this.frameLayer.group);
    this.scene.add(this.voronoiLayer.group);
    this.scene.add(this.sweepLayer.group);
    this.scene.add(this.sitesLayer.group);

    this.renderer.setSize(width, height, false);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
  }

  async init(): Promise<RendererBackendKind> {
    await this.renderer.init();
    const backend = this.renderer.backend as { isWebGPUBackend?: boolean };
    this.backendKind = backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2';
    this.handleResize();
    return this.backendKind;
  }

  getBackendKind(): RendererBackendKind {
    return this.backendKind;
  }

  syncSnapshot(snapshot: AppSnapshot): void {
    this.frameLayer.update(snapshot.bounds);
    this.voronoiLayer.update(snapshot);
    this.sweepLayer.update(snapshot);
    this.sitesLayer.update(snapshot);
  }

  setViewMode(mode: ViewMode): void {
    const endPos = mode === 'flat' ? FLAT_POSITION.clone() : DEFAULT_3D_POSITION.clone();
    this.animateCameraTo(endPos, DEFAULT_TARGET.clone());
  }

  resetView(): void {
    this.animateCameraTo(DEFAULT_3D_POSITION.clone(), DEFAULT_TARGET.clone());
  }

  setControlsEnabled(enabled: boolean): void {
    this.controls.enabled = enabled;
  }

  stepFrame(dtSeconds: number, spinEnabled: boolean): void {
    if (this.transition) {
      this.transition.elapsed += dtSeconds;
      const rawT =
        this.transition.duration <= 0
          ? 1
          : Math.min(1, this.transition.elapsed / this.transition.duration);
      const eased = 1 - (1 - rawT) * (1 - rawT) * (1 - rawT);
      this.camera.position.lerpVectors(this.transition.startPos, this.transition.endPos, eased);
      this.controls.target.lerpVectors(
        this.transition.startTarget,
        this.transition.endTarget,
        eased,
      );
      if (rawT >= 1) {
        this.transition = null;
      }
    } else if (spinEnabled && !this.isOrbitInteracting) {
      const offset = this.camera.position.clone().sub(this.controls.target);
      offset.applyAxisAngle(new THREE.Vector3(0, 0, 1), dtSeconds * 0.35);
      this.camera.position.copy(this.controls.target).add(offset);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Intersects a pointer screen coordinate with the z = 0 plane.
   */
  screenToPlaneXY(clientX: number, clientY: number): Point2D | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hit = new THREE.Vector3();
    const ok = this.raycaster.ray.intersectPlane(XY_PLANE, hit);
    return ok ? { x: hit.x, y: hit.y } : null;
  }

  /**
   * Projects a 3D point on z = 0 to viewport-local CSS pixel coordinates.
   */
  projectToScreen(point: Point2D, z = 0.02): { x: number; y: number; visible: boolean } {
    const rect = this.canvas.getBoundingClientRect();
    this.projVec.set(point.x, point.y, z).project(this.camera);
    const visible = this.projVec.z >= -1 && this.projVec.z <= 1;
    return {
      x: (this.projVec.x * 0.5 + 0.5) * rect.width,
      y: (-this.projVec.y * 0.5 + 0.5) * rect.height,
      visible,
    };
  }

  /**
   * Screen-space proximity hit-test for sites (robust across all zoom levels and 3D tilt).
   */
  pickSiteAt(clientX: number, clientY: number, sites: readonly Site[], radiusPx = 16): Site | null {
    const rect = this.canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const pointerY = clientY - rect.top;

    let bestSite: Site | null = null;
    let bestDistSq = radiusPx * radiusPx;

    for (const site of sites) {
      const projected = this.projectToScreen(site, 0.012);
      if (!projected.visible) continue;
      const dx = projected.x - localX;
      const dy = projected.y - pointerY;
      const distSq = dx * dx + dy * dy;
      if (distSq <= bestDistSq) {
        bestDistSq = distSq;
        bestSite = site;
      }
    }

    return bestSite;
  }

  private animateCameraTo(endPos: THREE.Vector3, endTarget: THREE.Vector3): void {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      this.camera.position.copy(endPos);
      this.controls.target.copy(endTarget);
      this.transition = null;
      this.controls.update();
      return;
    }
    this.transition = {
      startPos: this.camera.position.clone(),
      endPos,
      startTarget: this.controls.target.clone(),
      endTarget,
      elapsed: 0,
      duration: 0.28,
    };
  }

  private handleResize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.frameLayer.dispose();
    this.voronoiLayer.dispose();
    this.sweepLayer.dispose();
    this.sitesLayer.dispose();
    this.renderer.dispose();
  }
}
