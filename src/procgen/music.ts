// OPTIONAL MODULE (procgen). Off by default; see jam.config.ts rules profiles.
// Procedural loop generator: renders a seamless, seeded loop (bass, arp,
// pad, drums) to an AudioBuffer. Placeholder music for prototyping, or a
// base to build on. Changing the seed, scale or bpm gives a new loop.

import { AudioManager } from '../engine/audio';
import { Rng } from '../engine/math';

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  pentatonic: [0, 2, 4, 7, 9],
  minorPentatonic: [0, 3, 5, 7, 10],
} as const;

export interface LoopOptions {
  seed?: number;
  bpm?: number;
  bars?: number; // 4/4 bars
  root?: number; // MIDI note of the tonic, e.g. 57 = A3
  scale?: keyof typeof SCALES;
  drums?: boolean;
  energy?: number; // 0..1: density of arp and drums
}

const SR = 44100;
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export function makeLoop(o: LoopOptions = {}): AudioBuffer {
  const r = new Rng(o.seed ?? 7);
  const bpm = o.bpm ?? 110;
  const bars = o.bars ?? 4;
  const scale = SCALES[o.scale ?? 'minor'];
  const root = o.root ?? 57;
  const energy = o.energy ?? 0.6;
  const beat = 60 / bpm;
  const len = Math.floor(bars * 4 * beat * SR);
  const L = new Float32Array(len);
  const R = new Float32Array(len);

  const degree = (d: number, oct = 0) => {
    const n = scale.length;
    const o2 = Math.floor(d / n);
    return root + scale[((d % n) + n) % n] + 12 * (o2 + oct);
  };

  // Chord progression: one chord root degree per bar.
  const progs = [
    [0, 5, 3, 4],
    [0, 3, 4, 3],
    [0, 4, 5, 3],
    [0, 2, 3, 4],
    [5, 3, 0, 4],
  ];
  const prog = r.pick(progs);

  const addTone = (
    start: number,
    dur: number,
    freq: number,
    vol: number,
    shape: 'tri' | 'saw' | 'sq' | 'sine',
    pan = 0,
    release = 0.05,
  ) => {
    const s0 = Math.floor(start * SR);
    const n = Math.floor((dur + release) * SR);
    const gl = vol * (1 - pan) * 0.5;
    const gr = vol * (1 + pan) * 0.5;
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.005) * (t < dur ? 1 - 0.3 * (t / dur) : 0.7 * Math.max(0, 1 - (t - dur) / release));
      ph += freq / SR;
      const p = ph % 1;
      const v =
        shape === 'tri' ? 1 - 4 * Math.abs(p - 0.5) : shape === 'saw' ? 1 - 2 * p : shape === 'sq' ? (p < 0.5 ? 0.6 : -0.6) : Math.sin(2 * Math.PI * p);
      const idx = (s0 + i) % len; // wrap so the loop is seamless
      L[idx] += v * env * gl;
      R[idx] += v * env * gr;
    }
  };

  const addNoise = (start: number, dur: number, vol: number, hp: boolean) => {
    const s0 = Math.floor(start * SR);
    const n = Math.floor(dur * SR);
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const env = Math.pow(1 - i / n, 3);
      const w = r.next() * 2 - 1;
      const v = hp ? w - prev : w;
      prev = w;
      const idx = (s0 + i) % len;
      L[idx] += v * env * vol;
      R[idx] += v * env * vol;
    }
  };

  const addKick = (start: number) => {
    const s0 = Math.floor(start * SR);
    const n = Math.floor(0.18 * SR);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const f = 50 + 110 * Math.exp(-t * 30);
      ph += f / SR;
      const v = Math.sin(2 * Math.PI * ph) * Math.exp(-t * 18) * 0.55;
      const idx = (s0 + i) % len;
      L[idx] += v;
      R[idx] += v;
    }
  };

  const arpPattern = Array.from({ length: 8 }, () => r.pick([0, 2, 4, 7, 4, 2]));
  for (let bar = 0; bar < bars; bar++) {
    const c = prog[bar % prog.length];
    const t0 = bar * 4 * beat;
    // Pad: chord tones, soft, whole bar.
    for (const d of [0, 2, 4]) addTone(t0, 4 * beat, mtof(degree(c + d)), 0.05, 'tri', d === 2 ? -0.4 : 0.4, 0.2);
    // Bass: root on beats with occasional octave hop.
    for (let b = 0; b < 4; b++) {
      const oct = r.chance(0.25) ? 0 : -1;
      addTone(t0 + b * beat, beat * 0.8, mtof(degree(c, oct - 1)), 0.18, 'saw', 0, 0.03);
    }
    // Arp: 8th or 16th notes depending on energy.
    const steps = energy > 0.5 ? 16 : 8;
    for (let s = 0; s < steps; s++) {
      if (r.chance(0.15 * (1 - energy))) continue;
      const d = c + arpPattern[s % arpPattern.length];
      addTone(t0 + (s * 4 * beat) / steps, ((4 * beat) / steps) * 0.6, mtof(degree(d, 1)), 0.06, 'sq', s % 2 ? 0.3 : -0.3, 0.03);
    }
    if (o.drums !== false) {
      for (let b = 0; b < 4; b++) {
        if (b % 2 === 0 || energy > 0.7) addKick(t0 + b * beat);
        if (b % 2 === 1) addNoise(t0 + b * beat, 0.12, 0.12, false); // snare-ish
        for (let h = 0; h < 2; h++) addNoise(t0 + b * beat + (h * beat) / 2, 0.04, 0.05 * (0.5 + energy), true);
      }
    }
  }

  // Normalise to -3 dBFS.
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const g = peak > 0 ? 0.7 / peak : 1;
  for (let i = 0; i < len; i++) {
    L[i] *= g;
    R[i] *= g;
  }
  return AudioManager.bufferFrom(L, SR, [L, R]);
}
