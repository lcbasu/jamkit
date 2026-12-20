// Player settings, persisted. Subscribe to react to changes (audio, shake).

import { Storage } from './storage';

export interface SettingsData {
  sound: boolean;
  music: boolean;
  haptics: boolean;
  reducedMotion: boolean;
  perfHud: boolean;
}

type Listener = (s: Readonly<SettingsData>) => void;

export class Settings {
  private store: Storage<SettingsData>;
  private listeners: Listener[] = [];

  constructor(gameId: string) {
    const prefersReduced = matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.store = new Storage<SettingsData>(`${gameId}:settings`, {
      sound: true,
      music: true,
      haptics: true,
      reducedMotion: prefersReduced,
      perfHud: false,
    });
    // `?perf` in the URL forces the HUD on for a session (handy on device).
    if (new URLSearchParams(location.search).has('perf')) this.store.set('perfHud', true);
  }

  get<K extends keyof SettingsData>(k: K) {
    return this.store.get(k);
  }
  set<K extends keyof SettingsData>(k: K, v: SettingsData[K]) {
    this.store.set(k, v);
    this.listeners.forEach((fn) => fn(this.store.all()));
  }
  toggle(k: keyof SettingsData) {
    this.set(k, !this.get(k));
    return this.get(k);
  }
  subscribe(fn: Listener) {
    this.listeners.push(fn);
    fn(this.store.all());
    return () => (this.listeners = this.listeners.filter((l) => l !== fn));
  }
  get persistent() {
    return this.store.persistent;
  }
}
