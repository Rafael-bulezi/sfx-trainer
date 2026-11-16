"""Curated import of creator SFX packs into assets/sfx.

Sources and licence notes live in 3-Resources/sound-design/sfx-packs/PACKS.md.
Each entry keeps its original folder/file so a rating can be traced back to the
pack it came from. Output is 48 kHz mono PCM16, peak-normalised, with true-silence
padding trimmed (quieter riser intros are preserved).
"""
import os

import numpy as np
import soundfile as sf
import librosa

PACKS = r"C:\Users\rafae\Documents\3-Resources\sound-design\sfx-packs"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "assets", "sfx")
SR = 48000
PEAK = 0.89

ITEMS = [
    # harrisonniap — Essentials SFX Pack (Gumroad, claimed free)
    ("ess-cinematic-impact", "extracted/harrisonniap/Essentials SFX Pack/Cinematic Impact.WAV"),
    ("ess-metallic-riser", "extracted/harrisonniap/Essentials SFX Pack/Metallic Riser.WAV"),
    ("ess-reverse-crash", "extracted/harrisonniap/Essentials SFX Pack/Reverse Crash.WAV"),
    ("ess-message-tone", "extracted/harrisonniap/Essentials SFX Pack/Message Tone.WAV"),
    ("ess-camera-shutter", "extracted/harrisonniap/Essentials SFX Pack/Camera Shutter.WAV"),
    ("ess-mac-typing", "extracted/harrisonniap/Essentials SFX Pack/Mac Typing.WAV"),
    # kenyset — free SFX pack (Drive)
    ("ks-sharp-pop", "extracted/kenyset/creatorshome-sharp-pop-328170.mp3"),
    ("ks-confirm-tap", "extracted/kenyset/confirm-tap-394001.mp3"),
    ("ks-bright-notification", "extracted/kenyset/bright-notification-352449.mp3"),
    ("ks-flipcard", "extracted/kenyset/flipcard-91468.mp3"),
    ("ks-mouse-click", "extracted/kenyset/mouse-click-290204.mp3"),
    ("ks-whoosh-velocity", "extracted/kenyset/whoosh-velocity-383019.mp3"),
    # sharvarion — free SFX pack (Drive)
    ("sh-interface-open", "raw/sharvarion/interface open [small].mp3"),
    ("sh-hover", "raw/sharvarion/hover.mp3"),
    ("sh-digital", "raw/sharvarion/digital.mp3"),
    ("sh-click-short", "raw/sharvarion/click [short].mp3"),
    ("sh-text-layers", "raw/sharvarion/text [all layers].mp3"),
    # denizdemirvideo — free SFX pack (Drive)
    ("dz-camera-flash", "raw/deniz/Camera Flash.wav"),
    ("dz-movement-sweetener", "raw/deniz/Movement Sweetener.wav"),
    ("dz-hard-camera-riser", "raw/deniz/Hard camera riser.wav"),
    # speedy.edits__ — free SFX pack (Drive)
    ("sp-error", "raw/speedy_edits2/Error.wav"),
    ("sp-slice-whoosh", "raw/speedy_edits2/Slice Woosh.wav"),
    ("sp-dark-gravel-hit", "raw/speedy_edits2/Dark gravel hit.wav"),
]


def trim_true_silence(y, sr, floor=1e-4, keep=0.02):
    loud = np.flatnonzero(np.abs(y) > floor)
    if loud.size == 0:
        return y
    pad = int(keep * sr)
    a = max(0, loud[0] - pad)
    b = min(len(y), loud[-1] + pad)
    return y[a:b]


def convert(src, dst):
    y, sr = sf.read(src, dtype="float32", always_2d=False)
    if y.ndim > 1:
        y = y.mean(axis=1)
    if sr != SR:
        y = librosa.resample(y, orig_sr=sr, target_sr=SR)
    y = np.asarray(y, dtype=np.float32)
    y = trim_true_silence(y, SR)
    peak = float(np.max(np.abs(y))) or 1.0
    y = y * (PEAK / peak)
    fade = min(int(0.005 * SR), len(y) // 2)
    if fade:
        y[:fade] *= np.linspace(0, 1, fade, dtype=np.float32)
        y[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
    sf.write(dst, y, SR, subtype="PCM_16")
    return len(y) / SR


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, rel in ITEMS:
        src = os.path.join(PACKS, rel)
        dst = os.path.join(OUT, name + ".wav")
        dur = convert(src, dst)
        print("%-24s %5.2fs  <- %s" % (name, dur, rel))


if __name__ == "__main__":
    main()
