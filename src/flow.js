// Drawing a cascade as flow: charge running along the wires.
//
// For each wire change (src/cascade.js), every polygon of the wire has an entry point and a
// time its front arrives there. From then the front runs outward at the material's speed:
// within radius R = speed x elapsed of the entry point the wire has been reached, and the
// polygon is drawn with one radial gradient centred on the entry point:
//
//   - at the front (radius R): a white-hot glow, the charge just arriving (rising only);
//   - behind it, the charge building: dark where the front only just passed, brightening to
//     the material's full colour as it charges (time constant tauRise), so a slow medium shows
//     a bright front running ahead of a slowly brightening body;
//   - beyond R: the level the wire had before.
//
// A wire draining (falling) has no glow: the colour sinks to nothing behind a front, faster
// than it rose (NMOS pulls down hard). The level at a point is a function of how long ago the
// front passed it, age = elapsed - distance / speed, which is exactly what a radial gradient can
// carry: offset s along the radius is age (1 - s) x elapsed.
//
// Afterglow: once charged, a wire relaxes from full colour to a dim resting level, so fresh
// charge stands out from charge that has been sitting there. Wires already charged when the
// instruction starts begin at rest. The clock lines rest lower still and fade faster: each edge
// flashes along them, a pulse rather than a level.

import { farthest } from './geometry.js';
import { overlaps } from './die.js';

// The colours. Material hues are a reading aid, not physics: cool, quick metal; warm, slow
// polysilicon; green diffusion. The clock has its own violet.
const RGB = { metal: [80, 190, 255], poly: [255, 110, 50], diffusion: [120, 230, 90], clock: [190, 140, 255] };
const MAX_ALPHA = 0.85;    // a fully charged wire: strong, but the die's structure shows through
const FRONT_TAU = 0.06;    // s: how long the white glow lingers after the front passes a point
const REST = { wire: 0.35, clock: 0.2 };       // resting level of a charged wire, as a fraction
const AFTERGLOW = { wire: 2.0, clock: 0.6 };   // s: the fade from full colour down to rest

export class Flow {
  constructor(die, cascade) {
    this.die = die;
    this.cascade = cascade;
    this.flow = cascade.flow;
    // The wires drawn: those the output filter kept, and the clock lines. Each polygon keeps
    // its list of (event, arrival) in time order, and how far its farthest point is from each
    // entry, so a frame can tell quickly whether a front is still crossing it.
    this.items = [];
    for (const n of cascade.nodes) {
      if (!n.functional && !n.clock) continue;
      for (const poly of die.nodePolys.get(n.node) ?? []) {
        const fronts = n.events.map(e => {
          const a = e.polys.get(poly.index);
          return { state: e.state, t: a.t, x: a.x, y: a.y, reach: farthest(poly.pts, a.x, a.y) };
        }).sort((a, b) => a.t - b.t);
        this.items.push({ poly, clock: n.clock, initial: n.initial ? 1 : 0, fronts });
      }
    }
    this.time = 0;
  }

  draw(ctx) {
    const t = this.time;
    const view = this.die.visibleBox();   // skip what's off screen: zoomed in, most of it
    for (const it of this.items) {
      if (this.die.hidden.has(it.poly.material) || !overlaps(it.poly.box, view)) continue;
      const kind = it.clock ? 'clock' : 'wire';
      const rest = REST[kind], glowTime = AFTERGLOW[kind];
      // The front in effect: the last to have arrived by now.
      let k = -1;
      while (k + 1 < it.fronts.length && it.fronts[k + 1].t <= t) k++;
      const rgb = RGB[kind === 'clock' ? 'clock' : it.poly.material];
      if (k < 0) {
        if (it.initial) fill(ctx, it.poly, rgb, rest, 0);
        continue;
      }
      const f = it.fronts[k];
      // The level before this front: at rest if it was charged. (A front that arrives while
      // the last one's afterglow is still fading starts from rest anyway; close enough.)
      const before = (k > 0 ? it.fronts[k - 1].state : it.initial) ? rest : 0;
      const speed = this.flow.speed[it.poly.material];
      const tau = this.flow.tauRise[it.poly.material] * (f.state ? 1 : this.flow.fallFactor);
      const elapsed = t - f.t;
      const R = elapsed * speed;
      // The level at a point the front passed `age` seconds ago: charging toward full (or
      // draining toward nothing), and once charged, the afterglow fading to rest.
      const charged = 3 * tau;
      const level = age => {
        if (!f.state) return before * Math.exp(-age / tau);
        const charge = before + (1 - before) * (1 - Math.exp(-age / tau));
        return charge * (rest + (1 - rest) * Math.exp(-Math.max(0, age - charged) / glowTime));
      };
      // Settled: the front is past the whole polygon and its afterglow has faded everywhere.
      const settle = f.state ? charged + 5 * glowTime : 5 * tau;
      if (R > f.reach && elapsed - f.reach / speed > settle) {
        fill(ctx, it.poly, rgb, f.state ? rest : 0, 0);
        continue;
      }
      if (R < 1) { fill(ctx, it.poly, rgb, before, 0); continue; }
      // Sample the gradient at chosen ages so the thin glow, the charging and the afterglow
      // all resolve, however far the front has gone: offset s = 1 - age / elapsed.
      const ages = [0, FRONT_TAU / 2, FRONT_TAU, 2 * FRONT_TAU, tau / 2, tau, charged,
        charged + glowTime / 2, charged + glowTime, charged + 2 * glowTime, charged + 4 * glowTime, elapsed]
        .filter(a => a <= elapsed).sort((a, b) => a - b);
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, R);
      for (let i = ages.length - 1; i >= 0; i--) {
        const age = ages[i];
        const glow = f.state ? Math.exp(-age / FRONT_TAU) : 0;
        g.addColorStop(1 - age / elapsed, colour(rgb, level(age), glow));
      }
      // Beyond the front, a hard edge back to the level before.
      g.addColorStop(1, colour(rgb, before, 0));
      ctx.fillStyle = g;
      ctx.fill(it.poly.path);
    }
  }
}

function fill(ctx, poly, rgb, level, glow) {
  if (level <= 0.003 && glow <= 0.003) return;
  ctx.fillStyle = colour(rgb, level, glow);
  ctx.fill(poly.path);
}

// The material colour at a charge level, pushed toward white by the glow.
function colour([r, g, b], level, glow) {
  const w = Math.min(1, glow);
  const R = Math.round(r + (255 - r) * w), G = Math.round(g + (255 - g) * w), B = Math.round(b + (255 - b) * w);
  const a = Math.min(1, level * MAX_ALPHA + w * 0.95);
  return `rgba(${R},${G},${B},${a.toFixed(3)})`;
}
