// The page: the die, an instruction's cascade flowing over it, and the bar of controls below.
//
// The view, the instruction and its inputs, the selection and (when paused) the moment in the
// cascade live in the URL hash (#x=..&y=..&z=..&ins=..&a=..&mem=..&t=..&node=..), so any frame
// can be bookmarked, reloaded or screenshotted.

import { Die, LAYER_NAME } from './die.js';
import { Geometry, MATERIALS } from './geometry.js';
import { Chip, runInstruction, hex, NOP_TAIL } from './sim.js';
import { buildCascade, levelAt } from './cascade.js';
import { Flow } from './flow.js';
import { Package } from './package.js';
import { measureAreas, drawAreas, drawRegisters, drawBuses, busHit, areaAt, areaHit, flagHit } from './areas.js';
import { INSTRUCTIONS, BY_OPCODE, GROUPS, MODES, DEFAULT_OPERANDS, DEFAULT_REGS, DEFAULT_MEM, formOf,
  bytesOf, describeRun } from './instructions.js';
import { AREA_INFO, BLOCK_INFO, KEY_PARTS, describeName } from './glossary.js';
import { markup, tipHtml } from './tips.js';
import { Sound } from './sound.js';
import { keyOf } from './chimes.js';
import { runIntro, introSeen, ALWAYS_FIRST_VISIT } from './intro.js';

// The vendored data loads as classic scripts in index.html and leaves these as globals.
const data = { segdefs: window.segdefs, transdefs: window.transdefs, nodenames: window.nodenames };
const geom = new Geometry(data.segdefs);
const die = new Die(document.getElementById('die'), { geom, nodenames: data.nodenames });
const chip = new Chip(data);
const pkg = new Package(die, geom, data.nodenames);
die.underlays.push(ctx => pkg.drawBody(ctx));
die.setContentExtent(pkg.extent);
// The functional areas (registers, ALU, PLA), measured from the chip data; a layer that can be
// switched off like the materials, though it isn't one (so it isn't in die.hidden).
const areas = measureAreas(geom, data.nodenames, data.transdefs);
// Two more outlines on the area map (the user): the die itself and the package round it. Kept
// apart from the functional areas, which the music and the "In the ..." notes go by.
const outlines = [
  { kind: 'outline', label: '6502 DIE', box: geom.extent },
  { kind: 'outline', label: 'PACKAGE', box: pkg.body },
];
const anyArea = label => areas.find(a => a.label === label) ?? outlines.find(a => a.label === label);
let showAreas = true;

const $ = id => document.getElementById(id);

// --- playback ---------------------------------------------------------------------------------

// The instruction and its inputs: the operand (one per addressing mode), the registers and the
// RAM it starts with. The user edits them in the bar; each edit runs the instruction again.
let ins = BY_OPCODE.get(0xa9);
const operands = { ...DEFAULT_OPERANDS };
let regsIn = { ...DEFAULT_REGS };
let memIn = { ...DEFAULT_MEM };   // address -> byte; the rest of RAM is zero
let run = null, desc = null;
let cascade = null, flow = null;
let playing = false;
// The clock rate, in Hz. Playback runs one half-step (cascade.halfPeriod seconds of flow) in
// half a clock period, so the flow's own speed scales with it. (No 1 MHz, the real chip's rate:
// the user dropped it, as the instruction was over before anything could be seen. The
// tooltip says how much faster the real one ran.)
const REAL_HZ = 1e6;
let hz = 0.1;
const flowSpeed = () => 2 * hz * cascade.halfPeriod;

// Skipping idle time: once a half-step's last wave has settled (and a moment more, so the end
// of it can be seen), playback zips to the next clock edge in a fixed short time, whatever the
// clock rate. The scope's wave scrolls through the gap at the same rush.
let skipIdle = true;       // on by default (the user); hash skip=0 turns it off
const IDLE_BREATH = 0.6;   // s of flow after the last wave settles before the zip starts
const ZIP = 0.35;          // s of real time the zip to the next edge takes

// How fast playback runs at flow time t, in flow seconds per real second.
function rateAt(t) {
  const k = halfStepAt(t);
  const h = cascade.halfSteps[k];
  const next = cascade.halfSteps[k + 1]?.tStart ?? cascade.duration;
  const idleFrom = h.tEnd + IDLE_BREATH;
  if (skipIdle && t >= idleFrom && t < next) return Math.max(flowSpeed(), (next - idleFrom) / ZIP);
  return flowSpeed();
}

// Where a step through time to t should land, going forward (dir 1) or back (-1): with skip
// idle on, a step into a half-step's idle tail jumps over it, to the next edge going forward or
// to where the idle starts going back. For the slider's arrow keys.
function skipIdleTime(t, dir) {
  if (!skipIdle) return t;
  const k = halfStepAt(t), h = cascade.halfSteps[k];
  const next = cascade.halfSteps[k + 1]?.tStart ?? cascade.duration;
  const idleFrom = h.tEnd + IDLE_BREATH;
  if (t <= idleFrom || t >= next) return t;
  return dir > 0 ? next : idleFrom;
}
let lastFrame = 0;
let currentHalfStep = -1;

const operand = () => operands[ins.mode] ?? 0;

// Run the instruction with the current inputs and start its cascade from the beginning.
function load() {
  $('ins').value = String(ins.op);
  run = runInstruction(chip, { bytes: bytesOf(ins, operand()), init: regsIn, mem: memIn });
  desc = describeRun(ins, operand(), run);
  cascade = buildCascade(chip, run, geom);
  flow = new Flow(die, cascade);
  pkg.setCascade(cascade);
  buildScore();
  // Each instruction in its own key (src/chimes.js keyOf): a new one changes the music.
  if (sound) sound.chimes.setKey(keyOf(ins));
  die.overlays = [(ctx) => pkg.draw(ctx, flow.time), (ctx) => flow.draw(ctx), drawSelection,
    (ctx) => {
      if (!showAreas) return;
      drawAreas(ctx, outlines, 1 / die.scale(), selectedArea);
      drawAreas(ctx, areas, 1 / die.scale(), selectedArea);
      drawBuses(ctx, pkg, 1 / die.scale(), BUSES.has(selectedBlock) ? selectedBlock : null);
      drawRegisters(ctx, areas, 1 / die.scale(), node => levelAt(cascade, node, flow.time), flow.time);
    }];
  $('scrub').max = String(cascade.duration);
  renderTicks();
  currentHalfStep = -1;
  renderInstruction();
  renderOperand();
  renderRam();
  seek(0);
}

// After an edit to the instruction or an input: run it again, and wait at the start, paused, so
// the user can read the new notes and look before pressing play (the user asked: an edit
// shouldn't set it going).
function rerun() {
  setPlaying(false);
  load();
}

function seek(t) {
  flow.time = Math.max(0, Math.min(cascade.duration, t));
  $('scrub').value = String(flow.time);
  updateCounter();
  updatePanel();
  die.requestDraw();
}

function setPlaying(on) {
  playing = on;
  $('play').textContent = on ? '❚❚' : '▶';
  if (on) {
    if (flow.time >= cascade.duration) seek(0);
    lastFrame = performance.now();
    requestAnimationFrame(tick);
  }
  writeHash();
}

function tick(now) {
  if (!playing) return;
  const dt = Math.min(0.1, (now - lastFrame) / 1000);   // a background tab shouldn't jump ahead
  lastFrame = now;
  const t0 = flow.time;
  seek(flow.time + dt * rateAt(flow.time));
  if (sound) chime(t0, flow.time, dt);
  if (flow.time >= cascade.duration) { setPlaying(false); return; }
  requestAnimationFrame(tick);
}

// --- sound -----------------------------------------------------------------------------------

// The chimes (src/chimes.js): off until the button turns them on (a browser only lets a page
// make sound after a click). They sound only while playing forward, not while scrubbing.
let sound = null;   // { ctx, chimes, music } while on: music is the whole Sound, chimes its chimes
const LATENCY = 0.03;     // s ahead to schedule each frame's notes, so none land in the past
const MAX_STRIKES = 40;   // per frame: at fast rates a frame can span the whole instruction
function chime(t0, t1, dt) {
  if (t0 === 0) sound.chimes.reset();   // a run starts on the first chord
  const now = sound.ctx.currentTime + LATENCY;
  // Spread the frame's notes over the frame as they fell in flow time.
  for (const e of score.filter(e => e.t > t0 && e.t <= t1).slice(0, MAX_STRIKES)) {
    sound.chimes.play(e, now + (t1 > t0 ? (e.t - t0) / (t1 - t0) : 0) * dt);
  }
}

// The run as music: when each voice sounds, and the value it strums. [{ t, voice, value }].
// - clock: each time φ0 changes at its pin, rising and falling.
// - address: once a cycle, in φ1, when the new address has reached the pins. The CPU drives all
//   sixteen lines every cycle, unchanged ones too, so the whole address is strummed, not only
//   the lines that flipped (the user wanted sweeps, without leaving reality).
// - data: once a cycle, in φ2, when the byte is on the data pins: RAM's answer, or the CPU's
//   byte on a write.
// - A, X, Y: when a register takes a new value (the user: its bits as notes too).
// - area: once a half-step, as the signals first reach each area of the die (the user: "soft
//   little blips ... background shimmer"). value: the area's place, left to right.
// - bit: in the areas that hold bytes, each bit as it flips. value: the area's place; bit.
let score = [];
function buildScore() {
  const out = [], A = [...Array(16).keys()].map(i => 'A' + i), D = [...Array(8).keys()].map(i => 'D' + i);
  const clk = pkg.pins.find(p => p.name === 'clk0');
  // Both edges, up and down: each strikes the bass and moves the chords on (the user).
  for (const c of clk.changes) out.push({ t: c.pin, voice: 'clock' });
  // The last change to reach any of these pins in [from, to), or null.
  const lastAt = (labels, from, to) => {
    let t = null;
    for (const l of labels) for (const c of pkg.byName[l].changes) if (c.pin >= from && c.pin < to) t = Math.max(t ?? -Infinity, c.pin);
    return t;
  };
  cascade.halfSteps.forEach((h, k) => {
    const to = cascade.halfSteps[k + 1]?.tStart ?? cascade.duration;
    const labels = h.phase === 1 ? A : D;
    // With nothing changing (the same address or byte again), the moment it's driven: the
    // middle of the half-step's waves.
    const t = lastAt(labels, h.tStart, to) ?? (h.tStart + h.tEnd) / 2;
    out.push({ t, voice: h.phase === 1 ? 'address' : 'data', value: pkg.busValue(labels, 'pin', t) });
  });
  for (const label of ['A', 'X', 'Y']) {
    const nodes = areas.find(a => a.label === label).contents[0].nodes;
    const byte = t => nodes.reduce((v, n, i) => v | (levelAt(cascade, n, t).level ? 1 << i : 0), 0);
    // A register's bits turn over within one half-step: strum once, after the last of them.
    const times = [...new Set(nodes.flatMap(n => (cascade.settled.get(n) ?? []).map(e => e.tEnd)))].sort((a, b) => a - b);
    let last = byte(0);
    for (const t of times) {
      const v = byte(t), next = times.find(u => u > t);
      if (next !== undefined && halfStepAt(next) === halfStepAt(t)) continue;
      if (v !== last) out.push({ t, voice: label, value: v });
      last = v;
    }
  }
  // The areas, left to right: the shimmer of the waves crossing the die (the user: the energy
  // sweeping through the datapath should be heard).
  // - Every wave, as it reaches an area: a blip on the area's tone. The datapath's buses are long
  //   wires across every column, so one bus changing is a run across the areas, left to right
  //   and rising, in time with the wave seen crossing. An area sounds again for a later wave,
  //   once REARM has passed, so a busy area keeps shimmering.
  // - In the areas that hold bytes (registers, latches, the ALU): also a blip for every bit that
  //   flips, as the wave reaches its cell, climbing the scale from the area's tone by bit, so a
  //   value changing is a quick run up.
  const across = [...areas].sort((a, b) => (a.box[0] + a.box[2]) - (b.box[0] + b.box[2]));
  const [dx0, , dx1] = geom.extent;
  const panOf = area => 1.6 * (((area.box[0] + area.box[2]) / 2 - dx0) / (dx1 - dx0)) - 0.8;
  const cells = new Map();   // node -> { area, bit }
  for (const area of areas) for (const row of area.contents ?? []) row.nodes.forEach((n, bit) => cells.set(n, { area, bit }));
  const REARM = cascade.halfPeriod / 10;
  const arrivals = new Map();   // area -> [t] of waves reaching it
  for (const n of cascade.nodes) for (const e of n.events) {
    const cell = cells.get(n.node);
    if (cell) out.push({ t: e.tStart, voice: 'bit', value: across.indexOf(cell.area), bit: cell.bit, pan: panOf(cell.area), area: cell.area.label });
    // Where this wave first reaches each area it touches.
    const reach = new Map();
    for (const a of e.polys.values()) {
      const area = areaAt(areas, a.x, a.y);
      if (area && !(reach.get(area) <= a.t)) reach.set(area, a.t);
    }
    for (const [area, t] of reach) (arrivals.get(area) ?? arrivals.set(area, []).get(area)).push(t);
  }
  for (const [area, ts] of arrivals) {
    let last = -Infinity;
    for (const t of ts.sort((a, b) => a - b)) {
      if (t - last < REARM) continue;
      out.push({ t, voice: 'area', value: across.indexOf(area), pan: panOf(area), area: area.label });
      last = t;
    }
  }
  score = out.sort((a, b) => a.t - b.t);
}
// The pad (src/sound.js) runs all the time the sound is on, playing or not: brought up to date
// a few times a second, a little ahead of now so its changes are scheduled before they're due.
const PAD_EVERY = 250;   // ms
function setSound(on) {
  if (!on && sound) { clearInterval(sound.timer); sound.ctx.close(); sound = null; }
  if (on && !sound) {
    // iOS Safari plays Web Audio as "ambient" sound, which the phone's silent switch mutes
    // (found 2026-12-14: no sound at all on an iPhone). "playback" says the sound is the point,
    // as music is, so it plays through silent mode. Safari's Audio Session API (iOS 17); other
    // browsers don't have it and play as before. Set before the context is made.
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    const ctx = new AudioContext(), music = new Sound(ctx);
    music.chimes.setKey(keyOf(ins));
    const update = () => music.update(ctx.currentTime + 0.05, Math.min(hz, 100), playing);
    sound = { ctx, music, chimes: music.chimes, timer: setInterval(update, PAD_EVERY) };
    update();
  }
  $('sound').classList.toggle('on', !!sound);
}
$('sound').addEventListener('click', () => setSound(!sound));

// For tools (not the page): the sound of the whole run at the current settings, played through
// frame by frame as tick() would, and rendered offline: `before` seconds of the pad alone (as
// on arriving), the run, then `after` seconds more (as when reading). Returns the left and
// right samples, 44.1 kHz.
async function renderSound({ before = 0, after = 4 } = {}) {
  const hits = [], dt = 1 / 120;
  let t = 0, real = before;
  while (t < cascade.duration) {
    const t1 = Math.min(cascade.duration, t + dt * rateAt(t));
    for (const e of score.filter(e => e.t > t && e.t <= t1)) hits.push({ e, when: real + (e.t - t) / (t1 - t) * dt });
    t = t1; real += dt;
  }
  const seconds = real + after;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * 44100), 44100);
  const music = new Sound(ctx), every = PAD_EVERY / 1000;
  music.chimes.setKey(keyOf(ins));
  // In time order, as live: the notes due before each update, then the update. The instruction
  // plays from `before` to `real`; outside that, the chords move by themselves.
  let next = 0;
  for (let u = 0; u < seconds; u += every) {
    while (next < hits.length && hits[next].when < u + every) { music.chimes.play(hits[next].e, hits[next].when); next++; }
    music.update(u, Math.min(hz, 100), u >= before && u < real);
  }
  const buf = await ctx.startRendering();
  return [buf.getChannelData(0), buf.getChannelData(1)];
}
window.live6502 = { renderSound, score: () => score, extent: () => geom.extent, scale: () => die.scale(), die: () => die, sound: () => sound };

// The half-step under way at time t: the last one to have started.
function halfStepAt(t) {
  let k = 0;
  while (k + 1 < cascade.halfSteps.length && cascade.halfSteps[k + 1].tStart <= t) k++;
  return k;
}

// The step counter, and a flash each time a new clock edge fires.
function updateCounter() {
  const k = halfStepAt(flow.time);
  const h = cascade.halfSteps[k];
  const cycles = cascade.halfSteps.filter(x => x.phase === 1 && !x.overlap).length;
  const cyc = h.overlap ? 'overlapping the next instruction' : `cycle ${h.cycle} of ${cycles}`;
  $('counter').textContent = cyc;   // (the user: just the cycle; T-state and phase were noise)
  updateLive(h);
  if (k !== currentHalfStep) {
    currentHalfStep = k;
    const c = $('counter');
    c.classList.remove('flash');
    void c.offsetWidth;   // restart the CSS animation: removing and re-adding the class alone doesn't
    c.classList.add('flash');
  }
}

// --- selection --------------------------------------------------------------------------------

let selected = null;      // node number
let selectedArea = null;  // or an area, when the areas layer is on
let selectedBlock = null; // or 'ram' or 'clock', the boxes off the die, or 'address' or 'data', the
                          // lines between (only one of the three)
const BUSES = new Set(['address', 'data']);
let litPart = null;       // a part picked from the control logic's list: its name; its wires lit,
                          // its panel kept
let litNodes = [];
let selectedPin = null;   // or a pin of the package (one of Package.pins)

function drawSelection(ctx) {
  if (selected !== null) die.fillNode(ctx, selected, 'rgba(255, 176, 32, 0.85)');
  for (const n of litNodes) die.fillNode(ctx, n, 'rgba(255, 236, 180, 0.95)');
  if (selectedBlock) {
    // RAM and the clock: their box. (The address and data lines light their own boxes, drawn
    // with the areas; with the areas off, their outlines are drawn here.)
    const m = BUSES.has(selectedBlock) ? 0 : 120;
    ctx.strokeStyle = 'rgba(255, 176, 32, 0.95)';
    ctx.lineWidth = 3 / die.scale();
    const boxes = !BUSES.has(selectedBlock) ? [pkg[selectedBlock].box] : showAreas ? [] : pkg.busOutlines(selectedBlock);
    for (const [x0, y0, x1, y1] of boxes) ctx.strokeRect(x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m);
  }
  // The pins to trace: the selected one, or a supply's every pin (both VSS pins, the user),
  // whether the supply was picked by a pin or by one of its pieces on the die.
  const supply = selectedPin?.supply ?? (selected !== null ? supplyOf(selected) : null);
  if (selectedPin?.supply) die.fillNode(ctx, data.nodenames[selectedPin.supply], 'rgba(255, 176, 32, 0.85)');
  for (const p of supply ? supplyPins(supply) : selectedPin ? [selectedPin] : []) {
    // The pin's whole run, traced over in amber: board trace, leg, bond wire; and its wire on
    // the die filled, as when it is clicked there.
    const unit = 1 / die.scale();
    if (p.node !== null) die.fillNode(ctx, p.node, 'rgba(255, 176, 32, 0.85)');
    ctx.strokeStyle = 'rgba(255, 176, 32, 0.95)';
    ctx.lineWidth = 6 * unit;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const poly of [p.wire, p.trace]) {
      if (!poly) continue;
      ctx.beginPath();
      poly.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.stroke();
    }
    // The lead inside the body, between the bond wire and the leg: thin and see-through, as it
    // runs under the pin's number and name, which must stay readable.
    if (p.wire) {
      ctx.strokeStyle = 'rgba(255, 176, 32, 0.55)';
      ctx.lineWidth = 2.5 * unit;
      ctx.beginPath(); ctx.moveTo(p.finger, p.y); ctx.lineTo(p.inner, p.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 176, 32, 0.95)';
    }
    const h = pkg.pitch * 0.42, x0 = Math.min(p.tip, p.inner), x1 = Math.max(p.tip, p.inner);
    ctx.lineWidth = 3 * unit;
    ctx.strokeRect(x0 - 40, p.y - h, x1 - x0 + 80, 2 * h);
  }
}

// Ground (vss) and power (vcc) are one node each electrically, but in the data they are only
// the hundreds of diffusion islands tied to them: the metal rails that join those islands
// aren't in segdefs (visual6502 leaves the power metal out). Each supply is a single object
// (the user): its pins, leads, and pieces light together, and any of them opens its one card.
// A supply's net as one thing (the user): its pins (both VSS pins for ground), and its pieces on
// the die. Selecting any of them lights all of them.
function supplyOf(node) { return node === data.nodenames.vss ? 'vss' : node === data.nodenames.vcc ? 'vcc' : null; }
function supplyPins(supply) { return supply ? pkg.pins.filter(p => p.supply === supply) : []; }
// The pads aren't in the data (src/package.js, SUPPLY_PADS): the panels say so (the user).
const PAD_NOTE = `<p class=dim>Pad placement is approximate: the power and ground pads are not recorded in visual6502's data, so they were placed from a photo of the die.</p>`;

// The panel shows one thing: what's selected, or with nothing selected, the instruction (the
// user: both at once was too much). Each change is remembered, so back and next can step
// through what was shown, selecting it again on the left too.
function showPanel(html, title) {
  const part = $('part');
  part.hidden = html === null;
  $('ins-info').hidden = html !== null;
  if (html === null) {
    remember({ kind: 'ins' }, desc.syntax);
    return;
  }
  // (No × to close it any more: back and next replace it, the user.)
  part.innerHTML = html;
  remember(selectedArea ? { kind: 'area', label: selectedArea.label }
    : selectedBlock ? { kind: 'block', which: selectedBlock }
    : selectedPin ? { kind: 'pin', number: selectedPin.number }
    : { kind: 'node', node: selected, hits: lastPick.hits, at: lastPick.at }, title);
  lastContents = null;
  updatePanel();
}

// --- back and next ----------------------------------------------------------------------------

// What the panel has shown, oldest first, and where we are in it. Like a browser's history:
// showing something new after going back drops what was ahead.
const trail = [];
let trailAt = -1, travelling = false;
// The node's click, kept for its panel when stepped back to ("Under it, on other layers").
let lastPick = { hits: null, at: null };
const sameEntry = (a, b) => a.kind === b.kind && a.label === b.label && a.which === b.which &&
  a.number === b.number && a.node === b.node;
function remember(entry, title) {
  if (travelling) return;
  if (trail[trailAt] && sameEntry(trail[trailAt], entry)) { trail[trailAt].title = title; renderTrail(); return; }
  trail.splice(trailAt + 1);
  trail.push({ ...entry, title });
  trailAt = trail.length - 1;
  renderTrail();
}
function travel(step) {
  const e = trail[trailAt + step];
  if (!e) return;
  trailAt += step;
  travelling = true;
  try {
    if (e.kind === 'ins') select(null);
    else if (e.kind === 'area') showArea(e.label);
    else if (e.kind === 'block') selectBlock(e.which);
    else if (e.kind === 'pin') selectPin(pkg.pins.find(p => p.number === e.number));
    else select(e.node, e.hits, e.at);
  } finally { travelling = false; }
  renderTrail();
}
function renderTrail() {
  const back = trail[trailAt - 1], next = trail[trailAt + 1];
  $('back').disabled = !back;
  $('next').disabled = !next;
  $('back').title = back ? `Back to ${back.title}` : 'Back';
  $('next').title = next ? `Next: ${next.title}` : 'Next';
}
$('back').addEventListener('click', () => travel(-1));
$('next').addEventListener('click', () => travel(1));

function select(node, hits = null, at = null) {
  // A piece of ground or power on the die opens its supply's card, the same as its pins do.
  const supply = node !== null ? supplyOf(node) : null;
  if (supply) return selectPin(supplyPins(supply)[0]);
  selected = node;
  lastPick = { hits, at };
  selectedArea = selectedBlock = selectedPin = null;
  litPart = null; litNodes = [];
  writeHash();
  die.requestDraw();
  if (node === null) { showPanel(null); return; }
  const names = die.names.get(node) ?? [];
  // The first of its names we can explain; the wire's own description, then the area it was
  // clicked in (unless that's what the description already is: a register's bit).
  let title, text;
  for (const n of names) { const d = describeName(n); if (d) { [title, text] = d; break; } }
  if (!title) {
    title = names.length ? names[0] : 'An unnamed wire';
    text = names.length ? `A signal named "${names[0]}" in visual6502's notes. No plain description for it yet.`
      : `Most of the CPU's wires have no name in visual6502's notes: they are the insides of gates, the links between one transistor and the next.`;
  }
  const area = at && areaAt(areas, ...at);
  const areaText = area && AREA_INFO[area.label];
  const n = cascade?.nodes.find(x => x.node === node);
  const role = !n ? 'It doesn\'t change during this instruction.'
    : n.functional ? 'It changes during this instruction, on the way to something you can see (a pin or a register).'
    : 'It changes during this instruction, but it leads nowhere that matters: the flow leaves it dark.';
  const others = (hits ?? []).filter(h => h.node !== node)
    .map(h => `${h.names[0] ?? 'node ' + h.node} (${LAYER_NAME[h.layer]})`);
  showPanel(
    `<h2>${esc(title)}</h2>` +
    `<div class=sub>${esc(names.join(', ') || 'unnamed')} · node ${node} · <span id=level></span></div>` +
    paragraphs(text) +
    (areaText && !text.includes(areaText[1]) ? `<h3>In the ${esc(lowerFirst(areaText[0]))}</h3>${paragraphs(areaText[1])}` : '') +
    `<p class=dim>${role}</p>` +
    (others.length ? `<p class=dim>Under it, on other layers: ${esc(others.join(', '))}</p>` : ''), title);
}

// An area's panel: what it does, and what it holds now (kept current by updatePanel).
function selectArea(area) {
  selected = null;
  selectedArea = area;
  selectedBlock = selectedPin = null;
  litPart = null; litNodes = [];
  writeHash();
  die.requestDraw();
  const [title, text] = AREA_INFO[area.label];
  const holds = area.contents || area.flags;
  showPanel(
    `<h2>${esc(title)}</h2>` +
    paragraphs(text) +
    // (The user dropped "an area of the die..." under the title and "To change what it starts
    // with..." here, 2026-12-06, maybe for now: docs/REWRITES.md, 4.)
    (holds ? `<h3>What it holds now</h3><div id=contents></div>`
      : area.kind === 'outline' ? '' : `<p class=dim>It holds no number of its own: it is logic, not storage.</p>`) +
    (area.label === 'RANDOM CONTROL LOGIC' ? keyPartsHtml() : '') + (ACTUAL_SIZE[area.label] ?? ''), title);
  for (const b of document.querySelectorAll('#part button[data-part]')) {
    b.addEventListener('click', () => {
      litPart = litPart === b.dataset.part ? null : b.dataset.part;
      litNodes = litPart === null ? [] : partNodes(litPart);
      for (const o of document.querySelectorAll('#part button[data-part]')) o.classList.toggle('on', o === b && litPart !== null);
      die.requestDraw();
    });
  }
}

// The die and the package at their real size (the user), in CSS millimetres: right on a screen
// whose pixels are what CSS assumes (1/96 inch), close on most. The die: John McMaster's photo
// of a real 6502 (CC BY 4.0, assets/intro/CREDITS.md). The package: a 40-pin DIP, drawn, with
// the die's place in its middle at the same scale.
const SIZE_NOTE = `<div class=dim style="font-size: 11px">Roughly actual size: screens differ.</div>`;
const DIP_PINS = [...Array(20).keys()].map(i => 2.17 + 2.54 * i);   // 0.1 inch apart, centred, from pin 1 at the top
const ACTUAL_SIZE = {
  '6502 DIE': `<h3>Actual size</h3><div class=actual><div style="width: 4.3mm; height: 4.6mm;
    background: url(assets/intro/die-photo.jpg) center / cover; outline: 1px solid #55555f"></div>
    <span class=dim>← the whole chip</span></div>${SIZE_NOTE}
    <div class=dim style="font-size: 11px">Photo: John McMaster, CC BY 4.0.</div>`,
  // Upright, pin 1 at the top left with the notch above it, as the package is drawn on the die
  // view, so the two read the same way round.
  PACKAGE: `<h3>Actual size</h3><div class=actual><svg width="17mm" height="52.6mm" viewBox="0 0 17 52.6">
    ${DIP_PINS.map(y => `<rect x="0" y="${y - 0.5}" width="2" height="1" fill="#b8b8c0"/><rect x="15" y="${y - 0.5}" width="2" height="1" fill="#b8b8c0"/>`).join('')}
    <rect x="1.6" y="0.3" width="13.8" height="52" rx="0.6" fill="#2a2a2e" stroke="#44444c" stroke-width="0.2"/>
    <path d="M 6.9 0.3 A 1.6 1.6 0 0 0 10.1 0.3" fill="#18181d"/>
    <circle cx="3.7" cy="2.6" r="0.6" fill="#18181d"/>
    <text transform="translate(9.6 38) rotate(90)" font-size="2.4" fill="#8a8a94" font-family="sans-serif">MOS 6502</text>
    <rect x="6.35" y="24" width="4.3" height="4.6" fill="none" stroke="#ffb020" stroke-width="0.25" stroke-dasharray="0.6 0.4"/>
    </svg><span class=dim>← the dashed square: the die inside, to the same scale</span></div>${SIZE_NOTE}`,
};

// Some of the parts in the control logic, each a button that lights its wire on the die. Each
// shows its first paragraph (what it is and why); lit, it shows the rest too (CSS: li .more).
function keyPartsHtml() {
  const flat = t => esc(t.replace(/\s+/g, ' ').trim());
  return `<h3>Some of what's in it</h3><p class=dim>Click one to light its wire. Most run a long way, out
    to everything they control; the gates that make them sit in this band.</p><ul class=parts>` +
    KEY_PARTS.map(([name, title, text]) => {
      const [first, ...rest] = text.split(/\n\s*\n/);
      return `<li><button class=part data-part="${esc(name)}">${esc(title)}</button>` +
        ` <span class=dim>${esc(name)}</span><br>${flat(first)}` +
        rest.map(p => `<span class=more><br><br>${flat(p)}</span>`).join('') + `</li>`;
    }).join('') + `</ul>`;
}

// The wires a part's button lights: its own, or every wire whose name matches the entry's pattern
// (the control-line drivers light all 44 lines). Names that share a wire count once.
function partNodes(name) {
  const [, , , lights] = KEY_PARTS.find(([n]) => n === name);
  if (!lights) return [data.nodenames[name]];
  return [...new Set(Object.entries(data.nodenames).filter(([n]) => lights.test(n)).map(([, id]) => id))];
}

function selectBlock(which) {
  selected = null;
  selectedArea = selectedPin = null;
  litPart = null; litNodes = [];
  selectedBlock = which;
  writeHash();
  die.requestDraw();
  const [title, text] = BLOCK_INFO[which];
  showPanel(`<h2>${esc(title)}</h2>${paragraphs(text)}<h3>Now</h3><div id=contents></div>` +
    (which === 'ram' ? `<h3>What it holds</h3><p class=dim>Zero, except the bytes listed beside the controls
      below: the ones you set, and every one this instruction reads or writes. Edit a value there, or add
      one, and the instruction runs again with it.</p>` : ''), title);
}

// A glossary text's paragraphs: a blank line in the source starts a new one.
function paragraphs(text) { return text.split(/\n\s*\n/).map(t => `<p>${esc(t)}</p>`).join(''); }

// A pin of the package: what it is, which way it goes, its level now, and where it leads.
const PIN_DIRECTION = {
  in: 'an input: the board drives it, the CPU reads it',
  out: 'an output: the CPU drives it, always',
  both: 'both ways: the CPU drives it on a write, RAM on a read',
  clock: 'a clock line',
};
// The inputs nothing on this page's board drives: what each is held at, and so what it does.
// (src/sim.js Chip.reset: RES low then high, RDY, IRQ and NMI high, SO low.)
const HELD = {
  res: 'Held high here, so the CPU keeps running. It was pulled low once, at the start, to reset it.',
  irq: 'Held high here: no device ever asks for an interrupt.',
  nmi: 'Held high here: no device ever asks for an interrupt.',
  rdy: 'Held high here: RAM is always ready, so the CPU never waits.',
  so: 'Held low here. It acts only at the moment it falls, so it never does anything.',
};
function selectPin(pin) {
  // A supply is one thing (the user): either VSS pin, or any of its pieces on the die, is the
  // same card, so it's one entry in back and next and one value in the URL. Its lowest pin
  // stands for it.
  if (pin.supply) pin = supplyPins(pin.supply).reduce((a, b) => b.number < a.number ? b : a);
  selected = null;
  selectedArea = selectedBlock = null;
  litPart = null; litNodes = [];
  selectedPin = pin;
  writeHash();
  die.requestDraw();
  // A supply with more than one pin names them all: "Pins 1 and 21: VSS" (the user).
  const nums = pin.supply ? supplyPins(pin.supply).map(p => p.number).sort((a, b) => a - b) : [pin.number];
  const title = `${nums.length > 1 ? 'Pins' : 'Pin'} ${nums.join(' and ')}: ${pin.label}`;
  const [, text, subtitle] = pin.name ? describeName(pin.name) ?? [, '']
    : pin.label === 'VCC' ? describeName('vcc') : pin.label === 'VSS' ? describeName('vss') : [, ''];
  const supply = pin.label === 'VCC' || pin.label === 'VSS';
  // The line under the title: the pin's own (from the glossary), else its direction.
  const direction = subtitle ?? (pin.label === 'NC' ? 'not connected'
    : supply ? (pin.label === 'VCC' ? 'power in · always +5 V' : 'ground · always 0 V')
    : pin.name === 'clk0' ? 'the clock input: the clock drives it'
    : pin.dir === 'clock' ? 'an output: a copy of the clock, for the board' : PIN_DIRECTION[pin.dir]);
  const leads = pin.to === 'ram' ? 'Its trace runs to RAM.'
    : pin.to === 'clock' ? 'Its trace comes from the clock.'
    : HELD[pin.name] ? HELD[pin.name]
    : pin.dir === 'clock' ? 'Nothing on this board uses it: here RAM is timed by the page itself.'
    : pin.name === 'sync' ? 'Nothing on this board uses it, but it lights up at every opcode fetch.'
    : '';
  showPanel(
    `<h2>${esc(title)}</h2>` +
    `<div class=sub>${esc(direction)}${pin.node !== null ? ' · <span id=level></span>' : ''}</div>` +
    (pin.label === 'NC' ? `<p>Not connected: nothing inside the CPU is joined to this pin. The 40-pin package had more legs than the chip needed.</p>`
      : paragraphs(text)) +
    (pin.over ? `<p class=dim>The bar over its name means "active low": it does its job when pulled low (0), and high (1) is the resting state.</p>` : '') +
    (leads ? `<p class=dim>${esc(leads)}</p>` : '') +
    (/^A\d+$/.test(pin.label) ? `<p>${markup('It is one of the address lines.')}</p>`
      : /^D\d$/.test(pin.label) ? `<p>${markup('It is one of the data lines.')}</p>` : '') +
    (supply ? PAD_NOTE : ''), title);
}

// The instruction section: what it does, and its cycles with the current one marked.
function renderInstruction() {
  // One set for the whole section: each thing gets a tooltip at its first mention only.
  const seen = new Set();
  $('ins-info').innerHTML =
    `<div class=sec>This instruction</div><h2>${esc(desc.syntax)}</h2>` +
    `<div class=sub>${markup(`{ins:${formOf(ins)}}`, seen)} · bytes ${desc.bytes.map(b => hex(b)).join(' ')} · ${run.cycles} cycles</div>` +
    `<p>${markup(desc.about, seen)}</p><ol class=cycles>` +
    desc.cycles.map((c, i) => `<li data-cycle=${i + 1}>${noteHtml(c.text, c.lands, seen)}</li>`).join('') +
    `<li data-cycle=overlap class=overlap>${noteHtml(desc.overlap, [], seen)}</li></ol>`;
  markCycle();
}
// One cycle's note: its paragraphs (the user's structure: what this kind of cycle does, then "In
// this case"), with tooltips, and what lands at its end after the last.
function noteHtml(text, lands, seen) {
  const paras = text.split('\n\n').map(t => markup(t, seen));
  if (lands.length) paras[paras.length - 1] += ` <span class=lands>${esc(lands.join(', '))}</span>`;
  return paras.map(h => `<p>${h}</p>`).join('');
}

// The panel's tooltips (src/tips.js): shown on hover, beside the word; a part's name also selects
// it when clicked.
const tip = document.createElement('div');
tip.id = 'tip';
document.body.append(tip);
// Below the element if it fits, else above it; kept inside the window.
function showTip(el, html) {
  tip.innerHTML = html;
  tip.style.display = 'block';
  const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
  tip.style.left = `${Math.max(8, Math.min(r.left, innerWidth - t.width - 8))}px`;
  tip.style.top = `${r.bottom + 6 + t.height < innerHeight ? r.bottom + 6 : Math.max(8, r.top - 6 - t.height)}px`;
}
$('panel').addEventListener('mouseover', (e) => {
  const span = e.target.closest('.tip');
  if (span) showTip(span, tipHtml(span, ins));
});
$('panel').addEventListener('mouseout', (e) => { if (e.target.closest('.tip')) tip.style.display = 'none'; });

// The controls' tooltips (the user asked for them): their title attributes, shown the same way
// as the panel's, once the pointer has rested on the control for CONTROL_TIP_DELAY (the user:
// a second still, so they don't pop up while working the controls). A title is moved to
// data-tip as it's hovered, so the browser's own doesn't show as well; some titles change later
// (back and next say where they go), and are moved again.
const CONTROL_TIP_DELAY = 1000;   // ms without moving
let controlTip = null;            // the pending timer
for (const root of [document.querySelector('footer'), $('trail'), $('mag')]) {
  const arm = (e) => {
    clearTimeout(controlTip);
    const el = e.target.closest('.val, [title], [data-tip]');
    if (!el || !root.contains(el)) return;
    if (el.title) { el.dataset.tip = el.title; el.removeAttribute('title'); }
    // A value's tip leads with what it is in decimal and binary, read when the tip shows, so it
    // matches the value then (it changes as the instruction plays).
    const text = () => [el.classList.contains('val') && numberSentence(el.value ?? el.textContent), el.dataset.tip]
      .filter(Boolean).join(' ');
    controlTip = setTimeout(() => { const t = text(); if (t) showTip(el, `<p>${esc(t)}</p>`); }, CONTROL_TIP_DELAY);
  };
  root.addEventListener('mouseover', arm);
  // Moving starts the wait again, unless the tip is already showing.
  root.addEventListener('mousemove', (e) => { if (tip.style.display !== 'block') arm(e); });
  root.addEventListener('mouseout', () => { clearTimeout(controlTip); tip.style.display = 'none'; });
  root.addEventListener('mousedown', () => { clearTimeout(controlTip); tip.style.display = 'none'; });
}
$('panel').addEventListener('click', (e) => {
  const span = e.target.closest('.tip.go');
  if (!span) return;
  tip.style.display = 'none';
  if (span.dataset.area) showArea(span.dataset.area); else selectBlock(span.dataset.block);
});

function markCycle() {
  const h = cascade.halfSteps[halfStepAt(flow.time)];
  const now = h.overlap ? 'overlap' : String(h.cycle);
  for (const li of document.querySelectorAll('#ins-info li')) li.classList.toggle('now', li.dataset.cycle === now);
}

// The panel's live parts, as the flow plays: a wire's level, or an area's or block's contents.
let lastContents = null;
function updatePanel() {
  markCycle();
  const el = document.getElementById('level');
  if (el && selectedPin) {
    // The level at the leg itself, as the pin is drawn (a change crosses the bond wire first).
    el.textContent = pkg.stateAt(selectedPin, 'pin', flow.time) ? 'now high (1)' : 'now low (0)';
  } else if (el && selected !== null) {
    el.textContent = levelAt(cascade, selected, flow.time).level ? 'now high (1)' : 'now low (0)';
  }
  const box = document.getElementById('contents');
  if (!box || !(selectedArea || selectedBlock)) return;
  const html = selectedBlock ? blockHtml(selectedBlock) : contentsHtml(selectedArea);
  if (html !== lastContents) { box.innerHTML = html; lastContents = html; }   // only when it changes
}

function blockHtml(which) {
  const h = cascade.halfSteps[halfStepAt(flow.time)];
  if (BUSES.has(which)) {
    const r = pkg.ramState(flow.time, h);
    if (which === 'address') {
      const bits = from => [...Array(8)].map((_, i) => String(from - i));
      return `<div class=num>The address is <b>$${hex(r.addr, 4)}</b>.</div>` +
        byteHtml('high', r.addr >> 8, bits(15)) + byteHtml('low', r.addr & 0xff, bits(7));
    }
    const who = r.writing ? 'R/W is low (0): the CPU is writing, and sets the data lines.'
      : r.mode === 'waiting' ? 'R/W is high (1): the CPU is reading, and RAM is finding the byte. Until it does, the lines still hold the last byte.'
      : 'R/W is high (1): the CPU is reading, and RAM sets the data lines.';
    return `<p>${who}</p>` + byteHtml(null, r.data, [...Array(8)].map((_, i) => 'D' + (7 - i)));
  }
  if (which === 'clock') {
    const next = cascade.halfSteps[halfStepAt(flow.time) + 1]?.tStart ?? cascade.duration;
    const secs = (next - flow.time) / flowSpeed();
    return `<p>${hz} Hz: one cycle every ${1 / hz} seconds, here. The real 6502 ran ${(REAL_HZ / hz).toLocaleString('en-US')} times faster.</p>` +
      `<p>Now in the <b>φ${h.phase}</b> part of the cycle: ${h.phase === 2 ? 'data moves' : 'the CPU sets up'}. ` +
      (skipIdle ? 'Skipping idle time: the next edge comes as soon as the waves settle.</p>' : `Next edge in ${secs.toFixed(1)} s.</p>`);
  }
  const r = pkg.ramState(flow.time, h);
  return `<p>${esc(r.status)}</p>` +
    `<div class=num>address <b>$${hex(r.addr, 4)}</b> <span class=dim>(decimal ${r.addr})</span></div>` +
    // While RAM looks the byte up, the data lines still carry the last byte on the bus.
    byteHtml(r.writing ? 'data in' : r.mode === 'waiting' ? 'old byte' : 'data out', r.data) +
    (r.mode === 'waiting' ? `<p class=dim>RAM is still looking it up: the data pins still hold the last byte on the bus.</p>` : '');
}

const byteAt = nodes => nodes.reduce((v, n, i) => v | (levelAt(cascade, n, flow.time).level ? 1 << i : 0), 0);

function contentsHtml(a) {
  if (a.flags) {
    // P as the chip pushes it: bits 5 and 4 have no cell and read as 1 (as PHP pushes them).
    let p = 0x30;
    for (const f of a.flags) if (levelAt(cascade, f.node, flow.time).level) p |= 1 << f.bit;
    const letters = ['N', 'V', '-', 'B', 'D', 'I', 'Z', 'C'];
    return byteHtml(null, p, letters) +
      `<p class=dim>N negative, V overflow, D decimal mode, I interrupts off, Z zero, C carry. Bits 5 and 4 ` +
      `have no cell on the die: they read as 1 when a program saves P.</p>`;
  }
  let html = a.contents.map(r => byteHtml(a.contents.length > 1 ? r.name : null, byteAt(r.nodes))).join('');
  if (a.label === 'PCL' || a.label === 'PCH') {
    const pc = (byteAt(areas.find(x => x.label === 'PCH').contents[0].nodes) << 8) | byteAt(areas.find(x => x.label === 'PCL').contents[0].nodes);
    html += `<p>Together, PCH and PCL make the 16-bit address <b>$${hex(pc, 4)}</b> (decimal ${pc}).</p>`;
  }
  // The user's own words (docs/REWRITES.md, 5). (Inputs load in φ1 and the result in φ2, so for
  // half a cycle the display shows new inputs beside the old result: left unsaid, the user's call.)
  if (a.label === 'ALU') html += `<p class=dim>The ALU works on every cycle, wanted or not. In cycles where no result is needed, it still computes one from whatever is in its inputs, and the result is simply ignored.</p>`;
  if (a.label === 'DECODE PLA') html += `<p>Step now: <b>${cascade.halfSteps[halfStepAt(flow.time)].tstate}</b></p>`;
  return html;
}

// One byte: its eight bits with their worths, then binary -> hex -> decimal.
function byteHtml(name, v, heads = null) {
  // The user's layout (docs/REWRITES.md, 3): the bit numbers (or flag letters), the bits under
  // them, then one plain line in hex and decimal. No worths, nor how to read binary or hex: the
  // user assumes someone watching a 6502 knows them (a glossary may come later).
  // A name goes beside the bits only where an area holds more than one byte.
  const bits = [7, 6, 5, 4, 3, 2, 1, 0];
  const on = i => (v >> i) & 1;
  return `<table class=byte>` +
    `<tr class=dim><td>${heads ? '' : 'bit'}</td>${bits.map(i => `<td>${heads ? heads[7 - i] : i}</td>`).join('')}</tr>` +
    `<tr><td class=name>${esc(name ?? '')}</td>${bits.map(i => `<td class=${on(i) ? 'one' : 'zero'}>${on(i)}</td>`).join('')}</tr></table>` +
    `<div class=num>This represents <b>$${hex(v)}</b> in hex or <b>${v}</b> in decimal.</div>`;
}

// "Arithmetic logic unit" -> "arithmetic logic unit", for mid-sentence; "X register" stays.
function lowerFirst(s) { return /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s; }

function esc(s) { return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }

// --- the inputs: the bar's registers, the operand and the RAM list ---------------------------

// A number as the user types it: hex only (the user), with or without its $ (or 0x): $2A, 2A.
// Everything on the page is shown in hex, so "42" means $42, as it would anywhere else here; the
// value's tooltip gives its decimal and binary. Spaces are ignored. Returns null if it isn't a
// number up to max.
function parseNumber(text, max) {
  const m = /^(?:\$|0x)?([0-9a-f]+)$/i.exec(text.replace(/\s/g, ''));
  if (!m) return null;
  const v = parseInt(m[1], 16);
  return v <= max ? v : null;
}
const NUMBER_HELP = 'Click to change it: type hex ($2A or 2A). Enter to run, Esc to cancel.';

// A value's tooltip (the user): "$FF hex is 255 in decimal and 11111111 in binary", for
// whatever the field shows now. 16-bit values split their binary into two bytes, to be readable.
function numberSentence(text) {
  const m = /^\$([0-9a-f]+)$/i.exec(text.trim());
  if (!m) return null;
  const v = parseInt(m[1], 16), digits = m[1].length > 2 ? 16 : 8;
  const bin = v.toString(2).padStart(digits, '0').replace(/^(.{8})(?=.)/, '$1 ');
  return `$${m[1].toUpperCase()} hex is ${v} in decimal and ${bin} in binary.`;
}

// An input that shows a live value while the instruction plays, and the starting value while
// it is being edited: focusing it pauses playback, and Enter (or leaving it) with a valid
// number sets the starting value and runs the instruction again. `field`: { start() -> number,
// set(v), max, digits, fixed() -> true if it can't be changed here }.
function editable(input, field) {
  let cancelled = false;
  input.title = NUMBER_HELP;
  input.addEventListener('focus', () => {
    if (field.fixed?.()) { input.blur(); return; }
    cancelled = false;
    setPlaying(false);
    input.value = '$' + hex(field.start(), field.digits);
    input.classList.add('editing');
    input.select();
  });
  input.addEventListener('input', () => input.classList.toggle('bad', parseNumber(input.value, field.max) === null));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') input.blur();
    if (e.key === 'Escape') { cancelled = true; input.blur(); }
  });
  input.addEventListener('blur', () => {
    input.classList.remove('editing', 'bad');
    const v = parseNumber(input.value, field.max);
    if (!cancelled && v !== null && v !== field.start()) { field.set(v); rerun(); writeHash(); }
    else updateLive(cascade.halfSteps[halfStepAt(flow.time)]);   // back to the live value
  });
}

// The registers the user can set, and the areas their names select on the die. PC, AB and DB
// are shown live but not set: the program counter is where the harness put the program, and
// the buses are the chip's to drive.
// P is labelled FLAGS (the user), with no row of flag letters: the tooltip names the bits.
// It stays editable, because the flags it starts with decide a branch (BEQ, BCS...) and the
// carry going into ADC, SBC, ROL and ROR.
const REG_FIELDS = [['a', 'A'], ['x', 'X'], ['y', 'Y'], ['s', 'S'], ['p', 'FLAGS']];
const REG_LABELS = { a: 'A', x: 'X', y: 'Y', s: 'S', p: 'FLAGS' };
const FLAG_BITS = 'Its bits, left to right: N V - B D I Z C (- and B are always 1 here).';
{
  const row = $('regs');
  const nameButton = (text, area, tip) => `<button class=name data-area="${area}" title="${tip}">${text}</button>`;
  const NAMES = { a: 'The accumulator (A)', x: 'The X register', y: 'The Y register', s: 'The stack pointer (S)', p: 'The flags (P)' };
  row.innerHTML = REG_FIELDS.map(([k, area]) =>
    `<span class=field>${nameButton(REG_LABELS[k], area, `${NAMES[k]}: click to show it on the CPU. Click its value to change what it starts with.`)}<input class=val data-reg=${k} size=4 spellcheck=false></span>`).join('') +
    `<span class=field>${nameButton('PC', 'PCL', 'The program counter: the address of the next instruction to fetch. Click to show it on the CPU.')}<span class=val id=pc></span></span>` +
    `<span class=field><button class=name data-block=address title="The address on the address lines now. Click to show the lines.">AB</button><span class=val id=ab></span></span>` +
    `<span class=field><button class=name data-block=data title="The byte on the data lines now. Click to show the lines.">DB</button><span class=val id=db></span></span>` +
    `<span class=dim id=bus-state title="Read or write: what the R/W pin says. SYNC: the CPU is fetching an opcode."></span>`;
  for (const input of row.querySelectorAll('input[data-reg]')) {
    const k = input.dataset.reg;
    editable(input, { start: () => regsIn[k], set: v => { regsIn[k] = v; }, max: 0xff, digits: 2 });
    if (k === 'p') input.title = `${FLAG_BITS} ${NUMBER_HELP}`;
  }
  row.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-area], button[data-block]');
    if (b?.dataset.area) showArea(b.dataset.area); else if (b) selectBlock(b.dataset.block);
  });
}

// Select an area from the bar: switch the areas layer on if it's off, and bring the area into
// view if it's off screen (keeping the zoom).
function showArea(label) {
  const area = anyArea(label);
  if (!showAreas) toggleMaterial('areas', true);
  selectArea(area);
  const [x0, y0, x1, y1] = area.box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const [px, py] = die.toScreen(cx, cy);
  if (px < 0 || py < 0 || px > die.width || py > die.height) die.setView({ ...die.view, cx, cy });
}

// The operand: its name depends on the mode, and it's hidden when there is none.
const OPERAND_NAMES = { imm: 'value', rel: 'offset', ind: 'pointer', indx: 'pointer at', indy: 'pointer at' };
editable($('operand'), {
  start: operand, set: v => { operands[ins.mode] = v; },
  get max() { return MODES[ins.mode].len === 3 ? 0xffff : 0xff; },
  get digits() { return MODES[ins.mode].len === 3 ? 4 : 2; },
});
function renderOperand() {
  const len = MODES[ins.mode].len;
  $('operand-field').hidden = len === 1;
  $('operand-name').textContent = OPERAND_NAMES[ins.mode] ?? 'address';
  $('operand').size = len === 3 ? 6 : 4;
  if (document.activeElement !== $('operand')) $('operand').value = '$' + hex(operand(), len === 3 ? 4 : 2);
}

// The live values, as the die shows them: a register's bits as their waves have crossed the
// wires (levelAt), so the bar turns over with the die, not ahead of it.
const areaByte = label => byteAt(areas.find(a => a.label === label).contents[0].nodes);
function liveP() {
  let p = 0x30;   // bits 5 and 4 have no cell; they read as 1, as PHP pushes them
  for (const f of areas.find(a => a.flags).flags) if (levelAt(cascade, f.node, flow.time).level) p |= 1 << f.bit;
  return p;
}
function updateLive(h) {
  const live = { a: areaByte('A'), x: areaByte('X'), y: areaByte('Y'), s: areaByte('S'), p: liveP() };
  for (const input of document.querySelectorAll('#regs input[data-reg]')) {
    if (document.activeElement !== input) input.value = '$' + hex(live[input.dataset.reg]);
  }
  $('pc').textContent = '$' + hex(areaByte('PCH') << 8 | areaByte('PCL'), 4);
  $('ab').textContent = '$' + hex(h.ab, 4);
  $('db').textContent = '$' + hex(h.db);
  $('bus-state').textContent = `${h.rw ? 'read' : 'write'}${h.sync ? ' · SYNC' : ''}`;
  updateRamLive(h);
}

// --- the RAM list ---

// RAM as the user set it, sorted by address.
const memEntries = () => Object.entries(memIn).map(([a, b]) => [+a, b]).sort((p, q) => p[0] - q[0]);
// Everything that decides the run, to tell whether the hash asks for a different one.
const inputsKey = () => JSON.stringify([ins.op, operand(), regsIn, memEntries()]);

// Bytes the harness owns (src/sim.js memoryImage): the user's value there would be overwritten,
// so they're listed but not editable.
function harnessRole(a) {
  const end = run.target + desc.bytes.length;
  if (a >= 0x0200 && a < run.target) return 'setup code';
  if (a >= run.target && a < end) return 'this instruction';
  if (a >= end && a < end + NOP_TAIL) return 'NOP after it';
  if (a === 0xfffc || a === 0xfffd) return 'reset vector';
  return null;
}

// One row per byte that matters: the ones the user set, and every one this instruction reads or
// writes (from the φ2 of each cycle, and the next fetch). Built when the run changes; the
// values and the highlight follow the playback (updateRamLive).
let ramRows = [];
function renderRam() {
  // address -> what happened to it: 'read' or 'written' -> the cycles, or 'next fetch'.
  const access = new Map();
  for (const h of cascade.halfSteps) {
    if (h.phase !== 2) continue;
    if (!access.has(h.ab)) access.set(h.ab, new Map());
    const verb = h.overlap ? 'next fetch' : h.rw ? 'read' : 'written';
    const m = access.get(h.ab);
    if (!m.has(verb)) m.set(verb, []);
    if (!h.overlap) m.get(verb).push(h.cycle);
  }
  // "read in cycle 4", "written in cycles 6 and 7", "next fetch".
  const told = m => [...(m ?? [])].map(([verb, cs]) => verb === 'next fetch' ? verb
    : `${verb} in cycle${cs.length > 1 ? 's' : ''} ${cs.join(' and ')}`);
  const addrs = [...new Set([...Object.keys(memIn).map(Number), ...access.keys()])].sort((p, q) => p - q);
  // The writes, with the time each lands in RAM: as its φ2 ends, at the next half-step's start.
  const writes = cascade.halfSteps.filter(h => h.phase === 2 && !h.rw)
    .map(h => ({ a: h.ab, v: h.db, at: cascade.halfSteps[h.index + 1]?.tStart ?? cascade.duration }));
  const rows = addrs.map(a => ({ a, start: run.memory[a], role: harnessRole(a), user: a in memIn, writes: writes.filter(w => w.a === a),
    tag: told(access.get(a)).join(', ') }));
  // Two groups: the data (the user's to set and clear) first, then the program the page puts in
  // RAM (the instruction, and the NOPs after it), which can't be cleared: without it there is
  // nothing to run. It changes with the instruction and operand instead.
  const data = rows.filter(r => !r.role), program = rows.filter(r => r.role);
  ramRows = [...data, ...program];
  const rowHtml = r =>
    `<div class=ram-row><button class=name data-ram title="RAM: what it is">$${hex(r.a, 4)}</button>` +
    `<input class=val size=4 spellcheck=false${r.role ? ' readonly' : ''}>` +
    `<span class=tag>${esc(r.role ? [r.role, r.tag].filter(Boolean).join(', ') : r.tag || 'set · not used here')}</span>` +
    (r.user ? `<button class=clear title="Clear it (back to 0)">×</button>` : '') + `</div>`;
  const list = $('ram-list');
  list.innerHTML =
    `<div class=ram-group>Data <span class=dim>· yours: edit, add, clear</span>` +
    (Object.keys(memIn).length ? `<button id=ram-clear title="Set every byte you gave a value back to zero">clear all</button>` : '') + `</div>` +
    (data.length ? data.map(rowHtml).join('') : `<div class="ram-row dim">nothing: every byte is zero</div>`) +
    `<div class=ram-group>Program <span class=dim>· set up by the page</span></div>` + program.map(rowHtml).join('');
  $('ram-clear')?.addEventListener('click', () => { memIn = {}; rerun(); writeHash(); });
  [...list.querySelectorAll('.ram-row:not(.dim)')].forEach((row, i) => {
    const r = ramRows[i];
    r.el = row; r.input = row.querySelector('input');
    if (r.role) r.input.title = `Part of what the page sets up (${r.role}): change the instruction or operand instead.`;
    else editable(r.input, { start: () => r.start, set: v => { if (v) memIn[r.a] = v; else delete memIn[r.a]; }, max: 0xff, digits: 2 });
    row.querySelector('.clear')?.addEventListener('click', () => { delete memIn[r.a]; rerun(); writeHash(); });
  });
}
function updateRamLive(h) {
  for (const r of ramRows) {
    let v = r.start;
    for (const w of r.writes) if (flow.time >= w.at) v = w.v;
    if (document.activeElement !== r.input) r.input.value = '$' + hex(v);
    // Lit while its address is on the bus in φ2, when RAM is reading or writing it.
    r.el.classList.toggle('now', h.phase === 2 && h.ab === r.a);
  }
}
$('ram-list').addEventListener('click', (e) => { if (e.target.closest('[data-ram]')) selectBlock('ram'); });
$('ram-name').addEventListener('click', () => selectBlock('ram'));

// Adding a byte: an address and a value, then Enter or +.
function addRam() {
  const a = parseNumber($('ram-new-addr').value, 0xffff), v = parseNumber($('ram-new-val').value || '0', 0xff);
  const ok = a !== null && v !== null && !harnessRole(a);
  $('ram-new-addr').classList.toggle('bad', a === null || !!(a !== null && harnessRole(a)));
  $('ram-new-val').classList.toggle('bad', v === null);
  $('ram-new-addr').title = a !== null && harnessRole(a) ? `That's ${harnessRole(a)}: the page sets it up.` : 'Address: ' + NUMBER_HELP;
  if (!ok) return;
  if (v) memIn[a] = v; else delete memIn[a];
  $('ram-new-addr').value = $('ram-new-val').value = '';
  rerun();
  writeHash();
}
$('ram-add').addEventListener('click', addRam);
for (const id of ['ram-new-addr', 'ram-new-val']) {
  $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') addRam(); });
  $(id).addEventListener('input', () => $(id).classList.remove('bad'));
}
$('ram-new-val').title = 'Value: ' + NUMBER_HELP;

// --- the URL hash -----------------------------------------------------------------------------

function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.has('x') && h.has('y') && h.has('z')) {
    die.setView({ cx: +h.get('x'), cy: +h.get('y'), zoom: +h.get('z') });
  }
  // The instruction and its inputs; run again only if they differ from what's loaded.
  const before = inputsKey();
  const op = h.has('ins') ? BY_OPCODE.get(parseInt(h.get('ins'), 16)) : null;
  if (op) ins = op;
  // With no instruction named (a first visit), the one to start with: LDA $10FF,X with X = 1,
  // which crosses a page, so it shows the most (the address lines, the ALU's carry, a register).
  const starter = !h.has('ins');
  if (starter) ins = BY_OPCODE.get(0xbd);
  if (h.has('op')) operands[ins.mode] = parseInt(h.get('op'), 16) & (MODES[ins.mode].len === 3 ? 0xffff : 0xff);
  // Registers under capital keys (A X Y S P): lower-case x and y are the view's centre.
  for (const k of Object.keys(DEFAULT_REGS)) {
    const K = k.toUpperCase();
    regsIn[k] = h.has(K) ? parseInt(h.get(K), 16) & 0xff : DEFAULT_REGS[k];
  }
  if (starter) regsIn.x = 1;
  if (h.has('mem')) {
    memIn = {};
    for (const pair of h.get('mem').split(',').filter(Boolean)) {
      const [a, v] = pair.split(':').map(x => parseInt(x, 16));
      if (a >= 0 && a <= 0xffff && v >= 0 && v <= 0xff) memIn[a] = v;
    }
  } else memIn = { ...DEFAULT_MEM };
  if (!cascade || inputsKey() !== before) load();
  if (h.has('hz')) setHz(+h.get('hz'));
  skipIdle = h.get('skip') !== '0';
  $('skip').checked = skipIdle;
  if (h.has('t')) { setPlaying(false); seek(+h.get('t')); }
  if (h.has('node')) select(+h.get('node'));
  if (h.has('part') && BLOCK_INFO[h.get('part')]) selectBlock(h.get('part'));
  if (h.has('pin')) { const p = pkg.pins.find(x => x.number === +h.get('pin')); if (p) selectPin(p); }
  if (h.has('area')) { const a = anyArea(h.get('area')); if (a) selectArea(a); }
  if (h.has('off')) for (const m of h.get('off').split(',')) toggleMaterial(m, false);
}

// The URL is written once things have stopped changing, not on every change. Safari makes each
// history.replaceState slow and rate-limits it (about 100 calls in 30 seconds, then it refuses
// until the window passes). A call on every wheel event froze zooming once the instruction had
// finished playing, and a call on every input event from the timeline slider made dragging go
// dead for a few seconds (the user, December 2026). Every writer comes through here, so none can
// do that again.
const HASH_DELAY = 300;   // ms after the last change
let hashTimer = null;
function writeHash() {
  clearTimeout(hashTimer);
  hashTimer = setTimeout(writeHashNow, HASH_DELAY);
}
// A change made just before leaving still reaches the URL (for the back button and a reload).
addEventListener('pagehide', () => { if (hashTimer !== null) writeHashNow(); });

function writeHashNow() {
  clearTimeout(hashTimer);
  hashTimer = null;
  const v = die.view;
  const h = new URLSearchParams({ x: Math.round(v.cx), y: Math.round(v.cy), z: +v.zoom.toFixed(2), ins: hex(ins.op), hz });
  // The inputs, where they differ from the defaults (mem= with nothing after it: all cleared).
  if (MODES[ins.mode].len > 1 && operand() !== DEFAULT_OPERANDS[ins.mode]) h.set('op', hex(operand(), MODES[ins.mode].len === 3 ? 4 : 2));
  for (const k of Object.keys(DEFAULT_REGS)) if (regsIn[k] !== DEFAULT_REGS[k]) h.set(k.toUpperCase(), hex(regsIn[k]));
  if (JSON.stringify(memIn) !== JSON.stringify(DEFAULT_MEM)) h.set('mem', memEntries().map(([a, b]) => `${hex(a, 4)}:${hex(b)}`).join(','));
  if (!skipIdle) h.set('skip', '0');
  if (flow && !playing) h.set('t', flow.time.toFixed(2));
  if (selected !== null) h.set('node', selected);
  if (selectedArea) h.set('area', selectedArea.label);
  if (selectedBlock) h.set('part', selectedBlock);
  if (selectedPin) h.set('pin', selectedPin.number);
  const off = [...die.hidden, ...(showAreas ? [] : ['areas'])];
  if (off.length) h.set('off', off.join(','));
  history.replaceState(null, '', '#' + h);
}
// The view goes into the URL like everything else: once it settles (see writeHash).
die.onview = () => {
  updateMagnification();
  writeHash();
};

// --- magnification -------------------------------------------------------------------------

// How much bigger than the real chip the die is drawn, roughly (the user: "~100x enlarged"; we
// can't know the screen's real pixel size).
const DIE_MM = 4.6;               // the die's height: the first 6502s were 4.3 × 4.6 mm
const MM_PER_PX = 25.4 / 96;      // a CSS pixel as CSS defines it (1/96 inch); real screens differ
const unitsPerMm = () => (geom.extent[3] - geom.extent[1]) / DIE_MM;
const magOf = zoom => die.baseScale() * zoom * MM_PER_PX * unitsPerMm();
const zoomOf = mag => mag / magOf(1);
// A round number to say: one significant figure (24 → 20, 316 → 300).
const roundMag = m => { const p = 10 ** Math.floor(Math.log10(m)); return Math.round(m / p) * p; };
const MAX_MAG = 500;       // the deepest zoom (the user), as a magnification
function updateMagnification() {
  // The window's size sets what a zoom means, so the cap follows it.
  die.maxZoom = zoomOf(MAX_MAG);
  $('mag-label').textContent = `about ${roundMag(magOf(die.view.zoom)).toLocaleString('en-US')}× enlarged`;
}
// (A magnification slider, from actual size to 500×, was tried and dropped: the user preferred
// the feel without it. The readout stays.)

// --- the bar ----------------------------------------------------------------------------------

// The instruction list, grouped.
for (const g of GROUPS) {
  const group = document.createElement('optgroup');
  group.label = g;
  for (const i of INSTRUCTIONS.filter(x => x.group === g)) group.append(new Option(`${formOf(i)}  · ${i.name}`, String(i.op)));
  $('ins').append(group);
}
$('ins').addEventListener('change', () => { ins = BY_OPCODE.get(+$('ins').value); rerun(); select(null); });
// Clicking the menu brings the instruction back to the panel (the user), even if the same one is
// picked again: picking the current option fires no change event, so this listens for the press
// that opens the menu instead.
$('ins').addEventListener('pointerdown', () => { if (!$('part').hidden) select(null); });
$('play').addEventListener('click', () => setPlaying(!playing));
$('restart').addEventListener('click', () => { seek(0); setPlaying(true); });
$('hz').addEventListener('change', () => setHz(+$('hz').value));
$('skip').addEventListener('change', () => { skipIdle = $('skip').checked; writeHash(); });

function setHz(v) {
  // Only the rates on offer (an old link may name 1 MHz): the nearest one.
  const rates = [...$('hz').options].map(o => +o.value);
  hz = rates.reduce((best, r) => Math.abs(Math.log(r / v)) < Math.abs(Math.log(best / v)) ? r : best);
  $('hz').value = String(hz);
  pkg.clockRate = `${hz} Hz`;
  // How much faster the real chip ran (the user's tooltip).
  $('hz').title = `The clock rate, in cycles per second. The real 6502 ran ${(REAL_HZ / hz).toLocaleString('en-US')} times faster than this setting: 1 MHz, a million cycles per second.`;
  delete $('hz').dataset.tip;
  writeHash();
  die.requestDraw();
}
$('scrub').addEventListener('input', () => { setPlaying(false); seek(+$('scrub').value); });
// With the slider focused, the arrows creep through time by its step (the window's arrows
// jump edge to edge instead), honouring skip idle: done here rather than by the browser so an
// idle stretch can be stepped over.
// macOS Safari doesn't focus a range input (or a button) on a click, as Chrome does, so without
// this the slider never had the keys there and the arrows always jumped edge to edge. On
// pointerup, not pointerdown: Safari's own mousedown handling comes after pointerdown and moves
// focus off an element it doesn't count as focusable, undoing a focus() made there.
$('scrub').addEventListener('pointerup', () => $('scrub').focus());
$('scrub').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  e.stopPropagation();
  setPlaying(false);
  const dir = e.key === 'ArrowRight' ? 1 : -1;
  seek(skipIdleTime(flow.time + dir * +$('scrub').step, dir));
});

// A tick under the slider where each cycle starts (its φ1), and a fainter one where the overlap
// with the next instruction starts. Placed as the browser places the thumb's centre: half a
// thumb in from each end.
const THUMB = 16;   // px: Chrome's and Safari's range thumb, near enough
function renderTicks() {
  const starts = cascade.halfSteps.filter((h, i) => h.phase === 1 && (!h.overlap || !cascade.halfSteps[i - 1]?.overlap));
  $('ticks').innerHTML = starts.map(h => {
    const f = h.tStart / cascade.duration;
    return `<span class="tick${h.overlap ? ' overlap' : ''}" style="left: calc(${THUMB / 2}px + ${f.toFixed(5)} * (100% - ${THUMB}px))"` +
      ` title="${h.overlap ? 'overlap: the next instruction starts' : 'cycle ' + h.cycle}"></span>`;
  }).join('');
}

// The layers menu: the area map first (the user), then one switch per material, for the
// backdrop and the flow alike.
{
  const label = document.createElement('label');
  label.innerHTML = `<input type=checkbox checked data-material=areas> area map`;
  $('layer-menu').append(label);
}
for (const m of MATERIALS) {
  const label = document.createElement('label');
  label.innerHTML = `<input type=checkbox checked data-material=${m}> ${m === 'poly' ? 'polysilicon' : m}`;
  $('layer-menu').append(label);
}
$('layer-menu').addEventListener('change', (e) => toggleMaterial(e.target.dataset.material, e.target.checked));
$('layers').addEventListener('click', () => $('layer-menu').toggleAttribute('hidden'));

function toggleMaterial(m, shown) {
  if (m === 'areas') { showAreas = shown; if (!shown && selectedArea) select(null); die.requestDraw(); }
  else if (MATERIALS.includes(m)) die.setHidden(m, !shown);
  else return;
  const box = $('layer-menu').querySelector(`[data-material=${m}]`);
  if (box) box.checked = shown;
  writeHash();
}

// --- mouse and keys ---------------------------------------------------------------------------

// A press that moves less than this many pixels is a click, not a drag.
const CLICK_SLOP = 4;
let drag = null;
// Two fingers pinch: the fingers down now (pointerId -> where), and, while two are down, their
// distance apart and the point between them at the last move. The picture follows the point
// between the fingers (a pan) and grows with their distance (a zoom about that point), so the
// chip stays under both fingers, as a phone's photos do. Pinching out to the limit is the fitted
// view (Die.zoomAt), so there's no need of a fit button.
const fingers = new Map();
let pinch = null;
function pinchNow() {
  const [a, b] = [...fingers.values()];
  return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

die.canvas.addEventListener('pointerdown', (e) => {
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  die.canvas.setPointerCapture(e.pointerId);
  if (fingers.size === 2) {
    pinch = pinchNow();
    if (drag) drag.moved = true;   // so lifting the fingers isn't taken for a tap
    return;
  }
  drag = { x: e.clientX, y: e.clientY, moved: false };
});
die.canvas.addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && fingers.size >= 2) {
    const now = pinchNow(), r = die.canvas.getBoundingClientRect();
    die.panBy(now.x - pinch.x, now.y - pinch.y);
    if (pinch.d > 0) die.zoomAt(now.x - r.left, now.y - r.top, now.d / pinch.d);
    pinch = now;
    return;
  }
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < CLICK_SLOP) return;
  drag.moved = true;
  die.panBy(dx, dy);
  drag.x = e.clientX; drag.y = e.clientY;
});
// A finger lifted from a pinch leaves the other one dragging, from where it is now.
function fingerUp(e) {
  fingers.delete(e.pointerId);
  if (fingers.size >= 2) { pinch = pinchNow(); return; }
  pinch = null;
  if (fingers.size === 1) {
    const [f] = fingers.values();
    if (drag) Object.assign(drag, f);
  }
}
die.canvas.addEventListener('pointercancel', (e) => { fingerUp(e); if (!fingers.size) drag = null; });
die.canvas.addEventListener('pointerup', (e) => {
  fingerUp(e);
  if (fingers.size) return;   // a pinch still has a finger down
  if (drag && !drag.moved) {
    const r = die.canvas.getBoundingClientRect();
    const at = die.toChip(e.clientX - r.left, e.clientY - r.top);
    // RAM and the clock, off the die.
    const inBox = ([x0, y0, x1, y1]) => at[0] >= x0 && at[0] <= x1 && at[1] >= y0 && at[1] <= y1;
    // With the areas showing, the address and data lines' boxes come first: they win over the
    // pins and RAM under them (the user; turn the areas off, or click outside a box, for those).
    const bus = showAreas && busHit(pkg, ...at);
    if (bus) { selectBlock(bus); return void (drag = null); }
    const block = ['ram', 'clock'].find(k => inBox(pkg[k].box));
    if (block) { selectBlock(block); return void (drag = null); }
    // A pin: its leg, number or name, bond wire or board trace.
    const pin = pkg.pinAt(...at, 1 / die.scale());
    if (pin) { selectPin(pin); return void (drag = null); }
    // A flag's letter picks that flag (inside the flags' area, which would otherwise take it).
    const flag = showAreas && flagHit(areas, ...at);
    if (flag) { select(flag.node, null, at); return void (drag = null); }
    // While the areas layer shows, a click on an area's title or inside it picks the area.
    // The functional areas first; then the die and the package, for a click between them.
    const area = showAreas && (areaHit(areas, ...at) ?? areaHit(outlines, ...at));
    if (area) { selectArea(area); return void (drag = null); }
    const hits = die.pick(e.clientX - r.left, e.clientY - r.top);
    select(hits.length ? hits[0].node : null, hits, at);
  }
  drag = null;
});

// Wheel and trackpad pinch (which arrives as a wheel event with ctrlKey) both zoom about the
// cursor. deltaY is scaled so one mouse-wheel notch (about 100) is a 1.25x step and a pinch's
// small deltas zoom smoothly.
die.canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = die.canvas.getBoundingClientRect();
  const k = e.ctrlKey ? 0.01 : 0.00223;   // 0.00223 * 100 ≈ ln 1.25
  die.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * k));
}, { passive: false });

// Space is play/pause wherever the focus is (the user: "in any case"), except in a box being
// typed in, where it is a space (binary is typed in groups: %0010 1010). Its default is
// stopped on both key down and key up: a focused button or checkbox acts on key up, and a
// select opens on key down.
const typing = el => el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && el.type === 'text');
window.addEventListener('keyup', (e) => { if (e.key === ' ' && !typing(e.target)) e.preventDefault(); });
window.addEventListener('keydown', (e) => {
  if (!$('start').hidden && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); start(); return; }
  if (!$('intro').hidden) return;   // the intro scrolls with the keys
  if (e.key === ' ' && !typing(e.target)) { e.preventDefault(); setPlaying(!playing); return; }
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
  if (e.key === '0' || e.key === 'f') die.fit();
  if (e.key === 'Escape') select(null);
  // Arrows jump between clock edges.
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    setPlaying(false);
    const k = halfStepAt(flow.time) + (e.key === 'ArrowRight' ? 1 : -1);
    seek(cascade.halfSteps[Math.max(0, Math.min(cascade.halfSteps.length - 1, k))].tStart);
  }
});

// --- phones -----------------------------------------------------------------------------------

// On a phone the RAM list goes in the panel's column, under the text, and back to the bar when
// the window widens (a phone turned, a window resized). CSS can't move an element to another
// parent. The query is the phone layouts' in index.html: keep the two the same.
const PHONE = matchMedia('(orientation: portrait) and (max-width: 700px), (orientation: landscape) and (max-height: 500px)');
function placeRam() { (PHONE.matches ? $('panel') : document.querySelector('footer')).append($('ram-box')); }
PHONE.addEventListener('change', placeRam);
placeRam();

// The credits dot (shown on a phone, in place of the bar's credit line): it opens a card with
// the intro's list of credits. A tap outside the card, the ×, or Esc closes it.
$('credits').firstElementChild.append($('credit-list').cloneNode(true));
$('credits').querySelector('ul').removeAttribute('id');
$('credits-open').addEventListener('click', () => { $('credits').hidden = false; });
$('credits').addEventListener('click', (e) => {
  if (e.target === $('credits') || e.target.closest('.close')) $('credits').hidden = true;
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') $('credits').hidden = true; });

// The die measures itself when its box changes (a ResizeObserver in Die), window resizes included.
window.addEventListener('hashchange', readHash);

pkg.clockRate = `${hz} Hz`;
// A first visit has no hash: drop it while testing one (src/intro.js ALWAYS_FIRST_VISIT).
if (ALWAYS_FIRST_VISIT) history.replaceState(null, '', location.pathname + location.search);
readHash();
setHz(hz);   // also writes the rate's tooltip, for a link that names no rate
updateMagnification();   // the readout, for a link that names no view (nothing changed it yet)
if (selected === null && !selectedArea && !selectedBlock && !selectedPin) select(null);

// The start screen: the page waits, greyed out, behind one play button. A browser lets a page
// make sound only after a click, and the user wants it to start with sound (a stand-in for the
// splash page to come). The click turns the chimes on and plays.
// replay: the intro again, though it's been seen (the start screen's link, for a returning visitor).
const REVEAL_MS = 1400;   // the name opening into the picture: #start.revealing's transitions
const REVEAL_FADE_MS = 600;   // then the start screen fading off it: #start.gone
function start(replay = false) {
  const el = $('start');
  if (el.hidden || el.classList.contains('revealing')) return;
  if (el.classList.contains('gone')) return;
  const intro = !introSeen() || replay;
  // Into the intro: the name opens out into its first picture (index.html, #start .cutout), with
  // the intro already running beneath it, then the start screen fades. Straight to the chip (a
  // return): the start screen just fades (the user).
  if (intro) el.classList.add('revealing');
  setTimeout(() => el.classList.add('gone'), intro ? REVEAL_MS : 0);
  setTimeout(() => { el.hidden = true; }, (intro ? REVEAL_MS : 0) + REVEAL_FADE_MS);
  setSound(true);
  // The first time in this browser, the intro first (src/intro.js); the pad plays under it.
  if (intro) runIntro(() => setPlaying(true));
  else setPlaying(true);
}
$('start').addEventListener('click', () => start());
$('replay').hidden = !introSeen();
$('replay').addEventListener('click', (e) => { e.stopPropagation(); start(true); });
