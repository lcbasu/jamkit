// Namespaced, versioned localStorage with an in-memory fallback.
// itch.io runs games in a cross-origin iframe; Safari (and Chrome with
// third-party cookies blocked) can throw on localStorage access there.
// We never crash: we fall back to memory and report `persistent = false`.

export class Storage<T extends object> {
  readonly persistent: boolean;
  private mem = new Map<string, string>();
  private data: T;

  constructor(
    private namespace: string,
    private defaults: T,
    private version = 1,
  ) {
    this.persistent = Storage.probe();
    this.data = this.load();
  }

  static probe(): boolean {
    try {
      const k = '__jamkit_probe__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch {
      return false;
    }
  }

  private get key() {
    return `${this.namespace}:v${this.version}`;
  }

  private read(): string | null {
    if (!this.persistent) return this.mem.get(this.key) ?? null;
    try {
      return localStorage.getItem(this.key);
    } catch {
      return this.mem.get(this.key) ?? null;
    }
  }

  private load(): T {
    try {
      const raw = this.read();
      if (!raw) return structuredClone(this.defaults);
      // Merge so new fields added mid-jam get their defaults.
      return { ...structuredClone(this.defaults), ...JSON.parse(raw) };
    } catch {
      return structuredClone(this.defaults);
    }
  }

  get<K extends keyof T>(k: K): T[K] {
    return this.data[k];
  }
  set<K extends keyof T>(k: K, v: T[K]) {
    this.data[k] = v;
    this.save();
  }
  patch(p: Partial<T>) {
    Object.assign(this.data, p);
    this.save();
  }
  all(): Readonly<T> {
    return this.data;
  }
  reset() {
    this.data = structuredClone(this.defaults);
    this.save();
  }

  private save() {
    const raw = JSON.stringify(this.data);
    this.mem.set(this.key, raw);
    if (!this.persistent) return;
    try {
      localStorage.setItem(this.key, raw);
    } catch {
      /* quota or privacy mode: memory copy still works this session */
    }
  }
}

export interface SaveData {
  best: number;
  plays: number;
  /** Free-form slot for game-specific progress. */
  extra: Record<string, unknown>;
}

export class SaveGame extends Storage<SaveData> {
  constructor(gameId: string) {
    super(`${gameId}:save`, { best: 0, plays: 0, extra: {} });
  }
  /** Records a finished run. Returns true if it is a new high score. */
  submitScore(score: number): boolean {
    this.patch({ plays: this.get('plays') + 1 });
    if (score > this.get('best')) {
      this.set('best', score);
      return true;
    }
    return false;
  }
}
