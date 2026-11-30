import './ui/styles.css';
import { ViewportScene } from './render/scene.ts';
import { AppStore } from './state/store.ts';
import { HudController } from './ui/hud.ts';
import { CanvasInteractionController } from './ui/interaction.ts';

async function bootstrap(): Promise<void> {
  const viewportEl = document.querySelector<HTMLElement>('#viewport');
  if (!viewportEl) {
    throw new Error('Missing #viewport mount element');
  }

  const store = new AppStore();
  const scene = new ViewportScene(viewportEl);
  const hud = new HudController(store, scene);
  const interactions = new CanvasInteractionController(scene, store);

  const backend = await scene.init();
  hud.setBackendKind(backend);

  const syncAll = (): void => {
    const snapshot = store.getSnapshot();
    scene.syncSnapshot(snapshot);
    hud.sync(snapshot);
  };

  syncAll();
  const unsubscribe = store.subscribe(() => {
    syncAll();
  });

  let lastTimeMs = performance.now();
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  scene.renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - lastTimeMs) / 1000));
    lastTimeMs = now;

    store.advanceSweep(dt, reducedMotionQuery.matches);
    const snapshot = store.getSnapshot();
    scene.stepFrame(dt, snapshot.spinEnabled);
    hud.updateLabels(snapshot);
  });

  window.addEventListener('beforeunload', () => {
    unsubscribe();
    interactions.dispose();
    scene.dispose();
  });
}

bootstrap().catch((error: unknown) => {
  console.error('Failed to initialize sweepline visualization:', error);
  const status = document.querySelector<HTMLElement>('#status-counts');
  if (status) {
    status.textContent = `Initialization error: ${error instanceof Error ? error.message : String(error)}`;
  }
});
