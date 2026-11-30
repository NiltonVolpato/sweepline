import { computeFortuneSweep } from '../core/fortune.ts';
import { DEFAULT_PARABOLOID_PARAMS, type ParaboloidParams } from '../core/lifting.ts';
import { DEFAULT_BOUNDS, colorForSiteIndex, createDefaultSites } from '../core/presets.ts';
import type { Bounds2D, Point2D, Site, SweepState } from '../core/types.ts';

export type ViewMode = '3d' | 'flat';

export interface AppSnapshot {
  readonly sites: readonly Site[];
  readonly bounds: Bounds2D;
  readonly sweepY: number;
  readonly isPlaying: boolean;
  readonly sweepSpeed: number;
  readonly hotSiteId: number | null;
  readonly showVoronoi: boolean;
  readonly showDelaunay: boolean;
  readonly showHull: boolean;
  readonly showSiteCircumcircles: boolean;
  readonly showAllCircumcircles: boolean;
  readonly showParaboloid: boolean;
  readonly showSiteHalfspace: boolean;
  readonly showAllHalfspaces: boolean;
  readonly showSiteCone: boolean;
  readonly showAllCones: boolean;
  readonly starMapEnabled: boolean;
  readonly starMapT: number;
  readonly paraboloid: ParaboloidParams;
  readonly showSiteLabels: boolean;
  readonly spinEnabled: boolean;
  readonly showHelp: boolean;
  readonly viewMode: ViewMode;
  readonly hasSweepStarted: boolean;
  readonly sweepState: SweepState;
}

type Listener = (snapshot: AppSnapshot) => void;

const BOUND_INSET = 0.02;

function clampToBounds(value: number, min: number, max: number): number {
  return Math.max(min + BOUND_INSET, Math.min(max - BOUND_INSET, value));
}

export class AppStore {
  private sites: Site[];
  private nextSiteId: number;
  private bounds: Bounds2D;
  private sweepY: number;
  private isPlaying = false;
  private sweepSpeed = 0.36;
  private hotSiteId: number | null = null;
  private showVoronoi = true;
  private showDelaunay = false;
  private showHull = false;
  private showSiteCircumcircles = false;
  private showAllCircumcircles = false;
  private showParaboloid = false;
  private showSiteHalfspace = false;
  private showAllHalfspaces = false;
  private showSiteCone = false;
  private showAllCones = false;
  private starMapEnabled = false;
  private starMapT = 0;
  private paraboloid: ParaboloidParams = {
    ...DEFAULT_PARABOLOID_PARAMS,
    origin: { ...DEFAULT_PARABOLOID_PARAMS.origin },
  };
  private showSiteLabels = false;
  private spinEnabled = false;
  private showHelp = false;
  private viewMode: ViewMode = '3d';
  private hasSweepStarted = false;
  private sweepState: SweepState;
  private snapshot: AppSnapshot;
  private readonly listeners = new Set<Listener>();

  constructor() {
    this.bounds = { ...DEFAULT_BOUNDS };
    this.sites = createDefaultSites();
    this.nextSiteId = this.sites.length + 1;
    this.sweepY = this.bounds.minY;
    this.sweepState = computeFortuneSweep(this.sites, this.bounds, this.sweepY);
    this.snapshot = this.buildSnapshot();
  }

  getSnapshot(): AppSnapshot {
    return this.snapshot;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  addSite(x: number, y: number): number {
    const id = this.nextSiteId++;
    const clampedX = clampToBounds(x, this.bounds.minX, this.bounds.maxX);
    const clampedY = clampToBounds(y, this.bounds.minY, this.bounds.maxY);
    const newSite: Site = {
      id,
      x: clampedX,
      y: clampedY,
      color: colorForSiteIndex(id - 1),
    };
    this.sites = [...this.sites, newSite];
    this.recompute(true);
    return id;
  }

  moveSite(id: number, x: number, y: number): void {
    const clampedX = clampToBounds(x, this.bounds.minX, this.bounds.maxX);
    const clampedY = clampToBounds(y, this.bounds.minY, this.bounds.maxY);
    let changed = false;
    this.sites = this.sites.map((site) => {
      if (site.id !== id) return site;
      if (site.x === clampedX && site.y === clampedY) return site;
      changed = true;
      return { ...site, x: clampedX, y: clampedY };
    });
    if (changed) {
      this.recompute(true);
    }
  }

  removeSite(id: number): void {
    const next = this.sites.filter((site) => site.id !== id);
    if (next.length === this.sites.length) return;
    this.sites = next;
    if (this.hotSiteId === id) {
      this.hotSiteId = null;
    }
    this.recompute(true);
  }

  clearSites(): void {
    this.sites = [];
    this.hotSiteId = null;
    this.isPlaying = false;
    this.hasSweepStarted = false;
    this.sweepY = this.bounds.minY;
    this.recompute(false);
  }

  resetSites(): void {
    this.bounds = { ...DEFAULT_BOUNDS };
    this.sites = createDefaultSites();
    this.nextSiteId = this.sites.length + 1;
    this.hotSiteId = null;
    this.isPlaying = false;
    this.hasSweepStarted = false;
    this.sweepY = this.bounds.minY;
    this.recompute(false);
  }

  setHotSite(id: number | null): void {
    if (this.hotSiteId === id) return;
    this.hotSiteId = id;
    this.emit();
  }

  togglePlay(): void {
    if (this.sites.length === 0) return;
    if (this.isPlaying) {
      this.isPlaying = false;
      this.emit();
      return;
    }
    if (this.sweepState.isComplete || this.sweepY >= this.sweepState.maxSweepY - 1e-6) {
      this.sweepY = this.bounds.minY;
      this.hasSweepStarted = true;
      this.isPlaying = true;
      this.recompute(false);
      return;
    }
    this.hasSweepStarted = true;
    this.isPlaying = true;
    this.emit();
  }

  restartSweep(): void {
    this.sweepY = this.bounds.minY;
    this.hasSweepStarted = true;
    this.isPlaying = this.sites.length > 0;
    this.recompute(false);
  }

  resetSweepToStart(): void {
    this.sweepY = this.bounds.minY;
    this.isPlaying = false;
    this.hasSweepStarted = false;
    this.recompute(false);
  }

  completeSweep(): void {
    this.isPlaying = false;
    this.hasSweepStarted = true;
    this.sweepY = Infinity;
    this.recompute(false);
  }

  setSweepY(y: number): void {
    this.isPlaying = false;
    const clamped = Math.max(this.sweepState.minSweepY, Math.min(this.sweepState.maxSweepY, y));
    this.sweepY = clamped;
    this.hasSweepStarted = clamped > this.bounds.minY + 1e-6;
    this.recompute(false);
  }

  stepNextEvent(): void {
    this.isPlaying = false;
    const nextEvent = this.sweepState.eventYs.find((ey) => ey > this.sweepY + 1e-4);
    if (nextEvent !== undefined) {
      this.sweepY = Math.min(nextEvent + 1e-4, this.sweepState.maxSweepY);
      this.hasSweepStarted = true;
    } else {
      this.sweepY = this.sweepState.maxSweepY;
      this.hasSweepStarted = true;
    }
    this.recompute(false);
  }

  stepPrevEvent(): void {
    this.isPlaying = false;
    let prevEvent: number | undefined;
    for (const ey of this.sweepState.eventYs) {
      if (ey < this.sweepY - 1e-3) {
        prevEvent = ey;
      } else {
        break;
      }
    }
    if (prevEvent !== undefined) {
      this.sweepY = prevEvent + 1e-4;
      this.hasSweepStarted = true;
    } else {
      this.sweepY = this.bounds.minY;
      this.hasSweepStarted = false;
    }
    this.recompute(false);
  }

  advanceSweep(dtSeconds: number, reducedMotion = false): void {
    let emitted = false;

    // Smoothly animate *-map morph parameter t toward 0 or 1
    const targetStarT = this.starMapEnabled ? 1 : 0;
    if (Math.abs(this.starMapT - targetStarT) > 1e-4) {
      if (reducedMotion) {
        this.starMapT = targetStarT;
      } else {
        const rate = 1 / 0.55;
        const delta = targetStarT > this.starMapT ? rate * dtSeconds : -rate * dtSeconds;
        this.starMapT =
          targetStarT > this.starMapT
            ? Math.min(1, this.starMapT + delta)
            : Math.max(0, this.starMapT + delta);
      }
      emitted = true;
    }

    if (this.isPlaying) {
      const nextY = this.sweepY + this.sweepSpeed * dtSeconds;
      if (nextY >= this.sweepState.maxSweepY) {
        this.sweepY = this.sweepState.maxSweepY;
        this.isPlaying = false;
      } else {
        this.sweepY = nextY;
      }
      this.recompute(false);
      return;
    }

    if (emitted) {
      this.emit();
    }
  }

  setSweepSpeed(speed: number): void {
    const clamped = Math.max(0.08, Math.min(2.0, speed));
    if (this.sweepSpeed === clamped) return;
    this.sweepSpeed = clamped;
    this.emit();
  }

  setShowVoronoi(visible: boolean): void {
    if (this.showVoronoi === visible) return;
    this.showVoronoi = visible;
    this.emit();
  }

  setShowDelaunay(visible: boolean): void {
    if (this.showDelaunay === visible) return;
    this.showDelaunay = visible;
    this.emit();
  }

  setShowHull(visible: boolean): void {
    if (this.showHull === visible) return;
    this.showHull = visible;
    this.emit();
  }

  setShowSiteCircumcircles(visible: boolean): void {
    if (this.showSiteCircumcircles === visible) return;
    this.showSiteCircumcircles = visible;
    this.emit();
  }

  setShowAllCircumcircles(visible: boolean): void {
    if (this.showAllCircumcircles === visible) return;
    this.showAllCircumcircles = visible;
    this.emit();
  }

  setShowParaboloid(visible: boolean): void {
    if (this.showParaboloid === visible) return;
    this.showParaboloid = visible;
    this.emit();
  }

  setShowSiteHalfspace(visible: boolean): void {
    if (this.showSiteHalfspace === visible) return;
    this.showSiteHalfspace = visible;
    this.emit();
  }

  setShowAllHalfspaces(visible: boolean): void {
    if (this.showAllHalfspaces === visible) return;
    this.showAllHalfspaces = visible;
    this.emit();
  }

  setShowSiteCone(visible: boolean): void {
    if (this.showSiteCone === visible) return;
    this.showSiteCone = visible;
    this.emit();
  }

  setShowAllCones(visible: boolean): void {
    if (this.showAllCones === visible) return;
    this.showAllCones = visible;
    this.emit();
  }

  setStarMapEnabled(enabled: boolean): void {
    if (this.starMapEnabled === enabled) return;
    this.starMapEnabled = enabled;
    this.emit();
  }

  setParaboloidOrigin(origin: Point2D): void {
    const clampedX = Math.max(-2.5, Math.min(2.5, origin.x));
    const clampedY = Math.max(-2.5, Math.min(2.5, origin.y));
    if (
      Math.abs(this.paraboloid.origin.x - clampedX) < 1e-6 &&
      Math.abs(this.paraboloid.origin.y - clampedY) < 1e-6
    ) {
      return;
    }
    this.paraboloid = {
      ...this.paraboloid,
      origin: { x: clampedX, y: clampedY },
    };
    this.emit();
  }

  setParaboloidZScale(zScale: number): void {
    const clamped = Math.max(0.25, Math.min(3.5, zScale));
    if (Math.abs(this.paraboloid.zScale - clamped) < 1e-6) return;
    this.paraboloid = { ...this.paraboloid, zScale: clamped };
    this.emit();
  }

  resetParaboloid(): void {
    this.paraboloid = {
      ...DEFAULT_PARABOLOID_PARAMS,
      origin: { ...DEFAULT_PARABOLOID_PARAMS.origin },
    };
    this.emit();
  }

  /**
   * Symmetrically scales the bounding frame around (0, 0) while ensuring all
   * existing sites remain cleanly contained inside the frame.
   */
  scaleBoundsSymmetric(halfX: number, halfY: number): void {
    let minHalfX = 0.35;
    let minHalfY = 0.35;
    const sitePadding = 0.04;
    for (const site of this.sites) {
      minHalfX = Math.max(minHalfX, Math.abs(site.x) + sitePadding);
      minHalfY = Math.max(minHalfY, Math.abs(site.y) + sitePadding);
    }

    const clampedHalfX = Math.max(minHalfX, Math.min(3.0, halfX));
    const clampedHalfY = Math.max(minHalfY, Math.min(3.0, halfY));

    if (
      Math.abs(this.bounds.maxX - clampedHalfX) < 1e-6 &&
      Math.abs(this.bounds.maxY - clampedHalfY) < 1e-6
    ) {
      return;
    }

    this.bounds = {
      minX: -clampedHalfX,
      maxX: clampedHalfX,
      minY: -clampedHalfY,
      maxY: clampedHalfY,
    };

    if (!this.hasSweepStarted && !this.isPlaying) {
      this.sweepY = this.bounds.minY;
    }
    this.recompute(true);
  }

  resetBounds(): void {
    this.bounds = { ...DEFAULT_BOUNDS };
    if (!this.hasSweepStarted && !this.isPlaying) {
      this.sweepY = this.bounds.minY;
    }
    this.recompute(true);
  }

  setShowSiteLabels(visible: boolean): void {
    if (this.showSiteLabels === visible) return;
    this.showSiteLabels = visible;
    this.emit();
  }

  setSpinEnabled(enabled: boolean): void {
    if (this.spinEnabled === enabled) return;
    this.spinEnabled = enabled;
    this.emit();
  }

  setShowHelp(visible: boolean): void {
    if (this.showHelp === visible) return;
    this.showHelp = visible;
    this.emit();
  }

  setViewMode(mode: ViewMode): void {
    if (this.viewMode === mode) return;
    this.viewMode = mode;
    this.emit();
  }

  private recompute(preserveCompletion: boolean): void {
    const wasComplete = preserveCompletion && this.sweepState.isComplete;
    const targetY = wasComplete ? Infinity : this.sweepY;
    this.sweepState = computeFortuneSweep(this.sites, this.bounds, targetY);
    this.sweepY = this.sweepState.sweepY;
    this.emit();
  }

  private buildSnapshot(): AppSnapshot {
    return {
      sites: this.sites,
      bounds: this.bounds,
      sweepY: this.sweepY,
      isPlaying: this.isPlaying,
      sweepSpeed: this.sweepSpeed,
      hotSiteId: this.hotSiteId,
      showVoronoi: this.showVoronoi,
      showDelaunay: this.showDelaunay,
      showHull: this.showHull,
      showSiteCircumcircles: this.showSiteCircumcircles,
      showAllCircumcircles: this.showAllCircumcircles,
      showParaboloid: this.showParaboloid,
      showSiteHalfspace: this.showSiteHalfspace,
      showAllHalfspaces: this.showAllHalfspaces,
      showSiteCone: this.showSiteCone,
      showAllCones: this.showAllCones,
      starMapEnabled: this.starMapEnabled,
      starMapT: this.starMapT,
      paraboloid: this.paraboloid,
      showSiteLabels: this.showSiteLabels,
      spinEnabled: this.spinEnabled,
      showHelp: this.showHelp,
      viewMode: this.viewMode,
      hasSweepStarted: this.hasSweepStarted,
      sweepState: this.sweepState,
    };
  }

  private emit(): void {
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }
}
