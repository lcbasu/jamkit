// Tweening, easing and timers. One TweenManager per scene (so pausing a
// scene pauses its tweens) plus a global one on Game for UI.

export type Ease = (t: number) => number;

const c1 = 1.70158;
const c2 = c1 * 1.525;
const c3 = c1 + 1;
const c4 = (2 * Math.PI) / 3;
const c5 = (2 * Math.PI) / 4.5;

const bounceOut: Ease = (t) => {
  const n = 7.5625;
  const d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};

/** Robert Penner's easing set (standard formulas, as on easings.net). */
export const ease = {
  linear: (t: number) => t,
  inQuad: (t: number) => t * t,
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  inCubic: (t: number) => t ** 3,
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  inQuart: (t: number) => t ** 4,
  outQuart: (t: number) => 1 - (1 - t) ** 4,
  inOutQuart: (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2),
  inQuint: (t: number) => t ** 5,
  outQuint: (t: number) => 1 - (1 - t) ** 5,
  inOutQuint: (t: number) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2),
  inSine: (t: number) => 1 - Math.cos((t * Math.PI) / 2),
  outSine: (t: number) => Math.sin((t * Math.PI) / 2),
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  inExpo: (t: number) => (t === 0 ? 0 : 2 ** (10 * t - 10)),
  outExpo: (t: number) => (t === 1 ? 1 : 1 - 2 ** (-10 * t)),
  inOutExpo: (t: number) =>
    t === 0 ? 0 : t === 1 ? 1 : t < 0.5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2,
  inCirc: (t: number) => 1 - Math.sqrt(1 - t * t),
  outCirc: (t: number) => Math.sqrt(1 - (t - 1) ** 2),
  inOutCirc: (t: number) =>
    t < 0.5 ? (1 - Math.sqrt(1 - (2 * t) ** 2)) / 2 : (Math.sqrt(1 - (-2 * t + 2) ** 2) + 1) / 2,
  inBack: (t: number) => c3 * t ** 3 - c1 * t * t,
  outBack: (t: number) => 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2,
  inOutBack: (t: number) =>
    t < 0.5
      ? ((2 * t) ** 2 * ((c2 + 1) * 2 * t - c2)) / 2
      : ((2 * t - 2) ** 2 * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2,
  inElastic: (t: number) =>
    t === 0 ? 0 : t === 1 ? 1 : -(2 ** (10 * t - 10)) * Math.sin((t * 10 - 10.75) * c4),
  outElastic: (t: number) =>
    t === 0 ? 0 : t === 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1,
  inOutElastic: (t: number) =>
    t === 0
      ? 0
      : t === 1
        ? 1
        : t < 0.5
          ? -(2 ** (20 * t - 10) * Math.sin((20 * t - 11.125) * c5)) / 2
          : (2 ** (-20 * t + 10) * Math.sin((20 * t - 11.125) * c5)) / 2 + 1,
  inBounce: (t: number) => 1 - bounceOut(1 - t),
  outBounce: bounceOut,
  inOutBounce: (t: number) => (t < 0.5 ? (1 - bounceOut(1 - 2 * t)) / 2 : (1 + bounceOut(2 * t - 1)) / 2),
} satisfies Record<string, Ease>;

export type EaseName = keyof typeof ease;

export interface TweenOptions {
  duration?: number; // seconds
  delay?: number;
  ease?: EaseName | Ease;
  repeat?: number; // -1 = forever
  yoyo?: boolean;
  onUpdate?: (t: number) => void;
  onComplete?: () => void;
}

export class Tween {
  done = false;
  private t = 0;
  private from: number[] = [];
  private to: number[] = [];
  private keys: string[];
  private started = false;
  private easeFn: Ease;
  private resolvers: Array<() => void> = [];
  private repeatLeft: number;
  private forward = true;

  constructor(
    private target: Record<string, number>,
    props: Record<string, number>,
    private o: TweenOptions,
  ) {
    this.keys = Object.keys(props);
    this.to = this.keys.map((k) => props[k]);
    this.easeFn = typeof o.ease === 'function' ? o.ease : ease[o.ease ?? 'outQuad'];
    this.t = -(o.delay ?? 0);
    this.repeatLeft = o.repeat ?? 0;
  }

  update(dt: number) {
    if (this.done) return;
    this.t += dt;
    if (this.t < 0) return;
    if (!this.started) {
      this.started = true;
      this.from = this.keys.map((k) => this.target[k]);
    }
    const dur = Math.max(1e-6, this.o.duration ?? 0.3);
    const raw = Math.min(1, this.t / dur);
    const p = this.forward ? raw : 1 - raw;
    const e = this.easeFn(p);
    for (let i = 0; i < this.keys.length; i++) {
      this.target[this.keys[i]] = this.from[i] + (this.to[i] - this.from[i]) * e;
    }
    this.o.onUpdate?.(e);
    if (raw >= 1) {
      if (this.repeatLeft !== 0) {
        if (this.repeatLeft > 0) this.repeatLeft--;
        this.t -= dur;
        if (this.o.yoyo) this.forward = !this.forward;
        return;
      }
      this.finish();
    }
  }

  /** Stop without completing. */
  kill() {
    this.done = true;
    this.resolvers.forEach((r) => r());
  }
  private finish() {
    this.done = true;
    this.o.onComplete?.();
    this.resolvers.forEach((r) => r());
  }
  /** Await the end of the tween: `await tweens.to(obj, {x: 10}).finished` */
  get finished(): Promise<void> {
    return this.done ? Promise.resolve() : new Promise((r) => this.resolvers.push(r));
  }
}

interface Timer {
  at: number;
  fn: () => void;
  every?: number;
  dead?: boolean;
}

export class TweenManager {
  private tweens: Tween[] = [];
  private timers: Timer[] = [];
  private time = 0;

  to<T extends object>(target: T, props: { [K in keyof T]?: number }, opts: TweenOptions = {}): Tween {
    const tw = new Tween(target as unknown as Record<string, number>, props as Record<string, number>, opts);
    this.tweens.push(tw);
    return tw;
  }

  /** Tween a plain number via callback: tweens.value(0, 1, v => alpha = v, {duration: .5}) */
  value(from: number, to: number, set: (v: number) => void, opts: TweenOptions = {}): Tween {
    const box = { v: from };
    return this.to(box, { v: to }, { ...opts, onUpdate: (e) => (set(box.v), opts.onUpdate?.(e)) });
  }

  /** Run fn after `sec` seconds (scaled by the scene's time). Returns a cancel function. */
  after(sec: number, fn: () => void): () => void {
    const t: Timer = { at: this.time + sec, fn };
    this.timers.push(t);
    return () => (t.dead = true);
  }
  every(sec: number, fn: () => void): () => void {
    const t: Timer = { at: this.time + sec, fn, every: sec };
    this.timers.push(t);
    return () => (t.dead = true);
  }
  wait(sec: number): Promise<void> {
    return new Promise((r) => this.after(sec, r));
  }

  update(dt: number) {
    this.time += dt;
    for (let i = 0; i < this.tweens.length; i++) this.tweens[i].update(dt);
    this.tweens = this.tweens.filter((t) => !t.done);
    for (const t of this.timers) {
      if (!t.dead && this.time >= t.at) {
        t.fn();
        if (t.every) t.at += t.every;
        else t.dead = true;
      }
    }
    if (this.timers.some((t) => t.dead)) this.timers = this.timers.filter((t) => !t.dead);
  }

  killAll() {
    this.tweens.forEach((t) => t.kill());
    this.tweens = [];
    this.timers = [];
  }
  get count() {
    return this.tweens.length;
  }
}
