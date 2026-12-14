// Tooltips for the instruction panel: hover an address, a byte, the opcode, the instruction's
// name or a part of the CPU, and a short explanation pops up.
//
// markup(text, seen) turns panel text into HTML, wrapping what it can explain in <span class=tip>.
// Most of it is found by pattern: four hex digits are an address, two are a byte, and a few names
// (ALU, X register, program counter, RAM) are parts. What a pattern can't tell, the text marks:
// {op:$BD} for the opcode (otherwise just a byte) and {ins:LDA abs,X} for the instruction.
// Only the first mention of each thing gets a tooltip (the user: fewer underlines); `seen` is
// shared across the panel's texts so that holds for the whole panel.
// tipHtml(span, ins) gives the text to show for one span, worked out when it's hovered.

import { AREA_INFO, BLOCK_INFO } from './glossary.js';
import { BY_OPCODE, MODES, formOf } from './instructions.js';

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// A part named in the text, and where clicking it goes: an area of the die or a block off it.
const TERMS = [
  [/^ALU$/, { area: 'ALU' }],
  [/^(?:register ([AXY])|([AXY]) register)$/, m => ({ area: m[1] ?? m[2] })],
  [/^stack pointer$/, { area: 'S' }],
  [/^program counter$/, { area: 'PCL', title: 'Program counter (PC)',
    // Ours: the area texts split it into PCL and PCH, neither of which reads well alone.
    text: 'Two bytes, PCL and PCH, holding the address of the next instruction to fetch. It counts up by one as the CPU reads each byte.' }],
  [/^RAM$/, { block: 'ram' }],
  [/^address lines$/, { block: 'address' }],
  [/^data lines$/, { block: 'data' }],
];
// One pattern for everything markup() finds. Order matters: the marks first, then four hex digits
// before two, so $10FF isn't read as $10.
const FIND = /\{(op|ins):([^}]*)\}|\$[0-9A-F]{4}\b|\$[0-9A-F]{2}\b|\b(?:ALU|register [AXY]|[AXY] register|stack pointer|program counter|address lines|data lines|RAM)\b/g;

export function markup(text, seen = new Set()) {
  let html = '', last = 0;
  for (const m of text.matchAll(FIND)) {
    html += esc(text.slice(last, m.index));
    last = m.index + m[0].length;
    const [kind, shown] = m[1] ? [m[1], m[2]]
      : m[0][0] === '$' ? [m[0].length === 5 ? 'addr' : 'byte', m[0]] : ['term', m[0]];
    const term = kind === 'term' ? termOf(shown) : null;
    // One thing, however it's written: "register X" and "X register" are the same part.
    const key = term ? `term ${term.area ?? term.block}` : `${kind} ${shown}`;
    if (seen.has(key)) { html += esc(shown); continue; }
    seen.add(key);
    const go = term?.area ? ` data-area="${esc(term.area)}"` : term?.block ? ` data-block=${term.block}` : '';
    html += `<span class="tip${go ? ' go' : ''}" data-kind=${kind}${go}>${esc(shown)}</span>`;
  }
  return html + esc(text.slice(last));
}

function termOf(name) {
  for (const [re, t] of TERMS) { const m = name.match(re); if (m) return typeof t === 'function' ? t(m) : t; }
  return null;
}

// The opening of a longer text: its first two sentences, for a tooltip that summarises a panel.
const summary = text => text.replace(/\s+/g, ' ').split(/(?<=\.) (?=[A-Z])/).slice(0, 2).join(' ');
const binary = (v, bits) => v.toString(2).padStart(bits, '0').replace(/(.{4})(?=.)/g, '$1 ');
const hex2 = v => '$' + v.toString(16).toUpperCase().padStart(2, '0');

// The text for one span, as HTML. `ins` is the instruction on show (for {ins:...}).
export function tipHtml(span, ins) {
  const shown = span.textContent;
  const p = (...lines) => lines.map(l => `<p>${esc(l)}</p>`).join('');
  switch (span.dataset.kind) {
    case 'addr': {
      // The user's own words (docs/REWRITES.md, 7), with spelling fixed.
      const v = parseInt(shown.slice(1), 16);
      return p(`${shown} is a memory address. It is a 16-bit number in hexadecimal. The first two digits are the high byte and the second two digits are the low byte. Together, they point to a unique spot in RAM. The 6502 can address up to 65,536 unique addresses, each holding one byte (8 bits) of data. This makes for 64 kilobytes of RAM.`,
        `The CPU and RAM actually work in binary, not hexadecimal, and ${shown} is actually ${binary(v, 16)} in binary. But humans usually work in hexadecimal, as it is much easier to read.`);
    }
    case 'byte': {
      // Ours, in the shape of the user's address tooltip.
      const v = parseInt(shown.slice(1), 16);
      return p(`${shown} is one byte: an 8-bit number in hexadecimal. A byte can be a value, an opcode, or half of an address: what it means depends on how the CPU uses it.`,
        `In binary it is ${binary(v, 8)}, and in decimal ${v}.`);
    }
    case 'op': {
      // The user's (7). Their mode sentence is left to the instruction's tooltip (8): the
      // description sits just above.
      const op = BY_OPCODE.get(parseInt(shown.slice(1), 16));
      return p(`This is the hexadecimal opcode for the instruction ${formOf(op)}, which tells the CPU to ${op.does}.`);
    }
    case 'ins':
      // The user's (7).
      return p(`This instruction, ${shown}, tells the CPU to ${ins.does}. ${MODES[ins.mode].about}`,
        `The hexadecimal opcode for this instruction is ${hex2(ins.op)}.`);
    case 'term': {
      const t = termOf(shown);
      const [title, text] = t.text ? [t.title, t.text] : t.area ? AREA_INFO[t.area] : BLOCK_INFO[t.block];
      return `<b>${esc(title)}</b>` + p(t.text ?? summary(text)) +
        `<p class=dim>${t.area ? 'Click to see it on the CPU.' : 'Click for more.'}</p>`;
    }
  }
  return '';
}
