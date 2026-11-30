import { describe, expect, it } from 'vitest';
import { AppStore } from '../src/state/store.ts';

describe('AppStore state transitions', () => {
  it('starts paused before the sweepline begins with 10 default sites', () => {
    const store = new AppStore();
    const snap = store.getSnapshot();
    expect(snap.sites.length).toBe(10);
    expect(snap.isPlaying).toBe(false);
    expect(snap.hasSweepStarted).toBe(false);
    expect(snap.sweepY).toBe(snap.bounds.minY);
    expect(snap.sweepState.edges.length).toBe(0);
    expect(snap.sweepState.beachline.length).toBe(0);
  });

  it('supports adding, moving, selecting, removing, clearing, and resetting sites', () => {
    const store = new AppStore();
    const id = store.addSite(0.1, -0.1);
    expect(store.getSnapshot().sites.length).toBe(11);

    store.setHotSite(id);
    expect(store.getSnapshot().hotSiteId).toBe(id);

    // Clamps coordinates cleanly inside bounds
    store.moveSite(id, 5.0, -5.0);
    const moved = store.getSnapshot().sites.find((s) => s.id === id)!;
    expect(moved.x).toBeLessThan(store.getSnapshot().bounds.maxX);
    expect(moved.y).toBeGreaterThan(store.getSnapshot().bounds.minY);

    store.removeSite(id);
    expect(store.getSnapshot().sites.length).toBe(10);
    expect(store.getSnapshot().hotSiteId).toBeNull();

    store.clearSites();
    expect(store.getSnapshot().sites.length).toBe(0);

    store.resetSites();
    expect(store.getSnapshot().sites.length).toBe(10);
  });

  it('advances sweep animation to completion and preserves completion when dragging sites', () => {
    const store = new AppStore();
    store.togglePlay();
    expect(store.getSnapshot().isPlaying).toBe(true);
    expect(store.getSnapshot().hasSweepStarted).toBe(true);

    // Advance until complete
    for (let i = 0; i < 400; i++) {
      store.advanceSweep(0.05);
    }
    const done = store.getSnapshot();
    expect(done.isPlaying).toBe(false);
    expect(done.sweepState.isComplete).toBe(true);
    expect(done.sweepState.stats.voronoiVertexCount).toBeGreaterThan(0);

    // Moving a site while complete keeps the diagram complete
    const firstId = done.sites[0]!.id;
    store.moveSite(firstId, -0.2, -0.3);
    expect(store.getSnapshot().sweepState.isComplete).toBe(true);
  });

  it('steps cleanly forward and backward across discrete events', () => {
    const store = new AppStore();
    const initialY = store.getSnapshot().sweepY;
    store.stepNextEvent();
    const firstEventY = store.getSnapshot().sweepY;
    expect(firstEventY).toBeGreaterThan(initialY);

    store.stepNextEvent();
    expect(store.getSnapshot().sweepY).toBeGreaterThan(firstEventY);

    store.stepPrevEvent();
    expect(store.getSnapshot().sweepY).toBeCloseTo(firstEventY, 3);
  });

  it('toggles Milestone 2 planar dual overlays and symmetrically scales bounds around origin', () => {
    const store = new AppStore();
    store.setShowDelaunay(true);
    store.setShowHull(true);
    store.setShowSiteCircumcircles(true);
    store.setShowAllCircumcircles(true);

    const toggled = store.getSnapshot();
    expect(toggled.showDelaunay).toBe(true);
    expect(toggled.showHull).toBe(true);
    expect(toggled.showSiteCircumcircles).toBe(true);
    expect(toggled.showAllCircumcircles).toBe(true);

    // Scale outward symmetrically
    store.scaleBoundsSymmetric(1.6, 1.4);
    const expanded = store.getSnapshot().bounds;
    expect(expanded.minX).toBeCloseTo(-1.6, 6);
    expect(expanded.maxX).toBeCloseTo(1.6, 6);
    expect(expanded.minY).toBeCloseTo(-1.4, 6);
    expect(expanded.maxY).toBeCloseTo(1.4, 6);
    // Before sweep starts, sweepY stays aligned with bottom border
    expect(store.getSnapshot().sweepY).toBeCloseTo(-1.4, 6);

    // Attempt to shrink smaller than existing sites => clamped to contain all sites
    store.scaleBoundsSymmetric(0.05, 0.05);
    const clamped = store.getSnapshot().bounds;
    for (const site of store.getSnapshot().sites) {
      expect(Math.abs(site.x)).toBeLessThan(clamped.maxX);
      expect(Math.abs(site.y)).toBeLessThan(clamped.maxY);
    }
  });

  it('animates *-map smoothly and manages Milestone 3 paraboloid/halfspace/cone state', () => {
    const store = new AppStore();
    store.setShowParaboloid(true);
    store.setShowAllHalfspaces(true);
    store.setShowSiteHalfspace(true);
    store.setShowSiteCone(true);
    store.setShowAllCones(true);
    store.setParaboloidOrigin({ x: 0.4, y: -0.3 });
    store.setParaboloidZScale(1.4);

    const s1 = store.getSnapshot();
    expect(s1.showParaboloid).toBe(true);
    expect(s1.showAllHalfspaces).toBe(true);
    expect(s1.paraboloid.origin).toEqual({ x: 0.4, y: -0.3 });
    expect(s1.paraboloid.zScale).toBeCloseTo(1.4, 6);

    store.setStarMapEnabled(true);
    store.advanceSweep(0.275, false);
    expect(store.getSnapshot().starMapT).toBeGreaterThan(0.4);
    expect(store.getSnapshot().starMapT).toBeLessThan(0.6);

    store.advanceSweep(0.5, false);
    expect(store.getSnapshot().starMapT).toBeCloseTo(1, 6);

    // Reduced motion snaps immediately
    store.setStarMapEnabled(false);
    store.advanceSweep(0.016, true);
    expect(store.getSnapshot().starMapT).toBe(0);

    store.resetParaboloid();
    expect(store.getSnapshot().paraboloid.origin).toEqual({ x: 0, y: 0 });
  });
});
