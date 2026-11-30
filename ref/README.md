# Visualizing Fortune's Sweepline Algorithm for Planar Voronoi Diagrams

Below are a few screenshots from the video demonstration of the interactive Fortune sweepline visualization tool, along with a detailed transcript of the UI layout, controls, and geometric features. The video can be found at the video archive for the [https://computational-geometry.org/old/SoCG-videos/socg93video/](9th Symposium on Computational Geometry) website.

The video is almost 8 minutes long and was recorded in 1993 by Seth Teller (then a PhD student at the Hebrew University of Jerusalem).

And the tool is also described in the original paper: *Seth J. Teller, "Visualizing Fortune's Sweepline Algorithm for Planar Voronoi Diagrams," Proceedings of the 9th Annual Symposium on Computational Geometry, 1993.* [https://dl.acm.org/doi/10.1145/160985.161169](https://dl.acm.org/doi/10.1145/160985.161169)

### 1. Key Frames in the Video

| Verified Timestamp | Frame Content |
| --- | --- |
| ![00:02](frame_00-02.jpg) | First title card (*"Seth Teller"*). |
| ![00:07](frame_00-07.jpg) | Second title card (*"Seth J. Teller — Hebrew University of Jerusalem"*), fully faded in. |
| ![00:11](frame_00-11.jpg) | Initial 3D oblique view (10 sites, orange frame, cyan sweepline, brown interior edges, green active rays). |
| ![00:55](frame_00-55.jpg) | Sweep reset with cyan sweepline at the bottom border of the orange frame. |
| ![00:59](frame_00-59.jpg) | First site event: single parabolic arc opening downward from the sweepline. |
| ![01:08](frame_01-08.jpg) | Second site event: two intersecting parabolic arcs tracing a green bisector. |
| ![01:44](frame_01-44.jpg) | Active beachline with multiple arcs, circle events, and completed brown interior edges. |
| ![02:20](frame_02-20.jpg) | `options` pull-down menu open (top-left, showing all 20 toggles/commands). |
| ![02:24](frame_02-24.jpg) | `help on` active: pink 5-line mouse/keyboard reference banner, top-down 2D view, reddish-brown edges. |
| ![02:40](frame_02-40.jpg) | Hot site (yellow) with light-pink Voronoi cell, light-blue adjacent neighbors, dark-blue non-neighbors. |
| ![03:26](frame_03-26.jpg) | `delaunay on` active: white/cyan Delaunay edges incident to hot site, blue edges elsewhere. |
| ![03:36](frame_03-36.jpg) | Site deletion (8 sites) and 3D camera tilt while dragging hot site to trigger Delaunay edge flips. |
| ![03:50](frame_03-50.jpg) | `site circumcircles` active: yellow circumcircles for triangles incident to the hot site. |
| ![04:05](frame_04-05.jpg) | `voronoi off`: pure Delaunay triangulation + hot-site circumcircles. |
| ![04:35](frame_04-35.jpg) | `2d hull on` (circumcircles off): outer convex hull in thick cyan/light-green. |
| ![04:55](frame_04-55.jpg) | Interior site dragged past hull boundary, dynamically expanding the 2D convex hull. |
| ![05:05](frame_05-05.jpg) | `voronoi on` + `2d hull on`: duality between convex hull edges and unbounded Voronoi rays. |
| ![05:45](frame_05-45.jpg) | `paraboloid on` in 3D view: smooth gray paraboloid hovering over the $z=0$ plane. |
| ![06:00](frame_06-00.jpg) | `site halfspace`: yellow tangent plane touching the paraboloid at the lifted hot site. |
| ![06:12](frame_06-12.jpg) | `all halfspaces`: multi-colored 3D polyhedral lower convex hull formed by intersecting all positive halfspaces. |
| ![06:26](frame_06-26.jpg) | Top-down projection view showing each polyhedral facet aligned over its 2D Voronoi cell. |
| ![06:56](frame_06-56.jpg) | Translating the paraboloid axis $(x_0, y_0)$ laterally while its vertical projection remains locked to the Voronoi diagram. |
| ![07:08](frame_07-08.jpg) | `paraboloid off` with `all halfspaces` active, isolating the 3D polyhedral envelope. |
| ![07:41](frame_07-41.jpg) | Final sweep replay with active parabolic beachline arcs and completed Voronoi cells. |


### 2. UI Layout, Controls & Menu Specification

#### Window Chrome & Status Bar

* **Top Viewport Buttons:** `options` (top-left pull-down menu) and `reset` (top-right camera/scene reset button).
* **Bottom Status Bar:** Displays live topological counts:
* Base format: `X sites; Y voronoi vertices; Z (W) vor edges.` (where `Z` is total edges and `W` is unbounded/clipped rays, e.g., `10 sites; 11 voronoi vertices; 20 (10) vor edges.`).
* Extended format (when Delaunay/circumcircles are active): appends `; A delaunay edges; B del tris; C delaunay circumcircles.`



#### Complete `options` Pull-Down Menu (Top-to-Bottom Order)

1. `voronoi off` / `voronoi on` — Toggles Voronoi edges and vertices.
2. `sweep` — Resets and runs the animated Fortune sweepline from bottom to top.
3. `apply *-map` — Applies Fortune's coordinate transformation mapping the parabolic beachline onto the sweepline.
4. `2d hull on` / `2d hull off` — Toggles the 2D convex hull polygon of the sites.
5. `delaunay on` / `delaunay off` — Toggles the dual Delaunay triangulation.
6. `site circumcircles` — Toggles circumcircles for Delaunay triangles incident to the hot site.
7. `all circumcircles` — Toggles circumcircles for all Delaunay triangles.
8. `site cones` — Toggles the 3D distance cone for the hot site.
9. `all cones` — Toggles 3D distance cones for all sites.
10. `site halfspace` — Toggles the lifted tangent plane / upper halfspace for the hot site.
11. `all halfspaces` — Toggles tangent halfspaces for all sites (rendering the 3D polyhedral lower convex hull).
12. `paraboloid on` / `paraboloid off` — Toggles the 3D paraboloid of revolution mesh.
13. `site labels on` / `site labels off` — Toggles text labels next to sites.
14. `spin on` / `spin off` — Toggles continuous 3D turntable rotation.
15. `help on` / `help off` — Toggles the pink 5-line interaction reference panel at the bottom.
16. `flat view` — Snaps camera to an orthographic top-down 2D view.
17. `reset view` — Resets camera orientation, zoom, and paraboloid axis origin.
18. `write sites` — Exports current site coordinates.
19. `write voronoi` — Exports computed Voronoi diagram geometry/topology.
20. `hangup` — Exits the application.

#### Exact Mouse & Keyboard Bindings (Transcribed from `help on` Banner)

* **Colored sites:** `L mouse` to select ("hot site") and drag in $xy$; `M mouse` to delete site; `R mouse` to add a new site.
* **Orange bounding frame:** `L mouse` to scale boundary in $x, y$; `M mouse` to scale vertical height/curvature in $z$.
* **Blue paraboloid axis:** `L mouse` to drag the paraboloid's vertex origin $(x_0, y_0)$ across the $xy$-plane.
* **Gray background:** `mouse 1+2+3` (chorded) to zoom; dragging `L mouse` rotates 3D view; `R mouse` translates/pans view.
* **Keyboard & deselection:** `Space` starts or pauses the sweepline animation; single-click `L mouse` on background cancels preferred ("hot") site status.

---

### 3. Visual & Geometric Feature Specification

#### A. Fortune's Sweepline & Parabolic Beachline

* **Discrete Events + Continuous Interpolation:** Sites are sorted by $y$-coordinate. The engine maintains an event queue of discrete **site events** ($y_{\text{sweep}} = y_i$) and **circle events** (lowest point $y_{\text{sweep}} = y_c - r$ of the circumcircle of three consecutive beachline arcs, where the middle arc shrinks to zero width and generates a Voronoi vertex). Between consecutive discrete events, $y_{\text{sweep}}$ advances smoothly at constant speed.


* **Wavefront & Edge Tracing:** For each active arc on the beachline with focus $p_i = (x_i, y_i)$ above $y_{\text{sweep}}$, render the parabola:

$$y(x) = \frac{(x - x_i)^2 + y_i^2 - y_{\text{sweep}}^2}{2(y_i - y_{\text{sweep}})}$$



Adjacent arc breakpoints continuously trace out active Voronoi bisectors in **bright green**; once both endpoints of a Voronoi edge are fixed by circle events, the completed edge renders in **reddish-brown**. Unbounded rays are clipped to the orange bounding box.



#### B. Interactive Queries & Planar Duals

* **Hot Site & Nearest Neighbors:** Selecting a site highlights the site in **yellow**, fills its Voronoi cell in **translucent light pink**, colors adjacent neighbor sites (sharing a Voronoi edge) in **light blue**, and colors all other sites in **dark blue**.


* **Delaunay Triangulation & Empty Circumcircles:** Computed as the straight-line dual of the Voronoi diagram. Edges incident to the hot site render in **white/cyan**; remaining Delaunay edges render in **blue**. Circumcircles of triangles incident to the hot site render as **yellow** rings (`site circumcircles`).


* **2D Convex Hull:** Extracted as the subset of Delaunay edges belonging to **exactly one** triangle (equivalently, dual to unbounded Voronoi rays) and rendered in thick **cyan/light-green**.



#### C. 3D Paraboloid Lifting & Tangent-Halfspace Duality

* **Paraboloid & Tangent Planes:** Given a right paraboloid erected over $z=0$ with controllable axis $(x_0, y_0)$ and $z$-scale $\alpha$:

$$z(x, y) = \alpha\big((x - x_0)^2 + (y - y_0)^2\big)$$



Each site $p_i = (x_i, y_i)$ lifts vertically to $P_i = (x_i, y_i, z(x_i, y_i))$, defining a tangent plane oriented so its positive halfspace ($z \ge \text{plane}_i(x,y)$) contains the paraboloid:



$$z = z(x_i, y_i) + 2\alpha(x_i - x_0)(x - x_i) + 2\alpha(y_i - y_0)(y - y_i)$$


* **Polyhedral Lower Convex Hull:** The intersection of all positive halfspaces forms an unbounded convex polyhedron (upper envelope of the tangent planes) whose vertices, edges, and faces project orthogonally onto the exact vertices, edges, and cells of the planar Voronoi diagram on $z=0$, invariant under translation of $(x_0, y_0)$ and scaling of $\alpha$.



---

### 4. Paper-vs.-Video Gap Analysis

1. **Fortune's `*-map` Transformation (`apply *-map`):**
* **Paper:** Explicitly detailed as a core part of the visualization—a coordinate transformation $(x, y) \mapsto (x, y + d(p))$ (where $d(p)$ is distance to the nearest site) that maps the parabolic wavefront onto the horizontal sweepline itself and shifts all triple-point/circle events above the sweepline.


* **Video:** Visible as item #3 (`apply *-map`) in the `options` menu (`02:21`), but never clicked or demonstrated during the narration.


2. **Distance Cones (`site cones` / `all cones`):**
* **Video UI:** Present in the `options` menu (items #8–9) to visualize the classic cone lower-envelope construction ($z = \sqrt{(x - x_i)^2 + (y - y_i)^2}$), though never toggled on in the recording.
* **Paper:** Omitted; the paper covers only the paraboloid tangent-halfspace duality from Preparata & Shamos.




3. **Interactive & Utility Controls Present Only in Video/UI:**
* `all circumcircles` (renders all Delaunay circumcircles simultaneously rather than only hot-site incident ones).
* `site labels on/off`, `spin on/off` (auto-turntable), `flat view` vs. `reset view`, and file export actions (`write sites`, `write voronoi`).
* Direct manipulation of the paraboloid axis origin $(x_0, y_0)$ via the vertical blue axis handle and $x,y,z$ bounding-box scaling via the orange frame (demonstrated at `06:56` and documented in the pink help bar, but not mentioned in the paper).
