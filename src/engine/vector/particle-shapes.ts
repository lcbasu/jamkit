// Vector particle shapes (circle, square, spark). Vector art: see shapes.ts.
// Registered on Particles by engine/vector/index.ts; without it, only
// sprite particles draw.

import { TAU } from '../math';
import type { VectorParticleDraw } from '../particles';

export const drawVectorParticle: VectorParticleDraw = (ctx, shape, x, y, sz, rot, vx, vy, color) => {
  ctx.fillStyle = color;
  switch (shape) {
    case 0:
      ctx.beginPath();
      ctx.arc(x, y, sz, 0, TAU);
      ctx.fill();
      break;
    case 1: {
      // Rotated square as a path: no save/restore, no allocation.
      const c = Math.cos(rot) * sz;
      const s = Math.sin(rot) * sz;
      ctx.beginPath();
      ctx.moveTo(x + c - s, y + s + c);
      ctx.lineTo(x - c - s, y - s + c);
      ctx.lineTo(x - c + s, y - s - c);
      ctx.lineTo(x + c + s, y + s - c);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 2: {
      // Spark: a streak along the velocity vector.
      ctx.lineWidth = sz;
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - vx * 0.03, y - vy * 0.03);
      ctx.lineTo(x, y);
      ctx.stroke();
      break;
    }
  }
};
