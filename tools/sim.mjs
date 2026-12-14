// Node's way in to the simulator: load the vendored chip data and build a Chip from src/sim.js,
// the same code the page runs.
//
// The data files are classic scripts that each define one global (`var segdefs = [...]`), so
// they run in a vm context and we take the globals from it.

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { Chip } from '../src/sim.js';

export { Chip, runInstruction, hex, ORG } from '../src/sim.js';

const VENDOR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'vendor', 'visual6502');

let data = null;
export function chipData() {
  if (data) return data;
  const g = vm.createContext({});
  for (const f of ['nodenames.js', 'segdefs.js', 'transdefs.js']) {
    vm.runInContext(fs.readFileSync(path.join(VENDOR, f), 'utf8'), g, { filename: f });
  }
  data = { nodenames: g.nodenames, segdefs: g.segdefs, transdefs: g.transdefs };
  return data;
}

export function makeChip(options) { return new Chip(chipData(), options); }
