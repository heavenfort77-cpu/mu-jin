// Audio shipped as files beside index.html (decisions 147, 153): DIR/KEY.mp3, fetched when a room
// asks for it, retried once. Served over http (itch); a page opened from file:// gets none.
export interface AsyncClipSource {
  readonly size: number;
  has(key: string): boolean;
  // MP3 bytes; rejects when the file cannot be fetched after the retry.
  load(key: string): Promise<ArrayBuffer>;
}

export class FetchAudioPack implements AsyncClipSource {
  private readonly set: Set<string>;
  fetches = 0;
  failures = 0;

  constructor(
    private readonly dir: string,
    keys: readonly string[],
  ) {
    this.set = new Set(keys);
  }

  get size(): number {
    return this.set.size;
  }

  has(key: string): boolean {
    return this.set.has(key);
  }

  async load(key: string): Promise<ArrayBuffer> {
    for (let attempt = 0; attempt < 2; attempt++) {
      this.fetches++;
      try {
        const r = await fetch(`${this.dir}/${key}.mp3`);
        if (r.ok) return await r.arrayBuffer();
      } catch {
        // Network error: the retry, then the caller's fallback (silence).
      }
    }
    this.failures++;
    throw new Error('audio file unavailable: ' + key);
  }
}
