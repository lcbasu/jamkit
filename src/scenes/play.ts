// PlayScene: the empty slot where the jam game goes.
// Everything here is placeholder scaffolding; replace the body of
// update()/draw() with the game. Keep: pause wiring, finish() -> results.

import { Scene } from '../engine/scene';
import { Button, text } from '../engine/ui';
import { Camera } from '../engine/camera';
import { tokens } from '../engine/tokens';
import { PauseScene } from './pause';
import { ResultsScene } from './results';

export class PlayScene extends Scene {
  readonly name = 'Play';
  readonly camera = new Camera(720, 1280);
  score = 0;
  private ended = false;

  override enter() {
    const g = this.game;
    g.audio.playMusic('game', 0.8);
    this.ui.add(new Button('II', () => this.pause(), { x: g.width - 24 - g.safe.right - 96, y: 24 + g.safe.top, w: 96, h: 96, center: false, variant: 'secondary' }));

    this.ui.add(new Button('End run', () => this.finish(), { y: g.height - g.safe.bottom - 200, w: 320, variant: 'ghost' }));
    this.on('key', (k) => k.down && (k.code === 'Escape' || k.code === 'KeyP') && this.pause());

    // Placeholder input: tap scores a point. Replace with the game's controls.
    this.on('tap', (e) => {
      if (e.y < 160 + g.safe.top) return; // leave the HUD strip for buttons
      this.score++;
      this.game.audio.play('hit');
    });
  }

  pause() {
    if (this.game.scenes.top === this) this.game.scenes.push(new PauseScene());
  }

  /** Call when the run ends. */
  finish() {
    if (this.ended) return;
    this.ended = true;
    this.game.scenes.go(new ResultsScene(), { score: this.score });
  }

  override blur() {
    this.pause(); // auto-pause when the tab is hidden or the iframe loses focus
  }

  override update(dt: number) {
    this.camera.update(dt);
  }

  override draw(ctx: CanvasRenderingContext2D) {
    const g = this.game;
    this.camera.begin(ctx);
    // ---- world drawing goes here ----
    this.camera.end(ctx);

    // HUD (screen space, inside the safe area)
    text(ctx, String(this.score), g.width / 2, 72 + g.safe.top, { role: 'display', size: tokens.size.title, shadow: true });
    text(ctx, 'Your game goes here', g.width / 2, g.height / 2, { size: tokens.size.h2, color: tokens.color.textDim });
    text(ctx, 'Tap to add a point. Esc or II pauses.', g.width / 2, g.height / 2 + 64, { size: tokens.size.small, color: tokens.color.textDim });
  }
}
