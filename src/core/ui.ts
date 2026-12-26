// DOM overlays: cards (tap, loading, turn phone), notice line, captions, perf line,
// error screen and the pause menu with the save code. Built once at boot.

import { CONFIG, str } from '../config';
import { isButton, make, setFlag, setText } from './dom';
import { Speaker, type CaptionSink, type SpeakerId } from './speech';

export interface PauseActions {
  resume(): void;
  toggleVoice(): boolean;
  // Playtest 2026-12-26: each returns its setting's new state.
  toggleSound(): boolean;
  toggleMusic(): boolean;
  toggleCalm(): boolean;
  code(): string;
  // True if the code can be loaded; changes nothing.
  checkCode(code: string): boolean;
  // Replaces the run with a code that checkCode passed (the second press).
  loadCode(code: string): void;
  // Batch 141: the title's "New game" was confirmed (second tap).
  newGame(): void;
  // Batch 142: the title's "Bestiary" button was tapped.
  openBestiary(): void;
}

// Batch 142: one bestiary entry: met or not, and the field guide's title, Latin name and two lines.
export interface BestiaryEntry {
  met: boolean;
  text: readonly [string, string, string, string];
  // Batch 143: the size bar, as a share of the track (0-1) and its label.
  size: number;
  sizeText: string;
}
// Batch 143: the dustball's own bar, drawn under every met entry for comparison.
export interface BestiaryYou {
  size: number;
  sizeText: string;
}

export class Ui implements CaptionSink {
  readonly card: HTMLElement;
  private readonly newBtn: HTMLElement;
  private newSure = false;
  private readonly bestBtn: HTMLElement;
  private readonly best: HTMLElement;
  private readonly bestCount: HTMLElement;
  private readonly bestGrid: HTMLElement;
  // Batch 142: true while the bestiary covers the title (a tap or key must not start the game).
  bestiaryOpen = false;
  // What the player last pressed with (set by main.ts): menus opened by key take the focus.
  lastInput: 'key' | 'mouse' | 'touch' = 'mouse';
  private readonly titleBtns: HTMLElement;
  // The button the bestiary was opened from by key: it gets the focus back on close.
  private bestFrom: HTMLElement | null = null;
  readonly notice: HTMLElement;
  readonly perf: HTMLElement;
  readonly error: HTMLElement;
  readonly pause: HTMLElement;
  private readonly goal: HTMLElement;
  private readonly goalRows: HTMLElement[] = [];
  private readonly capMu: HTMLElement;
  private readonly capNar: HTMLElement;
  private readonly voiceBtn: HTMLElement;
  private readonly soundBtn: HTMLElement;
  private readonly musicBtn: HTMLElement;
  private readonly calmBtn: HTMLElement;
  private readonly codeBox: HTMLTextAreaElement;
  private readonly pauseMsg: HTMLElement;
  private readonly loadBtn: HTMLElement;
  // The code that the next press of Load loads ('' = the next press only asks).
  private loadSure = '';
  private noticeUntil = 0;
  private lastTickAt = 0;
  errorShown = false;

  constructor(root: HTMLElement, actions: PauseActions) {
    this.card = make('div', 'card', root);
    // Batch 141: "New game" on the title, shown only when a save exists; the second tap
    // erases it (decision 74). Its taps never reach the card under it.
    const tb = make('div', 'titlebtns', root);
    this.titleBtns = tb;
    // Batch 142: "Bestiary" on the title (CONFIG.bestiary.on); the list opens over the title.
    this.bestBtn = make('button', 'tbtn bestbtn hidden', tb);
    setText(this.bestBtn, str('best.button'));
    this.bestBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    this.bestBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      actions.openBestiary();
    });
    this.best = make('div', 'bestiary hidden', root);
    this.best.tabIndex = -1;
    this.best.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    const head = make('div', 'bhead', this.best);
    setText(make('h2', '', head), str('best.title'));
    this.bestCount = make('span', 'bcount', head);
    const close = make('button', 'tbtn bclose', head);
    setText(close, str('best.close'));
    close.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeBestiary();
    });
    this.bestGrid = make('div', 'bgrid', this.best);
    this.newBtn = make('button', 'tbtn newgame hidden', tb);
    setText(this.newBtn, str('boot.newGame'));
    this.newBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    this.newBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.newSure) {
        this.newSure = true;
        setText(this.newBtn, str(this.lastInput === 'touch' ? 'boot.newGameSure' : 'boot.newGameSureDesk'));
        return;
      }
      this.showNewGame(false);
      actions.newGame();
    });
    this.notice = make('div', 'notice hidden', root);
    this.capMu = make('div', 'caption mu hidden', root);
    this.capNar = make('div', 'caption narrator hidden', root);
    this.perf = make('div', 'perf hidden', root);
    this.error = make('div', 'error hidden', root);

    this.pause = make('div', 'pause hidden', root);
    setText(make('h2', '', this.pause), str('pause.title'));
    // Batch 149 (owner 2026-12-19: "give hint of where"): Mu's six power lines, with where.
    this.goal = make('div', 'pgoal hidden', this.pause);
    for (let i = 0; i < 7; i++) this.goalRows.push(make('div', i === 0 ? 'pgoalh' : 'pgoalr', this.goal));
    const resume = make('button', 'pbtn', this.pause);
    setText(resume, str('pause.resume'));
    resume.addEventListener('click', () => actions.resume());
    // Batch 142 (owner 2026-12-15 08:21, "also in the pause menu").
    if (CONFIG.bestiary.on) {
      const best = make('button', 'pbtn', this.pause);
      setText(best, str('best.button'));
      best.addEventListener('click', () => actions.openBestiary());
    }
    // Playtest 2026-12-26: the settings switches, two to a row.
    const toggles = make('div', 'ptoggles', this.pause);
    this.voiceBtn = make('button', 'pbtn', toggles);
    this.voiceBtn.addEventListener('click', () => this.setVoiceLabel(actions.toggleVoice()));
    this.soundBtn = make('button', 'pbtn', toggles);
    this.soundBtn.addEventListener('click', () => this.setSoundLabel(actions.toggleSound()));
    this.musicBtn = make('button', 'pbtn', toggles);
    this.musicBtn.addEventListener('click', () => this.setMusicLabel(actions.toggleMusic()));
    this.calmBtn = make('button', 'pbtn', toggles);
    this.calmBtn.addEventListener('click', () => this.setCalmLabel(actions.toggleCalm()));
    this.codeBox = make('textarea', 'code', this.pause) as HTMLTextAreaElement;
    this.codeBox.spellcheck = false;
    const copy = make('button', 'pbtn', this.pause);
    setText(copy, str('pause.copyCode'));
    copy.addEventListener('click', () => {
      this.disarmLoad();
      const c = actions.code();
      this.codeBox.value = c;
      this.codeBox.select();
      // Says "copied" only once the browser has done it; if it refuses, the code stays selected
      // in the box for a manual copy. A late answer never covers a newer message.
      setText(this.pauseMsg, '');
      const tell = (key: 'save.copied' | 'save.copyManual'): void => {
        if (this.pauseMsg.textContent === '' && this.codeBox.value === c) setText(this.pauseMsg, str(key));
      };
      const clip = navigator.clipboard as Clipboard | undefined;
      if (clip === undefined) tell('save.copyManual');
      else clip.writeText(c).then(() => tell('save.copied'), () => tell('save.copyManual'));
    });
    this.loadBtn = make('button', 'pbtn', this.pause);
    setText(this.loadBtn, str('pause.loadCode'));
    // Loading replaces the run, so the first press asks and the second loads, as New game does.
    this.loadBtn.addEventListener('click', () => {
      const c = this.codeBox.value;
      const sure = this.loadSure !== '' && this.loadSure === c;
      this.disarmLoad();
      if (!actions.checkCode(c)) {
        setText(this.pauseMsg, str('save.codeBad'));
        return;
      }
      if (sure) {
        actions.loadCode(c);
        return;
      }
      this.loadSure = c;
      setText(this.loadBtn, str('pause.loadCodeSure'));
      setText(this.pauseMsg, str('save.codeSure'));
    });
    this.codeBox.addEventListener('input', () => {
      if (this.loadSure === '') return;
      this.disarmLoad();
      setText(this.pauseMsg, '');
    });
    this.pauseMsg = make('div', 'pmsg', this.pause);
  }

  private disarmLoad(): void {
    this.loadSure = '';
    setText(this.loadBtn, str('pause.loadCode'));
  }

  setVoiceLabel(on: boolean): void {
    setText(this.voiceBtn, str('pause.voice') + ': ' + str(on ? 'pause.on' : 'pause.off'));
  }

  setSoundLabel(on: boolean): void {
    setText(this.soundBtn, str('pause.sound') + ': ' + str(on ? 'pause.on' : 'pause.off'));
  }

  setMusicLabel(on: boolean): void {
    setText(this.musicBtn, str('pause.music') + ': ' + str(on ? 'pause.on' : 'pause.off'));
  }

  setCalmLabel(on: boolean): void {
    setText(this.calmBtn, str('pause.calm') + ': ' + str(on ? 'pause.on' : 'pause.off'));
  }

  showCard(text: string | null, tappable: boolean): void {
    setFlag(this.card, 'hidden', text === null);
    setFlag(this.card, 'tap', tappable);
    if (text !== null) setText(this.card, text);
  }

  // Batch 141: the title's "New game" button (on with a save, off once play starts).
  showNewGame(on: boolean): void {
    this.newSure = false;
    setText(this.newBtn, str('boot.newGame'));
    // The erased save's button goes: the next Enter is the title's own.
    if (!on && isButton(document.activeElement)) this.dropFocus();
    setFlag(this.newBtn, 'hidden', !on);
  }

  // Batch 142: the title's "Bestiary" button (on with the title, off once play starts).
  showBestiaryButton(on: boolean): void {
    setFlag(this.bestBtn, 'hidden', !on);
  }

  // Batch 142: opens the bestiary over the title. Builds the list (cold: a tap on the title)
  // and returns each entry's picture canvas, in order, or null for a creature not met yet.
  openBestiary(entries: readonly BestiaryEntry[], count: string, picW: number, picH: number, dpr: number, you: BestiaryYou): (HTMLCanvasElement | null)[] {
    const out: (HTMLCanvasElement | null)[] = [];
    this.bestGrid.textContent = '';
    setText(this.bestCount, count);
    for (const e of entries) {
      const row = make('div', e.met ? 'bent' : 'bent unmet', this.bestGrid);
      const pic = make('canvas', 'bpic', row) as HTMLCanvasElement;
      pic.width = Math.round(picW * dpr);
      pic.height = Math.round(picH * dpr);
      pic.style.width = picW + 'px';
      pic.style.height = picH + 'px';
      const txt = make('div', 'btxt', row);
      setText(make('div', 'bname', txt), e.met ? e.text[0] : str('best.unknownName'));
      if (e.met) {
        setText(make('div', 'blatin', txt), e.text[1]);
        setText(make('div', 'bline', txt), e.text[2]);
        setText(make('div', 'bline', txt), e.text[3]);
      } else setText(make('div', 'bline', txt), str('best.unknown'));
      if (e.met && CONFIG.bestiary.sizeBar) {
        const box = make('div', 'bsize', row);
        sizeRow(box, str('best.size'), e.size, e.sizeText, CONFIG.bestiary.sizeCreatureCol);
        sizeRow(box, str('best.you'), you.size, you.sizeText, CONFIG.bestiary.sizeYouCol);
      }
      out.push(e.met ? pic : null);
    }
    this.bestiaryOpen = true;
    setFlag(this.best, 'hidden', false);
    this.best.scrollTop = 0;
    this.bestFrom = this.lastInput === 'key' ? (document.activeElement as HTMLElement | null) : null;
    this.coverMenus(true);
    this.best.focus();
    return out;
  }

  closeBestiary(): void {
    if (!this.bestiaryOpen) return;
    this.bestiaryOpen = false;
    this.coverMenus(false);
    this.dropFocus();
    setFlag(this.best, 'hidden', true);
    this.bestFrom?.focus();
    this.bestFrom = null;
  }

  // Under the bestiary the menus cannot be reached: Tab and Enter there would press a button
  // the player cannot see.
  private coverMenus(on: boolean): void {
    this.titleBtns.inert = on;
    this.pause.inert = on;
  }

  // Gives the keys back to the game: no button keeps the focus.
  dropFocus(): void {
    (document.activeElement as HTMLElement | null)?.blur();
  }

  // Up (-1) or Down (1): scrolls the open bestiary, else walks the buttons of the pause menu
  // or the title. The title has one more stop with no button focused, where Enter begins.
  arrow(dir: -1 | 1, inPause: boolean): void {
    if (this.bestiaryOpen) {
      this.best.scrollTop += dir * CONFIG.bestiary.keyScrollPx;
      return;
    }
    const list = (inPause ? this.pause : this.titleBtns).querySelectorAll<HTMLElement>('button:not(.hidden)');
    const n = list.length;
    let at = -1;
    for (let i = 0; i < n; i++) if (list[i] === document.activeElement) at = i;
    let to = at + dir;
    if (at < 0 && dir < 0) to = n - 1;
    else if (inPause) to = (to + n) % n;
    const el = list[to];
    if (el === undefined) this.dropFocus();
    else el.focus();
  }

  // Batch 149: rows (title, then six lines) or null to hide; done: a bit per line row.
  setGoal(rows: readonly string[] | null, done: number): void {
    setFlag(this.goal, 'hidden', rows === null);
    if (rows === null) return;
    for (let i = 0; i < this.goalRows.length; i++) {
      setText(this.goalRows[i]!, rows[i] ?? '');
      if (i > 0) setFlag(this.goalRows[i]!, 'done', (done & (1 << (i - 1))) !== 0);
    }
  }

  showPause(on: boolean): void {
    setFlag(this.pause, 'hidden', !on);
    if (on) {
      setText(this.pauseMsg, '');
      this.disarmLoad();
    }
    // Opened by key: the first button (Resume) has the focus. Closed: the game has the keys.
    if (!on) this.dropFocus();
    else if (this.lastInput === 'key') this.pause.querySelector('button')?.focus();
  }

  // A one-line notice for a few seconds of game time.
  showNotice(text: string, now: number, forS: number): void {
    setText(this.notice, text);
    setFlag(this.notice, 'hidden', false);
    this.noticeUntil = now + forS;
  }

  // @hot
  // cardUp: a gear card is in the notice's place; the notice holds its time and shows after it.
  tick(now: number, cardUp: boolean): void {
    const dt = now - this.lastTickAt;
    this.lastTickAt = now;
    if (this.noticeUntil > 0) {
      if (cardUp) this.noticeUntil += dt;
      setFlag(this.notice, 'hidden', cardUp);
    }
    if (this.noticeUntil > 0 && now >= this.noticeUntil) {
      this.noticeUntil = 0;
      setFlag(this.notice, 'hidden', true);
    }
  }

  show(sp: SpeakerId, text: string): void {
    const el = sp === Speaker.Mu ? this.capMu : this.capNar;
    setText(el, text);
    setFlag(el, 'hidden', false);
  }

  // Batch 69h: both caption styles shown over the loading card, nearly transparent, while it
  // waits for the GPU (null hides them again). Run 127: the first Mu caption of a page was
  // followed by a 370-471 ms GPU job on all 3 runners; round 2: none.
  warmCaptions(text: string | null): void {
    for (const el of [this.capMu, this.capNar]) {
      setFlag(el, 'warm', text !== null);
      setFlag(el, 'hidden', text === null);
      setText(el, text ?? '');
    }
  }

  hide(sp: SpeakerId): void {
    setFlag(sp === Speaker.Mu ? this.capMu : this.capNar, 'hidden', true);
  }

  setPerf(line: string, pass: boolean): void {
    setFlag(this.perf, 'hidden', false);
    setFlag(this.perf, 'fail', !pass);
    setText(this.perf, line);
  }
  // @hot-end

  showError(msg: string): void {
    if (this.errorShown) return;
    this.errorShown = true;
    setText(this.error, str('error.title') + '\n' + msg);
    setFlag(this.error, 'hidden', false);
  }
}

// Batch 143: one row of an entry's size bar: label, track with its bar, size in mm. Cold code
// (built when the bestiary opens).
function sizeRow(box: HTMLElement, label: string, share: number, text: string, col: string): void {
  const B = CONFIG.bestiary;
  const row = make('div', 'bsrow', box);
  setText(make('span', 'bslab', row), label);
  const track = make('span', 'bstrack', row);
  track.style.height = B.sizeBarH + 'px';
  track.style.background = B.sizeTrackCol;
  const bar = make('span', 'bsbar', track);
  bar.style.width = (Math.min(1, Math.max(0, share)) * 100).toFixed(2) + '%';
  bar.style.minWidth = B.sizeBarMinPx + 'px';
  bar.style.background = col;
  setText(make('span', 'bsmm', row), text);
}
