// Pooled particle system (struct-of-arrays, zero allocation per frame).
// 2,000 live particles draw in well under 2 ms on a mid-range phone.
//
// Sprite particles (shape 'sprite' + images) draw human-made images and work in
// every build. Vector shapes (circle, square, spark) draw only when
// engine/vector is installed, i.e. when the rules profile allows vector art.

import { TAU, rng } from './math';

/** Draws one vector particle. shape: 0 circle, 1 square, 2 spark. */
export type VectorParticleDraw = (
  ctx: CanvasRenderingContext2D,
  shape: number,
  x: number,
  y: number,
  size: number,
  rot: number,
  vx: number,
  vy: number,
  color: string,
) => void;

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
  /** 'sprite' draws one of `images` (size = half the drawn width). Default 'sprite' when images are given. */
  shape?: 'circle' | 'square' | 'spark' | 'sprite';
  images?: readonly HTMLImageElement[];
  spin?: number; // rad/s max
  fade?: boolean;
  additive?: boolean;
}

const SHAPES = { circle: 0, square: 1, spark: 2, sprite: 3 } as const;

export class Particles {
  /** Set by engine/vector when vector art is allowed. */
  static vector: VectorParticleDraw | null = null;
  private static warned = false;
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
  private image: (HTMLImageElement | null)[];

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
    this.image = new Array(max).fill(null);
  }

  emit(c: EmitConfig) {
    const n = c.count ?? 16;
    const [s0, s1] = c.speed ?? [120, 420];
    const [l0, l1] = c.life ?? [0.4, 0.9];
    const [z0, z1] = c.size ?? [4, 10];
    const spread = c.spread ?? TAU;
    const base = c.angle ?? 0;
    const colors = c.colors ?? ['#ffffff'];
    const images = c.images ?? [];
    const shape = SHAPES[c.shape ?? (images.length ? 'sprite' : 'circle')];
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
      this.shape[i] = shape;
      this.flags[i] = flags;
      this.color[i] = colors[(rng.next() * colors.length) | 0];
      this.image[i] = images.length ? images[(rng.next() * images.length) | 0] : null;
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
    const base = ctx.getTransform();
    for (let i = 0; i < this.count; i++) {
      const t = this.life[i] / this.maxLife[i]; // 1 -> 0
      const sz = this.size[i] * (this.sizeEnd[i] + (1 - this.sizeEnd[i]) * t);
      if (sz < 0.3) continue;
      ctx.globalAlpha = this.flags[i] & 1 ? Math.min(1, t * 1.5) : 1;
      ctx.globalCompositeOperation = this.flags[i] & 2 ? 'lighter' : 'source-over';
      const x = this.x[i];
      const y = this.y[i];
      const img = this.image[i];
      if (this.shape[i] === 3) {
        if (!img) continue;
        const w = sz * 2;
        const h = (w * img.naturalHeight) / Math.max(1, img.naturalWidth);
        const r = this.rot[i];
        if (r) {
          const c = Math.cos(r);
          const s = Math.sin(r);
          ctx.setTransform(base.a * c + base.c * s, base.b * c + base.d * s, base.c * c - base.a * s, base.d * c - base.b * s, base.a * x + base.c * y + base.e, base.b * x + base.d * y + base.f);
          ctx.drawImage(img, -w / 2, -h / 2, w, h);
          ctx.setTransform(base);
        } else ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
      } else if (Particles.vector) {
        Particles.vector(ctx, this.shape[i], x, y, sz, this.rot[i], this.vx[i], this.vy[i], this.color[i]);
      } else if (!Particles.warned) {
        Particles.warned = true;
        console.warn('[jamkit] vector particles are off in this build (rules profile); use shape "sprite" with images.');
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
    this.image[i] = this.image[j];
  }
}
