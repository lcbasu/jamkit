import { Game } from './engine/game';
import { text } from './engine/ui';
import { tokens } from './engine/tokens';
import { setSkin } from './engine/skin';
import { imageSkin, missingUIRoles } from './engine/sprite/image-skin';
import { TitleScene } from './scenes/title';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const game = new Game({ canvas, gameId: __GAME_ID__, title: __GAME_TITLE__ });
document.title = __GAME_TITLE__;

async function boot() {
  // Loading text while assets decode (draws directly; the loop starts after).
  // Text only: the UI images are what is being loaded.
  let progress = 0;
  const ctx = game.ctx;
  const drawLoading = () => {
    const pr = game.scaler.pixelRatio;
    ctx.setTransform(pr, 0, 0, pr, 0, 0);
    ctx.fillStyle = tokens.color.bg;
    ctx.fillRect(0, 0, game.width, game.height);
    text(ctx, `Loading ${Math.round(progress * 100)}%`, 360, 640, { size: tokens.size.small, color: tokens.color.textDim });
  };
  drawLoading();
  await game.assets.loadAll(game.audio, (p) => {
    progress = p;
    drawLoading();
  });

  // Look: vector art only where the rules profile allows it (compiled out
  // otherwise); else 9-slice images from src/assets/ui.
  if (__VECTOR_ART__) {
    const { installVectorArt } = await import('./engine/vector');
    installVectorArt(game);
  } else {
    const missing = missingUIRoles(game.assets);
    if (missing.length) console.warn(`[jamkit] UI images missing (${missing.join(', ')}): run "npm run skin -- kenney-ui". Showing text only.`);
    else setSkin(imageSkin(game.assets, __SKIN__));
  }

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
