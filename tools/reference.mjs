// The reference: visual6502's own chipsim.js, vendored and unchanged, run headless. Only
// `node tools/simcheck.mjs` uses it, to check that our instrumented port (src/sim.js) behaves
// the same, node for node. Its bus timing is visual6502's (reads served as clk0 falls).
//
// chipsim.js and the data files are classic scripts that share state through globals
// (`nodes`, `ngnd`, `npwr`, `nodenames`, `segdefs`, `transdefs`). We run them unchanged in one
// vm context, so those globals live on the context object, and we reach them through `g`.
// The setup and clocking functions below are ported from visual6502's wires.js and macros.js
// (MIT); see vendor/visual6502/SOURCE.md.

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const VENDOR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'vendor', 'visual6502');

// Order matters: wires.js reads nodenames['vss'] at load time; chipsim only needs its globals
// to exist by the time it's called.
const SCRIPTS = ['nodenames.js', 'segdefs.js', 'transdefs.js', 'chipsim.js'];


export class Chip {
  constructor() {
    const g = vm.createContext({ console });
    for (const f of SCRIPTS) {
      vm.runInContext(fs.readFileSync(path.join(VENDOR, f), 'utf8'), g, { filename: f });
    }
    g.nodes = [];
    g.transistors = {};
    g.ngnd = g.nodenames.vss;
    g.npwr = g.nodenames.vcc;
    this.g = g;
    this.memory = new Uint8Array(0x10000);
    setupNodes(g);
    setupTransistors(g);
    // Node numbers are sparse (segdefs skips some), so iterate over the ones that exist.
    this.nodeIds = Object.keys(g.nodes).map(Number);
    this.nodeCount = g.nodes.length;
  }

  node(name) {
    const n = this.g.nodenames[name];
    if (n === undefined || n < 0) throw new Error(`no node named ${name}`);
    return n;
  }
  isHigh(name) { return this.g.nodes[this.node(name)].state; }
  bits(name, n) {
    let v = 0;
    for (let i = 0; i < n; i++) if (this.isHigh(name + i)) v |= 1 << i;
    return v;
  }

  // Port of macros.js initChip(): everything low and floating, RES held low, a few clocks to
  // flush the chip, then RES released and 18 half-steps (visual6502's own count) to let the
  // reset sequence begin. The chip then needs several more cycles to read the reset vector.
  reset() {
    const g = this.g;
    for (const nn of this.nodeIds) { g.nodes[nn].state = false; g.nodes[nn].float = true; }
    g.nodes[g.ngnd].state = false; g.nodes[g.ngnd].float = false;
    g.nodes[g.npwr].state = true;  g.nodes[g.npwr].float = false;
    for (const tn in g.transistors) g.transistors[tn].on = false;
    g.setLow('res');
    g.setLow('clk0');
    g.setHigh('rdy'); g.setLow('so');
    g.setHigh('irq'); g.setHigh('nmi');
    g.recalcNodeList(g.allNodes());
    for (let i = 0; i < 8; i++) { g.setHigh('clk0'); g.setLow('clk0'); }
    g.setHigh('res');
    for (let i = 0; i < 18; i++) this.halfStep();
  }

  // Port of macros.js halfStep() and its bus handlers. Toggling clk0 is the whole clock: the
  // chip makes φ1 and φ2 from it internally. The memory is answered at the edges as visual6502
  // does: a read is served when clk0 falls (end of φ2, when the 6502 latches data), a write is
  // taken when clk0 rises.
  halfStep() {
    const g = this.g;
    if (this.isHigh('clk0')) {
      g.setLow('clk0');
      if (this.isHigh('rw')) this.writeDataBus(this.memory[this.bits('ab', 16)]);
    } else {
      g.setHigh('clk0');
      if (!this.isHigh('rw')) this.memory[this.bits('ab', 16)] = this.bits('db', 8);
    }
  }

  // Port of macros.js writeDataBus(): memory drives the data pads by pulling them up or down.
  writeDataBus(x) {
    const g = this.g, list = [];
    for (let i = 0; i < 8; i++) {
      const n = g.nodes[this.node('db' + i)];
      n.pulldown = !(x & 1); n.pullup = !!(x & 1);
      list.push(n.num);
      x >>= 1;
    }
    g.recalcNodeList(list);
  }

  // A snapshot of every node's state, one byte per node, for diffing half-steps.
  snapshot() {
    const s = new Uint8Array(this.nodeCount);
    for (const nn of this.nodeIds) s[nn] = this.g.nodes[nn].state ? 1 : 0;
    return s;
  }

  // The status register. p4 and p5 aren't storage nodes (nodenames gives p5 as -1), so B and
  // the unused bit are reported as 1, as a PHP would push them.
  flags() {
    let p = 0x30;
    for (const i of [0, 1, 2, 3, 6, 7]) if (this.isHigh('p' + i)) p |= 1 << i;
    return p;
  }

  regs() {
    return {
      a: this.bits('a', 8), x: this.bits('x', 8), y: this.bits('y', 8), s: this.bits('s', 8),
      p: this.flags(), pc: (this.bits('pch', 8) << 8) | this.bits('pcl', 8),
    };
  }

  // The chip's own timing state, as visual6502's listActiveTCStates() reads it: the timing
  // nodes are active low, and clock1/clock2 are the T0/T1 lines. More than one can be active
  // at once (T0 overlaps T2 on two-cycle instructions), so this returns e.g. "T0+T2".
  tstate() {
    const lines = [['clock1', 'T0'], ['clock2', 'T1'], ['t2', 'T2'], ['t3', 'T3'], ['t4', 'T4'], ['t5', 'T5']];
    return lines.filter(([n]) => !this.isHigh(n)).map(([, t]) => t).join('+');
  }

  // The pins and buses at this moment.
  pins() {
    return {
      clk0: this.isHigh('clk0'), ab: this.bits('ab', 16), db: this.bits('db', 8),
      rw: this.isHigh('rw'), sync: this.isHigh('sync'), t: this.tstate(),
    };
  }
}

// Port of wires.js setupNodes(): the node list comes from the geometry. A node exists if it
// has at least one polygon, and its pull-up flag ('+') is on its polygons.
function setupNodes(g) {
  for (const seg of g.segdefs) {
    const w = seg[0];
    if (g.nodes[w] === undefined) {
      g.nodes[w] = { segs: [], num: w, pullup: seg[1] === '+', state: false, gates: [], c1c2s: [] };
    }
    if (w === g.ngnd || w === g.npwr) continue;
    g.nodes[w].segs.push(seg.slice(3));
  }
}

// Port of wires.js setupTransistors(). A transistor with ground or power on one side keeps it
// as c2, because chipsim's turnTransistorOn() recalculates only c1.
function setupTransistors(g) {
  for (const [name, gate, c1in, c2in, bb] of g.transdefs) {
    let c1 = c1in, c2 = c2in;
    if (c1 === g.ngnd) { c1 = c2; c2 = g.ngnd; }
    if (c1 === g.npwr) { c1 = c2; c2 = g.npwr; }
    const t = { name, on: false, gate, c1, c2, bb };
    g.nodes[gate].gates.push(t);
    g.nodes[c1].c1c2s.push(t);
    g.nodes[c2].c1c2s.push(t);
    g.transistors[name] = t;
  }
}
