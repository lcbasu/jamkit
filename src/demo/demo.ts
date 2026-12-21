// ============================================================================
//  DEMO ONLY. Not part of jam builds: `npm run build` compiles this file out
//  (__DEMO__ is false). Build it with `npm run build:demo`.
//  A 30-second self-running tour of every kit feature. Also interactive:
//  tap = burst, swipe = shake, hold = charge, drag = move the blob.
// ============================================================================

import { Scene } from '../engine/scene';
import { Button, Toggle, text } from '../engine/ui';
import { panel, roundRect } from '../engine/vector/shapes';
import { Camera } from '../engine/camera';
import { Squash } from '../engine/juice';
import { ease, type EaseName } from '../engine/tween';
import { tokens } from '../engine/tokens';
import { TAU, clamp, rng } from '../engine/math';
import { makeLoop } from '../procgen/music';

const SEGMENTS = [
  { t: 'Tweens + easing', s: '31 easings, yoyo, repeat, promises' },
  { t: 'Particles', s: 'Pooled, 2,500 live at 60 fps' },
  { t: 'Shake + hit-stop', s: 'Trauma shake, freeze frames, flash' },
  { t: 'Squash + stretch', s: 'Volume-preserving springs' },
  { t: 'Camera', s: 'Follow, dead-zone, zoom, bounds' },
  { t: 'Gestures', s: 'Tap, swipe, hold, drag, keys' },
  { t: 'UI kit', s: 'Buttons, toggles, toasts, focus' },
  { t: 'Audio', s: 'Unlock, SFX pool, music crossfade' },
] as const;
const SEG_LEN = 30 / SEGMENTS.length;
const EASES: EaseName[] = ['linear', 'outQuad', 'outBack', 'outElastic', 'outBounce', 'inOutExpo'];

export class DemoScene extends Scene {
  readonly name = 'Demo';
  private camera = new Camera(720, 1280);
  private t = 0;
  private seg = -1;
  private balls = EASES.map(() => ({ x: 120 }));
  private blob = { x: 360, y: 760, vy: 0 };
  private squash = new Squash();
  private slam = { y: -200, active: false };
  private follower = { x: 360, y: 700 };
  private ghost = { x: 0, y: 0, a: 0, label: '' };
  private charge = 0;
  private holding = false;
  private gesture = { label: '', a: 0 };
  private trackLabel = '';
  private toggleState = true;
  segAnim = 0;

  override enter() {
    const g = this.game;
    g.audio.addMusic('demoA', makeLoop({ seed: 3, bpm: 112, scale: 'minorPentatonic', energy: 0.5 }));
    g.audio.addMusic('demoB', makeLoop({ seed: 11, bpm: 112, scale: 'dorian', energy: 0.9, root: 60 }));
    g.audio.playMusic('demoA', 0.5);
    this.trackLabel = 'Track A';
    g.toasts.offsetY = 270; // below the DEMO ribbon and title

    this.on('tap', (e) => this.burst(e.x, e.y));
    this.on('swipe', (e) => {
      this.camera.shake.add(0.5 * g.motion);
      this.showGesture(`swipe ${e.dir}`);
      g.audio.play('laser');
    });
    this.on('hold', () => {
      this.holding = true;
      this.showGesture('hold');
    });
    this.on('up', () => {
      if (this.holding && this.charge > 0.2) this.release();
      this.holding = false;
    });
    this.on('drag', (e) => {
      this.blob.x = clamp(this.blob.x + e.dx, 80, 640);
      this.blob.y = clamp(this.blob.y + e.dy, 300, 1080);
      this.showGesture('drag');
    });
  }

  private showGesture(label: string) {
    this.gesture = { label, a: 1 };
  }

  private burst(x: number, y: number, n = 40) {
    const g = this.game;
    g.particles.emit({ x, y, count: n, colors: tokens.fx, speed: [150, 650], size: [5, 12], gravity: 900 });
    g.particles.emit({ x, y, count: 12, colors: ['#ffffff'], shape: 'spark', speed: [500, 1000], size: [3, 5], gravity: 0, life: [0.15, 0.3], additive: true });
    g.audio.play('pickup', { rate: 0.9 + rng.next() * 0.3 });
    g.haptics.play('light');
    this.showGesture('tap');
  }

  private release() {
    const g = this.game;
    this.camera.shake.add(this.charge * 0.8 * g.motion);
    g.impact(this.charge);
    this.burst(this.blob.x, this.blob.y, Math.round(60 * this.charge));
    g.audio.play('explosion');
    this.squash.punch(0.4 * this.charge);
    this.charge = 0;
  }

  private startSegment(i: number) {
    const g = this.game;
    this.seg = i;
    this.ui.clear();
    this.segAnim = 0;
    this.tweens.to(this, { segAnim: 1 }, { duration: 0.35, ease: 'outBack' });
    g.audio.play('ui.move');
    switch (i) {
      case 0:
        this.balls.forEach((b, k) => {
          b.x = 140;
          this.tweens.to(b, { x: 600 }, { duration: 1.4, ease: EASES[k], yoyo: true, repeat: 1, delay: 0.1 });
        });
        break;
      case 1:
        for (let k = 0; k < 6; k++) this.tweens.after(k * 0.55, () => this.burst(rng.range(140, 580), rng.range(420, 1000), 60));
        this.tweens.after(1.0, () =>
          g.particles.emit({ x: 360, y: 1180, count: 160, angle: -Math.PI / 2, spread: 0.9, speed: [700, 1400], colors: tokens.fx, shape: 'square', gravity: 1300, life: [1, 1.8] }),
        );
        break;
      case 2:
        for (let k = 0; k < 2; k++) {
          this.tweens.after(0.3 + k * 1.6, () => {
            this.slam.y = 200;
            this.slam.active = true;
            this.tweens.to(this.slam, { y: 860 }, {
              duration: 0.35,
              ease: 'inQuad',
              onComplete: () => {
                this.camera.shake.add(0.85 * g.motion);
                g.impact(0.9);
                g.audio.play('explosion');
                g.particles.emit({ x: 360, y: 940, count: 70, angle: -Math.PI / 2, spread: 2.4, speed: [200, 800], colors: ['#f4f4f8', '#a8a8b8'], gravity: 1500, shape: 'square', size: [4, 9] });
              },
            });
          });
        }
        break;
      case 3:
        this.blob.x = 360;
        this.blob.y = 500;
        this.blob.vy = 0;
        break;
      case 4:
        this.camera.bounds = { minX: -400, minY: -200, maxX: 1120, maxY: 1480 };
        this.camera.follow(this.follower);
        this.tweens.to(this.camera, { zoom: 1.6 }, { duration: 1.2, ease: 'inOutCubic', yoyo: true, repeat: 1 });
        break;
      case 5:
        this.ghostTour();
        break;
      case 6: {
        const b = this.ui.add(new Button('Button', () => g.toasts.show('Toast: saved!', 'good'), { y: 520, w: 400 }));
        this.ui.add(new Button('Secondary', () => g.toasts.show('Info toast'), { y: 660, w: 400, variant: 'secondary' }));
        this.ui.add(new Toggle('Toggle', () => this.toggleState, (v) => (this.toggleState = v), { y: 800 }));
        this.tweens.after(0.6, () => {
          b.bump();
          g.audio.play('ui.click');
          g.toasts.show('Toast: saved!', 'good');
        });
        this.tweens.after(1.8, () => {
          this.toggleState = !this.toggleState;
          g.audio.play('ui.click');
        });
        this.tweens.after(2.6, () => g.toasts.show('New best!', 'info'));
        break;
      }
      case 7:
        this.tweens.after(0.4, () => {
          g.audio.playMusic('demoB', 1.2);
          this.trackLabel = 'Crossfade A to B';
          this.tweens.after(1.3, () => (this.trackLabel = 'Track B'));
        });
        for (let k = 0; k < 8; k++) this.tweens.after(0.2 + k * 0.12, () => g.audio.play('hit', { rate: 0.8 + k * 0.08 }));
        break;
    }
    if (i !== 4) {
      this.camera.follow(null);
      this.camera.bounds = null;
      this.camera.x = 360;
      this.camera.y = 640;
      this.camera.zoom = 1;
    }
    if (i === 0 && this.t > 1) {
      // Loop back to track A each tour.
      g.audio.playMusic('demoA', 1);
      this.trackLabel = 'Track A';
    }
  }

  private async ghostTour() {
    const w = this.tweens;
    const go = (x: number, y: number, d = 0.3) => w.to(this.ghost, { x, y }, { duration: d, ease: 'inOutQuad' }).finished;
    this.ghost = { x: 360, y: 1100, a: 1, label: '' };
    await go(240, 640);
    this.burst(240, 640);
    await w.wait(0.25);
    await go(200, 860, 0.2);
    await go(560, 860, 0.18);
    this.camera.shake.add(0.5 * this.game.motion);
    this.showGesture('swipe right');
    this.game.audio.play('laser');
    await go(this.blob.x, this.blob.y, 0.3);
    this.holding = true;
    this.showGesture('hold');
    await w.wait(0.9);
    this.holding = false;
    this.release();
    this.ghost.a = 0;
  }

  override exit() {
    this.game.toasts.offsetY = 24;
  }

  override update(dt: number) {
    const g = this.game;
    this.t += dt;
    const i = Math.floor((this.t % 30) / SEG_LEN);
    if (i !== this.seg) this.startSegment(i);

    // Interactive: hold to charge.
    if (this.holding) this.charge = Math.min(1, this.charge + dt * 1.2);
    this.gesture.a = Math.max(0, this.gesture.a - dt * 0.8);

    // Keyboard moves the blob.
    this.blob.x = clamp(this.blob.x + g.input.axis('left', 'right') * 500 * dt, 80, 640);
    if (g.input.pressed('primary')) this.burst(this.blob.x, this.blob.y);

    // Bouncing blob (segment 3) with squash on landing.
    if (this.seg === 3) {
      this.blob.vy += 2600 * dt;
      this.blob.y += this.blob.vy * dt;
      if (this.blob.y > 960) {
        this.blob.y = 960;
        this.blob.vy = -1500;
        this.squash.punch(0.45);
        g.audio.play('jump');
        g.haptics.play('tick');
      } else if (this.blob.vy < -900) this.squash.stretch(0.12);
    }
    this.squash.update(dt);

    // Follower for the camera segment: a Lissajous path.
    this.follower.x = 360 + Math.sin(this.t * 1.3) * 420;
    this.follower.y = 700 + Math.sin(this.t * 2.1) * 380;
    this.camera.update(dt);
  }

  override draw(ctx: CanvasRenderingContext2D) {
    const g = this.game;
    const c = tokens.color;

    this.camera.begin(ctx);
    // World grid (shows camera motion).
    ctx.strokeStyle = c.bgAlt;
    ctx.lineWidth = 2;
    for (let x = -400; x <= 1120; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, -200);
      ctx.lineTo(x, 1480);
      ctx.stroke();
    }
    for (let y = -200; y <= 1480; y += 80) {
      ctx.beginPath();
      ctx.moveTo(-400, y);
      ctx.lineTo(1120, y);
      ctx.stroke();
    }

    if (this.seg === 0) {
      this.balls.forEach((b, k) => {
        const y = 440 + k * 100;
        ctx.fillStyle = c.line;
        ctx.fillRect(140, y - 2, 460, 4);
        ctx.fillStyle = tokens.fx[k % tokens.fx.length];
        ctx.beginPath();
        ctx.arc(b.x, y, 26, 0, TAU);
        ctx.fill();
        text(ctx, EASES[k], 140, y - 42, { align: 'left', size: 22, color: c.textDim });
      });
      // Plot of outElastic for flavour.
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let s = 0; s <= 60; s++) {
        const x = 160 + (s / 60) * 400;
        const y = 1120 - ease.outElastic(s / 60) * 120;
        s ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    if (this.seg === 2) {
      ctx.fillStyle = c.surfaceHi;
      ctx.fillRect(80, 940, 560, 24);
      if (this.slam.active) {
        ctx.fillStyle = c.bad;
        roundRect(ctx, 260, this.slam.y - 80, 200, 160, 20);
        ctx.fill();
      }
    }
    if (this.seg === 4) {
      ctx.fillStyle = c.info;
      ctx.beginPath();
      ctx.arc(this.follower.x, this.follower.y, 34, 0, TAU);
      ctx.fill();
    }

    // The blob: present in most segments; draggable.
    if (this.seg === 3 || this.seg === 5 || this.seg === 1) {
      const r = 64;
      ctx.save();
      ctx.translate(this.blob.x, this.blob.y + r);
      ctx.scale(this.squash.sx, this.squash.sy);
      ctx.fillStyle = c.accent;
      roundRect(ctx, -r, -2 * r, 2 * r, 2 * r, 40);
      ctx.fill();
      ctx.restore();
      if (this.charge > 0) {
        ctx.strokeStyle = c.text;
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(this.blob.x, this.blob.y, 100, -Math.PI / 2, -Math.PI / 2 + TAU * this.charge);
        ctx.stroke();
      }
    }
    this.camera.end(ctx);

    if (this.seg === 7) this.drawAudio(ctx);

    // Ghost finger.
    if (this.ghost.a > 0) {
      ctx.save();
      ctx.globalAlpha = 0.85 * this.ghost.a;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(this.ghost.x, this.ghost.y, 30, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    if (this.gesture.a > 0) {
      text(ctx, this.gesture.label, 360, 1130, { role: 'display', size: 40, alpha: this.gesture.a, color: c.accent });
    }

    // Header: DEMO ribbon + segment title.
    const top = g.safe.top + 24;
    panel(ctx, 24, top, 672, 64, { radius: tokens.radius.pill, fill: c.bad, stroke: '', shadow: false });
    text(ctx, 'DEMO SCENE · excluded from jam builds', 360, top + 33, { size: 24, role: 'display', color: '#fff' });
    const seg = SEGMENTS[Math.max(0, this.seg)];
    const s = this.segAnim;
    text(ctx, seg.t, 360, top + 150, { role: 'display', size: tokens.size.title, shadow: true, alpha: clamp(s, 0, 1) });
    text(ctx, seg.s, 360, top + 215, { size: tokens.size.small, color: c.textDim, alpha: clamp(s, 0, 1) });
    // Progress pills.
    const pw = 60;
    const gap = 12;
    const x0 = 360 - (SEGMENTS.length * (pw + gap) - gap) / 2;
    const prog = ((this.t % 30) % SEG_LEN) / SEG_LEN;
    SEGMENTS.forEach((_, k) => {
      const x = x0 + k * (pw + gap);
      ctx.fillStyle = c.surface;
      roundRect(ctx, x, g.height - g.safe.bottom - 60, pw, 10, 5);
      ctx.fill();
      const f = k < this.seg ? 1 : k === this.seg ? prog : 0;
      if (f > 0) {
        ctx.fillStyle = c.accent;
        roundRect(ctx, x, g.height - g.safe.bottom - 60, pw * f, 10, 5);
        ctx.fill();
      }
    });
  }

  private drawAudio(ctx: CanvasRenderingContext2D) {
    const g = this.game;
    const c = tokens.color;
    panel(ctx, 110, 460, 500, 420, { fill: c.surface });
    text(ctx, this.trackLabel, 360, 530, { role: 'display', size: 40 });
    text(ctx, `context: ${g.audio.state}`, 360, 590, { size: 24, color: c.textDim });
    text(ctx, `voices: ${g.audio.activeVoices}`, 360, 630, { size: 24, color: c.textDim });
    for (let k = 0; k < 16; k++) {
      const h = 30 + Math.abs(Math.sin(this.t * 6 + k * 0.7)) * 120;
      ctx.fillStyle = tokens.fx[k % tokens.fx.length];
      roundRect(ctx, 150 + k * 27, 840 - h, 18, h, 6);
      ctx.fill();
    }
    if (g.audio.state !== 'running') text(ctx, 'Tap anywhere to unlock audio', 360, 940, { size: 26, color: c.accent });
  }
}
