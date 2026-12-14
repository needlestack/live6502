// Print a cascade's shape: per half-step, how many wires change, how many of those the output
// filter keeps, and when its waves start and settle at speed 1. For tuning FLOW by numbers
// before judging it by eye; not a test.
//
//   node tools/cascade.mjs BD FF 10 x=01

import { makeChip, runInstruction, chipData, hex } from './sim.mjs';
import { Geometry } from '../src/geometry.js';
import { buildCascade } from '../src/cascade.js';

const args = process.argv.slice(2);
const bytes = args.filter(a => !a.includes('=')).map(a => parseInt(a, 16));
const init = Object.fromEntries(args.filter(a => a.includes('=')).map(a => [a[0], parseInt(a.slice(2), 16)]));
if (!bytes.length) { console.error('usage: node tools/cascade.mjs <hex bytes> [x=01 ...]'); process.exit(1); }

const chip = makeChip();
const run = runInstruction(chip, { bytes, init, mem: { 0x10ff: 0x55, 0x1100: 0x66 } });
const geom = new Geometry(chipData().segdefs);
const t0 = performance.now();
const c = buildCascade(chip, run, geom);
const ms = performance.now() - t0;

const kept = new Set(c.nodes.filter(n => n.functional).map(n => n.node));
console.log(`${bytes.map(b => hex(b)).join(' ')}: ${run.cycles} cycles, ${c.events.length} changes on ${c.nodes.length} wires; ` +
  `${kept.size} wires kept by the output filter. Built in ${ms.toFixed(0)} ms. Duration at speed 1: ${c.duration.toFixed(1)} s`);
const over = c.halfSteps.filter(h => h.overrun);
console.log(over.length ? `OVERRUN: half-steps ${over.map(h => h.index).join(', ')} take longer than the half-period (${c.halfPeriod} s)`
  : `Every half-step fits the half-period (${c.halfPeriod} s); the slowest takes ${Math.max(...c.halfSteps.map(h => h.tEnd - h.tStart)).toFixed(2)} s.`);
console.log('');
console.log(' hs  cyc ph  T-state   start    end   wires  kept   settles');
for (const h of c.halfSteps) {
  const evs = c.events.filter(e => e.tStart >= h.tStart && e.tStart <= h.tEnd);
  const wires = new Set(evs.map(e => e.node));
  const k = [...wires].filter(n => kept.has(n)).length;
  const settles = h.settles.map(s => `${s.kind} ${s.tStart.toFixed(2)}–${s.tEnd.toFixed(2)}`).join(', ');
  console.log(`${String(h.index).padStart(3)}  ${(h.overlap ? '(+)' : String(h.cycle)).padStart(3)} φ${h.phase}  ${h.tstate.padEnd(7)} ${h.tStart.toFixed(2).padStart(6)} ${h.tEnd.toFixed(2).padStart(6)}  ${String(wires.size).padStart(5)} ${String(k).padStart(5)}   ${settles}`);
}
