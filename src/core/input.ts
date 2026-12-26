// Input: desktop keys (master), a floating stick for the left thumb and a
// right-thumb diamond on touch (decisions 49-50). Presses are queued so a tap
// shorter than one logic step is never lost.

import { CONFIG, str } from '../config';
import { isButton, isTextField, make, setFlag, setTranslate } from './dom';

export const A = {
  Left: 0,
  Right: 1,
  Up: 2,
  Down: 3,
  Jump: 4,
  Slash: 5,
  Ability: 6,
  Heal: 7,
  Pause: 8,
} as const;
export const ACTION_COUNT = 9;

const KEYMAP: Record<string, number> = {
  KeyA: A.Left,
  ArrowLeft: A.Left,
  KeyD: A.Right,
  ArrowRight: A.Right,
  KeyW: A.Up,
  ArrowUp: A.Up,
  KeyS: A.Down,
  ArrowDown: A.Down,
  Space: A.Jump,
  KeyJ: A.Slash,
  KeyK: A.Ability,
  KeyL: A.Heal,
  Escape: A.Pause,
  KeyP: A.Pause,
};

// Capture can throw for a pointer the browser no longer tracks; the press still counts.
function capture(el: HTMLElement, id: number): void {
  try {
    el.setPointerCapture(id);
  } catch {
    // Without capture, a finger sliding off still releases on blur or pointercancel.
  }
}

export interface StickOut {
  x: number;
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

// Pure stick reading. dy is positive downward. Down needs more than downMinAngleDeg
// below horizontal AND more than downMinRadius of the radius (decision 49).
export function readStick(
  dx: number,
  dy: number,
  radius: number,
  cfg: { stickDeadZone: number; downMinAngleDeg: number; downMinRadius: number },
  out: StickOut,
): StickOut {
  const mag = Math.sqrt(dx * dx + dy * dy);
  const n = mag / radius;
  const nx = dx / radius;
  out.x = Math.abs(nx) <= cfg.stickDeadZone ? 0 : Math.max(-1, Math.min(1, nx));
  out.left = out.x < 0;
  out.right = out.x > 0;
  const angBelow = (Math.atan2(dy, Math.abs(dx)) * 180) / Math.PI;
  out.down = n > cfg.downMinRadius && angBelow > cfg.downMinAngleDeg;
  out.up = n > cfg.downMinRadius && -angBelow > cfg.downMinAngleDeg;
  return out;
}

const HIDEABLE = [A.Slash, A.Heal] as const;
// Batch 150: mouse button (PointerEvent.button) to action: 0 left Slash, 2 right Ability.
const MOUSEMAP: Record<number, number> = { 0: A.Slash, 2: A.Ability };
// The same buttons as bits of PointerEvent.buttons (the right button is 2 there, not 4).
const MOUSEBIT: Record<number, number> = { 0: 1, 2: 2 };

// The game picture itself, the title's splash and its start card: a real touch on one of these
// brings the touch buttons (a tap on a menu does not).
const PICTURE = '.game, .intro, .card';

export class Input {
  // held[a] counts sources holding the action (key + button can overlap).
  readonly keyHeld = new Uint8Array(ACTION_COUNT);
  readonly btnHeld = new Uint8Array(ACTION_COUNT);
  readonly stickHeld = new Uint8Array(ACTION_COUNT);
  // Batch 150 (post-jam player: "wish attack was mapped to the mouse"): mouse buttons on the
  // game picture: left slashes, right uses the Ability.
  readonly mouseHeld = new Uint8Array(ACTION_COUNT);
  // The last right press began on the game picture.
  private rightOnPicture = false;
  readonly queued = new Uint8Array(ACTION_COUNT);
  readonly releasedQ = new Uint8Array(ACTION_COUNT);
  // Per logic step results.
  readonly held = new Uint8Array(ACTION_COUNT);
  readonly pressed = new Uint8Array(ACTION_COUNT);
  readonly released = new Uint8Array(ACTION_COUNT);
  readonly holdS = new Float32Array(ACTION_COUNT);
  moveX = 0;
  // The player is using touch right now: the buttons show and hints name them. A first guess
  // at load (attach), then it follows the kind of input he really uses (noteKey, notePointer).
  touchUi = false;
  // Called after touchUi changed in play or on the title (not for the guess at load).
  onTouchUi: (() => void) | null = null;
  abilityVisible = false;
  // Batch 146 (owner 2026-12-18): Slash and Heal show only where they do something; the cold
  // open uses only Move and Jump, and its buttons sat over Mu's body on phones.
  fightVisible = true;

  private readonly stick: StickOut = { x: 0, left: false, right: false, up: false, down: false };
  private stickId = -1;
  private stickOx = 0;
  private stickOy = 0;
  private root: HTMLElement | null = null;
  // Built on the first need: the parts that show and hide with touchUi, and every button.
  private readonly touchEls: HTMLElement[] = [];
  private readonly btnEls: HTMLElement[] = [];
  private zoneEl: HTMLElement | null = null;
  private stickEl: HTMLElement | null = null;
  private knobEl: HTMLElement | null = null;
  private abilityEl: HTMLElement | null = null;
  private slashEl: HTMLElement | null = null;
  private healEl: HTMLElement | null = null;
  private readonly btnPointer = new Int32Array(ACTION_COUNT).fill(-1);

  attach(root: HTMLElement, touch: boolean): void {
    this.root = root;
    if (touch) this.setTouchUi(true);
    // Before every other listener, so the press that switches is already read the new way.
    window.addEventListener('keydown', (e) => this.noteKey(e), true);
    root.addEventListener('pointerdown', (e) => this.notePointer(e), true);
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    // Batch 150: mouse buttons on the picture itself (menus, cards and buttons are other
    // elements, so their clicks never act in play). The right button's menu is kept away.
    // Browsers send pointerdown only for the first button and pointerup only for the last;
    // the presses and releases between arrive as pointermove, so all three are read alike.
    root.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.target instanceof HTMLCanvasElement && MOUSEMAP[e.button] !== undefined) e.preventDefault();
      this.onMouseEvent(e);
    });
    const mouse = (e: PointerEvent): void => this.onMouseEvent(e);
    window.addEventListener('pointermove', mouse);
    window.addEventListener('pointerup', mouse);
    window.addEventListener('pointercancel', mouse);
    // Windows opens the menu where the button is let go, which may be off the picture: a right
    // press that began on the picture opens none.
    window.addEventListener('contextmenu', (e) => {
      if (this.rightOnPicture || e.target instanceof HTMLCanvasElement) e.preventDefault();
    });
    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.releaseAll();
    });
  }

  // A game key (or Enter, which starts the game): he is at a keyboard. Letters typed into the
  // save-code box are not play (a phone's on-screen keyboard sends them too).
  private noteKey(e: KeyboardEvent): void {
    if (!this.touchUi || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (KEYMAP[e.code] === undefined && e.code !== 'Enter') return;
    if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
    this.setTouchUi(false);
  }

  // A finger or a pen on the picture: he is using the screen. A mouse never counts.
  private notePointer(e: PointerEvent): void {
    if (this.touchUi || (e.pointerType !== 'touch' && e.pointerType !== 'pen')) return;
    if (!(e.target instanceof Element) || !e.target.matches(PICTURE)) return;
    this.setTouchUi(true);
    // This first touch landed before the stick's zone was there: it starts the stick itself.
    if (e.target.matches('.game') && this.zoneEl !== null && e.clientX < this.zoneEl.getBoundingClientRect().right) this.stickDown(e);
  }

  private setTouchUi(on: boolean): void {
    if (on === this.touchUi) return;
    this.touchUi = on;
    if (on && this.zoneEl === null && this.root !== null) this.buildTouch(this.root);
    for (const el of this.touchEls) setFlag(el, 'hidden', !on);
    if (!on) this.dropTouch();
    if (this.onTouchUi !== null) this.onTouchUi();
  }

  // Hidden buttons and a hidden stick cannot be let go of: drop their holds.
  private dropTouch(): void {
    for (let a = 0; a < ACTION_COUNT; a++) {
      if (this.btnHeld[a]! | this.stickHeld[a]!) this.releasedQ[a] = 1;
      this.btnHeld[a] = 0;
      this.stickHeld[a] = 0;
      this.btnPointer[a] = -1;
    }
    for (const b of this.btnEls) setFlag(b, 'held', false);
    this.stickId = -1;
    this.stick.x = 0;
    if (this.stickEl !== null) setFlag(this.stickEl, 'on', false);
  }

  setFightVisible(on: boolean): void {
    this.fightVisible = on;
    if (this.slashEl !== null) setFlag(this.slashEl, 'hidden', !on);
    if (this.healEl !== null) setFlag(this.healEl, 'hidden', !on);
    if (on) return;
    // A hidden button cannot be let go of: drop its hold.
    for (const a of HIDEABLE) {
      this.btnHeld[a] = 0;
      this.btnPointer[a] = -1;
    }
    if (this.slashEl !== null) setFlag(this.slashEl, 'held', false);
    if (this.healEl !== null) setFlag(this.healEl, 'held', false);
  }

  setAbilityVisible(on: boolean): void {
    this.abilityVisible = on;
    if (this.abilityEl !== null) setFlag(this.abilityEl, 'hidden', !on);
  }

  // @hot
  // Called once per logic step.
  latch(dtS: number): void {
    for (let a = 0; a < ACTION_COUNT; a++) {
      const h = this.keyHeld[a]! | this.btnHeld[a]! | this.stickHeld[a]! | this.mouseHeld[a]! ? 1 : 0;
      this.pressed[a] = this.queued[a]! > 0 ? 1 : 0;
      this.released[a] = this.releasedQ[a]! > 0 ? 1 : 0;
      this.queued[a] = 0;
      this.releasedQ[a] = 0;
      this.held[a] = h;
      this.holdS[a] = h === 1 ? this.holdS[a]! + dtS : 0;
    }
    if (this.stickId >= 0) this.moveX = this.stick.x;
    else this.moveX = (this.held[A.Right]! ? 1 : 0) - (this.held[A.Left]! ? 1 : 0);
  }

  // On resume: a key that closed a menu must not also act in play.
  clearPresses(): void {
    for (let a = 0; a < ACTION_COUNT; a++) {
      this.queued[a] = 0;
      this.releasedQ[a] = 0;
    }
  }

  releaseAll(): void {
    for (let a = 0; a < ACTION_COUNT; a++) {
      if (this.keyHeld[a]! | this.btnHeld[a]! | this.stickHeld[a]! | this.mouseHeld[a]!) this.releasedQ[a] = 1;
      this.keyHeld[a] = 0;
      this.mouseHeld[a] = 0;
      this.btnHeld[a] = 0;
      this.stickHeld[a] = 0;
      this.btnPointer[a] = -1;
    }
    for (let i = 0; i < this.btnEls.length; i++) setFlag(this.btnEls[i]!, 'held', false);
    this.stickId = -1;
    this.stick.x = 0;
    if (this.stickEl !== null) setFlag(this.stickEl, 'on', false);
  }

  // e.button is the button that changed (-1 on a plain move), e.buttons those still down. A
  // release counts wherever the pointer is; one the page never saw (let go outside the window)
  // shows as a cleared bit on the next event. A press counts only on the picture.
  private onMouseEvent(e: PointerEvent): void {
    if (e.pointerType !== 'mouse') return;
    if ((e.buttons & 1) === 0) this.onMouse(A.Slash, false);
    if ((e.buttons & 2) === 0) this.onMouse(A.Ability, false);
    const a = MOUSEMAP[e.button];
    if (a === undefined || (e.buttons & MOUSEBIT[e.button]!) === 0) return;
    const onPicture = e.target instanceof HTMLCanvasElement;
    if (a === A.Ability) this.rightOnPicture = onPicture;
    if (onPicture) this.onMouse(a, true);
  }

  private onMouse(a: number, down: boolean): void {
    if (down) {
      if (this.mouseHeld[a] === 0) this.queued[a] = 1;
      this.mouseHeld[a] = 1;
    } else {
      if (this.mouseHeld[a] === 1) this.releasedQ[a] = 1;
      this.mouseHeld[a] = 0;
    }
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    const a = KEYMAP[e.code];
    if (a === undefined) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // A focused button or text field keeps its keys (Space presses, letters type); releases
    // still count, so no key stays held.
    const own = isButton(e.target) || isTextField(e.target);
    if (!own) e.preventDefault();
    if (down) {
      if (own || e.repeat) return;
      if (this.keyHeld[a] === 0) this.queued[a] = 1;
      this.keyHeld[a] = 1;
    } else {
      if (this.keyHeld[a] === 1) this.releasedQ[a] = 1;
      this.keyHeld[a] = 0;
    }
  }

  private setStickAction(a: number, on: boolean): void {
    const was = this.stickHeld[a] === 1;
    if (on && !was) this.queued[a] = 1;
    if (!on && was) this.releasedQ[a] = 1;
    this.stickHeld[a] = on ? 1 : 0;
  }

  private onStick(dx: number, dy: number): void {
    const r = CONFIG.input.stickRadiusPx;
    readStick(dx, dy, r, CONFIG.input, this.stick);
    this.setStickAction(A.Left, this.stick.left);
    this.setStickAction(A.Right, this.stick.right);
    this.setStickAction(A.Up, this.stick.up);
    this.setStickAction(A.Down, this.stick.down);
    const m = Math.sqrt(dx * dx + dy * dy);
    const k = m > r ? r / m : 1;
    if (this.knobEl !== null) setTranslate(this.knobEl, dx * k, dy * k);
    if (this.stickEl !== null) setFlag(this.stickEl, 'down', this.stick.down);
  }
  // @hot-end

  private stickDown(e: PointerEvent): void {
    const zone = this.zoneEl;
    const stick = this.stickEl;
    if (this.stickId >= 0 || zone === null || stick === null) return;
    this.stickId = e.pointerId;
    this.stickOx = e.clientX;
    this.stickOy = e.clientY;
    capture(zone, e.pointerId);
    setTranslate(stick, e.clientX, e.clientY);
    setFlag(stick, 'on', true);
    this.onStick(0, 0);
  }

  private buildTouch(root: HTMLElement): void {
    const zone = make('div', 'stick-zone', root);
    const stick = make('div', 'stick', root);
    const knob = make('div', 'knob', stick);
    this.zoneEl = zone;
    this.stickEl = stick;
    this.knobEl = knob;
    zone.addEventListener('pointerdown', (e) => this.stickDown(e));
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickId) return;
      this.onStick(e.clientX - this.stickOx, e.clientY - this.stickOy);
    });
    const end = (e: PointerEvent): void => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = -1;
      this.onStick(0, 0);
      this.stick.x = 0;
      setFlag(stick, 'on', false);
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);

    const pad = make('div', 'diamond', root);
    this.button(pad, 'btn-jump', A.Jump, 'Jump');
    this.slashEl = this.button(pad, 'btn-slash', A.Slash, 'Slash');
    this.abilityEl = this.button(pad, 'btn-ability', A.Ability, 'Ability');
    this.healEl = this.button(pad, 'btn-heal', A.Heal, 'Heal');
    // Batch 140: the button names its action with a short mark that fits its 44 px box
    // (it showed the menu's title, "Paused", wider than the box).
    const pause = this.button(root, 'btn-pause', A.Pause, str('pause.button'), str('pause.buttonMark'));
    this.touchEls.push(zone, stick, pad, pause);
    this.setAbilityVisible(this.abilityVisible);
    this.setFightVisible(this.fightVisible);
  }

  private button(parent: HTMLElement, cls: string, a: number, label: string, shown: string = label): HTMLElement {
    const b = make('div', 'btn ' + cls, parent);
    this.btnEls.push(b);
    b.setAttribute('aria-label', label);
    // Visible name on the button (decision 149): set once here, drawn by CSS.
    b.setAttribute('data-label', shown);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      capture(b, e.pointerId);
      this.btnPointer[a] = e.pointerId;
      if (this.btnHeld[a] === 0) this.queued[a] = 1;
      this.btnHeld[a] = 1;
      setFlag(b, 'held', true);
    });
    const up = (e: PointerEvent): void => {
      if (this.btnPointer[a] !== e.pointerId) return;
      this.btnPointer[a] = -1;
      if (this.btnHeld[a] === 1) this.releasedQ[a] = 1;
      this.btnHeld[a] = 0;
      setFlag(b, 'held', false);
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    return b;
  }
}
