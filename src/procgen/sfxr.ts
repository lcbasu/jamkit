// OPTIONAL MODULE (procgen). Off by default; see jam.config.ts rules profiles.
// Some jams (e.g. Micro Jam) ban AI-written code that procedurally makes
// audio or visual assets. This file was written with AI assistance, so the
// build refuses it under those profiles.
//
// Tiny procedural sound-effect synth in the spirit of sfxr / jsfxr
// (DrPetter's sfxr, 2007). Original implementation; same idea: one
// oscillator + envelope + pitch slide + vibrato + arpeggio + filters,
// randomised from presets. Output is mono Float32 PCM, so every sound in
// a jam game can be original and zero bytes on disk.

import { Rng } from '../engine/math';
import { AudioManager, type SoundOptions } from '../engine/audio';

export type Wave = 'square' | 'saw' | 'sine' | 'triangle' | 'noise';

export interface SfxParams {
  wave: Wave;
  /** Envelope, seconds. Punch adds a decaying boost during sustain (0..1). */
  attack: number;
  sustain: number;
  punch: number;
  decay: number;
  /** Start frequency in Hz, slide in octaves/sec, deltaSlide in octaves/sec^2. */
  freq: number;
  slide: number;
  deltaSlide: number;
  /** Sound ends early if the slide drops below this frequency. */
  minFreq: number;
  vibratoDepth: number; // fraction of freq (0..0.5)
  vibratoSpeed: number; // Hz
  /** After arpTime seconds, multiply frequency by arpMul (0 = off). */
  arpMul: number;
  arpTime: number;
  /** Square duty cycle 0..0.5 and sweep per second. */
  duty: number;
  dutySweep: number;
  /** Restart the pitch envelope every N seconds (0 = off). Good for "coin" trills. */
  repeat: number;
  /** One-pole filters, cutoffs in Hz (lpf 0 = off, hpf 0 = off). */
  lpf: number;
  hpf: number;
  volume: number;
}

export const DEFAULT_SFX: SfxParams = {
  wave: 'square',
  attack: 0,
  sustain: 0.08,
  punch: 0,
  decay: 0.15,
  freq: 440,
  slide: 0,
  deltaSlide: 0,
  minFreq: 20,
  vibratoDepth: 0,
  vibratoSpeed: 0,
  arpMul: 0,
  arpTime: 0,
  duty: 0.5,
  dutySweep: 0,
  repeat: 0,
  lpf: 0,
  hpf: 0,
  volume: 0.5,
};

export type SfxPreset = 'pickup' | 'laser' | 'explosion' | 'powerup' | 'hit' | 'jump' | 'blip' | 'select' | 'fail';

/** Generate parameters for a preset. Same seed -> same sound. */
export function preset(kind: SfxPreset, seed = 1): SfxParams {
  const r = new Rng(seed * 9973 + kind.length * 31);
  const p: SfxParams = { ...DEFAULT_SFX };
  switch (kind) {
    case 'pickup':
      p.wave = r.pick(['square', 'sine', 'triangle'] as const);
      p.freq = r.range(700, 1300);
      p.sustain = r.range(0.03, 0.08);
      p.punch = r.range(0.3, 0.6);
      p.decay = r.range(0.12, 0.25);
      p.arpMul = r.chance(0.7) ? r.pick([1.25, 1.333, 1.5, 2]) : 0;
      p.arpTime = r.range(0.04, 0.08);
      p.duty = r.range(0.2, 0.5);
      break;
    case 'laser':
      p.wave = r.pick(['square', 'saw', 'sine'] as const);
      p.freq = r.range(900, 2000);
      p.slide = -r.range(6, 14);
      p.sustain = r.range(0.04, 0.1);
      p.decay = r.range(0.06, 0.18);
      p.duty = r.range(0.1, 0.4);
      p.dutySweep = r.range(0, 1.5);
      p.minFreq = 80;
      p.hpf = r.chance(0.3) ? r.range(200, 600) : 0;
      break;
    case 'explosion':
      p.wave = 'noise';
      p.freq = r.range(60, 220);
      p.slide = -r.range(0, 1.5);
      p.attack = 0;
      p.sustain = r.range(0.05, 0.2);
      p.punch = r.range(0.3, 0.8);
      p.decay = r.range(0.3, 0.7);
      p.vibratoDepth = r.chance(0.5) ? r.range(0.05, 0.3) : 0;
      p.vibratoSpeed = r.range(4, 14);
      p.lpf = r.range(1200, 5000);
      p.volume = 0.6;
      break;
    case 'powerup':
      p.wave = r.pick(['square', 'saw', 'triangle'] as const);
      p.freq = r.range(250, 500);
      p.slide = r.range(1.5, 4);
      p.sustain = r.range(0.15, 0.3);
      p.decay = r.range(0.15, 0.3);
      p.repeat = r.chance(0.5) ? r.range(0.06, 0.12) : 0;
      p.vibratoDepth = r.chance(0.5) ? r.range(0.02, 0.08) : 0;
      p.vibratoSpeed = r.range(8, 16);
      p.duty = r.range(0.2, 0.5);
      break;
    case 'hit':
      p.wave = r.pick(['square', 'saw', 'noise'] as const);
      p.freq = r.range(150, 500);
      p.slide = -r.range(3, 8);
      p.sustain = r.range(0.01, 0.04);
      p.punch = r.range(0.2, 0.6);
      p.decay = r.range(0.06, 0.16);
      p.hpf = r.chance(0.5) ? r.range(80, 300) : 0;
      p.lpf = p.wave === 'noise' ? 3000 : 0;
      break;
    case 'jump':
      p.wave = r.pick(['square', 'sine'] as const);
      p.freq = r.range(220, 450);
      p.slide = r.range(2, 5);
      p.sustain = r.range(0.04, 0.1);
      p.decay = r.range(0.08, 0.18);
      p.duty = r.range(0.25, 0.5);
      p.hpf = r.chance(0.4) ? r.range(100, 300) : 0;
      break;
    case 'blip':
    case 'select':
      p.wave = r.pick(['square', 'sine', 'triangle'] as const);
      p.freq = kind === 'select' ? r.range(500, 900) : r.range(900, 1600);
      p.sustain = r.range(0.015, 0.04);
      p.decay = r.range(0.02, 0.06);
      p.duty = 0.5;
      p.volume = 0.35;
      p.hpf = 120;
      break;
    case 'fail':
      p.wave = r.pick(['square', 'saw'] as const);
      p.freq = r.range(300, 420);
      p.slide = -r.range(0.8, 1.6);
      p.sustain = r.range(0.2, 0.35);
      p.decay = r.range(0.2, 0.35);
      p.vibratoDepth = r.range(0.03, 0.08);
      p.vibratoSpeed = r.range(6, 10);
      p.duty = 0.35;
      p.lpf = 2400;
      break;
  }
  return p;
}

/** Slightly randomise any params (for variety on repeated sounds). */
export function mutate(p: SfxParams, amount = 0.1, seed?: number): SfxParams {
  const r = new Rng(seed);
  const m = (v: number) => v * (1 + (r.next() * 2 - 1) * amount);
  return { ...p, freq: m(p.freq), sustain: m(p.sustain), decay: m(p.decay), slide: m(p.slide), duty: m(p.duty) };
}

/** Render params to mono PCM. */
export function synth(input: Partial<SfxParams>, sampleRate = 44100): Float32Array {
  const p = { ...DEFAULT_SFX, ...input };
  const total = Math.max(1, Math.floor((p.attack + p.sustain + p.decay) * sampleRate));
  const out = new Float32Array(total);
  const dt = 1 / sampleRate;
  const r = new Rng(0x5f3759df);
  const noiseBuf = new Float32Array(32);
  for (let i = 0; i < 32; i++) noiseBuf[i] = r.next() * 2 - 1;

  let freq = p.freq;
  let slide = p.slide;
  let duty = p.duty;
  let phase = 0;
  let arpDone = false;
  let repeatT = 0;
  let lp = 0;
  let hp = 0;
  let prev = 0;
  const lpA = p.lpf > 0 ? 1 - Math.exp((-2 * Math.PI * p.lpf) / sampleRate) : 1;
  const hpA = p.hpf > 0 ? 1 / (1 + 2 * Math.PI * p.hpf * dt) : 1;

  for (let i = 0; i < total; i++) {
    const t = i * dt;

    if (p.repeat > 0) {
      repeatT += dt;
      if (repeatT >= p.repeat) {
        repeatT = 0;
        freq = p.freq;
        slide = p.slide;
        arpDone = false;
      }
    }
    if (!arpDone && p.arpMul > 0 && (p.repeat > 0 ? repeatT : t) >= p.arpTime) {
      freq *= p.arpMul;
      arpDone = true;
    }
    slide += p.deltaSlide * dt;
    freq *= Math.pow(2, slide * dt);
    if (freq < p.minFreq) break;
    duty = Math.min(0.5, Math.max(0.02, duty + p.dutySweep * dt));

    const vib = p.vibratoDepth > 0 ? 1 + p.vibratoDepth * Math.sin(2 * Math.PI * p.vibratoSpeed * t) : 1;
    const prevPhase = phase;
    phase = (phase + freq * vib * dt) % 1;

    let s: number;
    switch (p.wave) {
      case 'square':
        s = phase < duty ? 0.5 : -0.5;
        break;
      case 'saw':
        s = 1 - 2 * phase;
        break;
      case 'sine':
        s = Math.sin(2 * Math.PI * phase);
        break;
      case 'triangle':
        s = 1 - 4 * Math.abs(phase - 0.5);
        break;
      case 'noise':
      default:
        // Re-roll one of 32 noise cells each wrap; pitch shapes the noise colour.
        if (phase < prevPhase) for (let k = 0; k < 32; k++) noiseBuf[k] = r.next() * 2 - 1;
        s = noiseBuf[(phase * 32) | 0];
        break;
    }

    // Envelope
    let env: number;
    if (t < p.attack) env = t / p.attack;
    else if (t < p.attack + p.sustain) env = 1 + p.punch * (1 - (t - p.attack) / p.sustain);
    else env = Math.max(0, 1 - (t - p.attack - p.sustain) / p.decay);

    // Filters
    lp += lpA * (s - lp);
    const x = p.lpf > 0 ? lp : s;
    hp = p.hpf > 0 ? hpA * (hp + x - prev) : x;
    prev = x;

    out[i] = Math.max(-1, Math.min(1, hp * env * p.volume));
  }
  // 3 ms fade-out to avoid a click if the slide cut the sound short.
  const fade = Math.min(total, Math.floor(0.003 * sampleRate));
  let end = total;
  while (end > 0 && out[end - 1] === 0) end--;
  for (let i = 0; i < fade && end - 1 - i >= 0; i++) out[end - 1 - i] *= i / fade;
  return out;
}

/** Register a procedural sound on the AudioManager from params or a preset. */
export function addSfx(
  audio: AudioManager,
  name: string,
  params: Partial<SfxParams> | SfxPreset,
  opts: SoundOptions & { seed?: number } = {},
) {
  const p = typeof params === 'string' ? preset(params, opts.seed ?? 1) : params;
  audio.addBuffer(name, AudioManager.bufferFrom(synth(p, 44100)), opts);
}
