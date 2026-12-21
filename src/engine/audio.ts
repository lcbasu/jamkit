// WebAudio manager.
//  - AudioContext is created and resumed on the first user gesture (browsers
//    block audio before that; iOS also needs a silent buffer played).
//  - Buffers are built before unlock (AudioBuffer is context-free), so the
//    first tap plays sound with no decode delay.
//  - SFX voice pooling: per-sound and global voice caps with oldest-voice
//    stealing, a per-sound retrigger cooldown, and pitch/volume variance.
//  - Music: looping tracks on their own bus with smooth crossfades.
//  - Master compressor keeps stacked SFX from clipping.

export interface SoundOptions {
  volume?: number;
  maxVoices?: number; // concurrent copies of this sound
  cooldown?: number; // seconds between retriggers
  pitchVariance?: number; // +/- fraction of playback rate, e.g. 0.08
}

interface SoundDef {
  buffer: AudioBuffer;
  opts: Required<SoundOptions>;
  lastPlayed: number;
  voices: Voice[];
}

interface Voice {
  src: AudioBufferSourceNode;
  gain: GainNode;
  started: number;
  sound: string;
}

export interface PlayOptions {
  volume?: number;
  rate?: number; // playback rate (pitch)
  pan?: number; // -1..1
}

const SAMPLE_RATE = 44100;
const MAX_VOICES = 24;

export class AudioManager {
  ctx: AudioContext | null = null;
  unlocked = false;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private sounds = new Map<string, SoundDef>();
  private music = new Map<string, AudioBuffer>();
  private voices: Voice[] = [];
  private current: { name: string; src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private wantedMusic: { name: string; fade: number } | null = null;
  private sfxOn = true;
  private musicOn = true;
  private unlockListeners: Array<() => void> = [];
  readonly volumes = { master: 0.9, sfx: 1, music: 0.55 };

  constructor() {
    const unlock = () => this.unlock();
    for (const ev of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) {
      addEventListener(ev, unlock, { capture: true, passive: true });
    }
    this.unlockListeners.push(() => {
      for (const ev of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) {
        removeEventListener(ev, unlock, { capture: true });
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else if (this.unlocked) void this.ctx.resume();
    });
  }

  // ---- lifecycle ------------------------------------------------------------

  unlock() {
    try {
      // iOS 17+: play through the silent switch like a game should.
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = 'playback';
    } catch {
      /* not supported */
    }
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor({ latencyHint: 'interactive' });
      this.buildGraph();
    }
    const ctx = this.ctx;
    if (ctx.state !== 'running') void ctx.resume();
    // iOS Safari: a buffer must start inside the gesture to unlock output.
    const silent = ctx.createBufferSource();
    silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    silent.connect(ctx.destination);
    silent.start(0);
    const done = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      this.unlockListeners.forEach((f) => f());
      if (this.wantedMusic) this.playMusic(this.wantedMusic.name, this.wantedMusic.fade);
    };
    if (ctx.state === 'running') done();
    else ctx.addEventListener('statechange', () => ctx.state === 'running' && done(), { once: true });
  }

  private buildGraph() {
    const ctx = this.ctx!;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 8;
    comp.ratio.value = 6;
    comp.attack.value = 0.003;
    comp.release.value = 0.15;
    this.master = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.musicBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    this.master.connect(comp).connect(ctx.destination);
    this.applyVolumes(0);
  }

  private applyVolumes(ramp = 0.08) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const set = (g: GainNode, v: number) => {
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(v, t + ramp);
    };
    set(this.master, this.volumes.master);
    set(this.sfxBus, this.sfxOn ? this.volumes.sfx : 0);
    set(this.musicBus, this.musicOn ? this.volumes.music : 0);
  }

  setSfxEnabled(on: boolean) {
    this.sfxOn = on;
    this.applyVolumes();
  }
  setMusicEnabled(on: boolean) {
    this.musicOn = on;
    this.applyVolumes();
  }
  setVolume(bus: keyof AudioManager['volumes'], v: number) {
    this.volumes[bus] = v;
    this.applyVolumes();
  }

  // ---- loading --------------------------------------------------------------

  /** Wrap raw PCM in an AudioBuffer (works before the context exists). */
  static bufferFrom(pcm: Float32Array, sampleRate = SAMPLE_RATE, channels: Float32Array[] = [pcm]): AudioBuffer {
    const buf = new AudioBuffer({ length: pcm.length, numberOfChannels: channels.length, sampleRate });
    channels.forEach((ch, i) => buf.copyToChannel(ch as Float32Array<ArrayBuffer>, i));
    return buf;
  }

  private def(buffer: AudioBuffer, opts: SoundOptions): SoundDef {
    return {
      buffer,
      lastPlayed: -1,
      voices: [],
      opts: { volume: 1, maxVoices: 4, cooldown: 0.03, pitchVariance: 0, ...opts },
    };
  }

  /** Register a sound from an AudioBuffer (asset file via loadBuffer, or procgen). */
  addBuffer(name: string, buffer: AudioBuffer, opts: SoundOptions = {}) {
    this.sounds.set(name, this.def(buffer, opts));
  }

  /** Fetch + decode an audio file without needing the gesture-gated context. */
  static async loadBuffer(url: string): Promise<AudioBuffer> {
    const data = await (await fetch(url)).arrayBuffer();
    const off = new OfflineAudioContext(2, 1, SAMPLE_RATE);
    return off.decodeAudioData(data);
  }

  addMusic(name: string, buffer: AudioBuffer) {
    this.music.set(name, buffer);
  }

  // ---- playback -------------------------------------------------------------

  has(name: string) {
    return this.sounds.has(name);
  }

  play(name: string, o: PlayOptions = {}): boolean {
    const s = this.sounds.get(name);
    const ctx = this.ctx;
    if (!s || !ctx || !this.unlocked || !this.sfxOn) return false;
    const now = ctx.currentTime;
    if (s.lastPlayed >= 0 && now - s.lastPlayed < s.opts.cooldown) return false;
    s.lastPlayed = now;

    // Voice caps: steal the oldest voice of this sound, then globally.
    s.voices = s.voices.filter((v) => this.voices.includes(v));
    if (s.voices.length >= s.opts.maxVoices) this.stopVoice(s.voices[0]);
    if (this.voices.length >= MAX_VOICES) this.stopVoice(this.voices[0]);

    const src = ctx.createBufferSource();
    src.buffer = s.buffer;
    const pv = s.opts.pitchVariance;
    // Profiles that treat pitch-shifting a recording as editing it (Micro Jam)
    // compile this to a fixed rate of 1.
    if (__PITCH_SHIFT__) src.playbackRate.value = (o.rate ?? 1) * (pv ? 1 + (Math.random() * 2 - 1) * pv : 1);
    const gain = ctx.createGain();
    gain.gain.value = s.opts.volume * (o.volume ?? 1);
    let node: AudioNode = src.connect(gain);
    if (o.pan) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = o.pan;
      node = node.connect(pan);
    }
    node.connect(this.sfxBus);
    const v: Voice = { src, gain, started: now, sound: name };
    src.onended = () => this.removeVoice(v);
    src.start();
    this.voices.push(v);
    s.voices.push(v);
    return true;
  }

  private stopVoice(v: Voice | undefined) {
    if (!v || !this.ctx) return;
    // 10 ms fade avoids a click when stealing.
    const t = this.ctx.currentTime;
    v.gain.gain.setValueAtTime(v.gain.gain.value, t);
    v.gain.gain.linearRampToValueAtTime(0, t + 0.01);
    try {
      v.src.stop(t + 0.012);
    } catch {
      /* already stopped */
    }
    this.removeVoice(v);
  }
  private removeVoice(v: Voice) {
    const i = this.voices.indexOf(v);
    if (i >= 0) this.voices.splice(i, 1);
  }

  /** Start (or crossfade to) a looping track. Safe to call before unlock. */
  playMusic(name: string, fade = 1) {
    this.wantedMusic = { name, fade };
    const ctx = this.ctx;
    const buf = this.music.get(name);
    if (!ctx || !this.unlocked || !buf) return;
    if (this.current?.name === name) return;
    const t = ctx.currentTime;
    const old = this.current;
    if (old) {
      old.gain.gain.cancelScheduledValues(t);
      old.gain.gain.setValueAtTime(old.gain.gain.value, t);
      old.gain.gain.setTargetAtTime(0, t, Math.max(0.01, fade / 3)); // exponential fade-out under the new track
      old.src.stop(t + fade + 0.1);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(1, t + Math.max(0.01, fade));
    src.connect(gain).connect(this.musicBus);
    src.start(t);
    this.current = { name, src, gain };
  }

  stopMusic(fade = 0.6) {
    this.wantedMusic = null;
    const ctx = this.ctx;
    const cur = this.current;
    if (!ctx || !cur) return;
    const t = ctx.currentTime;
    cur.gain.gain.cancelScheduledValues(t);
    cur.gain.gain.setValueAtTime(cur.gain.gain.value, t);
    cur.gain.gain.linearRampToValueAtTime(0, t + fade);
    cur.src.stop(t + fade + 0.05);
    this.current = null;
  }

  get currentMusic() {
    return this.current?.name ?? null;
  }
  get activeVoices() {
    return this.voices.length;
  }
  get state() {
    return this.ctx?.state ?? 'locked';
  }
}
