// Print a half-step trace of one instruction: the pins, the registers, and how many nodes
// changed on each half-step, both in total and with the background (what a NOP also changes on
// that clock phase) taken out.
//
//   node tools/trace.mjs A9 42                 LDA #$42
//   node tools/trace.mjs BD FF 10 x=1          LDA $10FF,X with X = 1
//   node tools/trace.mjs BD FF 10 x=1 --pla    ...and list the PLA lines that are high per half-step
//
// Register settings: a= x= y= s= p= (hex).

import { makeChip, runInstruction, hex } from './sim.mjs';

const args = process.argv.slice(2);
const bytes = [], init = {};
let showPla = false;
for (const a of args) {
  if (a === '--pla') showPla = true;
  else if (/^[axysp]=/.test(a)) init[a[0]] = parseInt(a.slice(2), 16);
  else bytes.push(parseInt(a, 16));
}
if (!bytes.length) { console.error('usage: node tools/trace.mjs <hex bytes> [a=.. x=..] [--pla]'); process.exit(1); }

const chip = makeChip();

// The background, per clock phase: the nodes that change on every half-step of that phase while
// a NOP runs (its fetch, its second cycle and the next fetch's φ1). Index 0 is φ1, 1 is φ2.
const nop = runInstruction(chip, { bytes: [0xea] });
const bg = [null, null];
for (const s of nop.steps) {
  const k = s.clk0 ? 1 : 0;
  const set = new Set(s.changed);
  bg[k] = bg[k] ? new Set([...bg[k]].filter(n => set.has(n))) : set;
}

// PLA output lines are named "op-..." (a few "x-op-..."); sample which are high on each step.
const plaNames = Object.entries(chip.names).filter(([k, v]) => /^(x-)?op-/.test(k) && v >= 0);
const r = runInstruction(chip, {
  bytes, init,
  sample: c => plaNames.filter(([, v]) => c.nodes[v].state).map(([k]) => k),
});

console.log(`${bytes.map(b => hex(b)).join(' ')} at $${hex(r.target, 4)}: ${r.cycles} cycles`);
console.log(`before  A=${hex(r.before.a)} X=${hex(r.before.x)} Y=${hex(r.before.y)} S=${hex(r.before.s)} P=${hex(r.before.p)}`);
console.log(`after   A=${hex(r.after.a)} X=${hex(r.after.x)} Y=${hex(r.after.y)} S=${hex(r.after.s)} P=${hex(r.after.p)}`);
console.log(`background: ${bg[0].size} on φ1, ${bg[1].size} on φ2 (of ${chip.nodeIds.length} nodes)`);
console.log('');
console.log('(+) overlaps the next instruction, where the result lands; not counted as a cycle.');
console.log(' hs cyc  ph  T-state  AB    DB  rw sync   A  X  Y  P   changed  minus bg');
let cyc = 0;
r.steps.forEach((s, i) => {
  if (!s.clk0 && !s.overlap) cyc++;
  const k = s.clk0 ? 1 : 0;
  const own = s.changed.filter(n => !bg[k].has(n)).length;
  const c = s.overlap ? '(+)' : String(cyc);
  console.log(`${String(i).padStart(3)} ${c.padStart(3)}  ${s.clk0 ? 'φ2' : 'φ1'}  ${s.t.padEnd(7)}  ` +
    `${hex(s.ab, 4)}  ${hex(s.db)}  ${s.rw ? 'R' : 'W'}  ${s.sync ? ' * ' : '   '}  ` +
    `${hex(s.regs.a)} ${hex(s.regs.x)} ${hex(s.regs.y)} ${hex(s.regs.p)}  ` +
    `${String(s.changed.length).padStart(7)}  ${String(own).padStart(8)}`);
  if (showPla) console.log(`        PLA: ${s.sample.join(' ') || '(none)'}`);
});

