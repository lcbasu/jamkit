// Design tokens: the ONE file to edit when reskinning a game.
// Every UI primitive, scene and the perf HUD reads from here.

export const tokens = {
  color: {
    bg: '#101014',
    bgAlt: '#181820',
    surface: '#22222c',
    surfaceHi: '#2e2e3a',
    line: '#3a3a48',
    text: '#f4f4f8',
    textDim: '#a8a8b8',
    accent: '#ffd23f',
    accentText: '#141414',
    good: '#3ddc97',
    bad: '#ff5d73',
    info: '#5ab0ff',
    focus: '#ffffff',
    scrim: 'rgba(8,8,12,0.72)',
  },
  // Palette for particles and effects; games usually replace this.
  fx: ['#ffd23f', '#ff5d73', '#5ab0ff', '#3ddc97', '#f4f4f8'],
  font: {
    // System stacks render crisp at any DPR and cost 0 bytes.
    // Swap to a bundled webfont with loadFont() in ui.ts.
    display: '800 {size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    body: '600 {size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    mono: '600 {size}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  },
  size: {
    // Sizes are in game pixels (720 x 1280 design space).
    hero: 96,
    title: 64,
    h2: 44,
    body: 32,
    small: 26, // minimum for legibility on a 360 px-wide phone
  },
  radius: { sm: 12, md: 20, lg: 32, pill: 999 },
  space: { xs: 8, sm: 16, md: 24, lg: 40, xl: 64 },
  button: { height: 104, minWidth: 260, padX: 40 }, // >= 44 CSS px touch target at 360 px width
  motion: { fast: 0.12, base: 0.22, slow: 0.4 },
} as const;

export type Tokens = typeof tokens;
export type FontRole = keyof Tokens['font'];

export const font = (role: FontRole, size: number) => tokens.font[role].replace('{size}', String(size));
