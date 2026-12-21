// Asset loading for human-made / licensed files in src/assets.
// Vite fingerprints each file into the build; credits.json must list every
// file (enforced by scripts/check-rules.mjs, which also writes CREDITS.txt).

import { AudioManager } from './audio';

const urls = import.meta.glob('../assets/**/*.{png,webp,jpg,jpeg,gif,svg,ogg,mp3,wav,m4a,ttf,otf,woff,woff2}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const AUDIO = /\.(ogg|mp3|wav|m4a)$/i;
const IMAGE = /\.(png|webp|jpe?g|gif|svg)$/i;

/** Path relative to src/assets, e.g. "img/hero.png". */
const key = (globPath: string) => globPath.replace('../assets/', '');

export class Assets {
  private images = new Map<string, HTMLImageElement>();
  loaded = 0;
  total = 0;

  /** True if the file exists in src/assets (loaded or not). */
  has(path: string): boolean {
    return `../assets/${path}` in urls;
  }
  url(path: string): string | undefined {
    return urls[`../assets/${path}`];
  }
  list() {
    return Object.keys(urls).map(key);
  }

  image(path: string): HTMLImageElement {
    const img = this.images.get(path);
    if (!img) throw new Error(`Image not loaded: ${path} (is it in src/assets?)`);
    return img;
  }

  /**
   * Preload every image and sound. Sounds under audio/ register by file name
   * (audio/ui.click.ogg -> "ui.click"); audio/music/* register as music.
   */
  async loadAll(audio: AudioManager, onProgress?: (p: number) => void) {
    const entries = Object.entries(urls).filter(([p]) => AUDIO.test(p) || IMAGE.test(p));
    this.total = entries.length;
    await Promise.all(
      entries.map(async ([p, url]) => {
        const k = key(p);
        try {
          if (IMAGE.test(p)) {
            const img = new Image();
            img.decoding = 'async';
            img.src = url;
            await img.decode();
            this.images.set(k, img);
          } else {
            const buf = await AudioManager.loadBuffer(url);
            const name = k.split('/').pop()!.replace(AUDIO, '');
            if (k.startsWith('audio/music/')) audio.addMusic(name, buf);
            else audio.addBuffer(name, buf, { pitchVariance: __PITCH_SHIFT__ ? 0.04 : 0 });
          }
        } catch (err) {
          console.warn(`[jamkit] failed to load ${k}`, err);
        }
        this.loaded++;
        onProgress?.(this.loaded / Math.max(1, this.total));
      }),
    );
  }
}
