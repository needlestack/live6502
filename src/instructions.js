// Every documented 6502 instruction (151 opcodes), and what the info panel says about one once
// it has run: what it does, and cycle by cycle what the chip is doing.
//
// The instructions carry no values. The operand, the registers and RAM are the user's inputs
// (the bar below the die), so nothing here can say "$FF + 1 = $00" in advance. Instead each
// addressing mode has a template per cycle, and the numbers in it come from the run itself: the
// address and byte on the bus that cycle (`c.AB`, `c.DB`, straight from the simulated pins), and
// sums worked out from the inputs. Where a mode's length varies (a page crossed, a branch taken)
// there is a template per length, picked by the cycle count the chip actually took.
// `tools/cycles.mjs` runs every opcode and checks both the count and that a template fits.

import { hex } from './sim.js';

const h2 = v => '$' + hex(v & 0xff);
const h4 = v => '$' + hex(v & 0xffff, 4);

// --- addressing modes -------------------------------------------------------------------------

// len: bytes including the opcode. form: how the option list writes it (no values); syntax(n): how
// the panel writes it with the operand n. about: what the mode means, one sentence or two, in the
// shape of the user's "The address will be an absolute address, offset by the value in the X
// register" (docs/REWRITES.md, 7, 8). Used in the description and the tooltips.
export const MODES = {
  imp:  { len: 1, form: '', syntax: () => '',
    about: 'It has no operand: the opcode says everything.' },
  acc:  { len: 1, form: 'A', syntax: () => 'A',
    about: 'It works on the A register itself, so it has no operand.' },
  imm:  { len: 2, form: '#nn', syntax: n => '#' + h2(n),
    about: 'The # means immediate: the value is the byte right after the opcode.' },
  zp:   { len: 2, form: 'zp', syntax: n => h2(n),
    about: 'The address will be a zero-page address: one byte, with a high byte of $00. That saves a byte and a cycle.' },
  zpx:  { len: 2, form: 'zp,X', syntax: n => h2(n) + ',X',
    about: 'The address will be a zero-page address, offset by the value in the X register. It wraps round within page zero.' },
  zpy:  { len: 2, form: 'zp,Y', syntax: n => h2(n) + ',Y',
    about: 'The address will be a zero-page address, offset by the value in the Y register. It wraps round within page zero.' },
  abs:  { len: 3, form: 'abs', syntax: n => h4(n),
    about: 'The address will be an absolute address: two bytes, low byte first.' },
  // "can carry ... takes an extra cycle": true of stores too, which always spend the cycle.
  absx: { len: 3, form: 'abs,X', syntax: n => h4(n) + ',X',
    about: 'The address will be an absolute address, offset by the value in the X register. Adding X can carry into the high byte, which takes an extra cycle to fix.' },
  absy: { len: 3, form: 'abs,Y', syntax: n => h4(n) + ',Y',
    about: 'The address will be an absolute address, offset by the value in the Y register. Adding Y can carry into the high byte, which takes an extra cycle to fix.' },
  indx: { len: 2, form: '(zp,X)', syntax: n => `(${h2(n)},X)`,
    about: 'The address will be read from a pointer in zero page, found at the operand plus the value in the X register.' },
  indy: { len: 2, form: '(zp),Y', syntax: n => `(${h2(n)}),Y`,
    about: 'The address will be read from a pointer in zero page, then offset by the value in the Y register. Adding Y can carry into the high byte, which takes an extra cycle to fix.' },
  ind:  { len: 3, form: '(abs)', syntax: n => `(${h4(n)})`,
    about: 'The new address will be read from a pointer at an absolute address.' },
  rel:  { len: 2, form: 'rel', syntax: (n, target) => h4(branchDest(target, n)),
    about: 'The operand is an offset: how far to branch, from -128 to +127 bytes. A taken branch takes an extra cycle, and another if it lands in a different page.' },
};

// The operand each mode starts with. An edit changes that mode's value, so switching between,
// say, LDA abs,X and STA abs,X keeps it. $10FF sits at a page's end: with X or Y = 1 it crosses.
export const DEFAULT_OPERANDS = {
  imm: 0x42, zp: 0x10, zpx: 0x10, zpy: 0x10, abs: 0x0300, absx: 0x10ff, absy: 0x10ff,
  indx: 0x20, indy: 0x20, ind: 0x0300, rel: 0x04,
};

// The registers and RAM the page starts with. RAM is otherwise zero. $10FF and $1100 hold
// distinct bytes either side of a page boundary, so a load shows which one it read; the pointer
// at $20 points at $10FF, for the indirect modes; $10 holds a negative number, for zero page.
export const DEFAULT_REGS = { a: 0x00, x: 0x00, y: 0x00, s: 0xff, p: 0x30 };
export const DEFAULT_MEM = { 0x0010: 0x80, 0x0020: 0xff, 0x0021: 0x10, 0x10ff: 0x55, 0x1100: 0x66 };

// --- the instructions -------------------------------------------------------------------------

// kind decides the cycle templates: read (fetch a byte and use it), write (store), rmw (read,
// change, write back), implied, branch, and the one-offs. name: what the letters stand for.
// does: finishes "LDA tells the CPU to ..." (the user's shape, docs/REWRITES.md, 7, 8). more: what
// else is worth knowing, mostly the flags; short.
const FLAG_NAMES = { N: 'N (negative)', V: 'V (overflow)', D: 'D (decimal)', I: 'I (interrupts off)', Z: 'Z (zero)', C: 'C (carry)' };
const NZ = 'It sets N and Z: N is bit 7 of the result, and Z means the result is zero.';

const MNEMONICS = {
  // Loads and stores
  LDA: ['Loads & stores', 'read', 'load A', 'load a value from RAM into the A register', NZ],
  LDX: ['Loads & stores', 'read', 'load X', 'load a value from RAM into the X register', NZ],
  LDY: ['Loads & stores', 'read', 'load Y', 'load a value from RAM into the Y register', NZ],
  STA: ['Loads & stores', 'write', 'store A', 'store the value in the A register to RAM', 'It changes no flags.'],
  STX: ['Loads & stores', 'write', 'store X', 'store the value in the X register to RAM', 'It changes no flags.'],
  STY: ['Loads & stores', 'write', 'store Y', 'store the value in the Y register to RAM', 'It changes no flags.'],
  // Transfers
  TAX: ['Transfers', 'implied', 'transfer A to X', 'copy the A register into the X register', NZ],
  TAY: ['Transfers', 'implied', 'transfer A to Y', 'copy the A register into the Y register', NZ],
  TXA: ['Transfers', 'implied', 'transfer X to A', 'copy the X register into the A register', NZ],
  TYA: ['Transfers', 'implied', 'transfer Y to A', 'copy the Y register into the A register', NZ],
  TSX: ['Transfers', 'implied', 'transfer S to X', 'copy the stack pointer (S) into the X register', NZ],
  TXS: ['Transfers', 'implied', 'transfer X to S', 'copy the X register into the stack pointer (S)', 'Unlike the other transfers, it changes no flags.'],
  // Arithmetic
  ADC: ['Arithmetic', 'read', 'add with carry', 'add a value from RAM, plus the carry flag, to the A register',
    `C is set if the sum doesn't fit in a byte, and V if it overflows as a signed number. ${NZ} With the D flag set, it adds in decimal instead.`],
  SBC: ['Arithmetic', 'read', 'subtract with carry', 'subtract a value from RAM from the A register, borrowing one more if the carry flag is clear',
    `So a plain subtraction starts with SEC. C is cleared if it had to borrow. ${NZ}`],
  // Logic
  AND: ['Logic', 'read', 'and', 'combine a value from RAM with the A register, bit by bit: a bit stays 1 only where both are 1', `A way to clear bits. ${NZ}`],
  ORA: ['Logic', 'read', 'or', 'combine a value from RAM with the A register, bit by bit: a bit is 1 where either is 1', `A way to set bits. ${NZ}`],
  EOR: ['Logic', 'read', 'exclusive or', 'combine a value from RAM with the A register, bit by bit: a bit flips where the value has a 1', `A way to toggle bits. ${NZ}`],
  BIT: ['Logic', 'read', 'bit test', 'test bits of a value from RAM against the A register, without changing A',
    'Z is set if A AND the value is zero. N and V are copied from bits 7 and 6 of the value.'],
  // Shifts
  ASL: ['Shifts & rotates', 'rmw', 'arithmetic shift left', 'shift a byte one bit to the left, doubling it', `Bit 7 goes into C, and a 0 comes in at bit 0. ${NZ}`],
  LSR: ['Shifts & rotates', 'rmw', 'logical shift right', 'shift a byte one bit to the right, halving it', `Bit 0 goes into C, and a 0 comes in at bit 7. ${NZ}`],
  ROL: ['Shifts & rotates', 'rmw', 'rotate left', 'rotate a byte one bit to the left, through the carry flag', `Bit 7 goes into C, and the old C comes in at bit 0. ${NZ}`],
  ROR: ['Shifts & rotates', 'rmw', 'rotate right', 'rotate a byte one bit to the right, through the carry flag', `Bit 0 goes into C, and the old C comes in at bit 7. ${NZ}`],
  // Increments
  INC: ['Increments', 'rmw', 'increment memory', 'add one to a byte in RAM', `$FF wraps round to $00. ${NZ}`],
  DEC: ['Increments', 'rmw', 'decrement memory', 'subtract one from a byte in RAM', `$00 wraps round to $FF. ${NZ}`],
  INX: ['Increments', 'implied', 'increment X', 'add one to the X register', `$FF wraps round to $00. ${NZ}`],
  INY: ['Increments', 'implied', 'increment Y', 'add one to the Y register', `$FF wraps round to $00. ${NZ}`],
  DEX: ['Increments', 'implied', 'decrement X', 'subtract one from the X register', `$00 wraps round to $FF. ${NZ}`],
  DEY: ['Increments', 'implied', 'decrement Y', 'subtract one from the Y register', `$00 wraps round to $FF. ${NZ}`],
  // Compares
  CMP: ['Compares', 'read', 'compare with A', 'compare the A register with a value from RAM',
    "It subtracts, keeps only the flags, and throws the result away: Z is set if they're equal, C if A is the same or bigger, and N is bit 7 of the difference. A branch usually follows."],
  CPX: ['Compares', 'read', 'compare with X', 'compare the X register with a value from RAM', "Like CMP: Z is set if they're equal, C if X is the same or bigger."],
  CPY: ['Compares', 'read', 'compare with Y', 'compare the Y register with a value from RAM', "Like CMP: Z is set if they're equal, C if Y is the same or bigger."],
  // Branches
  BPL: ['Branches', 'branch', 'branch if plus', 'branch if the N flag is clear', 'N is clear when the last result was positive (bit 7 is 0).'],
  BMI: ['Branches', 'branch', 'branch if minus', 'branch if the N flag is set', 'N is set when the last result was negative (bit 7 is 1).'],
  BVC: ['Branches', 'branch', 'branch if overflow clear', 'branch if the V flag is clear', ''],
  BVS: ['Branches', 'branch', 'branch if overflow set', 'branch if the V flag is set', ''],
  BCC: ['Branches', 'branch', 'branch if carry clear', 'branch if the C flag is clear', ''],
  BCS: ['Branches', 'branch', 'branch if carry set', 'branch if the C flag is set', ''],
  BNE: ['Branches', 'branch', 'branch if not equal', 'branch if the Z flag is clear', "Z is clear when the last result wasn't zero, or a compare wasn't equal."],
  BEQ: ['Branches', 'branch', 'branch if equal', 'branch if the Z flag is set', 'Z is set when the last result was zero, or a compare was equal.'],
  // Jumps
  JMP: ['Jumps & calls', 'jmp', 'jump', 'continue from a new address', 'The address goes straight into the program counter.'],
  JSR: ['Jumps & calls', 'jsr', 'jump to subroutine', 'call a subroutine: save the return address on the stack, then jump', 'RTS, at the end of the subroutine, comes back.'],
  RTS: ['Jumps & calls', 'rts', 'return from subroutine', 'return from a subroutine', 'It pulls the address JSR saved off the stack, and continues just after the JSR.'],
  RTI: ['Jumps & calls', 'rti', 'return from interrupt', 'return from an interrupt', 'It pulls the flags, then the address, off the stack.'],
  BRK: ['Jumps & calls', 'brk', 'break', 'stop the program and jump to the interrupt routine',
    'It saves the return address and the flags on the stack, then jumps to the address stored at $FFFE.'],
  // Stack
  PHA: ['Stack', 'push', 'push A', 'push the A register onto the stack', 'The stack is the RAM at $0100-$01FF.'],
  PHP: ['Stack', 'push', 'push P', 'push the flags (P) onto the stack', ''],
  PLA: ['Stack', 'pull', 'pull A', 'pull a byte off the stack into the A register', NZ],
  PLP: ['Stack', 'pull', 'pull P', 'pull a byte off the stack into the flags (P)', ''],
  // Flags
  CLC: ['Flags', 'implied', 'clear carry', 'clear the carry flag (C)', 'Usually done before an ADC.'],
  SEC: ['Flags', 'implied', 'set carry', 'set the carry flag (C)', 'Usually done before an SBC.'],
  CLD: ['Flags', 'implied', 'clear decimal', 'clear the decimal flag (D)', 'ADC and SBC then work in binary.'],
  SED: ['Flags', 'implied', 'set decimal', 'set the decimal flag (D)', 'ADC and SBC then work in decimal, two digits to a byte.'],
  CLI: ['Flags', 'implied', 'clear interrupt disable', 'clear the interrupt disable flag (I)', 'Interrupt requests (IRQ) are then answered.'],
  SEI: ['Flags', 'implied', 'set interrupt disable', 'set the interrupt disable flag (I)', 'Interrupt requests (IRQ) are then ignored.'],
  CLV: ['Flags', 'implied', 'clear overflow', 'clear the overflow flag (V)', ''],
  NOP: ['Other', 'implied', 'no operation', 'do nothing', 'It still takes two cycles.'],
};

// Opcode by mnemonic and mode: the documented set, 151 opcodes.
const ALU8 = (imm, zp, zpx, abs, absx, absy, indx, indy) => ({ imm, zp, zpx, abs, absx, absy, indx, indy });
const SHIFT = (acc, zp, zpx, abs, absx) => ({ acc, zp, zpx, abs, absx });
const TABLE = {
  ADC: ALU8(0x69, 0x65, 0x75, 0x6d, 0x7d, 0x79, 0x61, 0x71),
  AND: ALU8(0x29, 0x25, 0x35, 0x2d, 0x3d, 0x39, 0x21, 0x31),
  CMP: ALU8(0xc9, 0xc5, 0xd5, 0xcd, 0xdd, 0xd9, 0xc1, 0xd1),
  EOR: ALU8(0x49, 0x45, 0x55, 0x4d, 0x5d, 0x59, 0x41, 0x51),
  LDA: ALU8(0xa9, 0xa5, 0xb5, 0xad, 0xbd, 0xb9, 0xa1, 0xb1),
  ORA: ALU8(0x09, 0x05, 0x15, 0x0d, 0x1d, 0x19, 0x01, 0x11),
  SBC: ALU8(0xe9, 0xe5, 0xf5, 0xed, 0xfd, 0xf9, 0xe1, 0xf1),
  STA: { zp: 0x85, zpx: 0x95, abs: 0x8d, absx: 0x9d, absy: 0x99, indx: 0x81, indy: 0x91 },
  LDX: { imm: 0xa2, zp: 0xa6, zpy: 0xb6, abs: 0xae, absy: 0xbe },
  LDY: { imm: 0xa0, zp: 0xa4, zpx: 0xb4, abs: 0xac, absx: 0xbc },
  STX: { zp: 0x86, zpy: 0x96, abs: 0x8e },
  STY: { zp: 0x84, zpx: 0x94, abs: 0x8c },
  CPX: { imm: 0xe0, zp: 0xe4, abs: 0xec },
  CPY: { imm: 0xc0, zp: 0xc4, abs: 0xcc },
  BIT: { zp: 0x24, abs: 0x2c },
  ASL: SHIFT(0x0a, 0x06, 0x16, 0x0e, 0x1e),
  LSR: SHIFT(0x4a, 0x46, 0x56, 0x4e, 0x5e),
  ROL: SHIFT(0x2a, 0x26, 0x36, 0x2e, 0x3e),
  ROR: SHIFT(0x6a, 0x66, 0x76, 0x6e, 0x7e),
  INC: { zp: 0xe6, zpx: 0xf6, abs: 0xee, absx: 0xfe },
  DEC: { zp: 0xc6, zpx: 0xd6, abs: 0xce, absx: 0xde },
  BPL: { rel: 0x10 }, BMI: { rel: 0x30 }, BVC: { rel: 0x50 }, BVS: { rel: 0x70 },
  BCC: { rel: 0x90 }, BCS: { rel: 0xb0 }, BNE: { rel: 0xd0 }, BEQ: { rel: 0xf0 },
  JMP: { abs: 0x4c, ind: 0x6c }, JSR: { abs: 0x20 }, RTS: { imp: 0x60 }, RTI: { imp: 0x40 }, BRK: { imp: 0x00 },
  PHA: { imp: 0x48 }, PHP: { imp: 0x08 }, PLA: { imp: 0x68 }, PLP: { imp: 0x28 },
  TAX: { imp: 0xaa }, TAY: { imp: 0xa8 }, TXA: { imp: 0x8a }, TYA: { imp: 0x98 }, TSX: { imp: 0xba }, TXS: { imp: 0x9a },
  INX: { imp: 0xe8 }, INY: { imp: 0xc8 }, DEX: { imp: 0xca }, DEY: { imp: 0x88 },
  CLC: { imp: 0x18 }, SEC: { imp: 0x38 }, CLD: { imp: 0xd8 }, SED: { imp: 0xf8 },
  CLI: { imp: 0x58 }, SEI: { imp: 0x78 }, CLV: { imp: 0xb8 }, NOP: { imp: 0xea },
};

export const GROUPS = ['Loads & stores', 'Transfers', 'Arithmetic', 'Logic', 'Shifts & rotates', 'Increments',
  'Compares', 'Branches', 'Jumps & calls', 'Stack', 'Flags', 'Other'];
const MODE_ORDER = Object.keys(MODES);

// One entry per opcode: { op, mn, mode, kind, group, name, does, more }. In group order, then by
// mnemonic as listed above, then by mode.
export const INSTRUCTIONS = Object.entries(MNEMONICS).flatMap(([mn, [group, kind, name, does, more]]) =>
  Object.entries(TABLE[mn])
    .sort(([a], [b]) => MODE_ORDER.indexOf(a) - MODE_ORDER.indexOf(b))
    .map(([mode, op]) => ({ op, mn, mode, group, name, does, more,
      // A shift on A is just a register operation.
      kind: kind === 'rmw' && mode === 'acc' ? 'implied' : kind })))
  .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group));
if (INSTRUCTIONS.length !== 151) throw new Error(`opcode table has ${INSTRUCTIONS.length} entries, want 151`);
export const BY_OPCODE = new Map(INSTRUCTIONS.map(i => [i.op, i]));

// The option list's text: "LDA abs,X", no values.
export function formOf(ins) { return `${ins.mn} ${MODES[ins.mode].form}`.trim(); }

// What an instruction does, in the user's shape (docs/REWRITES.md, 8): "LDA tells the CPU to load a
// value from RAM into the A register." Then the mode, unless it has no operand (that's said by
// the cycles), then the rest.
export function aboutOf(ins) {
  const mode = ins.mode === 'imp' ? '' : ` ${MODES[ins.mode].about}`;
  return `${ins.mn} tells the CPU to ${ins.does}.${mode}${ins.more ? ' ' + ins.more : ''}`;
}

// The bytes of the instruction, with its operand.
export function bytesOf(ins, operand) {
  const len = MODES[ins.mode].len;
  return [ins.op, operand & 0xff, operand >> 8].slice(0, len);
}

// The panel's heading: "LDA $10FF,X". target: the instruction's address (for a branch's dest).
export function syntaxOf(ins, operand, target) {
  return `${ins.mn} ${MODES[ins.mode].syntax(operand, target)}`.trim();
}

// --- branches ---------------------------------------------------------------------------------

const BRANCH = { BPL: ['N', 7, false], BMI: ['N', 7, true], BVC: ['V', 6, false], BVS: ['V', 6, true],
  BCC: ['C', 0, false], BCS: ['C', 0, true], BNE: ['Z', 1, false], BEQ: ['Z', 1, true] };
const signed = b => (b & 0x80 ? b - 256 : b);
// A branch counts from the next instruction: its own address + 2.
export function branchDest(target, offset) { return (target + 2 + signed(offset & 0xff)) & 0xffff; }
export function branchTaken(ins, p) { const [, bit, when] = BRANCH[ins.mn]; return !!(p >> bit & 1) === when; }

// --- cycle counts -----------------------------------------------------------------------------

// The documented count for these inputs: the base, plus a cycle for a page crossed on a read, and
// for a branch one when taken and one more when it lands in another page. `regs` are the
// registers before, `mem(a)` RAM as it starts. The named test compares this with the chip.
export function expectedCycles(ins, operand, regs, mem, target) {
  const { mode, kind } = ins;
  const crossed = (lo, i) => (lo & 0xff) + i > 0xff;
  switch (kind) {
    case 'implied': return 2;
    case 'push': return 3;
    case 'pull': return 4;
    case 'rts': case 'rti': case 'jsr': return 6;
    case 'brk': return 7;
    case 'jmp': return mode === 'ind' ? 5 : 3;
    case 'branch': {
      if (!branchTaken(ins, regs.p)) return 2;
      const next = (target + 2) & 0xffff;
      return (branchDest(target, operand) >> 8) === (next >> 8) ? 3 : 4;
    }
  }
  const rmw = kind === 'rmw', write = kind === 'write';
  switch (mode) {
    case 'imm': return 2;
    case 'zp': return rmw ? 5 : 3;
    case 'zpx': case 'zpy': return rmw ? 6 : 4;
    case 'abs': return rmw ? 6 : 4;
    case 'absx': case 'absy':
      return rmw ? 7 : write ? 5 : 4 + crossed(operand, mode === 'absx' ? regs.x : regs.y);
    case 'indx': return 6;
    case 'indy': return write ? 6 : 5 + crossed(mem(operand & 0xff), regs.y);
  }
  throw new Error(`no count for ${formOf(ins)}`);
}

// --- cycle notes ------------------------------------------------------------------------------

// Each template is (c, r) => text: c is the cycle's bus ({AB, DB} as text, ab, db, rw as
// numbers, from its φ2), r the run's context (see describeRun).
//
// The user's structure (docs/REWRITES.md, 6): a general paragraph, what this kind of cycle does,
// then a blank line and "In this case", the numbers from this run. GENERAL joins the two.
// {op:$BD} and {ins:LDA abs,X} mark text the panel gives a tooltip (see src/tips.js); addresses,
// bytes and the parts' names it finds by itself.
const GENERAL = (general, specific) => `${general}\n\nIn this case, ${specific}`;
// The same opening for every operand read: the general paragraph of the user's cycle 2.
const OPERAND_FIRST = 'After the opcode, the CPU reads the instruction\'s operand.';
const SPARE_READ = 'The CPU reads something every cycle, so meanwhile it reads the unfinished address and throws the byte away.';

// The user's (6), tuned: "the program counter" named, "the CPU" for "we". Trimmed (8): what the
// instruction does is in the description just above, so the note only names it.
const FETCH = (c, r) => GENERAL(
  'The instructions are in RAM, so the CPU always starts there. It keeps a program counter that tells it where in RAM to look for the next instruction.',
  `it reads {op:${c.DB}} from ${c.AB}: the opcode for ${formOf(r.ins)}.`);
// Cycle 2 of a one-byte instruction: the CPU reads the next byte before it has decoded the opcode.
const IGNORE = (c, r) => GENERAL(
  'After the opcode, the CPU reads the next byte, before it knows whether the instruction needs one.',
  `${r.ins.mn} has no operand, so the ${c.DB} read from ${c.AB} is ignored.`);
const OPERAND = c => GENERAL(OPERAND_FIRST, `it's one byte, the value itself: ${c.DB}, from ${c.AB}.`);
const ZP = c => GENERAL(OPERAND_FIRST, `it's one byte, a zero-page address: ${c.DB}, from ${c.AB}.`);
// The user's (6), tuned: "operand" (the bar's word) for "arguments"; trimmed (8).
const LO = c => GENERAL(OPERAND_FIRST,
  `it's two bytes, a 16-bit address. As an 8-bit CPU, the 6502 reads only 8 bits at a time, so first it reads the low byte: ${c.DB}, from ${c.AB}.`);
const HI = (c, r) => GENERAL('The CPU reads the other half of the address (the high byte).',
  `${c.DB}, from ${c.AB}, which makes the address ${h4(r.operand)}.`);
// The user's (6): their cycle 5.
const DATA = c => GENERAL('The CPU sends the full address to RAM to retrieve the data there.',
  `it sends ${c.AB}, and RAM sends back ${c.DB}.`);
const WRITE = c => GENERAL('The CPU sets R/W low, puts the address on the address lines and the byte on the data lines, and RAM stores it.',
  `it writes ${c.DB} to ${c.AB}.`);
const WRITE_BACK = c => GENERAL('A quirk of the 6502: while the ALU works out the new value, the CPU writes the old one straight back.',
  `${c.DB} goes back to ${c.AB}.`);
const WRITE_NEW = c => GENERAL('The CPU writes the new value.', `it writes ${c.DB} to ${c.AB}.`);
// Adding an index to a zero-page address: a spare read while the ALU adds.
const ZP_ADD = (c, r) => {
  const sum = (r.operand & 0xff) + r.index;
  return GENERAL(`The ALU adds the value in register ${r.indexName} to the zero-page address. ${SPARE_READ}`,
    `${h2(r.operand)} + ${h2(r.index)} = ${h2(sum)}` + (sum > 0xff ? ', and the carry is dropped, so it stays in page zero.' : '.'));
};
// The user's (6), tuned: the high byte read is named too. `half` is "the address" or "the
// pointer" (indirect,Y adds Y to the pointer).
const HI_ADD = (half, lo) => (c, r) => {
  const sum = lo(r) + r.index;
  return GENERAL(`The CPU reads the other half of ${half} (the high byte) while the ALU adds the value in register ${r.indexName} to the low byte.`,
    `it reads ${c.DB} from ${c.AB}, and ${h2(lo(r))} + ${h2(r.index)} = ${h2(sum)}` +
    (sum > 0xff ? ', and a carry.' : ', no carry.'));
};
// The user's (6), tuned: the read of the wrong address is put back (the bus shows it: the CPU
// reads every cycle), and "$10 + $01 = $11" (the draft had $10). Trimmed (8).
const FIX_GENERAL = `Because of the carry, the ALU must fix the high byte too. ${SPARE_READ}`;
const FIX_SPECIFIC = c => `the high byte becomes ${h2(c.ab >> 8)} + $01 = ${h2((c.ab >> 8) + 1)}, and the ${c.DB} read from ${c.AB} is thrown away.`;
const WRONG_PAGE = c => GENERAL(FIX_GENERAL, FIX_SPECIFIC(c));
const RIGHT_FIRST_TIME = c => GENERAL('With no carry, the address is already right: the CPU sends it to RAM to retrieve the data there.',
  `it sends ${c.AB}, and RAM sends back ${c.DB}.`);
const RIGHT_NOW = DATA;
// A store or a read-modify-write always takes the fix-up cycle, page crossed or not, so it
// never writes to the wrong address.
const ALWAYS_FIX = (c, r) => r.crossed ? GENERAL(FIX_GENERAL, FIX_SPECIFIC(c))
  : GENERAL(`A ${r.ins.kind === 'write' ? 'store' : 'change to RAM'} always takes this cycle, carry or not, so it never writes to the wrong address. Meanwhile the CPU reads the address and throws the byte away.`,
    `there was no carry, so ${c.AB} was right all along.`);
const PTR_ZP = c => `Read the pointer's zero-page address, ${c.DB}, from ${c.AB}.`;
const PTR_LO = c => `Read the pointer's low byte, ${c.DB}, from ${c.AB}.`;
const PTR_HI = (c, r) => `Read the pointer's high byte, ${c.DB}, from ${c.AB}: the data is at ${h4(r.pointer)}.`;
const STACK_SPARE = c => `Read ${c.AB} and throw it away, while S counts up to the last byte pushed.`;
const PULL = what => c => `Pull ${what}: read ${c.DB} from ${c.AB}.`;
const PUSH = what => c => `Push ${what}: write ${c.DB} to ${c.AB}, on the stack. S counts down to the next free slot.`;

const READS = {
  imm: { 2: [FETCH, OPERAND] },
  zp: { 3: [FETCH, ZP, DATA] },
  zpx: { 4: [FETCH, ZP, ZP_ADD, DATA] },
  abs: { 4: [FETCH, LO, HI, DATA] },
  absx: { 4: [FETCH, LO, HI_ADD('the address', r => r.operand & 0xff), RIGHT_FIRST_TIME],
          5: [FETCH, LO, HI_ADD('the address', r => r.operand & 0xff), WRONG_PAGE, RIGHT_NOW] },
  indx: { 6: [FETCH, PTR_ZP, ZP_ADD, PTR_LO, PTR_HI, DATA] },
  indy: { 5: [FETCH, PTR_ZP, PTR_LO, HI_ADD('the pointer', r => r.ptrLo), RIGHT_FIRST_TIME],
          6: [FETCH, PTR_ZP, PTR_LO, HI_ADD('the pointer', r => r.ptrLo), WRONG_PAGE, RIGHT_NOW] },
};
READS.zpy = READS.zpx; READS.absy = READS.absx;
const WRITES = {
  zp: { 3: [FETCH, ZP, WRITE] },
  zpx: { 4: [FETCH, ZP, ZP_ADD, WRITE] },
  abs: { 4: [FETCH, LO, HI, WRITE] },
  absx: { 5: [FETCH, LO, HI_ADD('the address', r => r.operand & 0xff), ALWAYS_FIX, WRITE] },
  indx: { 6: [FETCH, PTR_ZP, ZP_ADD, PTR_LO, PTR_HI, WRITE] },
  indy: { 6: [FETCH, PTR_ZP, PTR_LO, HI_ADD('the pointer', r => r.ptrLo), ALWAYS_FIX, WRITE] },
};
WRITES.zpy = WRITES.zpx; WRITES.absy = WRITES.absx;
const RMWS = {
  zp: { 5: [FETCH, ZP, DATA, WRITE_BACK, WRITE_NEW] },
  zpx: { 6: [FETCH, ZP, ZP_ADD, DATA, WRITE_BACK, WRITE_NEW] },
  abs: { 6: [FETCH, LO, HI, DATA, WRITE_BACK, WRITE_NEW] },
  absx: { 7: [FETCH, LO, HI_ADD('the address', r => r.operand & 0xff), ALWAYS_FIX, DATA, WRITE_BACK, WRITE_NEW] },
};

const BRANCH_TEST = (c, r) => {
  const [flag, , when] = BRANCH[r.ins.mn];
  const on = !!(r.before.p >> BRANCH[r.ins.mn][1] & 1);
  const off = signed(c.db);
  return `Read the offset, ${c.DB} (${off >= 0 ? '+' : ''}${off}), from ${c.AB}, and test ${FLAG_NAMES[flag]}: it is ${on ? 'set' : 'clear'}, so the branch ${on === when ? 'is taken' : "isn't taken, and the next instruction follows straight on"}.`;
};
const BRANCH_ADD = (c, r) => {
  const pcl = (r.target + 2) & 0xff, sum = pcl + (r.operand & 0xff);
  return `Read ${c.AB}, the next opcode, and throw it away, while the ALU adds the offset to the program counter's low byte: ${h2(pcl)} + ${h2(r.operand)} = ${h2(sum)}` +
    (r.cycles === 3 ? `. That stays in the same page, so the new address is ${h4(r.dest)}.` : `${sum > 0xff ? ', with a carry' : ''}: that's another page, so the high byte needs fixing.`);
};
const BRANCH_FIX = (c, r) => `Read ${c.AB} and throw it away (the wrong page), while the high byte is fixed: the new address is ${h4(r.dest)}.`;

const OTHERS = {
  implied: { 2: [FETCH, IGNORE] },
  branch: { 2: [FETCH, BRANCH_TEST], 3: [FETCH, BRANCH_TEST, BRANCH_ADD], 4: [FETCH, BRANCH_TEST, BRANCH_ADD, BRANCH_FIX] },
  jmp: { 3: [FETCH, LO, (c, r) => `Read the high byte, ${c.DB}, from ${c.AB}. Both go into the program counter: the next fetch comes from ${h4(r.operand)}.`],
         5: [FETCH, c => `Read the pointer's low byte, ${c.DB}, from ${c.AB}.`,
           c => `Read the pointer's high byte, ${c.DB}, from ${c.AB}.`,
           c => `Read the new address's low byte, ${c.DB}, from ${c.AB}, where the pointer points.`,
           (c, r) => `Read its high byte, ${c.DB}, from ${c.AB}` + ((r.operand & 0xff) === 0xff
             ? `. Look at that address: the 6502 doesn't carry into the pointer's high byte, so a pointer at a page's last byte takes its high byte from the start of the same page. A famous bug.`
             : '. The next fetch comes from that address.')] },
  jsr: { 6: [FETCH, c => `Read the low byte of the subroutine's address, ${c.DB}, from ${c.AB}.`,
    c => `Read ${c.AB}, on the stack, and throw it away: a spare cycle. The 6502 has nowhere else to keep the low byte, so it parks it in S, the stack pointer, for a moment, and holds the real stack pointer in the ALU.`,
    PUSH("the return address's high byte"), PUSH('its low byte'),
    (c, r) => `Read the subroutine's high byte, ${c.DB}, from ${c.AB}. The next fetch comes from ${h4(r.operand)}. (The return address pushed is JSR's own last byte; RTS adds the one.)`] },
  rts: { 6: [FETCH, IGNORE, STACK_SPARE, PULL("the return address's low byte"), PULL('its high byte'),
    c => `Read ${c.AB} and throw it away, while the program counter counts up by one: JSR pushed the address of its own last byte, so the return lands just past it.`] },
  rti: { 6: [FETCH, IGNORE, STACK_SPARE, PULL('the flags into P'), PULL("the return address's low byte"),
    c => `Pull its high byte: read ${c.DB} from ${c.AB}. The next fetch comes from there (unlike RTS, no one is added).`] },
  brk: { 7: [FETCH, c => `Read the next byte, ${c.DB} at ${c.AB}, and skip it: BRK leaves a spare byte after itself.`,
    PUSH("the return address's high byte"), PUSH('its low byte'),
    c => `Push the flags: write ${c.DB} to ${c.AB}, with B set, to say "a BRK did this, not an interrupt".`,
    c => `Read the IRQ vector's low byte, ${c.DB}, from ${c.AB}.`,
    c => `Read its high byte, ${c.DB}, from ${c.AB}. The next fetch comes from there, and I sets: no interrupts for now.`] },
  push: { 3: [FETCH, IGNORE, c => `Push: write ${c.DB} to ${c.AB}. The stack lives in page $01, and S says where its next free slot is; S counts down after the write.`] },
  pull: { 4: [FETCH, IGNORE, STACK_SPARE, (c, r) => PULL(r.ins.mn === 'PLA' ? 'the byte into A' : 'the byte into the flags')(c)] },
};

function templatesFor(ins) {
  if (ins.kind === 'read') return READS[ins.mode];
  if (ins.kind === 'write') return WRITES[ins.mode];
  if (ins.kind === 'rmw') return RMWS[ins.mode];
  return OTHERS[ins.kind];
}

// --- describing a run -------------------------------------------------------------------------

const REG_NAMES = ['a', 'x', 'y', 's'];
const FLAG_BITS = [['N', 7], ['V', 6], ['D', 3], ['I', 2], ['Z', 1], ['C', 0]];

// What changed between two register sets, in words: "A becomes $42", "Z sets".
export function changes(from, to) {
  const out = [];
  for (const k of REG_NAMES) if (from[k] !== to[k]) out.push(`${k.toUpperCase()} becomes ${h2(to[k])}`);
  for (const [f, b] of FLAG_BITS) {
    const was = from.p >> b & 1, is = to.p >> b & 1;
    if (was !== is) out.push(`${f} ${is ? 'sets' : 'clears'}`);
  }
  return out;
}

// Everything the panel says about one run. `run` is runInstruction's result; `operand` the
// operand used. Returns { syntax, bytes, about, cycles: [{ text, lands }], overlap, generic }:
// `lands` lists the register changes made by the end of that cycle, and `generic` is set if no
// template matched the count (the notes then just name the bus). Cycle texts may hold
// paragraphs (blank lines) and {kind:text} tooltip marks (src/tips.js).
export function describeRun(ins, operand, run) {
  const { target, before, steps, memory } = run;
  const index = ins.mode.endsWith('x') ? before.x : ins.mode.endsWith('y') ? before.y : 0;
  // The pointer of the indirect modes, from RAM as it started.
  const zp = operand & 0xff;
  const ptrAt = ins.mode === 'indx' ? (zp + before.x) & 0xff : zp;
  const ptrLo = memory[ptrAt], ptrHi = memory[(ptrAt + 1) & 0xff];
  const r = {
    ins, operand, target, before, cycles: run.cycles, index,
    indexName: ins.mode.endsWith('x') ? 'X' : 'Y',
    ptrLo, pointer: ins.mode === 'indy' ? ((ptrHi << 8 | ptrLo) + before.y) & 0xffff : ptrHi << 8 | ptrLo,
    crossed: ins.mode === 'indy' ? ptrLo + before.y > 0xff : (operand & 0xff) + index > 0xff,
    dest: ins.mode === 'rel' ? branchDest(target, operand) : 0,
  };

  // Each cycle's bus, from its φ2 (the address goes out in φ1; data moves in φ2), and the
  // registers at its end.
  const bus = s => ({ ab: s.ab, db: s.db, rw: s.rw, AB: h4(s.ab), DB: h2(s.db) });
  const counted = steps.filter(s => !s.overlap), overlap = steps.filter(s => s.overlap);
  const cycles = [];
  let regs = before;
  for (let k = 0; k < run.cycles; k++) {
    const phi2 = counted[2 * k + 1];
    cycles.push({ bus: bus(phi2), lands: changes(regs, phi2.regs) });
    regs = phi2.regs;
  }
  const templates = templatesFor(ins)?.[run.cycles];
  for (const [k, c] of cycles.entries()) {
    c.text = templates ? templates[k](c.bus, r)
      : `${c.bus.rw ? 'Read' : 'Write'} ${c.bus.DB} ${c.bus.rw ? 'from' : 'to'} ${c.bus.AB}.`;
  }

  // The overlap: the next fetch, and whatever lands while it runs.
  const fetch = bus(overlap.find(s => s.clk0));
  const late = changes(regs, overlap[overlap.length - 1].regs);
  // The user's (docs/REWRITES.md, 6), generalised: what lands late comes from the run.
  const again = cycles[1] && cycles[1].bus.ab === fetch.ab && cycles[1].bus.rw
    ? ` (the byte cycle 2 ignored: with no operand, the program counter didn't move past it)` : '';
  // (No "With these inputs: ..." summary any more (the user, 8): the notes say it, ending here.)
  const overlapText = `The CPU moves on to the next instruction, at ${fetch.AB}${again}. ` +
    (late.length ? `As it does, ${late.join(', ')}: the goal of this instruction.` : 'This instruction has already finished.');

  return {
    syntax: syntaxOf(ins, operand, target),
    bytes: bytesOf(ins, operand),
    about: aboutOf(ins),
    cycles: cycles.map(c => ({ text: c.text, lands: c.lands })),
    overlap: overlapText,
    generic: !templates,
  };
}
