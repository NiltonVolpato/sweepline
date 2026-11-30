import { serializeSites, serializeVoronoi } from '../core/export.ts';
import { computeFortuneSweep } from '../core/fortune.ts';
import type { RendererBackendKind, ViewportScene } from '../render/scene.ts';
import type { AppSnapshot, AppStore } from '../state/store.ts';

function triggerDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function isMacPlatform(): boolean {
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
}

/**
 * Installs menu and toolbar keyboard navigation fallbacks ONLY when native focusgroup
 * is unavailable (per modern-web-guidance: menu & toolbar).
 */
function installFocusgroupFallbacks(): void {
  if ('focusGroup' in HTMLElement.prototype) {
    return;
  }

  // Menu fallback
  document.querySelectorAll<HTMLElement>('[focusgroup~="menu"]').forEach((group) => {
    group.setAttribute('role', 'menu');
    group.querySelectorAll<HTMLButtonElement>('button:not([role])').forEach((item) => {
      item.setAttribute('role', 'menuitem');
    });
    group.addEventListener(
      'keydown',
      (event) => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        const items = [...group.querySelectorAll<HTMLButtonElement>('button')].filter(
          (item) => item.closest('[focusgroup]') === group && !item.disabled,
        );
        if (items.length === 0) return;
        const current = items.indexOf(document.activeElement as HTMLButtonElement);
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? items.length - 1
              : current < 0
                ? 0
                : (current + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
        event.preventDefault();
        event.stopImmediatePropagation();
        items[next]!.focus({ preventScroll: true });
      },
      true,
    );
  });

  // Toolbar roving-tabindex fallback
  document.querySelectorAll<HTMLElement>('[role="toolbar"][focusgroup~="toolbar"]').forEach((bar) => {
    const items = [
      ...bar.querySelectorAll<HTMLElement>('button, input[type="range"]'),
    ];
    if (items.length === 0) return;

    items.forEach((el, idx) => {
      el.tabIndex = idx === 0 ? 0 : -1;
    });

    bar.addEventListener('focusin', (event) => {
      const target = event.target as HTMLElement;
      if (items.includes(target)) {
        items.forEach((el) => {
          el.tabIndex = el === target ? 0 : -1;
        });
      }
    });

    bar.addEventListener('keydown', (event) => {
      // Allow range input to consume ArrowLeft/ArrowRight natively
      if (document.activeElement instanceof HTMLInputElement && document.activeElement.type === 'range') {
        return;
      }
      const rtl = getComputedStyle(bar).direction === 'rtl';
      const stepMap: Record<string, number> = {
        ArrowRight: rtl ? -1 : 1,
        ArrowLeft: rtl ? 1 : -1,
      };
      const current = items.indexOf(document.activeElement as HTMLElement);
      if (current < 0) return;

      let nextIndex = -1;
      if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = items.length - 1;
      } else if (event.key in stepMap) {
        nextIndex = (current + stepMap[event.key]! + items.length) % items.length;
      }

      if (nextIndex >= 0) {
        event.preventDefault();
        items[nextIndex]!.focus({ preventScroll: true });
      }
    });
  });
}

export class HudController {
  private readonly optionsTrigger: HTMLButtonElement;
  private readonly optionsMenu: HTMLElement;
  private readonly optionsList: HTMLElement;
  private readonly btnPlay: HTMLButtonElement;
  private readonly btnStepPrev: HTMLButtonElement;
  private readonly btnStepNext: HTMLButtonElement;
  private readonly btnComplete: HTMLButtonElement;
  private readonly scrubber: HTMLInputElement;
  private readonly paraboloidControls: HTMLElement;
  private readonly zScaleSlider: HTMLInputElement;
  private readonly btnFlatView: HTMLButtonElement;
  private readonly btnResetView: HTMLButtonElement;
  private readonly btnHelp: HTMLButtonElement;
  private readonly backendBadge: HTMLElement;
  private readonly helpBanner: HTMLElement;
  private readonly statusCounts: HTMLElement;
  private readonly labelsLayer: HTMLElement;

  private pointerOpeningMenu = false;
  private keyboardOpeningMenu = false;

  constructor(
    private readonly store: AppStore,
    private readonly scene: ViewportScene,
  ) {
    this.optionsTrigger = this.requireElement<HTMLButtonElement>('#options-trigger');
    this.optionsMenu = this.requireElement<HTMLElement>('#options-menu');
    this.optionsList = this.requireElement<HTMLElement>('#options-menu [focusgroup~="menu"]');
    this.btnPlay = this.requireElement<HTMLButtonElement>('#btn-play');
    this.btnStepPrev = this.requireElement<HTMLButtonElement>('#btn-step-prev');
    this.btnStepNext = this.requireElement<HTMLButtonElement>('#btn-step-next');
    this.btnComplete = this.requireElement<HTMLButtonElement>('#btn-complete');
    this.scrubber = this.requireElement<HTMLInputElement>('#sweep-scrubber');
    this.paraboloidControls = this.requireElement<HTMLElement>('#paraboloid-controls');
    this.zScaleSlider = this.requireElement<HTMLInputElement>('#zscale-slider');
    this.btnFlatView = this.requireElement<HTMLButtonElement>('#btn-flat-view');
    this.btnResetView = this.requireElement<HTMLButtonElement>('#btn-reset-view');
    this.btnHelp = this.requireElement<HTMLButtonElement>('#btn-help');
    this.backendBadge = this.requireElement<HTMLElement>('#backend-badge');
    this.helpBanner = this.requireElement<HTMLElement>('#help-banner');
    this.statusCounts = this.requireElement<HTMLElement>('#status-counts');
    this.labelsLayer = this.requireElement<HTMLElement>('#labels-layer');

    // Update platform-specific modifier key labels (Cmd vs Ctrl)
    const modLabel = isMacPlatform() ? 'Cmd' : 'Ctrl';
    document.querySelectorAll<HTMLElement>('[data-mod-key]').forEach((el) => {
      el.textContent = modLabel;
    });

    installFocusgroupFallbacks();
    this.wireOptionsMenu();
    this.wireToolbarControls();
  }

  setBackendKind(kind: RendererBackendKind): void {
    this.backendBadge.textContent = kind;
    this.backendBadge.classList.toggle('is-fallback', kind !== 'WebGPU');
    this.backendBadge.title =
      kind === 'WebGPU'
        ? 'Running natively on WebGPU'
        : 'WebGPU unavailable — running automatically on WebGL 2 fallback';
  }

  sync(snapshot: AppSnapshot): void {
    const {
      sweepState,
      isPlaying,
      viewMode,
      showHelp,
      showVoronoi,
      showDelaunay,
      showHull,
      showSiteCircumcircles,
      showAllCircumcircles,
      showParaboloid,
      showSiteHalfspace,
      showAllHalfspaces,
      showSiteCone,
      showAllCones,
      starMapEnabled,
      paraboloid,
      showSiteLabels,
      spinEnabled,
      hotSiteId,
    } = snapshot;

    // Play/Pause button
    this.btnPlay.textContent = isPlaying ? 'Pause' : 'Play';
    this.btnPlay.setAttribute('aria-pressed', String(isPlaying));

    // Scrubber progress
    const span = Math.max(1e-6, sweepState.maxSweepY - sweepState.minSweepY);
    const ratio = Math.max(0, Math.min(1, (sweepState.sweepY - sweepState.minSweepY) / span));
    this.scrubber.value = String(Math.round(ratio * 1000));

    // Contextual Paraboloid Z-Scale slider (visible only when 3D lifting is active)
    const liftingActive = showParaboloid || showSiteHalfspace || showAllHalfspaces;
    this.paraboloidControls.hidden = !liftingActive;
    this.zScaleSlider.value = String(Math.round(paraboloid.zScale * 100));

    // Toggle buttons
    this.btnFlatView.setAttribute('aria-pressed', String(viewMode === 'flat'));
    this.btnHelp.setAttribute('aria-pressed', String(showHelp));
    this.helpBanner.hidden = !showHelp;

    // Checkable menu items
    this.setMenuChecked('toggle-voronoi', showVoronoi);
    this.setMenuChecked('toggle-star-map', starMapEnabled);
    this.setMenuChecked('toggle-hull', showHull);
    this.setMenuChecked('toggle-delaunay', showDelaunay);
    this.setMenuChecked('toggle-site-circumcircles', showSiteCircumcircles);
    this.setMenuChecked('toggle-all-circumcircles', showAllCircumcircles);
    this.setMenuChecked('toggle-site-cone', showSiteCone);
    this.setMenuChecked('toggle-all-cones', showAllCones);
    this.setMenuChecked('toggle-site-halfspace', showSiteHalfspace);
    this.setMenuChecked('toggle-all-halfspaces', showAllHalfspaces);
    this.setMenuChecked('toggle-paraboloid', showParaboloid);
    this.setMenuChecked('toggle-labels', showSiteLabels);
    this.setMenuChecked('toggle-spin', spinEnabled);
    this.setMenuChecked('toggle-help', showHelp);

    // Bottom status bar (Teller's topological readout format)
    const { siteCount, voronoiVertexCount, voronoiEdgeCount, unboundedEdgeCount } =
      sweepState.stats;
    const parts: string[] = [
      `${siteCount} sites; ${voronoiVertexCount} voronoi vertices; ${voronoiEdgeCount} (${unboundedEdgeCount}) vor edges`,
    ];

    const showCircles = showAllCircumcircles || showSiteCircumcircles;
    if (showDelaunay || showCircles) {
      parts.push(
        `${sweepState.duals.delaunayEdgeCount} delaunay edges; ${sweepState.duals.delaunayTriangleCount} del tris`,
      );
    }
    if (showCircles) {
      const visibleCircleCount = showAllCircumcircles
        ? sweepState.duals.circumcircles.length
        : hotSiteId !== null
          ? sweepState.duals.circumcircles.filter((c) => c.incidentSiteIds.includes(hotSiteId)).length
          : 0;
      parts.push(`${visibleCircleCount} delaunay circumcircles`);
    }

    this.statusCounts.textContent = `${parts.join('; ')}.`;
  }

  updateLabels(snapshot: AppSnapshot): void {
    if (!snapshot.showSiteLabels) {
      if (this.labelsLayer.childElementCount > 0) {
        this.labelsLayer.replaceChildren();
      }
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const site of snapshot.sites) {
      const pos = this.scene.projectToScreen(site, 0.025);
      if (!pos.visible) continue;
      const tag = document.createElement('span');
      tag.className = 'site-label';
      tag.textContent = `s${site.id}`;
      tag.style.left = `${pos.x.toFixed(1)}px`;
      tag.style.top = `${pos.y.toFixed(1)}px`;
      fragment.appendChild(tag);
    }
    this.labelsLayer.replaceChildren(fragment);
  }

  private setMenuChecked(action: string, checked: boolean): void {
    const item = this.optionsList.querySelector<HTMLButtonElement>(`[data-action="${action}"]`);
    if (item) {
      item.setAttribute('aria-checked', String(checked));
    }
  }

  private wireOptionsMenu(): void {
    this.optionsTrigger.addEventListener('pointerdown', () => {
      this.pointerOpeningMenu = true;
      this.keyboardOpeningMenu = false;
    });

    this.optionsTrigger.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        this.keyboardOpeningMenu = true;
        this.pointerOpeningMenu = false;
        if (!this.optionsMenu.matches(':popover-open')) {
          this.optionsTrigger.click();
        } else {
          this.focusFirstMenuItem();
        }
      } else if (event.key === 'Enter' || event.key === ' ') {
        this.keyboardOpeningMenu = true;
        this.pointerOpeningMenu = false;
      }
    });

    // Keep aria-expanded synced & position menu in browsers lacking CSS anchor positioning
    this.optionsMenu.addEventListener('toggle', (event) => {
      const toggleEvent = event as ToggleEvent;
      const isOpen = toggleEvent.newState === 'open';
      this.optionsTrigger.setAttribute('aria-expanded', String(isOpen));

      if (isOpen) {
        if (!CSS.supports('position-area', 'block-end')) {
          const triggerRect = this.optionsTrigger.getBoundingClientRect();
          const menuRect = this.optionsMenu.getBoundingClientRect();
          const fitsBelow = triggerRect.bottom + 4 + menuRect.height <= window.innerHeight;
          const top = fitsBelow
            ? triggerRect.bottom + 4
            : Math.max(4, triggerRect.top - menuRect.height - 4);
          const left = Math.max(
            4,
            Math.min(triggerRect.left, window.innerWidth - menuRect.width - 4),
          );
          this.optionsMenu.style.top = `${top}px`;
          this.optionsMenu.style.left = `${left}px`;
        }

        if (this.keyboardOpeningMenu && !this.pointerOpeningMenu) {
          this.focusFirstMenuItem();
        }
      }
      this.pointerOpeningMenu = false;
      this.keyboardOpeningMenu = false;
    });

    // Hover follows focus inside menu
    this.optionsList.addEventListener('pointermove', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (button && this.optionsList.contains(button) && document.activeElement !== button) {
        button.focus({ preventScroll: true });
      }
    });

    // Menu keyboard handling (Space keeps checkbox open; Enter closes; Tab/Escape exit)
    this.optionsList.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.optionsMenu.hidePopover();
        this.optionsTrigger.focus({ preventScroll: true });
        return;
      }
      if (event.key === 'Tab') {
        this.optionsMenu.hidePopover();
        return;
      }
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (button && button.getAttribute('role') === 'menuitemcheckbox' && event.key === ' ') {
        event.preventDefault();
        this.runMenuAction(button.dataset.action ?? '', true);
      }
    });

    this.optionsList.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!button || !button.dataset.action) return;
      const isCheckbox = button.getAttribute('role') === 'menuitemcheckbox';
      this.runMenuAction(button.dataset.action, false);
      if (isCheckbox) {
        // Brief pause so user sees the checkmark update before popover closes
        window.setTimeout(() => {
          if (this.optionsMenu.matches(':popover-open')) {
            this.optionsMenu.hidePopover();
          }
        }, 160);
      } else {
        this.optionsMenu.hidePopover();
      }
    });

    // Close menu if focus leaves the menu system
    document.addEventListener('focusin', (event) => {
      if (!this.optionsMenu.matches(':popover-open')) return;
      const target = event.target as Node;
      if (target !== this.optionsTrigger && !this.optionsMenu.contains(target)) {
        this.optionsMenu.hidePopover();
      }
    });
  }

  private runMenuAction(action: string, keepOpen: boolean): void {
    const snapshot = this.store.getSnapshot();
    switch (action) {
      case 'toggle-voronoi':
        this.store.setShowVoronoi(!snapshot.showVoronoi);
        break;
      case 'toggle-star-map':
        this.store.setStarMapEnabled(!snapshot.starMapEnabled);
        break;
      case 'toggle-hull':
        this.store.setShowHull(!snapshot.showHull);
        break;
      case 'toggle-delaunay':
        this.store.setShowDelaunay(!snapshot.showDelaunay);
        break;
      case 'toggle-site-circumcircles':
        this.store.setShowSiteCircumcircles(!snapshot.showSiteCircumcircles);
        break;
      case 'toggle-all-circumcircles':
        this.store.setShowAllCircumcircles(!snapshot.showAllCircumcircles);
        break;
      case 'toggle-site-cone':
        this.store.setShowSiteCone(!snapshot.showSiteCone);
        break;
      case 'toggle-all-cones':
        this.store.setShowAllCones(!snapshot.showAllCones);
        break;
      case 'toggle-site-halfspace':
        this.store.setShowSiteHalfspace(!snapshot.showSiteHalfspace);
        break;
      case 'toggle-all-halfspaces':
        this.store.setShowAllHalfspaces(!snapshot.showAllHalfspaces);
        break;
      case 'toggle-paraboloid':
        this.store.setShowParaboloid(!snapshot.showParaboloid);
        break;
      case 'restart-sweep':
        this.store.restartSweep();
        break;
      case 'complete-sweep':
        this.store.completeSweep();
        break;
      case 'toggle-labels':
        this.store.setShowSiteLabels(!snapshot.showSiteLabels);
        break;
      case 'toggle-spin':
        this.store.setSpinEnabled(!snapshot.spinEnabled);
        break;
      case 'toggle-help':
        this.store.setShowHelp(!snapshot.showHelp);
        break;
      case 'clear-sites':
        this.store.clearSites();
        break;
      case 'reset-sites':
        this.store.resetSites();
        break;
      case 'export-sites':
        triggerDownload('sweepline-sites.json', serializeSites(snapshot.sites, snapshot.bounds));
        break;
      case 'export-voronoi': {
        const full = computeFortuneSweep(snapshot.sites, snapshot.bounds, Infinity);
        triggerDownload(
          'sweepline-voronoi.json',
          serializeVoronoi(snapshot.sites, snapshot.bounds, full),
        );
        break;
      }
      case 'flat-view':
        this.store.setViewMode('flat');
        this.scene.setViewMode('flat');
        break;
      case 'reset-view':
        this.store.setViewMode('3d');
        this.store.resetParaboloid();
        this.scene.resetView();
        break;
      default:
        break;
    }
    void keepOpen;
  }

  private wireToolbarControls(): void {
    this.btnPlay.addEventListener('click', () => {
      this.store.togglePlay();
    });
    this.btnStepPrev.addEventListener('click', () => {
      this.store.stepPrevEvent();
    });
    this.btnStepNext.addEventListener('click', () => {
      this.store.stepNextEvent();
    });
    this.btnComplete.addEventListener('click', () => {
      this.store.completeSweep();
    });
    this.scrubber.addEventListener('input', () => {
      const { minSweepY, maxSweepY } = this.store.getSnapshot().sweepState;
      const ratio = Number(this.scrubber.value) / 1000;
      this.store.setSweepY(minSweepY + ratio * (maxSweepY - minSweepY));
    });
    this.zScaleSlider.addEventListener('input', () => {
      this.store.setParaboloidZScale(Number(this.zScaleSlider.value) / 100);
    });

    this.btnFlatView.addEventListener('click', () => {
      const nextMode = this.store.getSnapshot().viewMode === 'flat' ? '3d' : 'flat';
      this.store.setViewMode(nextMode);
      this.scene.setViewMode(nextMode);
    });
    this.btnResetView.addEventListener('click', () => {
      this.store.setViewMode('3d');
      this.store.resetParaboloid();
      this.scene.resetView();
    });
    this.btnHelp.addEventListener('click', () => {
      this.store.setShowHelp(!this.store.getSnapshot().showHelp);
    });
  }

  private focusFirstMenuItem(): void {
    const first = this.optionsList.querySelector<HTMLButtonElement>('button:not(:disabled)');
    first?.focus({ preventScroll: true });
  }

  private requireElement<T extends Element>(selector: string): T {
    const el = document.querySelector<T>(selector);
    if (!el) {
      throw new Error(`Missing required HUD element: ${selector}`);
    }
    return el;
  }
}
