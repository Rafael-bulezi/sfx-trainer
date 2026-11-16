"""Cut 5-second generator output down to each catalog job's target length.

The web generators emit fixed 5 s clips; the catalog needs 0.06-2.2 s events.
This finds the loudest moment, places it according to the sound's family
(risers end on their peak, sweeps centre it, accents start just before it),
fades the edges and writes 48 kHz mono files named exactly like the catalog.
"""
import json
import sys
import wave
from pathlib import Path

import numpy as np
from scipy.signal import resample_poly

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "model/generated/overchat"
OUT = SRC / "trimmed"
CATALOG = json.loads((ROOT / "catalog.json").read_text(encoding="utf-8"))
TARGET_SR = 48000

PEAK_ANCHOR = {"riser": 0.98, "connector": 0.5}
DEFAULT_ANCHOR = 0.05


def read_mono(path):
    with wave.open(str(path), "rb") as w:
        sr, ch, n = w.getframerate(), w.getnchannels(), w.getnframes()
        raw = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32) / 32768
    if ch > 1:
        raw = raw.reshape(-1, ch).mean(axis=1)
    return raw, sr


def envelope(x, sr, hop_s=0.01):
    hop = max(1, int(sr * hop_s))
    frames = len(x) // hop
    return np.sqrt((x[: frames * hop].reshape(frames, hop) ** 2).mean(axis=1) + 1e-12)


def trim(x, sr, target, group):
    env = envelope(x, sr)
    peak = int(np.argmax(env)) * 0.01
    anchor = PEAK_ANCHOR.get(group, DEFAULT_ANCHOR)
    start = peak - target * anchor
    start = min(max(0.0, start), max(0.0, len(x) / sr - target))
    a, b = int(start * sr), int((start + target) * sr)
    seg = x[a:b].copy()

    fade_in = max(1, int(0.003 * sr))
    fade_out = max(1, int((0.008 if group == "riser" else 0.02) * sr))
    seg[:fade_in] *= np.linspace(0, 1, fade_in, dtype=np.float32)
    seg[-fade_out:] *= np.linspace(1, 0, fade_out, dtype=np.float32)

    peak_amp = float(np.abs(seg).max()) or 1.0
    seg *= (10 ** (-3 / 20)) / peak_amp
    return seg, start, peak


def write_wav(path, x, sr):
    pcm = np.clip(x * 32768, -32768, 32767).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    sounds = {k[:-4] if k.endswith(".wav") else k: v for k, v in CATALOG["sounds"].items()}
    rows, failures = [], 0
    for src in sorted(SRC.glob("*.wav")):
        job = src.stem
        job = job[3:] if job.startswith("oc-") else job
        entry = sounds.get(job)
        if not entry:
            print(f"SKIP | {src.name} | not a catalog job")
            continue
        x, sr = read_mono(src)
        target = float(entry["duration"])
        group = entry.get("selectionGroup", "")
        seg, start, peak = trim(x, sr, target, group)
        seg48 = resample_poly(seg, TARGET_SR, sr).astype(np.float32)
        dest = OUT / src.name
        write_wav(dest, seg48, TARGET_SR)

        with wave.open(str(dest), "rb") as w:
            dur = w.getnframes() / w.getframerate()
            mono = w.getnchannels() == 1 and w.getframerate() == TARGET_SR
        ok = abs(dur - target) < 0.002 and mono
        failures += 0 if ok else 1
        print(f"{'PASS' if ok else 'FAIL'} | {src.name} | {dur:.3f}s in {target:.3f} | group {group} | peak at {peak:.2f}s, cut {start:.2f}-{start + target:.2f}s")
        rows.append({"file": src.name, "job": job, "group": group, "target": target,
                     "duration": round(dur, 3), "sourcePeak": round(peak, 3),
                     "cutStart": round(start, 3), "cutEnd": round(start + target, 3)})

    (OUT / "manifest.json").write_text(json.dumps({"source": str(SRC), "files": rows}, indent=1), encoding="utf-8")
    print(f"\n{len(rows)} files trimmed to {OUT}")
    if failures:
        print(f"{failures} FAILED")
        sys.exit(1)


if __name__ == "__main__":
    main()
