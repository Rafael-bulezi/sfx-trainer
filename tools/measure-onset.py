"""Measure the audible onset of every catalog sound and store it as onsetSec.

Onset = first 5 ms hop whose RMS reaches 10% of the loudest hop. A cue fired at
the visual beat with a slow onset sounds late, so the cue sheet subtracts this
value from the event time.
"""
import json
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "catalog.json"


def onset_seconds(path):
    with wave.open(str(path), "rb") as w:
        frames = w.getnframes()
        rate = w.getframerate()
        channels = w.getnchannels()
        width = w.getsampwidth()
        raw = w.readframes(frames)
    if width != 2:
        return None
    x = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
    if channels > 1:
        x = x.reshape(-1, channels).mean(axis=1)
    hop = max(1, int(rate * 0.005))
    if len(x) < hop * 2:
        return 0.0
    env = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2)) for i in range(0, len(x) - hop, hop)])
    peak = float(env.max())
    if peak <= 0:
        return None
    idx = int(np.argmax(env > peak * 0.1))
    # a 5 ms grid is too coarse on its own: refine inside the winning hop
    start = idx * hop
    window = x[start:start + hop]
    above = np.nonzero(np.abs(window) > float(np.abs(window).max()) * 0.1)[0]
    refine = int(above[0]) if len(above) else 0
    return round((start + refine) / rate, 3)


def main():
    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    measured = 0
    missing = []
    for name, sound in catalog["sounds"].items():
        path = ROOT / sound["path"]
        if not path.exists():
            missing.append(name)
            continue
        value = onset_seconds(path)
        if value is None:
            missing.append(name)
            continue
        v = round(value, 3) if value else 0
        sound["onsetSec"] = int(v) if float(v).is_integer() else v
        measured += 1
    # onsets are derived data: keep the catalog version and note owned by the generator
    body = json.dumps(catalog, ensure_ascii=False, indent=2) + "\n"
    CATALOG.write_text(body, encoding="utf-8", newline="\n")
    (ROOT / "catalog.js").write_text(
        "window.SFX_CATALOG = " + json.dumps(catalog, ensure_ascii=False, indent=2).replace("\n", "\r\n") + ";\r\n",
        encoding="utf-8",
        newline="",
    )
    slow = sorted(((s["onsetSec"], n) for n, s in catalog["sounds"].items() if "onsetSec" in s), reverse=True)[:6]
    print(f"catalog v{catalog['version']}: onset measured for {measured} sounds, {len(missing)} missing")
    for value, name in slow:
        print(f"  slowest onset: {name} {value}s")
    if missing:
        print("  missing:", ", ".join(missing))


if __name__ == "__main__":
    main()
