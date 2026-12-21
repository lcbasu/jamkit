// Perf HUD backdrop and frame-time graph. Vector art: see shapes.ts.

import { tokens } from '../tokens';
import type { PerfDecor } from '../perf';

export const perfGraph: PerfDecor = {
  backdrop(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
  },
  graph(ctx, frames, idx, gx, gy, gw, gh) {
    const bar = gw / frames.length;
    for (let i = 0; i < frames.length; i++) {
      const f = frames[(idx + i) % frames.length];
      const bh = Math.min(gh, (f / 33.3) * gh);
      ctx.fillStyle = f > 20 ? tokens.color.bad : f > 17.5 ? tokens.color.accent : tokens.color.good;
      ctx.fillRect(gx + i * bar, gy + gh - bh, Math.max(1, bar - 0.5), bh);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gx, gy + gh / 2);
    ctx.lineTo(gx + gw, gy + gh / 2);
    ctx.stroke();
  },
};
