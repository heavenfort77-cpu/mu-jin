"""Narrator clips (decisions 118, 125, 126): Phonon 31M (Apache 2.0) offline. Take K (the
owner's pick, 2026-12-12): Edwin, no pitch or speed processing, each line rendered with
--seeds seeds and the one with the most pitch movement kept (Praat pitch, voiced frames
within 7 semitones of the median), against the flat delivery. Loudness-normalised mono
MP3, written as base64 into src/script/narratorClips.ts. Only narrator lines from
src/script/narrator.ts are rendered; unchanged lines are skipped.

Usage: python3 scripts/voice/narrator_clips.py [--take K] [--seeds 8] [--kbps 48] [--only k1,k2]
Needs: pip install ptts praat-parselmouth; ffmpeg (rubberband only for takes A-D, J).
"""
import argparse, base64, hashlib, json, os, re, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
VOICES = {"edwin": "zUCxzrOrugTSis03", "hugh": "YyKcxPG7iIgS3jsK", "spencer": "JOW0vchyswkQUMDS",
          "aldric": "gSgG5Tor0GPEnqzC", "bramwell": "y2eiKxtQo2B67deU", "miles": "d9XCyhjo4JhkHF1d", "preston": "qIxlZ7Ei8KvWlyQH"}
# Takes sent to the owner 2026-12-12: (voice, semitones, tempo); 0 and 1.0 = no processing.
# The owner heard D as robotic (heavy shift and stretch), so E-J use little or none.
TAKES = {"A": ("edwin", -3, 0.9), "B": ("hugh", -3, 0.9), "C": ("spencer", -3, 0.9), "D": ("edwin", -5, 0.85),
         "E": ("aldric", 0, 1.0), "F": ("bramwell", 0, 1.0), "G": ("miles", 0, 1.0), "H": ("preston", 0, 1.0),
         "I": ("edwin", 0, 1.0), "J": ("edwin", -2, 1.0), "K": ("edwin", 0, 1.0)}


def pitch_spread(wav):
    import numpy as np, parselmouth
    f = parselmouth.Sound(wav).to_pitch(time_step=0.01, pitch_floor=60, pitch_ceiling=300).selected_array["frequency"]
    f = f[f > 0]
    if len(f) == 0:
        return 0.0
    s = 12 * np.log2(f / np.median(f))
    return float(np.std(s[np.abs(s) < 7]))
# Spoken forms where the caption text reads wrong aloud (pauses, the made-up word).
SPOKEN = {
    "n.open.home": "Beneath the great iron ridge... a family of dust settles in for the night. Nothing is happening. It is perfect.",
    "n.open.imu": "The dust have a word for this. Ee-moo. It means... I miss you.",
}


def read_lines():
    script = open(os.path.join(ROOT, "src/script/narrator.ts"), encoding="utf-8").read()
    keys = re.findall(r"key: '([^']+)', speaker: 'narrator'", script)
    cfg = open(os.path.join(ROOT, "src/config.ts"), encoding="utf-8").read()
    out = {}
    for k in dict.fromkeys(keys):
        m = re.search(r"^\s*'" + re.escape(k) + r"': '((?:[^'\\]|\\.)*)',\s*$", cfg, re.M)
        if m is None:
            sys.exit(f"missing STRINGS key {k}")
        out[k] = m.group(1).replace("\\'", "'")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--take", default="K", choices=sorted(TAKES))
    ap.add_argument("--seeds", default=8, type=int)
    ap.add_argument("--only", default="")
    ap.add_argument("--kbps", default=48, type=int)
    a = ap.parse_args()
    voice, st, tempo = TAKES[a.take]
    lines = read_lines()
    only = set(filter(None, a.only.split(",")))
    clip_dir = os.path.join(ROOT, "clips/narrator")
    os.makedirs(clip_dir, exist_ok=True)
    manifest_p = os.path.join(clip_dir, "manifest.json")
    manifest = json.load(open(manifest_p)) if os.path.exists(manifest_p) else {}
    import ptts
    ptts.set_num_threads(2)
    tts = None
    for key, text in lines.items():
        spoken = SPOKEN.get(key, text)
        nseeds = a.seeds if a.take == "K" else 1
        sig = hashlib.sha1(f"{a.take}|{a.kbps}|{nseeds}|{spoken}".encode()).hexdigest()[:12]
        mp3 = os.path.join(clip_dir, key + ".mp3")
        if (only and key not in only) or (manifest.get(key, {}).get("sig") == sig and os.path.exists(mp3)):
            continue
        if tts is None:
            tts = ptts.TTS("hf://gradium/phonon-31m-en", lang="en", quant="q8")
        with tempfile.TemporaryDirectory() as td:
            best = None
            for seed in (range(1, nseeds + 1) if nseeds > 1 else [7]):
                w = os.path.join(td, f"s{seed}.wav")
                tts.save(w, spoken, voice=VOICES[voice], seed=seed)
                sp = pitch_spread(w) if nseeds > 1 else 0.0
                if best is None or sp > best[0]:
                    best = (sp, seed, w)
            spread, seed, wav = best
            shift = "" if st == 0 and tempo == 1.0 else (
                f"rubberband=pitch={2 ** (st / 12):.4f}:tempo={tempo}:formant=preserved:pitchq=quality:"
                "window=long:smoothing=on:transients=smooth:phase=independent,")
            af = (shift + "loudnorm=I=-16:TP=-1.5:LRA=11,silenceremove=start_periods=1:start_threshold=-50dB,"
                  "areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse")
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-af", af, "-ac", "1", "-ar", "24000",
                            "-b:a", f"{a.kbps}k", mp3], check=True)
        dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                             "-of", "csv=p=0", mp3]).decode().strip())
        manifest[key] = {"sig": sig, "take": a.take, "spoken": spoken, "seconds": round(dur, 2), "seed": seed,
                         "pitch_spread_st": round(spread, 2)}
        print(f"OK {key} {dur:.2f}s {os.path.getsize(mp3)} B seed {seed} spread {spread:.2f} st")
    json.dump(manifest, open(manifest_p, "w"), indent=1, sort_keys=True)
    # Module: only keys still in the script.
    rows, total = [], 0
    for key in lines:
        p = os.path.join(clip_dir, key + ".mp3")
        if not os.path.exists(p):
            continue
        b = open(p, "rb").read()
        total += len(b)
        rows.append(f"  '{key}': '{base64.b64encode(b).decode()}',")
    ts = ("// Generated by scripts/voice/narrator_clips.py: do not edit. Narrator clips as base64 MP3\n"
          "// (decision 118). Keys missing here fall back to the browser speech voice.\n\n"
          "import type { StringKey } from '../config';\n\n"
          "export const NARRATOR_CLIPS: Partial<Record<StringKey, string>> = {\n" + "\n".join(rows) + "\n};\n")
    open(os.path.join(ROOT, "src/script/narratorClips.ts"), "w").write(ts)
    print(f"clips={len(rows)} of {len(lines)} mp3_bytes={total} base64_bytes={sum(len(r) for r in rows)}")


if __name__ == "__main__":
    main()
