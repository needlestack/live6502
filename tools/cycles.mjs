// The named cycle-count test (docs/DESIGN.md, "Testing"): run every case in the catalogue
// through the switch-level simulator and compare its cycle count, and the registers after it,
// with what the catalogue expects. A mismatch is a catalogue error or a harness error; both
// matter.
//
//   node tools/cycles.mjs
//
// Exit status 0 if every case passes, 1 otherwise.
//
// Two parts. First, every opcode in src/instructions.js with the page's default inputs, plus
// variants that cross a page (index = 1 against $10FF) and branches taken, not taken and
// crossing a page: the chip's count against the documented one (expectedCycles), and a cycle
// template that fits that count (else the panel would fall back to bare bus notes). Second, a
// few cases whose registers afterwards are checked too.

import { makeChip, runInstruction, hex } from './sim.mjs';
import { INSTRUCTIONS, DEFAULT_OPERANDS, DEFAULT_REGS, DEFAULT_MEM, bytesOf, formOf, expectedCycles,
  describeRun, branchTaken } from '../src/instructions.js';

// The two bytes either side of the $10FF/$1100 page boundary are distinct and non-zero, so the
// result shows which one was read, and Z can't be set by accident.
const PAGE_EDGE = { 0x10ff: 0x55, 0x1100: 0x66 };

const CASES = [
  { name: 'LDA #$42',              bytes: [0xa9, 0x42],       cycles: 2, after: { a: 0x42 } },
  { name: 'LDA $10FF,X  X=0',      bytes: [0xbd, 0xff, 0x10], cycles: 4, init: { x: 0 }, mem: PAGE_EDGE, after: { a: 0x55 } },
  { name: 'LDA $10FF,X  X=1 (+1)', bytes: [0xbd, 0xff, 0x10], cycles: 5, init: { x: 1 }, mem: PAGE_EDGE, after: { a: 0x66 } },
  { name: 'STA $0300  A=$5A',      bytes: [0x8d, 0x00, 0x03], cycles: 4, init: { a: 0x5a },  after: { a: 0x5a } },
  { name: 'INX  X=$7F',            bytes: [0xe8],             cycles: 2, init: { x: 0x7f },  after: { x: 0x80, p: 0xb0 } },
  { name: 'ADC #$01  A=$FF',       bytes: [0x69, 0x01],       cycles: 2, init: { a: 0xff },  after: { a: 0x00, p: 0x33 } },
];

const chip = makeChip();
let failures = 0;

// --- every opcode -------------------------------------------------------------------------------

const variants = [];
for (const ins of INSTRUCTIONS) {
  const operand = DEFAULT_OPERANDS[ins.mode] ?? 0;
  variants.push({ ins, operand, regs: DEFAULT_REGS, note: '' });
  if (['absx', 'absy', 'indy'].includes(ins.mode)) {
    const reg = ins.mode === 'absx' ? 'x' : 'y';
    variants.push({ ins, operand, regs: { ...DEFAULT_REGS, [reg]: 1 }, note: `${reg.toUpperCase()}=1` });
  }
  if (ins.kind === 'branch') {
    // Flip the tested flag so the branch goes the other way; and a backward offset from $020F
    // to $01FF, into the page below.
    const flip = { ...DEFAULT_REGS, p: DEFAULT_REGS.p ^ 0xc3 };
    const taken = branchTaken(ins, DEFAULT_REGS.p) ? DEFAULT_REGS : flip;
    variants.push({ ins, operand, regs: branchTaken(ins, DEFAULT_REGS.p) ? flip : DEFAULT_REGS, note: 'other way' });
    variants.push({ ins, operand: 0xf0, regs: taken, note: 'taken, -16' });
  }
}
const mem = a => DEFAULT_MEM[a] ?? 0;
let tableFails = 0;
const tally = new Map();
for (const v of variants) {
  const run = runInstruction(chip, { bytes: bytesOf(v.ins, v.operand), init: v.regs, mem: DEFAULT_MEM });
  const want = expectedCycles(v.ins, v.operand, v.regs, mem, run.target);
  const d = describeRun(v.ins, v.operand, run);
  const bad = [run.cycles !== want && `cycles ${run.cycles}, want ${want}`, d.generic && 'no template for that count']
    .filter(Boolean);
  tally.set(run.cycles, (tally.get(run.cycles) ?? 0) + 1);
  if (bad.length) {
    tableFails++;
    console.log(`FAIL ${hex(v.ins.op)} ${(formOf(v.ins) + ' ' + v.note).padEnd(24)} ${bad.join('; ')}`);
  }
}
console.log(`every opcode: ${variants.length} runs of ${INSTRUCTIONS.length} opcodes, ` +
  `${tableFails ? tableFails + ' failed' : 'all matched'} (by cycles: ` +
  `${[...tally].sort((a, b) => a[0] - b[0]).map(([c, n]) => `${c}:${n}`).join(' ')})\n`);
failures += tableFails;

// --- registers afterwards -----------------------------------------------------------------------

console.log('case                     bytes      cycles  want  regs after            result');
for (const c of CASES) {
  const r = runInstruction(chip, c);
  // The setup code must have left the registers as asked, or the case tests nothing.
  const setupBad = Object.entries(c.init ?? {}).filter(([k, v]) => r.before[k] !== v);
  const regsBad = Object.entries(c.after).filter(([k, v]) => r.after[k] !== v);
  const ok = r.cycles === c.cycles && !setupBad.length && !regsBad.length;
  if (!ok) failures++;
  const why = [
    r.cycles !== c.cycles && `cycles ${r.cycles}, want ${c.cycles}`,
    ...setupBad.map(([k, v]) => `setup ${k.toUpperCase()}=${hex(r.before[k])}, want ${hex(v)}`),
    ...regsBad.map(([k, v]) => `${k.toUpperCase()}=${hex(r.after[k])}, want ${hex(v)}`),
  ].filter(Boolean).join('; ');
  console.log(`${c.name.padEnd(24)} ${c.bytes.map(b => hex(b)).join(' ').padEnd(9)}  ${String(r.cycles).padStart(6)}  ${String(c.cycles).padStart(4)}  ` +
    `A=${hex(r.after.a)} X=${hex(r.after.x)} P=${hex(r.after.p)}  ${ok ? 'ok' : 'FAIL: ' + why}`);
}
console.log(failures ? `\n${failures} failed` : `\nall passed: ${variants.length} opcode runs, ${CASES.length} register cases`);
process.exit(failures ? 1 : 0);
