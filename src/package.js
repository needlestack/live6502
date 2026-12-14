// The chip in its package: the 40-pin DIP around the die, a bond wire from each pin's pad to its
// pin, and what the pins talk to: RAM below (every address and data line, and R/W, runs to it
// as a board trace) and the clock on the right. Everything is drawn in die coordinates, so it
// zooms and pans with the die.
//
// A signal crossing a wire lights it with a white front: outward (the chip driving the pin)
// from pad to pin and on along the trace, inward (RAM or the clock driving it) the other way.
// Amber goes out, cyan comes in, violet is the clock. A line that is high stays lit at a resting
// level; low is a dim line.

// The MOS 6502's pinout, top to bottom. Left side: pins 1-20; right side: pins 40-21. Each pin:
// [number, label, node name, direction, active-low, where its trace goes]. Direction is the
// datasheet's: 'in', 'out', 'clock', or 'both' for the data pins (which way they go depends on
// the cycle). Active-low pins get a bar over the name. Power pins have no node to light (the
// power metal isn't in the data; their pads are placed by hand, SUPPLY_PADS), NC pins connect to
// nothing.
const LEFT = [
  [1, 'VSS'], [2, 'RDY', 'rdy', 'in'], [3, 'φ1 OUT', 'clk1out', 'clock'], [4, 'IRQ', 'irq', 'in', true],
  [5, 'NC'], [6, 'NMI', 'nmi', 'in', true], [7, 'SYNC', 'sync', 'out'], [8, 'VCC'],
  ...[...Array(12).keys()].map(i => [9 + i, 'A' + i, 'ab' + i, 'out', false, 'ram']),
];
const RIGHT = [
  [40, 'RES', 'res', 'in', true], [39, 'φ2 OUT', 'clk2out', 'clock'], [38, 'SO', 'so', 'in', true],
  [37, 'φ0 IN', 'clk0', 'clock', false, 'clock'], [36, 'NC'], [35, 'NC'], [34, 'R/W', 'rw', 'out', false, 'ram'],
  ...[...Array(8).keys()].map(i => [33 - i, 'D' + i, 'db' + i, 'both', false, 'ram']),
  ...[...Array(4).keys()].map(i => [25 - i, 'A' + (15 - i), 'ab' + (15 - i), 'out', false, 'ram']),
  [21, 'VSS'],
];

// The power and ground pads: where the bond wires for VCC and the two VSS pins land. visual6502's
// data leaves out the power metal, pads included, so these were placed by hand from John
// McMaster's die photo (2026-12-14): 37 pads carry a bond, the 34 signal pads from the data each
// sit on one, and the three left over sit exactly where the pin order puts power and ground
// (bond wires can't cross, so pads go round the die in pin order). VCC (pin 8) between SYNC and
// A0, VSS (pin 1) between RDY and RES, VSS (pin 21) between A11 and A12. Which pad is which is
// certain; each position is approximate, to a fraction of a pad (the panels say so).
// [x, y, edge of the die], as Geometry.padOf gives them.
const SUPPLY_PADS = { 1: [3371, 9600, 'T'], 8: [525, 5528, 'L'], 21: [4307, 365, 'B'] };

// Layout, in die units. The die spans about x 214-8983, y 179-9807.
const BODY_MARGIN = 2700;       // package body beyond the die on the left and right
const BODY_MARGIN_Y = 1200;     // and above and below: room for the lanes round the corners
const PIN_LEN = 500;            // how far a pin sticks out of the body
const PIN_W = 220;
const LABEL_SIZE = 190;         // text height for pin labels
const FINGER = 1400;            // where a lead lands inside the body, from its edge
const LANE0 = 250;              // the innermost lane round the die, out from its edge
const LANE_STEP = 170;          // between lanes
const TRACE0 = 450;             // the innermost board trace's run down to RAM, out from the pin tips
const TRACE_STEP = 260;         // between board traces
const RAM_GAP = 1500;           // from the package's bottom edge to RAM's top
const CROSS0 = 380;             // A12's run under the package, down from its bottom edge
const RAM_H = 3000;
const CLOCK_W = 5200;
const BLOCK_GAP = 450;          // from the pin tips to the clock

const COLOUR = { out: [255, 176, 40], in: [60, 210, 255], clock: [190, 140, 255] };
const GREY = [150, 150, 160];
const REST = 0.45;              // a high line, at rest
const FLASH = 0.8;              // s: a value's flash fading after it changes

export class Package {
  constructor(die, geom, nodenames) {
    this.die = die;
    this.names = nodenames;
    this.clockRate = '';
    const [X0, Y0, X1, Y1] = geom.extent;
    this.body = [X0 - BODY_MARGIN, Y0 - BODY_MARGIN_Y, X1 + BODY_MARGIN, Y1 + BODY_MARGIN_Y];
    const [bx0, by0, bx1, by1] = this.body;
    const top = by1 - 350, bottom = by0 + 350;
    const pitch = (top - bottom) / 19;
    this.pitch = pitch;

    this.pins = [];
    for (const [side, list] of [['L', LEFT], ['R', RIGHT]]) {
      list.forEach(([number, label, nodeName, dir, over, to], row) => {
        const inner = side === 'L' ? bx0 : bx1;
        const out = side === 'L' ? -1 : 1;
        const pin = { number, label, name: nodeName ?? null, dir, over: !!over, side, to, y: top - row * pitch,
          tip: inner + out * PIN_LEN, inner, finger: inner - out * FINGER, node: null, wire: null, trace: null };
        if (nodeName) {
          pin.node = nodenames[nodeName];
          pin.pad = geom.padOf(pin.node);
        }
        // Power and ground: no node of their own to light here (they never change), but a pad,
        // so their bond wires are drawn; `supply` names the net they belong to.
        if (SUPPLY_PADS[number]) { pin.pad = SUPPLY_PADS[number]; pin.supply = label === 'VCC' ? 'vcc' : 'vss'; }
        this.pins.push(pin);
      });
    }
    routeLeads(this.pins.filter(p => p.pad), geom.extent);
    this.byName = Object.fromEntries(this.pins.filter(p => p.node !== null).map(p => [p.label, p]));

    // The board traces to RAM. Each runs out from its pin to its own vertical lane, then down.
    // The topmost pin on a side takes the outermost lane, so each trace's run out passes under
    // the lanes of the pins above it, and none cross.
    //
    // All sixteen address lines enter RAM on its left and the data lines and R/W on its right
    // (the user: address and data each in one place, with their readouts under them). A0-A11
    // come down the left side and drop straight in. A12-A15 leave from the right side's bottom
    // four pins (the innermost lanes there), come down, and cross under the package to drop in
    // just right of A11. Their runs across nest: A12, innermost on the right, takes the highest
    // run and the leftmost drop, so no run crosses another trace's lane or drop.
    const ramTop = by0 - RAM_GAP;
    const sideList = side => this.pins.filter(p => p.to === 'ram' && p.side === side).sort((a, b) => b.y - a.y);
    const laneOf = (p, i, n) => p.tip + (p.side === 'L' ? -1 : 1) * (TRACE0 + (n - 1 - i) * TRACE_STEP);
    const left = sideList('L'), right = sideList('R');
    left.forEach((p, i) => {
      p.lane = laneOf(p, i, left.length);
      p.trace = polyline([[p.tip, p.y], [p.lane, p.y], [p.lane, ramTop]]);
    });
    const leftInner = Math.max(...left.map(p => p.lane));
    right.forEach((p, i) => {
      const lx = laneOf(p, i, right.length);
      const crossing = /^A\d+$/.test(p.label);
      if (!crossing) { p.lane = lx; p.trace = polyline([[p.tip, p.y], [lx, p.y], [lx, ramTop]]); return; }
      const k = +p.label.slice(1) - 12;                // A12 -> 0 ... A15 -> 3
      const runY = by0 - CROSS0 - k * TRACE_STEP;      // A12's run highest, just under the package
      p.lane = leftInner + (k + 1) * TRACE_STEP;       // its drop: next along from A11
      p.trace = polyline([[p.tip, p.y], [lx, p.y], [lx, runY], [p.lane, runY], [p.lane, ramTop]]);
    });
    const lanes = list => list.map(p => p.lane);
    const all = lanes([...left, ...right]);
    const xMin = Math.min(...all), xMax = Math.max(...all);
    // Where the readouts go: the address under the address lines' middle, the data (and its
    // direction) under the data lines', and the waiting clock face between them.
    const mid = xs => (Math.min(...xs) + Math.max(...xs)) / 2;
    this.ram = { box: [xMin - 700, ramTop - RAM_H, xMax + 700, ramTop],
      addressX: mid(lanes(this.pins.filter(p => p.to === 'ram' && /^A\d+$/.test(p.label)))),
      dataX: mid(lanes(this.pins.filter(p => p.to === 'ram' && !/^A\d+$/.test(p.label)))) };

    // The clock, on the right, facing φ0 IN, clear above the traces' lanes (R/W's run out is the
    // topmost, two rows below φ0).
    const phi0 = this.byName['φ0 IN'];
    const cx0 = phi0.tip + BLOCK_GAP;
    this.clock = { box: [cx0, phi0.y - pitch * 1.8, cx0 + CLOCK_W, phi0.y + pitch * 3.4] };
    phi0.trace = polyline([[phi0.tip, phi0.y], [cx0, phi0.y]]);

    this.extent = [this.ram.box[0] - 300, this.ram.box[1] - 300,
      Math.max(this.ram.box[2], this.clock.box[2]) + 300, by1 + 300];
    this.cascade = null;
  }

  // Index the cascade by pin: each pin's changes, with the times the signal is at the pad, at
  // the pin, and at the far end of its board trace (RAM, the clock). Outward, it goes pad, pin,
  // far; inward, far, pin, pad. A line's state at any of those places is the last change to
  // have reached it.
  setCascade(cascade) {
    this.cascade = cascade;
    const { leadTime, boardTime } = cascade.flow;
    const byNode = new Map(cascade.nodes.map(n => [n.node, n]));
    for (const pin of this.pins) {
      pin.changes = [];
      pin.initial = 0;
      if (pin.node === null) continue;
      // A pin that never changes (RES, IRQ, NMI, RDY, SO are held) keeps its level throughout.
      pin.initial = cascade.initial[pin.node] ? 1 : 0;
      const n = byNode.get(pin.node);
      if (!n) continue;
      const board = pin.trace ? boardTime : 0;
      for (const e of n.events) {
        // Inward: RAM driving a data pin, or the clock input; the cascade starts at the pad as
        // the signal arrives. Outward: it leaves when the change reaches the pad.
        const inward = e.kind === 'data' || pin.node === this.names.clk0;
        const pad = inward ? e.tStart : padArrival(e, pin);
        const dir = inward ? -1 : 1;
        pin.changes.push({ state: e.state ? 1 : 0, inward,
          pad, pin: pad + dir * leadTime, far: pad + dir * (leadTime + board) });
      }
    }
    function padArrival(e, pin) {
      // The time the change's front reaches the bond wire's start (the pad).
      const first = Math.min(...[...e.polys.values()].map(a => a.t));
      if (!pin.wire) return first;
      const [px, py] = pin.wire[0];
      let best = first, bestD = Infinity;
      for (const a of e.polys.values()) {
        const d = Math.hypot(a.x - px, a.y - py);
        if (d < bestD) { bestD = d; best = a.t; }
      }
      return Math.max(best, first);
    }
  }

  // The pin under a point (die units), for clicking: its leg, its number and name inside the
  // body, its bond wire, or its board trace. `unit` is one screen pixel in die units; a wire
  // counts within a few pixels of it, as thin as it is drawn. The leg and the label take a band
  // as tall as the row, so a click anywhere along the row's label lands.
  pinAt(x, y, unit) {
    const near = (poly) => poly && distToPolyline(poly, x, y) <= 6 * unit;
    for (const pin of this.pins) {
      const out = pin.side === 'L' ? -1 : 1;
      if (Math.abs(y - pin.y) > this.pitch * 0.45) continue;
      // From the leg's tip in to past the end of the name (the longest, "φ2 OUT", is 6 letters).
      const a = pin.tip, b = pin.inner - out * (520 + 6 * LABEL_SIZE * 0.62);
      if (x >= Math.min(a, b) && x <= Math.max(a, b)) return pin;
    }
    for (const pin of this.pins) if (near(pin.wire) || near(pin.trace)) return pin;
    return null;
  }

  // The address lines (A0-A15) and the data lines (D0-D7), as groups: drawn with the areas
  // (src/areas.js drawBuses), each outlined where its pins leave the CPU and where its traces
  // enter RAM. 'address' gives two outlines on the CPU, A0-A11 on the left and A12-A15 on the
  // right (the user: lit together).
  busPins(which) {
    return this.pins.filter(p => which === 'address' ? /^A\d+$/.test(p.label) : /^D\d$/.test(p.label));
  }
  busOutlines(which) {
    // 0.32 of a row above and below: a tight fit, leaving room between the box and the next
    // pin's name for the group's label.
    const pins = this.busPins(which), h = this.pitch * 0.32, out = [];
    for (const side of ['L', 'R']) {
      const own = pins.filter(p => p.side === side);
      if (!own.length) continue;
      // The leg and the number and name inside the body, as pinAt counts them.
      const p = own[0], dir = side === 'L' ? -1 : 1;
      const a = p.tip, b = p.inner - dir * (520 + 6 * LABEL_SIZE * 0.62);
      const ys = own.map(q => q.y);
      out.push([Math.min(a, b) - 40, Math.min(...ys) - h, Math.max(a, b) + 40, Math.max(...ys) + h]);
    }
    // Where the traces enter RAM, round their names.
    const lanes = pins.map(p => p.lane), top = this.ram.box[3];
    out.push([Math.min(...lanes) - 110, top - 260, Math.max(...lanes) + 110, top + 60]);
    return out;
  }

  // A line's state at one place along it ('pad', 'pin' or 'far') at time t.
  stateAt(pin, where, t) {
    let s = pin.initial;
    for (const c of pin.changes) if (c[where] <= t) s = c.state;
    return s;
  }

  busValue(labels, where, t) {
    let v = 0;
    labels.forEach((l, i) => { if (this.stateAt(this.byName[l], where, t)) v |= 1 << i; });
    return v;
  }

  // When any of these lines last changed at one place, for a flash.
  lastChange(labels, where, t) {
    let last = -Infinity;
    for (const l of labels) for (const c of this.byName[l].changes) if (c[where] <= t) last = Math.max(last, c[where]);
    return last;
  }

  // The package body: a dark slab with the die in its cavity. Static, so it goes in the die's
  // cached backdrop, under the die's own layers.
  drawBody(ctx) {
    const [bx0, by0, bx1, by1] = this.body;
    ctx.fillStyle = '#18181c';
    ctx.strokeStyle = '#3a3a44';
    ctx.lineWidth = 2 / this.die.scale();
    roundRect(ctx, bx0, by0, bx1 - bx0, by1 - by0, 250);
    ctx.fill(); ctx.stroke();
  }

  draw(ctx, t) {
    const unit = 1 / this.die.scale();   // one screen pixel, in die units
    const hs = this.halfStep(t);
    for (const pin of this.pins) this.drawPin(ctx, pin, t, unit);
    this.drawRam(ctx, t, hs, unit);
    this.drawClock(ctx, t, hs, unit);
  }

  halfStep(t) {
    const hss = this.cascade.halfSteps;
    let k = 0;
    while (k + 1 < hss.length && hss[k + 1].tStart <= t) k++;
    return hss[k];
  }

  drawPin(ctx, pin, t, unit) {
    const out = pin.side === 'L' ? -1 : 1;
    const colour = this.pinColour(pin, t);
    // The pin itself, a metal leg.
    const state = pin.node === null ? 0 : this.stateAt(pin, 'pin', t);
    ctx.fillStyle = state ? rgba(colour, 0.9) : '#55555f';
    ctx.fillRect(Math.min(pin.inner, pin.tip), pin.y - PIN_W / 2, PIN_LEN, PIN_W);

    // The lead inside the body, from where the bond wire lands (the finger) out to the leg,
    // under the number and name: faint, so they stay readable (the user: complete the wires,
    // at half brightness or less). Lit faintly in the pin's colour while the pin is high.
    if (pin.wire) {
      ctx.strokeStyle = state ? rgba(colour, 0.3) : 'rgba(74,74,84,0.5)';
      ctx.lineWidth = 3.5 * unit;
      ctx.beginPath(); ctx.moveTo(pin.finger, pin.y); ctx.lineTo(pin.inner, pin.y); ctx.stroke();
    }

    // Number and name, inside the body by the pin.
    text(ctx, `${pin.number}`, pin.inner - out * 120, pin.y, LABEL_SIZE * 0.8, pin.side === 'L' ? 'left' : 'right', '#77777f');
    text(ctx, pin.label, pin.inner - out * 520, pin.y, LABEL_SIZE, pin.side === 'L' ? 'left' : 'right',
      pin.node === null ? '#55555f' : '#b8b8c4', pin.over);

    // The bond wire runs pad to pin, the board trace pin to far end.
    if (pin.wire) this.drawLine(ctx, pin, pin.wire, 'pad', 'pin', colour, t, unit, 3.5);
    if (pin.trace) this.drawLine(ctx, pin, pin.trace, 'pin', 'far', colour, t, unit, 3);
  }

  // One stretch of a line, a polyline from place a to place b: dim, or lit at rest if high, with
  // the latest change's front drawn crossing it, then a flash fading behind it.
  drawLine(ctx, pin, poly, a, b, colour, t, unit, width) {
    ctx.lineCap = 'round';
    ctx.lineWidth = width * unit;
    ctx.strokeStyle = '#4a4a54';
    stroke(ctx, poly, 0, 1);
    // The last change to have started crossing.
    let k = -1;
    pin.changes.forEach((c, i) => { if (Math.min(c[a], c[b]) <= t) k = i; });
    const c = pin.changes[k];
    if (!c || t >= Math.max(c[a], c[b]) + FLASH) {
      if (this.stateAt(pin, b, t)) { ctx.strokeStyle = rgba(colour, REST); stroke(ctx, poly, 0, 1); }
      return;
    }
    const fromA = c[a] <= c[b];
    const t0 = Math.min(c[a], c[b]), t1 = Math.max(c[a], c[b]);
    const f = Math.min(1, (t - t0) / (t1 - t0));
    const [p0, p1] = fromA ? [0, f] : [1 - f, 1];
    const before = k > 0 ? pin.changes[k - 1].state : pin.initial;
    if (before) { ctx.strokeStyle = rgba(colour, REST); stroke(ctx, poly, 0, 1); }
    ctx.lineWidth = width * 1.7 * unit;
    const glow = f < 1 ? 1 : Math.exp(-(t - t1) / (FLASH / 3));
    ctx.strokeStyle = c.state ? rgba(mix(colour, glow * 0.6), REST + (1 - REST) * glow) : '#4a4a54';
    stroke(ctx, poly, p0, p1);
    // The front itself: a white spot while crossing.
    if (f < 1) {
      const [x, y] = pointAt(poly, fromA ? f : 1 - f);
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath(); ctx.arc(x, y, 7 * unit, 0, 2 * Math.PI); ctx.fill();
    }
  }

  // A pin's colour: its datasheet direction. The address lines and R/W only ever go out; the
  // data lines go whichever way the bus is being driven (dataDriver), all eight together.
  pinColour(pin, t) {
    if (pin.dir !== 'both') return COLOUR[pin.dir] ?? GREY;
    return COLOUR[this.dataDriver(t)];
  }

  // Who last drove the data bus at time t: 'out' (the 6502, from the start of a write's φ2) or
  // 'in' (RAM, from when it answers a read). Between, the bus keeps that byte, and its colour.
  // For the whole bus at once: it used to go per line, by each line's own last change, and a
  // write that left a bit as it was kept that line in a read's colour (the user saw a mix,
  // which can't happen: one device drives all eight lines).
  dataDriver(t) {
    const { leadTime, boardTime } = this.cascade.flow;
    let driver = 'in';   // before the first φ2 here: the setup code's last cycle, a read
    for (const h of this.cascade.halfSteps) {
      if (h.tStart > t) break;
      if (h.phase !== 2) continue;
      if (!h.rw) { driver = 'out'; continue; }
      const answer = h.settles.find(s => s.kind === 'data');
      if (answer && answer.tStart - leadTime - boardTime <= t) driver = 'in';
    }
    return driver;
  }

  // RAM: the address as it arrives, bit by bit along its traces, and the data, with what RAM is
  // doing this cycle.
  // What RAM sees and is doing at time t (hs: the half-step under way), for its block and for
  // the info panel: the address and data as they have reached it, which way the data goes, and
  // a status line. A read is answered in φ2, after RAM's access time; a write is taken in φ2.
  ramState(t, hs) {
    const A = [...Array(16).keys()].map(i => 'A' + i), D = [...Array(8).keys()].map(i => 'D' + i);
    const addr = this.busValue(A, 'far', t), data = this.busValue(D, 'far', t);
    const writing = this.dataDriver(t) === 'out';   // whose byte is on the data lines
    const dataSettle = hs.settles.find(s => s.kind === 'data');
    const { leadTime, boardTime } = this.cascade.flow;
    const answerAt = dataSettle ? dataSettle.tStart - leadTime - boardTime : Infinity;
    const a4 = `$${hexn(addr, 4)}`;
    let status, mode = 'idle';
    if (hs.phase === 2 && hs.rw && dataSettle) {
      mode = t < answerAt ? 'waiting' : 'answered';
      status = mode === 'waiting' ? `reading ${a4} · waiting` : `read ${a4}: sending the byte`;
    } else if (hs.phase === 2 && !hs.rw) {
      mode = 'writing'; status = `writing ${a4}`;
    } else {
      status = 'idle: φ1, the address is settling';
    }
    return { A, D, addr, data, writing, answerAt, mode, status };
  }

  drawRam(ctx, t, hs, unit) {
    const [x0, y0, x1, y1] = this.ram.box;
    const flash = since => Math.exp(-Math.max(0, since) / (FLASH / 2));
    const { A, D, addr, data, writing, answerAt, mode, status: line } = this.ramState(t, hs);
    const fA = flash(t - this.lastChange(A, 'far', t)), fD = flash(t - this.lastChange(D, 'far', t));
    const a4 = `$${hexn(addr, 4)}`;
    let status = line, level = 0.25, colour = GREY, stale = false;
    if (mode === 'waiting' || mode === 'answered') {
      colour = COLOUR.in;
      // Until RAM answers, the data lines still hold the last byte on the bus: drawn faint.
      // A steady light while waiting, no pulse or ticking dots: they weren't timed to anything real
      // (the user); the clock face is the only moving part.
      if (mode === 'waiting') { level = 0.55; stale = true; }
      else level = 0.4 + 0.5 * flash(t - answerAt);
    } else if (mode === 'writing') {
      colour = COLOUR.out; level = 0.7;
    }

    ctx.fillStyle = rgba(colour, 0.06 + 0.16 * level);
    ctx.strokeStyle = rgba(colour, 0.3 + 0.7 * level);
    ctx.lineWidth = 3 * unit;
    roundRect(ctx, x0, y0, x1 - x0, y1 - y0, 200);
    ctx.fill(); ctx.stroke();

    // Each trace's name where it enters.
    for (const pin of this.pins) {
      if (pin.to !== 'ram') continue;
      text(ctx, pin.label, pin.lane, y1 - 160, 115, 'center', '#8a8a94', pin.over);
    }
    const cx = (x0 + x1) / 2;
    // The name, big and central, above where the waiting clock face appears. 64 KB: the 6502's
    // sixteen address lines reach 65,536 bytes, and here it is all RAM (a real computer puts
    // ROM and I/O in some of that space).
    text(ctx, 'RAM – 64 KB', cx, y0 + RAM_H * 0.8, 420, 'center', '#b8b8c4');
    // The address under the address lines, the data under the data lines.
    const vy = y0 + RAM_H * 0.5, ly = y0 + RAM_H * 0.78;
    const ax = this.ram.addressX, dx = this.ram.dataX;
    text(ctx, 'ADDRESS', ax, ly, 160, 'center', '#a0a0aa');
    text(ctx, a4, ax, vy, 820, 'center', rgba(mix(COLOUR.out, 0.5 * fA), 0.55 + 0.45 * Math.max(fA, 0.4)));
    text(ctx, writing ? 'DATA  ← from the CPU' : 'DATA  → to the CPU', dx, ly, 160, 'center', '#a0a0aa');
    const dc = writing ? COLOUR.out : COLOUR.in;
    text(ctx, `$${hexn(data, 2)}`, dx, vy, 820, 'center', stale ? rgba(dc, 0.25) : rgba(mix(dc, 0.5 * fD), 0.55 + 0.45 * Math.max(fD, 0.4)));
    text(ctx, status, cx, y0 + 380, 170, 'center', '#b8b8c4');
    // A key to the lines (the user couldn't tell what lit, amber and cyan meant), each part
    // under the readout it explains. The address only ever comes from the 6502; the data's
    // colour says who is sending it now.
    text(ctx, 'from the CPU, always', ax, y0 + 760, 150, 'center', rgba(COLOUR.out, 0.9));
    text(ctx, 'lines: lit = 1, dim = 0', ax, y0 + 540, 150, 'center', '#8a8a94');
    text(ctx, 'amber: the CPU sends it (a write)', dx, y0 + 760, 150, 'center', rgba(COLOUR.out, 0.9));
    text(ctx, 'cyan: RAM sends it (a read)', dx, y0 + 540, 150, 'center', rgba(COLOUR.in, 0.9));
    // While RAM works out the answer, a clock face with a sweeping hand in the middle, between
    // the address that came in and the data that will go out: the chip has put the address out
    // and nothing more happens until the byte comes back.
    if (stale) waitClock(ctx, cx, vy, 380, t, COLOUR.in, unit);
  }

  // The clock, as an oscilloscope: the one wave the clock sends the chip (φ0, pin 37) scrolls
  // right to left past a read head, so the next edge can be seen coming. Each low half is φ1
  // and each high half φ2, labelled on the wave. The chip makes its own two phase signals from
  // φ0 and sends them out on pins 3 and 39 (those pins light), but the scope shows only φ0:
  // one wave with two named halves carries the idea; three waves only added reading.
  drawClock(ctx, t, hs, unit) {
    const [x0, y0, x1, y1] = this.clock.box;
    const H = this.cascade.halfPeriod;
    const fC = Math.exp(-Math.max(0, t - hs.tStart) / (FLASH / 2));
    ctx.fillStyle = rgba(COLOUR.clock, 0.06 + 0.12 * fC);
    ctx.strokeStyle = rgba(COLOUR.clock, 0.4 + 0.6 * fC);
    ctx.lineWidth = 3 * unit;
    roundRect(ctx, x0, y0, x1 - x0, y1 - y0, 150);
    ctx.fill(); ctx.stroke();

    const pad = 250;
    text(ctx, 'CLOCK', x0 + pad, y1 - 250, 170, 'left', '#a0a0aa');
    text(ctx, this.clockRate, x1 - pad, y1 - 250, 220, 'right', '#c8c8d0');

    // The window: 1.5 cycles wide, the head a third of the way in, so about one cycle of
    // what's coming is in view.
    const sx0 = x0 + pad, sx1 = x1 - pad;
    const span = 3 * H, headX = sx0 + (sx1 - sx0) / 3;
    const tLeft = t - span / 3, tRight = tLeft + span;
    const xAt = tt => sx0 + (tt - tLeft) / span * (sx1 - sx0);
    // φ0 is low in φ1 (even half-steps, counting from the first φ1) and high in φ2.
    const level = tt => Math.floor(tt / H) & 1;
    const yLow = y0 + 650, h = (y1 - 650) - yLow;
    // The square wave: past in full colour, future dim. Edges fall on multiples of H.
    for (const [from, to, alpha] of [[tLeft, t, 0.95], [t, tRight, 0.3]]) {
      ctx.strokeStyle = rgba(COLOUR.clock, alpha);
      ctx.lineWidth = 4 * unit;
      ctx.beginPath();
      let tt = from;
      ctx.moveTo(xAt(tt), yLow + level(tt) * h);
      while (tt < to) {
        const next = Math.min(to, (Math.floor(tt / H) + 1) * H);
        ctx.lineTo(xAt(next), yLow + level(tt) * h);
        if (next < to) ctx.lineTo(xAt(next), yLow + level(next) * h);
        tt = next;
      }
      ctx.stroke();
    }
    // Each half's name, inside the wave: φ2 under a high stretch, φ1 over a low one.
    for (let k = Math.floor(tLeft / H); k * H < tRight; k++) {
      const a = Math.max(tLeft, k * H), b = Math.min(tRight, (k + 1) * H);
      if (xAt(b) - xAt(a) < 500) continue;   // too little of it in view to label
      const high = level(k * H + H / 2);
      text(ctx, high ? 'φ2' : 'φ1', (xAt(a) + xAt(b)) / 2, high ? yLow + h - 220 : yLow + 220, 170, 'center',
        rgba(COLOUR.clock, k * H + H <= t ? 0.9 : 0.45));
    }
    // The read head, flashing as an edge passes it, and its dot on the wave.
    ctx.strokeStyle = `rgba(255,255,255,${(0.35 + 0.6 * fC).toFixed(3)})`;
    ctx.lineWidth = (2 + 3 * fC) * unit;
    ctx.beginPath(); ctx.moveTo(headX, y0 + 380); ctx.lineTo(headX, y1 - 480); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(headX, yLow + level(t) * h, 8 * unit, 0, 2 * Math.PI); ctx.fill();
    text(ctx, hs.phase === 1 ? 'φ0 fell: φ1' : 'φ0 rose: φ2', headX, y0 + 230, 150, 'center', '#c8c8d0');
  }

}

// A small clock face, its hand sweeping one turn per second of flow time (so it stops when
// playback pauses).
function waitClock(ctx, x, y, r, t, rgb, unit) {
  ctx.strokeStyle = rgba(rgb, 0.85);
  ctx.lineWidth = 3 * unit;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    ctx.beginPath();
    ctx.moveTo(x + Math.sin(a) * r * 0.82, y + Math.cos(a) * r * 0.82);
    ctx.lineTo(x + Math.sin(a) * r * 0.95, y + Math.cos(a) * r * 0.95);
    ctx.stroke();
  }
  // Clockwise from twelve; die coordinates have y up, so x = sin, y = cos.
  const a = 2 * Math.PI * (t % 1);
  ctx.lineWidth = 5 * unit;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(a) * r * 0.75, y + Math.cos(a) * r * 0.75); ctx.stroke();
  ctx.fillStyle = rgba(rgb, 0.85);
  ctx.beginPath(); ctx.arc(x, y, 6 * unit, 0, 2 * Math.PI); ctx.fill();
}

// --- the lead frame ------------------------------------------------------------------------------

// Route every pin's lead from its bond pad to its finger without crossings, the way a real lead
// frame does. It can, because going round the die the 6502's pads are in the same cyclic order
// as the package's pins.
//
// A pad on the same side as its pin (the address pads down the left edge, the data pads down the
// right) runs straight out, jogs up or down to its pin's row, and on to the finger. A pad on the
// top or bottom edge runs out to a lane round the die, along it past the corner, down or up the
// side to its row, and in to the finger. Lanes nest: in each corner group, the pad nearest the
// corner takes the innermost lane, which is also the pin farthest along, so no two cross.
function routeLeads(pins, [X0, Y0, X1, Y1]) {
  const groups = new Map();
  for (const p of pins) {
    const [, , edge] = p.pad;
    const key = edge === p.side ? p.side : edge + p.side;   // 'L', 'R', or 'TL', 'BL', 'TR', 'BR'
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  for (const [key, list] of groups) {
    if (key.length === 1) {
      // Straight out. The topmost pin jogs nearest the die, so the jogs nest.
      list.sort((a, b) => b.y - a.y);
      list.forEach((p, i) => {
        const [px, py] = p.pad;
        const jx = key === 'L' ? X0 - LANE0 - i * LANE_STEP * 0.7 : X1 + LANE0 + i * LANE_STEP * 0.7;
        p.wire = polyline([[px, py], [jx, py], [jx, p.y], [p.finger, p.y]]);
      });
      continue;
    }
    const [edge, side] = key;
    const cornerX = side === 'L' ? X0 : X1;
    list.sort((a, b) => Math.abs(a.pad[0] - cornerX) - Math.abs(b.pad[0] - cornerX));
    list.forEach((p, i) => {
      const d = LANE0 + i * LANE_STEP;
      const [px, py] = p.pad;
      const ly = edge === 'T' ? Y1 + d : Y0 - d;
      const lx = side === 'L' ? X0 - d : X1 + d;
      p.wire = polyline([[px, py], [px, ly], [lx, ly], [lx, p.y], [p.finger, p.y]]);
    });
  }
}

// The distance from a point to a polyline.
function distToPolyline(pts, x, y) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1;
    const f = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / len2));
    best = Math.min(best, Math.hypot(x - (x0 + f * dx), y - (y0 + f * dy)));
  }
  return best;
}

// A polyline with cumulative lengths, for drawing part of it.
function polyline(pts) {
  let len = 0;
  pts.lens = [0];
  for (let i = 1; i < pts.length; i++) { len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); pts.lens.push(len); }
  pts.length_ = len;
  return pts;
}

// --- drawing helpers (die coordinates, y up) ----------------------------------------------------

// Text, drawn upright: the die transform flips y, so flip it back locally.
function text(ctx, s, x, y, size, align, colour, overbar = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, -1);
  ctx.font = `${size}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(s, 0, 0);
  if (overbar) {
    // Active-low pins: a bar over the name, as on the datasheet.
    const w = ctx.measureText(s).width;
    const x0 = align === 'left' ? 0 : align === 'right' ? -w : -w / 2;
    ctx.fillRect(x0, -size * 0.62, w, size * 0.07);
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function rgba([r, g, b], a) { return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`; }
function mix([r, g, b], w) { return [r + (255 - r) * w, g + (255 - g) * w, b + (255 - b) * w].map(Math.round); }
function hexn(v, n) { return v.toString(16).toUpperCase().padStart(n, '0'); }

// The point a fraction f of the way along a polyline.
function pointAt(pts, f) {
  const target = f * pts.length_;
  for (let i = 1; i < pts.length; i++) {
    if (pts.lens[i] >= target) {
      const s = (target - pts.lens[i - 1]) / (pts.lens[i] - pts.lens[i - 1] || 1);
      return [pts[i - 1][0] + s * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + s * (pts[i][1] - pts[i - 1][1])];
    }
  }
  return pts[pts.length - 1];
}

// Stroke the part of a polyline between fractions a and b of its length.
function stroke(ctx, pts, a, b) {
  if (b <= a) return;
  ctx.beginPath();
  const [x, y] = pointAt(pts, a);
  ctx.moveTo(x, y);
  for (let i = 1; i < pts.length; i++) {
    const f = pts.lens[i] / pts.length_;
    if (f > a && f < b) ctx.lineTo(pts[i][0], pts[i][1]);
  }
  const [x2, y2] = pointAt(pts, b);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
