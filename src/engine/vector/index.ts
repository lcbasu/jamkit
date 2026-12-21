// Installs the vector look (UI skin, particle shapes, perf graph).
// Loaded by main.ts only when __VECTOR_ART__ is true, so no-vector builds
// never contain this folder (checked by scripts/check-rules.mjs --bundle).

import type { Game } from '../game';
import { setSkin } from '../skin';
import { Particles } from '../particles';
import { vectorSkin } from './vector-skin';
import { drawVectorParticle } from './particle-shapes';
import { perfGraph } from './perf-graph';

export function installVectorArt(game: Game) {
  setSkin(vectorSkin);
  Particles.vector = drawVectorParticle;
  game.perf.decor = perfGraph;
}
