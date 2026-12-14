import { describe, expect, it } from 'vitest';
import { CONFIG, type StringKey } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { captionSeconds, SpeechQueue, type SpeakerId, type VoiceBackend } from '../../src/core/speech';
import { ColdOpen, Phase } from '../../src/game/coldOpen';
import { CHIME_FOR, S } from '../../src/core/sfx';
import { HeatMap } from '../../src/game/heatMap';
import { SCRIPT } from '../../src/script/narrator';
import { STRINGS } from '../../src/config';

const DT = 1 / 60;
class NoVoice implements VoiceBackend {
  available = false;
  speak(_s: SpeakerId, _k: StringKey, _t: string, _e: () => void) { return -1; }
  cancel() {}
}
class Log {
  lines: { sp: number; text: string; t: number }[] = [];
  now = 0;
  show(sp: SpeakerId, text: string) { this.lines.push({ sp, text, t: this.now }); }
  hide() {}
}
type Bot = (c: ColdOpen, inp: Input) => void;

function run(bot: Bot, maxS = 120) {
  const log = new Log();
  const sp = new SpeechQueue(new NoVoice(), log);
  const plays: { id: number; t: number }[] = [];
  let tNow = 0;
  const rec = { play: (id: number) => plays.push({ id, t: tNow }) };
  sp.onLineStart = (s, k) => { if (s === 0) rec.play(CHIME_FOR[k] ?? S.muBeep); };
  const c = new ColdOpen(sp, rec);
  const inp = new Input();
  let now = 0;
  let done = 0;
  c.onDone = () => done++;
  let tellS = 0;
  const tells: number[] = [];
  let lastPhase: number = c.phase;
  const bad: string[] = [];
  while (now < maxS && !(c.phase === Phase.Done && sp.idle())) {
    now += DT;
    tNow = now;
    log.now = now;
    inp.keyHeld.fill(0);
    bot(c, inp);
    inp.latch(DT);
    c.step(inp, DT, now);
    sp.update(now);
    if (c.phase === Phase.Tell) tellS += DT;
    if (c.phase === Phase.Dash && lastPhase === Phase.Tell) { tells.push(tellS); tellS = 0; }
    if (c.phase < lastPhase && !(lastPhase === Phase.Learn && c.phase === Phase.Tell) && !(lastPhase === Phase.Dash && c.phase === Phase.Learn)) bad.push(`phase ${lastPhase}->${c.phase}`);
    if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || c.x < 0 || c.x > c.stageW || c.y > c.floorY + 0.001) bad.push(`player out at t=${now.toFixed(2)}`);
    lastPhase = c.phase;
  }
  return { c, log, now, done, tells, bad, plays };
}

const idle: Bot = () => undefined;
const key = (k: StringKey) => STRINGS[k];

describe('cold open (box prototype)', () => {
  it('an idle player reaches the end: family taken, imu line spoken, about a minute', () => {
    const r = run(idle);
    expect(r.bad).toEqual([]);
    expect(r.c.phase).toBe(Phase.Done);
    expect(r.done).toBe(1);
    expect(r.c.swallowed).toBe(3);
    expect(r.now).toBeGreaterThan(40);
    expect(r.now).toBeLessThan(80);
    const texts = r.log.lines.map((l) => l.text);
    for (const k of ['n.open.home', 'mu.start', 'mu.detected', 'mu.pattern', 'mu.collected', 'mu.dock', 'n.open.predator', 'n.open.imu'] as StringKey[]) expect(texts, k).toContain(key(k));
    expect(texts.at(-1)).toBe(key('n.open.imu'));
  });

  it('narrator: 15 s gap before the predator line (decision 119); the imu line follows it within 3 s of its end', () => {
    const r = run(idle);
    // Batch 137: an idle player also hears the jump lesson once (its own test: teachEarly).
    expect(r.log.lines.filter((l) => l.text === key('n.open.jump')).length).toBe(1);
    const n = r.log.lines.filter((l) => l.sp === 1 && l.text !== key('n.open.jump'));
    expect(n.length).toBe(3);
    expect(n[1]!.t - n[0]!.t).toBeGreaterThanOrEqual(CONFIG.speech.narratorMinGapS);
    // The closing pair is one scripted beat: no long silence between them (owner play, 2026-12-12).
    const predatorEnd = n[1]!.t + captionSeconds(n[1]!.text);
    expect(n[2]!.t - predatorEnd).toBeGreaterThanOrEqual(CONFIG.coldOpen.imuPauseS - 0.05);
    expect(n[2]!.t - predatorEnd).toBeLessThan(3);
  });

  it('every dash has a tell of at least 0.4 s', () => {
    const r = run(idle);
    expect(r.tells.length).toBe(2);
    for (const t of r.tells) expect(t).toBeGreaterThanOrEqual(0.4);
  });

  it('Mu learns: the second dash goes to the side of the room the player chose', () => {
    const stay = (x: number): Bot => (c, inp) => {
      if (c.x < x - 10) inp.keyHeld[A.Right] = 1;
      else if (c.x > x + 10) inp.keyHeld[A.Left] = 1;
    };
    const r1 = run(stay(820));
    const r2 = run(stay(420));
    expect(r1.bad).toEqual([]);
    expect(r2.bad).toEqual([]);
    // Batch 115: Mu aims its front (its centre minus half its width) at the spot.
    const half = CONFIG.coldOpen.muW / 2;
    expect(r1.c.learnedTarget - half).toBeGreaterThan(r2.c.learnedTarget - half + 100);
    expect(r2.c.learnedTarget - half).toBeLessThan(520);
    expect(r1.c.phase).toBe(Phase.Done);
    expect(r2.c.phase).toBe(Phase.Done);
  });

  it('the dustball is never inside Mu body unless tossed over it (solid even when still)', () => {
    const walker: Bot = (c, inp) => { inp.keyHeld[c.total % 8 < 4 ? A.Right : A.Left] = 1; };
    const log = new Log();
    const c = new ColdOpen(new SpeechQueue(new NoVoice(), log));
    const inp = new Input();
    let inside = 0;
    for (let i = 0; i < 60 * 70; i++) {
      inp.keyHeld.fill(0);
      walker(c, inp);
      inp.latch(DT);
      c.step(inp, DT, i * DT);
      const below = c.y > c.floorY - CONFIG.coldOpen.muH + 1;
      if (c.stun === 0 && below && Math.abs(c.x - c.muX) < CONFIG.coldOpen.muW / 2 + CONFIG.coldOpen.dustR - 0.5) inside++;
    }
    expect(inside).toBe(0);
  });

  it('a jumping player can dodge over Mu and still cannot lose', () => {
    // Steps out of the family's corner into Mu's lane first (the dustball starts beside them).
    const jumper: Bot = (c, inp) => {
      if (c.x < 520 && c.phase < Phase.Dash) inp.keyHeld[A.Right] = 1;
      // Batch 115: jumps as the tell ends with Mu's front near (it is carried over the lip,
      // not over Mu).
      const near = Math.abs(c.muX - CONFIG.coldOpen.muW / 2 - c.x) < 300;
      if (c.phase === Phase.Tell && c.t >= CONFIG.coldOpen.dashTellS - 0.2 && near && c.onGround) inp.queued[A.Jump] = 1;
    };
    const r = run(jumper);
    expect(r.bad).toEqual([]);
    expect(r.c.dodges).toBeGreaterThanOrEqual(1);
    expect(r.c.phase).toBe(Phase.Done);
  });

  it('the family is on screen from the first frame until swallowed, whatever the player does', () => {
    const V = CONFIG.view;
    const R = CONFIG.coldOpen.familyR;
    const bots: Bot[] = [
      idle,
      (_c, inp) => { inp.keyHeld[A.Right] = 1; },
      (_c, inp) => { inp.keyHeld[A.Left] = 1; },
      (c, inp) => { inp.keyHeld[c.total % 6 < 3 ? A.Right : A.Left] = 1; if (c.onGround) inp.queued[A.Jump] = 1; },
      (c, inp) => { if (c.muX > c.x) inp.keyHeld[A.Right] = 1; else inp.keyHeld[A.Left] = 1; },
    ];
    for (const bot of bots) {
      const log = new Log();
      const sp = new SpeechQueue(new NoVoice(), log);
      const c = new ColdOpen(sp);
      const inp = new Input();
      let now = 0;
      let off = 0;
      let swallowSeen = 0;
      while (now < 120 && c.phase !== Phase.Done) {
        now += DT;
        inp.keyHeld.fill(0);
        bot(c, inp);
        inp.latch(DT);
        c.step(inp, DT, now);
        sp.update(now);
        if (c.phase === Phase.Swallow) swallowSeen++;
        if (c.swallowed === 3 && c.phase !== Phase.Swallow) continue;
        for (let i = 0; i < 3; i++) {
          const fx = c.famX[i]!;
          if (fx - R < c.cam.x || fx + R > c.cam.x + V.width) off++;
        }
      }
      expect(c.phase).toBe(Phase.Done);
      expect(swallowSeen).toBeGreaterThan(0);
      expect(off).toBe(0);
    }
  });

  it('the dustball starts beside the family', () => {
    const c = new ColdOpen(new SpeechQueue(new NoVoice(), new Log()));
    const gap = c.x - CONFIG.coldOpen.dustR - (c.famX[2]! + CONFIG.coldOpen.familyR);
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThanOrEqual(40);
  });

  it('skip() starts straight in the hub with the family gone', () => {
    const c = new ColdOpen(new SpeechQueue(new NoVoice(), new Log()));
    c.skip();
    expect(c.phase).toBe(Phase.Done);
    expect(c.swallowed).toBe(3);
  });

  it('every script line has a string and a unique trigger', () => {
    const ids = new Set(SCRIPT.map((l) => l.trigger));
    expect(ids.size).toBe(SCRIPT.length);
    for (const l of SCRIPT) expect(STRINGS[l.key].length).toBeGreaterThan(0);
  });
});

describe('HeatMap', () => {
  it('returns the hottest bin centre and resets', () => {
    const h = new HeatMap(960, 48);
    expect(h.hottest(123)).toBe(123);
    h.add(100, 1);
    h.add(500, 5);
    expect(h.hottest(0)).toBe(504);
    h.add(-50, 1);
    h.add(5000, 1);
    h.reset();
    expect(h.hottest(7)).toBe(7);
  });
});

describe('cold open sounds (batch 4)', () => {
  it('plays each beat once in order, and every dash has a chime at least 0.4 s before it', () => {
    const r = run(idle);
    const ids = r.plays.map((p) => p.id);
    for (const id of [S.chirpHappy, S.chimeStart, S.muServo, S.chimeDetect, S.chimeLearn, S.muSwallow, S.chimeCollect, S.chimeDock, S.chirpSad]) {
      expect(ids.filter((x) => x === id).length, `id ${id}`).toBe(id === S.chimeDetect ? 1 : 1);
    }
    expect(ids.filter((x) => x === S.muDash).length).toBe(2);
    expect(ids.indexOf(S.chirpHappy)).toBe(0);
    expect(ids[ids.length - 1]).toBe(S.chirpSad);
    for (const d of r.plays.filter((p) => p.id === S.muDash)) {
      const before = r.plays.filter((p) => (p.id === S.chimeDetect || p.id === S.chimeLearn) && p.t <= d.t);
      expect(before.length).toBeGreaterThan(0);
      expect(d.t - before[before.length - 1]!.t).toBeGreaterThanOrEqual(0.4);
    }
  });
});

describe('decision 149: move and jump hints in the cold open', () => {
  it('stay up until the dustball first moves and first jumps, and come back on reset', () => {
    const plates: string[] = [];
    const ctx = { font: '', textAlign: '', fillStyle: '', globalAlpha: 1, setTransform() {}, fillRect() {}, beginPath() {}, arc() {}, fill() {}, save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, moveTo() {}, lineTo() {}, closePath() {}, stroke() {}, ellipse() {}, quadraticCurveTo() {}, bezierCurveTo() {}, rect() {}, clip() {}, drawImage() {}, createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), fillText(t: string) { plates.push(t); }, strokeText() {}, measureText: () => ({ width: 0 }) } as unknown as CanvasRenderingContext2D;
    const sp = new SpeechQueue(new NoVoice(), new Log());
    const c = new ColdOpen(sp);
    const inp = new Input();
    const tick = (held: number[] = [], press = -1) => {
      inp.keyHeld.fill(0);
      for (const a of held) inp.keyHeld[a] = 1;
      if (press >= 0) inp.queued[press] = 1;
      inp.latch(DT);
      c.step(inp, DT, c.total + DT);
    };
    for (let i = 0; i < Math.ceil(CONFIG.coldOpen.fadeInS / DT) + 1; i++) tick();
    const shown = () => { plates.length = 0; c.draw(ctx, 1, 1, false); return [...plates]; };
    expect(shown()).toEqual([STRINGS['hint.move'], STRINGS['hint.jump']]);
    for (let i = 0; i < 5; i++) tick([A.Right]);
    expect(shown()).toEqual([STRINGS['hint.jump']]);
    tick([], A.Jump);
    expect(shown()).toEqual([]);
    c.reset();
    expect([c.moved, c.jumped]).toEqual([false, false]);
  });
});
