// From a recorded instruction (src/sim.js) to a cascade: every change on the die, with what
// caused it, whether it matters to the instruction, and when and where it flows.
//
// Not an engineering timing model. The simulator's causal order is the truth; the timing is
// shaped to give the right feel (see docs/DESIGN.md, "Flow, not steps"): a change enters a wire
// where its cause touches it and spreads along the wire at its material's speed. Metal is fast,
// polysilicon and diffusion slow, the way their resistance makes them on the real chip.

// The tuning, in one place. Times in seconds of animation at speed 1; speeds in layout units
// per second (the die is about 9,000 units across).
export const FLOW = {
  // At 9,000 units/s a signal on metal crosses the die in about a second: the user's "slow it
  // down until light takes a second or so to cross the chip". Poly and diffusion are far more
  // resistive on the real chip (hundreds of times); here only a few times slower, so they read
  // as slow without stalling the show. (At 1,500 the PLA's long poly input lines took 5 s
  // each to fill, and a half-step about 8 s.)
  speed: { metal: 9000, poly: 3000, diffusion: 2000 },
  // A transistor switching, from its gate's front arriving to its channel conducting.
  gateDelay: 0.06,
  // Charge crossing an already-on pass transistor into the next wire.
  passDelay: 0.02,
  // How long a wire takes to charge up behind its front (the colour brightening), by
  // material. Draining is faster: NMOS pulls down hard and pulls up through a weak load.
  tauRise: { metal: 0.06, poly: 0.35, diffusion: 0.45 },
  fallFactor: 1 / 3,
  // Off the die. A signal crosses a bond wire (pad to pin) in leadTime, and a board trace (pin
  // to RAM or from the clock) in boardTime: the same for every trace, though their lengths
  // differ, so a bus's bits arrive together.
  leadTime: 0.15,
  boardTime: 0.35,
  // RAM's own access time: from the address reaching it to it driving the data back.
  ramAccess: 0.8,
  // The clock: every half-step gets the same time, as on the real chip, where the clock ticks
  // at a fixed rate whatever the logic is doing. It must be longer than the slowest half-step's
  // flow (9.9 s from the edge, LDA $10FF,X's first φ2 read, as of 2026-12-04), just as a real
  // chip's clock can be no faster than its slowest settle. A half-step that runs past is
  // marked `overrun`, and tools/cascade.mjs flags it. At 12 s the page's 0.05 Hz clock plays
  // at 1.2x.
  halfPeriod: 12,
};

export const CLOCK_NODES = ['clk0', 'cp1', 'cclk'];

// The outputs: what an instruction visibly does. The filter keeps a change only if it leads to
// a change on one of these (see markFunctional).
const OUTPUT_NAMES = [
  ...range(16).map(i => 'ab' + i), ...range(8).map(i => 'db' + i), 'rw', 'sync', 'clk1out', 'clk2out',
  ...['a', 'x', 'y', 's', 'pcl', 'pch'].flatMap(r => range(8).map(i => r + i)),
  'p0', 'p1', 'p2', 'p3', 'p6', 'p7',
];

function range(n) { return [...Array(n).keys()]; }

export function buildCascade(chip, run, geom, flow = FLOW) {
  const T = chip.transistors;
  const events = [];
  const latest = new Map();     // node -> id of its most recent event so far
  const nearestMemo = new Map();
  const nearest = (node, x, y, key) => {
    const k = key ?? `${node}:${x}:${y}`;
    let r = nearestMemo.get(k);
    if (!r) { r = geom.nearestPoly(node, x, y)[0]; nearestMemo.set(k, r); }
    return r;
  };
  const speedOf = p => flow.speed[p.material];

  // Where an event's front is at a point: the time it reaches (x, y) on the event's node.
  const arrival = (e, x, y, key) => {
    const p = nearest(e.node, x, y, key);
    const at = p && e.polys.get(p.index);
    if (!at) return e.tStart;
    return at.t + Math.hypot(x - at.x, y - at.y) / speedOf(p);
  };

  // A wave from outside (the clock edge, RAM) enters at the pin's bond pad.
  const padCentre = node => {
    const pad = geom.padOf(node);
    if (!pad) throw new Error(`no bond pad for node ${node}`);
    return pad;
  };

  // First pass: every settle's cascade, timed from its own start (0). All times inside a
  // settle derive from its start, because a transistor that switches during a settle was
  // switched by a gate that changed earlier in the same settle. So a settle can be shifted
  // as a whole once we know where it goes.
  const settles = [];
  for (const step of run.steps) {
    for (const settle of step.settles) {
      const evs = [];
      for (const g of settle.groups) evs.push(...flood(g, 0));
      for (const e of evs) e.kind = settle.kind;   // 'data': driven from outside, by RAM
      settles.push({ step, kind: settle.kind, events: evs });
    }
  }

  markFunctional(chip, events);

  // Second pass: lay the settles out in time. Each half-step starts on its clock edge, a fixed
  // half-period after the last. Within it, a settle lasts as long as its visible (kept) changes
  // take to finish; silenced ones still run (they time the visible ones) but nobody waits for
  // them. The data settle waits for RAM, offstage. What's left of the half-period is the chip
  // sitting settled, waiting for the next edge.
  const H = flow.halfPeriod;
  const halfSteps = [];
  let cycle = 0, si = 0;
  for (const [h, step] of run.steps.entries()) {
    if (!step.clk0 && !step.overlap) cycle++;
    const t = h * H;
    const hs = { index: h, tStart: t, phase: step.clk0 ? 2 : 1, cycle, overlap: !!step.overlap,
      tstate: step.t, ab: step.ab, db: step.db, rw: step.rw, sync: step.sync, regs: step.regs, settles: [] };
    // The clock edge leaves the clock at t and reaches the φ0 pad a trip later. A read's data
    // settle waits for the address to go out (a trip), RAM to answer, and the data to come back
    // (another trip).
    const trip = flow.leadTime + flow.boardTime;
    let cursor = t + trip;
    for (const _ of step.settles) {
      const st = settles[si++];
      const start = cursor + (st.kind === 'data' ? 2 * trip + flow.ramAccess : 0);
      let length = 0;
      for (const e of st.events) {
        shift(e, start);
        if (e.functional) length = Math.max(length, e.tEnd - start);
      }
      hs.settles.push({ kind: st.kind, tStart: start, tEnd: start + length });
      cursor = start + length;
    }
    hs.tEnd = cursor;
    hs.overrun = cursor - t > H;
    halfSteps.push(hs);
  }

  // Per node: its events in order, and its level before the first.
  const byNode = new Map();
  for (const e of events) {
    if (!byNode.has(e.node)) byNode.set(e.node, []);
    byNode.get(e.node).push(e);
  }
  const clockNodes = new Set(CLOCK_NODES.map(n => chip.node(n)));
  const nodes = [...byNode].map(([node, evs]) => ({
    node, events: evs, initial: !!run.initial[node],
    functional: evs.some(e => e.functional), clock: clockNodes.has(node),
  }));
  // The instruction ends a full half-period after the last edge: the clock hand comes round to
  // the next one.
  // For reading a wire's level at a moment (levelAt): its changes in the order they finish.
  const settled = new Map([...byNode].map(([node, evs]) => [node, [...evs].sort((a, b) => a.tEnd - b.tEnd)]));
  return { events, halfSteps, nodes, settled, initial: run.initial, duration: halfSteps.length * H, halfPeriod: H, flow };

  // --- one group recalculation: who caused it, and how its change floods the group --------

  function flood(g, settleStart) {
    // When and where the change enters. A pin driven from outside: at its pad, as the settle
    // starts. Otherwise at the transistor that set it off, once the front on that
    // transistor's gate has reached it and the transistor has switched.
    let t0 = settleStart, ex, ey, trigger = -1;
    if (g.cause < 0) {
      [ex, ey] = padCentre(g.seed);
    } else {
      const tr = T[g.cause];
      ex = tr.x; ey = tr.y;
      trigger = latest.get(tr.gate) ?? -1;
      if (trigger >= 0) t0 = arrival(events[trigger], tr.x, tr.y, `${tr.gate}:t${tr.index}`) + flow.gateDelay;
    }

    // Dijkstra over the polygons of the group's members (power and ground excepted: they never
    // change and have hundreds of polygons). Within a node, polygons join where they touch;
    // between nodes, at the switched-on transistor that joins them (the group's links).
    const members = g.group.filter(n => n !== chip.ngnd && n !== chip.npwr);
    const edges = new Map();   // poly index -> [[poly, x, y, delay]]
    const addEdge = (a, b, x, y, d) => {
      if (!a || !b) return;
      if (!edges.has(a.index)) edges.set(a.index, []);
      edges.get(a.index).push([b, x, y, d]);
    };
    for (const m of members) {
      for (const [a, b, x, y] of geom.joins(m)) { addEdge(a, b, x, y, 0); addEdge(b, a, x, y, 0); }
    }
    for (const [m, from, via] of g.links) {
      if (m === chip.ngnd || m === chip.npwr || from === chip.ngnd || from === chip.npwr) continue;
      const tr = T[via];
      const a = nearest(from, tr.x, tr.y, `${from}:t${via}`), b = nearest(m, tr.x, tr.y, `${m}:t${via}`);
      addEdge(a, b, tr.x, tr.y, flow.passDelay); addEdge(b, a, tr.x, tr.y, flow.passDelay);
    }
    const at = new Map();   // poly index -> {t, x, y}
    const heap = new Heap();
    const start = nearest(g.seed, ex, ey, g.cause < 0 ? `${g.seed}:pad` : `${g.seed}:t${g.cause}`);
    if (start) heap.push(t0, [start, ex, ey]);
    while (heap.size) {
      const [tp, [p, x, y]] = heap.pop();
      if (at.has(p.index)) continue;
      at.set(p.index, { t: tp, x, y });
      for (const [q, cx, cy, d] of edges.get(p.index) ?? []) {
        if (at.has(q.index)) continue;
        heap.push(tp + Math.hypot(cx - x, cy - y) / speedOf(p) + d, [q, cx, cy]);
      }
    }

    // The conditions this change depended on, besides its trigger: the gates of the
    // transistors that made the group's value (see enablers()).
    const conditions = enablers(chip, g);

    const out = [];
    for (const n of g.changed) {
      if (n === chip.ngnd || n === chip.npwr) continue;
      const polys = new Map();
      let tStart = Infinity, tEnd = t0;
      for (const p of geom.nodePolys.get(n) ?? []) {
        // A polygon the joins missed starts straight from the entry point.
        const a = at.get(p.index) ?? { t: t0 + Math.hypot(ex - p.box[0], ey - p.box[1]) / speedOf(p), x: ex, y: ey };
        polys.set(p.index, a);
        const tau = flow.tauRise[p.material] * (g.state ? 1 : flow.fallFactor);
        tStart = Math.min(tStart, a.t);
        tEnd = Math.max(tEnd, a.t + maxReach(p, a) / speedOf(p) + 2 * tau);
      }
      const causes = [];
      if (trigger >= 0) causes.push(trigger);
      for (const gate of conditions) { const c = latest.get(gate); if (c !== undefined) causes.push(c); }
      const e = { id: events.length, node: n, state: g.state, polys, tStart: Math.min(tStart, tEnd), tEnd, causes, functional: false };
      events.push(e);
      latest.set(n, e.id);
      out.push(e);
    }
    return out;
  }
}

function shift(e, dt) {
  e.tStart += dt; e.tEnd += dt;
  for (const a of e.polys.values()) a.t += dt;
}

function maxReach(p, a) {
  let d = 0;
  for (let i = 0; i < p.pts.length; i += 2) d = Math.max(d, Math.hypot(p.pts[i] - a.x, p.pts[i + 1] - a.y));
  return d;
}

// The gate nodes whose state made a group's new value, beyond the transistor that set it off:
// - the transistors on the path through the group from the changed node to whatever decided
//   the value (ground, power, a pulled-up or charged node), as chipsim's getNodeValue picks it;
// - when nothing pulls the group to ground, every transistor that could have and is off. A
//   wire pulled high by its load is high because all its pull-downs are off: the inputs of a
//   NOR gate, the PLA's opcode bits among them.
function enablers(chip, g) {
  const parent = new Map(g.links.map(([m, from, via]) => [m, [from, via]]));
  const pathFromSeed = n => { const ts = []; while (parent.has(n)) { const [f, v] = parent.get(n); ts.push(v); n = f; } return ts; };
  let decider;
  if (g.group.includes(chip.ngnd)) decider = chip.ngnd;
  else if (g.group.includes(chip.npwr)) decider = chip.npwr;
  else decider = g.group.find(nn => { const n = chip.nodes[nn]; return n.pullup || n.pulldown || n.state; });
  const ts = new Set(decider === undefined ? [] : pathFromSeed(decider));
  for (const n of g.changed) for (const t of pathFromSeed(n)) ts.add(t);
  if (decider !== chip.ngnd && decider !== chip.npwr) {
    for (const m of g.group) {
      for (const t of chip.nodes[m]?.c1c2s ?? []) {
        if (!t.on && (t.c1 === chip.ngnd || t.c2 === chip.ngnd)) ts.add(t.index);
      }
    }
  }
  return new Set([...ts].map(i => chip.transistors[i].gate));
}

// Silence what doesn't matter: keep an event only if a chain of causes leads from it to a change
// on an output (the pins, the registers). Everything else on the die (the ALU working out sums
// nobody reads, buses charged and never used) is real activity that doesn't affect what the
// instruction does, and isn't drawn.
function markFunctional(chip, events) {
  const outputs = new Set(OUTPUT_NAMES.map(n => chip.node(n)));
  const stack = events.filter(e => outputs.has(e.node)).map(e => e.id);
  while (stack.length) {
    const e = events[stack.pop()];
    if (e.functional) continue;
    e.functional = true;
    stack.push(...e.causes);
  }
}

// A small binary min-heap of [key, value].
class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(k, v) {
    const a = this.a; a.push([k, v]);
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return top;
  }
}

// A wire's level at time t, and when it last changed (-Infinity if it hasn't yet). A change
// counts once its wave has crossed the whole wire (tEnd), so a register's value turns over when
// the flow has visibly reached its cell, not when the wave sets out.
export function levelAt(cascade, node, t) {
  let level = !!cascade.initial[node], since = -Infinity;
  for (const e of cascade.settled.get(node) ?? []) {
    if (e.tEnd > t) break;
    level = !!e.state; since = e.tEnd;
  }
  return { level, since };
}
