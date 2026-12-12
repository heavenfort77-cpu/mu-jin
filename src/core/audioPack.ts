// Audio clips stored in the page as non-JS data blocks (batch 23a), one per clip:
// <script type="application/octet-stream" data-audio="PACK/KEY">base64 MP3</script>.
// The index holds element references only; a clip's text becomes a JS string only when it
// is about to be decoded, and is dropped after (no 4 MB of base64 in the JS bundle or heap).

export interface ClipSource {
  readonly size: number;
  keys(): readonly string[];
  has(key: string): boolean;
  // MP3 bytes for decodeAudioData, or null when the clip is missing or unreadable.
  bytes(key: string): ArrayBuffer | null;
}

export class DomAudioPack implements ClipSource {
  private readonly els = new Map<string, Element>();
  private readonly list: string[] = [];

  constructor(root: ParentNode, pack: string) {
    const pre = pack + '/';
    for (const el of root.querySelectorAll('script[data-audio]')) {
      const id = el.getAttribute('data-audio');
      if (id === null || !id.startsWith(pre)) continue;
      const key = id.slice(pre.length);
      this.els.set(key, el);
      this.list.push(key);
    }
  }

  get size(): number {
    return this.list.length;
  }

  keys(): readonly string[] {
    return this.list;
  }

  has(key: string): boolean {
    return this.els.has(key);
  }

  bytes(key: string): ArrayBuffer | null {
    const t = this.els.get(key)?.textContent;
    if (t === undefined || t === null || t.length === 0) return null;
    try {
      return bytesOf(t.trim());
    } catch {
      return null;
    }
  }
}

// Audio shipped as files beside index.html (decision 147): DIR/KEY.mp3, fetched when a room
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

// Base64 text to bytes (no fetch: works on file:// and itch).
export function bytesOf(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
