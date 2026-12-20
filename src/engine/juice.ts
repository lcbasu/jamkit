// Game-feel primitives: trauma-based screen shake, hit-stop, springs for
// squash & stretch, and full-screen flashes.

import { noise1 } from './math';

/**
 * Trauma shake (after Squirrel Eiserloh, GDC 2016): add trauma 0..1,
 * offset = max * trauma^2 * noise. Decays linearly. Smooth noise reads as
 * a camera kick instead of jitter.
 */
export class Shake {
  trauma = 0;
  x = 0;
  y = 0;
  angle = 0;
  /** Multiplier set from settings (reduced motion -> 0.25). */
  intensity = 1;
  private t = 0;

  constructor(
    public maxOffset = 28,
    public maxAngle = 0.05,
    public decay = 1.6, // trauma per second
    public frequency = 22,
  ) {}

  add(amount: number) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dt: number) {
    this.t += dt;
    this.trauma = Math.max(0, this.trauma - this.decay * dt);
    const s = this.trauma * this.trauma * this.intensity;
    const f = this.t * this.frequency;
    this.x = this.maxOffset * s * noise1(f, 1);
    this.y = this.maxOffset * s * noise1(f, 2);
    this.angle = this.maxAngle * s * noise1(f, 3);
  }
}

/**
 * Hit-stop: freeze (or slow) game time for a few frames on impact.
 * Game multiplies the scene dt by `scale`.
 */
export class HitStop {
  private left = 0;
  private slow = 0;
  get scale() {
    return this.left > 0 ? this.slow : 1;
  }
  get active() {
    return this.left > 0;
  }
  /** Freeze for `ms` (typical: 40-120). `timeScale` 0 = full freeze, 0.1 = slow-mo. */
  trigger(ms: number, timeScale = 0) {
    this.left = Math.max(this.left, ms / 1000);
    this.slow = timeScale;
  }
  /** Uses REAL dt, so it always ends. */
  update(realDt: number) {
    if (this.left > 0) this.left -= realDt;
  }
}

/**
 * Damped spring (semi-implicit Euler). Great for squash & stretch, UI pops,
 * wobbly followers. Set `target`, read `value`; or kick `velocity`.
 */
export class Spring {
  velocity = 0;
  constructor(
    public value = 0,
    public target = value,
    public stiffness = 400,
    public damping = 18,
  ) {}
  update(dt: number) {
    // Sub-step for stability at low frame rates.
    const steps = Math.ceil(dt / (1 / 120));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const f = -this.stiffness * (this.value - this.target) - this.damping * this.velocity;
      this.velocity += f * h;
      this.value += this.velocity * h;
    }
  }
  kick(v: number) {
    this.velocity += v;
  }
}

/**
 * Volume-preserving squash & stretch: scaleX = 1/scaleY.
 * squash.punch(0.35) on landing; read sx/sy when drawing.
 */
export class Squash {
  private s = new Spring(1, 1, 520, 14);
  punch(amount: number) {
    this.s.value = 1 - amount; // shorter + wider
  }
  stretch(amount: number) {
    this.s.value = 1 + amount; // taller + thinner
  }
  update(dt: number) {
    this.s.update(dt);
  }
  get sy() {
    return Math.max(0.2, this.s.value);
  }
  get sx() {
    return 1 / this.sy;
  }
}

/** Full-screen colour flash that fades out. */
export class Flash {
  alpha = 0;
  color = '#ffffff';
  private fade = 6;
  trigger(color = '#ffffff', alpha = 0.6, fadePerSec = 6) {
    this.color = color;
    this.alpha = alpha;
    this.fade = fadePerSec;
  }
  update(dt: number) {
    this.alpha = Math.max(0, this.alpha - this.fade * dt);
  }
  draw(ctx: CanvasRenderingContext2D, w: number, h: number) {
    if (this.alpha <= 0.001) return;
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.fillStyle = this.color;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}
