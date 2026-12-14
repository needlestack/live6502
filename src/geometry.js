// The die's geometry, from visual6502's segdefs, in plain data so Node and the browser share it.
//
// segdefs rows are [node, pullup '+'/'-', layer, x0, y0, x1, y1, ...] in layout units, y up.

// Layer numbers as segdefs uses them (visual6502's `layernames`).
export const LAYER = { metal: 0, diffusion: 1, inputDiode: 2, groundDiffusion: 3, powerDiffusion: 4, poly: 5 };
export const LAYER_NAME = ['metal', 'diffusion', 'input diode', 'diffusion (ground)', 'diffusion (power)', 'polysilicon'];

// The three materials the user toggles and the flow colours. The four kinds of diffusion are
// one material; they differ only in what they connect to.
export const MATERIAL_OF_LAYER = ['metal', 'diffusion', 'diffusion', 'diffusion', 'diffusion', 'poly'];
export const MATERIALS = ['metal', 'poly', 'diffusion'];

// The smallest a bond pad is in either direction, in layout units (the real pads are 350-650).
const PAD_MIN = 250;

export class Geometry {
  constructor(segdefs) {
    this.polys = [];
    this.nodePolys = new Map();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const seg of segdefs) {
      const [node, , layer] = seg;
      const pts = seg.slice(3);
      let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
      for (let i = 0; i < pts.length; i += 2) {
        bx0 = Math.min(bx0, pts[i]); bx1 = Math.max(bx1, pts[i]);
        by0 = Math.min(by0, pts[i + 1]); by1 = Math.max(by1, pts[i + 1]);
      }
      const poly = { index: this.polys.length, node, layer, material: MATERIAL_OF_LAYER[layer], pts, box: [bx0, by0, bx1, by1] };
      this.polys.push(poly);
      if (!this.nodePolys.has(node)) this.nodePolys.set(node, []);
      this.nodePolys.get(node).push(poly);
      x0 = Math.min(x0, bx0); x1 = Math.max(x1, bx1);
      y0 = Math.min(y0, by0); y1 = Math.max(y1, by1);
    }
    this.extent = [x0, y0, x1, y1];
    this.adjacency = new Map();   // node -> [[polyA, polyB, x, y]], built on first use
  }

  // How a node's polygons join: pairs whose boxes touch (within 1 unit, to catch polygons that
  // only abut), each with a contact point at the centre of the overlap. That is an
  // approximation: two polygons of one node whose boxes overlap almost always touch, and a false
  // join only shortens a route, which the flow can live with.
  joins(node) {
    let j = this.adjacency.get(node);
    if (j) return j;
    j = [];
    const ps = this.nodePolys.get(node) ?? [];
    for (let a = 0; a < ps.length; a++) {
      for (let b = a + 1; b < ps.length; b++) {
        const A = ps[a].box, B = ps[b].box;
        const ox0 = Math.max(A[0], B[0]) - 1, ox1 = Math.min(A[2], B[2]) + 1;
        const oy0 = Math.max(A[1], B[1]) - 1, oy1 = Math.min(A[3], B[3]) + 1;
        if (ox0 <= ox1 && oy0 <= oy1) j.push([ps[a], ps[b], (ox0 + ox1) / 2, (oy0 + oy1) / 2]);
      }
    }
    this.adjacency.set(node, j);
    return j;
  }

  // A pin's bond pad, as [x, y, edge]: the roughly square polygon (at least PAD_MIN units each
  // way) of the pin's node nearest the die's edge, and which edge ('L', 'R', 'T', 'B'). Two data
  // pads (db0, db1) are one polygon with a long bus strip running down the right edge; for an
  // elongated polygon like that the pad is the end nearer a corner of the die.
  padOf(node) {
    const [X0, Y0, X1, Y1] = this.extent;
    let best = null, bestD = Infinity;
    for (const p of this.nodePolys.get(node) ?? []) {
      const [a, b, c, d] = p.box;
      if (c - a < PAD_MIN || d - b < PAD_MIN) continue;
      const dist = Math.min(a - X0, X1 - c, b - Y0, Y1 - d);
      if (dist < bestD) { best = p; bestD = dist; }
    }
    if (!best) return null;
    const [a, b, c, d] = best.box;
    const edge = [['L', a - X0], ['R', X1 - c], ['B', b - Y0], ['T', Y1 - d]].sort((u, v) => u[1] - v[1])[0][0];
    let x = (a + c) / 2, y = (b + d) / 2;
    const w = c - a, h = d - b;
    if (h > 3 * w) {          // tall strip: the end nearer the top or bottom of the die
      y = (Y1 - d < b - Y0) ? d - w / 2 : b + w / 2;
    } else if (w > 3 * h) {   // wide strip: the end nearer the left or right
      x = (X1 - c < a - X0) ? c - h / 2 : a + h / 2;
    }
    return [x, y, edge];
  }

  // The polygon of `node` nearest to (x, y), and the distance to it.
  nearestPoly(node, x, y) {
    let best = null, bestD = Infinity;
    for (const p of this.nodePolys.get(node) ?? []) {
      if (boxDistance(p.box, x, y) >= bestD) continue;
      const d = pointInPoly(p.pts, x, y) ? 0 : edgeDistance(p.pts, x, y);
      if (d < bestD) { best = p; bestD = d; }
    }
    return [best, bestD];
  }
}

export function boxDistance([x0, y0, x1, y1], x, y) {
  const dx = Math.max(x0 - x, 0, x - x1), dy = Math.max(y0 - y, 0, y - y1);
  return Math.hypot(dx, dy);
}

// Distance from (x, y) to the nearest edge of a closed polygon given as [x0, y0, x1, y1, ...].
export function edgeDistance(pts, x, y) {
  let best = Infinity;
  const n = pts.length;
  for (let i = 0; i < n; i += 2) {
    const ax = pts[i], ay = pts[i + 1];
    const bx = pts[(i + 2) % n], by = pts[(i + 3) % n];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
}

// Even-odd point in polygon.
export function pointInPoly(pts, x, y) {
  let inside = false;
  const n = pts.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// The farthest any point of a polygon is from (x, y): when a front of radius r from (x, y) has
// passed this, the whole polygon is behind it.
export function farthest(pts, x, y) {
  let d = 0;
  for (let i = 0; i < pts.length; i += 2) d = Math.max(d, Math.hypot(pts[i] - x, pts[i + 1] - y));
  return d;
}
