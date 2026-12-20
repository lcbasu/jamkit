// Letterboxed, DPR-aware portrait scaling with safe-area support.
// The game always draws in a fixed design space (default 720 x 1280);
// the canvas is scaled to fit the viewport and centred.

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export class Scaler {
  /** Design-space size. */
  readonly width: number;
  readonly height: number;
  /** CSS px per design px. */
  scale = 1;
  /** Device px per design px (scale * dpr). Use this for crisp lines. */
  pixelRatio = 1;
  /** Canvas offset in CSS px inside the viewport. */
  offsetX = 0;
  offsetY = 0;
  /** Safe-area insets in design px, measured relative to the canvas edges. */
  safe: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

  private listeners: Array<() => void> = [];
  private probe: HTMLElement | null;

  constructor(
    private canvas: HTMLCanvasElement,
    width = 720,
    height = 1280,
    private maxDpr = 2, // 3x phones cost 2.25x the fill rate of 2x for little visible gain
  ) {
    this.width = width;
    this.height = height;
    this.probe = document.getElementById('safe-probe');
    const onResize = () => this.resize();
    addEventListener('resize', onResize);
    addEventListener('orientationchange', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    this.resize();
  }

  onResize(fn: () => void) {
    this.listeners.push(fn);
  }

  private readInsets(): Insets {
    if (!this.probe) return { top: 0, right: 0, bottom: 0, left: 0 };
    const cs = getComputedStyle(this.probe);
    return {
      top: parseFloat(cs.top) || 0,
      right: parseFloat(cs.right) || 0,
      bottom: parseFloat(cs.bottom) || 0,
      left: parseFloat(cs.left) || 0,
    };
  }

  resize() {
    const vw = window.visualViewport?.width ?? innerWidth;
    const vh = window.visualViewport?.height ?? innerHeight;
    const scale = Math.min(vw / this.width, vh / this.height);
    const cssW = Math.floor(this.width * scale);
    const cssH = Math.floor(this.height * scale);
    const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);

    this.scale = scale;
    this.pixelRatio = scale * dpr;
    this.offsetX = Math.floor((vw - cssW) / 2);
    this.offsetY = Math.floor((vh - cssH) / 2);

    const c = this.canvas;
    c.style.width = `${cssW}px`;
    c.style.height = `${cssH}px`;
    c.style.left = `${this.offsetX}px`;
    c.style.top = `${this.offsetY}px`;
    const bw = Math.round(cssW * dpr);
    const bh = Math.round(cssH * dpr);
    if (c.width !== bw || c.height !== bh) {
      c.width = bw;
      c.height = bh;
    }

    // Insets overlap the canvas only where the letterbox bar is thinner than the inset.
    const raw = this.readInsets();
    const right = vw - this.offsetX - cssW;
    const bottom = vh - this.offsetY - cssH;
    this.safe = {
      top: Math.max(0, raw.top - this.offsetY) / scale,
      left: Math.max(0, raw.left - this.offsetX) / scale,
      right: Math.max(0, raw.right - right) / scale,
      bottom: Math.max(0, raw.bottom - bottom) / scale,
    };
    for (const fn of this.listeners) fn();
  }

  /** Convert a client (CSS px) point to design-space coordinates. */
  toGame(clientX: number, clientY: number): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: (clientX - r.left) / this.scale, y: (clientY - r.top) / this.scale };
  }
}
