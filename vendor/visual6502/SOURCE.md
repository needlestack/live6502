# Vendored from visual6502

Copied unchanged from https://github.com/trebonian/visual6502 at commit
`d8ecc129b34e0eaf320e0400fcf33329475bdb1e` (2022-03-06, "fixup link to visual6502 wiki").
Do not edit these files; anything we need differently lives in our own code (see `tools/sim.mjs`).

| file | what | license (from its header) |
|---|---|---|
| `chipsim.js` | switch-level simulator: node groups, transistor switching, recalc passes | MIT, Brian Silverman, Barry Silverman |
| `nodenames.js` | names for significant nodes (pads, registers, buses, timing, PLA lines) | MIT, Brian Silverman, Barry Silverman, Ed Spittles, Segher Boessenkool |
| `segdefs.js` | die geometry: per-node polygons by layer; also the only source of the node list and pull-ups | CC BY-NC-SA 3.0, Greg James, Brian Silverman, Barry Silverman; www.visual6502.org |
| `transdefs.js` | transistors: name, gate, c1, c2, bounding box | **no header.** The repository README says only "note the various licenses and Copyright associated with each file". It is the same team's extraction of the same die, so treat it as CC BY-NC-SA 3.0 like `segdefs.js` |

`tools/sim.mjs` ports a few functions from `wires.js` and `macros.js` in the same repository
(MIT, Brian Silverman, Barry Silverman, Ed Spittles, Achim Breidenbach): `setupNodes`,
`setupTransistors`, `initChip`, `halfStep`, the bus read/write handlers, `readBits` and
`writeDataBus`. Those two files aren't vendored, because they draw to the DOM.
