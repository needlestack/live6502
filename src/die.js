// The die: the real 6502 layout from visual6502's segdefs, drawn in greys, with zoom and pan.
//
// segdefs rows are [node, pullup '+'/'-', layer, x0, y0, x1, y1, ...] in layout units, with y
// pointing up (the die is about 9,000 x 10,000 units). We keep the polygons in those units and
// let the canvas transform do the scaling and the y flip, so zooming never rebuilds a path.
//
// Drawing is split in two: the backdrop (all the greys) is rendered into an offscreen canvas
// only when the view changes, and each frame copies it and draws the overlay on top. The later
// milestones animate the overlay every frame; the backdrop stays cached.

import { LAYER, MATERIALS, MATERIAL_OF_LAYER, boxDistance, edgeDistance } from './geometry.js';
export { LAYER_NAME } from './geometry.js';

// Bottom to top, as the chip is built: diffusion, then polysilicon, then metal. Metal is
// translucent so the logic under the wide buses and power rails stays visible.
const DRAW_ORDER = [
  [LAYER.diffusion, '#2c2c30'],
  [LAYER.groundDiffusion, '#2c2c30'],
  [LAYER.powerDiffusion, '#2c2c30'],
  [LAYER.inputDiode, '#2c2c30'],
  [LAYER.poly, '#4a4a50'],
  [LAYER.metal, 'rgba(190, 190, 205, 0.16)'],
];
const BACKGROUND = '#101012';

// Which layer wins when a click lands on several polygons: the top one, as you'd see it.
const PICK_RANK = { [LAYER.metal]: 0, [LAYER.poly]: 1 };   // everything else: diffusion, 2

// Zoom 1 fits everything (the die, the package, RAM and the clock) in the window; the user
// asked that zooming out stop there: past it there's only empty space to lose things in.
const MIN_ZOOM = 1;
// The deepest zoom, until the page sets maxZoom from a magnification (src/main.js: 500×).
const MAX_ZOOM = 200;
// Screen pixels kept clear round the fitted view, on every side. The area map's titles stay at
// least 11 px tall however far out the view is (src/areas.js drawAreas), and PACKAGE sits above
// the package: a margin in chip units alone, wide enough at a desktop's scale, left it half cut
// off on a phone, where a pixel is far more of the chip (found 2026-12-14). Room for a title.
const FIT_PAD = 16;
// Cull the backdrop to the polygons in view once the window shows less than this fraction of
// the die's area: below it, building a path of the visible polygons is cheaper than filling all.
const CULL_BELOW = 0.25;

export class Die {
  // `geom` is the shared Geometry (src/geometry.js); the die adds a Path2D to each polygon.
  constructor(canvas, { geom, nodenames }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.backdrop = document.createElement('canvas');
    this.backdropValid = false;
    this.overlays = [];   // functions (ctx, die) called each frame, in chip coordinates
    this.underlays = [];  // functions (ctx, die) drawn once into the backdrop, under the die

    // Materials switched off from the layers menu: hidden in the backdrop, the overlays and
    // picking alike.
    this.hidden = new Set();

    // One Path2D per layer for the backdrop, and one per polygon for picking and for drawing
    // single nodes.
    this.geom = geom;
    this.layerPaths = new Map(DRAW_ORDER.map(([l]) => [l, new Path2D()]));
    for (const poly of geom.polys) {
      const path = new Path2D();
      const pts = poly.pts;
      path.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) path.lineTo(pts[i], pts[i + 1]);
      path.closePath();
      poly.path = path;
      this.layerPaths.get(poly.layer).addPath(path);
    }
    this.polys = geom.polys;
    this.nodePolys = geom.nodePolys;
    this.extent = geom.extent;

    // Names per node. nodenames maps name -> number and a node often has several names
    // (visual6502 adds "~" aliases for names written with "#"); keep them all, aliases last.
    this.nodenamesRef = nodenames;
    this.names = new Map();
    for (const [name, n] of Object.entries(nodenames)) {
      if (n < 0) continue;   // p5: "there is no bit5", given as -1
      if (!this.names.has(n)) this.names.set(n, []);
      this.names.get(n).push(name);
    }

    this.dpr = 1;
    this.view = null;     // { cx, cy, zoom }: chip point at the window centre, and zoom
    this.resize();
    this.fit();
    // Measure again whenever the canvas's own box changes, not only when the window does: the
    // bar below the die grows as its rows fill (the registers, the RAM list), and a stale size
    // squashed the picture and put every click off (found 2026-12-06: 937 px believed, 852 px
    // shown). Setting the canvas's pixel size doesn't change its CSS box, so this can't loop.
    new ResizeObserver(() => this.resize()).observe(this.canvas);
  }

  // --- view ---------------------------------------------------------------------------------

  // Pixels per layout unit at zoom 1: the whole die fits in the window with a small margin, and
  // FIT_PAD pixels more for the titles.
  baseScale() {
    const [x0, y0, x1, y1] = this.contentExtent ?? this.extent;
    return 0.95 * Math.min((this.width - 2 * FIT_PAD) / (x1 - x0), (this.height - 2 * FIT_PAD) / (y1 - y0));
  }
  scale() { return this.baseScale() * this.view.zoom; }

  // What fitting shows, when there is more than the die (the package around it).
  setContentExtent(box) {
    this.contentExtent = box;
    this.fit();
  }

  fit() {
    const [x0, y0, x1, y1] = this.contentExtent ?? this.extent;
    this.setView({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, zoom: 1 });
  }

  setView(v) {
    const zoom = Math.min(this.maxZoom ?? MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom));
    this.view = { ...v, zoom, ...this.clampCentre(v.cx, v.cy, zoom) };
    this.backdropValid = false;
    this.onview?.(this.view);
    this.requestDraw();
  }

  // Keep the content in view: zoomed in, the window can't be panned past the content's edges;
  // zoomed out to where the content is smaller than the window, the content can't be panned
  // off it. So at the zoom limit everything stays shown, wherever the view was.
  clampCentre(cx, cy, zoom) {
    const [x0, y0, x1, y1] = this.contentExtent ?? this.extent;
    const s = this.baseScale() * zoom, hw = this.width / 2 / s, hh = this.height / 2 / s;
    const clamp = (c, lo, hi) => Math.min(Math.max(lo, hi), Math.max(Math.min(lo, hi), c));
    return { cx: clamp(cx, x0 + hw, x1 - hw), cy: clamp(cy, y0 + hh, y1 - hh) };
  }

  // Chip coordinates to CSS pixels and back. y flips: the layout's y points up.
  toScreen(x, y) {
    const s = this.scale();
    return [this.width / 2 + (x - this.view.cx) * s, this.height / 2 - (y - this.view.cy) * s];
  }
  toChip(px, py) {
    const s = this.scale();
    return [this.view.cx + (px - this.width / 2) / s, this.view.cy - (py - this.height / 2) / s];
  }

  // Zoom by `factor`, keeping the chip point under (px, py) where it is.
  zoomAt(px, py, factor) {
    const [x, y] = this.toChip(px, py);
    const zoom = Math.min(this.maxZoom ?? MAX_ZOOM, Math.max(MIN_ZOOM, this.view.zoom * factor));
    // Out as far as fitting: exactly the fitted view, not fitting's zoom about wherever the
    // cursor was (the user: zooming out should end where "fit" does).
    if (zoom === MIN_ZOOM && this.view.zoom > MIN_ZOOM) return this.fit();
    const s = this.baseScale() * zoom;
    this.setView({ cx: x - (px - this.width / 2) / s, cy: y + (py - this.height / 2) / s, zoom });
  }

  panBy(dpx, dpy) {
    const s = this.scale();
    this.setView({ ...this.view, cx: this.view.cx - dpx / s, cy: this.view.cy + dpy / s });
  }

  // Map the canvas's context to chip coordinates, in device pixels.
  applyChipTransform(ctx) {
    const s = this.scale() * this.dpr;
    ctx.setTransform(s, 0, 0, -s,
      this.dpr * this.width / 2 - this.view.cx * s,
      this.dpr * this.height / 2 + this.view.cy * s);
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = window.devicePixelRatio || 1;
    this.width = r.width; this.height = r.height;
    for (const c of [this.canvas, this.backdrop]) {
      c.width = Math.round(r.width * this.dpr);
      c.height = Math.round(r.height * this.dpr);
    }
    this.backdropValid = false;
    if (this.view) this.requestDraw();
  }

  // --- drawing ------------------------------------------------------------------------------

  requestDraw() {
    if (this.drawPending) return;
    this.drawPending = true;
    requestAnimationFrame(() => { this.drawPending = false; this.draw(); });
  }

  drawBackdrop() {
    const ctx = this.backdrop.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, this.backdrop.width, this.backdrop.height);
    this.applyChipTransform(ctx);
    for (const f of this.underlays) f(ctx, this);
    // Zoomed in, fill only the polygons in view. Filling the whole die's layer paths at high
    // zoom is slow in Safari (a frame took long enough at 200x that a drag stuck, queued up, then
    // jumped: 2026-12-04), though Chrome copes; most of those edges are far off screen.
    const view = this.visibleBox();
    const [ex0, ey0, ex1, ey1] = this.extent;
    const culled = (view[2] - view[0]) * (view[3] - view[1]) < CULL_BELOW * (ex1 - ex0) * (ey1 - ey0);
    for (const [layer, colour] of DRAW_ORDER) {
      if (this.hidden.has(MATERIAL_OF_LAYER[layer])) continue;
      ctx.fillStyle = colour;
      if (!culled) { ctx.fill(this.layerPaths.get(layer)); continue; }
      const path = new Path2D();
      for (const p of this.polys) if (p.layer === layer && overlaps(p.box, view)) path.addPath(p.path);
      ctx.fill(path);
    }
    this.backdropValid = true;
  }

  // The chip area in the window, as [x0, y0, x1, y1].
  visibleBox() {
    const [x0, y1] = this.toChip(0, 0), [x1, y0] = this.toChip(this.width, this.height);
    return [x0, y0, x1, y1];
  }

  draw() {
    const t0 = performance.now();
    if (!this.backdropValid) this.drawBackdrop();
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.backdrop, 0, 0);
    this.applyChipTransform(ctx);
    for (const f of this.overlays) f(ctx, this);
    this.lastDrawMs = performance.now() - t0;
  }

  // Fill all of one node's polygons. Used by overlays; ctx is already in chip coordinates.
  fillNode(ctx, node, colour) {
    ctx.fillStyle = colour;
    for (const p of this.nodePolys.get(node) ?? []) if (!this.hidden.has(p.material)) ctx.fill(p.path);
  }

  setHidden(material, hidden) {
    if (!MATERIALS.includes(material)) throw new Error(`material ${material}?`);
    if (hidden) this.hidden.add(material); else this.hidden.delete(material);
    this.backdropValid = false;
    this.requestDraw();
  }

  // --- picking ------------------------------------------------------------------------------

  // The nodes at a screen point, best first. A click inside polygons picks among them, topmost
  // layer first. A click in a gap picks the nearest wire instead: zoomed out, the gaps are
  // often wider than the wires, and a click that does nothing reads as broken. Power and
  // ground count like any other node.
  pick(px, py) {
    const [x, y] = this.toChip(px, py);
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);   // so isPointInPath tests in path (chip) coordinates
    const inside = this.polys.filter(p => {
      const [x0, y0, x1, y1] = p.box;
      return !this.hidden.has(p.material) && x >= x0 && x <= x1 && y >= y0 && y <= y1 && ctx.isPointInPath(p.path, x, y);
    });
    ctx.restore();

    let hits;
    if (inside.length) {
      hits = inside.sort((a, b) => (PICK_RANK[a.layer] ?? 2) - (PICK_RANK[b.layer] ?? 2));
    } else {
      // Nearest polygon edge, within NEAREST_MAX_PX on screen; beyond that (off the die, say)
      // the click picks nothing. The bounding-box distance is a lower bound on the edge
      // distance, so it prunes most polygons before the exact test.
      const limit = NEAREST_MAX_PX / this.scale();
      let best = null, bestD = limit;
      for (const p of this.polys) {
        if (this.hidden.has(p.material) || boxDistance(p.box, x, y) >= bestD) continue;
        const d = edgeDistance(p.pts, x, y);
        if (d < bestD) { best = p; bestD = d; }
      }
      hits = best ? [best] : [];
    }
    const seen = new Set();
    return hits.filter(h => !seen.has(h.node) && seen.add(h.node))
      .map(h => ({ node: h.node, layer: h.layer, poly: h, names: this.names.get(h.node) ?? [] }));
  }
}

// How far from a wire, in screen pixels, a click in a gap still picks it. Generous enough that
// zoomed out every click on the die lands on something; clicks well off the die clear the
// selection.
const NEAREST_MAX_PX = 30;

export function overlaps([ax0, ay0, ax1, ay1], [bx0, by0, bx1, by1]) {
  return ax0 <= bx1 && ax1 >= bx0 && ay0 <= by1 && ay1 >= by0;
}
