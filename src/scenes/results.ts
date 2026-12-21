import { Scene } from '../engine/scene';
import { Button, text } from '../engine/ui';
import { tokens } from '../engine/tokens';
import { PlayScene } from './play';
import { TitleScene } from './title';

export class ResultsScene extends Scene {
  readonly name = 'Results';
  private score = 0;
  shown = 0;
  private best = 0;
  private isNew = false;

  override enter(data?: { score?: number }) {
    const g = this.game;
    this.score = data?.score ?? 0;
    this.isNew = g.save.submitScore(this.score);
    this.best = g.save.get('best');
    // Count-up tween reads better than a number popping in.
    this.tweens.to(this, { shown: this.score }, { duration: Math.min(1.2, 0.3 + this.score * 0.05), ease: 'outCubic' });
    if (this.isNew && this.score > 0) {
      this.tweens.after(0.6, () => {
        g.toasts.show('New best!', 'good');
        g.audio.play('ui.success');
        g.haptics.play('success');
        // Sprite confetti from the UI skin; vector squares where vector art is allowed.
        const img = g.assets.has('ui/particle.png') ? [g.assets.image('ui/particle.png')] : undefined;
        g.particles.emit({ x: g.width / 2, y: 520, count: 80, speed: [300, 900], colors: tokens.fx, shape: img ? 'sprite' : 'square', images: img, size: img ? [10, 22] : [4, 10], gravity: 1400, life: [0.8, 1.6] });
      });
    }
    const bottom = g.height - g.safe.bottom;
    this.ui.add(new Button('Play again', () => g.scenes.go(new PlayScene()), { y: bottom - 360, w: 440 }));
    this.ui.add(new Button('Title', () => g.scenes.go(new TitleScene()), { y: bottom - 220, w: 440, variant: 'secondary' }));
  }

  override draw(ctx: CanvasRenderingContext2D) {
    const g = this.game;
    const top = g.safe.top;
    text(ctx, 'Score', g.width / 2, top + 300, { size: tokens.size.h2, color: tokens.color.textDim });
    text(ctx, String(Math.round(this.shown)), g.width / 2, top + 420, { role: 'display', size: 160, shadow: true });
    text(ctx, this.isNew && this.score > 0 ? 'New best' : `Best ${this.best}`, g.width / 2, top + 540, {
      size: tokens.size.body,
      color: this.isNew && this.score > 0 ? tokens.color.accent : tokens.color.textDim,
    });
  }
}
