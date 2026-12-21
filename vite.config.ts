import { defineConfig, type Plugin } from 'vite';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';

// `npm run build`      -> jam build (demo compiled out; procgen only if the profile allows)
// `npm run build:demo` -> showcase build with the demo scene and procgen audio

const config = JSON.parse(readFileSync(new URL('./jamkit.config.json', import.meta.url), 'utf8'));
const profiles = JSON.parse(readFileSync(new URL('./rules/profiles.json', import.meta.url), 'utf8'));
const profileId: string = process.env.JAM_PROFILE || config.profile || 'strict';
const profile = profiles[profileId] ?? {};

/** Image skin defaults; override any key in jamkit.config.json "skin". */
const SKIN_DEFAULTS = {
  inset: 16,
  scale: 1.5,
  primaryText: '#3a2a00',
  secondaryText: '#22222c',
  ghostText: '#f4f4f8',
  panelText: '#22222c',
  panelTextDim: '#55556a',
  pressDepth: 6,
};

/** Records every source module that ended up in the bundle, for the rules check. */
function bundleReport(outFile: string): Plugin {
  return {
    name: 'jamkit-bundle-report',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const modules = new Set<string>();
      for (const chunk of Object.values(bundle)) {
        if (chunk.type === 'chunk') for (const id of Object.keys(chunk.modules)) modules.add(relative(process.cwd(), id));
      }
      mkdirSync('build', { recursive: true });
      writeFileSync(outFile, JSON.stringify([...modules].sort(), null, 2));
    },
  };
}

export default defineConfig(({ mode }) => {
  const demo = mode === 'demo';
  return {
    // Relative asset paths: itch.io serves the zip from a nested CDN path.
    base: './',
    define: {
      __DEMO__: JSON.stringify(demo),
      __PROCGEN_AUDIO__: JSON.stringify(demo || !!config.features?.procgenAudio),
      // The demo build is a showcase, never a jam entry: it keeps vector art and pitch variance.
      __VECTOR_ART__: JSON.stringify(demo || (profile.vectorArt === true && config.features?.vectorArt !== false)),
      __PITCH_SHIFT__: JSON.stringify(demo || profile.pitchShift !== false),
      __SKIN__: JSON.stringify({ ...SKIN_DEFAULTS, ...(config.skin ?? {}) }),
      __GAME_ID__: JSON.stringify(config.gameId ?? 'jamkit-game'),
      __GAME_TITLE__: JSON.stringify(config.title ?? 'Untitled'),
    },
    plugins: [bundleReport(demo ? 'build/bundle-modules.demo.json' : 'build/bundle-modules.json')],
    build: {
      target: 'es2020',
      assetsInlineLimit: 4096,
      reportCompressedSize: true,
      sourcemap: false,
    },
    server: { host: true },
    preview: { host: true },
  };
});
