// Game: owns the canvas, loop and every subsystem. One instance per page.

import { Scaler, type Insets } from './scale';
import { Input } from './input';
import { AudioManager } from './audio';
import { Settings } from './settings';
import { SaveGame } from './storage';
import { Haptics } from './haptics';
import { TweenManager } from './tween';
import { HitStop, Flash } from './juice';
import { Particles } from './particles';
import { SceneManager } from './scene';
import { Toasts } from './ui';
import { PerfHud } from './perf';
import { Assets } from './assets';
import { tokens } from './tokens';

export interface GameOptions {
  canvas: HTMLCanvasElement;
  gameId: string;
  title: string;
  width?: number;
  height?: number;
  maxDpr?: number;
}

export class Game {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly title: string;
  readonly scaler: Scaler;
  readonly input: Input;
  readonly audio = new AudioManager();
  readonly assets = new Assets();
  readonly settings: Settings;
  readonly save: SaveGame;
  readonly haptics = new Haptics();
  /** Real-time tweens (UI, transitions): unaffected by hit-stop and pause. */
  readonly tweens = new TweenManager();
  readonly hitStop = new HitStop();
  readonly flash = new Flash();
  /** Shared particle pool drawn above the scene stack (scenes may own more). */
  readonly particles = new Particles(2500);
  readonly scenes: SceneManager;
  readonly toasts: Toasts;
  readonly perf = new PerfHud();

  /** Seconds since start (real time). */
  time = 0;
  private last = 0;
  private running = false;
  private raf = 0;

  constructor(o: GameOptions) {
    this.canvas = o.canvas;
    this.title = o.title;
    const ctx = this.canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D not supported');
    this.ctx = ctx;
    this.scaler = new Scaler(this.canvas, o.width ?? 720, o.height ?? 1280, o.maxDpr ?? 2);
    this.input = new Input(this.canvas, this.scaler);
    this.settings = new Settings(o.gameId);
    this.save = new SaveGame(o.gameId);
    this.scenes = new SceneManager(this);
    this.toasts = new Toasts(this);

    this.settings.subscribe((s) => {
      this.audio.setSfxEnabled(s.sound);
      this.audio.setMusicEnabled(s.music);
      this.haptics.enabled = s.haptics;
      this.perf.visible = s.perfHud;
    });
    this.perf.counter('particles', () => this.particles.count);
    this.perf.counter('voices', () => this.audio.activeVoices);
    this.perf.counter('dpr', () => `${this.scaler.pixelRatio.toFixed(2)} (${this.canvas.width}x${this.canvas.height})`);
    this.input.on('key', (k) => {
      if (k.down && (k.code === 'Backquote' || k.code === 'F3')) this.settings.toggle('perfHud');
    });
    this.scaler.onResize(() => this.scenes.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.scenes.blur();
      this.last = performance.now(); // no giant dt on return
    });
    addEventListener('blur', () => this.scenes.blur());

    // Small, read-only hook for tests and capture scripts.
    (window as unknown as { __jamkit: unknown }).__jamkit = {
      scene: () => this.scenes.top?.name,
      fps: () => this.perf.stats.fps,
      save: () => this.save.all(),
      settings: () => ({ ...this.settingsSnapshot() }),
      audio: () => this.audio.state,
      gesture: () => this.input.lastGesture,
    };
  }

  private settingsSnapshot() {
    const s = this.settings;
    return { sound: s.get('sound'), music: s.get('music'), haptics: s.get('haptics'), reducedMotion: s.get('reducedMotion'), perfHud: s.get('perfHud') };
  }

  get width() {
    return this.scaler.width;
  }
  get height() {
    return this.scaler.height;
  }
  /** Safe-area insets in design px (notches, home indicator). Keep UI inside. */
  get safe(): Insets {
    return this.scaler.safe;
  }
  /** Shake multiplier honouring the reduced-motion setting. */
  get motion() {
    return this.settings.get('reducedMotion') ? 0.25 : 1;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      this.frame(now);
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private frame(now: number) {
    const t0 = performance.now();
    // Clamp: a 2 s hitch must not tunnel objects through walls.
    const realDt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.time += realDt;

    this.input.poll(now);
    this.hitStop.update(realDt);
    const dt = realDt * this.hitStop.scale;

    this.tweens.update(realDt);
    this.scenes.update(dt);
    this.particles.update(dt);
    this.flash.update(realDt);
    this.toasts.update(realDt);
    this.input.endFrame();

    this.draw();
    this.perf.frame(realDt, performance.now() - t0);
  }

  private draw() {
    const ctx = this.ctx;
    const pr = this.scaler.pixelRatio;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = tokens.color.bg;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(pr, 0, 0, pr, 0, 0);
    ctx.imageSmoothingEnabled = true;

    this.scenes.draw(ctx);
    this.particles.draw(ctx);
    this.flash.draw(ctx, this.width, this.height);
    this.toasts.draw(ctx);
    if (this.scenes.cover > 0) {
      ctx.save();
      ctx.globalAlpha = this.scenes.cover;
      ctx.fillStyle = this.scenes.coverColor;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }
    this.perf.draw(ctx, 16 + this.safe.left, this.height - 260 - this.safe.bottom);
  }

  // ---- juice shortcuts --------------------------------------------------------

  /** One-call impact: hit-stop + flash + haptic. Pair with camera.shake.add(). */
  impact(strength = 0.5) {
    this.hitStop.trigger(40 + 80 * strength);
    if (this.motion === 1) this.flash.trigger('#ffffff', 0.25 * strength);
    this.haptics.play(strength > 0.7 ? 'heavy' : strength > 0.35 ? 'medium' : 'light');
  }
}
