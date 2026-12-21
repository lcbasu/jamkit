// Vector UI skin: rounded-rect buttons, panels and pill toggles drawn with
// canvas paths, styled from tokens.ts. Vector art: see shapes.ts.

import { tokens } from '../tokens';
import type { Skin } from '../skin';
import { panel, roundRect } from './shapes';

export const vectorSkin: Skin = {
  name: 'vector',
  panelText: tokens.color.text,
  panelTextDim: tokens.color.textDim,
  panel(ctx, x, y, w, h) {
    panel(ctx, x, y, w, h);
  },
  button(ctx, x, y, w, h, v, s) {
    const c = tokens.color;
    const r = tokens.radius.md;
    if (v !== 'ghost') {
      // Raised look: darker base offset below the face.
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      roundRect(ctx, x, y + (s.pressed ? 2 : 8), w, h, r);
      ctx.fill();
    }
    const dy = s.pressed ? 4 : 0;
    ctx.fillStyle = v === 'primary' ? c.accent : v === 'secondary' ? c.surfaceHi : 'transparent';
    roundRect(ctx, x, y + dy, w, h, r);
    ctx.fill();
    if (v !== 'primary') {
      ctx.strokeStyle = s.hovered || s.focused ? c.text : c.line;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    return { text: v === 'primary' ? c.accentText : c.text, dy };
  },
  toggle(ctx, x, y, w, h, on) {
    const c = tokens.color;
    ctx.fillStyle = on > 0.5 ? c.good : c.line;
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = c.text;
    ctx.beginPath();
    ctx.arc(x + h / 2 + on * (w - h), y + h / 2, h / 2 - 6, 0, Math.PI * 2);
    ctx.fill();
  },
  focusRing(ctx, x, y, w, h) {
    ctx.save();
    ctx.strokeStyle = tokens.color.focus;
    ctx.lineWidth = 4;
    roundRect(ctx, x - 8, y - 8, w + 16, h + 16, tokens.radius.md + 8);
    ctx.stroke();
    ctx.restore();
  },
  dot(ctx, cx, cy, r, kind) {
    const c = tokens.color;
    ctx.fillStyle = kind === 'good' ? c.good : kind === 'bad' ? c.bad : c.info;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  },
};
