// What things on the die are, in plain words, for the info panel: the areas, power and ground,
// and the named signals (visual6502's names, expanded). A toy's explanations: simple, but each
// should give the right idea (see docs/DESIGN.md on feel over accuracy).

// --- the areas (labels as src/areas.js gives them) ---------------------------------------------

// What a latch is, for the address latches (the user's draft, reworked).
const LATCH = `While the CPU works, something needs to keep the address steady on the address
  lines for RAM to read. That's what latches do: they hold the last value the CPU put in them
  until it puts in a new one, so the CPU can carry on working while RAM looks the address up.`;

export const AREA_INFO = {
  // The user's own words (docs/REWRITES.md, 3), tuned: STA's direction, "add to / subtract
  // from", "most", and a typo.
  A: ['Accumulator (A)', `This is the CPU's main workspace. It holds one byte. Instructions like LDA load
    values here. Instructions like STA store its value to RAM. This is where most arithmetic results
    show up. Instructions like ADC and SBC add values to it and subtract values from it. It is made of
    eight 1-bit memory cells stacked top to bottom, bit 0 at the top.`],
  X: ['X register', `An index register: one byte, mostly used as a counter or an offset. LDA $10FF,X reads
    from $10FF plus X; INX adds one to it. Programs can read and set it.`],
  Y: ['Y register', `The other index register, the same as X but used by a few different instructions.
    Programs can read and set it.`],
  S: ['Stack pointer (S)', `Where the next byte pushed onto the stack will go. The stack lives in memory page
    $01 ($0100-$01FF); S is the low byte of the address and counts down as things are pushed.
    JSR uses it to remember where to return to.`],
  PCL: ['Program counter, low byte (PCL)', `With PCH, the address of the next byte of the program.
    It goes up by one for each byte the CPU fetches, so the CPU walks through the program. A jump
    just loads a new value into it.`],
  PCH: ['Program counter, high byte (PCH)', `The top half of the program counter (see PCL). When PCL
    rolls over from $FF to $00, PCH goes up by one.`],
  // The user's own words (docs/REWRITES.md, 12), tuned: shared between ABL and ABH, and "until
  // it puts in a new one" for "until it writes something new" (it isn't a RAM write).
  ABL: ['Address bus latch, low byte (ABL)', `This latch holds the low byte of the address, for the
    address lines A0 to A7. ${LATCH}`],
  ABH: ['Address bus latch, high byte (ABH)', `This latch holds the high byte of the address, for the
    address lines A8 to A15. Its cells sit along the bottom edge, near their pins. ${LATCH}`],
  // The user's own words (docs/REWRITES.md, 5), tuned: where its inputs come from and its result
  // goes (not only A), "the CPU's", "shift", "its".
  ALU: ['Arithmetic logic unit (ALU)', `This is the CPU's calculator. It can add or subtract two bytes,
    perform bitwise logic on them like AND, OR, or XOR, or shift the bits of one byte. It remembers
    nothing of its own: it takes its two inputs from elsewhere and sends the result right back out. It
    can also compute addresses.`],
  // The user's latch text (docs/REWRITES.md, 12), reworked for the data lines, which go both ways.
  DATA: ['Data latches', `These latches connect the CPU to the data lines, D0 to D7. Because the data
    lines go both ways, there are two. On a write, the output latch holds the byte the CPU is
    sending, keeping it steady on the data lines while RAM stores it, so the CPU can carry on
    working. On a read, the input latch catches the byte RAM sends back at the very end of the
    cycle, and holds it for the CPU to use in the next one.`],
  // Ours (2026-12-13), for the user to tune: the two outlines on the area map.
  '6502 DIE': ['The 6502 die', `This is the 6502 itself: a slice of silicon about 4.3 by 4.6 mm,
    smaller than a fingernail. Its 4,528 transistors are built from three layers, metal, polysilicon
    and diffusion, which you can show or hide with Layers. The squares round the edge are pads, where
    wires connect the chip to the outside world.`],
  PACKAGE: ['The package', `The package protects the fragile chip and connects it to a circuit
    board. Hair-thin wires run from the chip's pads to the 40 pins, which plug into the board. A real
    6502 package is about 52 by 15 mm, much bigger than the chip inside; here it's drawn smaller, to
    fit around the chip.`],
  'DECODE PLA': ['Decode PLA (programmable logic array)', `The CPU's rulebook. Its inputs are the opcode being
    run (from the instruction register) and the step it is on (T0-T5). Each of its 130 rows switches
    on for one pattern: "any load, at step T0", say. Those rows drive the control logic below,
    which opens and closes the paths between registers. It is a grid because every row is the
    same circuit, just wired to different inputs.`],
  FLAGS: ['Processor status flags (P)', `Single bits that remember facts about recent results: N (negative),
    V (overflow), D (decimal mode), I (interrupts off), Z (zero), C (carry). Branches test them.
    Programs can read and set them. Not a neat block: the flag cells are scattered among the
    control logic.`],
  'RANDOM CONTROL LOGIC': ['Random control logic', `The glue between the decode PLA and the datapath. It turns the
    PLA's rows and the clock into about fifty control lines (named "dpc...") that connect registers
    to buses at exactly the right moments. Chip designers call this "random logic": not random
    numbers, just gates placed wherever they fit, with no regular pattern like the PLA's grid. It
    fills the whole band between the datapath below and the PLA above, the flags included.`],
};

// Some of the parts scattered through the random control logic, for its panel (each can be lit
// on the die) and for a click on the wire itself. Picked because their gates sit in that band:
// the median of the transistors driving each wire (measured 2026-12-06) is between the datapath
// and the PLA. The names are visual6502's.
export const KEY_PARTS = [
  ['clock1', 'The step counter (T0)', `Which cycle of the instruction the CPU is in. T0 and T1 are made here
    from the clock and the PLA's "this is the last cycle" rows; T2-T5 run along the PLA itself. The PLA
    reads the step with the opcode, so the same opcode does different things in each cycle.`],
  ['ONEBYTE', 'One-byte instruction', `Set for opcodes with no operand (INX, CLC, PHA...). It stops the program
    counter moving on in cycle 2, which is why the next fetch reads the byte cycle 2 already read.`],
  ['alucin', "The ALU's carry in", `Whether the ALU adds an extra 1. ADC takes it from the C flag, INX and INY
    set it to make their "+ 1", and SBC uses it as "no borrow".`],
  ['dpc18_#DAA', 'Decimal adjust', `With the D flag set, ADC counts in decimal: this line corrects the ALU's
    binary answer, adding 6 to a digit that went past 9. (It is active low: 0 means on. Its partner
    DSA does the same for SBC.) It fires only for ADC in decimal mode.`],
  ['INTG', 'Interrupt going', `Set while the CPU is taking an interrupt (IRQ, NMI or reset). It makes the
    next fetch a BRK in disguise: the same push-and-jump sequence, without reading an opcode from RAM.`],
  ['RESG', 'Reset going', `Set while RES is being handled. The reset sequence goes through the same steps as
    an interrupt, but only pretends to push: R/W stays high, so nothing is written.`],
  ['VEC0', 'Vector select', `Picks which address the CPU jumps through when an interrupt or reset is taken:
    $FFFA for NMI, $FFFC for reset, $FFFE for IRQ and BRK.`],
  ['notRdy0', 'Ready', `Follows the RDY pin. When the board pulls RDY low (slow memory that needs more time),
    this holds the CPU in the cycle it's in, repeating its read until RDY comes back.`],
  ['dpc3_SBX', 'The control-line drivers', `Along the bottom edge, next to the datapath, a row of drivers turns
    the logic's decisions into the "dpc" control lines that run down into the registers. This one, SBX,
    copies the special bus into X: it fires for TAX, INX and LDX.`],
];
const KEY_PART_INFO = Object.fromEntries(KEY_PARTS.map(([n, t, d]) => [n, [t, d.replace(/\s+/g, ' ')]]));

// --- power and ground --------------------------------------------------------------------------

export const SUPPLY_INFO = {
  // The user's own words (docs/REWRITES.md, 1): keep as written. Checked: all accurate.
  vss: ['Ground (Vss)', `0 volts: what every 0 on the CPU is made of. Every wire carries one bit, and it's a 0
    when a transistor connects the wire down to ground. Ground never changes, so it never lights up in the flow animation. It
    shows as hundreds of separate pieces where it connects to chip components, but this is all one
    piece, connected by metal rails that are not shown.`],
  vcc: ['Power (Vcc)', `+5 volts, the supply. A wire reads 1 when nothing is pulling it to ground: a small
    "pull-up" tied to power fills it with charge. That trickle is weaker than a transistor pulling
    down, which is why rising waves here charge more slowly than falling ones drain. Power never
    changes, so it never lights in the flow. It shows as hundreds of separate pieces where it
    connects to chip components, but it is all one piece, joined by metal rails that are not shown
    (visual6502's data leaves the power metal out).`],
};

// --- named signals -----------------------------------------------------------------------------

const REG = {
  a: 'Accumulator (A)', x: 'X register', y: 'Y register', s: 'Stack pointer (S)',
  pcl: 'Program counter, low byte', pch: 'Program counter, high byte',
  abl: 'Address bus latch, low byte', abh: 'Address bus latch, high byte',
  idl: 'Data input latch', dor: 'Data output register', ir: 'Instruction register',
};
const FLAG = { 0: ['C', 'carry'], 1: ['Z', 'zero'], 2: ['I', 'interrupts off'], 3: ['D', 'decimal mode'],
  6: ['V', 'overflow'], 7: ['N', 'negative'] };

// The datapath control lines: each connects one thing to another while it is on. visual6502's
// suffixes read source then destination ("SBX": the special bus into X).
const DPC = {
  'ADL/ABL': 'the internal address bus (low) into the address latch ABL',
  'ADH/ABH': 'the internal address bus (high) into the address latch ABH',
  YSB: 'Y onto the special bus', SBY: 'the special bus into Y',
  XSB: 'X onto the special bus', SBX: 'the special bus into X',
  SSB: 'the stack pointer onto the special bus', SADL: 'the stack pointer onto the address bus (low)',
  SBS: 'the special bus into the stack pointer', SS: 'the stack pointer keeps its value (refreshed)',
  nDBADD: "the data bus, inverted, into the ALU's B input (for subtracting)",
  DBADD: "the data bus into the ALU's B input", ADLADD: "the address bus (low) into the ALU's B input",
  SBADD: "the special bus into the ALU's A input", '0ADD': "zero into the ALU's A input",
  ORS: 'the ALU to OR', SRS: 'the ALU to shift right', ANDS: 'the ALU to AND', EORS: 'the ALU to XOR',
  SUMS: 'the ALU to add', '#DAA': 'decimal adjust after adding (off)', '~DAA': 'decimal adjust after adding',
  ADDSB7: "the ALU's result, bit 7, onto the special bus", ADDSB06: "the ALU's result, bits 0-6, onto the special bus",
  ADDADL: "the ALU's result onto the address bus (low)",
  '#DSA': 'decimal adjust after subtracting (off)', '~DSA': 'decimal adjust after subtracting',
  SBAC: 'the special bus into the accumulator', ACSB: 'the accumulator onto the special bus',
  SBDB: 'the special bus onto the data bus', ACDB: 'the accumulator onto the data bus',
  SBADH: 'the special bus onto the address bus (high)', '0ADH0': 'zero onto the address bus (high), bit 0',
  '0ADH17': 'zero onto the address bus (high), bits 1-7', ADHPCH: 'the address bus (high) into PCH',
  PCHPCH: 'PCH keeps its value (refreshed)', PCHADH: 'PCH onto the address bus (high)',
  PCHDB: 'PCH onto the data bus', PCLC: 'a carry out of PCL', PCHC: 'a carry out of PCH',
  '#IPC': 'add one to the program counter (off)', '~IPC': 'add one to the program counter',
  PCLDB: 'PCL onto the data bus', PCLADL: 'PCL onto the address bus (low)',
  PCLPCL: 'PCL keeps its value (refreshed)', ADLPCL: 'the address bus (low) into PCL',
  'DL/ADL': 'the data latch onto the address bus (low)', 'DL/ADH': 'the data latch onto the address bus (high)',
  'DL/DB': 'the data latch onto the data bus',
};

const PINS = {
  // The user's own words (docs/REWRITES.md, 2), with "powered / not powered" made "high (1) /
  // low (0)": the pin is always powered; its level is what changes. The third item is the pin
  // panel's line under the title, in place of the generic direction.
  rw: ['R/W pin (read/write)', `The read/write output signal controls the direction of data transfer. When
    it's high (1), the CPU reads one byte of data from RAM (lines D0 through D7). When it's low (0), the
    CPU writes one byte of data to the RAM. In either case, the RAM location being read or written is
    determined by the number encoded in the address lines A0 through A15.`, 'Read/Write Output'],
  sync: ['SYNC pin', 'High during the cycle in which the CPU fetches an opcode: tells the board "a new instruction starts here".'],
  clk0: ['φ0 in (clock in)', `The clock arriving from outside. Each time it falls, φ1 begins; each time it
    rises, φ2 begins. Everything on the CPU steps in time with it.`],
  cp1: ['φ1, inside the CPU', `Made from φ0 on the CPU. High during the first half of each cycle, when
    the CPU sets up: the buses are charged up and the address goes out.`],
  cclk: ['φ2, inside the CPU', `Made from φ0 on the CPU. High during the second half of each cycle,
    when data moves: registers are read and written and RAM's byte is caught.`],
  clk1out: ['φ1 out pin', 'A copy of the CPU\'s φ1, sent out so the rest of the computer can keep in step with it.'],
  clk2out: ['φ2 out pin', 'A copy of the CPU\'s φ2, sent out so the rest of the computer can keep in step with it. RAM is usually timed from this one.'],
  res: ['RESET pin', 'Held low to restart the CPU; it then reads where to start from addresses $FFFC-$FFFD.'],
  irq: ['IRQ pin (interrupt request)', 'Pulled low by a device that wants attention, unless the I flag says to ignore it.'],
  nmi: ['NMI pin (non-maskable interrupt)', 'Like IRQ, but it can\'t be ignored.'],
  rdy: ['RDY pin (ready)', 'Pulled low by memory too slow to answer in time: the CPU holds still on a read until it goes high.'],
  so: ['SO pin (set overflow)', 'Sets the V flag from outside: a rarely used shortcut for disk drives.'],
};

// What a node is, from its names: [title, text], or null for a name we don't know. A pin's
// entry may carry a third item, the line under the title in its pin panel.
export function describeName(name) {
  let m;
  if (PINS[name]) return PINS[name];
  if (KEY_PART_INFO[name]) return KEY_PART_INFO[name];
  if ((m = /^(not)?(a|x|y|s|pcl|pch|abl|abh|idl|dor|ir)(\d)$/.exec(name))) {
    const [, not, r, bit] = m;
    const what = REG[r];
    const area = { a: 'A', x: 'X', y: 'Y', s: 'S', pcl: 'PCL', pch: 'PCH', abl: 'ABL', abh: 'ABH', idl: 'DATA', dor: 'DATA' }[r];
    const text = r === 'ir'
      ? `The instruction register holds the opcode being run, for the decode PLA to read.`
      : AREA_INFO[area]?.[1] ?? '';
    return [`${what}, bit ${bit}${not ? ' (inverted)' : ''}`, (not
      ? `One memory cell holds its bit on a pair of wires, each the opposite of the other, which keep each other set. This is the opposite one. `
      : `One memory cell of the register: this wire is the bit. `) + text];
  }
  if ((m = /^p(\d)$/.exec(name)) && FLAG[m[1]]) {
    const [l, w] = FLAG[m[1]];
    return [`${l} flag (${w})`, `One of the status flags: a single bit. ` + AREA_INFO.FLAGS[1]];
  }
  if ((m = /^ab(\d+)$/.exec(name))) return [`Address pin A${m[1]}`, `One of the 16 wires that tell RAM which byte the CPU wants. Together they make a number from $0000 to $FFFF.`];
  if ((m = /^db(\d)$/.exec(name))) return [`Data pin D${m[1]}`, `One of the 8 wires the byte itself travels on, into the CPU on a read, out on a write.`];
  if ((m = /^dpc-?\d+_(.+)$/.exec(name)) && DPC[m[1]]) return [`Control line: ${m[1]}`, `One of the datapath control lines from the random control logic. While it is on, it connects ${DPC[m[1]]}.`];
  if ((m = /^op-(.+)$/.exec(name))) return [`Decode PLA row: ${m[1]}`, `One of the decode PLA's 130 rows. It switches on when the opcode and the step (T0-T5) match its pattern, here "${m[1]}", and tells the control logic what to do next.`];
  if ((m = /^(idb|sb|adl|adh)(\d)$/.exec(name))) {
    const bus = { idb: 'Internal data bus', sb: 'Special bus', adl: 'Internal address bus, low', adh: 'Internal address bus, high' }[m[1]];
    return [`${bus}, bit ${m[2]}`, `A bus: a shared wire that runs across the datapath, through every register. Control lines decide which register puts its bit on it and which takes it off. Between those moments it is charged up, waiting.`];
  }
  if ((m = /^(alua|alub)(\d)$/.exec(name))) return [`ALU input ${m[1] === 'alua' ? 'A' : 'B'}, bit ${m[2]}`, `A latch that holds one of the two numbers the ALU works on.`];
  if ((m = /^(not)?alu(\d)$/.exec(name))) return [`ALU result, bit ${m[2]}${m[1] ? ' (inverted)' : ''}`, `The ALU's answer, held until it is sent on to a bus.`];
  if ((m = /^(clock1|clock2|t2|t3|t4|t5)$/.exec(name))) {
    const t = { clock1: 'T0', clock2: 'T1' }[name] ?? name.toUpperCase();
    return [`Timing step ${t}`, `The CPU counts the cycles of each instruction, T0, T1, T2 and on. This line is on (low) during ${t}. The decode PLA reads it with the opcode to know what to do now.`];
  }
  if ((m = /^pd(\d)$/.exec(name))) return [`Predecode, bit ${m[1]}`, `The byte just read from RAM, on its way into the instruction register, checked early for a few things (is it a one-byte instruction?).`];
  if (/^(vcc|vss)$/.test(name)) return SUPPLY_INFO[name];
  return null;
}

// RAM and the clock, the boxes off the die.
export const BLOCK_INFO = {
  // Ours, in the user's style (docs/REWRITES.md, 9). The user's point to be sure of: the data
  // lines go both ways, and R/W says which.
  address: ['Address lines (A0-A15)', `These sixteen lines carry an address from the CPU to RAM: a
    16-bit number, one bit per line, A0 the lowest bit and A15 the highest. Together they pick one
    of 65,536 places in RAM. They only go one way: the CPU always sets them, and RAM only listens.
    On the CPU, A0 to A11 are on the left side and A12 to A15 on the right.`],
  data: ['Data lines (D0-D7)', `These eight lines carry one byte between the CPU and RAM, one bit
    per line, D0 the lowest bit and D7 the highest. Unlike the address lines, they go both ways,
    and the R/W pin says which way. When R/W is high (1), the CPU is reading: RAM finds the byte at
    the address on the address lines and puts it on the data lines for the CPU to take. When R/W
    is low (0), the CPU is writing: it puts a byte on the data lines, and RAM stores it at that
    address. Only one side sets the lines at a time: cyan when RAM does, amber when the CPU does.`],
  ram: ['RAM (memory)', `Where the program and its data live: 65,536 bytes, each with its own address
    ($0000-$FFFF). The CPU has no memory of its own beyond its registers, so it is forever asking
    RAM for bytes and handing bytes back. The CPU puts an address on A0-A15 and says read or write
    on R/W; on a read RAM looks the byte up and sends it back on D0-D7, on a write it takes the byte
    the CPU sends. RAM has to answer before φ2 ends: the CPU grabs whatever is on the data pins at
    that moment, without waiting.`],
  clock: ['Clock', `A crystal oscillator on the board, ticking at a steady rate (1 MHz in a real
    computer of the time: a million cycles a second). It sends one wave to pin 37, φ0. Each fall
    starts a φ1 half (the CPU sets up: buses charge, the address goes out), each rise a φ2 half
    (data moves). Everything on the CPU steps in time with it, and nothing happens faster than the
    slowest step allows: that limit is what sets a chip's top speed.`],
};
