import * as THREE from 'three/webgpu';
import { Line2 } from 'three/addons/lines/webgpu/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { parabolaY } from '../../core/geometry.ts';
import { applyStarMap } from '../../core/starMap.ts';
import type { BeachlineArcSegment, Bounds2D, Site } from '../../core/types.ts';
import type { AppSnapshot } from '../../state/store.ts';

const SAMPLES_PER_ARC = 48;

function sampleArcPositions(
  arc: BeachlineArcSegment,
  sweepY: number,
  bounds: Bounds2D,
  sites: readonly Site[],
  starMapT: number,
): number[] | null {
  const { site, xStart, xEnd } = arc;
  const d = sweepY - site.y;

  // Degenerate site exactly on the sweepline => draw vertical spike up to sweepY
  if (d <= 1e-5) {
    if (site.x < bounds.minX || site.x > bounds.maxX || sweepY < bounds.minY || sweepY > bounds.maxY) {
      return null;
    }
    const bottomY = Math.max(bounds.minY, sweepY - 0.15);
    const p0 = applyStarMap({ x: site.x, y: bottomY }, sites, starMapT);
    const p1 = applyStarMap({ x: site.x, y: Math.min(bounds.maxY, sweepY) }, sites, starMapT);
    return [p0.x, p0.y, 0.0055, p1.x, p1.y, 0.0055];
  }

  // Analytically restrict x domain so parabola stays >= bounds.minY (exact termination at bottom border)
  const rad = d * (sweepY + site.y - 2 * bounds.minY);
  if (rad < 0) {
    return null;
  }
  const rx = Math.sqrt(rad);
  const clampedStart = Math.max(xStart, bounds.minX, site.x - rx);
  const clampedEnd = Math.min(xEnd, bounds.maxX, site.x + rx);

  if (clampedEnd - clampedStart < 1e-6) {
    return null;
  }

  const steps = Math.max(
    6,
    Math.min(SAMPLES_PER_ARC, Math.ceil(((clampedEnd - clampedStart) / (bounds.maxX - bounds.minX)) * 96)),
  );
  const positions: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = clampedStart + t * (clampedEnd - clampedStart);
    const rawY = Math.min(bounds.maxY, Math.max(bounds.minY, parabolaY(site, x, sweepY)));
    const mapped = starMapT > 1e-5 ? applyStarMap({ x, y: rawY }, sites, starMapT) : { x, y: rawY };
    positions.push(mapped.x, mapped.y, 0.0055);
  }

  return positions;
}

export class SweepLayer {
  readonly group = new THREE.Group();
  private readonly sweepLine: Line2;
  private readonly sweepMaterial: THREE.Line2NodeMaterial;
  private readonly arcLines: Line2[] = [];

  constructor() {
    this.group.name = 'SweepLayer';

    this.sweepMaterial = new THREE.Line2NodeMaterial({
      color: 0x8cf7e8, // Teller bright cyan sweepline
      linewidth: 3.0,
      worldUnits: false,
    });
    this.sweepLine = new Line2(new LineGeometry(), this.sweepMaterial);
    this.sweepLine.visible = false;
    this.group.add(this.sweepLine);
  }

  update(snapshot: AppSnapshot): void {
    const { bounds, hasSweepStarted, isPlaying, sweepState } = snapshot;
    const shouldShowSweep =
      !sweepState.isComplete &&
      (hasSweepStarted || isPlaying) &&
      sweepState.sweepY <= bounds.maxY + 1e-6;

    // Update cyan sweepline
    if (shouldShowSweep && sweepState.sweepY >= bounds.minY - 1e-6) {
      const clampedY = Math.max(bounds.minY, Math.min(bounds.maxY, sweepState.sweepY));
      const newGeom = new LineGeometry();
      newGeom.setPositions([
        bounds.minX, clampedY, 0.0065,
        bounds.maxX, clampedY, 0.0065,
      ]);
      this.sweepLine.geometry.dispose();
      this.sweepLine.geometry = newGeom;
      this.sweepLine.visible = true;
    } else {
      this.sweepLine.visible = false;
    }

    // Clear previous parabolic arcs
    for (const line of this.arcLines) {
      this.group.remove(line);
      line.geometry.dispose();
      line.material.dispose();
    }
    this.arcLines.length = 0;

    if (sweepState.isComplete || (!hasSweepStarted && !isPlaying)) {
      return;
    }

    // Build each beachline parabolic arc in its site's color (flattening onto sweepY as starMapT -> 1)
    for (const arc of sweepState.beachline) {
      const positions = sampleArcPositions(
        arc,
        sweepState.sweepY,
        bounds,
        snapshot.sites,
        snapshot.starMapT,
      );
      if (!positions || positions.length < 6) continue;

      const geom = new LineGeometry();
      geom.setPositions(positions);
      const mat = new THREE.Line2NodeMaterial({
        color: new THREE.Color(arc.site.color),
        linewidth: 2.3,
        worldUnits: false,
      });
      const line = new Line2(geom, mat);
      this.group.add(line);
      this.arcLines.push(line);
    }
  }

  dispose(): void {
    this.sweepLine.geometry.dispose();
    this.sweepMaterial.dispose();
    for (const line of this.arcLines) {
      line.geometry.dispose();
      line.material.dispose();
    }
    this.arcLines.length = 0;
  }
}
