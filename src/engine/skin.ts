// UI skin: how buttons, panels, toggles, focus rings and toast dots look.
// Widgets in ui.ts never draw shapes themselves; they ask the active skin.
//
//   image skin  (engine/sprite/image-skin.ts)   9-slice PNGs from src/assets/ui
//   vector skin (engine/vector/vector-skin.ts)  canvas paths; only in builds whose
//                                               rules profile allows vector art
//
// main.ts installs one at boot. Until then the text-only skin below is used,
// so nothing is drawn but text.

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type DotKind = 'info' | 'good' | 'bad';

export interface WidgetLook {
  pressed: boolean;
  hovered: boolean;
  focused: boolean;
}

export interface Skin {
  readonly name: string;
  /** Colour for text drawn on top of a panel. */
  readonly panelText: string;
  /** Colour for dim text on a panel. */
  readonly panelTextDim: string;
  panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void;
  /** Draws the button body; returns the label colour and how far the face moved down. */
  button(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, v: ButtonVariant, s: WidgetLook): { text: string; dy: number };
  /** Toggle track and knob. on: 0..1 (animated). */
  toggle(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, on: number): void;
  focusRing(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void;
  dot(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, kind: DotKind): void;
}

/** Draws nothing but leaves labels readable. Used before a skin is installed. */
export const textOnlySkin: Skin = {
  name: 'text-only',
  panelText: '#f4f4f8',
  panelTextDim: '#a8a8b8',
  panel() {},
  button(_c, _x, _y, _w, _h, v) {
    return { text: v === 'primary' ? '#ffd23f' : '#f4f4f8', dy: 0 };
  },
  toggle() {},
  focusRing() {},
  dot() {},
};

let current: Skin = textOnlySkin;
export const skin = () => current;
export function setSkin(s: Skin) {
  current = s;
}
