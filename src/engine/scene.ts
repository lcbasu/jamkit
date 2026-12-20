// Scene stack with fade transitions.
//   game.scenes.go(new PlayScene())    replace the stack (fade)
//   game.scenes.push(new PauseScene()) overlay (play stays drawn, frozen)
//   game.scenes.pop()

import { TweenManager } from './tween';
import { UILayer, announce } from './ui';
import type { Game } from './game';
import type { InputEventMap } from './input';

export abstract class Scene {
  /** Short name, also announced to screen readers on enter. */
  abstract readonly name: string;
  game!: Game;
  readonly tweens = new TweenManager();
  ui!: UILayer;
  /** Multiplies dt for this scene (slow-mo). */
  timeScale = 1;
  /** If false, the scene below is drawn first (overlays). */
  opaque = true;
  /** If true, scenes below stop updating while this one is on top. */
  pausesBelow = true;
  private unsubs: Array<() => void> = [];

  /** @internal */
  attach(game: Game) {
    this.game = game;
    this.ui = new UILayer(game);
  }

  /** Subscribe to an input event; fires only while this scene is on top and auto-removed on exit. */
  on<K extends keyof InputEventMap>(type: K, fn: (e: InputEventMap[K]) => void) {
    this.unsubs.push(
      this.game.input.on(type, (e) => {
        const sm = this.game.scenes;
        const seq = this.game.input.seq;
        // Skip if this scene is not on top, a transition runs, the stack changed
        // during this same DOM event (e.g. Resume popped the pause menu), or a
        // UI widget already consumed it.
        if (sm.top !== this || sm.transitioning || sm.changedSeq === seq || sm.consumedSeq === seq) return;
        fn(e);
      }),
    );
  }

  /** @internal */
  dispose() {
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    this.tweens.killAll();
    this.ui.clear();
  }

  enter(_data?: unknown): void {}
  exit(): void {}
  /** Called when the tab is hidden or the window loses focus. */
  blur(): void {}
  resize(): void {}
  update(_dt: number): void {}
  draw(_ctx: CanvasRenderingContext2D): void {}
}

export class SceneManager {
  readonly stack: Scene[] = [];
  transitioning = false;
  /** Input seq at the last stack change / widget hit (see Scene.on). */
  changedSeq = -1;
  consumedSeq = -1;
  /** 0..1 cover alpha drawn above everything during transitions. */
  cover = 0;
  coverColor = '#000';

  constructor(private game: Game) {}

  get top(): Scene | undefined {
    return this.stack[this.stack.length - 1];
  }

  private enterScene(s: Scene, data?: unknown) {
    this.changedSeq = this.game.input.seq;
    s.attach(this.game);
    this.stack.push(s);
    this.wireUi(s);
    s.enter(data);
    s.resize();
    announce(s.name);
  }

  /** Routes pointer down/up to the scene's UI layer before game handlers. */
  private wireUi(s: Scene) {
    const consume = (hit: boolean) => hit && (this.consumedSeq = this.game.input.seq);
    s.on('down', (e) => consume(s.ui.pointerDown(e.x, e.y)));
    s.on('up', (e) => consume(s.ui.pointerUp(e.x, e.y)));
  }

  private leave(s: Scene) {
    this.changedSeq = this.game.input.seq;
    s.exit();
    s.dispose();
  }

  /** Replace the whole stack. */
  async go(next: Scene, data?: unknown, fade = 0.25) {
    if (this.transitioning) return;
    this.transitioning = true;
    const t = this.game.tweens;
    if (fade > 0 && this.stack.length) await t.to(this, { cover: 1 }, { duration: fade, ease: 'inQuad' }).finished;
    while (this.stack.length) this.leave(this.stack.pop()!);
    this.enterScene(next, data);
    this.game.input.reset();
    if (fade > 0) await t.to(this, { cover: 0 }, { duration: fade, ease: 'outQuad' }).finished;
    this.cover = 0;
    this.transitioning = false;
  }

  push(next: Scene, data?: unknown) {
    this.enterScene(next, data);
  }

  pop() {
    const s = this.stack.pop();
    if (s) this.leave(s);
  }

  update(dt: number) {
    // Update top-down until a scene pauses those below it.
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const s = this.stack[i];
      const sdt = dt * s.timeScale;
      s.tweens.update(sdt);
      s.ui.update(sdt);
      s.update(sdt);
      if (s.pausesBelow) break;
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    let first = this.stack.length - 1;
    while (first > 0 && !this.stack[first].opaque) first--;
    for (let i = Math.max(0, first); i < this.stack.length; i++) {
      this.stack[i].draw(ctx);
      this.stack[i].ui.draw(ctx);
    }
  }

  blur() {
    this.top?.blur();
  }
  resize() {
    this.stack.forEach((s) => s.resize());
  }
}
