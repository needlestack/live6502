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
  // Ours, in the user's style, approved by the user (docs/REWRITES.md, 19).
  X: ['X register', `This is the X register. When a program needs to step through a list of bytes
    in RAM, or count how many times something has happened, it uses X. It holds one byte.

    Instructions like LDA $10FF,X read from the address $10FF plus X, so changing X moves along the
    list. Instructions like INX and DEX add one to X and subtract one from it. Instructions like LDX
    load values here, and STX stores its value in RAM. It is made of eight 1-bit memory cells
    stacked top to bottom, bit 0 at the top.`],
  // Ours, in the user's style, approved by the user (docs/REWRITES.md, 20). The user's point:
  // say why there are two index registers, and how Y differs from X.
  Y: ['Y register', `This is the Y register. It does the same job as X, and having two means a
    program can step through two lists at once. For example, it can read from one list with X and
    write to another with Y, or keep a count in one while it moves along a list with the other. It
    holds one byte.

    The two are not quite interchangeable. Only Y works with a pointer kept in RAM: LDA ($20),Y
    reads the two bytes at $20 and $21 as an address, adds Y, and reads from there. This lets a
    program use a list that could be anywhere in memory. Only X can be copied to or from the stack
    pointer, with TXS and TSX. Instructions like INY, DEY, LDY, and STY work just as they do for X.
    It is made of eight 1-bit memory cells stacked top to bottom, bit 0 at the top.`],
  // The user's own words (docs/REWRITES.md, 17), tuned with them.
  S: ['Stack pointer (S)', `This is the stack pointer. When the CPU is told to jump to a subroutine,
    it uses the stack pointer to save the RAM address it will return to when the subroutine is done.

    The stack pointer holds one byte: the low byte of the RAM address where the next byte saved on
    the stack will go. The stack itself is just a reserved area in RAM. It is always in page 1 of
    the RAM, $0100 through $01FF, so storing the low byte is enough.

    When the CPU is told to JSR (jump to subroutine), it "pushes" the return address onto the stack
    where the stack pointer tells it. An address is two bytes, so the stack pointer moves down two
    slots, to a new empty slot for next time. When the CPU is told to RTS (return from subroutine),
    it "pulls" the address back off the stack, moves the stack pointer back up, and resumes
    execution at that address.

    Other instructions use the stack too: PHA and PLA push and pull the accumulator, and an
    interrupt saves the program counter and flags there.`],
  // Ours, in the user's style, approved by the user (docs/REWRITES.md, 21). "Next instruction"
  // is the user's; the byte-by-byte count says what happens partway through one.
  PCL: ['Program counter, low byte (PCL)', `This is the low byte of the program counter. The program
    counter is how the CPU keeps its place in a program: it holds the RAM address of the next
    instruction to fetch. An address is two bytes, so the program counter is split in two. PCL
    holds the low byte, and PCH holds the high byte.

    An instruction can be one, two, or three bytes long. Each time the CPU fetches one of those
    bytes, the program counter goes up by one, so the CPU walks through the program in order. When
    the CPU is told to JMP (jump), it just loads a new address into the program counter, and the
    program carries on from there. JSR does the same, after saving the return address on the
    stack.`],
  PCH: ['Program counter, high byte (PCH)', `This is the high byte of the program counter (see PCL
    for the whole story). Most of the time it stays the same while PCL counts up. When PCL rolls
    over from $FF to $00, PCH goes up by one, the way the tens digit goes up when the ones digit
    passes 9.`],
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
    6502 package is about 52 by 15 mm, much bigger than the chip inside.`],
  // Ours, in the user's style, approved by the user (docs/REWRITES.md, 22).
  'DECODE PLA': ['Decode PLA (programmable logic array)', `This is the decode PLA (programmable logic
    array). It is how the CPU knows what to do for each instruction. Every instruction is carried
    out as a series of small steps, and the PLA holds the rules for all of them.

    It looks at two things: the opcode of the instruction being run, kept in the instruction
    register, and which step of that instruction the CPU is on, T0 through T5. Each of its 130 rows
    watches for one pattern, like "any load instruction, at step T0." When a row's pattern matches,
    it switches on, and the control logic below turns it into actions: open this path between two
    registers, tell the ALU to add, and so on.

    It looks like a grid because every row is the same circuit, just wired to watch for a different
    pattern. "Programmable" means the designers could set its patterns easily when they made the
    chip, not that a program can change it.`],
  // Ours, in the user's style, approved by the user (docs/REWRITES.md, 18).
  FLAGS: ['Processor status flags (P)', `These are the processor status flags. Each flag is one bit
    that remembers a fact about a recent result, so that a later instruction can decide what to do
    next.

    Z (zero) is set when a result is zero. N (negative) is set when bit 7 of a result is 1. C
    (carry) holds the bit carried out of an addition, a subtraction, or a shift. V (overflow) is set
    when adding or subtracting signed numbers gives an answer too big to fit. I (interrupt disable)
    and D (decimal mode) are settings rather than results.

    Instructions like BEQ and BNE test a flag and branch, or jump, only if it is set or clear.
    Unlike the registers, the flags are not one neat block: their cells are scattered through the
    control logic.`],
  // Ours, in the user's style, approved by the user (docs/REWRITES.md, 23).
  'RANDOM CONTROL LOGIC': ['Random control logic', `This is the random control logic. It turns the
    PLA's rules into action, at exactly the right moment in each cycle.

    The PLA says what should happen at this step of the instruction. The control logic combines
    that with the clock and drives 44 control lines, named "dpc…" in the chip's notes.
    Each control line opens or closes one path in the datapath below: connect a register to a bus,
    tell the ALU to add, or load a result into A. It also keeps track of which step of the
    instruction the CPU is on, and moves it on to the next one.

    Chip designers call this "random logic." That doesn't mean random numbers: the gates are simply
    placed wherever they fit, with no regular pattern like the PLA's grid. It fills the whole band
    between the PLA above and the datapath below, and the flags are scattered through it.`],
};

// Some of the parts scattered through the random control logic, for its panel (each can be lit
// on the die) and for a click on the wire itself. Picked because their gates sit in that band:
// the median of the transistors driving each wire (measured 2026-12-06) is between the datapath
// and the PLA. The names are visual6502's.
export const KEY_PARTS = [
  // Ours, in the user's style, approved by the user (docs/REWRITES.md, 25). Which cycle is "T0"
  // is left vague on purpose: the overlap between instructions is too much for a self-explorer.
  ['clock1', 'The step counter (T0)', `This is the step counter. It keeps track of which cycle of
    the current instruction the CPU is on, so the PLA can tell the steps of an instruction apart.

    Every instruction takes two to seven cycles, and each cycle does a different part of the work:
    fetch the opcode, fetch an address, read a value, and so on. The step counter counts them: T0,
    T1, T2, and up. The PLA reads the step along with the opcode, so the same opcode can do
    something different in each cycle. When the PLA sees that the instruction's last step is
    coming, it tells the counter to start over for the next instruction.

    The first two steps, T0 and T1, are kept here. The rest, T2 through T5, run along the edge of
    the PLA.`],
  // Ours, in the user's style, approved by the user (docs/REWRITES.md, 26).
  ['ONEBYTE', 'One-byte instruction', `This is the one-byte instruction signal. It switches on for
    instructions that are a single byte long, with nothing after the opcode, like INX, CLC, and PHA.

    In each instruction's second cycle, the 6502 reads the byte after the opcode before it knows
    whether it needs it. Most instructions do need it: it's their value, or part of their address.
    For a one-byte instruction, that byte is really the start of the next instruction. This signal
    stops the program counter from moving past it, so the CPU reads that byte again as the next
    opcode, and nothing is skipped.`],
  // Ours, in the user's style, approved by the user (docs/REWRITES.md, 27).
  ['alucin', "The ALU's carry in", `This is the ALU's carry in. It decides whether the ALU adds an
    extra 1 to its answer.

    When you add numbers by hand, a carry from one column is added into the next. The ALU works on
    one byte at a time, so a program adds bigger numbers a byte at a time, and the carry from each
    byte has to be added into the next one. Instructions like ADC (add with carry) take the carry
    in from the C flag for this. SBC (subtract with carry) uses it too: there, a 1 means nothing
    was borrowed.`],
  // Ours, in the user's style, approved by the user (docs/REWRITES.md, 28). The active-low note
  // stays because the panel shows the wire's level, and a 0 meaning "on" would confuse otherwise.
  ['dpc18_#DAA', 'Decimal adjust', `This is the decimal adjust signal. It lets the 6502 do
    arithmetic in ordinary decimal digits, not just binary.

    Some programs keep numbers as decimal digits, one digit in each half of a byte, so $25 means
    twenty-five. That makes them easy to show on a screen, which is handy for things like scores
    and money. When the D flag is set, ADC adds in this kind of decimal. But the ALU still adds in
    binary, so a digit that goes past 9 comes out wrong. This signal fixes it by adding 6 more,
    which carries it over into the next digit, as it should.

    It is "active low": 0 means on. Its partner, DSA, does the same job for SBC.`],
  // Ours, in the user's style, approved by the user (docs/REWRITES.md, 30).
  ['INTG', 'Interrupt going', `This is the interrupt signal. It switches on while the CPU is
    answering an interrupt: a signal from outside that says "stop what you're doing and deal with
    me." It arrives on one of two pins: IRQ (interrupt request), the everyday kind, which a program
    can switch off with the I flag, or NMI (non-maskable interrupt), which it can't. A keyboard or a timer might send one. Reset uses it too.

    To answer, the CPU has to save its place, jump to the code that handles the interrupt, and
    later come back. The BRK instruction already does exactly that, so the 6502 reuses it. Instead
    of using the opcode it just read, the CPU acts as if it had read BRK: it pushes the program
    counter and flags onto the stack, then jumps to the handler. When the handler is done, RTI
    pulls them back, and the program carries on as if nothing had happened.`],
  // Ours, in the user's style, approved by the user (docs/REWRITES.md, 31).
  ['RESG', 'Reset going', `This is the reset signal. It switches on while the CPU is starting up,
    after the RES pin is pulled low. That happens when the computer is switched on, or when someone
    presses its reset button.

    Reset has to get the CPU to a known starting place, so it reuses the interrupt steps. It jumps
    through the address stored at $FFFC and $FFFD, where the computer keeps the start of its startup
    program. But there's nothing to come back to, so the CPU only pretends to save its place. It
    goes through the three push steps with R/W held high, so nothing is written, and the stack
    pointer simply moves down three. That is why S usually starts at $FD after a reset.`],
  // Ours, in the user's style, approved by the user (docs/REWRITES.md, 32).
  ['VEC0', 'Vector select', `This is the vector select signal. It helps pick where the CPU goes when
    an interrupt or reset happens.

    The CPU doesn't have the addresses of its interrupt and startup code built in. Instead, the
    last six bytes of memory hold three addresses, called vectors, that the computer's makers fill
    in: $FFFA and $FFFB for NMI (the interrupt a program can't switch off), $FFFC and $FFFD for
    reset, and $FFFE and $FFFF for IRQ (the everyday interrupt) and BRK. When an interrupt or reset
    happens, the CPU reads the two bytes of the right vector and jumps to the address they hold.
    This signal and its partner, VEC1, choose which of the three it reads.`],
  // Ours, in the user's style, approved by the user (docs/REWRITES.md, 33).
  ['notRdy0', 'Ready', `This is the ready signal. It lets the rest of the computer make the CPU
    wait.

    The CPU expects RAM to answer within half a cycle, and it never waits on its own. Some memory
    and other chips are slower than that, so the computer can pull the RDY (ready) pin low to say
    "not yet." This signal follows that pin. While it's low, the CPU stays in the cycle it's in,
    repeating the same read until RDY goes high again, and then carries on as if nothing had
    happened. The Commodore 64 uses it too: its video chip pulls RDY low to borrow the memory for
    itself.

    On the original 6502, RDY only holds up reads. A write goes ahead regardless.`],
  // Ours, in the user's style, approved by the user (docs/REWRITES.md, 34). The fourth item: the
  // wires its button lights, here every control line (dpc0 to dpc43), not just SBX.
  ['dpc3_SBX', 'The control-line drivers', `These are the control-line drivers. They are where the
    control logic's decisions turn into action in the datapath.

    There are 44 of them, one for each control line: a long wire that runs down into the registers
    below. Each line opens one path while it's on. Their names say what they connect, source first.
    SBX copies the special bus (one of the shared wires that carry bytes between the registers)
    into X, XSB puts X onto the special bus, SBY copies it into Y, and so on. A control line has to
    switch many transistors at once, all along its length, so each one needs a strong driver to
    switch quickly.

    The drivers sit in a row along the bottom edge of the control logic, right next to the datapath
    they control.`, /^dpc\d+_/],
];
// Each paragraph's source line breaks folded to spaces; the blank lines between paragraphs kept.
const flatten = d => d.split(/\n\s*\n/).map(p => p.replace(/\s+/g, ' ').trim()).join('\n\n');
// Parts with their own text that aren't in the panel's list (a sampler: decimal adjust already
// stands for this pair there). Without an entry, a click on the wire got the generic control-line
// text, which read "it connects decimal adjust after subtracting (off)".
// Ours, in the user's style, approved by the user (docs/REWRITES.md, 29).
const DSA = ['Decimal adjust, subtracting', `This is the decimal adjust signal for subtraction, the
  partner of the one for addition. When the D flag is set, SBC subtracts in decimal digits. But the
  ALU still subtracts in binary, so a digit that has to borrow comes out wrong: 0 minus 1 gives 15,
  not 9. This signal fixes it by taking 6 more away from that digit, which turns 15 into 9, as it
  should.

  It is "active low": 0 means on.`];
const KEY_PART_INFO = Object.fromEntries([
  ...KEY_PARTS.map(([n, t, d]) => [n, t, d]),
  // The wire has two names in visual6502's notes, one per reading of its level; either may come first.
  ['dpc22_#DSA', ...DSA], ['dpc22_~DSA', ...DSA],
].map(([n, t, d]) => [n, [t, flatten(d)]]));

// --- power and ground --------------------------------------------------------------------------

export const SUPPLY_INFO = {
  // The user's own words (docs/REWRITES.md, 1): keep as written. Checked: all accurate. The
  // two-pins paragraph is ours, approved by the user (docs/REWRITES.md, 35).
  vss: ['Ground (Vss)', `0 volts: what every 0 on the CPU is made of. Every wire carries one bit, and
    it's a 0 when a transistor connects the wire down to ground.

    Ground comes in on two pins, 1 and 21. All the electrical current the CPU uses leaves through ground,
    and the drivers for the address pins draw big bursts when an address changes. The second
    ground pin, right beside those drivers, gives those bursts their own way out, so they don't
    lift the ground under the rest of the chip, where a 0 has to stay a 0.

    Ground never changes, so it never lights up in the flow animation. It shows as hundreds of
    separate pieces where it connects to chip components, but this is all one piece, connected by
    metal rails that are not shown.`],
  // The user's own words (docs/REWRITES.md, 24), "line" made "wire".
  vcc: ['Power (Vcc)', `+5 volts: what every 1 on the CPU is made of. Every wire carries one bit, and
    it's a 1 when it carries +5 volts. The wire changes to a 0 when a transistor connects it to
    ground, draining the charge.

    Power never changes, so it never lights up in the flow animation. It shows as hundreds of
    separate pieces where it connects to chip components, but this is all one piece, connected by
    metal rails that are not shown.`],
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
  if ((m = /^op-(.+)$/.exec(name))) return [`Decode PLA row: ${m[1]}`, `One of the decode PLA's 130 rows. It switches on when the opcode and the step (T0 through T5) match its pattern, here "${m[1]}", and tells the control logic what to do next.`];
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
  clock: ['Clock', `This is the clock: a crystal oscillator outside the CPU that sets the pace for
    the whole system. In a real computer of the time it ticked at a steady 1 MHz: a million cycles
    a second. It sends a square wave to pin 37 of the CPU. Each falling edge starts the "φ1" half,
    where the CPU sets up: buses charge, and the address goes out. Each rising edge starts the "φ2"
    half, where data moves.

    Everything on the CPU steps in time with the clock, so each half has to last long enough for
    the slowest step in it to settle. That limit is what sets a chip's top speed. On the original 6502, the slowest step fit in half a millionth of a second, so it was
    rated for 1 MHz. Modern versions are rated up to 14 times faster.`],
};
