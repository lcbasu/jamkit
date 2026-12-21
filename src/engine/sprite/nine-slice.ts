// 9-slice image drawing: corners keep their shape, edges and centre stretch.
// Draws a human-made image only; no paths.

export interface Slice {
  img: HTMLImageElement;
  /** Source inset in image pixels (same on all sides). */
  inset: number;
  /** How large the corners draw, as a multiple of their source size. */
  scale: number;
}

export function nineSlice(ctx: CanvasRenderingContext2D, s: Slice, x: number, y: number, w: number, h: number) {
  const { img, inset: i } = s;
  const sw = img.naturalWidth;
  const sh = img.naturalHeight;
  // Corner size on screen, shrunk if the target is smaller than two corners.
  const d = Math.min(i * s.scale, w / 2, h / 2);
  const mw = sw - 2 * i;
  const mh = sh - 2 * i;
  const dw = w - 2 * d;
  const dh = h - 2 * d;
  // Row by row: top, middle, bottom.
  const rows: [number, number, number, number][] = [
    [0, i, y, d],
    [i, mh, y + d, dh],
    [sh - i, i, y + h - d, d],
  ];
  for (const [sy, sh2, dy, dh2] of rows) {
    if (dh2 <= 0) continue;
    ctx.drawImage(img, 0, sy, i, sh2, x, dy, d, dh2);
    if (dw > 0) ctx.drawImage(img, i, sy, mw, sh2, x + d, dy, dw, dh2);
    ctx.drawImage(img, sw - i, sy, i, sh2, x + w - d, dy, d, dh2);
  }
}

/** Draw an image scaled to fit inside a box, centred. */
export function fitImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement, cx: number, cy: number, maxW: number, maxH: number) {
  const k = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
  const w = img.naturalWidth * k;
  const h = img.naturalHeight * k;
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
}
