// Checked DOM writes. Per-frame and per-event code must use these, never raw writes:
// each helper compares against the last value it wrote and touches the DOM only on change.

const lastText = new WeakMap<HTMLElement, string>();
const lastTransform = new WeakMap<HTMLElement, number>();
const lastFlag = new WeakMap<HTMLElement, Map<string, boolean>>();

export function setText(el: HTMLElement, text: string): void {
  if (lastText.get(el) === text) return;
  lastText.set(el, text);
  el.textContent = text;
}

// Translate in CSS px; x and y are rounded to 0.5 px and packed into one number key.
export function setTranslate(el: HTMLElement, x: number, y: number): void {
  const rx = Math.round(x * 2);
  const ry = Math.round(y * 2);
  const key = rx * 100003 + ry;
  if (lastTransform.get(el) === key) return;
  lastTransform.set(el, key);
  el.style.transform = 'translate(' + rx / 2 + 'px,' + ry / 2 + 'px)';
}

export function setFlag(el: HTMLElement, cls: string, on: boolean): void {
  let m = lastFlag.get(el);
  if (m === undefined) {
    m = new Map();
    lastFlag.set(el, m);
  }
  if (m.get(cls) === on) return;
  m.set(cls, on);
  el.classList.toggle(cls, on);
}

export function make(tag: string, cls: string, parent: HTMLElement): HTMLElement {
  const el = document.createElement(tag);
  el.className = cls;
  parent.appendChild(el);
  return el;
}

// Who a key press belongs to (menus by keyboard).
export function isButton(t: EventTarget | null): boolean {
  return t instanceof HTMLButtonElement;
}

export function isTextField(t: EventTarget | null): boolean {
  return t instanceof HTMLTextAreaElement || t instanceof HTMLInputElement;
}
