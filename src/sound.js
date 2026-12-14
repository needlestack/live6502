// The page's sound: a room with a reverb, the wind chimes in it (src/chimes.js), and a pad
// behind them (the user, 2026-12-13: "atmospheric... like you're in an open space with magic",
// never static, and keeping the chimes from sounding dissonant).
//
// The pad: four voices of pulse waves whose width slowly sweeps, through a gently drifting
// low-pass filter, mostly into the reverb. It plays the chord the clock is on, so the chimes
// always land on matching harmony, but it breathes slowly: it changes at most every HOLD
// seconds, cross-fading into each new voicing over seconds, so a fast clock doesn't make it
// flutter. Left alone (paused, reading), it still moves: it re-voices the same chord now and
// then, and once in a while a single note rises out of it and fades, somewhere in the room.
//
// Sound(ctx) runs in any AudioContext. Live, main.js calls update() a few times a second;
// offline (main.js renderSound, for tools), it's called in steps through the render's time.

import { Chimes } from './chimes.js';

// --- the room -----------------------------------------------------------------------------------

const REVERB_SECONDS = 4.5;   // the tail: an open space, not a cathedral
const REVERB_DECAY = 1.3;     // s for the tail to fall to 1/e
const WET = 0.9;              // the reverb's level in the mix

// A room: everything goes in dry, and with send(node, amount) some of it into the reverb too.
// The sum is gently compressed: an address carrying into a new page strums sixteen notes at
// once, and the compressor keeps that from clipping without turning single notes down.
class Room {
  constructor(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    const squash = ctx.createDynamicsCompressor();
    squash.threshold.value = -18; squash.ratio.value = 6; squash.attack.value = 0.003; squash.release.value = 0.25;
    this.master.connect(squash).connect(ctx.destination);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = impulse(ctx);
    const wet = ctx.createGain();
    wet.gain.value = WET;
    this.reverb.connect(wet).connect(this.master);
  }
  send(node, amount) {
    node.connect(this.master);
    const g = this.ctx.createGain();
    g.gain.value = amount;
    node.connect(g).connect(this.reverb);
  }
}

// The reverb's impulse response: noise dying away, different in each ear (that's what makes it
// wide), darkening as it goes (high frequencies die first in a real room), after a short gap
// before the first reflections.
function impulse(ctx) {
  const rate = ctx.sampleRate, n = Math.floor(REVERB_SECONDS * rate), gap = Math.floor(0.02 * rate);
  const buf = ctx.createBuffer(2, n, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let low = 0;
    for (let i = gap; i < n; i++) {
      const t = (i - gap) / rate;
      // A one-pole low-pass whose cutoff falls with time: bright at first, dark later.
      const k = 0.15 + 0.8 * Math.exp(-t / 0.6);
      low += k * ((Math.random() * 2 - 1) - low);
      d[i] = low * Math.exp(-t / REVERB_DECAY);
    }
  }
  return buf;
}

// --- the pad ------------------------------------------------------------------------------------

const PAD_OCTAVE = 1;        // the pad's root sits at A3 (220 Hz) on the i chord
const PAD_GAIN = 0.034;      // each voice (the user: a little under the chimes)
const PAD_WET = 1.0;         // the pad lives mostly in the reverb
const HOLD = 3;              // s: the shortest time between changes
const FADE_IN = 3.5;         // s: a new voicing swells in...
const FADE_OUT = 5;          // ...as the old one dies away
const IDLE_REVOICE = [9, 15];   // s: left alone, a new voicing of the same chord every so often
const CALL_EVERY = [7, 16];     // s: a single note rising out of the pad, every so often
// Voicings, as scale steps from the chord's root: 0 root, 2 third, 4 fifth, 7 the octave, 3 a
// fourth (a sus), negatives below. Only chord tones and fourths: no seconds or sevenths, which
// would rub against the chimes.
const VOICINGS = [[0, 4, 7, 9], [-3, 0, 4, 9], [0, 2, 4, 7], [-7, 0, 4, 9], [0, 4, 9, 11], [-3, 2, 4, 7]];
const CUTOFF = { base: 900, depth: 500, rate: 0.031 };   // Hz, Hz, Hz: the filter's slow drift

// The call: how it swells and fades (s), its level next to a pad voice, how much is reverb.
const CALL = { attack: 2.5, hold: 3, release: 6, gain: 0.9, wet: 0.8 };
// Each call comes back with a different character (the user): one of these, each a filter
// resonance (q: from smooth to a SID-ish edge) and two tables, pulse widths (fractions of a
// period) and filter cutoffs (multiples of the note's frequency), stepped at the tick rate...
const CHARACTERS = [
  { q: 5, widths: [0.5, 0.35, 0.2, 0.1, 0.2, 0.35, 0.45, 0.25], cutoffs: [6, 3, 2, 4, 2.5, 5, 2, 3.5] },   // wandering
  { q: 8, widths: [0.12, 0.5], cutoffs: [7, 2] },                                                         // a two-step tick
  { q: 2, widths: [0.5, 0.45, 0.4, 0.35, 0.3, 0.25, 0.2, 0.15], cutoffs: [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5] }, // a falling ramp
  { q: 11, widths: [0.25, 0.25, 0.1, 0.4], cutoffs: [3, 8, 3, 1.5] },                                     // a vowel-ish pluck
  { q: 4, widths: [0.08, 0.15, 0.3, 0.5, 0.3, 0.15], cutoffs: [2, 3, 5, 8, 5, 3] },                       // swelling and back
];
// ...at one of these multiples of the tick: as fast, twice as fast, or held still (0: the
// tables' first step, and the slow wobble instead).
const PACES = [1, 2, 0];
// Steps a second: four a clock cycle (the user), doubled until it's at least TICK_MIN (halved
// until at most TICK_MAX), so that at any clock it's a rhythm, a power of two off, in time.
const TICK_MIN = 3, TICK_MAX = 12;
export function tickRate(hz) {
  let r = 4 * hz;
  while (r < TICK_MIN) r *= 2;
  while (r > TICK_MAX) r /= 2;   // at 1 MHz, a rhythm again rather than a buzz
  return r;
}
// After the instruction (or paused), the chords keep moving at a quarter of their pace while
// playing: there, every clock edge, two a cycle; here, one every two cycles (the user), never
// faster than the pad's HOLD.
const idleChordEvery = hz => Math.max(HOLD, 2 / hz);

const between = ([a, b]) => a + Math.random() * (b - a);

class Pad {
  constructor(ctx, room, chimes) {
    this.ctx = ctx;
    this.room = room;
    this.chimes = chimes;
    // All voices through one filter, drifting, and a high-pass to take out the pulses' DC.
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = 0.8;
    this.filter.frequency.value = CUTOFF.base;
    const drift = ctx.createOscillator(), depth = ctx.createGain();
    drift.frequency.value = CUTOFF.rate;
    depth.gain.value = CUTOFF.depth;
    drift.connect(depth).connect(this.filter.frequency);
    drift.start();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 50;
    this.filter.connect(hp);
    room.send(hp, PAD_WET);
    this.voices = [];      // the sounding voicing's voices
    this.degree = null;    // its chord
    this.last = -Infinity; // when it last changed
    this.nextIdle = 0;
    this.nextCall = 0;
  }

  // Bring the pad up to `now`: follow the chord, move when idle, and now and then a call, its
  // steps at `rate` a second.
  update(now, rate) {
    if (this.degree === null) {
      // The first voicing swells in slowly from silence.
      this.revoice(this.chimes.chordAt(now), now, 6);
      this.nextCall = now + between(CALL_EVERY);
      return;
    }
    const want = this.chimes.chordAt(now), rekeyed = this.keyVersion !== this.chimes.keyVersion;
    if (now - this.last >= HOLD && (want !== this.degree || rekeyed || now >= this.nextIdle)) this.revoice(want, now, FADE_IN);
    if (now >= this.nextCall) {
      this.call(now, rate);
      this.nextCall = now + between(CALL_EVERY);
    }
  }

  revoice(degree, now, fadeIn) {
    for (const v of this.voices) v.release(now, FADE_OUT);
    // A different voicing from the last, when there's a choice.
    let pick;
    do pick = Math.floor(Math.random() * VOICINGS.length); while (pick === this.pick && VOICINGS.length > 1);
    this.pick = pick;
    this.voices = VOICINGS[pick].map((s, i) =>
      new PulseVoice(this.ctx, this.filter, this.chimes.hz(this.chimes.step(degree + s), PAD_OCTAVE), PAD_GAIN, now, fadeIn, (i / 3) * 1.2 - 0.6));
    this.degree = degree;
    this.keyVersion = this.chimes.keyVersion;
    this.last = now;
    this.nextIdle = now + between(IDLE_REVOICE);
  }

  // A single note from the chord, an octave or two up, somewhere in the room: swells, then
  // fades. Its pulse width and its own resonant filter step through short tables in time with
  // the clock (GoatTracker's pulse and filter tables, the user's idea), for some life in the
  // slow music, each time with a character and a pace picked afresh. `rate`: ticks a second.
  call(now, rate) {
    const pick = list => list[Math.floor(Math.random() * list.length)];
    const c = pick(CHARACTERS), pace = pick(PACES);
    const tones = [0, 2, 4];
    // Up one or two octaves, or in the middle with the pad itself (the user: sometimes mid-range).
    const s = this.degree + tones[Math.floor(Math.random() * tones.length)] + 7 * Math.floor(Math.random() * 3);
    const freq = this.chimes.hz(this.chimes.step(s), PAD_OCTAVE), length = CALL.attack + CALL.hold + CALL.release;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = c.q;
    const out = this.ctx.createGain();
    filter.connect(out);
    this.room.send(out, CALL.wet);
    const v = new PulseVoice(this.ctx, filter, freq, PAD_GAIN * CALL.gain, now, CALL.attack, Math.random() * 1.6 - 0.8, pace === 0);
    if (pace === 0) { filter.frequency.value = freq * c.cutoffs[0]; }
    // The tables, one step each tick, round and round; a quick glide into each value, so the
    // steps are heard as steps but don't click.
    else for (let k = 0, t = now; t < now + length; k++, t += 1 / (rate * pace)) {
      v.width(c.widths[k % c.widths.length], t);
      filter.frequency.setTargetAtTime(freq * c.cutoffs[k % c.cutoffs.length], t, 0.012);
    }
    v.release(now + CALL.attack + CALL.hold, CALL.release);
  }
}

// One pad voice: two pulse waves a few cents apart (the slow beating between them is the
// shimmer), each made the analogue way, as a sawtooth minus a delayed copy of itself. The
// delay sets the pulse's width; a slow wobble on it sweeps the width, and with it the tone.
class PulseVoice {
  // sweep: the slow wobble on the width; without it, the width is set step by step (width()).
  constructor(ctx, out, freq, gain, now, fadeIn, pan, sweep = true) {
    this.env = ctx.createGain();
    this.env.gain.setValueAtTime(0, now);
    this.env.gain.setTargetAtTime(gain, now, fadeIn / 3);
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    this.env.connect(panner).connect(out);
    this.nodes = [];
    this.delays = [];
    const period = this.period = 1 / freq;
    const wobble = ctx.createOscillator();
    wobble.frequency.value = 0.07 + Math.random() * 0.12;   // each voice at its own pace
    const width = ctx.createGain();
    width.gain.value = sweep ? 0.17 * period : 0;          // the width swings 0.15 to 0.49 of a period
    wobble.connect(width);
    for (const cents of [-6, 6]) {
      const saw = ctx.createOscillator();
      saw.type = 'sawtooth';
      saw.frequency.value = freq;
      saw.detune.value = cents;
      const delay = ctx.createDelay(0.05);
      delay.delayTime.value = 0.32 * period;
      width.connect(delay.delayTime);
      this.delays.push(delay);
      const minus = ctx.createGain();
      minus.gain.value = -1;
      const half = ctx.createGain();
      half.gain.value = 0.5;
      saw.connect(half);
      saw.connect(delay).connect(minus).connect(half);
      half.connect(this.env);
      this.nodes.push(saw);
    }
    this.nodes.push(wobble);
    for (const n of this.nodes) n.start(now);
  }
  // Set the pulse width (a fraction of a period) at `at`, with a glide too quick to hear as one.
  width(w, at) { for (const d of this.delays) d.delayTime.setTargetAtTime(w * this.period, at, 0.008); }
  release(at, fadeOut) {
    this.env.gain.cancelScheduledValues(at);
    this.env.gain.setTargetAtTime(0, at, fadeOut / 4);
    for (const n of this.nodes) n.stop(at + fadeOut + 0.5);
  }
}

// --- all of it ----------------------------------------------------------------------------------

export class Sound {
  constructor(ctx) {
    this.ctx = ctx;
    this.room = new Room(ctx);
    this.chimes = new Chimes(ctx, this.room);
    this.pad = new Pad(ctx, this.room, this.chimes);
  }
  // `hz`: the clock rate; `playing`: whether the instruction is playing (its clock moves the
  // chords then; otherwise they move by themselves, slowly).
  update(now, hz, playing) {
    if (playing) this.nextChord = now + idleChordEvery(hz);
    else if (now >= (this.nextChord ??= now + idleChordEvery(hz))) {
      this.chimes.advance(now);
      this.nextChord = now + idleChordEvery(hz);
    }
    this.pad.update(now, tickRate(hz));
  }
}
