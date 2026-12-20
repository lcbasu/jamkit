// Vibration API wrapper. Supported on Android browsers; iOS Safari has no
// Vibration API, so calls are silently ignored there. Respects settings.

export type HapticKind = 'tick' | 'light' | 'medium' | 'heavy' | 'success' | 'fail';

const PATTERNS: Record<HapticKind, number | number[]> = {
  tick: 8,
  light: 15,
  medium: 30,
  heavy: 60,
  success: [20, 40, 30],
  fail: [60, 50, 60],
};

export class Haptics {
  enabled = true;
  readonly supported = typeof navigator !== 'undefined' && 'vibrate' in navigator;
  private last = 0;

  play(kind: HapticKind | number | number[] = 'light') {
    if (!this.enabled || !this.supported) return;
    const now = performance.now();
    if (now - this.last < 30) return; // avoid buzz spam on rapid events
    this.last = now;
    try {
      navigator.vibrate(typeof kind === 'string' ? PATTERNS[kind] : kind);
    } catch {
      /* some iframes block vibration via permissions policy */
    }
  }
  stop() {
    if (this.supported) navigator.vibrate(0);
  }
}
