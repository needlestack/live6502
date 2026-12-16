# live6502: watching one 6502 instruction cascade through the die

*Design document, started 2026-12-04. The next session starts here.*

## Status (2026-12-16)

**Live** at https://needlestack.github.io/live6502/ (GitHub Pages, served from `main`), from
https://github.com/needlestack/live6502. All 151 documented instructions, changeable inputs,
the intro, the info panel, the wind chimes, and phone layouts are built. `git log` and
`docs/REWRITES.md` are the record from here on; the log below is the build as it happened,
session by session, and its "next" lists are history, not a plan.

**Running it:** `python3 tools/serve.py` (http.server that makes the browser revalidate: plain
http.server let Chrome mix cached and new modules), then http://127.0.0.1:8650/.

**Next:**
- The pattern-built texts in `src/glossary.js` `describeName` (control lines, register bits,
  buses, PLA rows, timing steps, pins), in the voice of `docs/REWRITES.md`.
- Ideas offered but not built: clickable register bits (as the flag letters are), an opening
  sentence of its own for each flag, and a recording mode that hides the controls for video.
- Feedback from people trying it.

## Build log (2026-12-04 onward)

### Session 1 (2026-12-04)

**Done and seen by the user** ("this is incredible to watch"): milestones 1–4 and much of 5.
- The simulator (`src/sim.js`, our port of chipsim, checked by `tools/simcheck.mjs`) runs live
  in the page; `tools/cycles.mjs` checks cycle counts and results. Both pass.
- The flow over the die (`src/cascade.js`, `src/flow.js`), the output filter, the clock pulse,
  the layer toggles, six preset instructions, playback, the step counter, the URL hash.
- The package (`src/package.js`): pins, nested lead frame, address/data/clock/RAM blocks.
  Built and screenshotted at the end of the session; **the user hasn't reacted to it yet.**

**Next, in rough order:**
1. The user's verdict on the package view; expect layout tuning.
2. The full instruction list (milestone 5), replacing `PRESETS` in `src/main.js`, with the
   catalogue growing in `tools/cycles.mjs`.
3. Changeable inputs: operand, registers, flags (milestone 6).
4. Ideas raised but not built: a switch to show the silenced work dimly ("how much the chip
   throws away"); clicking a pin to select its node; distance along the wire instead of a
   circle within each polygon.

**Session 2 (2026-12-04), the package view reworked** (the user: "good conceptually, but
we're going to adjust before proceeding"):
- **RAM is one block below the package.** Every address line, every data line and R/W runs to
  it as a board trace, crossing-free (the topmost pin on a side takes the outermost lane). It
  shows the address as it arrives bit by bit, the data, and what it is doing. The separate
  address and data blocks are gone.
- **The clock runs in Hz, on a fixed tick.** Every half-step now lasts `FLOW.halfPeriod` (12 s
  of flow), as on a real chip: the slowest settle (9.9 s) must fit, and
  `tools/cascade.mjs` flags an overrun. The selector offers 0.05–2 Hz and 1 MHz (real: jumps to
  the end); 0.1 Hz is the default, about the old 2×. Hash key `hz`.
- **The clock block is an oscilloscope** (the user's idea): φ0 scrolls past a read head, with
  the φ1 and φ2 the chip makes from it below, so the next edge can be seen coming.
- **Signals cross the board:** `leadTime` (bond wire) and `boardTime` (trace) are in `FLOW`.
  The clock edge leaves the clock on the tick and reaches the pad a trip later; a read waits
  two trips plus `ramAccess`.
- **The areas layer** (`src/areas.js`): the register columns, ALU, ABH strip and decode PLA
  as boxes, the flags as a dashed region, "random control logic" as a label (briefly "assorted"; "random" is the real name). Measured from the
  chip data when the page loads (bounding boxes of named wires, or of the transistors they
  touch), not drawn by hand. A switch in the Layers menu (hash `off=areas`). Clicking a wire
  also names the area it was clicked in (not for a node selected through the hash).
- **Then (same session):** the "half-step N of 9" counter is gone. The scope shows only φ0,
  its halves labelled φ1 and φ2 (the user: the three waves told an observer nothing more).
  RAM shows a sweeping clock face while it works out a read. **Skip idle** (a checkbox, hash
  `skip=1`): once a half-step's waves settle, playback rushes to the next edge in 0.35 s.
  Autoplay was broken by the Hz change (reading the hash rewrote it with `t=0`); fixed.
- **Safari pan bug** (the user: at full zoom a drag sticks, then jumps): not reproduced in
  headless Chrome (17 ms frames). Likely Safari filling the whole die's paths at 200x. The
  backdrop and the flow now draw only what's in view once the window shows under a quarter
  of the die. **Unverified in Safari:** Safari's "Allow remote automation" (Settings →
  Developer) is off, so it can't be driven from here.
- **Safari:** the culling helped (the user could zoom further than ever); short freezes remain
  when there's a lot to draw. Set aside by the user for now.
- **Info panel** (`src/glossary.js`): clicking the die opens a column beside it (the die
  resizes) with the wire's name expanded, a plain description, its level now, and the area it
  was clicked in. Covers power and ground, every area, the register and flag bits, pins, buses,
  the dpc control lines (a table) and the PLA rows (`op-...`, generic). Other named signals say
  "no plain description yet".
- **Register contents on the die** (part of the areas layer): A, X, Y, S, PCL, PCH bit by bit in
  their cells, the hex value over each label, the flag letters on their cells. A bit turns over
  when its wave has crossed the wire (`levelAt` in `src/cascade.js`) and flashes. The hidden
  latches (ABL, ABH, data, ALU) are left off.
- **Then (same session):** power and ground light all their islands again (the user: it shows
  they're one connection; the panel says why they look separate). With the areas layer on, a
  click on an area's title or value, or inside its box, opens the area's panel: what it does
  and what it holds now, each byte as bits with their worths, then binary → hex → decimal,
  with a short "reading the numbers". Hidden latches (ABL, ABH, data, ALU inputs and result,
  the instruction register under the PLA) show there too. Hash key `area`. "Random control
  logic" is now "assorted control logic" (the user read "random" as a random number generator).
- **The panel is permanent** (the user): the selected part on top (or a hint), and below it
  "This instruction": what it does and its cycles, the current one marked, from
  `src/instructions.js` (the presets moved there, with notes written from `tools/trace.mjs`).
  RAM and the clock are clickable too (amber outline; hash `part=ram|clock`): RAM shows its
  address, data and status (`Package.ramState`, shared with its block) and the bytes this
  instruction touches; the clock its rate, phase and time to the next edge.
- **Bug found by it:** INX and ADC never changed X or A on screen. A register loads only in φ1,
  so their result lands a full cycle into the next instruction; the recording stopped at the
  next fetch's φ1. It now runs `OVERLAP` = 3 half-steps on (`src/sim.js`), and
  `tools/cycles.mjs` has STA, INX and ADC cases (all 6 pass).

- **Every instruction, with the user's inputs** (milestones 5 and 6; the user: instructions
  "without values because the values will be entered below"). `src/instructions.js` now holds
  all 151 documented opcodes (grouped in the list), with a plain description per mnemonic and per
  addressing mode. The cycle notes are templates per mode and length (page crossed, branch
  taken), filled from the run's own bus and inputs; `describeRun` also says what landed in each
  cycle and in the overlap. `tools/cycles.mjs` runs every opcode (199 runs with page-cross and
  branch variants) against the documented counts, and checks a template fits each.
- **The bar is the inputs:** operand (named by mode: value, address, offset, pointer), A X Y S P
  (live while playing; click to see and type the starting value as $2A, %00101010 or 42; Enter
  runs it again), flag letters, PC/AB/DB live. Each name selects its area on the die (switching
  the areas layer on, panning to it if off screen). **RAM list** beside the bar: zero except the
  bytes set (editable, × to clear, add row, clear all) and every byte the instruction touches
  (tagged by cycle; the harness's own bytes read-only), live values, the row lit while on the bus.
  Hash: `ins` is now the opcode in hex; `op`, `A X Y S P` (capitals: x and y are the view),
  `mem=10FF:55,...` where they differ from the defaults.
- **Harness fixes found by it:** the setup code's PHA left P on the stack (RAM is now put back
  after setup, `memoryImage` in `src/sim.js`); PLP's result landed during the target's fetch, so
  the flags started wrong (a NOP now follows it: the program starts at $020E). 0s on the die are
  brighter (the user: nearly invisible among the traces).

**The user's four notes, done (2026-12-06):**
- **RAM wiring:** all sixteen address lines enter RAM on the left; A12-A15 leave the right side's
  bottom pins and cross under the package (nested so nothing crosses). Data and R/W enter on the
  right. The address readout sits under the address lines, the data under the data lines, and
  the waiting clock face in the middle.
- **Assorted control logic is a block** over the band between the datapath and the PLA, edge to
  edge (the flags region inside it wins clicks, being smaller). Its bottom edge follows the zoom
  to stay above the register values. Its panel lists ten parts (`KEY_PARTS` in
  `src/glossary.js`: the T0 step line, ONEBYTE, the ALU's carry in, decimal adjust, interrupt
  and reset going, vector select, ready, a control-line driver), each a button that lights its
  wire; chosen because the transistors driving them sit in the band, and the checkable claims
  were checked in the simulator (SBX fires for TAX, INX, LDX; ONEBYTE for one-byte opcodes;
  carry in for INX, INY, SBC with C; DAA only for ADC in decimal). `branch-back` was dropped:
  it never changed, even in a backward branch.
- **The register values sit on one line** (the user's design, replacing the staircase): X's
  value centred over X, Y's and S's set out either side of it, a leader line from each value
  to its column, the same at every zoom. The RAM block has a key (lit = 1, dim = 0; amber the
  chip sends, cyan RAM sends), and the RAM list marks bytes set but untouched ("set · not used
  here").
- **Zoom out stops at "everything shown"** (`MIN_ZOOM` 1 in `src/die.js`), and the view's centre
  is clamped so the content can't be panned out of the window.

**Controls (2026-12-06):** an edit (instruction, operand, register, RAM, clear) runs the
instruction again but leaves it paused at the start, so the notes can be read first (the page
still autoplays when it opens). The RAM list is two groups: Data (the user's, clear all applies)
and Program (the page's, read-only). Skip idle is on by default (hash `skip=0` turns it off).
0.01 Hz added. Ticks under the slider mark each cycle's start (and the overlap's). With the
slider focused, ← → creep by its step and jump idle stretches when skip idle is on; otherwise
they jump edge to edge. Space is play/pause everywhere except in a box being typed in.

**RAM block (2026-12-06):** labelled "RAM – 64 KB", large, centred above the waiting clock. The
data lines are coloured as one bus by who last drove it (`Package.dataDriver`: the 6502 from a
write's φ2, RAM from when it answers a read); per-line colouring had shown impossible mixes. The
readout and its arrow follow the same rule. The key is split: "from the 6502, always" and lit/dim
under the address, amber/cyan under the data. Naming (the user, 2026-12-06): "CPU" for the processor's role (sends, reads, drives,
"Click any part of the CPU"); "6502" only where it's about this design (addresses low byte first,
the read-modify-write quirk, the JMP indirect bug, JSR parking a byte in S); "chip" for physical
parts ("chip components"), chips in general ("a chip's top speed", "chip designers") and
visual6502's credit line.

**Pins (2026-12-06):** every pin is clickable by its leg, its number and name, its bond wire or
its board trace (`Package.pinAt`); hash `pin=N`. The panel: what it does (glossary `PINS`),
which way it goes, its level now, active-low, and where it leads or what it's held at here. The
selection traces its whole run in amber and fills its wire on the die. The leads inside the
body (finger to leg) are now drawn, faint, under the pin names (the user).
**Fixed:** the die only re-measured on window resize, so when the bar below grew the picture
was squashed ~9% vertically and clicks landed off (worst near the bottom). `Die` now uses a
ResizeObserver on the canvas.
**Built (2026-12-13):** RAM's waiting light is steady (no pulse or ticking dots: not timed to
anything real, the user); the clock face is its only motion. Cycle notes in the user's two-part
structure (REWRITES.md, 6). Tooltips in the instruction panel (`src/tips.js`, REWRITES.md, 7):
addresses, bytes, the opcode, the instruction, and parts' names (clickable). `BLOCK_INFO` (RAM,
clock) moved to `src/glossary.js` so the tooltips can use it.
Then trimmed (REWRITES.md, 8): instruction descriptions in the user's shape (`aboutOf`: `does`,
the mode's one-sentence `about`, `more`), no "With these inputs" line, shorter notes, tooltips on
first mentions only. "Random control logic" is back (the real name; "assorted" was ours).
**The panel shows one thing** (the user, 2026-12-13: parts and the instruction together was too
much): the selection, or with nothing selected, the instruction (no ×: the history replaces it). Esc, a click on empty
die or a new instruction shows the instruction. ← and →, top right, step through what it has
shown (`trail` in `src/main.js`), selecting each again on the die; like a browser, something new
after going back drops what was ahead. Changing the instruction isn't a step of its own.
**Address lines and data lines** are selectable as groups (`part=address`, `part=data`). With
the areas layer on they're drawn as areas (`drawBuses` in src/areas.js): boxes round their pins
on the CPU, labelled, and round where they enter RAM; orange when selected. A click inside a
box selects the group, over the pins under it (the user; areas off, or outside a box, for the
pins). Also AB or DB in the bar, the words in a note, or the link in a pin's panel.
The panel shows the value on them now, and for data who sets them.
**Controls have tooltips** (the user): their title attributes, after 2 s resting still on one
(the user), in the panel's tooltip style (moved to data-tip on hover so the browser's own doesn't show too).
**Intro** (the user, 2026-12-13; `src/intro.js`, #intro in index.html, pictures in
assets/intro with CREDITS.md). The first time in a browser (localStorage `live6502.introSeen`),
after the start click (so the pad plays under it): one line at a time, scroll-driven, each
brightening at the middle of the screen over a dark picture drifting slower (parallax), soft-
edged. At "Welcome" the black falls away onto the live chip; scrolling on starts it. "skip
intro" link. Pictures darkened in CSS (the Evan-Amos product shots also as -dark.jpg files,
white background knocked out, made in headless Chrome). With no instruction in the URL, the
page starts on LDA $10FF,X with X = 1.
ⓘ beside the first three lines opens a card (the team, the launch, the 6502 family table).
**Each instruction has its own key** (the user: changing it should sound different;
`keyOf` in src/chimes.js): its group picks the mode (loads phrygian, arithmetic lydian...), its
place in the group the chord progression (offset 3 per group), its addressing mode the key note
(abs,X on A). A new instruction re-keys the chimes; the pad cross-fades into the new key.
**Start screen** (the user, 2026-12-13; a stand-in for a splash page to come): the page waits
greyed out behind one ▶; clicking it (or space, Enter) turns the sound on and plays. A browser
only allows sound after a click.
**Pad and room** (`src/sound.js`, the user: atmospheric, never static, keeps the chimes
consonant; the user may write their own piece later, this is ours first). A generated reverb
(4.5 s, stereo, darkening tail) that the chimes go into too; a pad of four PWM pulse voices
(saw minus delayed saw, the delay swept), detuned pairs, through a drifting low-pass. It plays
the clock's chord (Chimes.chordAt) but changes at most every 3 s, cross-fading; left alone it
re-voices every 9-15 s and a single note rises out every 7-16 s. Chord tones and fourths only.
Runs whenever the sound is on, playing or paused. When the instruction isn't playing (done
or paused) the chords keep moving by themselves at a quarter of their playing pace (one every
two cycles, at least HOLD apart), silently: the clock's note plays only while the clock runs
(the user). The rising single note ("call")
steps its pulse width and a resonant filter through short tables, GoatTracker style, at four
steps a clock cycle, folded by octaves into 3-12 steps a second (`tickRate`). Each call picks a character
(CHARACTERS: resonance and the two tables) and a pace (PACES: the tick, double, or still) afresh.
The clock's bass is a pulse sweeping thin and bright to square and dark through a resonant
low-pass, with a sine an octave under it (`Chimes.bass`; the user: deep and strong).
**Shimmer:** every wave, as it reaches each area of the die it crosses (again after REARM, a
tenth of a half-step, for later waves), a tiny sine blip
on one of the chord's tones, high up, rising left to right across the die and panned where the
area is (score voice `area`). In the areas that hold bytes (registers, latches, the ALU), a
blip instead for every bit as it flips (voice `bit`), climbing the scale from the area's tone by
bit, so a value changing is a quick run (the user: mirror the datapath's energy). The call can also sit in the middle register. Clock and pad were
turned down a little so the address and data chimes lead (the user). Chimes gained a 2.76× partial and stereo
spread by bit.
**Sound: wind chimes** (the user, 2026-12-13; `src/chimes.js`, the ♪ button). Triangle waves
played from a score built per run (`buildScore` in main.js): φ0 changing, up or down, strikes
a bass note, the root of the next chord in a progression (i ♭II iv i v° iv ♭II i in A phrygian). Once a
cycle the whole address is strummed (its 1 bits, bit 0 first) on that chord's tones, the high
byte an octave below the low; once a cycle the data byte is strummed on the scale an octave
up; A, X and Y strum their new value an octave above that. Whole values, not only the lines
that flip: the CPU drives every line every cycle (the user found flips alone too sparse). Knobs
at the top of chimes.js. Only while playing forward. `window.live6502.renderSound()` renders a
run offline for tools, `.score()` lists it (the WAVs shown to the user).

**The user's rewrites** are logged in `docs/REWRITES.md` (where, before, after, what was
checked), with what they say about the voice. Keep logging each one: the user may ask for the
rest of the text to be tuned to match them. Their words go in as written, checked for accuracy.

**The user's stance on accuracy** (2026-12-04): "none of this has to be simulator accurate. it
just needs to give a feel. this is a toy for the curious hobbyist, not an engineering tool. So
we'll bend to make the visuals and concepts stand out, rather than be slavishly devoted to
accuracy. But it should give the correct ideas about what's happening."

**Screenshots** (how the user is shown results): headless Chrome against the running server,
with the frame chosen by the URL hash, e.g.
`"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu
--hide-scrollbars --force-device-scale-factor=2 --window-size=1400,1000
--virtual-time-budget=6000 --user-data-dir=<a fresh temp dir> --screenshot=out.png
"http://127.0.0.1:8650/#ins=0&t=10.4"`. Delete the profile dir afterwards: the disk was
nearly full this session (Finder's free space counts purgeable snapshots; `df` showed ~140 MB).
Hash keys: `ins` (preset), `t` (time, pauses), `x`,`y`,`z` (view), `node`, `off` (hidden
materials, e.g. `off=metal,poly`).

## The idea, in the user's words

> I'd love to see a list of 6502 instructions, and when you click, it shows a cascade through the
> die, everything else grayed out, so you see what a set of inputs does in slow motion.

The origin: a conversation about the 6502 "using addresses as numbers". Indexed addressing borrows
the ALU to add the index, and a page crossing costs a cycle while it fixes the high byte. From
there it went to how astonishing it is that the chip was designed by hand. Visual 6502 shows the
whole chip lit at once; this project shows **one instruction at a time, in isolation**.

## What it is

A web page with three parts:

1. **An instruction list.** All 151 documented opcodes, grouped: loads/stores, transfers,
   arithmetic and logic, shifts, increments, compares, branches, jumps and calls, stack, flags.
   Later, perhaps, the illegal opcodes, as a curiosity: they come from the hand-designed decode
   PLA matching patterns nobody planned for.
2. **The die.** The real 6502 layout, drawn in grey. Clicking an instruction plays its execution
   in slow motion, **as a flow, not in steps** (see "Flow, not steps" below): the change runs
   along the traces like water through a pipe, from the decode PLA, through the control logic,
   to the registers, the ALU and the buses. One instruction unfolds as a cascade over a few
   seconds, and the speed can be turned up or down.
3. **A timeline.** Continuous time, a few seconds for the whole instruction, marked with its
   cycles (T0, T1…) and clock phases (φ1/φ2) as landmarks, not as stops. Play, pause, scrub and a
   speed control. Beside it: the address bus, the data bus, the registers
   and the flags at each step, and which PLA decode lines are active.

**The inputs can be changed:** the operand, the registers and the flags before the instruction.
That shows what a different set of inputs does. For example, `LDA $10FF,X` with X = 0 against
X = 1 shows the page-crossing fix-up cycle appear. A branch can be taken or not taken, and can
cross a page.

## Sources and licenses

From github.com/trebonian/visual6502 (the visual6502.org JSSim, 6502 revD):

| file | what | license |
|---|---|---|
| `chipsim.js` | the switch-level simulator: nodes, transistors, half-step evaluation | MIT (Brian Silverman, Barry Silverman) |
| `macros.js`, `wires.js` | the page code: chip setup, memory, stepping, drawing | MIT; not vendored (they use the DOM), the few functions we need are ported into `tools/sim.mjs` |
| `segdefs.js` | the die geometry: per-node polygons, by layer | **CC BY-NC-SA 3.0** (Greg James, Brian Silverman, Barry Silverman; www.visual6502.org) |
| `transdefs.js` | the transistors: gate, c1, c2, bounding box | **no header**; treated as CC BY-NC-SA 3.0, like `segdefs.js` |
| `nodenames.js` | names for the significant nodes (registers, buses, PLA lines, clocks) | MIT (Brian Silverman, Barry Silverman, Ed Spittles, Segher Boessenkool) |

Vendored at commit `d8ecc12` (2022-03-06); see `vendor/visual6502/SOURCE.md`.
**The node list itself comes from `segdefs.js`:** a node exists if it has a polygon, and its
pull-up flag is stored on its polygons. So even the headless simulator loads the CC BY-NC-SA
geometry.

**Consequences:**
- Vendor the files unchanged in `vendor/visual6502/`, with their headers and a note of the
  commit they came from.
- Credit "Greg James, Brian Silverman, Barry Silverman — www.visual6502.org" on the page itself.
- Anything published that includes the chip data is non-commercial and under the same license.
  The site is free, so this is fine; it would matter only if it were ever sold or bundled
  with something that is.
- Our own code is MIT (`LICENSE`, which also names the vendored data's and the photos'
  licenses).

## Architecture

**No build step:** a static page with plain ES modules, served locally (`python3 -m http.server`).
The vendored scripts load as classic scripts; they use globals.

### The simulator

- Use `chipsim.js` as it is. It keeps the state of every node; a half-step (`halfStep()` in the
  page code) toggles the clock and settles the network.
- **The harness** sets up memory, then resets the chip; the 6502 needs a handful of cycles with
  RES low before it starts. It runs a setup program that puts the registers and flags in the
  chosen state, then the instruction under study, then a `NOP`.
- **Instruction boundaries come from the chip's own SYNC pin**, which is high on an opcode fetch.
  A cycle is φ1 then φ2 (the address changes when clk0 falls). The recording runs from the φ1
  of the target's fetch to the φ1 of the next fetch inclusive. That last half-step is the
  overlap: a load's result reaches its register there. It isn't counted as a cycle.
- **Timing states** come from the chip's timing nodes (`clock1` = T0, `clock2` = T1, `t2`…`t5`,
  all active low), as visual6502's `listActiveTCStates()` reads them. T0 and T2 can be active
  together (on two-cycle instructions), so the counter shows e.g. "T0+T2".
- **Memory** is the simulator's own array of 64K, read and written as the chip drives the buses.

### Recording a cascade

- After each half-step, compare every node's state with the one before. Store, per half-step,
  the list of nodes that changed, and the buses, registers and flags.
- **Background activity:** some nodes change on every cycle whatever the instruction runs:
  the clocks, the precharge, some timing logic. Measure them once by running `NOP`s, and draw
  them dimmed or not at all, so what lights up belongs to the instruction.
- **Cause and order, not just "what changed".** The flow (below) needs to know, inside each
  half-step, the order things changed in and what changed each one. `chipsim` settles a
  half-step in passes: it recalculates the nodes affected by the last changes, which switches
  transistors, which affects more nodes. So instrument it to record, for each node that changes:
  - its **depth**: which pass it changed in, counted from the clock edge;
  - its **cause**: the transistor whose switching reached it, and so the node that switched that
    transistor's gate.

  This gives each half-step a causal tree rooted at the clock edge. That tree is the cascade.

  **How `chipsim` actually settles (read at milestone 1), and what it means for "cause":**
  `recalcNodeList` loops over passes (up to 100). Each pass calls `recalcNode` on every node in
  the list. `recalcNode` gathers the node's whole *group* (every node joined to it through
  switched-on transistors), works out one value for the group, and sets every member. A
  member that changes switches the transistors it gates, and each of those puts its `c1` (and,
  when switching off, its `c2`) on the next pass's list. So:
  - **depth** is the pass number, and that maps directly;
  - **cause** is one level removed from the design above: a node changes because it is in the
    group of a *listed* node, and that node was listed because a transistor (the cause) switched.
    A node changed as a group member enters where the group touches that transistor, which may
    be through another wire.
  - The instrumentation can stay outside `vendor/`: redefine `recalcNodeList`, `recalcNode` and
    `turnTransistorOn`/`Off` in the vm context after loading `chipsim.js`, as copies with the
    recording added.

## Flow, not steps (the user, 2026-12-04)

> I wouldn't want it to move in steps, but in flow -- that is, show electricity going through the
> traces like water through a pipe, so an instruction unfolds as a cascade over the course of a
> few seconds (you can speed it up or slow it down).

**This is the core of the project, not polish.** The half-steps and passes are only the data;
what is shown is continuous motion.

- **Time.** Each half-step's causal tree becomes a stretch of animation time: a node changing at
  depth *d* starts at *t₀ + d·Δ*, so a long chain of logic visibly takes longer to settle than a
  short one. The two clock phases come as surges that set off each new wave. The whole
  instruction then spans a few seconds at normal speed, and the speed control scales Δ.
- **A front along the trace.** A node that changes doesn't light all at once. The change enters
  where its cause touches it, at the transistor that drove it, and runs outward along the wire's
  own polygons, like water filling a pipe. A good first approximation: reveal the node's shape
  within a growing radius of the entry point, clipped to the shape. A better one: distance
  measured along the wire, since some traces snake. A wire then fills at a steady speed, so a
  long bus line takes visibly longer than a stub.
- **Its gates react when the front reaches them.** A transistor switches when its gate wire's
  front arrives at the gate, and that starts the next wire's front. Timing from geometry and
  timing from the simulator's passes can disagree; the simulator's causal order stays the truth,
  and the geometry only shapes the motion within each step of it.
- **Two directions.** A wire going high and one going low should look different: a bright fill
  versus a drain, or two colours. Water filling and water draining.
- **Afterglow.** Filled wires fade slowly, so the path an instruction took stays visible for a
  moment as a trail.
- **The background** (clocks, precharge) flows too, but dimmed, like a steady pulse under the
  instruction's own cascade.
- **A step counter, with a flash on each clock pulse** (the user, 2026-12-04: "it should show a
  step counter though, maybe a flash & fade as each clock pulse fires"). The motion is
  continuous, but its beats stay countable. A counter shows the current cycle and phase, e.g.
  "T2 · φ1" and "half-step 5 of 10". At each clock edge it flashes and fades: the counter, and a
  brief glow along the clock lines on the die itself (the clock-input pad, then φ1 or φ2
  spreading out), so each pulse is seen setting off its wave. The timeline marks the same edges.

### The vision, sharpened (the user, 2026-12-04, after seeing the die)

> ultimately you click LDA $#### or whatever, and then on it runs whatever number of clock pulses
> it needs to complete that action, but the rendering will show the electricity starting
> wherever it starts (incoming on the data bus, i figure?) and you see the 8 lines as though
> someone has poured water into them filling up so that there's real time between when the data
> was on the bus and when it reached the decoder unit or whatever, and you see the clock pulse
> line with it's wave hit the decoder and then it sends out however many rivers of electricity
> to actually set the address lines, wait for those waves to come back from RAM (not pictured)
> and flow into the A register.

What this asks of the design:
- **Two sources of waves per half-step,** not one: the clock edge, and the data arriving from
  RAM at the data pads. The harness already applies them as two separate settles (clk0, then
  `writeDataBus`), so they can be recorded and played as separate waves.
- **RAM is offstage.** The address lines run out to the pads, there is a visible wait, then the
  data flows in from the data pads. The wait is a display choice, not simulated.
- **Speed by layer, from the physics (below):** metal fast, polysilicon and diffusion slow.
  Filling (rising) slower than draining (falling).

### How the layers behave on the real chip (for the flow)

The 6502 is NMOS with one metal layer. Three conducting layers:
- **Diffusion:** doped regions in the silicon itself. It forms the sources and drains of the
  transistors and short local links. Moderately resistive, with a lot of capacitance to the
  substrate: slow to charge.
- **Polysilicon:** a layer above the silicon, insulated from it by thin oxide. **Where poly
  crosses diffusion, that crossing is a transistor:** the poly is the gate and switches the
  diffusion channel under it. Poly is the most resistive layer, so long poly lines (PLA columns,
  for example) are slow.
- **Metal:** aluminium on top. Low resistance. Carries power, ground, the clocks and the long
  buses. Contacts join metal to poly or diffusion, and buried contacts join poly to diffusion.

**A signal on a wire is charge filling a capacitance through a resistance,** so the water
metaphor is close to the physics: a long resistive line charges like a pipe filling, the far
end last (the delay grows with the square of the length). On metal the wire itself is nearly
instant; the delay is in the transistor that drives it.

**NMOS fills slowly and drains fast.** A gate's output is pulled up by an always-on, weak
depletion-mode load to Vcc, and pulled down by strong switching transistors to ground. A wire
rising is a slow fill; a wire falling is a fast drain.

### What's silenced, and why (the user, 2026-12-04)

> what is the noise -- true noise on the lines and chip that don't impact output? if so, silence
> it. just don't draw it. we want to isolate the functional behavior of each instruction.

It isn't electrical noise (the simulator has none). Two kinds of activity:
- **Routine:** what changes the same way in every instruction (clocks, timing). Measured over a
  pool of 12 instructions: only about 25 wires per phase. Too few to matter.
- **Work that leads nowhere:** the ALU adding numbers that a load never uses, buses charged and
  never read. This is most of it.

**The rule (`markFunctional` in `src/cascade.js`):** a change is drawn only if a chain of
causes leads from it to a change on an output: the pins (address, data, R/W, SYNC) or the
registers (A, X, Y, S, P, PC). A change's causes are:
- the transistor that set it off (its trigger);
- the transistors on its path through the group to whatever decided the value;
- when nothing pulls it to ground, every pull-down transistor that is off. A NOR gate's output
  depends on all its inputs, and without this rule the opcode bits feeding the PLA were lost.

It keeps 20–80 wires per half-step of 150–330, and about 300 distinct wires for
`LDA $10FF,X`. The clock lines are drawn separately, as pulses.

**Limit:** only *changes* flow. A value that matters but doesn't change (A already holding what
is loaded) shows nothing, which is physically right (no charge moves) but can hide a step.

### The flow as built (milestones 3–4, 2026-12-04)

- **`src/sim.js`** is our port of `chipsim.js`, recording each group recalculation: its pass,
  its seed, the transistor that listed it, the group and how it was reached. The vendored
  `chipsim.js` is the reference: `tools/simcheck.mjs` checks them node for node.
- **Bus timing:** memory answers during φ2 of the cycle that put the address out, as a real
  system does (visual6502 answers at the next φ1). So each read plays as: clock edge, address
  out, a wait (`ramWait`, offstage RAM), then the data flowing in from the pins.
- **Timing (`buildCascade`):** a change enters its wire at the transistor that set it off, once
  the front on that transistor's gate has reached it, plus `gateDelay`. It spreads through the
  group's polygons by Dijkstra, at the material's speed: metal 9,000 units/s (about a second
  to cross the die), poly 3,000, diffusion 2,000. A settle lasts as long as its *visible*
  changes take; silenced ones still time the visible ones.
- **Drawing (`src/flow.js`):** one radial gradient per polygon from its entry point: a white
  glow at the front, then the charge building behind it at the material's rate (`tauRise`),
  then an afterglow fading to a dim resting level. Draining is faster and has no glow. Colours:
  metal blue, poly orange, diffusion green, clock violet.
- **Approximations:** within a polygon the front is a circle from the entry point, not a
  distance along the wire; polygons of one node join where their bounding boxes touch.
- **Durations at speed 1:** `LDA #$42` 31 s, `LDA $10FF,X` 70 s; the page defaults to 2×.

### The package (the user, 2026-12-04)

> we'll want to show the pinouts in some way as well -- it's not clear from this diagram where
> signal leaves the chip ... laid out in the order of the original 6502, left and right of the
> chip. When something goes to the data or address buss, maybe a block diagram style square
> attached to those pins lights up while it's active ... Shows the hex value of what's on the
> bus? Maybe even something that signifies "waiting for ram"? Also, a block for the clock that
> pulses each time it sends a signal to the chip.

Built in `src/package.js`, drawn in die coordinates (it zooms and pans with the die):
- **The 40-pin DIP** in the real pin order, active-low pins with a bar over the name.
- **A lead from each pin's bond pad to its pin,** lit as a signal crosses it: outward from pad
  to pin, inward from pin to pad, with a white front. Colours by datasheet direction: amber
  out, cyan in, violet clock; the data pins follow the cycle (cyan on reads, amber on writes).
- **The lead frame has no crossings.** Going round the die, the 6502's pads are in the same
  cyclic order as the package pins, so each lead can run out to a lane round the die, along it,
  and in to its pin. In each corner group the pad nearest the corner takes the innermost lane.
- **Bond pads (`Geometry.padOf`):** the roughly square polygon (≥ 250 units each way) of the
  pin's node nearest the die edge. db0 and db1 are long strips; their pad is the end nearer a
  corner. Waves from outside (clock, RAM) now enter at these pads.
- **Blocks:** address A0–A11 on the left (three hex digits) and A12–A15 on the right (one): the
  pinout splits the bus exactly there. The value updates bit by bit as each line's signal
  reaches its pin, and flashes on change. The data block shows the byte and "← from RAM" or
  "→ to RAM". The clock block pulses on each edge. RAM, below, shows "reading $020D · waiting"
  while it answers, then the byte.

### Drawing

- `segdefs` holds polygons per node and layer (diffusion, polysilicon, metal). Draw the whole
  die once, in greys, onto an offscreen canvas; that is the backdrop.
- On each frame, draw the flowing and glowing nodes over it in colour (see "Flow, not steps"):
  each node's front as its polygons clipped to the filled part, plus the afterglow. The
  per-node entry points and distances along each wire can be precomputed once from the
  geometry.
- **Size:** the die is about 9,000 × 10,000 layout units, and `segdefs` is about 1 MB. Canvas 2D
  first. If panning and zooming are slow, cache the polygons as `Path2D` objects or move to WebGL.
- **Zoom and pan,** and clicking a node shows its name: the same as Visual 6502.

### The instruction catalogue

A table: opcode, mnemonic, addressing mode, bytes, cycles (and the +1 for a page crossing or a
taken branch), plus default operands and setup chosen to show something interesting. Write it by
hand from a datasheet table, and check it against the simulator (see Testing).

### The interface

- **Left:** the instruction list, grouped.
- **Centre:** the die.
- **Below:** the timeline and the controls.
- **Right:** the buses, registers, flags and active PLA lines at the current step, and the
  inputs to change.
- **Speed:** from one half-step per second up to real time for the instruction (which is
  instant, so only for replays).

## Milestones

1. **The simulator alone, in Node. Done (2026-12-04).** `tools/sim.mjs` is the harness,
   `tools/trace.mjs` prints a half-step trace, `tools/cycles.mjs` is the test: `LDA #$42`,
   `LDA $10FF,X` with X = 0 and X = 1 give 2, 4 and 5 cycles and the right A. The whole test
   takes about half a second.
2. **The die drawn,** static, in the browser, with zoom and pan. **Drawn (2026-12-04),**
   waiting on the user's verdict by eye. `index.html` + `src/die.js` + `src/main.js`; serve the
   repo root (`python3 -m http.server`). One `Path2D` per layer, drawn in chip coordinates through
   the canvas transform, and cached as a backdrop that is redrawn only when the view changes.
   Overlays (the cascade, later) draw over it every frame. The view and the selected node are
   in the URL hash (`#x=4234&y=8300&z=5&node=1420`), which is also how screenshots of a chosen
   spot are taken (headless Chrome).
3. **One instruction's cascade, recorded with cause and depth. Done (2026-12-04)**, see "The
   flow as built". Went straight to the flow, skipping the plain lighting by depth.
4. **The flow. First version (2026-12-04), to tune by eye:** fronts, charge, afterglow,
   speed, the output filter, the clock pulse, the layer toggles, a few preset instructions.
5. **The list, the timeline and the side panel.**
6. **Changeable inputs** and variants: page crossings, branches taken and not.
7. **Polish:** the PLA lines named and highlighted, labels for the main blocks (the decode PLA,
   the registers, the ALU, the timing logic), perhaps the illegal opcodes.

## Testing

A named test from the start, not checks improvised along the way (the user's rule):
- `node tools/cycles.mjs` runs every opcode in the catalogue through the simulator and compares
  its cycle count, page-crossing variants included, with the catalogue. It also checks that
  the setup code left the registers as asked, and the registers after. Every mismatch is either
  a catalogue error or a harness error, and both matter. For now the catalogue holds only the
  three milestone-1 cases.
- `node tools/simcheck.mjs` checks that our simulator port matches visual6502's `chipsim.js`
  node for node, every half-step, over five programs (loads, stores, ALU and decimal mode,
  branches, the stack and a subroutine). The port may change only what is recorded.
- `node tools/cascade.mjs <hex bytes> [x=01 …]` is for looking: per half-step, wires changed
  and kept, and when each wave starts and settles.
- `node tools/trace.mjs <hex bytes> [x=01 …] [--pla]` is for looking, not a test: a half-step
  trace with timing state, buses, registers, nodes changed, and the PLA lines that are high.
- The rendering is judged by eye: screenshots of a few instructions at chosen steps.

## Open questions

- ~~Do the PLA lines carry names?~~ **Yes** (milestone 1): `nodenames.js` names 134 PLA lines
  (`op-…` and `x-op-…`), e.g. `op-T2-abs-access`, `op-T0-lda`, with the PLA row number
  in a comment. They read well: `LDA $10FF,X` steps through `op-T2-idx-x-xy`,
  `op-T3-abs-idx`, `op-T4-abs-idx`, `op-T0-lda`. Note that during the fetch (T1) the PLA still
  decodes the *previous* opcode, because the instruction register loads at the end of T1.
  `op-SUMS` (the ALU's default add) is on almost throughout.
- ~~How many nodes change per half-step?~~ **Hundreds** (milestone 1): 150–300 of the 1,704
  nodes on each half-step. Taking out what changes on every NOP half-step of the same phase
  (66 nodes on φ1, 119 on φ2) leaves about 60–260. So the dimming and fading need choosing with
  care, and a strict intersection is only a first cut at the background. A NOP has its own
  activity, so the instruction's "own" count still includes common fetch and decode work.
- Where does a node's change "enter"? A wire can be driven by several transistors; the one the
  recording names as the cause is the entry. For a wire pulled up by a load transistor (NMOS
  logic going high), the entry may be the pull-up, not the switching transistor. Look at both
  and choose by eye.
- Does the simulator's pass order match the real chip's timing closely enough to look causal?
  It need not be physically exact, only true to cause and effect.
- **Areas of the die, as a layer** (asked 2026-12-04; built, see the status). Measured from the named nodes' polygons
  (segdefs y runs up; the datapath is the bottom third, y 1,200–4,300): the datapath is
  cleanly columnar, one column per register, bit 0–7 stacked in each: ABL x≈1,200–1,600, Y
  ≈1,850, X ≈2,050, S ≈2,250–2,400, the ALU ≈2,500–4,250, A ≈4,700, PCH ≈5,200–5,700, PCL
  ≈5,900–6,400, the data output/input latches ≈6,900–7,500. ABH runs across above them
  (y≈700–1,100). The decode PLA is the band at the top (y≈7,700–9,000). The flags (P) and
  the timing and random control logic are scattered through the middle: label them as
  broad regions, not boxes.
- Is the 6800's data (also in that repository) worth a later look? Probably not: the 6502 is the
  point.


**Changes (2026-12-13, later):** 1 MHz dropped from the rates (nothing could be seen); the rate's
tooltip says how many times faster the real 6502 ran; an old link naming 1 MHz gets the nearest
rate. Control tooltips after 1 s. The counter shows only "cycle n of m". ABL, ABH and the data
latches show their bits on the die, each on its own cell (`LATCHES` in src/areas.js), and their
panels explain what a latch is (REWRITES.md, 12).
**Zoom box** (the user, 2026-12-13): "about N× enlarged" in small text in the top left (die
4.3 × 4.6 mm, CSS pixels taken as 1/96 inch, one significant figure), Layers under it ("area
map" first in its menu). The wheel and pinch zoom from fitting (the floor; zooming out to it
lands on the fitted view exactly) to 500× (`die.maxZoom`, recomputed as the window changes).
The box is narrow, so at fit it sits in the empty corner above the left-hand pins. Tried and
dropped (the user preferred the feel without them): an actual-size button, a slider from
actual size to 500× with a notch at fitting, and a strip kept clear for the box.
**Layout:** "Instruction" labels the instruction list. The timeline is its own row across the
whole bar, just under the die, with its cycle beside it, so the two never wrap apart. The
start screen, on a return visit, has "replay the intro".
**DATA's columns** (the user): the area's name a line up, and "IN" and "OUT" over the input
latch's and output register's bits (`COLUMN_NAMES` in src/areas.js), growing outward from the
narrow gap between them, shown once the columns are 20 px apart on screen. The flags' letters
show once they can't overlap.
**The die and the package on the area map** (the user): long-dashed outlines labelled "6502 DIE"
and "PACKAGE" (`outlines` in src/main.js, kept apart from the functional areas so the music and
the "In the ..." notes ignore them). A click between the functional areas selects them. Their
panels show each at actual size, in CSS millimetres (REWRITES.md, 13).
