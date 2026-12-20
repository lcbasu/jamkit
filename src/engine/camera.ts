// 2D camera: follow with smoothing + dead-zone, zoom, bounds, shake.
// Usage in draw():  camera.begin(ctx); ...world...; camera.end(ctx);

import { damp, clamp } from './math';
import { Shake } from './juice';

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export class Camera {
  /** World point at the centre of the view. */
  x: number;
  y: number;
  zoom = 1;
  rotation = 0;
  readonly shake = new Shake();
  target: { x: number; y: number } | null = null;
  /** Higher = snappier follow. */
  followRate = 8;
  /** Half-size of the dead-zone box in world px. */
  deadZone = { x: 0, y: 0 };
  bounds: Bounds | null = null;

  constructor(
    public viewW = 720,
    public viewH = 1280,
  ) {
    this.x = viewW / 2;
    this.y = viewH / 2;
  }

  follow(t: { x: number; y: number } | null, snap = false) {
    this.target = t;
    if (t && snap) {
      this.x = t.x;
      this.y = t.y;
    }
  }

  update(dt: number) {
    if (this.target) {
      const dx = this.target.x - this.x;
      const dy = this.target.y - this.y;
      const tx = Math.abs(dx) > this.deadZone.x ? this.target.x - Math.sign(dx) * this.deadZone.x : this.x;
      const ty = Math.abs(dy) > this.deadZone.y ? this.target.y - Math.sign(dy) * this.deadZone.y : this.y;
      this.x = damp(this.x, tx, this.followRate, dt);
      this.y = damp(this.y, ty, this.followRate, dt);
    }
    if (this.bounds) {
      const hw = this.viewW / 2 / this.zoom;
      const hh = this.viewH / 2 / this.zoom;
      const b = this.bounds;
      this.x = b.maxX - b.minX < hw * 2 ? (b.minX + b.maxX) / 2 : clamp(this.x, b.minX + hw, b.maxX - hw);
      this.y = b.maxY - b.minY < hh * 2 ? (b.minY + b.maxY) / 2 : clamp(this.y, b.minY + hh, b.maxY - hh);
    }
    this.shake.update(dt);
  }

  begin(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.translate(this.viewW / 2 + this.shake.x, this.viewH / 2 + this.shake.y);
    ctx.rotate(this.rotation + this.shake.angle);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  }
  end(ctx: CanvasRenderingContext2D) {
    ctx.restore();
  }

  screenToWorld(sx: number, sy: number) {
    const c = Math.cos(-this.rotation);
    const s = Math.sin(-this.rotation);
    const dx = (sx - this.viewW / 2) / this.zoom;
    const dy = (sy - this.viewH / 2) / this.zoom;
    return { x: this.x + dx * c - dy * s, y: this.y + dx * s + dy * c };
  }
  worldToScreen(wx: number, wy: number) {
    const c = Math.cos(this.rotation);
    const s = Math.sin(this.rotation);
    const dx = (wx - this.x) * this.zoom;
    const dy = (wy - this.y) * this.zoom;
    return { x: this.viewW / 2 + dx * c - dy * s, y: this.viewH / 2 + dx * s + dy * c };
  }
}
