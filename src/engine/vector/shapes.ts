// Canvas path helpers. Vector art: only bundled when the rules profile allows it
// (scripts/check-rules.mjs fails a no-vector build that contains src/engine/vector/**).

import { tokens } from '../tokens';

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rr);
}

export interface PanelStyle {
  fill?: string;
  stroke?: string;
  radius?: number;
  shadow?: boolean;
}

export function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, s: PanelStyle = {}) {
  ctx.save();
  if (s.shadow !== false) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, x, y + 8, w, h, s.radius ?? tokens.radius.lg);
    ctx.fill();
  }
  ctx.fillStyle = s.fill ?? tokens.color.surface;
  roundRect(ctx, x, y, w, h, s.radius ?? tokens.radius.lg);
  ctx.fill();
  if (s.stroke !== '') {
    ctx.strokeStyle = s.stroke ?? tokens.color.line;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}
