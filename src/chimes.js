// Wind chimes: the instruction played as music (the user, 2026-12-13). Gentle triangle waves,
// struck and left to ring out. What plays when comes from main.js (buildScore); here, how
// each voice sounds.
//
// - The clock (φ0, pin 37): each edge, rising and falling, strikes a low bass note, the root of
//   the next chord in a repeating progression, with a long decay.
// - The address lines (A0-A15): once a cycle, the whole address strummed, its 1 bits from bit 0
//   up, on the notes of the current chord. They follow the chord, so the same address sounds
//   different as the progression moves on.
// - The data lines (D0-D7): once a cycle, the byte strummed on the scale itself, higher up,
//   fixed: D0 the root, D7 the octave.
// - The registers A, X and Y: when one takes a new value, it's strummed on the scale an octave
//   above the data lines (the user's idea).
//
// Each instruction has its own key (the user: changing the instruction should sound different):
// its group (loads, arithmetic, branches...) picks the mode, the instruction within the group
// picks the chord progression, and its addressing mode picks the key note. LDA $10FF,X, the
// first one heard, is in A phrygian with the progression the user first described. See keyOf.
// The knobs, one line each, are below: the modes, the keys, the progressions, the strum, and
// each voice's octave, loudness and ring.
//
// Chimes(ctx, room) plays into a Room (src/sound.js): dry, and some into its reverb. Each note
// is a triangle with a faint, quicker-dying partial a little under three octaves up (2.76×,
// where a real chime's second mode sits), and is placed across the stereo field by its bit.
// It keeps a log of its chord changes for the pad to follow (chordAt).

import { INSTRUCTIONS } from './instructions.js';

// The modes, as semitones above the key note.
const MODES = {
  ionian: [0, 2, 4, 5, 7, 9, 11],       // major
  dorian: [0, 2, 3, 5, 7, 9, 10],       // minor with a bright sixth
  phrygian: [0, 1, 3, 5, 7, 8, 10],     // minor with a flat second: dark, Spanish
  lydian: [0, 2, 4, 6, 7, 9, 11],       // major with a raised fourth: floating, "magic"
  mixolydian: [0, 2, 4, 5, 7, 9, 10],   // major with a flat seventh: open, folk
  aeolian: [0, 2, 3, 5, 7, 8, 10],      // natural minor
};
// Each group of instructions, its mode.
const GROUP_MODE = {
  'Loads & stores': 'phrygian', Transfers: 'dorian', Arithmetic: 'lydian', Logic: 'mixolydian',
  'Shifts & rotates': 'aeolian', Increments: 'ionian', Compares: 'dorian', Branches: 'aeolian',
  'Jumps & calls': 'lydian', Stack: 'mixolydian', Flags: 'ionian', Other: 'phrygian',
};
// Each addressing mode, its key note: semitones from A2 (110 Hz), the bass's note on the key's
// first chord. Kept within a few semitones of A so the bass stays deep but clear.
const MODE_KEY = { absx: 0, imp: 0, acc: 3, imm: 3, zp: -4, zpx: 5, zpy: 5, abs: -2, absy: 2,
  indx: 1, indy: -1, ind: 5, rel: -2 };
const A2 = 110;
// The chords the clock walks through, as scale degrees (1 = the key's own chord). The first is
// the user's "root, then 2nd, 4th, 1st, 5th", taken round to come home (in phrygian: i, ♭II, iv,
// i, v°, iv, ♭II, i). The others: familiar shapes that work in any of the modes.
const PROGRESSIONS = [
  [1, 2, 4, 1, 5, 4, 2, 1],
  [1, 6, 4, 5, 1, 6, 4, 5],
  [1, 4, 1, 5, 6, 4, 5, 1],
  [1, 7, 6, 7, 1, 7, 6, 5],
  [1, 5, 6, 3, 4, 1, 4, 5],
  [1, 4, 2, 5, 1, 4, 6, 5],
  [1, 6, 3, 7, 1, 6, 2, 5],
  [1, 3, 4, 1, 6, 4, 5, 1],
];
// The instruction's progression: its place among its group's mnemonics (LDA 0, LDX 1...), plus
// three for each group before it, so the groups' first instructions don't all share one. LDA,
// first of the first group, keeps the user's.
const PLACE = new Map(), groups = [...new Set(INSTRUCTIONS.map(i => i.group))];
for (const ins of INSTRUCTIONS) {
  const group = [...new Set(INSTRUCTIONS.filter(i => i.group === ins.group).map(i => i.mn))];
  PLACE.set(ins.mn, group.indexOf(ins.mn) + 3 * groups.indexOf(ins.group));
}
// An instruction's key: { scale, root (Hz), progression }.
export function keyOf(ins) {
  return { scale: MODES[GROUP_MODE[ins.group]] ?? MODES.phrygian, root: A2 * 2 ** ((MODE_KEY[ins.mode] ?? 0) / 12),
    progression: PROGRESSIONS[(PLACE.get(ins.mn) ?? 0) % PROGRESSIONS.length],
    name: `${GROUP_MODE[ins.group]} on ${['A', 'B♭', 'B', 'C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯'][((MODE_KEY[ins.mode] ?? 0) % 12 + 12) % 12]}` };
}

// Each voice: octave above the key note, peak loudness, and seconds to ring down to silence.
// wet: how much goes to the reverb. width: how far across the stereo field its bits spread.
// The bass (the user: deep and strong): see bass() below. gain is the pulse's; sub, the sine's.
const BASS = { octave: 0, gain: 0.19, sub: 0.14, ring: 5.0, wet: 0.25, width: 0 };   // (the user: a little under the chimes)
const ADDRESS = { octave: 2, gain: 0.07, ring: 1.6, wet: 0.45, width: 0.8 };   // low byte A0-A7; high byte an octave down
// The bass's sweep: pulse width from thin to square, and a low-pass from bright to dark
// (multiples of the note), over SWEEP of the ring.
const BASS_SWEEP = { width: [0.06, 0.5], cutoff: [14, 1.6], q: 2.5, sweep: 0.5 };
// The shimmer as signals reach each area of the die: tiny sine blips on the chord's tones,
// high up, rising left to right across the die, placed where the area is.
const BLIP = { octave: 3, gain: 0.013, ring: 0.18, wet: 0.7 };   // gain: many sound at once now (every wave, every area)
const BIT_GAIN = 0.022;   // a flipping bit's blip: a touch above an area's, there are fewer
const DATA = { octave: 3, gain: 0.06, ring: 1.1, wet: 0.5, width: 0.6 };
const REGISTER = { octave: 4, gain: 0.035, ring: 1.0, wet: 0.6, width: 0.5 };
const PARTIAL = { ratio: 2.76, gain: 0.12, ring: 0.3 };   // the shimmer: its share of the note and of the ring
const STRUM = 0.035;                          // s between one bit's note and the next, low to high
const ATTACK = 0.004;                         // s: soft enough not to click, quick enough to chime


export class Chimes {
  constructor(ctx, room) {
    this.ctx = ctx;
    this.room = room;
    this.changes = [];   // [{ when, degree }]: the chord log, oldest first
    this.key = keyOf(INSTRUCTIONS.find(i => i.op === 0xbd));
    this.keyVersion = 0;   // counts key changes, for the pad to notice
    this.reset();
  }

  // A new key (a new instruction): from now on, every note is in it. The chords start over.
  setKey(key) {
    if (key.name === this.key.name && key.progression === this.key.progression) return;
    this.key = key;
    this.keyVersion++;
    this.reset();
  }

  // The semitone of scale step n (0-based, may run past the octave) above the key note, and a
  // pitch in Hz, `octave` octaves above the key note.
  step(n) { return this.key.scale[((n % 7) + 7) % 7] + 12 * Math.floor(n / 7); }
  hz(semis, octave) { return this.key.root * 2 ** (octave + semis / 12); }

  // Back to the first chord: each run starts on the root.
  reset() { this.chord = -1; }

  // The current chord's degree (0-based scale step of its root).
  degree() { const p = this.key.progression; return p[Math.max(0, this.chord) % p.length] - 1; }

  // The chords moving by themselves, with no note: the clock isn't running (src/sound.js; the
  // user: the clock's note belongs to the running clock only).
  advance(when) {
    this.chord++;
    this.changes.push({ when, degree: this.degree() });
  }

  // The chord sounding at `when`: the last change at or before it (the root's before any).
  chordAt(when) {
    let d = 0;
    for (const c of this.changes) { if (c.when > when) break; d = c.degree; }
    return d;
  }

  // One entry of the score ({ voice, value }) at `when` (seconds on the context's clock).
  play(e, when) {
    if (e.voice === 'clock') {
      this.chord++;
      this.changes.push({ when, degree: this.degree() });
      // Live, the log only grows: keep the last minute's (offline, all of it is needed).
      if (this.changes.length > 400) this.changes.splice(0, 200);
      return this.bass(this.hz(this.step(this.degree()), BASS.octave), BASS, when);
    }
    if (e.voice === 'area' || e.voice === 'bit') {
      // Area k: the chord's k-th tone going up (root, third, fifth, root an octave up...). A
      // bit climbs the scale from there, bit 0 on the area's own tone: a value changing runs up.
      const k = e.value, bit = e.bit ?? 0;
      const semis = this.step(this.chordAt(when) + 2 * (k % 3) + bit) + 12 * Math.floor(k / 3);
      return this.blip(this.hz(semis, BLIP.octave), when, e.pan, e.voice === 'bit' ? BIT_GAIN : BLIP.gain);
    }
    // A strum: each 1 bit's note, lowest bit first, spread left to right by bit.
    let n = 0;
    const bits = e.voice === 'address' ? 16 : 8;
    for (let bit = 0; bit < bits; bit++) {
      if (!(e.value >> bit & 1)) continue;
      const [freq, voice] = this.pitch(e.voice, bit);
      this.note(freq, voice, when + STRUM * n++, voice.width * (2 * (bit % 8) / 7 - 1));
    }
  }

  // Bit `bit` of a voice: its note and how it sounds.
  pitch(voice, bit) {
    if (voice === 'address') {
      // Bit k of a byte: the chord's tones going up, root, third, fifth, root an octave up...
      // The high byte an octave below the low.
      const k = bit % 8;
      const semis = this.step(this.degree() + 2 * (k % 3)) + 12 * Math.floor(k / 3);
      return [this.hz(semis, ADDRESS.octave - (bit >= 8 ? 1 : 0)), ADDRESS];
    }
    if (voice === 'data') return [this.hz(this.step(bit), DATA.octave), DATA];
    return [this.hz(this.step(bit), REGISTER.octave), REGISTER];   // A, X, Y
  }

  // The clock's note: a pulse wave (a sawtooth minus a delayed copy: the delay is the width)
  // that starts thin and bright and settles square and dark as it decays, through a resonant
  // low-pass, with a sine an octave below for weight.
  bass(freq, voice, when) {
    const { ctx } = this, ring = voice.ring, end = when + ATTACK + ring;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, when);
    out.gain.linearRampToValueAtTime(1, when + ATTACK);
    out.gain.exponentialRampToValueAtTime(0.0001, end);
    this.room.send(out, voice.wet);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = BASS_SWEEP.q;
    filter.frequency.setValueAtTime(freq * BASS_SWEEP.cutoff[0], when);
    filter.frequency.exponentialRampToValueAtTime(freq * BASS_SWEEP.cutoff[1], when + ring * BASS_SWEEP.sweep);
    // A thin pulse is lopsided (mostly low): a high-pass takes out the offset it carries.
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 30;
    filter.connect(hp).connect(out);
    const saw = ctx.createOscillator(), delay = ctx.createDelay(0.1), minus = ctx.createGain(), level = ctx.createGain();
    saw.type = 'sawtooth';
    saw.frequency.value = freq;
    delay.delayTime.setValueAtTime(BASS_SWEEP.width[0] / freq, when);
    delay.delayTime.linearRampToValueAtTime(BASS_SWEEP.width[1] / freq, when + ring * BASS_SWEEP.sweep);
    minus.gain.value = -1;
    level.gain.value = voice.gain;
    saw.connect(level);
    saw.connect(delay).connect(minus).connect(level);
    level.connect(filter);
    const sub = ctx.createOscillator(), subLevel = ctx.createGain();
    sub.frequency.value = freq / 2;
    subLevel.gain.value = voice.sub;
    sub.connect(subLevel).connect(out);
    for (const o of [saw, sub]) { o.start(when); o.stop(end + 0.05); }
  }

  // A blip: a sine, on and gone, mostly in the reverb, where it becomes shimmer.
  blip(freq, when, pan, gain = BLIP.gain) {
    const { ctx } = this;
    const osc = ctx.createOscillator(), env = ctx.createGain(), out = ctx.createStereoPanner();
    out.pan.value = pan;
    this.room.send(out, BLIP.wet);
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0, when);
    env.gain.linearRampToValueAtTime(gain, when + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, when + BLIP.ring);
    osc.connect(env).connect(out);
    osc.start(when);
    osc.stop(when + BLIP.ring + 0.05);
  }

  note(freq, voice, when, pan) {
    const { ctx } = this;
    const out = ctx.createStereoPanner();
    out.pan.value = pan;
    this.room.send(out, voice.wet);
    for (const [f, gain, ring, type] of [[freq, voice.gain, voice.ring, 'triangle'],
      [freq * PARTIAL.ratio, voice.gain * PARTIAL.gain, voice.ring * PARTIAL.ring, 'sine']]) {
      if (f > 12000) continue;
      const osc = ctx.createOscillator(), env = ctx.createGain();
      osc.type = type;
      osc.frequency.value = f;
      env.gain.setValueAtTime(0, when);
      env.gain.linearRampToValueAtTime(gain, when + ATTACK);
      // Exponential, like a struck bar: falls by the same fraction every moment.
      env.gain.exponentialRampToValueAtTime(0.0001, when + ATTACK + ring);
      osc.connect(env).connect(out);
      osc.start(when);
      osc.stop(when + ATTACK + ring + 0.05);
    }
  }
}
