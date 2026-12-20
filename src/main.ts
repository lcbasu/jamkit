import { Game } from './engine/game';
import { text } from './engine/ui';
import { tokens } from './engine/tokens';
import { TitleScene } from './scenes/title';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const game = new Game({ canvas, gameId: __GAME_ID__, title: __GAME_TITLE__ });
document.title = __GAME_TITLE__;

async function boot() {
  // Loading bar while assets decode (draws directly; the loop starts after).
  let progress = 0;
  const ctx = game.ctx;
  const drawLoading = () => {
    const pr = game.scaler.pixelRatio;
    ctx.setTransform(pr, 0, 0, pr, 0, 0);
    ctx.fillStyle = tokens.color.bg;
    ctx.fillRect(0, 0, game.width, game.height);
    ctx.fillStyle = tokens.color.surface;
    ctx.fillRect(160, 660, 400, 12);
    ctx.fillStyle = tokens.color.accent;
    ctx.fillRect(160, 660, 400 * progress, 12);
    text(ctx, 'Loading', 360, 610, { size: tokens.size.small, color: tokens.color.textDim });
  };
  drawLoading();
  await game.assets.loadAll(game.audio, (p) => {
    progress = p;
    drawLoading();
  });

  // Optional procedural audio: compiled out unless the rules profile allows it.
  if (__PROCGEN_AUDIO__) {
    const { registerDefaultSfx } = await import('./procgen/defaults');
    registerDefaultSfx(game.audio);
  }

  if (__DEMO__) {
    // Demo scene is compiled out of jam builds (npm run build).
    const { DemoScene } = await import('./demo/demo');
    void game.scenes.go(new DemoScene(), undefined, 0);
  } else {
    void game.scenes.go(new TitleScene(), undefined, 0);
  }
  game.start();
}

void boot();
