import type { FrameEdgeHit, ViewportScene } from '../render/scene.ts';
import type { AppStore } from '../state/store.ts';

const DRAG_THRESHOLD_PX = 4;

function isMacPlatform(): boolean {
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
}

function isAddModifier(event: { readonly metaKey: boolean; readonly ctrlKey: boolean }): boolean {
  return isMacPlatform() ? event.metaKey : event.ctrlKey;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export class CanvasInteractionController {
  private draggingSiteId: number | null = null;
  private draggingParaboloidAxis = false;
  private scalingFrame: FrameEdgeHit | null = null;
  private scalingParaboloidZ: { startY: number; startScale: number } | null = null;
  private pointerDownPos: { x: number; y: number } | null = null;
  private pointerDownWasBackground = false;
  private pointerMoved = false;

  constructor(
    private readonly scene: ViewportScene,
    private readonly store: AppStore,
  ) {
    const canvas = this.scene.canvas;
    canvas.addEventListener('pointerdown', this.onPointerDown, true);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  private onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private onPointerDown = (event: PointerEvent): void => {
    const snapshot = this.store.getSnapshot();
    const hitSite = this.scene.pickSiteAt(event.clientX, event.clientY, snapshot.sites);

    // Shift+Click or Middle-Click on a site removes it
    if (hitSite && ((event.button === 0 && event.shiftKey) || event.button === 1)) {
      event.preventDefault();
      event.stopPropagation();
      this.store.removeSite(hitSite.id);
      return;
    }

    // Cmd+Click (macOS) / Ctrl+Click (Win/Linux) on ground plane adds a new site
    if (event.button === 0 && isAddModifier(event) && !event.shiftKey) {
      const planePoint = this.scene.screenToPlaneXY(event.clientX, event.clientY);
      if (planePoint) {
        event.preventDefault();
        event.stopPropagation();
        this.store.addSite(planePoint.x, planePoint.y);
      }
      return;
    }

    // Left-click on a site selects it as hot site and begins dragging on z = 0
    if (event.button === 0 && hitSite) {
      event.preventDefault();
      event.stopPropagation();
      this.store.setHotSite(hitSite.id);
      this.draggingSiteId = hitSite.id;
      this.scene.setControlsEnabled(false);
      this.scene.canvas.classList.add('is-dragging');
      this.scene.canvas.setPointerCapture(event.pointerId);
      return;
    }

    // Left-click on blue paraboloid axis crosshair drags (x0, y0) in xy
    const liftingActive =
      snapshot.showParaboloid || snapshot.showSiteHalfspace || snapshot.showAllHalfspaces;
    if (
      event.button === 0 &&
      !hitSite &&
      liftingActive &&
      !event.shiftKey &&
      !isAddModifier(event) &&
      this.scene.pickParaboloidAxisAt(event.clientX, event.clientY, snapshot.paraboloid.origin)
    ) {
      event.preventDefault();
      event.stopPropagation();
      this.draggingParaboloidAxis = true;
      this.scene.setControlsEnabled(false);
      this.scene.setParaboloidAxisHovered(true);
      this.scene.canvas.style.cursor = 'move';
      this.scene.canvas.setPointerCapture(event.pointerId);
      return;
    }

    // Shift+Drag on orange bounding frame scales paraboloid vertical curvature (z-scale)
    if (event.button === 0 && !hitSite && event.shiftKey && !isAddModifier(event)) {
      const frameHit = this.scene.pickFrameEdgeAt(event.clientX, event.clientY, snapshot.bounds);
      if (frameHit) {
        event.preventDefault();
        event.stopPropagation();
        this.scalingParaboloidZ = {
          startY: event.clientY,
          startScale: snapshot.paraboloid.zScale,
        };
        this.scene.setControlsEnabled(false);
        this.scene.setFrameHovered(true);
        this.scene.canvas.style.cursor = 'ns-resize';
        this.scene.canvas.setPointerCapture(event.pointerId);
        return;
      }
    }

    // Left-click on orange bounding frame starts symmetric xy scaling
    if (event.button === 0 && !hitSite && !event.shiftKey && !isAddModifier(event)) {
      const frameHit = this.scene.pickFrameEdgeAt(event.clientX, event.clientY, snapshot.bounds);
      if (frameHit) {
        event.preventDefault();
        event.stopPropagation();
        this.scalingFrame = frameHit;
        this.scene.setControlsEnabled(false);
        this.scene.setFrameHovered(true);
        this.scene.canvas.style.cursor = frameHit.cursor;
        this.scene.canvas.setPointerCapture(event.pointerId);
        return;
      }
    }

    // Track left click on empty background to deselect hot site if it's a click (not orbit drag)
    if (event.button === 0 && !hitSite) {
      this.pointerDownPos = { x: event.clientX, y: event.clientY };
      this.pointerDownWasBackground = true;
      this.pointerMoved = false;
    }
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (this.draggingSiteId !== null) {
      const planePoint = this.scene.screenToPlaneXY(event.clientX, event.clientY);
      if (planePoint) {
        this.store.moveSite(this.draggingSiteId, planePoint.x, planePoint.y);
      }
      return;
    }

    if (this.draggingParaboloidAxis) {
      const planePoint = this.scene.screenToPlaneXY(event.clientX, event.clientY);
      if (planePoint) {
        this.store.setParaboloidOrigin(planePoint);
      }
      return;
    }

    if (this.scalingParaboloidZ !== null) {
      const deltaPx = this.scalingParaboloidZ.startY - event.clientY;
      const nextScale = this.scalingParaboloidZ.startScale * Math.exp(deltaPx * 0.005);
      this.store.setParaboloidZScale(nextScale);
      return;
    }

    if (this.scalingFrame !== null) {
      const planePoint = this.scene.screenToPlaneXY(event.clientX, event.clientY);
      if (planePoint) {
        const current = this.store.getSnapshot().bounds;
        const nextHalfX = this.scalingFrame.scaleX ? Math.abs(planePoint.x) : current.maxX;
        const nextHalfY = this.scalingFrame.scaleY ? Math.abs(planePoint.y) : current.maxY;
        this.store.scaleBoundsSymmetric(nextHalfX, nextHalfY);
      }
      return;
    }

    if (this.pointerDownPos && this.pointerDownWasBackground) {
      const dx = event.clientX - this.pointerDownPos.x;
      const dy = event.clientY - this.pointerDownPos.y;
      if (Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
        this.pointerMoved = true;
      }
    }

    // Update hover cursor over sites or orange bounding frame
    if (event.target === this.scene.canvas) {
      const snapshot = this.store.getSnapshot();
      const hitSite = this.scene.pickSiteAt(event.clientX, event.clientY, snapshot.sites);
      this.scene.canvas.classList.toggle('is-site-hover', hitSite !== null);
      this.scene.canvas.classList.toggle('is-add-mode', isAddModifier(event) && !hitSite);

      const liftingActive =
        snapshot.showParaboloid || snapshot.showSiteHalfspace || snapshot.showAllHalfspaces;
      if (!hitSite && !isAddModifier(event)) {
        const hitAxis =
          liftingActive &&
          this.scene.pickParaboloidAxisAt(event.clientX, event.clientY, snapshot.paraboloid.origin);
        this.scene.setParaboloidAxisHovered(hitAxis);

        if (hitAxis) {
          this.scene.setFrameHovered(false);
          this.scene.canvas.style.cursor = 'move';
        } else {
          const frameHit = this.scene.pickFrameEdgeAt(event.clientX, event.clientY, snapshot.bounds);
          this.scene.setFrameHovered(frameHit !== null);
          this.scene.canvas.style.cursor = frameHit ? frameHit.cursor : '';
        }
      } else {
        this.scene.setParaboloidAxisHovered(false);
        this.scene.setFrameHovered(false);
        this.scene.canvas.style.cursor = '';
      }
    }
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (this.draggingSiteId !== null) {
      this.draggingSiteId = null;
      this.scene.setControlsEnabled(true);
      this.scene.canvas.classList.remove('is-dragging');
      if (this.scene.canvas.hasPointerCapture(event.pointerId)) {
        this.scene.canvas.releasePointerCapture(event.pointerId);
      }
      return;
    }

    if (this.draggingParaboloidAxis) {
      this.draggingParaboloidAxis = false;
      this.scene.setControlsEnabled(true);
      this.scene.setParaboloidAxisHovered(false);
      this.scene.canvas.style.cursor = '';
      if (this.scene.canvas.hasPointerCapture(event.pointerId)) {
        this.scene.canvas.releasePointerCapture(event.pointerId);
      }
      return;
    }

    if (this.scalingParaboloidZ !== null) {
      this.scalingParaboloidZ = null;
      this.scene.setControlsEnabled(true);
      this.scene.setFrameHovered(false);
      this.scene.canvas.style.cursor = '';
      if (this.scene.canvas.hasPointerCapture(event.pointerId)) {
        this.scene.canvas.releasePointerCapture(event.pointerId);
      }
      return;
    }

    if (this.scalingFrame !== null) {
      this.scalingFrame = null;
      this.scene.setControlsEnabled(true);
      this.scene.setFrameHovered(false);
      this.scene.canvas.style.cursor = '';
      if (this.scene.canvas.hasPointerCapture(event.pointerId)) {
        this.scene.canvas.releasePointerCapture(event.pointerId);
      }
      return;
    }

    if (this.pointerDownWasBackground && !this.pointerMoved && event.button === 0) {
      this.store.setHotSite(null);
    }
    this.pointerDownPos = null;
    this.pointerDownWasBackground = false;
    this.pointerMoved = false;
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    if (isAddModifier(event)) {
      this.scene.canvas.classList.add('is-add-mode');
    }

    if (isEditableElement(event.target)) {
      return;
    }

    // Let native button activation handle Space/Enter when a button or menu item has focus
    const isButtonFocused =
      document.activeElement instanceof HTMLButtonElement &&
      (event.key === ' ' || event.key === 'Enter');
    if (isButtonFocused) {
      return;
    }

    const snapshot = this.store.getSnapshot();

    if (event.code === 'Space') {
      event.preventDefault();
      this.store.togglePlay();
      return;
    }

    if ((event.key === 'Delete' || event.key === 'Backspace') && snapshot.hotSiteId !== null) {
      event.preventDefault();
      this.store.removeSite(snapshot.hotSiteId);
      return;
    }

    if (event.key === 'Escape' && snapshot.hotSiteId !== null) {
      this.store.setHotSite(null);
      return;
    }

    if (event.key === 'r' || event.key === 'R') {
      this.store.setViewMode('3d');
      this.store.resetParaboloid();
      this.scene.resetView();
      return;
    }

    if (event.key === 'f' || event.key === 'F') {
      const nextMode = snapshot.viewMode === 'flat' ? '3d' : 'flat';
      this.store.setViewMode(nextMode);
      this.scene.setViewMode(nextMode);
      return;
    }

    if (event.key === 'h' || event.key === 'H') {
      this.store.setShowHelp(!snapshot.showHelp);
      return;
    }

    if (event.key === 'v' || event.key === 'V') {
      this.store.setShowVoronoi(!snapshot.showVoronoi);
      return;
    }

    if (event.key === 'd' || event.key === 'D') {
      this.store.setShowDelaunay(!snapshot.showDelaunay);
      return;
    }

    if (event.key === 'u' || event.key === 'U') {
      this.store.setShowHull(!snapshot.showHull);
      return;
    }

    if (event.key === 'p' || event.key === 'P') {
      this.store.setShowParaboloid(!snapshot.showParaboloid);
      return;
    }

    if (event.key === 'm' || event.key === 'M') {
      this.store.setStarMapEnabled(!snapshot.starMapEnabled);
      return;
    }

    if (event.key === ']') {
      this.store.stepNextEvent();
      return;
    }

    if (event.key === '[') {
      this.store.stepPrevEvent();
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (!isAddModifier(event)) {
      this.scene.canvas.classList.remove('is-add-mode');
    }
  };

  dispose(): void {
    const canvas = this.scene.canvas;
    canvas.removeEventListener('pointerdown', this.onPointerDown, true);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
  }
}
