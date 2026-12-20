import { Scene } from '../engine/scene';
import { Button, text } from '../engine/ui';
import { tokens } from '../engine/tokens';
import { PlayScene } from './play';
import { SettingsScene } from './settings';

export class TitleScene extends Scene {
  readonly name = 'Title';
  private t = 0;

  override enter() {
    const g = this.game;
    const bottom = g.height - g.safe.bottom;
    this.ui.add(new Button('Play', () => g.scenes.go(new PlayScene()), { y: bottom - 360, w: 420 }));
    this.ui.add(new Button('Settings', () => g.scenes.push(new SettingsScene()), { y: bottom - 220, w: 420, variant: 'secondary' }));
    g.audio.playMusic('menu', 1);
    this.on('key', (k) => k.down && k.code === 'Enter' && !this.ui.widgets.some((w) => w.focused) && g.scenes.go(new PlayScene()));
  }

  override update(dt: number) {
    this.t += dt;
  }

  override draw(ctx: CanvasRenderingContext2D) {
    const g = this.game;
    const y = g.safe.top + 380 + Math.sin(this.t * 2) * 8;
    text(ctx, g.title, g.width / 2, y, { role: 'display', size: tokens.size.hero, shadow: true, maxWidth: g.width - 80 });
    const best = g.save.get('best');
    if (best > 0) text(ctx, `Best ${best}`, g.width / 2, y + 110, { size: tokens.size.body, color: tokens.color.textDim });
    text(ctx, 'Tap, click or press Enter', g.width / 2, g.height - g.safe.bottom - 70, {
      size: tokens.size.small,
      color: tokens.color.textDim,
      alpha: 0.6 + 0.4 * Math.sin(this.t * 3),
    });
  }
}
