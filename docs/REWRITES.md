# The user's rewrites

The user rewrites some of the page's explanations as they read them. Each is kept here: where it
lives, what the page said before, what the user wrote, and what was checked or changed. Later the
user may ask for the rest of the text (hundreds of items) to be tuned to match these, so the point
of this file is the *voice*, as much as the individual texts.

Rules:
- A rewrite goes into the page as written; check it for accuracy and say if anything is wrong,
  rather than quietly fixing it. Fix only typing slips (a missing full stop), and note them.
- In the code, a rewritten text carries a comment pointing here (`docs/REWRITES.md, N`), so it
  isn't edited by accident when the rest is tuned.

## What the rewrites so far say about the voice

From rewrites 1 and 2 (read back to the user 2026-12-06, who agreed it was close):

1. **Say what the thing is first**, in its own terms ("The read/write output signal controls the
   direction of data transfer"), then the cases, then how it ties to the rest.
2. **Whole, evenly paced sentences.** Not colon-and-semicolon compression ("0 volts: what…";
   "it never lights in the flow"): spell it out ("it never lights up in the flow animation").
3. **Name things in full**: "lines D0 through D7", "the address lines A0 through A15", "the flow
   animation"; not "D0-D7" or the page's own shorthand.
4. **Plain words over insider ones**: "chip components", not "diffusion"; "metal rails that are
   not shown", not "aren't in the scanned data".
5. **Tie each part to the system** around it (R/W's text ends on the address lines).
6. **What you see first, then why** ("It shows as hundreds of separate pieces… but this is all
   one piece").
7. **Reference-book tone, still friendly**: a title-case "kind of thing" line under the title
   ("Read/Write Output"); fewer asides ("A famous bug." would go, or be asked about).
8. **Naming**: "CPU" for the processor's role, "6502" only for this design's specifics, "chip"
   for physical parts and chips in general.

9. **What, why, how** (the user's own summary, 2026-12-14): 1) what it is ("This is the…"),
   2) why it exists or what it's for, 3) how it works ("Instructions like…", "When the CPU is
   told to…"). Rewrites 17 to 22 follow it.
10. **Teach something** (the user, 2026-12-14): "whenever you write one of these and I learn
   something new, I am happy." A real-world example or a surprising fact earns its place (the
   C64's video chip and RDY; why Y differs from X; decimal in hardware). The test: the user reads
   the before and doesn't understand; reads the after and does.

Not yet covered by an example (asked for before tuning the rest): an area's description, a
cycle note, and an instruction's description. ("Reading the numbers" was dropped instead: see 3.)

## 1. Ground (Vss)

`src/glossary.js`, `SUPPLY_INFO.vss`. Shown for a click on any ground wire on the die, and for
the VSS pins.

Before (two pieces: the ground text, then a note the panel added for power and ground both):

> 0 volts: what every 0 on the 6502 is made of. A wire reads 0 when a transistor connects it down
> to ground. Ground never changes, so it never lights in the flow.
>
> It lights as hundreds of separate pieces, the bits of diffusion tied to it, but they are all one
> connection: the metal rails that join them run all round the 6502, and they aren't in the
> scanned data.

The user's (2026-12-06):

> 0 volts: what every 0 on the CPU is made of. A wire reads 0 when a transistor connects it down
> to ground. Ground never changes, so it never lights up in the flow animation. It shows as
> hundreds of separate pieces where it connects to chip components, but this is all one piece,
> connected by metal rails that are not shown.

Checked: all accurate (0 V; a transistor to ground makes a 0; ground never changes, so the flow
never lights it, though a selection does; in the data it's hundreds of diffusion pieces, one node
electrically, joined by power metal that visual6502's data leaves out). Added the final full stop.
Knock-on: the shared "hundreds of pieces" note was folded into Power's own text in the same
spirit, and the pin panel's separate "the power metal isn't drawn" line dropped as repeated.

Then (2026-12-06), the user asked whether "a wire reads 0" should be "a bit reads 0". Not quite:
every wire carries a bit, but most wires aren't stored bits (they're the insides of gates), so
"bit" alone suggests ground matters only for stored values. Agreed wording, keeping both:

> Every wire carries one bit, and it's a 0 when a transistor connects the wire down to ground.

Voice note: the user wants the physical thing (wire) tied to what it means (bit).

## 2. Pin 34: R/W

`src/glossary.js`, `PINS.rw` (its third item, "Read/Write Output", is the line under the title
in the pin panel, before the live level). Shown for the R/W pin and for its wire on the die.

Before:

> an output: the CPU drives it, always
>
> High while the CPU is reading from RAM, low while it writes.

The user's (2026-12-06):

> Read/Write Output
>
> The read/write output signal controls the direction of data transfer. When powered, the CPU
> reads one byte of data from RAM (lines D0 through D7). When not powered, the CPU writes one byte
> of data to the RAM. In either case, the RAM location being read or written is determined by the
> number encoded in the address lines A0 through A15.

Checked: one error, flagged to the user and fixed with the smallest change: **"powered" / "not
powered"** became **"it's high (1)" / "it's low (0)"**. The pin always has power; its level is
what changes, and "not powered" suggests a write is the absence of a signal rather than a 0 the
CPU drives. The rest is accurate (it sets the transfer's direction; A0-A15 pick the location in
either case). The user may reword the fix.

Voice notes: a heading line saying what kind of thing it is ("Read/Write Output", in title
case); a full, self-contained explanation that names the lines involved (D0 through D7, A0
through A15) and ties the pin to the rest of the bus. Written partly from the W65C02S datasheet
(the user's source for ideas, not facts: it's a later chip, with some pins different).

## 3. Accumulator (A), and "What it holds now" for every area

`src/glossary.js`, `AREA_INFO.A` (the A area's panel; also the text after a click on one of A's
bit wires). The byte display, `byteHtml` in `src/main.js`, is shared by every area and by RAM's
panel, so the user's layout was applied to all of them.

Before:

> The CPU's main working register, one byte. Most arithmetic ends here: LDA loads it, STA stores
> it, ADC adds to it. Programs can read and set it. Eight memory cells stacked top to bottom, bit 0
> at the top.

What it held was a table (bit numbers, bits, worths) and a line: binary %0100 0011 → hex $43
(0100 = 4, 0011 = 3) → decimal 67 (64 + 2 + 1).

The user's (2026-12-06):

> This is the CPU's main workspace. It holds one byte. Instructions like LDA load values here.
> Instructions like STA stores the value here in RAM. This is where arithmatic results show up.
> Instructions like ADC and SBC add and subtract values to it. It is made of eight 1-bit memory
> cells stacked top to bottom, bit 0 at the top.
>
> What it holds now
> bit 7 6 5 4 3 2 1 0
>     0 1 0 0 0 0 1 1
>
> This represents $43 in hex or 67 in decimal

Checked and tuned (the user asked for both): "STA stores the value here in RAM" read as storing
into A, so "store its value in RAM"; "add and subtract values to it" became "add values to it and
subtract values from it"; "most" arithmetic results (INX/INY land in X/Y, INC/DEC in RAM); typo
"arithmatic"; final full stop. Accurate otherwise: bit 0 is at the top on this die; $43 = 67.

Voice notes: short, simple sentences, one idea each; the pattern "Instructions like LDA…" to
show what uses the part; less on display (no worths, no nibble breakdown: the numbers explained
once, in "Reading the numbers", not on every byte).

Then (2026-12-06): "Reading the numbers" removed from every area's panel, and its text
(`NUMBERS_INFO`) deleted: "trim text down to the clearest essentials, assuming someone that is
looking at a 6502 in action knows about binary/hex" (a separate glossary may come later). And
"Instructions like STA store its value to RAM." (was "in RAM").

Voice note: **trim to the essentials**; assume the reader knows binary and hex; no teaching of
background concepts inside a part's panel.

## 4. Area panels: two lines dropped

`selectArea` in `src/main.js`, every area's panel. Removed (2026-12-06, "at least until I change
my mind back later"), kept here word for word to put back:

- under the title: "an area of the die · turn the areas layer off to click single wires in it"
- after "What it holds now", for A, X, Y, S and the flags: "To change what it starts with, click
  its value in the bar below and type it in hex ($2A), binary (%00101010) or decimal (42)."

Voice note: drop instructions about using the page from the explanations; the panel says what
the part is and what it holds, nothing more.

## 5. Arithmetic logic unit (ALU)

`src/glossary.js`, `AREA_INFO.ALU`; the closing note is in `contentsHtml` (`src/main.js`); the
byte labels are in `CONTENTS` (`src/areas.js`).

Before:

> The calculator: it adds two bytes, or ANDs, ORs or XORs them, or shifts one. It remembers
> nothing of its own. Two input latches hold what it works on, and its answer goes back out on a
> bus. It also does the address sums, like $10FF + X.
>
> (bytes: input A, input B, result)
>
> The ALU works on every cycle, wanted or not, so between real sums its latches hold leftovers:
> the numbers don't always add up to anything that matters.

The user's (2026-12-06, "i'm guessing on some of this"):

> This is the chip's calculator. It can add or subtract two bytes, perform bitwise logic on them
> like AND, OR, or XOR, or shifts the bits of one byte. It remembers nothing of its own, it gets
> it's values and stores them back to the Accumulator (A). It can also compute addresses.
>
> The ALU works on every cycle, wanted or not, so between intentional instructions, it computes
> leftover values that are then discarded.

Checked and tuned: **wrong**: "gets its values and stores them back to the Accumulator": its
inputs come over the buses from A, X, Y, S, the PC or a byte read from RAM, and its result goes
wherever the instruction needs it (often A; INX's goes to X; an indexed address's to the address
latch). Also "the chip's" → "the CPU's" (naming rule), "shifts" → "shift", "it's" → "its"; the
leftovers happen in any cycle that needs no sum, not only between instructions. Left out, as
true but not essential: the ALU only adds (SBC adds the byte's opposite) and only shifts right
(ASL adds A to itself). Byte labels renamed "first input", "second input", "result" ("input A"
read as the accumulator; the user asked what they were).

Voice notes: the same opening as A ("This is the CPU's ..."); lists what it can do in plain
verbs; keeps the honest caveat about leftovers but in everyday words ("then discarded").

Added after checking with a trace (INX X=$30: inputs $30 and $00 load in φ1, the result $31
only in φ2; for half a cycle it showed the previous $FE + $FE = $FC): "The result comes half a
cycle after its inputs, so for a moment it still shows the previous sum." Ours, not the user's.

Then the user trimmed both (2026-12-06, "I think that's actually enough info"):

> It remembers nothing of its own: it takes its two inputs from elsewhere and sends the result
> right back out.
>
> The ALU works on every cycle, wanted or not. In cycles where no result is needed, it still
> computes one from whatever is in its inputs, and the result is simply ignored.

Fixed: the user's "sends them right back out" would mean the inputs; it's the result. The
half-cycle sentence was dropped (the user's call; the display still shows the lag, unexplained).

Voice note: **less is more**, again: "from elsewhere" is enough; which buses and registers is
detail the reader doesn't need here.

## 6. Cycle notes (LDA $10FF,X with X = 1)

`src/instructions.js`, the templates FETCH, LO, HI_ADD, WRONG_PAGE, RIGHT_NOW and the overlap
text in `describeRun`. Before, one sentence a cycle, e.g. cycle 4: "Read $1000: the high byte
hasn't been fixed yet, so this is the wrong page, and the byte ($00) is thrown away. Meanwhile
the ALU adds the carry to the high byte: $10 + 1 = $11."

The user's (2026-12-13, "a draft ... recognize the structure and style and try to maintain it"):

> 1. The instructions are in RAM, so the CPU always starts there. It keeps a counter that tells
> it where in RAM to look for the next instruction.
>
> In this case we read from RAM address $020E, and find $BD, which is the the opcode for
> instruction "LDA abs, X". This instruction will load a value from RAM into the A register on
> the CPU.
>
> 2. After the instruction, the CPU reads any arguments to the instruction.
>
> In this case there are two bytes to read: a 16-bit address that indicates where to read the
> RAM. As an 8-bit CPU, the 6502 can only read 8 bits at a time, so it only reads half the
> address (the low byte) on this step: $FF, read from address $020F, which is the next address
> after the instruction.
>
> 3. The CPU now reads the other half of the address (the high byte) while the ALU adds the value
> in register X to the low byte.
>
> In this case, $FF + $01 = $00, and a carry.
>
> 4. The CPU continues to resolve the address by combining the value it read from RAM with the
> value in the X register.
>
> In this case, because of the carry, the ALU must alter the high byte as well. The high byte is
> therefore $10 + $01 = $10.
>
> 5. The CPU sends teh full address to RAM to retreive the data there.
>
> In this case, it sends $1100, and RAM sends back the value $66.
>
> The CPU moves on to read the next instruction, which the program counter indicates is $0211.
> As it moves on, the value from RAM ($66) finds its way into the A register, which was the goal
> of this instruction.

Checked and tuned:
- **Wrong:** cycle 4's sum gives $10; it's $10 + $01 = $11.
- **Missing:** in cycle 4 the CPU also reads $1000, the wrong page, and throws the byte away. The
  bus shows it, so the note says so: the CPU reads something every cycle.
- Cycle 4's general line "combining the value it read from RAM with the value in X" described
  cycle 3; the carry sentence moved up to be the general line.
- "a counter" → "a program counter" (named in full; it's a part you can click).
- "we" → "it" (the CPU); "the instruction" → "the opcode" where the byte is meant; "arguments" →
  "operand" (the bar's word).
- Cycle 1's "will load a value from RAM into A" can't be written for all 151 opcodes from what
  we have, so it's the instruction's name plus the mode: "load A, using an absolute address plus
  X". It will read better after the instruction descriptions are rewritten.
- Cycle 3's "In this case" also gives the high byte read ($10 from $0210).
- The overlap is generalised: "As it moves on, A becomes $66: the goal of this instruction."

Extended by us, in the same structure, so no instruction mixes the two styles: cycle 1 for
every instruction, IGNORE (a one-byte instruction's cycle 2), OPERAND, ZP, HI, DATA,
RIGHT_FIRST_TIME, ALWAYS_FIX, ZP_ADD, WRITE, WRITE_BACK, WRITE_NEW. Still in the old style: the
pointers (indirect modes), the stack, branches, JMP, JSR, RTS, RTI and BRK.

Voice notes: **two paragraphs a cycle**: first what this kind of cycle does, in general, then
"In this case," with this run's numbers. Say why in passing ("As an 8-bit CPU..."). Name the
goal ("which was the goal of this instruction").

## 7. Tooltips

`src/tips.js`. New, the user's (2026-12-13): hovering an address, a value, the opcode, the
instruction or a part's name explains it.

> $BD: "This is the hexidecmal opcode for instruction LDA abs, X, which tells the CPU to load a
> value from RAM into the A register. The address will be an absolute address, offset by the
> value in the X register."
>
> LDA abs,X: "This instruction, LDA abs, X, tells the CPU to load a value from RAM into the A
> register. The address will be an absolute address, offset by the value in the X register. The
> hexadecimal opcode for this instruction is $BD"
>
> $020E: "$020E is a memory address. It is a 16-bit number in hexedecimal. The first two digits
> are the high byte and the second two digits are the low byte. Together, they point to a unique
> spot in RAM. The 6502 can address up to 65,536 unique addresses, each holding one byte (8 bits)
> of data. This makes for 64 kilobytes of RAM.
>
> The CPU and RAM actually work in binary, not hexedecimal, and $020E is actually 0000 0010 0000
> 1110 in binary. But humans usually work in hexidecimal as it is much easier to read."
>
> ALU, A register, X register: summarized text from the full descriptions.

Used: the address text as written (spelling fixed). The opcode and instruction texts are
generalised: "LDA means "load A": " plus the first sentence of the instruction's description,
then a sentence per addressing mode in the user's shape (MODE_TIPS; absolute,X is theirs).
Ours, in the same shape: a byte's tooltip, the program counter's. Parts use the first two
sentences of their panel text, and clicking one selects it.

Voice note: the tooltips are where binary and hex get explained (the panels assume them).

## 8. Trimmed: the description, the notes, the tooltips

The user (2026-12-13): the cycle notes and tooltips overlap what the panel already says, so trim;
"write the instruction description in the tone and style"; "less verbose and less repetitive
without losing the plain spoken clarity".

- **The description** (`aboutOf`, `src/instructions.js`) is now the user's tooltip shape for all
  56 mnemonics: "LDA tells the CPU to load a value from RAM into the A register." (`does`), then
  the mode in one or two sentences ("The address will be an absolute address, offset by the
  value in the X register."), then anything else worth knowing (`more`), mostly the flags: "It
  sets N and Z: N is bit 7 of the result, and Z means the result is zero." Implied mode's
  sentence is left out (the cycles show it). The mode sentences replaced both the old mode texts
  and the tooltips' own copies. Dropped: "LDA means "load A"" (the option list says it), the
  addressing-mode lecture on page crossing (one clause now), "Try X = 1...".
- **The "With these inputs: A becomes $66" line** is gone: the overlap note says the same.
- **Cycle 1** no longer restates what the instruction does: "In this case, it reads $BD from
  $020E: the opcode for LDA abs,X."
- **Cycle 2** (low byte): "it's two bytes, a 16-bit address. As an 8-bit CPU, the 6502 reads
  only 8 bits at a time, so first it reads the low byte: $FF, from $020F." ("the next address
  after the opcode" dropped: the addresses show it.)
- **Cycle 4**: "Because of the carry, the ALU must fix the high byte too. The CPU reads something
  every cycle, so meanwhile it reads the unfinished address and throws the byte away." / "the
  high byte becomes $10 + $01 = $11, and the $00 read from $1000 is thrown away."
- **The overlap**: "The CPU moves on to the next instruction, at $0211. As it does, A becomes
  $66: the goal of this instruction."
- **Tooltips**: the opcode's is one sentence ("...for the instruction LDA abs,X, which tells the
  CPU to load a value from RAM into the A register."); the instruction's keeps the mode sentence
  and the opcode. Only the first mention of each thing in the panel is underlined.

Voice notes: **don't say it twice**: each fact lives in one place on the panel, and the next
part refers to it. "tells the CPU to ..." is the opening for what an instruction does.

## 9. Address lines and data lines (new)

`BLOCK_INFO.address` and `.data` in `src/glossary.js`. Ours, in the user's style, at the user's
request (2026-12-13): describe each group as a whole. The address lines simply, as they go one
way. For the data lines, the user wanted to be sure the text says they go both ways and that R/W
tells RAM which: put the byte at that address on the data lines (a read), or store the byte on
them (a write). The user asked whether a write is always a store: here yes, every address is
RAM. In a real computer some addresses belong to other chips (video, sound, keyboard), and a
write there hands the byte to that chip instead.

## 10. The intro (new)

`index.html` (#intro), shown by `src/intro.js`. Our first draft (2026-12-13) corrected the
user's facts; the user's edit of it, in use:

> In 1976 a small team of engineers designed a computer chip that changed the world.
>
> This computer chip, the MOS 6502 CPU, helped ignite the home computer revolution.
>
> Chips in the 6502 family made possible the Apple II, the Commodore 64, the Atari 2600, the
> Nintendo Entertainment System, and many more.
>
> It brought computers out of labs and offices and into people's homes.
>
> Its 4,528 transistors were laid out entirely by hand.
>
> Fifty years on, it still being made, and still at work in simple devices today.
>
> Everything you're about to see was traced from photographs of the actual CPU.
>
> Welcome to the MOS 6502.

Tuned: 1976 → 1975 (introduced September 1975; flagged to the user, one word to change back);
"it still" → "it's still". Facts behind it: the C64 used the 6510, the 2600 the 6507, the NES a
Ricoh chip with a 6502 core ("the 6502 family"); 4,528 is visual6502's count (about 3,500
switching transistors and 1,000 pull-ups); the 65C02 is still made by Western Design Center.

Voice notes: **awe through plain facts**: short declaratives, one idea a line, the big claim
first ("changed the world") and the evidence after. The start screen: "Begin Your Journey",
"into the heart of technology" (the user, "laying it on thick").

## 11. The intro's ⓘ popups (new)

`index.html`, `#intro .info-cards`. The user's outline (2026-12-13): for line 1 the team with
their titles; for line 2 the launch at "CES at 1/5th the price", the single voltage, "other
facts that set it apart"; for line 3 every major system, year and variant, as a table. Ours,
written from it.

Checked against Wikipedia (MOS Technology 6502, MOS Technology, Chuck Peddle, Bill Mensch):
- Launched at WESCON in San Francisco (September 1975), not CES; "less than a sixth" of the
  6800's or 8080's price, not a fifth. Sold from a St. Francis Hotel suite, from jars.
- The pages give roles, not titles: Peddle led; Mensch designed the 6502 (shares the decimal
  patent); Orgill the 6501 and the architecture, with Mathys; Bawcom, Janes, Holt the layout;
  Hirt and Holdt left Motorola with them (roles not stated).
- Set apart: one 5 V supply (the 8080 needed three), on-chip clock, a smaller die (4.3 × 4.6 mm),
  projected masks (about 70% of chips worked, against about 10%).
- The systems' years are from general knowledge; the pages confirm the chips, not the years.

## 12. Latches (ABL, ABH, DATA)

`src/glossary.js`, `LATCH` and `AREA_INFO.ABL/ABH/DATA`. Before: "Holds the low eight bits of
the address the CPU puts out on pins A0-A7, steady for a whole cycle while RAM looks it up.
Hidden: no instruction reads it." (and the like for ABH and the data latches).

The user's (2026-12-13):

> While the CPU works, something needs to keep the last address values available for RAM to
> read. These are called "latches", and they hold the last value the CPU put there until it
> writes something new. This allows the CPU to continue on even as the value waits to be read
> by the RAM chip.

"Rework to apply to the data lines and the bi-directional nature." Used for ABL and ABH, tuned:

> While the CPU works, something needs to keep the address steady on the address lines for RAM
> to read. That's what latches do: they hold the last value the CPU put in them until it puts
> in a new one, so the CPU can carry on working while RAM looks the address up.

Tuned: "writes something new" → "puts in a new one" (a write means RAM here); "steady on the
address lines" for "available". Each opens with what it holds ("This latch holds the low byte of
the address, for the address lines A0 to A7."). The data latches, reworked for both ways:

> These latches connect the CPU to the data lines, D0 to D7. Because the data lines go both
> ways, there are two. On a write, the output latch holds the byte the CPU is sending, keeping
> it steady on the data lines while RAM stores it, so the CPU can carry on working. On a read,
> the input latch catches the byte RAM sends back at the very end of the cycle, and holds it for
> the CPU to use in the next one.

Voice notes: **explain the need before the thing** ("something needs to keep... That's what
latches do"); the payoff in plain terms ("so the CPU can carry on working").

## 13. The die and the package (new)

`src/glossary.js`, `AREA_INFO['6502 DIE']` and `.PACKAGE`; the actual-size pictures in
`ACTUAL_SIZE` (src/main.js). Ours (2026-12-13), drafted with the user's go-ahead, not yet in
their voice:

> This is the 6502 itself: a slice of silicon about 4.3 by 4.6 mm, smaller than a fingernail.
> Its 4,528 transistors are built from three layers, metal, polysilicon and diffusion, which you
> can show or hide with Layers. The squares round the edge are pads, where wires connect the
> chip to the outside world.

> The package protects the fragile chip and connects it to a circuit board. Hair-thin wires run
> from the chip's pads to the 40 pins, which plug into the board. A real 6502 package is about
> 52 by 15 mm, much bigger than the chip inside; here it's drawn smaller, to fit around the chip.

The user's idea: an actual-size picture in each (the die photo at 4.3 × 4.6 mm; a 40-pin DIP at
52 × 15 mm with the die's place dashed in its middle), so "actual size" lives here, not as a
zoom setting.

## 14. The "traced from photographs" card (ours, to rewrite)

The ⓘ on "Everything you're about to see was traced from photographs of the actual CPU." opens
"Traced from the real chip": how Visual 6502 photographed and traced the die, that this page runs
their simulator on their tracing, and the credits (layout and wiring, simulator, photos, machines).
Licences and names come from vendor/visual6502/SOURCE.md. The user approved the text, then asked
for the details checked: corrected to the SIGGRAPH 2010 abstract (one chip, summer 2009, surface
then substrate photographed, aligned, vectorized; shown at SIGGRAPH 2010), and "by hand and by
software" dropped, since no source says which. The user's own credit line added: "Animated
visuals, descriptions, and soundscape by Jonathan Field and Claude".

## 15. Three more intro cards (ours, to rewrite)

ⓘ cards on the remaining intro lines: "What a computer cost" (homes), "Drawn by hand" (the
4,528 transistors), "Still at work" (fifty years on). Facts checked by web search; the sources
are listed in a comment above the cards in index.html. Left out as unconfirmed: the plots'
scale, the Terminator's HUD. Who drew the layout is disputed (Bawcom vs. later accounts crediting
Mensch), so the card names no one.

The user prefers the Oxford comma: "descriptions, and soundscape".

The user asked for "What a computer cost" as before and after, three inexpensive computers each.
Before: PDP-8 (1965, $18,000), Data General Nova (1969, $3,995 bare), IBM 5100 (1975, $8,975
entry). After: KIM-1, Apple II, VIC-20 (the Apple I dropped). The Altair 8800 ($439 kit, 1975)
was left out of "before": it was already cheap, on Intel's 8080.

Then the Apple II ($1,298, about $6,900 today: Apple was the premium machine) swapped for the
Apple I ($666.66), for the name; the Commodore PET ($795, 1977) was the other candidate. Prices
stay as they were then, not adjusted for inflation (the user's choice).

Retired (the user, "just not feeling it"): the card and its ⓘ are out of index.html. Its last
markup, to bring it back (with the ⓘ button `data-info="homes"` on the "people's homes" line,
and fixed widths of 3.5em and 4.5em on its year and price columns so the two tables line up):

```html
    <div class="card" data-info="homes"><button class="close" aria-label="Close">×</button>
      <h3>What a computer cost</h3>
      <p>A $25 processor meant a whole computer could cost what a family might spend on a television
        or a used car, not what a company spent on equipment.</p>
      <h4>Before: the inexpensive ones</h4>
      <table>
        <tr><th>Computer</th><th>Year</th><th>Price</th></tr>
        <tr><td>DEC PDP-8, the first minicomputer to sell widely</td><td>1965</td><td>$18,000</td></tr>
        <tr><td>Data General Nova (the bare machine: no terminal, no storage)</td><td>1969</td><td>$3,995</td></tr>
        <tr><td>IBM 5100, IBM's first "portable": 50 pounds</td><td>1975</td><td>$8,975</td></tr>
      </table>
      <h4>After: built on the 6502</h4>
      <table>
        <tr><th>Computer</th><th>Year</th><th>Price</th></tr>
        <tr><td>KIM-1 (MOS's own board, built for engineers, loved by hobbyists)</td><td>1976</td><td>$245</td></tr>
        <tr><td>Apple I (a bare board: bring your own keyboard, screen, and case)</td><td>1976</td><td>$666.66</td></tr>
        <tr><td>Commodore VIC-20, likely the first computer to sell a million</td><td>1981</td><td>$299</td></tr>
      </table>
    </div>
```

Brought back (the user): "What computing cost", heading changed so a game console fits; "a
used car" dropped (every "after" price is TV money); after: KIM-1 (a hobby board), Atari 2600 (a
game console, $189.95 shown as $190), VIC-20 (a computer); both tables' first heading blank.

## 16. The clock's description (the user's)

Ours, before:

> A crystal oscillator on the board, ticking at a steady rate (1 MHz in a real computer of the
> time: a million cycles a second). It sends one wave to pin 37, φ0. Each fall starts a φ1 half
> (the CPU sets up: buses charge, the address goes out), each rise a φ2 half (data moves).
> Everything on the CPU steps in time with it, and nothing happens faster than the slowest step
> allows: that limit is what sets a chip's top speed.

The user's rewrite, as drafted (the voice: opens "This is the clock", names the edges, then the
speed story):

> This is the clock. It is crystal oscillator outside the CPU that sets the pace for the system.
> Ticking at a steady rate of 1 MHz in a real computer of the time: a million cycles a second. It
> sends a square wave to pin 37 of the CPU. Each falling edge of the pulse starts the "φ1" half,
> where the CPU sets up, buses charge, the address goes out. Each rising edge of the pulse starts
> the "φ2" half where data moves.
>
> Everything on the CPU steps in time with the clock, and nothing can happen faster than the
> slowest CPU instruction. That limit is what sets a chip's top speed. On the original 6502, the
> slowest instructions could fit in one millionth of a second. Modern versions can run as much as
> 20 times faster.

Corrected: the limit is the slowest step settling within a half-cycle, not the slowest
instruction (instructions take 2 to 7 cycles: 7 µs at 1 MHz); "half a millionth of a second" is
one half at 1 MHz; WDC's W65C02S is rated to 14 MHz, so "up to 14 times". The panel's Now lines
follow the user's: "The real 6502 ran 10,000,000 times faster." (computed from the rate) and "Now
in the φ1 part of the cycle: the CPU sets up." (the "φ0 is low" aside dropped).

## 17. Stack pointer (S) (the user's)

`src/glossary.js`, `AREA_INFO.S`. First ours in the user's style (2026-12-14), modelled on A's;
then the user wrote their own, after asking how the stack works (page 1, not zero page; push
moves S down; JSR's address is two bytes, high byte pushed first).

The user's draft:

> This is the stack pointer. When the CPU is told to jump to a subroutine, it uses the stack
> pointer to save the RAM address where it will return to when the subroutine is done.
>
> The stack pointer holds one byte: the low byte of the RAM address where the CPU should store the
> return address. The stack itself is just a reserved area in RAM. It is always in page 1 of the
> RAM (high byte $01), so storing the low byte is enough.
>
> When the CPU is told to JSR (jump to subroutine), it "pushes" the return address on to the stack
> where the stack pointer tells it, and the stack pointer is decremented to point to a new empty
> slot for next time. When the CPU is told to RTS (return from subroutine), it "pops" the last
> address from the stack, resumes execution at the address, and moves the stack pointer back up.
>
> There are other instructions and features that use the stack pointer as well.

Tuned with the user (agreed): S points where the *next byte* goes (the address is two bytes, and
S has other uses); the range $0100 through $01FF in place of "high byte $01"; "moves down two
slots", one per byte; "pull" not "pop", matching PLA and PLP; RTS's steps in their real order;
the last line names PHA/PLA and interrupts; "on to" to "onto"; the user dropped "where" from
"the RAM address where it will return to". Simplified on purpose: JSR really pushes the address
of its own last byte, and RTS adds one.

Voice notes: leads with *why* the part exists (getting back from a subroutine), before how it
works; "When the CPU is told to…" as the pattern for instructions; quoted terms ("pushes",
"pulls") introduced as words, not jargon. Paragraph breaks (a blank line in the source) are now
rendered in area and block panels.

## 18. Processor status flags (ours, in the user's style)

`src/glossary.js`, `AREA_INFO.FLAGS`. Proposed by us (2026-12-14) as a "name first, purpose
first" candidate; approved by the user as written.

Before:

> Single bits that remember facts about recent results: N (negative), V (overflow), D (decimal
> mode), I (interrupts off), Z (zero), C (carry). Branches test them. Programs can read and set
> them. Not a neat block: the flag cells are scattered among the control logic.

Now: opens "These are the processor status flags", says what a flag is for (a later instruction
decides what to do), one sentence per flag, then "Instructions like BEQ and BNE…". Simplified on
purpose: C after a subtraction means "no borrow"; not every instruction sets every flag.

## 19. X register (ours, in the user's style)

`src/glossary.js`, `AREA_INFO.X`. Proposed by us (2026-12-14); approved by the user as written.

Before:

> An index register: one byte, mostly used as a counter or an offset. LDA $10FF,X reads from
> $10FF plus X; INX adds one to it. Programs can read and set it.

Now: opens "This is the X register", says what programs use it for (stepping through a list,
counting), then "Instructions like…" for indexing, INX/DEX, and LDX/STX, and closes on the
memory cells, like A's.

## 20. Y register (ours, in the user's style)

`src/glossary.js`, `AREA_INFO.Y`. Proposed by us (2026-12-14) at the user's request to be
clearer about why there is a Y as well as an X; approved as written ("now I know the
distinction").

Before:

> The other index register, the same as X but used by a few different instructions. Programs can
> read and set it.

Now: why two (two lists at once, or a count and a position), then how they differ: only Y
works with a pointer in RAM, LDA ($20),Y; only X goes to and from the stack pointer. Left out
on purpose: X's own pointer mode, LDA ($20,X), rarely used.

## 21. Program counter, PCL and PCH (ours, in the user's style)

`src/glossary.js`, `AREA_INFO.PCL` and `.PCH`. Proposed by us (2026-12-14); approved by the
user, who asked for "next instruction" in place of "next byte". Accurate between instructions;
partway through one, the PC points at its next byte, so a sentence was added: an instruction is
one to three bytes, and the PC goes up by one for each byte fetched.

Before (PCL):

> With PCH, the address of the next byte of the program. It goes up by one for each byte the CPU
> fetches, so the CPU walks through the program. A jump just loads a new value into it.

Before (PCH):

> The top half of the program counter (see PCL). When PCL rolls over from $FF to $00, PCH goes up
> by one.

Now: PCL says what the program counter is for (keeping the CPU's place), then the byte count,
JMP, and JSR (tying it to the stack pointer, 17). PCH points to PCL and adds the tens-digit
comparison for the rollover.

## 22. Decode PLA (ours, in the user's style)

`src/glossary.js`, `AREA_INFO['DECODE PLA']`. Proposed by us (2026-12-14); approved as written.

Before:

> The CPU's rulebook. Its inputs are the opcode being run (from the instruction register) and the
> step it is on (T0-T5). Each of its 130 rows switches on for one pattern: "any load, at step T0",
> say. Those rows drive the control logic below, which opens and closes the paths between
> registers. It is a grid because every row is the same circuit, just wired to different inputs.

Now: what (the decode PLA), why (how the CPU knows what to do for each instruction), how (opcode
and step in, 130 rows each watching for a pattern, the control logic turning matches into
actions), then why it looks like a grid and what "programmable" means.

## 23. Random control logic (ours, in the user's style)

`src/glossary.js`, `AREA_INFO['RANDOM CONTROL LOGIC']`. Proposed by us (2026-12-14); approved as
written ("love it").

Before:

> The glue between the decode PLA and the datapath. It turns the PLA's rows and the clock into
> about fifty control lines (named "dpc...") that connect registers to buses at exactly the right
> moments. Chip designers call this "random logic": not random numbers, just gates placed wherever
> they fit, with no regular pattern like the PLA's grid. It fills the whole band between the
> datapath below and the PLA above, the flags included.

Now: what, why (the PLA's rules into action, on time), how (PLA says what, clock says when,
control lines do it, with three examples; it also keeps the T-step), then the name explained.

## 24. Power (Vcc) (the user's, after ours mirroring their Ground)

`src/glossary.js`, `SUPPLY_INFO.vcc`. Proposed by us (2026-12-14) to match rewrite 1 sentence
for sentence; approved as written.

Before:

> +5 volts, the supply. A wire reads 1 when nothing is pulling it to ground: a small "pull-up"
> tied to power fills it with charge. That trickle is weaker than a transistor pulling down, which
> is why rising waves here charge more slowly than falling ones drain. Power never changes, so it
> never lights in the flow. It shows as hundreds of separate pieces where it connects to chip
> components, but it is all one piece, joined by metal rails that are not shown (visual6502's data
> leaves the power metal out).

Now: Ground's opening ("+5 volts: what every 1 on the CPU is made of") and its phrasings; the
visual6502 aside dropped; "waves" to "signals".

Then the user wrote their own, shorter (2026-12-14), now in the page, "line" made "wire":

> +5 volts: what every 1 on the CPU is made of. Every wire carries one bit, and it's a 1 when it
> carries +5 volts. The wire changes to a 0 when a transistor connects it to ground, draining the
> charge.
>
> Power never changes, so it never lights up in the flow animation. It shows as hundreds of
> separate pieces where it connects to chip components, but this is all one piece, connected by
> metal rails that are not shown.

Left out by the user's choice: why rises are slower than falls (the pull-up is weaker than a
pull-down). Ground (1) got the same paragraph break, before "Ground never changes".

## 25. The step counter (ours, in the user's style)

`src/glossary.js`, `KEY_PARTS` (clock1). Proposed by us (2026-12-14); approved as written. The
user agreed to leave which cycle counts as T0 vague: the overlap between one instruction's end
and the next one's fetch is more than a self-explorer can make clear.

Before:

> Which cycle of the instruction the CPU is in. T0 and T1 are made here from the clock and the
> PLA's "this is the last cycle" rows; T2-T5 run along the PLA itself. The PLA reads the step
> with the opcode, so the same opcode does different things in each cycle.

Knock-on: the control logic's parts list now shows each part's first paragraph only; a click on
a part shows its whole text.

## 26. One-byte instruction (ours, in the user's style)

`src/glossary.js`, `KEY_PARTS` (ONEBYTE). Proposed by us (2026-12-14); approved ("I read the
before and I don't understand. I read the after and I do." The test for every rewrite.)

Before:

> Set for opcodes with no operand (INX, CLC, PHA...). It stops the program counter moving on in
> cycle 2, which is why the next fetch reads the byte cycle 2 already read.

## 27. The ALU's carry in (ours, in the user's style)

`src/glossary.js`, `KEY_PARTS` (alucin). Proposed by us (2026-12-14); approved with one cut by
the user: the INX/INY sentence (they switch the carry in on to add one).

Before:

> Whether the ALU adds an extra 1. ADC takes it from the C flag, INX and INY set it to make their
> "+ 1", and SBC uses it as "no borrow".

## 28. Decimal adjust (ours, in the user's style)

`src/glossary.js`, `KEY_PARTS` (dpc18_#DAA). Proposed by us (2026-12-14); approved as written.
The user was surprised the 6502 has decimal in hardware at all (no multiply, but this): a
candidate for an intro or info card.

Before:

> With the D flag set, ADC counts in decimal: this line corrects the ALU's binary answer, adding 6
> to a digit that went past 9. (It is active low: 0 means on. Its partner DSA does the same for
> SBC.) It fires only for ADC in decimal mode.

## 29. Decimal adjust, subtracting (new; ours, in the user's style)

`src/glossary.js`, `DSA` (shown for the dpc22 wire, by either of its names). The user asked
about the subtraction partner mentioned in 28 (2026-12-14). It had only the generic control-line
text ("it connects decimal adjust after subtracting (off)"). Approved as written; shown for a
click on the wire only, not added to the parts list. Checked: $10 - $01 is $0F in binary; 6 off
the low digit gives $09.

## 30. Interrupt going (ours, in the user's style)

`src/glossary.js`, `KEY_PARTS` (INTG). Proposed by us (2026-12-14); approved as written.

Before:

> Set while the CPU is taking an interrupt (IRQ, NMI or reset). It makes the next fetch a BRK in
> disguise: the same push-and-jump sequence, without reading an opcode from RAM.

Fixed: the CPU does read the opcode byte, then ignores it ("instead of using the opcode it just
read"), not "without reading" one.

## 31. Reset going (ours, in the user's style)

`src/glossary.js`, `KEY_PARTS` (RESG). Proposed by us (2026-12-14); approved ("good enough").

Before:

> Set while RES is being handled. The reset sequence goes through the same steps as an
> interrupt, but only pretends to push: R/W stays high, so nothing is written.

"Usually $FD": S powers up at whatever value it happens to hold, most often $00.

## 32. Vector select (ours, in the user's style)

`src/glossary.js`, `KEY_PARTS` (VEC0). Proposed by us (2026-12-14); approved, with the user
asking for NMI and IRQ to be defined ("your call": parentheses, as the part texts have no
tooltips). Defined in full in Interrupt going (30): IRQ (interrupt request), the everyday kind a
program can switch off with the I flag; NMI (non-maskable interrupt), which it can't. Here,
briefly again.

Before:

> Picks which address the CPU jumps through when an interrupt or reset is taken: $FFFA for NMI,
> $FFFC for reset, $FFFE for IRQ and BRK.

## 33. Ready (ours, in the user's style)

`src/glossary.js`, `KEY_PARTS` (notRdy0). Proposed by us (2026-12-14); approved ("perfect").
Added: the C64's video chip pulling RDY to borrow the memory; RDY ignored on writes (NMOS).

Before:

> Follows the RDY pin. When the board pulls RDY low (slow memory that needs more time), this holds
> the CPU in the cycle it's in, repeating its read until RDY comes back.

## 34. The control-line drivers (ours, in the user's style)

`src/glossary.js`, `KEY_PARTS` (dpc3_SBX). Proposed by us (2026-12-14); the user asked why
"this one" and what about SBY and the rest, then agreed: the text is about the whole row (44
lines, dpc0 to dpc43, names read source first), and its button lights all 44 wires, not just SBX.
Knock-on: the random control logic (23) says "44 control lines", not "about fifty".

Before:

> Along the bottom edge, next to the datapath, a row of drivers turns the logic's decisions into
> the "dpc" control lines that run down into the registers. This one, SBX, copies the special bus
> into X: it fires for TAX, INX and LDX.

Also (2026-12-14): the parts list shows each part's first paragraph; a lit part shows the rest.

## 35. Ground: why two pins (ours, approved)

`src/glossary.js`, `SUPPLY_INFO.vss`, a paragraph added to the user's Ground text (1), at their
question "why two pins?" (2026-12-14). The user: "It hints at the gritty physical realities this
symphonic thing has to work within." Reasoning, not a MOS document: the second pad (pin 21) sits
among the address pads, by their drivers (placed from the die photo; src/package.js SUPPLY_PADS).

> Ground comes in on two pins, 1 and 21. All the electrical current the CPU uses leaves through ground,
> and the drivers for the address pins draw big bursts when an address changes. The second
> ground pin, right beside those drivers, gives those bursts their own way out, so they don't
> lift the ground under the rest of the chip, where a 0 has to stay a 0.

Also: pins 1 and 21, and every ground piece on the die, are one card ("Pins 1 and 21: VSS"), one
entry in back and next; the same for VCC.

"Every bit of current" became "All the electrical current" (the user, 2026-12-14): "bit" read as
a bit, in a text about bits.
