#!/usr/bin/env python3
"""Music prep (batch 23b): the owner's Gemini tracks -> in-game loops.

For each cue: find a loop inside the track (not end to start: every track fades out), by
matching harmony and timbre a loop length apart; fine-align the seam on the waveform; blend
the seam; bring the loop to the target loudness and true peak; pad it with its own head and
tail so a decoder's start offset cannot break the seam; encode mono MP3. The sting is the
brightest few seconds instead, not looped. Then decode every MP3 again and measure the seam.

Usage: python3 scripts/music/prep_music.py SRC_DIR [--only key,key] [--review OUT.mp3]
SRC_DIR holds the owner's ten MP3s under their Gemini names (docs/MUSIC.md).
Writes clips/music/KEY.mp3, clips/music/index.json, clips/music/manifest.json and
src/script/musicLoops.ts. Needs ffmpeg with libmp3lame, numpy.
"""
import argparse
import json
import os
import re
import subprocess
import sys

import numpy as np

# ---- Settings (every value the owner may want to change) ----
# Cue key -> the source file's stem (docs/MUSIC.md table, prompt order).
CUES = [
    ('theme', 'when_the_ice_gives_way'),
    ('home', 'beside_the_iron_stove'),
    ('thicket', 'paths_through_the_wool'),
    ('tangle', 'the_silent_tangle'),
    ('den', 'the_thicket_s_watch'),
    ('boss', 'sovereign_of_the_thicket'),
    ('mu', 'the_geometry_of_breath'),
    ('ending', 'sunlight_on_the_floor'),
    ('underbed', 'the_ancient_lung'),
    ('sting', 'morning_ascent'),
    # Batch 92 (session 17): the T2/T3 rooms and the Prism fight, Gemini, prompts in
    # claude/Music-Prompts-T2-T3.md (mapped by title to prompt).
    ('shelf', 'parchment_staircase'),
    ('desk', 'canyon_on_the_desk'),
    ('cables', 'twelve-gauge_canopy'),
    ('sill', 'where_the_light_stays'),
    ('toybox', 'winding_key_in_the_dark'),
    ('bin', 'crumpled_intentions'),
    ('prism', 'the_prism_s_reach'),
]
# Cues cut as a one-shot instead of a loop.
ONE_SHOT = {'sting'}
# Loop length range in seconds, and the length preferred when two candidates score alike.
LOOP_MIN_S = 40.0
LOOP_MAX_S = 66.0
LOOP_PREF_S = 56.0
# Score lost per second away from the preferred length.
LEN_PENALTY = 0.002
# Score lost per dB of level difference between the two sides of the seam.
LEVEL_PENALTY = 0.03
# Seconds of music compared around the seam.
MATCH_WIN_S = 4.0
# Intro skipped: the larger of these seconds and this share of the track.
SKIP_INTRO_S = 8.0
SKIP_INTRO_FRAC = 0.06
# The fade-out starts where the level stays this many dB under the track's median.
FADE_DB = 12.0
# Seam timing refinement: +- seconds searched on the onset envelope (hop ONSET_HOP samples at
# the analysis rate) over ONSET_WIN_S of music, then +- ALIGN_S on the waveform.
ONSET_SEARCH_S = 0.12
ONSET_HOP = 64
ONSET_WIN_S = 8.0
ALIGN_S = 0.004
# Equal-power blend across the seam, seconds.
SEAM_BLEND_S = 0.3
# Head and tail padding around the loop, seconds (covers any decoder start offset).
PAD_S = 0.5
# One-shot length, fade in and fade out, seconds.
STING_S = 3.0
STING_FADE_IN_S = 0.015
STING_FADE_OUT_S = 0.4
# Target integrated loudness (LUFS) and ceiling (dBTP) for every cue.
TARGET_LUFS = -18.0
CEILING_DBTP = -1.5
# Output: mono MP3 at this bit rate and sample rate.
OUT_KBPS = 48
OUT_RATE = 44100
# Analysis sample rate, FFT size and hop.
AN_RATE = 22050
AN_FFT = 2048
AN_HOP = 1024
# The seam check fails when the jump at the seam exceeds the track's 99.9th percentile
# step by this factor.
SEAM_JUMP_MAX = 1.5
# Review file: seconds before and after each seam, and the gap between cues.
REVIEW_SIDE_S = 8.0
REVIEW_GAP_S = 1.0

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def run(cmd, data=None):
    r = subprocess.run(cmd, input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if r.returncode != 0:
        sys.exit('ffmpeg failed: ' + ' '.join(cmd) + '\n' + r.stderr.decode()[-800:])
    return r


def decode(path, rate):
    out = run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(rate), '-f', 'f32le', '-']).stdout
    return np.frombuffer(out, dtype=np.float32).astype(np.float64)


def encode(x, rate, path, kbps):
    pcm = np.clip(x, -1.0, 1.0).astype(np.float32).tobytes()
    run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-',
         '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-ar', str(rate), path], pcm)


def loudness(x, rate):
    """Integrated LUFS and true peak dBTP by ffmpeg's ebur128."""
    pcm = x.astype(np.float32).tobytes()
    err = run(['ffmpeg', '-nostats', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-',
               '-af', 'ebur128=peak=true', '-f', 'null', '-'], pcm).stderr.decode()
    summ = err[err.rfind('Summary:'):]
    i = float(re.search(r'I:\s+(-?[\d.]+|-inf)\s+LUFS', summ).group(1))
    tp = float(re.search(r'Peak:\s+(-?[\d.]+|-inf)\s+dBFS', summ).group(1))
    return i, tp


def features(x):
    """Per-frame chroma plus log band energies, rows L2-normalised; and frame level in dB."""
    n = (len(x) - AN_FFT) // AN_HOP + 1
    idx = np.arange(AN_FFT)[None, :] + AN_HOP * np.arange(n)[:, None]
    win = np.hanning(AN_FFT)
    mag = np.abs(np.fft.rfft(x[idx] * win, axis=1))
    freqs = np.fft.rfftfreq(AN_FFT, 1.0 / AN_RATE)
    ok = (freqs >= 55) & (freqs <= 5000)
    pc = (np.round(12 * np.log2(freqs[ok] / 440.0)) % 12).astype(int)
    chroma = np.zeros((n, 12))
    for k in range(12):
        chroma[:, k] = mag[:, ok][:, pc == k].sum(axis=1)
    chroma /= np.linalg.norm(chroma, axis=1, keepdims=True) + 1e-9
    edges = np.geomspace(40, 10000, 17)
    bands = np.stack([mag[:, (freqs >= edges[i]) & (freqs < edges[i + 1])].sum(axis=1) for i in range(16)], axis=1)
    bands = np.log(bands + 1e-6)
    bands = (bands - bands.mean(axis=0)) / (bands.std(axis=0) + 1e-9)
    bands /= np.linalg.norm(bands, axis=1, keepdims=True) + 1e-9
    f = np.concatenate([chroma, 0.7 * bands], axis=1)
    f /= np.linalg.norm(f, axis=1, keepdims=True) + 1e-9
    rms = np.sqrt((x[idx] ** 2).mean(axis=1))
    db = 20 * np.log10(rms + 1e-9)
    return f, db


def find_loop(x_an):
    """Best (start s, length s, score) for a loop inside the track."""
    f, db = features(x_an)
    fps = AN_RATE / AN_HOP
    n = len(f)
    med = np.median(db)
    loud = np.where(db > med - FADE_DB)[0]
    end_f = int(loud[-1]) if len(loud) else n - 1
    start_f = int(max(SKIP_INTRO_S, SKIP_INTRO_FRAC * n / fps) * fps)
    half = int(MATCH_WIN_S * fps / 2)
    lmin, lmax = int(LOOP_MIN_S * fps), int(LOOP_MAX_S * fps)
    best = (-1e9, 0, 0)
    c = np.ones(2 * half + 1)
    for lag in range(lmin, lmax + 1):
        lo, hi = start_f + half, end_f - lag - half
        if hi <= lo:
            continue
        sim = np.einsum('ij,ij->i', f[:n - lag], f[lag:])
        win = np.convolve(sim, c, mode='same') / len(c)
        lev = np.abs(db[:n - lag] - db[lag:])
        levw = np.convolve(lev, c, mode='same') / len(c)
        score = win[lo:hi] - LEVEL_PENALTY * levw[lo:hi]
        i = int(np.argmax(score))
        s = score[i] - LEN_PENALTY * abs(lag / fps - LOOP_PREF_S)
        if s > best[0]:
            best = (s, lo + i, lag)
    if best[0] <= -1e8:
        sys.exit('track too short for the loop range')
    s, a, lag = best
    return a * AN_HOP / AN_RATE, lag * AN_HOP / AN_RATE, float(s)


def onset_env(x):
    """Spectral flux per ONSET_HOP samples at the analysis rate."""
    n_fft = 512
    n = (len(x) - n_fft) // ONSET_HOP + 1
    idx = np.arange(n_fft)[None, :] + ONSET_HOP * np.arange(n)[:, None]
    mag = np.log1p(np.abs(np.fft.rfft(x[idx] * np.hanning(n_fft), axis=1)))
    flux = np.maximum(mag[1:] - mag[:-1], 0).sum(axis=1)
    return np.concatenate([[0.0], flux - flux.mean()])


def refine(x_an, a_s, len_s):
    """Loop length refined on the onset envelope so beats land on time across the seam."""
    env = onset_env(x_an)
    eps = AN_RATE / ONSET_HOP
    a = int(a_s * eps)
    h = int(ONSET_WIN_S * eps / 2)
    r = int(ONSET_SEARCH_S * eps)
    lag0 = int(round(len_s * eps))
    lo = max(0, a - h)
    ref = env[lo:a + h]
    best, best_k = -1e18, 0
    for k in range(-r, r + 1):
        seg = env[lo + lag0 + k:a + h + lag0 + k]
        if len(seg) != len(ref):
            continue
        c = float(np.dot(ref, seg))
        if c > best:
            best, best_k = c, k
    return (lag0 + best_k) / eps


def align(x, a, b, rate):
    """Moves b (samples) within +-ALIGN_S so the waveform after b best matches after a."""
    w = int(0.05 * rate)
    r = int(ALIGN_S * rate)
    ref = x[a:a + w]
    seg = x[b - r:b + r + w]
    cc = np.correlate(seg, ref, mode='valid')
    e = np.sqrt(np.convolve(seg ** 2, np.ones(w), mode='valid')) * (np.linalg.norm(ref) + 1e-9)
    k = int(np.argmax(cc / (e + 1e-9)))
    return b - r + k


def make_loop(x, rate, a_s, len_s):
    a = int(round(a_s * rate))
    b = align(x, a, a + int(round(len_s * rate)), rate)
    y = x[a:b].copy()
    m = int(SEAM_BLEND_S * rate)
    t = np.linspace(0, np.pi / 2, m)
    y[-m:] = y[-m:] * np.cos(t) + x[a - m:a] * np.sin(t)
    return y, a, b


def make_sting(x, rate):
    hop = int(0.05 * rate)
    n = len(x) // hop
    fr = x[:n * hop].reshape(n, hop)
    spec = np.abs(np.fft.rfft(fr * np.hanning(hop), axis=1))
    freqs = np.fft.rfftfreq(hop, 1.0 / rate)
    cen = (spec * freqs).sum(axis=1) / (spec.sum(axis=1) + 1e-9)
    rms = np.sqrt((fr ** 2).mean(axis=1))
    bright = (cen / (cen.max() + 1e-9)) * (rms / (rms.max() + 1e-9))
    w = int(STING_S * rate / hop)
    score = np.convolve(bright, np.ones(w), mode='valid')
    i = int(np.argmax(score))
    s = i * hop
    y = x[s:s + int(STING_S * rate)].copy()
    fi, fo = int(STING_FADE_IN_S * rate), int(STING_FADE_OUT_S * rate)
    y[:fi] *= np.linspace(0, 1, fi)
    y[-fo:] *= np.cos(np.linspace(0, np.pi / 2, fo))
    return y, s


def level(y, rate):
    lufs, tp = loudness(y, rate)
    g = TARGET_LUFS - lufs
    if tp + g > CEILING_DBTP:
        g = CEILING_DBTP - tp
    out = y * 10 ** (g / 20)
    lufs2, tp2 = loudness(out, rate)
    return out, lufs, tp, lufs2, tp2


def seam_check(path, start_s, end_s):
    """Decodes the MP3 as a browser would, loops it once, and compares the step at the seam
    with the loop's own 99.9th percentile step. Returns (ratio, pass)."""
    d = decode(path, OUT_RATE)
    ls, le = int(round(start_s * OUT_RATE)), int(round(end_s * OUT_RATE))
    body = d[ls:le]
    jump = abs(body[0] - body[-1])
    typ = np.percentile(np.abs(np.diff(body)), 99.9) + 1e-9
    ratio = float(jump / typ)
    return ratio, ratio <= SEAM_JUMP_MAX


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('--only', default='')
    ap.add_argument('--review', default='')
    args = ap.parse_args()
    only = set(k for k in args.only.split(',') if k)
    out_dir = os.path.join(ROOT, 'clips', 'music')
    os.makedirs(out_dir, exist_ok=True)
    man_path = os.path.join(out_dir, 'manifest.json')
    manifest = json.load(open(man_path)) if os.path.exists(man_path) else {}
    review = []
    fails = 0
    for key, stem in CUES:
        if only and key not in only:
            continue
        src = os.path.join(args.src, stem + '.mp3')
        if not os.path.exists(src):
            print(f'MISSING {key} {src}')
            fails += 1
            continue
        x = decode(src, OUT_RATE)
        dst = os.path.join(out_dir, key + '.mp3')
        if key in ONE_SHOT:
            y, s = make_sting(x, OUT_RATE)
            y, l0, t0, l1, t1 = level(y, OUT_RATE)
            encode(y, OUT_RATE, dst, OUT_KBPS)
            manifest[key] = {'source': stem, 'from_s': round(s / OUT_RATE, 3), 'length_s': STING_S,
                             'loop': False, 'in_lufs': l0, 'in_dbtp': t0, 'lufs': l1, 'dbtp': t1}
            print(f'CUE {key} one-shot from {s / OUT_RATE:.2f}s, {l0:.1f}->{l1:.1f} LUFS, peak {t1:.1f} dBTP')
            review.append(y)
            continue
        x_an = decode(src, AN_RATE)
        a_s, len_s, score = find_loop(x_an)
        len_s = refine(x_an, a_s, len_s)
        y, a, b = make_loop(x, OUT_RATE, a_s, len_s)
        y, l0, t0, l1, t1 = level(y, OUT_RATE)
        pad = int(PAD_S * OUT_RATE)
        padded = np.concatenate([y[-pad:], y, y[:pad]])
        encode(padded, OUT_RATE, dst, OUT_KBPS)
        start_s, end_s = PAD_S, PAD_S + len(y) / OUT_RATE
        ratio, ok = seam_check(dst, start_s, end_s)
        fails += 0 if ok else 1
        manifest[key] = {'source': stem, 'from_s': round(a / OUT_RATE, 3), 'to_s': round(b / OUT_RATE, 3),
                         'loop': True, 'loop_start_s': round(start_s, 5), 'loop_end_s': round(end_s, 5),
                         'match': round(score, 4), 'in_lufs': l0, 'in_dbtp': t0, 'lufs': l1, 'dbtp': t1,
                         'seam_ratio': round(ratio, 3)}
        print(f'CUE {key} loop {a / OUT_RATE:.2f}-{b / OUT_RATE:.2f}s ({len(y) / OUT_RATE:.2f}s) match {score:.3f}, '
              f'{l0:.1f}->{l1:.1f} LUFS, peak {t1:.1f} dBTP, seam {ratio:.2f} {"PASS" if ok else "FAIL"}')
        side = int(REVIEW_SIDE_S * OUT_RATE)
        review.append(np.concatenate([y[-side:], y[:side]]))
    keys = [k for k, _ in CUES if k in manifest]
    json.dump(keys, open(os.path.join(out_dir, 'index.json'), 'w'), indent=0)
    json.dump(manifest, open(man_path, 'w'), indent=1)
    write_ts(manifest)
    if args.review and review:
        gap = np.zeros(int(REVIEW_GAP_S * OUT_RATE))
        encode(np.concatenate([np.concatenate([r, gap]) for r in review]), OUT_RATE, args.review, 96)
        print(f'REVIEW {args.review}')
    print(f'MUSICPREP {"FAIL" if fails else "PASS"} {len(keys)} cues, {fails} failing')
    sys.exit(1 if fails else 0)


def write_ts(manifest):
    lines = ['// Generated by scripts/music/prep_music.py: loop points of each music cue (seconds',
             '// in the decoded clip). A one-shot cue has start = end = 0. Do not edit by hand.',
             '',
             'export const MUSIC_LOOPS: Readonly<Record<string, { readonly start: number; readonly end: number }>> = {']
    for key, _ in CUES:
        m = manifest.get(key)
        if m is None:
            continue
        s, e = (m['loop_start_s'], m['loop_end_s']) if m['loop'] else (0, 0)
        lines.append(f'  {key}: {{ start: {s}, end: {e} }},')
    lines.append('};')
    open(os.path.join(ROOT, 'src', 'script', 'musicLoops.ts'), 'w').write('\n'.join(lines) + '\n')


if __name__ == '__main__':
    main()
