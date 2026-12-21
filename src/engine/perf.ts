// Performance HUD: FPS, frame time (avg / worst), update+draw cost, a
// frame-time graph with the 16.7 ms budget line, and custom counters.
// Toggle: backquote (`) or F3, the settings screen, or ?perf in the URL.

import { tokens, font } from './tokens';

/** Backdrop and frame-time graph; installed by engine/vector when vector art is allowed. */
export interface PerfDecor {
  backdrop(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void;
  graph(ctx: CanvasRenderingContext2D, frames: Float32Array, idx: number, x: number, y: number, w: number, h: number): void;
}

export class PerfHud {
  visible = false;
  /** Without decor (no-vector builds) the HUD is text with a shadow. */
  decor: PerfDecor | null = null;
  private frames = new Float32Array(120);
  private idx = 0;
  private work = 0;
  private fps = 0;
  private acc = 0;
  private count = 0;
  private counters = new Map<string, () => string | number>();

  /** Show your own numbers: perf.counter('enemies', () => enemies.length) */
  counter(name: string, fn: () => string | number) {
    this.counters.set(name, fn);
  }

  frame(realDt: number, workMs: number) {
    this.frames[this.idx] = realDt * 1000;
    this.idx = (this.idx + 1) % this.frames.length;
    this.work = this.work * 0.9 + workMs * 0.1;
    this.acc += realDt;
    this.count++;
    if (this.acc >= 0.5) {
      this.fps = Math.round(this.count / this.acc);
      this.acc = 0;
      this.count = 0;
    }
  }

  get stats() {
    let sum = 0;
    let worst = 0;
    for (const f of this.frames) {
      sum += f;
      worst = Math.max(worst, f);
    }
    return { fps: this.fps, avg: sum / this.frames.length, worst, work: this.work };
  }

  draw(ctx: CanvasRenderingContext2D, x: number, y: number) {
    if (!this.visible) return;
    const s = this.stats;
    const lines = [
      `${s.fps} fps`,
      `frame ${s.avg.toFixed(1)} / max ${s.worst.toFixed(1)} ms`,
      `cpu ${s.work.toFixed(2)} ms`,
      ...[...this.counters].map(([k, fn]) => `${k} ${fn()}`),
    ];
    const w = 300;
    const gh = this.decor ? 60 : 0;
    const h = 20 + lines.length * 26 + gh + (gh ? 12 : 0);
    ctx.save();
    this.decor?.backdrop(ctx, x, y, w, h);
    ctx.font = font('mono', 20);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    if (!this.decor) {
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
      ctx.shadowOffsetY = 2;
    }
    lines.forEach((l, i) => {
      ctx.fillStyle = i === 0 ? (s.fps >= 55 ? tokens.color.good : s.fps >= 40 ? tokens.color.accent : tokens.color.bad) : '#fff';
      ctx.fillText(l, x + 12, y + 12 + i * 26);
    });
    // Frame-time graph, 0..33 ms; line marks the 60 fps budget.
    if (this.decor) this.decor.graph(ctx, this.frames, this.idx, x + 12, y + h - gh - 10, w - 24, gh);
    ctx.restore();
  }
}
