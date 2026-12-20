import { Scene } from '../engine/scene';
import { Button, Toggle, text } from '../engine/ui';
import { tokens } from '../engine/tokens';

export class SettingsScene extends Scene {
  readonly name = 'Settings';

  override enter() {
    const g = this.game;
    const s = g.settings;
    let y = g.safe.top + 260;
    const row = (name: string, key: Parameters<typeof s.get>[0]) => {
      this.ui.add(new Toggle(name, () => s.get(key), (v) => s.set(key, v), { y }));
      y += 120;
    };
    row('Sound', 'sound');
    row('Music', 'music');
    row('Vibration', 'haptics');
    row('Reduced motion', 'reducedMotion');
    row('Performance HUD', 'perfHud');
    const back = () => g.scenes.pop();
    this.ui.add(new Button('Back', back, { y: g.height - g.safe.bottom - 220, w: 440, variant: 'secondary' }));
    this.on('key', (k) => k.down && k.code === 'Escape' && back());
  }

  override draw(ctx: CanvasRenderingContext2D) {
    const g = this.game;
    ctx.fillStyle = tokens.color.bg;
    ctx.fillRect(0, 0, g.width, g.height);
    text(ctx, 'Settings', g.width / 2, g.safe.top + 150, { role: 'display', size: tokens.size.title });
    const notes: string[] = [];
    if (!g.haptics.supported) notes.push('Vibration is not supported on this device.');
    if (!g.settings.persistent) notes.push('Settings last for this session only (storage blocked).');
    notes.forEach((n, i) =>
      text(ctx, n, g.width / 2, g.safe.top + 890 + i * 40, { size: tokens.size.small - 4, color: tokens.color.textDim, maxWidth: 640 }),
    );
  }
}
