import { Scene } from '../engine/scene';
import { Button, panel, scrim, text } from '../engine/ui';
import { tokens } from '../engine/tokens';
import { skin } from '../engine/skin';
import { PlayScene } from './play';
import { TitleScene } from './title';
import { SettingsScene } from './settings';

export class PauseScene extends Scene {
  readonly name = 'Paused';
  override opaque = false; // draw the frozen game underneath
  a = 0;

  override enter() {
    const g = this.game;
    const cy = g.height / 2;
    const resume = () => g.scenes.pop();
    this.ui.add(new Button('Resume', resume, { y: cy - 170, w: 440 }));
    this.ui.add(new Button('Restart', () => g.scenes.go(new PlayScene()), { y: cy - 40, w: 440, variant: 'secondary' }));
    this.ui.add(new Button('Settings', () => g.scenes.push(new SettingsScene()), { y: cy + 90, w: 440, variant: 'secondary' }));
    this.ui.add(new Button('Quit to title', () => g.scenes.go(new TitleScene()), { y: cy + 220, w: 440, variant: 'ghost' }));
    this.tweens.to(this, { a: 1 }, { duration: tokens.motion.base });
    this.on('key', (k) => k.down && (k.code === 'Escape' || k.code === 'KeyP') && resume());
  }

  override draw(ctx: CanvasRenderingContext2D) {
    const g = this.game;
    scrim(ctx, g.width, g.height, this.a);
    panel(ctx, 100, g.height / 2 - 340, 520, 700);
    text(ctx, 'Paused', g.width / 2, g.height / 2 - 250, { role: 'display', size: tokens.size.title, color: skin().panelText });
  }
}
