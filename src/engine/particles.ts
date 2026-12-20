// Pooled particle system (struct-of-arrays, zero allocation per frame).
// 2,000 live particles draw in well under 2 ms on a mid-range phone.

import { TAU, rng } from './math';

export interface EmitConfig {
  x: number;
  y: number;
  count?: number;
  /** Direction in radians and spread around it. Default: full circle. */
  angle?: number;
  spread?: number;
  speed?: [number, number];
  life?: [number, number]; // seconds
  size?: [number, number]; // start radius
  sizeEnd?: number; // multiplier at end of life
  gravity?: number; // px/s^2
  drag?: number; // 0..1 velocity kept per second (0.2 = heavy drag)
  colors?: readonly string[];
  shape?: 'circle' | 'square' | 'spark';
  spin?: number; // rad/s max
  fade?: boolean;
  additive?: boolean;
}

const SHAPES = { circle: 0, square: 1, spark: 2 } as const;

export class Particles {
  readonly max: number;
  count = 0;
  private x: Float32Array;
  private y: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private size: Float32Array;
  private sizeEnd: Float32Array;
  private grav: Float32Array;
  private drag: Float32Array;
  private rot: Float32Array;
  private spin: Float32Array;
  private shape: Uint8Array;
  private flags: Uint8Array; // bit0 fade, bit1 additive
  private color: string[];

  constructor(max = 2000) {
    this.max = max;
    const f = () => new Float32Array(max);
    this.x = f();
    this.y = f();
    this.vx = f();
    this.vy = f();
    this.life = f();
    this.maxLife = f();
    this.size = f();
    this.sizeEnd = f();
    this.grav = f();
    this.drag = f();
    this.rot = f();
    this.spin = f();
    this.shape = new Uint8Array(max);
    this.flags = new Uint8Array(max);
    this.color = new Array(max).fill('#fff');
  }

  emit(c: EmitConfig) {
    const n = c.count ?? 16;
    const [s0, s1] = c.speed ?? [120, 420];
    const [l0, l1] = c.life ?? [0.4, 0.9];
    const [z0, z1] = c.size ?? [4, 10];
    const spread = c.spread ?? TAU;
    const base = c.angle ?? 0;
    const colors = c.colors ?? ['#ffffff'];
    const flags = (c.fade !== false ? 1 : 0) | (c.additive ? 2 : 0);
    for (let k = 0; k < n; k++) {
      // When full, overwrite a random live slot (cheap and visually invisible).
      const i = this.count < this.max ? this.count++ : rng.int(0, this.max - 1);
      const a = base + (rng.next() - 0.5) * spread;
      const sp = rng.range(s0, s1);
      this.x[i] = c.x;
      this.y[i] = c.y;
      this.vx[i] = Math.cos(a) * sp;
      this.vy[i] = Math.sin(a) * sp;
      this.life[i] = this.maxLife[i] = rng.range(l0, l1);
      this.size[i] = rng.range(z0, z1);
      this.sizeEnd[i] = c.sizeEnd ?? 0;
      this.grav[i] = c.gravity ?? 900;
      this.drag[i] = c.drag ?? 0.15;
      this.rot[i] = rng.next() * TAU;
      this.spin[i] = (rng.next() - 0.5) * 2 * (c.spin ?? 6);
      this.shape[i] = SHAPES[c.shape ?? 'circle'];
      this.flags[i] = flags;
      this.color[i] = colors[(rng.next() * colors.length) | 0];
    }
  }

  update(dt: number) {
    let i = 0;
    while (i < this.count) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.swapRemove(i);
        continue;
      }
      const k = Math.pow(this.drag[i], dt);
      this.vx[i] *= k;
      this.vy[i] = this.vy[i] * k + this.grav[i] * dt;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
      this.rot[i] += this.spin[i] * dt;
      i++;
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    if (!this.count) return;
    const prevAlpha = ctx.globalAlpha;
    const prevOp = ctx.globalCompositeOperation;
    for (let i = 0; i < this.count; i++) {
      const t = this.life[i] / this.maxLife[i]; // 1 -> 0
      const sz = this.size[i] * (this.sizeEnd[i] + (1 - this.sizeEnd[i]) * t);
      if (sz < 0.3) continue;
      ctx.globalAlpha = this.flags[i] & 1 ? Math.min(1, t * 1.5) : 1;
      ctx.globalCompositeOperation = this.flags[i] & 2 ? 'lighter' : 'source-over';
      ctx.fillStyle = this.color[i];
      const x = this.x[i];
      const y = this.y[i];
      switch (this.shape[i]) {
        case 0:
          ctx.beginPath();
          ctx.arc(x, y, sz, 0, TAU);
          ctx.fill();
          break;
        case 1: {
          // Rotated square as a path: no save/restore, no allocation.
          const c = Math.cos(this.rot[i]) * sz;
          const s = Math.sin(this.rot[i]) * sz;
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
          const vx = this.vx[i] * 0.03;
          const vy = this.vy[i] * 0.03;
          ctx.lineWidth = sz;
          ctx.strokeStyle = this.color[i];
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x - vx, y - vy);
          ctx.lineTo(x, y);
          ctx.stroke();
          break;
        }
      }
    }
    ctx.globalAlpha = prevAlpha;
    ctx.globalCompositeOperation = prevOp;
  }

  clear() {
    this.count = 0;
  }

  private swapRemove(i: number) {
    const j = --this.count;
    if (i === j) return;
    this.x[i] = this.x[j];
    this.y[i] = this.y[j];
    this.vx[i] = this.vx[j];
    this.vy[i] = this.vy[j];
    this.life[i] = this.life[j];
    this.maxLife[i] = this.maxLife[j];
    this.size[i] = this.size[j];
    this.sizeEnd[i] = this.sizeEnd[j];
    this.grav[i] = this.grav[j];
    this.drag[i] = this.drag[j];
    this.rot[i] = this.rot[j];
    this.spin[i] = this.spin[j];
    this.shape[i] = this.shape[j];
    this.flags[i] = this.flags[j];
    this.color[i] = this.color[j];
  }
}
