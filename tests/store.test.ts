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
});
