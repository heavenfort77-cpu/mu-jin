// DOM overlays: cards (tap, loading, turn phone), notice line, captions, perf line,
// error screen and the pause menu with the save code. Built once at boot.

import { str } from '../config';
import { make, setFlag, setText } from './dom';
import { Speaker, type CaptionSink, type SpeakerId } from './speech';

export interface PauseActions {
  resume(): void;
  toggleVoice(): boolean;
  code(): string;
  loadCode(code: string): boolean;
  // Batch 141: the title's "New game" was confirmed (second tap).
  newGame(): void;
}

export class Ui implements CaptionSink {
  readonly card: HTMLElement;
  private readonly newBtn: HTMLElement;
  private newSure = false;
  readonly notice: HTMLElement;
  readonly perf: HTMLElement;
  readonly error: HTMLElement;
  readonly pause: HTMLElement;
  private readonly capMu: HTMLElement;
  private readonly capNar: HTMLElement;
  private readonly voiceBtn: HTMLElement;
  private readonly codeBox: HTMLTextAreaElement;
  private readonly pauseMsg: HTMLElement;
  private noticeUntil = 0;
  errorShown = false;

  constructor(root: HTMLElement, actions: PauseActions) {
    this.card = make('div', 'card', root);
    // Batch 141: "New game" on the title, shown only when a save exists; the second tap
    // erases it (decision 74). Its taps never reach the card under it.
    this.newBtn = make('button', 'newgame hidden', root);
    setText(this.newBtn, str('boot.newGame'));
    this.newBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    this.newBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.newSure) {
        this.newSure = true;
        setText(this.newBtn, str('boot.newGameSure'));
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
    const resume = make('button', 'pbtn', this.pause);
    setText(resume, str('pause.resume'));
    resume.addEventListener('click', () => actions.resume());
    this.voiceBtn = make('button', 'pbtn', this.pause);
    this.voiceBtn.addEventListener('click', () => this.setVoiceLabel(actions.toggleVoice()));
    this.codeBox = make('textarea', 'code', this.pause) as HTMLTextAreaElement;
    this.codeBox.spellcheck = false;
    const copy = make('button', 'pbtn', this.pause);
    setText(copy, str('pause.copyCode'));
    copy.addEventListener('click', () => {
      const c = actions.code();
      this.codeBox.value = c;
      this.codeBox.select();
      try {
        void navigator.clipboard?.writeText(c).catch(() => undefined);
      } catch {
        // Clipboard blocked: the code stays selected in the box for manual copy.
      }
      setText(this.pauseMsg, str('save.copied'));
    });
    const load = make('button', 'pbtn', this.pause);
    setText(load, str('pause.loadCode'));
    load.addEventListener('click', () => {
      setText(this.pauseMsg, str(actions.loadCode(this.codeBox.value) ? 'save.codeLoaded' : 'save.codeBad'));
    });
    this.pauseMsg = make('div', 'pmsg', this.pause);
  }

  setVoiceLabel(on: boolean): void {
    setText(this.voiceBtn, str('pause.voice') + ': ' + str(on ? 'pause.on' : 'pause.off'));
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
    setFlag(this.newBtn, 'hidden', !on);
  }

  showPause(on: boolean): void {
    setFlag(this.pause, 'hidden', !on);
    if (on) setText(this.pauseMsg, '');
  }

  // A one-line notice for a few seconds of game time.
  showNotice(text: string, now: number, forS: number): void {
    setText(this.notice, text);
    setFlag(this.notice, 'hidden', false);
    this.noticeUntil = now + forS;
  }

  // @hot
  tick(now: number): void {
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
