// Fixed pool (rule 26): every object is made once at boot; acquire never allocates or grows.
// A removed object is hidden and reset. An empty pool returns null and counts a miss.

export interface Pooled {
  alive: boolean;
  activeIndex: number;
}

export class Pool<T extends Pooled> {
  readonly capacity: number;
  readonly active: T[];
  count = 0;
  misses = 0;
  private readonly free: T[];
  private freeCount: number;
  private readonly reset: (item: T) => void;

  constructor(capacity: number, make: () => T, reset: (item: T) => void) {
    this.capacity = capacity;
    this.reset = reset;
    this.free = new Array<T>(capacity);
    this.active = new Array<T>(capacity);
    for (let i = 0; i < capacity; i++) {
      const it = make();
      it.alive = false;
      it.activeIndex = -1;
      reset(it);
      this.free[i] = it;
    }
    this.freeCount = capacity;
  }

  // @hot
  acquire(): T | null {
    if (this.freeCount === 0) {
      this.misses++;
      return null;
    }
    this.freeCount--;
    const it = this.free[this.freeCount] as T;
    it.alive = true;
    it.activeIndex = this.count;
    this.active[this.count] = it;
    this.count++;
    return it;
  }

  // Safe while iterating active[] backwards.
  release(it: T): void {
    if (!it.alive) return;
    const i = it.activeIndex;
    const lastIdx = this.count - 1;
    const last = this.active[lastIdx] as T;
    this.active[i] = last;
    last.activeIndex = i;
    this.count = lastIdx;
    it.alive = false;
    it.activeIndex = -1;
    this.reset(it);
    this.free[this.freeCount] = it;
    this.freeCount++;
  }

  releaseAll(): void {
    for (let i = this.count - 1; i >= 0; i--) this.release(this.active[i] as T);
  }
  // @hot-end
}
