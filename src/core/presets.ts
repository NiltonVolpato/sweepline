import type { Bounds2D, Site } from './types.ts';

export const DEFAULT_BOUNDS: Bounds2D = {
  minX: -1.0,
  maxX: 1.0,
  minY: -1.0,
  maxY: 1.0,
};

/**
 * Distinct site & parabolic-arc colors inspired by Teller's 1993 SGI visualization
 * (crisp white/mint/cyan/lavender/coral/teal tones readable against the SGI mid-gray backdrop).
 */
export const SITE_PALETTE: readonly string[] = [
  '#f0f4f5', // crisp white-cyan
  '#b4f0b8', // mint green
  '#a9a4f5', // soft violet/lavender
  '#7be0e8', // pale cyan
  '#f2b6c4', // rose pink
  '#e8df92', // soft butter
  '#8fc4f0', // sky blue
  '#c9f08b', // chartreuse
  '#d8b0f0', // orchid
  '#f2c299', // peach
  '#8be8c9', // seafoam
  '#b0c4de', // steel light blue
];

export function colorForSiteIndex(index: number): string {
  const safeIndex = ((index % SITE_PALETTE.length) + SITE_PALETTE.length) % SITE_PALETTE.length;
  return SITE_PALETTE[safeIndex]!;
}

/**
 * Default 10-site configuration modeled after the initial configuration in Teller's 1993 video:
 * a rich central cluster surrounded by outer sites that generate both bounded cells and unbounded rays.
 */
const DEFAULT_SITE_COORDS: readonly (readonly [number, number])[] = [
  [-0.08, -0.44],
  [0.24, -0.27],
  [-0.31, -0.18],
  [0.14, 0.02],
  [0.44, -0.05],
  [-0.12, 0.14],
  [0.04, 0.25],
  [0.26, 0.23],
  [-0.26, 0.38],
  [0.32, 0.41],
];

export function createDefaultSites(): Site[] {
  return DEFAULT_SITE_COORDS.map(([x, y], index) => ({
    id: index + 1,
    x,
    y,
    color: colorForSiteIndex(index),
  }));
}
