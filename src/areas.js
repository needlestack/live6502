// The die's functional areas, as a labelled layer: where the registers, the ALU and the decode
// PLA are, so a viewer can tell which part of the chip a wave is running through.
//
// The areas are measured from the chip data, not drawn by hand: each is the bounding box of
// some named wires' polygons, or of the transistors those wires touch. Measured 2026-12-04
// (segdefs y runs up, so the datapath is at the bottom, y ≈ 1,200-4,300):
//
// - The datapath is cleanly columnar: one register per column, bits 0-7 stacked in each, the
//   buses running across them. Left to right: ABL x ≈ 1,190-1,590, Y ≈ 1,790-1,900, X ≈
//   1,970-2,080, S ≈ 2,200-2,390, ALU ≈ 2,440-4,270, A ≈ 4,660-4,720, PCH ≈ 5,190-5,710,
//   PCL ≈ 5,890-6,400, the data latches ≈ 6,900-7,520. These are drawn as boxes.
// - ABH (the address-high latches) is not a column: its eight latches sit in a strip along the
//   die's bottom edge, near their pads (y ≈ 700-1,000).
// - The decode PLA is the band at the top: the transistors the opcode bits switch fill
//   x ≈ 890-7,970, y ≈ 7,810-8,900 (2nd percentile at the bottom and sides, where a few
//   stragglers run into the control logic; the true top).
// - The flags (P) sit to the right of the middle, but mixed in with other logic: a soft region.
// - The random control logic (the chip designers' name, "random logic": gates placed wherever they
//   fit; briefly "assorted" here, until the user learned the name is the real one) fills the
//   band between the datapath and the PLA, edge to
//   edge: the gates driving its signals (timing, interrupts, carry, the control-line drivers
//   along the datapath's top) all sit there. A block over that band (the user: it should still be
//   a block); the flags region sits inside it and, being smaller, wins a click.

// kind 'block': a functional unit with a clean edge, drawn as a box. 'region': a rough area,
// dashed. labelAt: where its name goes ('top', above it; 'left'; 'inside', centred in it).
const DATAPATH_Y = [1180, 4290];   // the datapath columns' common top and bottom
// The register values over the datapath columns: their text size (at least 11 screen pixels,
// so bigger in die units the further out the view is) and the height of a row of them.
// The control logic box's bottom edge is kept above the top row (see drawAreas).
const valueSize = unit => Math.max(170, 11 * unit);
const VALUE_ROW = 1;   // the values' line: one row up, leaving room for the leader lines
const valueY = (row, unit) => DATAPATH_Y[1] + valueSize(unit) * (2 + 1.1 * row);
const COLUMNS = [
  // [short label, full name, the names of the wires that make the column]
  ['ABL', 'address latch, low byte', /^abl\d$/],
  ['Y', 'Y register', /^(y|noty)\d$/],
  ['X', 'X register', /^(x|notx)\d$/],
  ['S', 'stack pointer', /^(s|nots)\d$/],
  ['ALU', 'arithmetic logic unit', /^(alu|notalu|alua|alub)\d$/],
  ['A', 'accumulator', /^(a|nota)\d$/],
  ['PCH', 'program counter, high byte', /^(pch|pchp)\d$/],
  ['PCL', 'program counter, low byte', /^(pcl|pclp)\d$/],
  ['DATA', 'data latches (in and out)', /^(dor|notdor|idl|notidl)\d$/],
];
// A column narrower than this is widened about its centre so its label fits: A's storage
// wires are only 60 units wide (the accumulator's cells are tight against the bus lines).
const MIN_COLUMN_W = 150;
const PAD = 30;

export function measureAreas(geom, nodenames, transdefs) {
  const nodesMatching = re => Object.keys(nodenames).filter(k => re.test(k)).map(k => nodenames[k]);
  const polyBox = nodes => {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const n of nodes) for (const p of geom.nodePolys.get(n) ?? []) grow(b, p.box);
    return b;
  };
  // Transistors whose gate or channel is one of the nodes: their centres, trimmed to the 2nd-98th
  // percentile so a few long-reaching stragglers don't stretch the box across the die.
  const transistorBox = (nodes, trim = 0.02) => {
    const set = new Set(nodes);
    const xs = [], ys = [];
    for (const [, gate, c1, c2, [x0, x1, y0, y1]] of transdefs) {
      if (set.has(gate) || set.has(c1) || set.has(c2)) { xs.push((x0 + x1) / 2); ys.push((y0 + y1) / 2); }
    }
    return [quantile(xs, trim), quantile(ys, trim), quantile(xs, 1 - trim), quantile(ys, 1 - trim)];
  };

  const areas = [];
  for (const [label, name, re] of COLUMNS) {
    let [x0, , x1] = polyBox(nodesMatching(re));
    if (x1 - x0 < MIN_COLUMN_W) { const c = (x0 + x1) / 2; x0 = c - MIN_COLUMN_W / 2; x1 = c + MIN_COLUMN_W / 2; }
    areas.push({ kind: 'block', label, name, box: [x0 - PAD, DATAPATH_Y[0], x1 + PAD, DATAPATH_Y[1]], labelAt: 'top' });
  }
  const abh = transistorBox(nodesMatching(/^abh\d$/), 0);
  areas.push({ kind: 'block', label: 'ABH', name: 'address latch, high byte', box: pad(abh, 120), labelAt: 'left' });
  // The PLA: trimmed at the bottom and sides, where a few opcode-bit wires run on into the
  // control logic, but not at the top, where its topmost row ends cleanly at y ≈ 8,900 (above it
  // a transistor-free strip of the input lines, then the clock and interrupt logic from 9,100).
  const irNodes = nodesMatching(/^(ir|notir)\d$/);
  const pla = transistorBox(irNodes);
  pla[3] = transistorBox(irNodes, 0)[3];
  areas.push({ kind: 'block', label: 'DECODE PLA', name: 'decode PLA: the opcode and timing state in, 130 control lines out', box: pad(pla, 60), labelAt: 'top' });
  const flags = transistorBox(nodesMatching(/^p\d$/), 0);
  areas.push({ kind: 'region', label: 'FLAGS', name: 'processor status flags (P), among the control logic', box: pad(flags, 80), labelAt: 'top' });
  // The band between the datapath and the PLA. Its bottom edge moves with the zoom (drawAreas)
  // to stay above the datapath's labels and the line of register values over them, so the
  // outline never cuts through them. That leaves the row of control-line drivers just above the
  // datapath (y ≈ 4,450) under the labels, outside the box: a small untruth, for a clean picture.
  areas.push({ kind: 'block', label: 'RANDOM CONTROL LOGIC', name: 'random control logic',
    box: [geom.extent[0] + 250, DATAPATH_Y[1], geom.extent[2] - 250, pla[1] - 80], labelAt: 'inside',
    clearsValues: true });

  // The registers a program can see, cell by cell: each bit at its own cell. The datapath is
  // bit-sliced, so bit n of every register sits in the same row (bit 0 at the top, rows ≈ 383
  // units apart); a bit's row is the middle of its storage wire. The flag cells are scattered,
  // so each flag letter sits on its own cell.
  // The rows are taken from X, whose cells are simple and in line; PCL's and PCH's alternate
  // left and right and span two rows' worth of wiring, so their own centres zigzag.
  const rowY = i => { const [, y0, , y1] = polyBox([nodenames['x' + i]]); return (y0 + y1) / 2; };
  for (const a of areas) {
    const r = VISIBLE[a.label];
    if (!r) continue;
    a.bits = [...Array(8).keys()].map(i => ({ node: nodenames[r + i], y: rowY(i) }));
  }
  for (const a of areas) {
    const rows = CONTENTS[a.label];
    if (rows) a.contents = rows.map(([name, stem]) => ({ name, nodes: [...Array(8).keys()].map(i => nodenames[stem + i]) }));
  }
  // The hidden latches' bits (the user: show them too), each on its own cell: ABH's run along
  // the bottom edge, and the data latches hold two bytes side by side, so the shared rows of the
  // registers don't fit them.
  for (const a of areas) {
    for (const [k, stem] of (LATCHES[a.label] ?? []).entries()) {
      a.cells ??= [];
      const own = [];
      for (let i = 0; i < 8; i++) {
        const node = nodenames[stem + i], [x0, y0, x1, y1] = polyBox([node]);
        own.push({ node, x: (x0 + x1) / 2, y: (y0 + y1) / 2 });
      }
      a.cells.push(...own);
      // The data latches' two columns, each named over its bits (the user: IN and OUT).
      const name = COLUMN_NAMES[a.label]?.[k];
      if (name) (a.columns ??= []).push({ name, x: own.reduce((s, c) => s + c.x, 0) / own.length });
    }
  }
  const flagArea = areas.find(a => a.label === 'FLAGS');
  flagArea.flags = Object.entries(FLAG_LETTERS).map(([i, letter]) => {
    const node = nodenames['p' + i];
    const [x0, y0, x1, y1] = polyBox([node]);
    return { letter, bit: +i, node, x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  });
  return areas;
}

// Area label -> the visual6502 name stem of its storage wires (bits 0-7), for the registers a
// program can read and set, drawn on the die. The ALU's latches are left off the die, where they
// would crowd it; the info panel shows them.
const VISIBLE = { A: 'a', X: 'x', Y: 'y', S: 's', PCL: 'pcl', PCH: 'pch' };
// The address and data latches, drawn bit by bit on their own cells (no hex value: the bar's AB
// and DB show those). The data latches: the input latch and the output register.
const LATCHES = { ABL: ['abl'], ABH: ['abh'], DATA: ['idl', 'dor'] };
const COLUMN_NAMES = { DATA: ['IN', 'OUT'] };
const FLAG_LETTERS = { 7: 'N', 6: 'V', 3: 'D', 2: 'I', 1: 'Z', 0: 'C' };

// What each area holds, for the info panel: [what it is, the name stem of its 8 bits]. All of
// these store the bit itself, not its inverse (checked against the buses: ABL and ABH match the
// address pins, the input latch the data pins, the ALU's result its inputs' sum). The PLA holds
// nothing itself; it reads the instruction register, whose cells sit just beside it.
const CONTENTS = {
  A: [['A', 'a']], X: [['X', 'x']], Y: [['Y', 'y']], S: [['S', 's']],
  PCL: [['PCL', 'pcl']], PCH: [['PCH', 'pch']], ABL: [['ABL', 'abl']], ABH: [['ABH', 'abh']],
  DATA: [['input latch', 'idl'], ['output register', 'dor']],
  // "first input", not "input A": that read as the accumulator (the user).
  ALU: [['first input', 'alua'], ['second input', 'alub'], ['result', 'alu']],
  'DECODE PLA': [['instruction register', 'ir']],
};

// The area under a point, for naming where a clicked wire is: the smallest box holding it.
export function areaAt(areas, x, y) {
  let best = null, bestA = Infinity;
  for (const a of areas) {
    const [x0, y0, x1, y1] = a.box;
    const size = (x1 - x0) * (y1 - y0);
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && size < bestA) { best = a; bestA = size; }
  }
  return best;
}

// The area a click selects while the layer shows: one whose title or value text is under the
// point (as last drawn: their size depends on the zoom), or else the smallest block or region
// it is inside.
export function areaHit(areas, x, y) {
  const inside = ([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  return areas.find(a => a.hit?.some(inside)) ?? areaAt(areas, x, y);
}

// The address and data lines, drawn as areas too (the user: always there, like the ALU's box,
// with a label; orange only when selected). Each box on the CPU gets its label just outside,
// between it and the next pin's name: above the left address box and the data box, below the
// right address box (D7 is right above it). The box at RAM's top edge has none: RAM's own
// ADDRESS and DATA headings sit just under it. Boxes and labels are kept in pkg.busHit for clicks.
const BUS_LABEL = { address: 'ADDRESS LINES', data: 'DATA LINES' };
export function drawBuses(ctx, pkg, unit, selected = null) {
  ctx.save();
  pkg.busHit = {};
  for (const which of ['address', 'data']) {
    const on = which === selected, boxes = pkg.busOutlines(which);
    const hit = pkg.busHit[which] = [...boxes];
    const size = Math.max(150, 9 * unit);   // smaller than the areas': it fits between pin rows
    boxes.forEach(([x0, y0, x1, y1], i) => {
      ctx.strokeStyle = on ? 'rgba(255,176,32,0.95)' : 'rgba(235,235,245,0.55)';
      ctx.lineWidth = (on ? 3 : 1.5) * unit;
      ctx.setLineDash([]);
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      if (i === boxes.length - 1) return;   // RAM's
      // On the CPU, the right-hand address box is the one with D7 above it.
      const below = which === 'address' && i > 0;
      hit.push(label(ctx, BUS_LABEL[which], (x0 + x1) / 2, below ? y0 - size * 0.6 : y1 + size * 0.6, size, 'center',
        on ? 'rgba(255,176,32,1)' : 'rgba(240,240,250,0.9)'));
    });
  }
  ctx.restore();
}
// The flag whose letter is under a point, if any (as drawn last). A click on a letter picks that
// flag's own wire, not the flags' area around it (the user: the area took every click).
export function flagHit(areas, x, y) {
  for (const a of areas) for (const f of a.flags ?? []) {
    if (!f.hit) continue;
    const [x0, y0, x1, y1] = f.hit;
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return f;
  }
  return null;
}

// Which group's box or label a point is in, if any (as drawn last).
export function busHit(pkg, x, y) {
  const inside = ([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  return ['address', 'data'].find(w => pkg.busHit?.[w]?.some(inside)) ?? null;
}

// Draw the layer: outlines thin enough that the flow shows through, labels on top. Text keeps a
// readable size on screen as the view zooms out (at least 11 px), but never grows past its box.
export function drawAreas(ctx, areas, unit, selected = null) {
  ctx.save();
  for (const a of areas) {
    // The control logic's bottom edge: above the register values' line and its text. Kept in
    // a.box, so a click just under the edge falls to the area below.
    if (a.clearsValues) a.box[1] = valueY(VALUE_ROW, unit) + valueSize(unit);
    const [x0, y0, x1, y1] = a.box;
    a.hit = [];
    {
      ctx.strokeStyle = a === selected ? 'rgba(255,176,32,0.95)'
        : a.kind === 'block' ? 'rgba(235,235,245,0.55)' : a.kind === 'outline' ? 'rgba(235,235,245,0.3)' : 'rgba(235,235,245,0.4)';
      ctx.lineWidth = (a === selected ? 3 : 1.5) * unit;
      // The die and the package (outlines) long-dashed, the flags (a region) short-dashed.
      ctx.setLineDash(a.kind === 'region' ? [8 * unit, 6 * unit] : a.kind === 'outline' ? [16 * unit, 8 * unit] : []);
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    }
    const size = Math.max(a.labelAt === 'inside' ? 260 : 170, 11 * unit);
    // An area with named columns (DATA): its name a line higher, the columns' names in its place,
    // but only once there's room: zoomed out, the names would crowd the bits (the user). The
    // columns are close (about 6 px apart at the fitted view, about 20x), so the names grow outward from
    // the gap between them: the left one ends just before it, the right one starts just after.
    const [cl, cr] = a.columns ?? [], mid = cl && cr ? (cl.x + cr.x) / 2 : 0, gap = cl && cr ? Math.abs(cr.x - cl.x) : 0;
    // The columns this far apart on screen, the names show: 10 px is about 40x (the user: IN and
    // OUT should stay that far out; at 20 px they went at about 65x).
    const COLUMNS_PX = 10;
    const columns = cl && cr && gap / unit >= COLUMNS_PX ? a.columns : [];
    const lift = columns.length ? size * 1.05 : 0;
    const [tx, ty, align] = a.labelAt === 'left' ? [x0 - 80, (y0 + y1) / 2, 'right']
      : a.labelAt === 'inside' ? [(x0 + x1) / 2, (y0 + y1) / 2, 'center']
      : [(x0 + x1) / 2, y1 + size * 0.8 + lift, 'center'];
    for (const c of columns) {
      const left = c === cl;
      a.hit.push(label(ctx, c.name, left ? mid - gap * 0.15 : mid + gap * 0.15, y1 + size * 0.8, size * 0.62, left ? 'right' : 'left',
        a === selected ? 'rgba(255,176,32,1)' : 'rgba(240,240,250,0.75)'));
    }
    a.hit.push(label(ctx, a.label, tx, ty, size, align, a === selected ? 'rgba(255,176,32,1)'
      : a.labelAt === 'inside' ? 'rgba(235,235,245,0.6)' : 'rgba(240,240,250,0.9)'));
  }
  ctx.restore();
}

// The registers' contents at a moment: each cell's bit in place (1 lit, 0 dim), the byte in hex
// above the column, and each flag's letter on its cell. levelOf(node) gives a wire's level and
// when it last changed; a bit that has just changed flashes, so a register being written can be
// seen taking its new value.
//
// The values sit on one line above the labels, each joined to its column by a short leader
// line (the user's design). Y, X and S are only 180-270 units apart, too close for their values
// side by side over their own columns, so X's value is centred over X and Y's and S's are set
// out either side of it, a fixed distance in text widths: the same arrangement at every zoom.
const FLASH = 1.5;   // s of flow a changed bit stays highlighted
// Values set out from a neighbour's centre, in value widths (the text plus a gap): Y's to the
// left of X's, S's to the right. The rest sit over their own column.
const SET_OUT = { Y: ['X', -1], S: ['X', 1] };
const VALUE_GAP = 0.45;   // between neighbouring values, in text heights
export function drawRegisters(ctx, areas, unit, levelOf, t) {
  const glow = since => Math.max(0, 1 - (t - since) / FLASH);
  // A 0 is the 1's amber at about a third of its light (the user: 1s should stand out, but 0s
  // were nearly invisible among the traces). Solid, not see-through, so the traces under it
  // don't eat it.
  const bitColour = (on, g) => g > 0 ? `rgba(255,255,255,${0.6 + 0.4 * g})`
    : on ? 'rgba(255,214,120,0.95)' : 'rgb(160,134,80)';
  const values = [];
  for (const a of areas) {
    if (a.bits) {
      const cx = (a.box[0] + a.box[2]) / 2;
      const size = Math.min(170, (a.box[2] - a.box[0]) * 0.9);
      let v = 0, g = 0;
      for (const [i, b] of a.bits.entries()) {
        const { level, since } = levelOf(b.node);
        if (level) v |= 1 << i;
        g = Math.max(g, glow(since));
        label(ctx, level ? '1' : '0', cx, b.y, size, 'center', bitColour(level, glow(since)), 'tabular');
      }
      values.push({ a, cx, text: '$' + v.toString(16).toUpperCase().padStart(2, '0'), colour: bitColour(true, g) });
    }
    for (const c of a.cells ?? []) {
      const { level, since } = levelOf(c.node);
      label(ctx, level ? '1' : '0', c.x, c.y, 130, 'center', bitColour(level, glow(since)), 'tabular');
    }
    if (a.flags) {
      const size = Math.max(150, 9 * unit);
      // The letters only once they're far enough apart not to overlap (the user).
      a.flagGap ??= Math.min(...a.flags.flatMap((f, i) => a.flags.slice(i + 1).map(g => Math.hypot(f.x - g.x, f.y - g.y))));
      for (const f of a.flags) f.hit = null;   // clickable only while its letter shows
      if (a.flagGap < size * 1.3) continue;
      for (const f of a.flags) {
        const { level, since } = levelOf(f.node);
        label(ctx, f.letter, f.x, f.y, size, 'center', bitColour(level, glow(since)));
        // A square a little bigger than the letter, so a single letter is easy to hit.
        const r = size * 0.6;
        f.hit = [f.x - r, f.y - r, f.x + r, f.y + r];
      }
    }
  }
  drawValues(ctx, values, unit);
}

// The values' line, and a leader from each value down to the top of its column's label.
function drawValues(ctx, values, unit) {
  const size = valueSize(unit), y = valueY(VALUE_ROW, unit);
  ctx.font = `600 ${size}px ui-sans-serif, system-ui, sans-serif`;
  const step = ctx.measureText('$FF').width + VALUE_GAP * size;   // every value is "$" + 2 digits
  const byLabel = new Map(values.map(v => [v.a.label, v]));
  // The labels are drawn at least 11 px too (drawAreas), centred 0.8 of their size above the box.
  const labelSize = Math.max(170, 11 * unit), labelTop = DATAPATH_Y[1] + labelSize * 1.3;
  for (const v of values) {
    const [from, k] = SET_OUT[v.a.label] ?? [null, 0];
    const x = from ? byLabel.get(from).cx + k * step : v.cx;
    ctx.strokeStyle = 'rgba(255,214,120,0.55)';
    ctx.lineWidth = 1.5 * unit;
    ctx.beginPath();
    ctx.moveTo(x, y - size * 0.6);
    ctx.lineTo(v.cx, labelTop + size * 0.1);
    ctx.stroke();
    v.a.hit?.push(label(ctx, v.text, x, y, size, 'center', v.colour));
  }
}

// Text drawn upright over the die (whose transform flips y), with a dark halo so it reads over
// busy wiring.
function label(ctx, s, x, y, size, align, colour, numeric) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, -1);
  ctx.font = `600 ${size}px ${numeric ? 'ui-monospace, monospace' : 'ui-sans-serif, system-ui, sans-serif'}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.22;
  ctx.strokeStyle = 'rgba(16,16,18,0.85)';
  ctx.setLineDash([]);
  ctx.strokeText(s, 0, 0);
  ctx.fillStyle = colour;
  ctx.fillText(s, 0, 0);
  const w = ctx.measureText(s).width;
  ctx.restore();
  // Its box in die coordinates, for clicking on: a quarter of the text size bigger all round,
  // so a click on the edge of a short word still counts.
  const left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x, m = size / 4;
  return [left - m, y - size / 2 - m, left + w + m, y + size / 2 + m];
}

function grow(b, [x0, y0, x1, y1]) {
  b[0] = Math.min(b[0], x0); b[1] = Math.min(b[1], y0); b[2] = Math.max(b[2], x1); b[3] = Math.max(b[3], y1);
}
function pad([x0, y0, x1, y1], d) { return [x0 - d, y0 - d, x1 + d, y1 + d]; }
function quantile(a, q) { const s = [...a].sort((x, y) => x - y); return s[Math.round(q * (s.length - 1))]; }
