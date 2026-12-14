// The 6502 at switch level, instrumented to record the cascade.
//
// This is a port of visual6502's chipsim.js (MIT, Brian Silverman, Barry Silverman), plus the
// chip setup and clocking from its wires.js and macros.js (MIT, also Ed Spittles, Achim
// Breidenbach). The vendored chipsim.js stays the reference: `node tools/simcheck.mjs` runs both
// side by side and checks that every node agrees on every half-step.
//
// Why a port instead of running chipsim.js and patching it: recording the cascade needs hooks in
// every one of its functions (which pass a change happened in, which transistor started it,
// which path through the group it took), so patching would replace all of it anyway. A port
// also runs the same in Node and the browser, with no globals.
//
// How chipsim settles (and so what we record). A change starts from a list of nodes. Each
// *pass* recalculates every node on the list: it gathers the node's *group* (every node joined
// to it through switched-on transistors), works out one value for the whole group, and sets each
// member. A member that changes switches the transistors it gates, and each of those puts its
// c1 (and, switching off, its c2) on the next pass's list. Passes repeat until the list is
// empty. So a change's depth is its pass number, and its cause is the transistor that listed the
// node whose group it is in.

export class Sim {
  constructor({ segdefs, transdefs, nodenames }) {
    this.names = nodenames;
    this.ngnd = nodenames.vss;
    this.npwr = nodenames.vcc;

    // wires.js setupNodes(): the node list comes from the geometry. The pull-up flag is taken
    // from the node's first polygon, as visual6502 does.
    this.nodes = [];
    for (const seg of segdefs) {
      const w = seg[0];
      if (this.nodes[w] === undefined) {
        this.nodes[w] = { num: w, pullup: seg[1] === '+', pulldown: false, state: false, gates: [], c1c2s: [] };
      }
    }
    this.nodeIds = Object.keys(this.nodes).map(Number);   // ascending, as chipsim's for..in

    // wires.js setupTransistors(). A transistor with ground or power on one side keeps it as
    // c2, because turning a transistor on recalculates only c1.
    this.transistors = transdefs.map(([name, gate, c1, c2, bb], index) => {
      if (c1 === this.ngnd) { c1 = c2; c2 = this.ngnd; }
      if (c1 === this.npwr) { c1 = c2; c2 = this.npwr; }
      // bb is [xmin, xmax, ymin, ymax]; the centre lies on the gate's polysilicon.
      const t = { index, name, gate, c1, c2, on: false, x: (bb[0] + bb[1]) / 2, y: (bb[2] + bb[3]) / 2 };
      this.nodes[gate].gates.push(t);
      this.nodes[c1].c1c2s.push(t);
      this.nodes[c2].c1c2s.push(t);
      return t;
    });

    // Recording. When `recording` is set, every group recalculation that changes something is
    // appended to the current settle (see settle()).
    this.recording = false;
    this.currentSettle = null;
  }

  node(name) {
    const n = this.names[name];
    if (n === undefined || n < 0) throw new Error(`no node named ${name}`);
    return n;
  }
  isHigh(name) { return this.nodes[this.node(name)].state; }

  // --- chipsim, ported ----------------------------------------------------------------------

  // chipsim recalcNodeList(). `causes` maps a listed node to the transistor that listed it;
  // the nodes passed in from outside (a pin being driven) have none.
  recalcNodeList(list) {
    let causes = new Map();
    for (let pass = 0; pass < 100; pass++) {   // chipsim's loop limiter
      if (list.length === 0) return;
      this.nextList = [];
      this.nextCauses = new Map();
      for (const n of list) this.recalcNode(n, pass, causes.get(n) ?? -1);
      list = this.nextList;
      causes = this.nextCauses;
    }
  }

  recalcNode(node, pass, cause) {
    if (node === this.ngnd || node === this.npwr) return;
    const { group, links } = this.getNodeGroup(node);
    const newState = this.getNodeValue(group);
    let changed = null;
    for (const i of group) {
      const n = this.nodes[i];
      if (n.state === newState) continue;
      n.state = newState;
      (changed ??= []).push(i);
      for (const t of n.gates) {
        if (newState) this.turnTransistorOn(t); else this.turnTransistorOff(t);
      }
    }
    if (changed && this.recording) {
      this.currentSettle.groups.push({ pass, seed: node, cause, state: newState, group, links, changed });
    }
  }

  turnTransistorOn(t) {
    if (t.on) return;
    t.on = true;
    this.addRecalcNode(t.c1, t);
  }

  turnTransistorOff(t) {
    if (!t.on) return;
    t.on = false;
    this.addRecalcNode(t.c1, t);
    this.addRecalcNode(t.c2, t);
  }

  // chipsim's recalcHash dedupes within a pass; the first transistor to list a node is its cause.
  addRecalcNode(nn, t) {
    if (nn === this.ngnd || nn === this.npwr) return;
    if (this.nextCauses.has(nn)) return;
    this.nextList.push(nn);
    this.nextCauses.set(nn, t.index);
  }

  // chipsim getNodeGroup()/addNodeToGroup(): depth-first, in the same order, so the group's
  // order (which getNodeValue depends on) matches. `links` records how each member after the
  // first was reached: [member, from, transistor index]. The flow uses it to route the change
  // through the group.
  getNodeGroup(start) {
    const group = [], inGroup = new Set(), links = [];
    const add = (i, from, via) => {
      if (inGroup.has(i)) return;
      group.push(i); inGroup.add(i);
      if (from >= 0) links.push([i, from, via]);
      if (i === this.ngnd || i === this.npwr) return;
      for (const t of this.nodes[i].c1c2s) {
        if (!t.on) continue;
        // chipsim: if c1 matches take c2, then if c2 matches take c1 (so a transistor with both
        // ends on one node leads back to it, which the inGroup check then ignores).
        let other;
        if (t.c1 === i) other = t.c2;
        if (t.c2 === i) other = t.c1;
        add(other, i, t.index);
      }
    };
    add(start, -1, -1);
    return { group, links };
  }

  // chipsim getNodeValue(): ground wins, then power, then the first member in group order that
  // is pulled up, pulled down, or holding charge.
  getNodeValue(group) {
    if (group.includes(this.ngnd)) return false;
    if (group.includes(this.npwr)) return true;
    for (const nn of group) {
      const n = this.nodes[nn];
      if (n.pullup) return true;
      if (n.pulldown) return false;
      if (n.state) return true;
    }
    return false;
  }

  setHigh(name) {
    const n = this.nodes[this.node(name)];
    n.pullup = true; n.pulldown = false;
    this.recalcNodeList([n.num]);
  }
  setLow(name) {
    const n = this.nodes[this.node(name)];
    n.pullup = false; n.pulldown = true;
    this.recalcNodeList([n.num]);
  }

  allNodes() { return this.nodeIds.filter(n => n !== this.npwr && n !== this.ngnd); }

  // Run `fn` as one recorded settle: a wave started by one outside event (a clock edge, or the
  // memory driving the data pins).
  settle(kind, fn) {
    if (this.recording) {
      this.currentSettle = { kind, groups: [] };
      this.settles.push(this.currentSettle);
    }
    fn();
  }
}

// --- the chip and its bus ---------------------------------------------------------------------

// When memory answers a read. 'phi2': during φ2 of the cycle that put the address out, as a real
// 6502 system works; the chip latches it as φ2 ends. That gives the cascade its order: address
// out, a wait while RAM answers (offstage), data in. 'visual6502': at the start of the next φ1,
// as the visual6502 page does; simcheck uses it to compare with the reference.
export const BUS_TIMING = ['phi2', 'visual6502'];

export class Chip extends Sim {
  constructor(data, { busTiming = 'phi2' } = {}) {
    super(data);
    if (!BUS_TIMING.includes(busTiming)) throw new Error(`bus timing ${busTiming}?`);
    this.busTiming = busTiming;
    this.memory = new Uint8Array(0x10000);
    this.settles = [];
  }

  bits(name, n) {
    let v = 0;
    for (let i = 0; i < n; i++) if (this.isHigh(name + i)) v |= 1 << i;
    return v;
  }

  // macros.js initChip(): everything low and floating, RES held low, a few clocks to flush the
  // chip, then RES released and 18 half-steps (visual6502's count) to start the reset sequence.
  // The chip then needs several more cycles to read the reset vector.
  reset() {
    for (const nn of this.nodeIds) this.nodes[nn].state = false;
    this.nodes[this.npwr].state = true;
    for (const t of this.transistors) t.on = false;
    this.setLow('res');
    this.setLow('clk0');
    this.setHigh('rdy'); this.setLow('so');
    this.setHigh('irq'); this.setHigh('nmi');
    this.recalcNodeList(this.allNodes());
    for (let i = 0; i < 8; i++) { this.setHigh('clk0'); this.setLow('clk0'); }
    this.setHigh('res');
    for (let i = 0; i < 18; i++) this.halfStep();
  }

  // One half-step: clk0 toggles (the chip makes φ1 and φ2 from it), and memory answers.
  // clk0 falling starts φ1, when the chip puts out the cycle's address; rising starts φ2.
  halfStep() {
    const rising = !this.isHigh('clk0');
    if (this.busTiming === 'visual6502') {
      // macros.js halfStep(): reads served as clk0 falls, writes taken as it rises.
      if (!rising) {
        this.settle('clock', () => this.setLow('clk0'));
        if (this.isHigh('rw')) this.settle('data', () => this.writeDataBus(this.memory[this.bits('ab', 16)]));
      } else {
        this.settle('clock', () => this.setHigh('clk0'));
        if (!this.isHigh('rw')) this.memory[this.bits('ab', 16)] = this.bits('db', 8);
      }
      return;
    }
    if (rising) {
      this.settle('clock', () => this.setHigh('clk0'));
      if (this.isHigh('rw')) this.settle('data', () => this.writeDataBus(this.memory[this.bits('ab', 16)]));
    } else {
      // A write is taken as φ2 ends, before the edge lets the next cycle's address out.
      if (!this.isHigh('rw')) this.memory[this.bits('ab', 16)] = this.bits('db', 8);
      this.settle('clock', () => this.setLow('clk0'));
    }
  }

  // macros.js writeDataBus(): memory drives the data pins by pulling them up or down.
  writeDataBus(x) {
    const list = [];
    for (let i = 0; i < 8; i++) {
      const n = this.nodes[this.node('db' + i)];
      n.pulldown = !(x & 1); n.pullup = !!(x & 1);
      list.push(n.num);
      x >>= 1;
    }
    this.recalcNodeList(list);
  }

  snapshot() {
    const s = new Uint8Array(this.nodes.length);
    for (const nn of this.nodeIds) s[nn] = this.nodes[nn].state ? 1 : 0;
    return s;
  }

  // The status register. p4 and p5 aren't storage nodes (nodenames gives p5 as -1), so B and
  // the unused bit are reported as 1, as PHP would push them.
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

  // The chip's own timing state, read as visual6502's listActiveTCStates() does: the timing
  // nodes are active low; clock1/clock2 are the T0/T1 lines. Several can be active at once
  // (T0 overlaps T2 on two-cycle instructions), hence e.g. "T0+T2".
  tstate() {
    const lines = [['clock1', 'T0'], ['clock2', 'T1'], ['t2', 'T2'], ['t3', 'T3'], ['t4', 'T4'], ['t5', 'T5']];
    return lines.filter(([n]) => !this.isHigh(n)).map(([, t]) => t).join('+');
  }

  pins() {
    return {
      clk0: this.isHigh('clk0'), ab: this.bits('ab', 16), db: this.bits('db', 8),
      rw: this.isHigh('rw'), sync: this.isHigh('sync'), t: this.tstate(),
    };
  }
}

// --- running one instruction ------------------------------------------------------------------

// Where the harness puts its code. $0200 is clear of zero page and the stack.
export const ORG = 0x0200;
const NOP = 0xea;
// How many NOPs follow the instruction, so a short one runs on into something harmless.
export const NOP_TAIL = 8;
// The half-steps recorded past the end of an instruction (see runInstruction).
const OVERLAP = 3;

// Machine code that puts the registers and flags in the chosen state. PLP comes last but for a
// NOP, so the loads don't disturb the flags; its PHA/PLP pair leaves S where TXS set it.
function setupCode({ a = 0, x = 0, y = 0, p = 0x30, s = 0xff }) {
  return [
    0xa2, s,     // LDX #s
    0x9a,        // TXS
    0xa9, p,     // LDA #p
    0x48,        // PHA
    0xa9, a,     // LDA #a
    0xa2, x,     // LDX #x
    0xa0, y,     // LDY #y
    0x28,        // PLP
    // PLP's result lands a cycle into the next instruction (the overlap: see runInstruction),
    // so without this NOP the flags would change during the target's own fetch, and the page
    // would show them starting wrong.
    NOP,
  ];
}

// Run one instruction and record it, half-step by half-step.
//
// A cycle is φ1 then φ2. The recording starts at the φ1 of the target's opcode fetch (SYNC high,
// address = target) and runs OVERLAP half-steps into the next instruction (the NOP after it),
// marked `overlap`: the 6502 finishes an instruction's work while the next one is fetched (a
// load's result reaches A in the fetch's φ1; INX's reaches X a cycle later), so the cascade
// isn't over without them. They aren't counted as cycles, so `cycles` is the documented count.
//
// `bytes` is the instruction, `init` the registers before it, `mem` extra memory as
// {address: byte}. `sample(chip)`, if given, is called after every recorded half-step and its
// result kept as that step's `sample`.
//
// Returns the cycle count, the registers before and after, `memory` (RAM as it started), `initial` (every node's state just
// before the first recorded half-step), and one record per half-step: the pins and registers
// after it, the nodes that changed on it, and its `settles`, each a list of the group
// recalculations that changed something (see Sim.recalcNode).
// RAM as the instruction starts: zeroed, then the caller's bytes, then what the harness needs,
// which wins where they overlap (it is in RAM too): the setup code at ORG, the instruction after
// it, NOPs after that, and the reset vector pointing at ORG. Returns the image and the
// instruction's address. The page shows RAM's starting values from the same image.
export function memoryImage({ bytes, init = {}, mem = {} }) {
  const m = new Uint8Array(0x10000);
  for (const [a, d] of Object.entries(mem)) m[Number(a)] = d;
  const setup = setupCode(init);
  const target = ORG + setup.length;
  m.set(setup, ORG);
  m.set(bytes, target);
  m.fill(NOP, target + bytes.length, target + bytes.length + NOP_TAIL);
  m[0xfffc] = ORG & 0xff; m[0xfffd] = ORG >> 8;
  return { image: m, target };
}

export function runInstruction(chip, { bytes, init = {}, mem = {}, sample = () => undefined }) {
  const { image, target } = memoryImage({ bytes, init, mem });
  chip.memory.set(image);

  chip.recording = false;
  chip.reset();

  // One half-step, recorded.
  let prev = chip.snapshot();
  const step = () => {
    chip.recording = true;
    chip.settles = [];
    chip.halfStep();
    chip.recording = false;
    const now = chip.snapshot();
    const changed = [];
    for (const nn of chip.nodeIds) if (now[nn] !== prev[nn]) changed.push(nn);
    const initial = prev;
    prev = now;
    return { ...chip.pins(), regs: chip.regs(), changed, settles: chip.settles, sample: sample(chip), initial };
  };
  const isFetchStart = s => !s.clk0 && s.sync;

  // Run up to the φ1 of the target's fetch. Reset takes a few dozen half-steps and the setup
  // code about 40; the limit only catches a harness that never gets there.
  let s;
  for (let n = 0; ; n++) {
    s = step();
    if (isFetchStart(s) && s.ab === target) break;
    if (n > 2000) throw new Error(`never fetched the target at $${hex(target, 4)}`);
  }
  const initial = s.initial;
  const before = s.regs;
  // The setup code's PHA left P on the stack (at $0100 + S). Put RAM back as it was asked to be,
  // so an instruction that pulls from the stack finds the caller's bytes, not that leftover.
  // Nothing else has written: the setup code makes no other stores.
  chip.memory.set(image);

  // The longest documented instruction is 7 cycles, plus 1 for a page cross: 16 half-steps.
  // Twice that leaves room for illegal opcodes that jam (they'd hit this limit).
  const steps = [s];
  let cycles = 1;
  for (;;) {
    s = step();
    // The next fetch's φ1 ends the count, but the recording runs on: the 6502 overlaps an
    // instruction's last work with the next one. A register loads only during φ1, so INX's or
    // ADC's sum, made during the next fetch, lands in the φ1 after it. OVERLAP half-steps
    // cover that: the fetch's φ1 and φ2, and the φ1 that follows.
    if (isFetchStart(s)) {
      steps.push({ ...s, overlap: true });
      for (let k = 1; k < OVERLAP; k++) { s = step(); steps.push({ ...s, overlap: true }); }
      break;
    }
    if (!s.clk0) cycles++;
    steps.push(s);
    if (steps.length > 32) throw new Error('instruction never ended');
  }
  for (const st of steps) delete st.initial;
  return { target, cycles, before, after: s.regs, initial, steps, memory: image };
}

export function hex(v, w = 2) { return v.toString(16).toUpperCase().padStart(w, '0'); }
