// Unified input: Pointer Events (touch, mouse, pen) + keyboard, with
// gesture recognition (tap, double-tap, hold, drag, swipe) and named actions.
//
// Two ways to consume:
//   1. Polling, once per frame:  input.pressed('jump'), input.down('left'), input.taps
//   2. Events:                   input.on('swipe', e => ...)
// Per-frame state is cleared by Game after each update.

import type { Scaler } from './scale';

export type SwipeDir = 'up' | 'down' | 'left' | 'right';

export interface PointerInfo {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  startTime: number;
  type: string;
  held: boolean;
  dragging: boolean;
}

export interface GestureEvent {
  x: number;
  y: number;
  pointer: PointerInfo;
}
export interface SwipeEvent extends GestureEvent {
  dir: SwipeDir;
  dx: number;
  dy: number;
  velocity: number; // design px per second
}
export interface DragEvent extends GestureEvent {
  dx: number; // delta since last drag event
  dy: number;
  totalX: number;
  totalY: number;
}

export interface InputEventMap {
  down: GestureEvent;
  up: GestureEvent;
  tap: GestureEvent;
  doubletap: GestureEvent;
  hold: GestureEvent;
  dragstart: DragEvent;
  drag: DragEvent;
  dragend: DragEvent;
  swipe: SwipeEvent;
  key: { code: string; down: boolean };
}
type Handler<K extends keyof InputEventMap> = (e: InputEventMap[K]) => void;

export interface GestureConfig {
  tapMaxMs: number;
  tapMaxMove: number; // design px
  doubleTapMs: number;
  holdMs: number;
  dragThreshold: number;
  swipeMinDist: number;
  swipeMinVelocity: number; // design px / s
}

const DEFAULT_BINDINGS: Record<string, string[]> = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  confirm: ['Enter', 'Space'],
  back: ['Escape', 'Backspace'],
  pause: ['Escape', 'KeyP'],
  primary: ['Space', 'KeyZ', 'KeyJ'],
  secondary: ['KeyX', 'KeyK', 'ShiftLeft'],
};

export class Input {
  readonly pointers = new Map<number, PointerInfo>();
  /** Most recent pointer position in design space (mouse hover included). */
  readonly mouse = { x: -1, y: -1, inside: false };
  /** Taps this frame (poll-friendly). */
  taps: GestureEvent[] = [];
  swipes: SwipeEvent[] = [];
  /** True if the last interaction was keyboard (UI shows focus rings). */
  usingKeyboard = false;
  enabled = true;
  /** Increments once per DOM input event; lets the scene stack ignore stale handlers. */
  seq = 0;

  cfg: GestureConfig = {
    tapMaxMs: 250,
    tapMaxMove: 24,
    doubleTapMs: 300,
    holdMs: 450,
    dragThreshold: 14,
    swipeMinDist: 70,
    swipeMinVelocity: 600,
  };

  private bindings: Record<string, string[]> = structuredClone(DEFAULT_BINDINGS);
  private keysDown = new Set<string>();
  private keysPressed = new Set<string>();
  private keysReleased = new Set<string>();
  private handlers: { [K in keyof InputEventMap]?: Handler<K>[] } = {};
  private lastTap = { t: 0, x: 0, y: 0 };
  private dragLast = new Map<number, { x: number; y: number }>();
  private samples = new Map<number, Array<{ x: number; y: number; t: number }>>();

  constructor(
    private el: HTMLElement,
    private scaler: Scaler,
  ) {
    const opts = { passive: false } as const;
    el.addEventListener('pointerdown', this.onDown, opts);
    addEventListener('pointermove', this.onMove, opts);
    addEventListener('pointerup', this.onUp, opts);
    addEventListener('pointercancel', this.onCancel, opts);
    el.addEventListener('pointerleave', () => (this.mouse.inside = false));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', this.onKeyDown);
    addEventListener('keyup', this.onKeyUp);
    addEventListener('blur', () => this.reset());
  }

  // ---- actions -------------------------------------------------------------

  bind(action: string, codes: string[]) {
    this.bindings[action] = codes;
  }
  /** Held this frame. Accepts an action name or a raw KeyboardEvent.code. */
  down(action: string) {
    return this.any(action, this.keysDown);
  }
  /** Went down this frame. */
  pressed(action: string) {
    return this.any(action, this.keysPressed);
  }
  released(action: string) {
    return this.any(action, this.keysReleased);
  }
  /** -1..1 axis from two actions, e.g. axis('left','right'). */
  axis(neg: string, pos: string) {
    return (this.down(pos) ? 1 : 0) - (this.down(neg) ? 1 : 0);
  }
  private any(action: string, set: Set<string>) {
    const codes = this.bindings[action];
    if (!codes) return set.has(action);
    for (const c of codes) if (set.has(c)) return true;
    return false;
  }

  // ---- events ---------------------------------------------------------------

  on<K extends keyof InputEventMap>(type: K, fn: Handler<K>): () => void {
    const list = (this.handlers[type] ??= []) as Handler<K>[];
    list.push(fn);
    return () => {
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    };
  }
  /** Remove one handler (or call the function returned by on()). */
  off<K extends keyof InputEventMap>(type: K, fn: Handler<K>) {
    const list = this.handlers[type] as Handler<K>[] | undefined;
    const i = list?.indexOf(fn) ?? -1;
    if (list && i >= 0) list.splice(i, 1);
  }
  /** Last recognised gesture, for debugging and tests (e.g. "swipe:left"). */
  lastGesture = '';

  private emit<K extends keyof InputEventMap>(type: K, e: InputEventMap[K]) {
    if (!this.enabled) return;
    if (type === 'tap' || type === 'doubletap' || type === 'hold' || type === 'dragstart' || type === 'swipe')
      this.lastGesture = type === 'swipe' ? `swipe:${(e as SwipeEvent).dir}` : type;
    const list = this.handlers[type] as Handler<K>[] | undefined;
    if (list) for (const fn of list.slice()) fn(e);
  }

  // ---- frame lifecycle ------------------------------------------------------

  /** Called by Game every frame before update: fires hold gestures. */
  poll(now: number) {
    for (const p of this.pointers.values()) {
      if (!p.held && !p.dragging && now - p.startTime >= this.cfg.holdMs) {
        p.held = true;
        this.emit('hold', { x: p.x, y: p.y, pointer: p });
      }
    }
  }
  /** Called by Game after update. */
  endFrame() {
    this.keysPressed.clear();
    this.keysReleased.clear();
    this.taps.length = 0;
    this.swipes.length = 0;
  }
  reset() {
    this.keysDown.clear();
    this.pointers.clear();
    this.dragLast.clear();
    this.samples.clear();
  }

  // ---- DOM handlers ---------------------------------------------------------

  private onDown = (e: PointerEvent) => {
    this.seq++;
    e.preventDefault();
    this.el.focus({ preventScroll: true });
    this.usingKeyboard = false;
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic events cannot be captured */
    }
    const { x, y } = this.scaler.toGame(e.clientX, e.clientY);
    const p: PointerInfo = {
      id: e.pointerId,
      x,
      y,
      startX: x,
      startY: y,
      startTime: performance.now(),
      type: e.pointerType,
      held: false,
      dragging: false,
    };
    this.pointers.set(e.pointerId, p);
    this.samples.set(e.pointerId, [{ x, y, t: p.startTime }]);
    this.mouse.x = x;
    this.mouse.y = y;
    this.emit('down', { x, y, pointer: p });
  };

  private onMove = (e: PointerEvent) => {
    this.seq++;
    const { x, y } = this.scaler.toGame(e.clientX, e.clientY);
    this.mouse.x = x;
    this.mouse.y = y;
    this.mouse.inside = x >= 0 && y >= 0 && x <= this.scaler.width && y <= this.scaler.height;
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    p.x = x;
    p.y = y;
    const s = this.samples.get(e.pointerId)!;
    s.push({ x, y, t: performance.now() });
    if (s.length > 8) s.shift();

    const tx = x - p.startX;
    const ty = y - p.startY;
    if (!p.dragging && Math.hypot(tx, ty) > this.cfg.dragThreshold) {
      p.dragging = true;
      this.dragLast.set(p.id, { x, y });
      this.emit('dragstart', { x, y, pointer: p, dx: tx, dy: ty, totalX: tx, totalY: ty });
    } else if (p.dragging) {
      const last = this.dragLast.get(p.id)!;
      this.emit('drag', { x, y, pointer: p, dx: x - last.x, dy: y - last.y, totalX: tx, totalY: ty });
      last.x = x;
      last.y = y;
    }
  };

  private onUp = (e: PointerEvent) => {
    this.seq++;
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    const now = performance.now();
    const { x, y } = this.scaler.toGame(e.clientX, e.clientY);
    p.x = x;
    p.y = y;
    const tx = x - p.startX;
    const ty = y - p.startY;
    const elapsed = now - p.startTime;
    this.emit('up', { x, y, pointer: p });

    if (p.dragging) {
      this.emit('dragend', { x, y, pointer: p, dx: 0, dy: 0, totalX: tx, totalY: ty });
    }

    // Swipe: velocity over the last ~100 ms, not the whole gesture.
    const s = this.samples.get(e.pointerId) ?? [];
    const ref = s.find((q) => now - q.t <= 100) ?? s[0];
    if (ref) {
      const vx = ((x - ref.x) / Math.max(1, now - ref.t)) * 1000;
      const vy = ((y - ref.y) / Math.max(1, now - ref.t)) * 1000;
      const v = Math.hypot(vx, vy);
      if (Math.hypot(tx, ty) >= this.cfg.swipeMinDist && v >= this.cfg.swipeMinVelocity) {
        const dir: SwipeDir =
          Math.abs(tx) > Math.abs(ty) ? (tx > 0 ? 'right' : 'left') : ty > 0 ? 'down' : 'up';
        const ev: SwipeEvent = { x, y, pointer: p, dir, dx: tx, dy: ty, velocity: v };
        this.swipes.push(ev);
        this.emit('swipe', ev);
      }
    }

    if (!p.dragging && !p.held && elapsed <= this.cfg.tapMaxMs && Math.hypot(tx, ty) <= this.cfg.tapMaxMove) {
      const ev = { x, y, pointer: p };
      this.taps.push(ev);
      this.emit('tap', ev);
      if (now - this.lastTap.t <= this.cfg.doubleTapMs && Math.hypot(x - this.lastTap.x, y - this.lastTap.y) < 60) {
        this.emit('doubletap', ev);
        this.lastTap.t = 0;
      } else {
        this.lastTap = { t: now, x, y };
      }
    }
    this.pointers.delete(e.pointerId);
    this.samples.delete(e.pointerId);
    this.dragLast.delete(e.pointerId);
  };

  private onCancel = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    this.samples.delete(e.pointerId);
    this.dragLast.delete(e.pointerId);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.seq++;
    // Stop the itch.io page from scrolling on arrows/space.
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    this.usingKeyboard = true;
    if (e.repeat) return;
    this.keysDown.add(e.code);
    this.keysPressed.add(e.code);
    this.emit('key', { code: e.code, down: true });
  };
  private onKeyUp = (e: KeyboardEvent) => {
    this.seq++;
    this.keysDown.delete(e.code);
    this.keysReleased.add(e.code);
    this.emit('key', { code: e.code, down: false });
  };
}
