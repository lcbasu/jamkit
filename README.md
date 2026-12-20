# jamkit

**Play the demo:** https://jamkit-demo.pages.dev (works on phones; best in portrait)


A content-free HTML5 game-jam starter kit, so jam time goes into the game instead of plumbing. You get a portrait 720×1280 canvas that works in itch.io's iframe on phones and desktops, touch, mouse and keyboard input, a game-feel ("juice") toolkit, a WebAudio manager, accessible UI widgets, a scene flow with save data, and a build that checks the jam's rules and outputs an itch-ready zip.

![30-second demo scene](docs/media/demo.gif)

*The demo scene above is excluded from jam builds. It is compiled out unless you run `npm run build:demo`.*

| | |
|---|---|
| Jam build | **46 KB JS (16 KB gzip), 18 KB zip** with no assets |
| Stack | Vite 8 + TypeScript, Canvas 2D, no engine, no runtime dependencies |
| Tested | Playwright on Pixel 7 (touch) and desktop Chrome, including a cross-origin iframe like itch's embed |
| Licence | MIT |

## Quick start

```bash
npm install
npm run dev          # game at http://localhost:5173 (and on your LAN, to test on a phone)
npm run dev:demo     # the 30-second feature tour
npm run zip          # typecheck + rules check + build -> build/<gameId>-html5.zip
npm test             # zip + demo build + Playwright (phone + desktop)
npm run capture      # itch screenshots, 630x500 cover and GIF (needs ffmpeg)
```

Per game: set `gameId`, `title` and `profile` in [`jamkit.config.json`](jamkit.config.json), reskin in [`src/engine/tokens.ts`](src/engine/tokens.ts), and write the game in [`src/scenes/play.ts`](src/scenes/play.ts).

The jam-day run sheet is [`docs/jam-day-checklist.html`](docs/jam-day-checklist.html). It covers itch page setup, the "played in the browser" settings, the private-window test and capture.

## Jam rules profiles

Jam rules differ. Micro Jam bans generative AI for art and audio, including AI-written code that procedurally generates assets. One MEAT on MARS track bans AI art. Slapjam allows AI tools. `npm run build` enforces the profile named in `jamkit.config.json` (defined in [`rules/profiles.json`](rules/profiles.json)):

| Profile | Procgen audio module | Assets |
|---|---|---|
| `strict` (default) | refused | human-made, licence listed |
| `microjam` | refused | human-made, CC0 / CC-BY / OFL / own |
| `meatonmars-no-ai-art` | refused until audio rules are confirmed | human-made |
| `slapjam` | allowed | any listed licence |

The build fails when:

- the config enables a feature the profile forbids;
- a file in `src/assets` has no entry in `src/assets/credits.json`;
- a licence is not on the profile's list;
- a CC-BY asset is missing its author or source;
- a no-AI profile meets an asset that is not marked `humanMade`;
- the bundle contains `src/procgen/**` or `src/demo/**` code. This is checked from the real module list Vite emits, not by string matching.

It writes `CREDITS.txt` into the zip and `build/itch-credits.html` for the itch description.

**Assets:** under no-AI rules, use human-made CC0 packs or your own work. [Kenney](https://kenney.nl/assets) assets are CC0 and need no attribution ([kenney.nl/support](https://kenney.nl/support)). Drop files into `src/assets/audio` (registered by file name, e.g. `ui.click.ogg` becomes `"ui.click"`) or `src/assets/img`, then add a credits entry:

```json
{ "file": "audio/ui.click.ogg", "title": "Interface Sounds: click_001", "author": "Kenney",
  "source": "https://kenney.nl/assets/interface-sounds", "license": "CC0-1.0", "humanMade": true }
```

The check proves that every file is declared. It cannot prove a declaration is true, so check each pack's licence page yourself.

## What's in the box

| Area | Module | Highlights |
|---|---|---|
| Scaling | `engine/scale.ts` | 720×1280 design space, letterboxed, DPR-crisp (capped at 2×), `env(safe-area-inset-*)` mapped into game pixels, `visualViewport` aware |
| Input | `engine/input.ts` | Pointer Events (touch/mouse/pen), tap / double-tap / hold / drag / swipe with velocity, named key actions and axes, both polling and events |
| Juice | `engine/juice.ts`, `camera.ts`, `particles.ts`, `tween.ts` | Trauma-based shake, hit-stop, springs, squash & stretch, flash, camera follow with dead-zone, zoom and bounds, pooled struct-of-arrays particles (2,500), 31 easings, tweens with yoyo, repeat and promises, timers |
| Flow | `engine/scene.ts`, `scenes/*` | Scene stack with fades: title, play, pause (overlay), results, settings. Auto-pause on blur. Input never leaks between scenes |
| Save | `engine/storage.ts`, `settings.ts` | Namespaced, versioned localStorage with a memory fallback when itch's iframe blocks storage. High score, play count, free-form slot. Sound, music, vibration, reduced-motion and HUD toggles |
| Audio | `engine/audio.ts` | Unlocks on first gesture (iOS silent buffer, `audioSession` playback), SFX voice pooling with per-sound and global caps, cooldown and pitch variance, music crossfade, master compressor, suspends when hidden |
| Procgen (optional) | `procgen/sfxr.ts`, `procgen/music.ts` | sfxr-style SFX synth with 9 presets, plus a seeded loop generator. **Off by default**, compiled out unless the profile allows it |
| UI | `engine/ui.ts`, `tokens.ts` | Buttons, toggles, panels, toasts, text wrap. Keyboard focus with visible rings, 8 px hit slop, ≥44 CSS px targets, state shown as text as well as colour, screen-reader announcements through `aria-live`. One tokens file reskins everything |
| Perf | `engine/perf.ts` | HUD with FPS, frame-time graph against the 16.7 ms line, CPU ms and custom counters. Toggle with `` ` ``, F3, settings, or `?perf` |
| Haptics | `engine/haptics.ts` | Vibration API patterns. iOS has no Vibration API, so calls are silently ignored there |

## Why no engine

Phaser or Pixi would add hundreds of KB (moderate confidence: Phaser 3's minified build is around 1 MB) and their own scene, input and loader conventions. A portrait jam game needs a canvas, input, tweens, particles, audio and menus. jamkit covers those in 46 KB, with every line readable during a 48-hour jam. Canvas 2D handles thousands of sprites at 60 fps on mid-range phones. If a game needs WebGL batching (tens of thousands of sprites, shaders), drop Pixi into `PlayScene` and keep the rest of the kit.

## Starting-point declaration

Many jams require that work is made during the jam and that any template is declared. jamkit has no game-specific art, audio, story or mechanics. Paste this (also in [`DECLARATION.txt`](DECLARATION.txt), and auto-included in `CREDITS.txt` and `build/itch-credits.html`):

> This game was built on jamkit v1.0.0 (https://github.com/lcbasu/jamkit, MIT licence), a generic, content-free HTML5 starter template that Lokesh Basu published on 20 December 2026, before the jam began. jamkit supplies only reusable plumbing: canvas scaling, touch/mouse/keyboard input, tweening, particles, screen shake, a camera, a scene manager, save data, settings, a WebAudio player and generic menu widgets (buttons, toggles, toasts). It contains no game-specific art, audio, story, characters, levels or mechanics. The template's code was written with AI coding assistance (Claude); it ships no AI-generated art or audio, and its optional procedural-audio module is switched off in this build unless the jam's rules allow it. Everything specific to this game (the concept, mechanics, art, sound, music and writing) was made during the jam.

## Licence

MIT © 2026 Lokesh Basu
