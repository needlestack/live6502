// The named equivalence test: our instrumented port (src/sim.js) against visual6502's own
// chipsim.js (vendored, unchanged; tools/reference.mjs). Both chips get the same memory and
// the same clocking, and every node's state is compared after every half-step. Any difference
// is a bug in the port: the port must change only what is recorded, never what the chip does.
//
//   node tools/simcheck.mjs
//
// Exit status 0 if every half-step of every program matches, 1 otherwise. Both use
// visual6502's bus timing here, since the reference has only that one.

import { makeChip, hex } from './sim.mjs';
import { Chip as Reference } from './reference.mjs';

// Each program runs from $0200 after reset, for HALF_STEPS half-steps. Between them they cover
// loads, stores, the ALU with carry and decimal mode, page crossings, branches taken and not, the
// stack, and a subroutine call.
const HALF_STEPS = 400;
const PROGRAMS = {
  'loads and page crossing': [0xa9, 0x42, 0xa2, 0x01, 0xbd, 0xff, 0x10, 0xac, 0x00, 0x11, 0xea],
  'store and read back':     [0xa9, 0x5a, 0x8d, 0x00, 0x03, 0xa9, 0x00, 0xad, 0x00, 0x03, 0xea],
  'ALU, carry, decimal':     [0x18, 0xa9, 0xf0, 0x69, 0x20, 0x38, 0xe9, 0x01, 0xf8, 0xa9, 0x19, 0x69, 0x01, 0xd8, 0x0a, 0x6a, 0xea],
  'branches and loop':       [0xa2, 0x03, 0xca, 0xd0, 0xfd, 0xf0, 0x00, 0xea],
  'stack and subroutine':    [0xa9, 0x77, 0x48, 0xa9, 0x00, 0x68, 0x20, 0x20, 0x02, 0xea, 0x4c, 0x09, 0x02],
};
// The subroutine for 'stack and subroutine': INX; RTS at $0220.
const EXTRA = { 0x0220: 0xe8, 0x0221: 0x60, 0x10ff: 0x55, 0x1100: 0x66 };

let failures = 0;
const ours = makeChip({ busTiming: 'visual6502' });
const ref = new Reference();
for (const [name, code] of Object.entries(PROGRAMS)) {
  for (const chip of [ours, ref]) {
    chip.memory.fill(0);
    chip.memory.set(code, 0x0200);
    for (const [a, d] of Object.entries(EXTRA)) chip.memory[Number(a)] = d;
    chip.memory[0xfffc] = 0x00; chip.memory[0xfffd] = 0x02;
  }
  ours.reset(); ref.reset();
  let bad = compare(ours, ref);
  let step = 0;
  while (bad === null && step < HALF_STEPS) {
    ours.halfStep(); ref.halfStep();
    step++;
    bad = compare(ours, ref);
  }
  // Identical states would also come from two chips that never ran, so show where they got
  // to, and check memory matches too (stores happen in the harness, outside the node states).
  const pc = ours.bits('pch', 8) << 8 | ours.bits('pcl', 8);
  if (bad === null && ours.memory.some((v, i) => v !== ref.memory[i])) bad = ['memory'];
  if (bad === null) {
    console.log(`ok    ${name}: ${HALF_STEPS} half-steps, every node matches; PC=$${hex(pc, 4)} A=$${hex(ours.bits('a', 8))}, $0300=$${hex(ours.memory[0x300])}`);
  } else {
    failures++;
    console.log(`FAIL  ${name}: after half-step ${step}, ${bad.length} nodes differ, e.g. ${bad.slice(0, 8).join(' ')}`);
  }
}
console.log(failures ? `\n${failures} failed` : '\nall matched');
process.exit(failures ? 1 : 0);

// The nodes whose states differ, or null if none do.
function compare(a, b) {
  const sa = a.snapshot(), sb = b.snapshot();
  const bad = [];
  for (const nn of a.nodeIds) if (sa[nn] !== sb[nn]) bad.push(nn);
  return bad.length ? bad : null;
}
