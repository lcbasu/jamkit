// Performance HUD: FPS, frame time (avg / worst), update+draw cost, a
// frame-time graph with the 16.7 ms budget line, and custom counters.
// Toggle: backquote (`) or F3, the settings screen, or ?perf in the URL.

import { tokens, font } from './tokens';

export class PerfHud {
  visible = false;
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
    const gh = 60;
    const h = 20 + lines.length * 26 + gh + 12;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.font = font('mono', 20);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    lines.forEach((l, i) => {
      ctx.fillStyle = i === 0 ? (s.fps >= 55 ? tokens.color.good : s.fps >= 40 ? tokens.color.accent : tokens.color.bad) : '#fff';
      ctx.fillText(l, x + 12, y + 12 + i * 26);
    });
    // Frame-time graph, 0..33 ms; line marks the 60 fps budget.
    const gy = y + h - gh - 10;
    const gx = x + 12;
    const gw = w - 24;
    const bar = gw / this.frames.length;
    for (let i = 0; i < this.frames.length; i++) {
      const f = this.frames[(this.idx + i) % this.frames.length];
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
    ctx.restore();
  }
}
