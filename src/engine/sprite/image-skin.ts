// Image UI skin: every widget is a human-made PNG from src/assets/ui, drawn
// with 9-slice scaling. Works under every rules profile, including no-AI-art
// jams (Micro Jam), because nothing is drawn with code-generated shapes.
//
// File names are fixed roles (see UI_ROLES). `npm run skin -- kenney-ui`
// installs a CC0 set by Kenney; replace the PNGs to reskin.

import type { Assets } from '../assets';
import type { Skin } from '../skin';
import { nineSlice, fitImage, type Slice } from './nine-slice';

export const UI_ROLES = [
  'button-primary',
  'button-primary-pressed',
  'button-secondary',
  'button-secondary-pressed',
  'panel',
  'toggle-off',
  'toggle-on',
  'toggle-knob',
  'focus',
  'dot-info',
  'dot-good',
  'dot-bad',
  'particle',
] as const;
export type UIRole = (typeof UI_ROLES)[number];

export interface ImageSkinOptions {
  /** 9-slice inset in source pixels. */
  inset: number;
  /** Corner scale on screen. */
  scale: number;
  primaryText: string;
  secondaryText: string;
  ghostText: string;
  panelText: string;
  panelTextDim: string;
  /** Face moves down this far when pressed (design px). */
  pressDepth: number;
}

export const missingUIRoles = (assets: Assets) => UI_ROLES.filter((r) => !assets.has(`ui/${r}.png`));

export function imageSkin(assets: Assets, o: ImageSkinOptions): Skin {
  const img = (r: UIRole) => assets.image(`ui/${r}.png`);
  const sl = (r: UIRole): Slice => ({ img: img(r), inset: o.inset, scale: o.scale });
  const s = {
    primary: sl('button-primary'),
    primaryDown: sl('button-primary-pressed'),
    secondary: sl('button-secondary'),
    secondaryDown: sl('button-secondary-pressed'),
    panel: sl('panel'),
    focus: sl('focus'),
  };
  const off = img('toggle-off');
  const on = img('toggle-on');
  const knob = img('toggle-knob');
  const dots = { info: img('dot-info'), good: img('dot-good'), bad: img('dot-bad') };
  return {
    name: 'image',
    panelText: o.panelText,
    panelTextDim: o.panelTextDim,
    panel(ctx, x, y, w, h) {
      nineSlice(ctx, s.panel, x, y, w, h);
    },
    button(ctx, x, y, w, h, v, st) {
      if (v === 'ghost') return { text: o.ghostText, dy: 0 };
      const up = v === 'primary' ? s.primary : s.secondary;
      const down = v === 'primary' ? s.primaryDown : s.secondaryDown;
      const dy = st.pressed ? o.pressDepth : 0;
      nineSlice(ctx, st.pressed ? down : up, x, y + dy, w, h - dy);
      return { text: v === 'primary' ? o.primaryText : o.secondaryText, dy: dy / 2 };
    },
    toggle(ctx, x, y, w, h, t) {
      // Track: end caps keep their shape (9-slice with inset = half its height).
      const track = t > 0.5 ? on : off;
      const th = Math.max(10, h * 0.36);
      const cap = track.naturalHeight / 2;
      nineSlice(ctx, { img: track, inset: cap, scale: th / track.naturalHeight }, x, y + (h - th) / 2, w, th);
      fitImage(ctx, knob, x + h / 2 + t * (w - h), y + h / 2, h * 0.8, h * 0.8);
    },
    focusRing(ctx, x, y, w, h) {
      nineSlice(ctx, s.focus, x - 10, y - 10, w + 20, h + 20);
    },
    dot(ctx, cx, cy, r, kind) {
      ctx.drawImage(dots[kind], cx - r, cy - r, r * 2, r * 2);
    },
  };
}
