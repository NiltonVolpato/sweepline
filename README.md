# Visualizing Fortune's Sweepline Algorithm (WebGPU)

An interactive 3D browser recreation of Seth J. Teller's 1993 SoCG visualization tool (*Visualizing Fortune's Sweepline Algorithm for Planar Voronoi Diagrams*), rebuilt with **WebGPU** (with automatic WebGL 2 fallback) and TypeScript.

**[Launch Live Demo →](https://niltonvolpato.github.io/sweepline/)**

---

## Background

Originally created in 1993 by Seth Teller on Silicon Graphics IRIS hardware, this tool demonstrates Fortune's sweepline algorithm alongside the rich planar and 3D dualities of Voronoi diagrams. Reference frames and notes from the original SoCG '93 video and paper are documented in [`ref/README.md`](./ref/README.md).

This was actually a project for **Computational Geometry (MO619)** at **IC/Unicamp** taught by Prof. Pedro de Rezende. I took it in the 2nd semester of 2004, so I'm delivering it late by 22 years! I hope that doesn't impact the course grade!

---

## Features

- **Fortune's Sweepline & Parabolic Beachline:** Smoothly animates upward through discrete site and circle events with live scrubbing, event stepping (`[` / `]`), site-colored parabolic arcs, active green rays, and completed reddish-brown Voronoi edges.
- **Interactive Direct Manipulation:** Select any vertical bipyramid site ("hot site") to inspect its Voronoi cell and adjacent neighbors, drag sites live in $xy$, add or remove sites, and drag the orange bounding frame to scale symmetrically.
- **Planar Duals:** Live **Delaunay triangulation** (with edge flips as sites move), **empty circumcircles** (hot-site or all triangles), and **2D convex hull** highlighting the duality with unbounded Voronoi rays.
- **3D Lifting & Duality:** Smooth right **paraboloid of revolution** with a draggable blue $(x_0, y_0)$ axis crosshair and adjustable vertical curvature ($z$-scale), **tangent halfspaces** forming the 3D convex polyhedral lower hull, and **45° distance cones** (orbit underneath $z = 0$ to see the Voronoi diagram emerge as their lower envelope).
- **Fortune's `*-map` Transformation:** Smoothly morphs $(x, y) \mapsto (x, y + t \cdot d(x, y))$ so the parabolic wavefront flattens onto the horizontal sweepline while Voronoi edges bend into hyperbolic arcs and vertices rise to their circle-event heights.
- **JSON Export:** Export the current site set or full computed Voronoi/Delaunay topology from the `Options` menu.

---

## Controls

| Action | Input |
| --- | --- |
| Select hot site & drag in $xy$ | Left-click & drag a site |
| Add a new site | `Cmd+Click` (macOS) / `Ctrl+Click` (Win/Linux) on the plane |
| Remove a site | `Shift+Click` (or Middle-click) a site, or select + `Delete` |
| Scale bounding frame in $x, y$ | Left-drag any edge or corner of the orange frame |
| Scale paraboloid curvature ($z$) | `Shift+Drag` the orange frame, or use the `Z-Scale` slider |
| Move paraboloid axis $(x_0, y_0)$ | Left-drag the blue crosshair on $z = 0$ |
| Orbit 3D camera (including below $z = 0$) | Left-drag empty background |
| Pan / Zoom camera | Right-drag / Scroll or pinch |
| Deselect hot site | Left-click empty background or press `Esc` |

**Keyboard shortcuts:** `Space` Play/Pause sweep · `[` / `]` Step events · `M` Toggle `*-map` · `V` Voronoi · `D` Delaunay · `U` 2D Hull · `P` Paraboloid · `F` Flat 2D view · `R` Reset view · `H` Toggle help banner.

---

## Development

Requires **Node.js 20.19+** or **22.12+** (tested on Node 24/26).

```sh
npm install
npm run dev        # Start local Vite dev server
npm test           # Run Vitest geometry, oracle, and state test suite
npm run typecheck  # Run TypeScript strict type checking
npm run build      # Typecheck and build production bundle into dist/
```

---

## References

- Seth J. Teller, *"Visualizing Fortune's Sweepline Algorithm for Planar Voronoi Diagrams,"* Proceedings of the 9th Annual Symposium on Computational Geometry (SoCG), 1993 — [ACM Digital Library](https://dl.acm.org/doi/10.1145/160985.161169) · [SoCG '93 Video Archive](https://computational-geometry.org/old/SoCG-videos/socg93video/)
- Steven Fortune, *"A Sweepline Algorithm for Voronoi Diagrams,"* Algorithmica, 2:153–174, 1987.

---

## Acknowledgments

Thanks to **Prof. Seth Teller** for sharing the original SGI IRIS code and **Prof. Pedro de Rezende** for proposing the project.
