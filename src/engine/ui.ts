// Canvas UI primitives: text, panels, buttons, toggles, toasts, and a
// focus-managed UI layer (pointer + keyboard + screen-reader announcements).
// All styling comes from tokens.ts.

import { tokens, font, type FontRole } from './tokens';
import { Spring } from './juice';
import type { Game } from './game';

// ---- text -------------------------------------------------------------------

export interface TextStyle {
  role?: FontRole;
  size?: number;
  color?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  maxWidth?: number;
  shadow?: boolean;
  alpha?: number;
}

export function text(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, s: TextStyle = {}) {
  ctx.save();
  ctx.font = font(s.role ?? 'body', s.size ?? tokens.size.body);
  ctx.fillStyle = s.color ?? tokens.color.text;
  ctx.textAlign = s.align ?? 'center';
  ctx.textBaseline = s.baseline ?? 'middle';
  if (s.alpha !== undefined) ctx.globalAlpha *= s.alpha;
  if (s.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowOffsetY = Math.max(2, (s.size ?? tokens.size.body) * 0.06);
    ctx.shadowBlur = 0;
  }
  ctx.fillText(str, x, y, s.maxWidth);
  ctx.restore();
}

/** Word-wrap into lines that fit maxWidth with the given font. */
export function wrap(ctx: CanvasRenderingContext2D, str: string, maxWidth: number, role: FontRole = 'body', size: number = tokens.size.body) {
  ctx.save();
  ctx.font = font(role, size);
  const words = str.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  ctx.restore();
  return lines;
}

export function paragraph(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, maxWidth: number, s: TextStyle = {}, lineHeight = 1.35) {
  const size = s.size ?? tokens.size.body;
  const lines = wrap(ctx, str, maxWidth, s.role ?? 'body', size);
  lines.forEach((l, i) => text(ctx, l, x, y + i * size * lineHeight, { ...s, maxWidth }));
  return lines.length * size * lineHeight;
}

/** Load a webfont (bundled in /public or imported as a URL) before first draw. */
export async function loadFont(family: string, url: string, descriptors?: FontFaceDescriptors) {
  const face = new FontFace(family, `url(${url})`, descriptors);
  await face.load();
  document.fonts.add(face);
}

// ---- shapes -----------------------------------------------------------------

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rr);
}

export interface PanelStyle {
  fill?: string;
  stroke?: string;
  radius?: number;
  shadow?: boolean;
}

export function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, s: PanelStyle = {}) {
  ctx.save();
  if (s.shadow !== false) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, x, y + 8, w, h, s.radius ?? tokens.radius.lg);
    ctx.fill();
  }
  ctx.fillStyle = s.fill ?? tokens.color.surface;
  roundRect(ctx, x, y, w, h, s.radius ?? tokens.radius.lg);
  ctx.fill();
  if (s.stroke !== '') {
    ctx.strokeStyle = s.stroke ?? tokens.color.line;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

/** Dim everything below (for pause/modal overlays). */
export function scrim(ctx: CanvasRenderingContext2D, w: number, h: number, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = tokens.color.scrim;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// ---- widgets ----------------------------------------------------------------

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';

export abstract class Widget {
  x = 0;
  y = 0;
  w = 0;
  h = 0;
  visible = true;
  enabled = true;
  focused = false;
  hovered = false;
  pressed = false;
  alpha = 1;
  protected pop = new Spring(1, 1, 700, 22);

  abstract get label(): string;
  abstract activate(): void;
  abstract draw(ctx: CanvasRenderingContext2D, showFocus: boolean): void;

  contains(px: number, py: number) {
    // 8 px of forgiveness around every target.
    return px >= this.x - 8 && px <= this.x + this.w + 8 && py >= this.y - 8 && py <= this.y + this.h + 8;
  }
  update(dt: number) {
    this.pop.target = this.pressed ? 0.94 : this.hovered || this.focused ? 1.03 : 1;
    this.pop.update(dt);
  }
  bump() {
    this.pop.value = 0.9;
  }
  protected withScale(ctx: CanvasRenderingContext2D, fn: () => void) {
    ctx.save();
    ctx.globalAlpha *= this.alpha * (this.enabled ? 1 : 0.45);
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h / 2;
    ctx.translate(cx, cy);
    ctx.scale(this.pop.value, this.pop.value);
    ctx.translate(-cx, -cy);
    fn();
    ctx.restore();
  }
  protected focusRing(ctx: CanvasRenderingContext2D, show: boolean) {
    if (!show || !this.focused) return;
    ctx.save();
    ctx.strokeStyle = tokens.color.focus;
    ctx.lineWidth = 4;
    roundRect(ctx, this.x - 8, this.y - 8, this.w + 16, this.h + 16, tokens.radius.md + 8);
    ctx.stroke();
    ctx.restore();
  }
}

export interface ButtonOptions {
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  variant?: ButtonVariant;
  size?: number;
  /** Centre horizontally at x instead of using x as the left edge. */
  center?: boolean;
}

export class Button extends Widget {
  variant: ButtonVariant;
  size: number;
  constructor(
    public text: string,
    public onClick: () => void,
    o: ButtonOptions = {},
  ) {
    super();
    this.variant = o.variant ?? 'primary';
    this.size = o.size ?? tokens.size.body;
    this.w = o.w ?? tokens.button.minWidth;
    this.h = o.h ?? tokens.button.height;
    this.x = (o.x ?? 360) - (o.center !== false ? this.w / 2 : 0);
    this.y = o.y ?? 0;
  }
  get label() {
    return this.text;
  }
  activate() {
    if (this.enabled) this.onClick();
  }
  draw(ctx: CanvasRenderingContext2D, showFocus: boolean) {
    if (!this.visible) return;
    this.withScale(ctx, () => {
      const c = tokens.color;
      const r = tokens.radius.md;
      if (this.variant !== 'ghost') {
        // Raised look: darker base offset below the face.
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        roundRect(ctx, this.x, this.y + (this.pressed ? 2 : 8), this.w, this.h, r);
        ctx.fill();
      }
      const fill = this.variant === 'primary' ? c.accent : this.variant === 'secondary' ? c.surfaceHi : 'transparent';
      const dy = this.pressed ? 4 : 0;
      ctx.fillStyle = fill;
      roundRect(ctx, this.x, this.y + dy, this.w, this.h, r);
      ctx.fill();
      if (this.variant !== 'primary') {
        ctx.strokeStyle = this.hovered || this.focused ? c.text : c.line;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      text(ctx, this.text, this.x + this.w / 2, this.y + this.h / 2 + dy + 1, {
        role: 'display',
        size: this.size,
        color: this.variant === 'primary' ? c.accentText : c.text,
        maxWidth: this.w - 24,
      });
      this.focusRing(ctx, showFocus);
    });
  }
}

export class Toggle extends Widget {
  private knob = new Spring(0, 0, 500, 26);
  constructor(
    public name: string,
    public get: () => boolean,
    public set: (v: boolean) => void,
    o: { x?: number; y?: number; w?: number; h?: number } = {},
  ) {
    super();
    this.w = o.w ?? 560;
    this.h = o.h ?? 96;
    this.x = o.x ?? (720 - this.w) / 2;
    this.y = o.y ?? 0;
    this.knob.value = this.get() ? 1 : 0;
  }
  get label() {
    return `${this.name}: ${this.get() ? 'on' : 'off'}`;
  }
  activate() {
    if (this.enabled) this.set(!this.get());
  }
  override update(dt: number) {
    super.update(dt);
    this.knob.target = this.get() ? 1 : 0;
    this.knob.update(dt);
  }
  draw(ctx: CanvasRenderingContext2D, showFocus: boolean) {
    if (!this.visible) return;
    this.withScale(ctx, () => {
      const c = tokens.color;
      panel(ctx, this.x, this.y, this.w, this.h, { radius: tokens.radius.md, shadow: false, fill: c.surface });
      text(ctx, this.name, this.x + 32, this.y + this.h / 2, { align: 'left', size: tokens.size.body });
      const tw = 104;
      const th = 56;
      const tx = this.x + this.w - tw - 24;
      const ty = this.y + (this.h - th) / 2;
      const on = this.knob.value;
      ctx.fillStyle = on > 0.5 ? c.good : c.line;
      roundRect(ctx, tx, ty, tw, th, th / 2);
      ctx.fill();
      ctx.fillStyle = c.text;
      ctx.beginPath();
      ctx.arc(tx + th / 2 + on * (tw - th), ty + th / 2, th / 2 - 6, 0, Math.PI * 2);
      ctx.fill();
      // State as text too: never rely on colour alone.
      text(ctx, this.get() ? 'ON' : 'OFF', tx - 20, this.y + this.h / 2, { align: 'right', size: tokens.size.small, color: c.textDim });
      this.focusRing(ctx, showFocus);
    });
  }
}

// ---- UI layer: input routing + focus -----------------------------------------

export class UILayer {
  widgets: Widget[] = [];
  focusIndex = -1;
  private downOn: Widget | null = null;

  constructor(private game: Game) {}

  add<T extends Widget>(w: T): T {
    this.widgets.push(w);
    return w;
  }
  clear() {
    this.widgets = [];
    this.focusIndex = -1;
  }
  private get focusable() {
    return this.widgets.filter((w) => w.visible && w.enabled);
  }

  focus(w: Widget | null) {
    this.widgets.forEach((x) => (x.focused = false));
    if (!w) return (this.focusIndex = -1);
    w.focused = true;
    this.focusIndex = this.widgets.indexOf(w);
    announce(w.label);
  }
  moveFocus(dir: 1 | -1) {
    const list = this.focusable;
    if (!list.length) return;
    const cur = list.findIndex((w) => w.focused);
    const next = list[(cur + dir + list.length) % list.length];
    this.focus(next);
    this.game.audio.play('ui.move');
  }

  /** Returns true if the pointer event hit a widget (so the game can ignore it). */
  pointerDown(x: number, y: number) {
    const hit = this.hit(x, y);
    this.downOn = hit;
    if (hit) hit.pressed = true;
    return !!hit;
  }
  pointerUp(x: number, y: number) {
    const was = this.downOn;
    this.downOn = null;
    this.widgets.forEach((w) => (w.pressed = false));
    if (was && was.contains(x, y)) {
      this.click(was);
      return true;
    }
    return !!was;
  }
  private click(w: Widget) {
    w.bump();
    this.game.audio.play('ui.click');
    this.game.haptics.play('tick');
    w.activate();
    if (w instanceof Toggle) announce(w.label);
  }
  private hit(x: number, y: number) {
    for (let i = this.widgets.length - 1; i >= 0; i--) {
      const w = this.widgets[i];
      if (w.visible && w.enabled && w.contains(x, y)) return w;
    }
    return null;
  }

  update(dt: number) {
    const input = this.game.input;
    const m = input.mouse;
    for (const w of this.widgets) {
      w.hovered = m.inside && !input.usingKeyboard && w.visible && w.enabled && w.contains(m.x, m.y);
      w.update(dt);
    }
    if (!this.focusable.length) return;
    if (input.pressed('down') || input.pressed('right') || (input.pressed('Tab') && !input.down('ShiftLeft'))) this.moveFocus(1);
    if (input.pressed('up') || input.pressed('left') || (input.pressed('Tab') && input.down('ShiftLeft'))) this.moveFocus(-1);
    if (input.pressed('Enter') || input.pressed('Space')) {
      const f = this.widgets.find((w) => w.focused);
      if (f) this.click(f);
      else this.focus(this.focusable[0]);
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    const showFocus = this.game.input.usingKeyboard;
    for (const w of this.widgets) w.draw(ctx, showFocus);
  }
}

// ---- toasts ------------------------------------------------------------------

interface ToastItem {
  msg: string;
  kind: 'info' | 'good' | 'bad';
  life: number;
  y: Spring;
  a: number;
}

export class Toasts {
  private items: ToastItem[] = [];
  /** Extra distance from the top safe edge (move toasts below a HUD). */
  offsetY = 24;
  constructor(private game: Game) {}

  show(msg: string, kind: ToastItem['kind'] = 'info', seconds = 2.2) {
    if (this.items.length >= 3) this.items.shift();
    this.items.push({ msg, kind, life: seconds, y: new Spring(-120, 0, 300, 22), a: 1 });
    announce(msg);
  }
  update(dt: number) {
    this.items.forEach((t, i) => {
      t.life -= dt;
      t.y.target = i * 92;
      t.y.update(dt);
      t.a = Math.min(1, t.life / 0.25);
    });
    this.items = this.items.filter((t) => t.life > 0);
  }
  draw(ctx: CanvasRenderingContext2D) {
    const top = this.game.safe.top + this.offsetY;
    const c = tokens.color;
    for (const t of this.items) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, t.a);
      ctx.font = font('body', tokens.size.small);
      const w = Math.min(640, ctx.measureText(t.msg).width + 96);
      const x = (720 - w) / 2;
      const y = top + t.y.value;
      panel(ctx, x, y, w, 76, { radius: tokens.radius.pill, fill: c.bgAlt, stroke: c.line });
      ctx.fillStyle = t.kind === 'good' ? c.good : t.kind === 'bad' ? c.bad : c.info;
      ctx.beginPath();
      ctx.arc(x + 38, y + 38, 9, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, t.msg, x + 60, y + 39, { align: 'left', size: tokens.size.small, maxWidth: w - 80 });
      ctx.restore();
    }
  }
}

// ---- screen reader -------------------------------------------------------------

let announcer: HTMLElement | null = null;
/** Speak a short message via the aria-live region in index.html. */
export function announce(msg: string) {
  announcer ??= document.getElementById('announcer');
  if (!announcer) return;
  announcer.textContent = '';
  // Re-set on next frame so repeated messages are re-announced.
  requestAnimationFrame(() => announcer && (announcer.textContent = msg));
}
