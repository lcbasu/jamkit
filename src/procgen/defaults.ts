// Default procedural sound set (OPTIONAL MODULE). Only imported when
// __PROCGEN_AUDIO__ is true; jam builds under no-AI-audio profiles never
// contain this code (verified by scripts/check-rules.mjs).

import type { AudioManager } from '../engine/audio';
import { addSfx } from './sfxr';

export function registerDefaultSfx(audio: AudioManager) {
  const add = (name: string, preset: Parameters<typeof addSfx>[2], seed: number, opts = {}) => {
    if (!audio.has(name)) addSfx(audio, name, preset, { seed, ...opts }); // asset files win
  };
  add('ui.click', 'select', 3, { volume: 0.6 });
  add('ui.move', 'blip', 5, { volume: 0.35, cooldown: 0.05 });
  add('ui.back', 'select', 9, { volume: 0.5 });
  add('ui.success', 'powerup', 2);
  add('hit', 'hit', 4, { pitchVariance: 0.08 });
  add('pickup', 'pickup', 6, { pitchVariance: 0.05 });
  add('jump', 'jump', 1);
  add('laser', 'laser', 2, { maxVoices: 6 });
  add('explosion', 'explosion', 3, { maxVoices: 3 });
  add('fail', 'fail', 1);
}
