// Hollow Knight style camera (decision 47): smooth follow with look-ahead, clamped at room edges.

export class Camera {
  x = 0;
  y = 0;
  prevX = 0;
  prevY = 0;
  viewW: number;
  viewH: number;
  roomW: number;
  roomH: number;
  private look = 0;
  private readonly followLerp: number;
  private readonly lookAheadPx: number;
  private readonly lookLerp: number;
  private readonly biasPx: number;
  private readonly maxScreens: number;

  constructor(
    viewW: number,
    viewH: number,
    cfg: { followLerp: number; lookAheadPx: number; lookAheadLerp: number; verticalBiasPx: number; maxRoomScreens: number },
  ) {
    this.viewW = viewW;
    this.viewH = viewH;
    this.roomW = viewW;
    this.roomH = viewH;
    this.followLerp = cfg.followLerp;
    this.lookAheadPx = cfg.lookAheadPx;
    this.lookLerp = cfg.lookAheadLerp;
    this.biasPx = cfg.verticalBiasPx;
    this.maxScreens = cfg.maxRoomScreens;
  }

  // Room size is capped at maxRoomScreens per axis. Returns false if it had to cap.
  setRoom(w: number, h: number): boolean {
    const mw = this.viewW * this.maxScreens;
    const mh = this.viewH * this.maxScreens;
    this.roomW = Math.max(this.viewW, Math.min(w, mw));
    this.roomH = Math.max(this.viewH, Math.min(h, mh));
    return w <= mw && h <= mh;
  }

  // Batch 141: the view's width changed (load, resize, orientation). The room is set again
  // by the caller; the position is clamped to the new width at once.
  setViewW(w: number): void {
    this.viewW = w;
    if (this.roomW < w) this.roomW = w;
    this.x = this.clampX(this.x);
    this.prevX = this.clampX(this.prevX);
  }

  // @hot
  snap(tx: number, ty: number): void {
    this.look = 0;
    this.x = this.clampX(tx - this.viewW / 2);
    this.y = this.clampY(ty - this.viewH / 2 + this.biasPx);
    this.prevX = this.x;
    this.prevY = this.y;
  }

  // facing: -1 or 1 while moving, 0 while standing. Standing holds the look-ahead where it
  // is: letting it drift back to centre slid the view 90 px after every stop (owner report
  // 2026-12-12, "dragged to the right" after running left).
  follow(tx: number, ty: number, facing: number): void {
    this.prevX = this.x;
    this.prevY = this.y;
    if (facing !== 0) this.look += (facing * this.lookAheadPx - this.look) * this.lookLerp;
    const gx = this.clampX(tx + this.look - this.viewW / 2);
    const gy = this.clampY(ty - this.viewH / 2 + this.biasPx);
    this.x = this.clampX(this.x + (gx - this.x) * this.followLerp);
    this.y = this.clampY(this.y + (gy - this.y) * this.followLerp);
  }

  viewX(alpha: number): number {
    return this.prevX + (this.x - this.prevX) * alpha;
  }

  viewY(alpha: number): number {
    return this.prevY + (this.y - this.prevY) * alpha;
  }

  private clampX(v: number): number {
    const max = this.roomW - this.viewW;
    return v < 0 ? 0 : v > max ? max : v;
  }

  private clampY(v: number): number {
    const max = this.roomH - this.viewH;
    return v < 0 ? 0 : v > max ? max : v;
  }
  // @hot-end
}
