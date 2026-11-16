"""Generate the owned SFX pack from scratch (no samples, no third-party audio).

  python model/make_owned_sfx.py                 # render all + catalog.json/.js
  python model/make_owned_sfx.py --only whoosh   # render a subset by name match
  python model/make_owned_sfx.py --catalog-only  # rewrite catalog entries only

Every file is 48 kHz, 16-bit PCM WAV, loudness-matched by 100 ms max RMS,
peak-capped, trimmed at the head and written to assets/sfx/own-*.wav.
Writes model/owned-sfx.json (manifest + measurements + sha256) and
model/owned-qc-contact-sheet.png.
"""
import argparse
import hashlib
import json
import os
import time

import numpy as np
import soundfile as sf
from PIL import Image, ImageDraw, ImageFont
from scipy import signal

SR = 48000
HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.dirname(HERE)
OUT_DIR = os.path.join(TOOL, "assets", "sfx")
CATALOG = os.path.join(TOOL, "catalog.json")
CATALOG_JS = os.path.join(TOOL, "catalog.js")
MANIFEST = os.path.join(HERE, "owned-sfx.json")
SHEET = os.path.join(HERE, "owned-qc-contact-sheet.png")
ORIGIN = "Original synthesis - model/make_owned_sfx.py"
LICENSE = "Original synthesis - owned, no third-party samples"
AUTHOR = "razlo digital"
KIND_LABELS = {
    "punctuation": "Text punctuation",
    "transition": "Transitions",
    "confirmation": "Confirmation",
    "texture": "Texture",
    "impact": "Impact",
}


def rng_for(name):
    return np.random.default_rng(int(hashlib.sha256(name.encode()).hexdigest()[:8], 16))


def t_axis(dur):
    return np.arange(int(round(dur * SR)), dtype=np.float32)


def normalize(x):
    return (x / max(float(np.max(np.abs(x))), 1e-9)).astype(np.float32)


def mono_of(x):
    return x.mean(axis=1) if x.ndim == 2 else x


def as_stereo(x):
    if x.ndim == 2:
        return x.astype(np.float32)
    return np.stack([x, x], axis=1).astype(np.float32)


def pink(rng, n):
    x = rng.standard_normal(n)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    f[0] = f[1]
    X = np.fft.rfft(x) / np.sqrt(f / 1000.0)
    return normalize(np.fft.irfft(X, n))


def brown(rng, n):
    x = rng.standard_normal(n)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    X = np.fft.rfft(x) / np.maximum(f, 20.0)
    return normalize(np.fft.irfft(X, n))


def env_exp(n, attack=0.003, decay=0.2):
    t = np.arange(n) / SR
    return (np.clip(t / max(attack, 1e-5), 0, 1) * np.exp(-t / max(decay, 1e-5))).astype(np.float32)


def env_peak(n, a=0.45):
    t = np.linspace(0, 1, n, endpoint=False)
    up = np.sin(np.pi / 2 * np.clip(t / max(a, 1e-4), 0, 1)) ** 2
    down = np.cos(np.pi / 2 * np.clip((t - a) / max(1 - a, 1e-4), 0, 1)) ** 2
    return (up * down).astype(np.float32)


def fade_tail(x, ms=3.0):
    n = min(len(x), max(2, int(ms * SR / 1000)))
    x = x.copy()
    ramp = np.linspace(1, 0, n, dtype=np.float32)
    if x.ndim == 2:
        x[-n:] *= ramp[:, None]
    else:
        x[-n:] *= ramp
    return x


def trim_head(x, thresh_db=-70, keep_ms=1.5):
    m = np.abs(mono_of(x))
    if not np.any(m > 0):
        return x
    floor = 10 ** (thresh_db / 20) * m.max()
    idx = int(np.argmax(m > floor))
    return x[max(0, idx - int(keep_ms * SR / 1000)):]


def sweep_sine(f0, f1, dur, curve="exp", phase=0.0):
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    if curve == "exp":
        k = np.log(max(f1, 1e-3) / max(f0, 1e-6))
        ph = 2 * np.pi * f0 * dur / k * (np.exp(k * t / dur) - 1)
    else:
        ph = 2 * np.pi * (f0 * t + 0.5 * (f1 - f0) * t * t / dur)
    return np.sin(ph + phase).astype(np.float32)


def saw_sweep(f0, f1, dur, detune=0.0):
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    freqs = f0 * np.exp(np.log(max(f1, 1e-3) / max(f0, 1e-6)) * t / dur) * (1 + detune)
    ph = 2 * np.pi * np.cumsum(freqs) / SR
    return (2 * ((ph / (2 * np.pi)) % 1.0) - 1).astype(np.float32)


def biquad(x, kind, fc, Q=0.707, gain_db=0.0):
    fc = float(np.clip(fc, 20.0, SR * 0.45))
    w0 = 2 * np.pi * fc / SR
    cw, sw = np.cos(w0), np.sin(w0)
    alpha = sw / (2 * Q)
    A = 10 ** (gain_db / 40)
    if kind == "lp":
        b = [(1 - cw) / 2, 1 - cw, (1 - cw) / 2]
        a = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == "hp":
        b = [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2]
        a = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == "bp":
        b = [alpha, 0, -alpha]
        a = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == "peak":
        b = [1 + alpha * A, -2 * cw, 1 - alpha * A]
        a = [1 + alpha / A, -2 * cw, 1 - alpha / A]
    else:
        raise ValueError(kind)
    b = np.array(b, dtype=np.float64) / a[0]
    a = np.array(a, dtype=np.float64) / a[0]
    return signal.lfilter(b, a, x).astype(np.float32)


def curve(dur, points):
    xs = np.array([p[0] for p in points], dtype=np.float64) * dur
    ys = np.log2(np.array([p[1] for p in points], dtype=np.float64))
    return lambda tt: 2.0 ** np.interp(tt, xs, ys)


def tv_eq(x, freq_at, width_oct=0.9, n_fft=1024, hop=256):
    f, tt, Z = signal.stft(x, fs=SR, nperseg=n_fft, noverlap=n_fft - hop, boundary="zeros")
    centers = np.clip(freq_at(tt), 20.0, SR * 0.45)
    lf = np.log2(np.maximum(f, 20.0))[:, None]
    lc = np.log2(centers)[None, :]
    mask = np.exp(-0.5 * ((lf - lc) / width_oct) ** 2)
    y = signal.istft(Z * mask, fs=SR, nperseg=n_fft, noverlap=n_fft - hop, boundary=True)[1]
    n = len(x)
    if len(y) < n:
        y = np.pad(y, (0, n - len(y)))
    return y[:n].astype(np.float32)


def add_reverb(x, rng, decay=0.5, mix=0.16, lp=5500, predelay=0.012):
    dry = mono_of(x)
    n_ir = max(64, int(decay * SR))
    tt = np.arange(n_ir) / SR
    wet = []
    for _ in range(2):
        ir = rng.standard_normal(n_ir) * np.exp(-tt / max(decay / 6.5, 1e-3))
        ir = biquad(ir, "lp", lp)
        ir /= max(float(np.sqrt(np.sum(ir ** 2))), 1e-9)
        wet.append(signal.fftconvolve(dry, ir, mode="full")[:len(dry)])
    wet = np.stack(wet, axis=1) * 0.8
    return as_stereo(dry) * (1 - mix) + wet * mix


def mix_layers(*layers):
    return np.sum(np.stack([normalize(sig) * gain for sig, gain in layers], axis=0), axis=0).astype(np.float32)


def bell_voice(rng, f0, dur, partials, strike=0.35, jitter=0.0007):
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    y = np.zeros(n, dtype=np.float32)
    for ratio, amp, decay in partials:
        f = f0 * ratio * (1 + rng.normal(0, jitter))
        y += amp * np.sin(2 * np.pi * f * t + rng.uniform(0, 2 * np.pi)) * np.exp(-t / decay)
    hit = biquad(rng.standard_normal(n), "hp", 2500) * env_exp(n, 0.0005, 0.004) * strike
    return normalize(y + hit)


def build_pop_tight(rng):
    n = int(0.14 * SR)
    body = sweep_sine(760, 210, 0.14) * env_exp(n, 0.001, 0.055)
    click = biquad(rng.standard_normal(n), "hp", 2200) * env_exp(n, 0.0004, 0.004) * 0.35
    return normalize(np.tanh(1.6 * (body + click)))


def build_pop_round(rng):
    n = int(0.24 * SR)
    body = sweep_sine(430, 150, 0.24) * env_exp(n, 0.004, 0.09)
    sec = 0.18 * np.sin(2 * np.pi * 2 * np.cumsum(430 * np.exp(np.log(150 / 430) * np.arange(n) / n)) / SR)
    sub = biquad(sec, "lp", 1800) * env_exp(n, 0.006, 0.1)
    return normalize(np.tanh(1.2 * (body + sub)))


def build_click_ui(rng):
    n = int(0.05 * SR)
    noise = biquad(rng.standard_normal(n), "bp", 2800, Q=1.8) * env_exp(n, 0.0004, 0.006)
    tone = np.sin(2 * np.pi * 1800 * np.arange(n) / SR) * env_exp(n, 0.0006, 0.008) * 0.5
    return normalize(noise + tone)


def build_click_mech(rng):
    n = int(0.1 * SR)
    out = np.zeros(n, dtype=np.float32)
    i = 0
    c1 = biquad(rng.standard_normal(n - i), "bp", 2400, Q=1.4) * env_exp(n - i, 0.0004, 0.005) * 0.8
    c1 += np.sin(2 * np.pi * 1200 * np.arange(n - i) / SR) * env_exp(n - i, 0.0006, 0.008) * 0.4
    out[i:] += c1
    i = int(0.03 * SR)
    c2 = biquad(rng.standard_normal(n - i), "bp", 1500, Q=1.2) * env_exp(n - i, 0.0005, 0.012) * 0.55
    c2 += np.sin(2 * np.pi * 620 * np.arange(n - i) / SR) * env_exp(n - i, 0.001, 0.025) * 0.4
    out[i:] += c2
    return normalize(out)


def build_bubble_pop(rng):
    n = int(0.12 * SR)
    body = sweep_sine(320, 1180, 0.12, curve="exp")
    env = np.clip(np.arange(n) / (0.075 * SR), 0, 1) ** 1.4
    env[int(0.078 * SR):] *= np.linspace(1, 0, n - int(0.078 * SR)) ** 3
    blip = biquad(rng.standard_normal(n), "bp", 2600, Q=2.0) * env_exp(n, 0.001, 0.012) * 0.25
    return normalize(body * env + blip)


def build_tick_metal(rng):
    n = int(0.16 * SR)
    t = np.arange(n) / SR
    y = np.zeros(n, dtype=np.float32)
    for f, a, d in [(2410, 0.6, 0.05), (3690, 0.45, 0.035), (5230, 0.3, 0.025), (7460, 0.18, 0.018)]:
        y += a * np.sin(2 * np.pi * f * (1 + rng.normal(0, 0.001)) * t) * np.exp(-t / d)
    y += biquad(rng.standard_normal(n), "hp", 3000) * env_exp(n, 0.0003, 0.003) * 0.3
    return normalize(y)


def build_swoosh_fast(rng):
    dur = 0.32
    n = int(dur * SR)
    stereo = []
    for ch in range(2):
        base = pink(rng, n)
        c = curve(dur, [(0, 2800), (0.45, 1100), (1, 520)])
        y = tv_eq(base, c, 0.8)
        y *= env_peak(n, 0.38)
        y += biquad(rng.standard_normal(n), "hp", 6500) * env_peak(n, 0.3) * 0.12
        stereo.append(normalize(y))
    return np.stack(stereo, axis=1)


def build_whoosh_air(rng):
    dur = 0.78
    n = int(dur * SR)
    stereo = []
    for ch in range(2):
        base = pink(rng, n)
        c = curve(dur, [(0, 380), (0.52, 4100), (1, 720)])
        y = tv_eq(base, c, 0.72)
        y *= env_peak(n, 0.48)
        air = biquad(rng.standard_normal(n), "hp", 6200) * env_peak(n, 0.55) * 0.16
        stereo.append(normalize(y + air))
    return np.stack(stereo, axis=1)


def build_whoosh_dark(rng):
    dur = 1.0
    n = int(dur * SR)
    stereo = []
    for ch in range(2):
        base = brown(rng, n)
        c = curve(dur, [(0, 140), (0.6, 1050), (1, 170)])
        y = tv_eq(base, c, 1.0)
        y *= env_peak(n, 0.52)
        sub = sweep_sine(62, 42, dur) * env_peak(n, 0.5) * 0.22
        stereo.append(normalize(y + sub))
    return np.stack(stereo, axis=1)


def build_riser_tension(rng):
    dur = 3.6
    n = int(dur * SR)
    t = np.arange(n) / SR
    stereo = []
    for ch in range(2):
        base = pink(rng, n)
        c = curve(dur, [(0, 240), (0.62, 2300), (1, 6800)])
        noise = tv_eq(base, c, 1.15) * (t / dur) ** 1.6
        air = biquad(rng.standard_normal(n), "hp", 7500) * (t / dur) ** 2.4 * 0.18
        stereo.append(normalize(noise + air))
    noise_st = np.stack(stereo, axis=1)
    tone = np.zeros(n, dtype=np.float32)
    for f0, amp in [(110, 0.5), (164.8, 0.32), (220, 0.2)]:
        tone += amp * saw_sweep(f0, f0 * 2.0, dur, detune=0.0)
        tone += amp * 0.75 * saw_sweep(f0, f0 * 2.0, dur, detune=0.004)
    tone = biquad(tone, "lp", 2400, Q=0.7)
    trem = 0.72 + 0.28 * np.sin(2 * np.pi * (4.5 * t + 2.2 * t * t / dur))
    tone = tone * trem * (t / dur) ** 1.3
    tone_st = as_stereo(tone)
    return normalize(noise_st * 0.65 + tone_st * 0.45)


def build_riser_short(rng):
    dur = 1.25
    n = int(dur * SR)
    t = np.arange(n) / SR
    base = pink(rng, n)
    c = curve(dur, [(0, 420), (0.7, 2600), (1, 6200)])
    noise = tv_eq(base, c, 1.0) * (t / dur) ** 1.5
    tone = np.sin(2 * np.pi * np.cumsum(220 * 3 ** (t / dur)) / SR) * (t / dur) ** 1.8 * 0.3
    return normalize(noise + tone)


def build_swell_in(rng):
    dur = 0.85
    n = int(dur * SR)
    t = np.arange(n) / SR
    stereo = []
    for ch in range(2):
        base = pink(rng, n)
        c = curve(dur, [(0, 320), (1, 5600)])
        y = tv_eq(base, c, 1.35) * (t / dur) ** 2.2
        tone = sweep_sine(700, 2400, dur) * (t / dur) ** 3.0 * 0.14
        stereo.append(normalize(y + tone))
    return np.stack(stereo, axis=1)


def build_reverse_crash(rng):
    dur = 1.6
    n = int(dur * SR)
    t = np.arange(n) / SR
    stereo = []
    for ch in range(2):
        base = pink(rng, n)
        c = curve(dur, [(0, 1400), (1, 11500)])
        y = tv_eq(base, c, 1.5) * (t / dur) ** 2.5
        metal = np.zeros(n, dtype=np.float32)
        for f, a in [(3180, 0.08), (4470, 0.06), (5980, 0.05), (7740, 0.04), (9820, 0.03)]:
            metal += a * np.sin(2 * np.pi * f * (1 + rng.normal(0, 0.001)) * t)
        y += metal * (t / dur) ** 2.6
        stereo.append(normalize(y))
    return np.stack(stereo, axis=1)


def build_bell_clean(rng):
    y = bell_voice(rng, 880.0, 2.2, [
        (1.0, 0.9, 1.4), (2.0, 0.42, 0.9), (2.76, 0.5, 0.7),
        (4.07, 0.25, 0.5), (5.4, 0.2, 0.35), (8.93, 0.12, 0.22),
    ])
    return add_reverb(y, rng, decay=0.55, mix=0.18)


def build_chime_bright(rng):
    n = int(2.4 * SR)
    out = np.zeros(n, dtype=np.float32)
    for i, f0 in enumerate([1318.5, 1661.2, 1975.5]):
        v = bell_voice(rng, f0, 1.6, [(1.0, 0.7, 0.8), (2.01, 0.25, 0.4), (3.4, 0.12, 0.2)], strike=0.2)
        at = int((0.02 + i * 0.08) * SR)
        out[at:at + len(v)] += v[:n - at]
    return add_reverb(out, rng, decay=0.45, mix=0.2)


def build_message_tone(rng):
    n = int(0.9 * SR)
    out = np.zeros(n, dtype=np.float32)
    for at_s, f0, dur, amp in [(0.0, 1046.5, 0.45, 0.8), (0.22, 783.99, 0.5, 0.7)]:
        at = int(at_s * SR)
        m = int(dur * SR)
        t = np.arange(m) / SR
        v = amp * np.sin(2 * np.pi * f0 * t) * env_exp(m, 0.004, 0.18)
        v += 0.2 * np.sin(2 * np.pi * 2 * f0 * t) * env_exp(m, 0.004, 0.12)
        out[at:at + m] += v[:min(m, n - at)]
    return add_reverb(out, rng, decay=0.3, mix=0.12)


def build_tap_soft(rng):
    n = int(0.12 * SR)
    noise = biquad(rng.standard_normal(n), "bp", 900, Q=1.1) * env_exp(n, 0.0015, 0.018)
    body = np.sin(2 * np.pi * 420 * np.arange(n) / SR) * env_exp(n, 0.002, 0.03) * 0.55
    return biquad(normalize(noise + body), "lp", 3200, Q=0.7)


def build_glitch_digital(rng):
    dur = 0.42
    n = int(dur * SR)
    out = np.zeros(n, dtype=np.float32)
    pos = 0
    while pos < n - 32:
        seg = int(rng.uniform(0.014, 0.042) * SR)
        seg = min(seg, n - pos)
        t = np.arange(seg) / SR
        kind = rng.integers(0, 3)
        if kind == 0:
            f = rng.uniform(220, 1900)
            v = np.sign(np.sin(2 * np.pi * f * t))
        elif kind == 1:
            v = rng.standard_normal(seg)
        else:
            f = rng.uniform(600, 3200)
            v = np.sin(2 * np.pi * f * t * (1 + 2 * t))
        hold = int(rng.integers(3, 11))
        v = np.repeat(v[::hold], hold)[:seg]
        levels = int(rng.integers(4, 9))
        v = np.round(v * levels) / levels
        v *= rng.uniform(0.25, 1.0)
        out[pos:pos + seg] = v.astype(np.float32)
        pos += seg + int(rng.uniform(0, 0.006) * SR)
    out = biquad(out, "hp", 180)
    a = int(0.32 * SR)
    out[a:a + int(0.02 * SR)] = out[a - int(0.02 * SR):a]
    return normalize(out)


def build_glitch_static(rng):
    dur = 0.55
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    gate = (np.sin(2 * np.pi * 33 * t + rng.uniform(0, 6)) > rng.uniform(-0.2, 0.2)).astype(np.float32)
    ring = np.sin(2 * np.pi * 820 * t)
    v = noise * gate * (0.6 + 0.4 * ring)
    v = np.round(v * 6) / 6
    v = biquad(v, "hp", 420)
    drop = sweep_sine(1400, 180, dur) * (t / dur) ** 3 * 0.25
    return normalize(v + drop)


def build_shimmer_air(rng):
    dur = 1.8
    n = int(dur * SR)
    t = np.arange(n) / SR
    env = np.sin(np.pi * t / dur) ** 1.6
    stereo = []
    for ch in range(2):
        y = np.zeros(n, dtype=np.float32)
        for f, a in [(1760, 0.5), (2340, 0.35), (2870, 0.28), (3610, 0.22), (4380, 0.16), (5240, 0.12), (6310, 0.08)]:
            det = 1 + (0.0009 if ch else -0.0009)
            y += a * np.sin(2 * np.pi * f * det * t + rng.uniform(0, 6.28)) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.7 * t + rng.uniform(0, 6.28)))
        air = biquad(rng.standard_normal(n), "hp", 4800) * 0.08
        stereo.append(normalize((y + air) * env))
    return np.stack(stereo, axis=1)


def build_impact_sub(rng):
    dur = 1.3
    n = int(dur * SR)
    t = np.arange(n) / SR
    body = sweep_sine(96, 34, dur, curve="exp") * env_exp(n, 0.002, 0.5)
    body[int(0.35 * SR):] *= np.exp(-(t[int(0.35 * SR):] - 0.35) / 0.35)
    click = biquad(rng.standard_normal(n), "hp", 1600) * env_exp(n, 0.0003, 0.006) * 0.5
    thump = biquad(rng.standard_normal(n), "lp", 190, Q=0.8) * env_exp(n, 0.002, 0.16) * 0.5
    return normalize(np.tanh(1.8 * (body + click + thump)))


def build_impact_snap(rng):
    dur = 0.4
    n = int(dur * SR)
    noise = biquad(rng.standard_normal(n), "bp", 1900, Q=0.9) * env_exp(n, 0.0004, 0.014)
    body = sweep_sine(160, 92, dur) * env_exp(n, 0.001, 0.06) * 0.5
    tick = biquad(rng.standard_normal(n), "hp", 5200) * env_exp(n, 0.0002, 0.003) * 0.35
    return normalize(np.tanh(1.3 * (noise + body + tick)))


def build_impact_metal(rng):
    dur = 1.15
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = np.zeros(n, dtype=np.float32)
    for f, a, d in [(317, 0.55, 0.5), (539, 0.45, 0.42), (811, 0.35, 0.35), (1267, 0.28, 0.28), (1933, 0.2, 0.2), (2741, 0.14, 0.14), (3701, 0.1, 0.1)]:
        y += a * np.sin(2 * np.pi * f * (1 + rng.normal(0, 0.0015)) * t) * np.exp(-t / d)
    y += biquad(rng.standard_normal(n), "hp", 3200) * env_exp(n, 0.0004, 0.005) * 0.4
    y = add_reverb(y, rng, decay=0.4, mix=0.2)
    return y


def build_sub_drop(rng):
    dur = 1.6
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 150 * np.exp(np.log(30 / 150) * np.clip(t / 1.25, 0, 1))
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.clip(t / 0.2, 0, 1) * np.exp(-np.clip(t - 0.3, 0, None) / 0.55)
    harm = 0.18 * np.sin(2 * ph) * np.exp(-t / 0.4)
    return normalize(np.tanh(1.5 * (body + harm)))


def build_key_type(rng):
    dur = 0.12
    n = int(dur * SR)
    click = biquad(rng.standard_normal(n), "bp", 2200, Q=1.2) * env_exp(n, 0.0003, 0.004) * 0.7
    thock = np.sin(2 * np.pi * 190 * np.arange(n) / SR) * env_exp(n, 0.0008, 0.026) * 0.6
    tick = biquad(rng.standard_normal(n), "hp", 5000) * env_exp(n, 0.0002, 0.002) * 0.3
    return normalize(np.tanh(1.2 * (click + thock + tick)))


def build_shutter_cam(rng):
    dur = 0.35
    n = int(dur * SR)
    out = np.zeros(n, dtype=np.float32)

    def click(at, f, amp, decay):
        m = n - int(at * SR)
        v = biquad(rng.standard_normal(m), "bp", f, Q=1.3) * env_exp(m, 0.0004, decay) * amp
        v += np.sin(2 * np.pi * 850 * np.arange(m) / SR) * env_exp(m, 0.0006, 0.012) * amp * 0.5
        out[int(at * SR):] += v

    click(0.0, 3000, 0.9, 0.006)
    click(0.13, 2400, 0.6, 0.005)
    click(0.24, 1700, 0.45, 0.007)
    a, b = int(0.03 * SR), int(0.13 * SR)
    m = b - a
    t = np.arange(m) / SR
    motor = saw_sweep(108, 132, m / SR) * (0.5 + 0.5 * np.sin(2 * np.pi * 38 * t))
    motor = biquad(motor, "lp", 700) * 0.12
    out[a:b] += motor
    return normalize(out)


# ---- premium text candidates -------------------------------------------------
# A second pass over the text palette: fewer, more expensive-sounding hits.
# Each one layers a clean transient, a pitched body and a short room tail
# instead of relying on a single tone or a noise burst.

def build_prime_hit(rng):
    dur = 0.85
    n = int(dur * SR)
    t = np.arange(n) / SR
    body = sweep_sine(620, 92, dur) * env_exp(n, 0.0015, 0.13)
    sub = np.sin(2 * np.pi * 54 * t) * env_exp(n, 0.004, 0.28) * 0.55
    click = biquad(rng.standard_normal(n), "hp", 2800) * env_exp(n, 0.0003, 0.0035) * 0.5
    ring = np.zeros(n, dtype=np.float32)
    for f, a, d in [(412, 0.22, 0.16), (733, 0.14, 0.12), (1189, 0.08, 0.08)]:
        ring += a * np.sin(2 * np.pi * f * t + rng.uniform(0, 2 * np.pi)) * np.exp(-t / d)
    y = normalize(np.tanh(1.35 * (body + sub + click)) + ring * 0.35)
    return add_reverb(y, rng, decay=0.32, mix=0.14, predelay=0.008)


def build_prime_click(rng):
    n = int(0.11 * SR)
    t = np.arange(n) / SR
    tick = biquad(rng.standard_normal(n), "hp", 5200) * env_exp(n, 0.0002, 0.0022) * 0.8
    glass = (0.35 * np.sin(2 * np.pi * 3100 * t) + 0.18 * np.sin(2 * np.pi * 4700 * t)) * env_exp(n, 0.0003, 0.006)
    body = 0.3 * np.sin(2 * np.pi * 210 * t) * env_exp(n, 0.001, 0.02)
    y = normalize(np.tanh(1.2 * (tick + glass)) + body)
    return add_reverb(y, rng, decay=0.08, mix=0.10, predelay=0.003)


def build_prime_bell(rng):
    y = bell_voice(rng, 783.99, 2.6, [
        (1.0, 0.85, 1.8), (2.0, 0.38, 1.1), (2.76, 0.42, 0.85),
        (4.07, 0.2, 0.6), (5.4, 0.14, 0.42), (8.93, 0.07, 0.25),
    ], strike=0.22)
    t = np.arange(len(y)) / SR
    sub = 0.22 * np.sin(2 * np.pi * 391.995 * t) * np.exp(-t / 1.2)
    y = biquad(normalize(y + sub), "lp", 9500, Q=0.7)
    return add_reverb(y, rng, decay=0.7, mix=0.2, predelay=0.015)


def build_prime_chime(rng):
    n = int(1.7 * SR)
    t = np.arange(n) / SR
    out = np.zeros(n, dtype=np.float32)
    for at_s, f0, amp in [(0.0, 987.77, 0.7), (0.11, 1318.51, 0.6)]:
        v = bell_voice(rng, f0, 1.5, [
            (1.0, 0.8, 1.0), (2.01, 0.28, 0.55), (3.02, 0.12, 0.3),
        ], strike=0.16)
        at = int(at_s * SR)
        out[at:at + len(v)] += amp * v[:n - at]
    shimmer = 0.06 * np.sin(2 * np.pi * 3951.07 * t) * env_exp(n, 0.09, 0.7)
    return add_reverb(normalize(out + shimmer), rng, decay=0.55, mix=0.22)


def build_prime_swipe(rng):
    dur = 0.42
    n = int(dur * SR)
    stereo = []
    for ch in range(2):
        base = pink(rng, n)
        c = curve(dur, [(0, 620 + 80 * ch), (0.38 + 0.012 * ch, 5200), (1, 900)])
        y = tv_eq(base, c, 0.62) * env_peak(n, 0.34)
        y += biquad(rng.standard_normal(n), "hp", 8200) * env_peak(n, 0.3) * 0.14
        y += sweep_sine(240 + ch * 6, 520, dur) * env_peak(n, 0.4) * 0.08
        stereo.append(normalize(y))
    return np.stack(stereo, axis=1)


def build_prime_impact(rng):
    dur = 1.2
    n = int(dur * SR)
    t = np.arange(n) / SR
    sub = sweep_sine(72, 36, dur) * env_exp(n, 0.003, 0.42) * 0.55
    body = biquad(sweep_sine(260, 90, dur), "lp", 500) * env_exp(n, 0.002, 0.2) * 0.5
    crack = biquad(rng.standard_normal(n), "bp", 1000, Q=0.8) * env_exp(n, 0.0004, 0.06) * 0.55
    click = biquad(rng.standard_normal(n), "hp", 3000) * env_exp(n, 0.0003, 0.004) * 0.4
    ring = np.zeros(n, dtype=np.float32)
    for f, a, d in [(289, 0.3, 0.5), (487, 0.22, 0.4), (761, 0.15, 0.3), (1213, 0.09, 0.2)]:
        ring += a * np.sin(2 * np.pi * f * t + rng.uniform(0, 2 * np.pi)) * np.exp(-t / d)
    y = normalize(np.tanh(1.4 * (sub + body + crack + click)) + ring * 0.4)
    return add_reverb(y, rng, decay=0.5, mix=0.16)


def build_prime_tick(rng):
    n = int(0.08 * SR)
    t = np.arange(n) / SR
    tick = biquad(rng.standard_normal(n), "hp", 7000) * env_exp(n, 0.00015, 0.0016) * 0.9
    metal = (0.5 * np.sin(2 * np.pi * 4200 * t) + 0.25 * np.sin(2 * np.pi * 6350 * t)) * env_exp(n, 0.0002, 0.004)
    body = 0.35 * np.sin(2 * np.pi * 640 * t) * env_exp(n, 0.0008, 0.012)
    return normalize(np.tanh(1.15 * (tick + metal)) + body)


# ---- selection candidates ----------------------------------------------------
# Six families of five. Each sound states one idea so the Selection page can
# compare like with like: pop, mechanical, connector, reveal, riser, hit.

def build_pop_soft(rng):
    dur = 0.22
    n = int(dur * SR)
    body = sweep_sine(640, 196, dur) * env_exp(n, 0.003, 0.07)
    air = biquad(rng.standard_normal(n), "hp", 1800) * env_exp(n, 0.0008, 0.012) * 0.18
    y = normalize(np.tanh(1.3 * (body + air)))
    return add_reverb(y, rng, decay=0.16, mix=0.09, predelay=0.004)


def build_pop_deep(rng):
    dur = 0.34
    n = int(dur * SR)
    t = np.arange(n) / SR
    body = sweep_sine(300, 96, dur) * env_exp(n, 0.002, 0.11)
    sub = np.sin(2 * np.pi * 58 * t) * env_exp(n, 0.004, 0.16) * 0.5
    click = biquad(rng.standard_normal(n), "hp", 2400) * env_exp(n, 0.0003, 0.004) * 0.35
    return normalize(np.tanh(1.4 * (body + sub + click)))


def build_click_crisp(rng):
    dur = 0.06
    n = int(dur * SR)
    t = np.arange(n) / SR
    tick = biquad(rng.standard_normal(n), "hp", 6200) * env_exp(n, 0.00015, 0.0016) * 0.85
    tone = (0.5 * np.sin(2 * np.pi * 3350 * t) + 0.22 * np.sin(2 * np.pi * 5100 * t)) * env_exp(n, 0.0003, 0.005)
    body = 0.25 * np.sin(2 * np.pi * 940 * t) * env_exp(n, 0.0006, 0.008)
    return normalize(np.tanh(1.1 * (tick + tone)) + body)


def build_click_wood(rng):
    dur = 0.12
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = np.zeros(n, dtype=np.float32)
    for f, a, d in [(468, 0.6, 0.028), (782, 0.4, 0.019), (1243, 0.22, 0.011)]:
        y += a * np.sin(2 * np.pi * f * (1 + rng.normal(0, 0.002)) * t) * np.exp(-t / d)
    y += biquad(rng.standard_normal(n), "bp", 1300, Q=1.1) * env_exp(n, 0.0004, 0.006) * 0.45
    return biquad(normalize(y), "lp", 4800, Q=0.7)


def build_tick_glass(rng):
    dur = 0.11
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = np.zeros(n, dtype=np.float32)
    for f, a, d in [(3520, 0.55, 0.02), (5280, 0.34, 0.014), (7920, 0.2, 0.009), (10560, 0.1, 0.006)]:
        y += a * np.sin(2 * np.pi * f * (1 + rng.normal(0, 0.001)) * t) * np.exp(-t / d)
    y += biquad(rng.standard_normal(n), "hp", 7000) * env_exp(n, 0.0002, 0.002) * 0.3
    return normalize(y)


def build_key_thock(rng):
    dur = 0.11
    n = int(dur * SR)
    t = np.arange(n) / SR
    thock = np.sin(2 * np.pi * 168 * t) * env_exp(n, 0.0008, 0.03) * 0.7
    case = np.sin(2 * np.pi * 620 * t) * env_exp(n, 0.0006, 0.012) * 0.3
    click = biquad(rng.standard_normal(n), "bp", 2600, Q=1.2) * env_exp(n, 0.0003, 0.004) * 0.5
    return biquad(normalize(thock + case + click), "lp", 6500, Q=0.7)


def build_key_pair(rng):
    dur = 0.26
    n = int(dur * SR)
    out = np.zeros(n, dtype=np.float32)
    for at, pitch, amp in [(0.0, 1.0, 1.0), (0.09, 0.94, 0.8)]:
        i = int(at * SR)
        m = n - i
        t = np.arange(m) / SR
        v = np.sin(2 * np.pi * 172 * pitch * t) * env_exp(m, 0.0008, 0.028) * 0.7 * amp
        v += biquad(rng.standard_normal(m), "bp", 2700, Q=1.2) * env_exp(m, 0.0003, 0.004) * 0.5 * amp
        v += np.sin(2 * np.pi * 640 * pitch * t) * env_exp(m, 0.0006, 0.01) * 0.25 * amp
        out[i:] += v
    return biquad(normalize(out), "lp", 6800, Q=0.7)


def build_gear_tick(rng):
    dur = 0.09
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = np.zeros(n, dtype=np.float32)
    for f, a, d in [(1180, 0.35, 0.02), (4260, 0.5, 0.008), (6390, 0.25, 0.005)]:
        y += a * np.sin(2 * np.pi * f * (1 + rng.normal(0, 0.003)) * t) * np.exp(-t / d)
    y += biquad(rng.standard_normal(n), "bp", 3400, Q=1.6) * env_exp(n, 0.0002, 0.003) * 0.5
    return normalize(y)


def build_switch_toggle(rng):
    dur = 0.17
    n = int(dur * SR)
    out = np.zeros(n, dtype=np.float32)

    def clack(at, fc, amp, decay):
        i = int(at * SR)
        m = n - i
        v = biquad(rng.standard_normal(m), "bp", fc, Q=1.3) * env_exp(m, 0.0003, decay) * amp
        v += np.sin(2 * np.pi * 760 * np.arange(m) / SR) * env_exp(m, 0.0005, 0.012) * amp * 0.4
        out[i:] += v

    clack(0.0, 3100, 0.9, 0.005)
    clack(0.075, 1850, 0.7, 0.007)
    spring = np.sin(2 * np.pi * 3260 * np.arange(n) / SR) * env_exp(n, 0.02, 0.03) * 0.08
    return normalize(out + spring)


def build_paper_tap(rng):
    dur = 0.15
    n = int(dur * SR)
    t = np.arange(n) / SR
    body = np.sin(2 * np.pi * 320 * t) * env_exp(n, 0.002, 0.028) * 0.45
    tap = biquad(rng.standard_normal(n), "bp", 1350, Q=0.9) * env_exp(n, 0.0025, 0.03)
    rustle = biquad(rng.standard_normal(n), "bp", 4300, Q=0.7) * env_exp(n, 0.012, 0.045) * 0.2
    return biquad(normalize(body + tap + rustle), "lp", 7200, Q=0.7)


def build_swipe_soft(rng):
    dur = 0.5
    n = int(dur * SR)
    stereo = []
    for ch in range(2):
        c = curve(dur, [(0, 780 + 60 * ch), (0.45, 2400), (1, 560)])
        y = tv_eq(pink(rng, n), c, 0.95) * env_peak(n, 0.42)
        y += biquad(rng.standard_normal(n), "hp", 7200) * env_peak(n, 0.38) * 0.1
        stereo.append(normalize(y))
    return np.stack(stereo, axis=1)


def build_swipe_bright(rng):
    dur = 0.34
    n = int(dur * SR)
    stereo = []
    for ch in range(2):
        c = curve(dur, [(0, 1500), (0.4, 8200), (1, 1900)])
        y = tv_eq(pink(rng, n), c, 0.6) * env_peak(n, 0.3)
        y += biquad(rng.standard_normal(n), "hp", 9000) * env_peak(n, 0.33) * 0.22
        stereo.append(normalize(y))
    return np.stack(stereo, axis=1)


def build_sweep_dark(rng):
    dur = 1.0
    n = int(dur * SR)
    stereo = []
    for ch in range(2):
        c = curve(dur, [(0, 130), (0.55, 900), (1, 150)])
        y = tv_eq(brown(rng, n), c, 1.1) * env_peak(n, 0.54)
        stereo.append(normalize(y))
    sub = sweep_sine(58, 40, dur) * env_peak(n, 0.55) * 0.2
    return normalize(np.stack(stereo, axis=1) + as_stereo(sub))


def build_sweep_tape(rng):
    dur = 1.25
    n = int(dur * SR)
    t = np.arange(n) / SR
    c = curve(dur, [(0, 520), (0.5, 2100), (1, 640)])
    y = tv_eq(pink(rng, n), c, 1.0)
    wow = 1 + 0.18 * np.sin(2 * np.pi * 3.1 * t + 0.5 * np.sin(2 * np.pi * 0.5 * t))
    y = np.tanh(1.6 * y * wow) * env_peak(n, 0.5)
    y = np.round(y * 24) / 24
    return add_reverb(biquad(y, "lp", 6200, Q=0.8), rng, decay=0.22, mix=0.08, predelay=0.006)


def build_sweep_mono(rng):
    dur = 0.62
    n = int(dur * SR)
    c = curve(dur, [(0, 700), (0.42, 3600), (1, 880)])
    y = tv_eq(pink(rng, n), c, 0.72) * env_peak(n, 0.36)
    y += sweep_sine(300, 640, dur) * env_peak(n, 0.42) * 0.1
    return biquad(normalize(y), "hp", 180)


def build_reveal_scan(rng):
    dur = 0.55
    n = int(dur * SR)
    out = np.zeros(n, dtype=np.float32)
    for i, f0 in enumerate([660.0, 880.0, 1108.7, 1320.0, 1760.0]):
        at = int((0.02 + i * 0.07) * SR)
        m = min(int(0.14 * SR), n - at)
        t = np.arange(m) / SR
        v = np.sin(2 * np.pi * f0 * t) * env_exp(m, 0.0015, 0.035) * (0.55 + 0.06 * i)
        v += 0.3 * np.sin(2 * np.pi * 2 * f0 * t) * env_exp(m, 0.0015, 0.02)
        out[at:at + m] += v
    air = biquad(rng.standard_normal(n), "hp", 5200) * (np.arange(n) / n) ** 2 * 0.12
    return add_reverb(normalize(out + air), rng, decay=0.3, mix=0.16)


def build_reveal_lock(rng):
    dur = 0.42
    n = int(dur * SR)
    t = np.arange(n) / SR
    clunk = np.sin(2 * np.pi * 138 * t) * env_exp(n, 0.001, 0.05) * 0.8
    latch = biquad(rng.standard_normal(n), "bp", 2300, Q=1.4) * env_exp(n, 0.0004, 0.008) * 0.5
    ring = np.zeros(n, dtype=np.float32)
    after = np.clip(t - 0.05, 0, None)
    for f, a, d in [(1240, 0.3, 0.16), (1860, 0.2, 0.12), (2810, 0.12, 0.08)]:
        ring += a * np.sin(2 * np.pi * f * t) * np.clip(after / 0.002, 0, 1) * np.exp(-after / d)
    y = normalize(np.tanh(1.4 * (clunk + latch)) + ring * 0.5)
    return add_reverb(y, rng, decay=0.25, mix=0.14, predelay=0.006)


def build_reveal_holo(rng):
    dur = 0.7
    n = int(dur * SR)
    t = np.arange(n) / SR
    env = np.clip(t / 0.02, 0, 1) * np.exp(-np.clip(t - 0.06, 0, None) / 0.28)
    y = np.zeros(n, dtype=np.float32)
    for f, a in [(1760, 0.5), (2640, 0.32), (3520, 0.22), (5280, 0.12), (7040, 0.06)]:
        y += a * np.sin(2 * np.pi * f * (1 + rng.normal(0, 0.0008)) * t + rng.uniform(0, 6.28))
    trem = 0.7 + 0.3 * np.sin(2 * np.pi * 11 * t)
    shimmer = biquad(rng.standard_normal(n), "hp", 6500) * 0.06
    return add_reverb(normalize((y * trem + shimmer) * env), rng, decay=0.4, mix=0.2)


def build_reveal_pulse(rng):
    dur = 0.8
    n = int(dur * SR)
    body = sweep_sine(330, 660, dur) * env_exp(n, 0.004, 0.16)
    body += sweep_sine(220, 440, dur) * env_exp(n, 0.006, 0.22) * 0.5
    pulse = np.zeros(n, dtype=np.float32)
    for at, amp in [(0.0, 1.0), (0.34, 0.55)]:
        i = int(at * SR)
        m = min(int(0.06 * SR), n - i)
        pulse[i:i + m] += amp * np.sin(2 * np.pi * 88 * np.arange(m) / SR) * env_exp(m, 0.002, 0.02)
    air = biquad(rng.standard_normal(n), "hp", 4800) * env_exp(n, 0.03, 0.25) * 0.08
    return add_reverb(normalize(np.tanh(1.2 * (body + pulse)) + air), rng, decay=0.35, mix=0.16)


def build_reveal_flare(rng):
    dur = 0.95
    n = int(dur * SR)
    t = np.arange(n) / SR
    ramp = (t / dur) ** 2.0
    noise = tv_eq(pink(rng, n), curve(dur, [(0, 900), (1, 11000)]), 1.2) * ramp
    tone = (np.sin(2 * np.pi * 440 * t) + 0.6 * np.sin(2 * np.pi * 660 * t)) * ramp ** 1.4 * 0.18
    y = fade_tail(normalize(noise + tone), 40)
    return add_reverb(y, rng, decay=0.3, mix=0.14)


def build_riser_air(rng):
    dur = 1.6
    n = int(dur * SR)
    t = np.arange(n) / SR
    ramp = (t / dur) ** 1.8
    stereo = []
    for ch in range(2):
        c = curve(dur, [(0, 260 + 40 * ch), (0.7, 4200), (1, 9200)])
        y = tv_eq(pink(rng, n), c, 1.1) * ramp
        y += biquad(rng.standard_normal(n), "hp", 9000) * ramp ** 2 * 0.18
        stereo.append(normalize(y))
    return np.stack(stereo, axis=1)


def build_riser_metal(rng):
    dur = 2.0
    n = int(dur * SR)
    t = np.arange(n) / SR
    ramp = (t / dur) ** 1.5
    tone = np.zeros(n, dtype=np.float32)
    for f0, amp in [(220, 0.4), (329.6, 0.25), (440, 0.18)]:
        tone += amp * saw_sweep(f0, f0 * 3, dur)
        tone += amp * 0.7 * saw_sweep(f0, f0 * 3, dur, detune=0.005)
    trem = 0.55 + 0.45 * np.sin(2 * np.pi * (6 * t + 1.5 * t * t / dur))
    tone = biquad(tone * trem, "lp", 3200, Q=1.1) * ramp
    ring = np.zeros(n, dtype=np.float32)
    for f, a in [(1860, 0.12), (2790, 0.08), (4120, 0.05)]:
        ring += a * np.sin(2 * np.pi * f * t) * ramp ** 2
    return normalize(np.tanh(1.3 * tone) + ring)


def build_riser_tape(rng):
    dur = 2.4
    n = int(dur * SR)
    t = np.arange(n) / SR
    ramp = (t / dur) ** 1.6
    c = curve(dur, [(0, 380), (0.7, 2200), (1, 5200)])
    y = tv_eq(pink(rng, n), c, 1.3)
    wow = 1 + 0.22 * np.sin(2 * np.pi * 2.7 * t + 0.6 * np.sin(2 * np.pi * 0.4 * t))
    y = np.tanh(1.8 * y * wow) * ramp
    return add_reverb(biquad(np.round(y * 28) / 28, "lp", 5600, Q=0.8), rng, decay=0.25, mix=0.1)


def build_riser_sub(rng):
    dur = 2.2
    n = int(dur * SR)
    ramp = (np.arange(n) / SR / dur) ** 2.0
    body = sweep_sine(34, 72, dur) * ramp
    harm = 0.25 * sweep_sine(68, 144, dur) * ramp ** 1.5
    rumble = biquad(brown(rng, n), "lp", 300, Q=0.8) * ramp ** 1.2 * 0.35
    return normalize(np.tanh(1.5 * (body + harm + rumble)))


def build_riser_snap(rng):
    dur = 1.0
    n = int(dur * SR)
    t = np.arange(n) / SR
    rise_end = 0.78
    ramp = np.clip(t / rise_end, 0, 1) ** 1.7
    rise = tv_eq(pink(rng, n), curve(dur, [(0, 500), (rise_end, 6800), (1, 6800)]), 0.9) * ramp
    tail = n - int(rise_end * SR)
    rise[int(rise_end * SR):] *= np.linspace(1, 0, tail) ** 2
    snap_i = int(0.8 * SR)
    m = n - snap_i
    snap = sweep_sine(520, 150, m / SR) * env_exp(m, 0.0008, 0.05)
    snap += biquad(rng.standard_normal(m), "hp", 3400) * env_exp(m, 0.0003, 0.004) * 0.5
    out = rise.copy()
    out[snap_i:] += snap
    return normalize(out)


def build_hit_dry(rng):
    dur = 0.5
    n = int(dur * SR)
    sub = sweep_sine(84, 44, dur) * env_exp(n, 0.0015, 0.1) * 0.8
    crack = biquad(rng.standard_normal(n), "bp", 1400, Q=0.8) * env_exp(n, 0.0003, 0.02) * 0.5
    click = biquad(rng.standard_normal(n), "hp", 3600) * env_exp(n, 0.0002, 0.004) * 0.4
    return normalize(np.tanh(1.5 * (sub + crack + click)))


def build_hit_room(rng):
    dur = 1.1
    n = int(dur * SR)
    t = np.arange(n) / SR
    body = sweep_sine(220, 70, dur) * env_exp(n, 0.0015, 0.16)
    sub = np.sin(2 * np.pi * 52 * t) * env_exp(n, 0.003, 0.3) * 0.5
    crack = biquad(rng.standard_normal(n), "bp", 1200, Q=0.9) * env_exp(n, 0.0004, 0.03) * 0.45
    y = normalize(np.tanh(1.4 * (body + sub + crack)))
    return add_reverb(y, rng, decay=0.55, mix=0.24, predelay=0.012)


def build_hit_tape(rng):
    dur = 0.9
    n = int(dur * SR)
    t = np.arange(n) / SR
    body = np.tanh(2.2 * sweep_sine(150, 48, dur) * env_exp(n, 0.0015, 0.18) *
                   (1 + 0.06 * np.sin(2 * np.pi * 5.5 * t)))
    noise = biquad(rng.standard_normal(n), "lp", 4200, Q=0.8) * env_exp(n, 0.0004, 0.03) * 0.4
    return biquad(np.round(normalize(body + noise) * 20) / 20, "lp", 6800, Q=0.8)


def build_hit_low(rng):
    dur = 1.5
    n = int(dur * SR)
    t = np.arange(n) / SR
    sub = sweep_sine(90, 32, dur) * env_exp(n, 0.002, 0.35)
    sub += np.sin(2 * np.pi * 37 * t) * env_exp(n, 0.006, 0.6) * 0.45
    tail = biquad(brown(rng, n), "lp", 260, Q=0.8) * env_exp(n, 0.02, 0.4) * 0.3
    click = biquad(rng.standard_normal(n), "hp", 2200) * env_exp(n, 0.0002, 0.004) * 0.25
    return normalize(np.tanh(1.6 * (sub + tail + click)))


def build_hit_click(rng):
    dur = 0.36
    n = int(dur * SR)
    t = np.arange(n) / SR
    click = biquad(rng.standard_normal(n), "hp", 5200) * env_exp(n, 0.00015, 0.0025) * 0.9
    glass = (0.3 * np.sin(2 * np.pi * 3800 * t) + 0.16 * np.sin(2 * np.pi * 6100 * t)) * env_exp(n, 0.0003, 0.008)
    body = sweep_sine(320, 120, n / SR) * env_exp(n, 0.001, 0.05) * 0.55
    return normalize(np.tanh(1.25 * (click + glass)) + body)


SPECS = [
    dict(name="own-pop-tight", kind="punctuation", role="tight pop", note="Tight pitched pop for a single word landing on the beat.", target=-13.5, build=build_pop_tight),
    dict(name="own-pop-round", kind="punctuation", role="rounded pop", note="Rounded low pop that sits under a whole phrase.", target=-13.5, build=build_pop_round),
    dict(name="own-click-ui", kind="punctuation", role="UI click", note="Dry UI click for chips, toggles and small reveals.", target=-15, build=build_click_ui),
    dict(name="own-click-mech", kind="punctuation", role="mechanical click", note="Mechanical two-part click, like a switch press and release.", target=-15, build=build_click_mech),
    dict(name="own-bubble-pop", kind="punctuation", role="bubble pop", note="Rising bubble pop for playful word accents.", target=-13.5, build=build_bubble_pop),
    dict(name="own-tick-metal", kind="punctuation", role="metal tick", note="Small metallic tick for counters and numbers.", target=-15, build=build_tick_metal),
    dict(name="own-tap-soft", kind="punctuation", role="soft tap", note="Soft tap for a quiet UI confirmation.", target=-15, build=build_tap_soft),
    dict(name="own-key-type", kind="punctuation", role="keypress", note="Single mechanical keypress for typing captions.", target=-15, build=build_key_type),
    dict(name="own-swoosh-fast", kind="transition", role="fast swoosh", note="Short band-passed swoosh for quick wipes.", target=-14, build=build_swoosh_fast),
    dict(name="own-whoosh-air", kind="transition", role="airy whoosh", note="Airy mid-length whoosh with a wide stereo tail.", target=-14, build=build_whoosh_air),
    dict(name="own-whoosh-dark", kind="transition", role="dark whoosh", note="Low, dark whoosh for heavier transitions.", target=-15, build=build_whoosh_dark),
    dict(name="own-riser-tension", kind="transition", role="tension riser", note="Noise-and-tone riser for builds up to a reveal.", target=-16, build=build_riser_tension),
    dict(name="own-riser-short", kind="transition", role="short riser", note="One-second riser for fast cuts and caption flips.", target=-15, build=build_riser_short),
    dict(name="own-swell-in", kind="transition", role="reverse swell", note="Reverse-style swell that ends hard on the cut.", target=-15, build=build_swell_in),
    dict(name="own-reverse-crash", kind="transition", role="reverse crash", note="Reverse cymbal swell for setting up an impact.", target=-15, build=build_reverse_crash),
    dict(name="own-bell-clean", kind="confirmation", role="clean bell", note="Clean struck bell with a short, even decay.", target=-15, build=build_bell_clean),
    dict(name="own-chime-bright", kind="confirmation", role="bright chime", note="Bright three-note chime for confirmations.", target=-15, build=build_chime_bright),
    dict(name="own-message-tone", kind="confirmation", role="message tone", note="Two-note message tone, softer than a chime.", target=-15, build=build_message_tone),
    dict(name="own-glitch-digital", kind="texture", role="digital glitch", note="Short digital stutter with bit-crushed gates.", target=-14, build=build_glitch_digital),
    dict(name="own-glitch-static", kind="texture", role="static glitch", note="Dense static glitch for error and cut-away moments.", target=-14, build=build_glitch_static),
    dict(name="own-shimmer-air", kind="texture", role="air shimmer", note="Slow high shimmer for texture under a line.", target=-18, build=build_shimmer_air),
    dict(name="own-shutter-cam", kind="texture", role="camera shutter", note="Two-stage camera shutter with motor texture.", target=-15, build=build_shutter_cam),
    dict(name="own-impact-sub", kind="impact", role="sub impact", note="Deep sub impact with a short click transient.", target=-14, build=build_impact_sub),
    dict(name="own-impact-snap", kind="impact", role="snap impact", note="Mid-forward snap for hard cuts and slams.", target=-14, build=build_impact_snap),
    dict(name="own-impact-metal", kind="impact", role="metal impact", note="Inharmonic metal hit with a ringing tail.", target=-14, build=build_impact_metal),
    dict(name="own-sub-drop", kind="impact", role="sub drop", note="Descending sub for a drop or reveal.", target=-14, build=build_sub_drop),
    # Premium text candidates: the short list to narrow to seven.
    dict(name="own-prime-hit", kind="punctuation", role="premium hit", note="Pitched body, sub and a short ring; the all-purpose text hit.", target=-12.5, build=build_prime_hit, premium=True),
    dict(name="own-prime-click", kind="punctuation", role="premium click", note="Glass-and-body UI click with a tiny room tail.", target=-13, build=build_prime_click, premium=True),
    dict(name="own-prime-tick", kind="punctuation", role="premium tick", note="Precision tick for counters, numbers and fast reveals.", target=-13, build=build_prime_tick, premium=True),
    dict(name="own-prime-bell", kind="confirmation", role="premium bell", note="Struck bell with inharmonic partials and a long smooth tail.", target=-14, build=build_prime_bell, premium=True),
    dict(name="own-prime-chime", kind="confirmation", role="premium chime", note="Two-note glass chime for a landing or a reveal.", target=-14, build=build_prime_chime, premium=True),
    dict(name="own-prime-swipe", kind="transition", role="premium swipe", note="Fast-text swipe with a smooth spectral arc and stereo width.", target=-13.5, build=build_prime_swipe, premium=True),
    dict(name="own-prime-impact", kind="impact", role="premium impact", note="Sub, body and metal ring; heavier than a pop, still clean.", target=-12.5, build=build_prime_impact, premium=True),
    # Selection candidates: six families of five, to be weeded on the Selection page.
    dict(name="own-pop-soft", kind="punctuation", role="soft pop", note="Gentle rounded pop with a soft room tail; the polite word accent.", target=-14, build=build_pop_soft, selectionGroup="pop"),
    dict(name="own-pop-deep", kind="punctuation", role="deep pop", note="Low chesty pop with a short sub; carries weight without booming.", target=-14, build=build_pop_deep, selectionGroup="pop"),
    dict(name="own-click-crisp", kind="punctuation", role="crisp click", note="Very short bright click for fast text steps and counters.", target=-14.5, build=build_click_crisp, selectionGroup="pop"),
    dict(name="own-click-wood", kind="punctuation", role="wooden click", note="Warm wooden click with a small resonant body; less digital than a UI click.", target=-14.5, build=build_click_wood, selectionGroup="pop"),
    dict(name="own-tick-glass", kind="punctuation", role="glass tick", note="High glass tick with clean inharmonic partials for fine details.", target=-15, build=build_tick_glass, selectionGroup="pop"),
    dict(name="own-key-thock", kind="punctuation", role="key thock", note="Single deep keyboard thock for one typed character.", target=-14.5, build=build_key_thock, selectionGroup="mechanical"),
    dict(name="own-key-pair", kind="punctuation", role="key pair", note="Two keyboard thocks with a slight pitch drop, like two fast keystrokes.", target=-14.5, build=build_key_pair, selectionGroup="mechanical"),
    dict(name="own-gear-tick", kind="punctuation", role="gear tick", note="Dry ratchet tick for counters, dials and stepped numbers.", target=-15, build=build_gear_tick, selectionGroup="mechanical"),
    dict(name="own-switch-toggle", kind="punctuation", role="switch toggle", note="Two-stage switch press and release with a small spring ring.", target=-14.5, build=build_switch_toggle, selectionGroup="mechanical"),
    dict(name="own-paper-tap", kind="punctuation", role="paper tap", note="Soft papery tap for quiet labels and paper-like cards.", target=-15, build=build_paper_tap, selectionGroup="mechanical"),
    dict(name="own-swipe-soft", kind="transition", role="soft swipe", note="Soft mid-length swipe for gentle text reveals and small moves.", target=-14.5, build=build_swipe_soft, selectionGroup="connector"),
    dict(name="own-swipe-bright", kind="transition", role="bright swipe", note="Fast bright swipe that reads as a quick light streak.", target=-14.5, build=build_swipe_bright, selectionGroup="connector"),
    dict(name="own-sweep-dark", kind="transition", role="dark sweep", note="Long low sweep for heavy scene changes and dark transitions.", target=-15, build=build_sweep_dark, selectionGroup="connector"),
    dict(name="own-sweep-tape", kind="transition", role="tape sweep", note="Tape-saturated sweep with wow and flutter for a lo-fi connector.", target=-15, build=build_sweep_tape, selectionGroup="connector"),
    dict(name="own-sweep-mono", kind="transition", role="mono sweep", note="Narrow dry sweep that stays centred under speech.", target=-15, build=build_sweep_mono, selectionGroup="connector"),
    dict(name="own-reveal-scan", kind="confirmation", role="scan reveal", note="Five rising blips that read as a scanner locking onto a target.", target=-14.5, build=build_reveal_scan, selectionGroup="reveal"),
    dict(name="own-reveal-lock", kind="confirmation", role="latch lock", note="Mechanical latch and ring for a card that locks into place.", target=-14.5, build=build_reveal_lock, selectionGroup="reveal"),
    dict(name="own-reveal-holo", kind="confirmation", role="hologram shimmer", note="High shimmering partials for a holographic or glass reveal.", target=-15, build=build_reveal_holo, selectionGroup="reveal"),
    dict(name="own-reveal-pulse", kind="confirmation", role="pulse reveal", note="Two soft pulses under a warm sweep; a quiet arrival.", target=-14.5, build=build_reveal_pulse, selectionGroup="reveal"),
    dict(name="own-reveal-flare", kind="confirmation", role="flare reveal", note="Bright noise flare rising into the frame and stopping clean.", target=-14.5, build=build_reveal_flare, selectionGroup="reveal"),
    dict(name="own-riser-air", kind="transition", role="air riser", note="Pure air riser with no tone; wide and easy to sit under a build.", target=-16, build=build_riser_air, selectionGroup="riser"),
    dict(name="own-riser-metal", kind="transition", role="metal riser", note="Gritty metal riser with saw tones and a rising ring.", target=-16, build=build_riser_metal, selectionGroup="riser"),
    dict(name="own-riser-tape", kind="transition", role="tape riser", note="Lo-fi tape riser with wow, grit and a filtered top end.", target=-16, build=build_riser_tape, selectionGroup="riser"),
    dict(name="own-riser-sub", kind="transition", role="sub riser", note="Low chesty riser that builds pressure without brightness.", target=-15, build=build_riser_sub, selectionGroup="riser"),
    dict(name="own-riser-snap", kind="transition", role="riser with snap", note="One-second riser that ends in a hard snap on the cut.", target=-14.5, build=build_riser_snap, selectionGroup="riser"),
    dict(name="own-hit-dry", kind="impact", role="dry hit", note="Tight dry hit with no room; sits close and never clouds speech.", target=-13.5, build=build_hit_dry, selectionGroup="hit"),
    dict(name="own-hit-room", kind="impact", role="room hit", note="Mid hit with a real room tail for a bigger, further landing.", target=-14, build=build_hit_room, selectionGroup="hit"),
    dict(name="own-hit-tape", kind="impact", role="tape hit", note="Saturated low hit with tape grit and a short blunt tail.", target=-13.5, build=build_hit_tape, selectionGroup="hit"),
    dict(name="own-hit-low", kind="impact", role="low hit", note="Very low long hit for a final land or a hard cut out.", target=-13.5, build=build_hit_low, selectionGroup="hit"),
    dict(name="own-hit-click", kind="impact", role="click hit", note="Click-forward hit with a glass edge; bright and articulate.", target=-14, build=build_hit_click, selectionGroup="hit"),
]


def loudness_match(x, target_db, peak_ceiling=0.97):
    if len(x) / SR <= 0.3:
        peak = max(float(np.max(np.abs(x))), 1e-9)
        return (x * (0.891 / peak)).astype(np.float32)
    mono = mono_of(x)
    win = max(16, int(0.1 * SR))
    if len(mono) <= win:
        loud = float(np.sqrt(np.mean(mono ** 2)))
    else:
        c = np.cumsum(np.concatenate([[0.0], (mono.astype(np.float64)) ** 2]))
        rms = np.sqrt((c[win:] - c[:-win]) / win)
        loud = max(float(np.max(rms)), float(np.sqrt(np.mean(mono ** 2))))
    db = 20 * np.log10(max(loud, 1e-12))
    x = x * 10 ** ((target_db - db) / 20)
    peak = float(np.max(np.abs(x)))
    if peak > peak_ceiling:
        x = x * (peak_ceiling / peak)
    return x.astype(np.float32)


def measure(x):
    mono = mono_of(x).astype(np.float64)
    peak = float(np.max(np.abs(x))) if x.size else 0.0
    rms = float(np.sqrt(np.mean(mono ** 2))) if mono.size else 0.0
    win = max(16, int(0.1 * SR))
    if len(mono) <= win:
        loud = rms
    else:
        c = np.cumsum(np.concatenate([[0.0], mono ** 2]))
        loud = float(np.max(np.sqrt((c[win:] - c[:-win]) / win)))
    n = len(mono)
    w = np.hanning(n) if n > 2 else np.ones(n)
    mag = np.abs(np.fft.rfft(mono * w))
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    centroid = float((freqs * mag).sum() / max(mag.sum(), 1e-12))
    if x.ndim == 2 and x.shape[1] == 2:
        l, r = x[:, 0].astype(np.float64), x[:, 1].astype(np.float64)
        denom = max(np.sqrt(np.sum(l ** 2) * np.sum(r ** 2)), 1e-12)
        corr = float(np.sum(l * r) / denom)
    else:
        corr = 1.0
    return {
        "duration": round(n / SR, 3),
        "peakDbfs": round(20 * np.log10(max(peak, 1e-12)), 2),
        "rmsDbfs": round(20 * np.log10(max(rms, 1e-12)), 2),
        "loudDbfs": round(20 * np.log10(max(loud, 1e-12)), 2),
        "centroidHz": round(centroid, 1),
        "lrCorr": round(corr, 3),
    }


def viridis(t):
    stops = np.array([
        [0.267, 0.005, 0.329], [0.283, 0.141, 0.458], [0.254, 0.265, 0.530],
        [0.207, 0.372, 0.553], [0.164, 0.471, 0.558], [0.128, 0.567, 0.551],
        [0.135, 0.659, 0.518], [0.267, 0.749, 0.441], [0.478, 0.821, 0.318],
        [0.741, 0.873, 0.150], [0.993, 0.906, 0.144],
    ])
    x = np.clip(t, 0, 1) * (len(stops) - 1)
    i = np.minimum(np.floor(x).astype(int), len(stops) - 2)
    f = (x - i)[..., None]
    return (stops[i] * (1 - f) + stops[i + 1] * f)


def spectrogram_panel(x, w=560, h=96):
    f, tt, Z = signal.stft(mono_of(x), fs=SR, nperseg=512, noverlap=448)
    mag = 20 * np.log10(np.abs(Z) + 1e-8)
    top = mag.max()
    mag = np.clip((mag - (top - 80)) / 80, 0, 1)
    lg = np.log2(np.maximum(f, 20.0))
    tg = np.linspace(np.log2(40.0), np.log2(20000.0), h)
    grid = np.empty((h, mag.shape[1]), dtype=np.float32)
    for j in range(mag.shape[1]):
        grid[:, j] = np.interp(tg, lg, mag[:, j])
    img = np.array(Image.fromarray((grid * 255).astype(np.uint8)).resize((w, h), Image.BILINEAR)) / 255.0
    return Image.fromarray((viridis(img) * 255).astype(np.uint8))


def waveform_panel(x, w=560, h=34):
    mono = mono_of(x)
    chunks = np.array_split(np.abs(mono), w)
    env = np.array([float(np.max(c)) if len(c) else 0.0 for c in chunks])
    env = env / max(env.max(), 1e-9)
    img = np.tile(env[None, :], (h, 1))
    img = img * (0.35 + 0.65 * np.sin(np.linspace(0, np.pi, h))[:, None])
    rgb = np.stack([img * 0.35, img * 0.75, img * 0.95], axis=2)
    return Image.fromarray((rgb * 255).astype(np.uint8))


def contact_sheet(results):
    cols, cell_w, cell_h = 2, 700, 168
    rows = (len(results) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cell_w + 20, rows * cell_h + 30), (14, 15, 18))
    draw = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.load_default(size=14)
        small = ImageFont.load_default(size=11)
    except TypeError:
        font = small = ImageFont.load_default()
    for i, r in enumerate(results):
        cx = 10 + (i % cols) * cell_w
        cy = 10 + (i // cols) * cell_h
        draw.text((cx, cy), r["name"] + "  " + str(r["duration"]) + "s  " + str(r["centroidHz"]) + " Hz", fill=(230, 232, 238), font=font)
        draw.text((cx, cy + 18), r["kindLabel"] + " / " + r["role"] + "  peak " + str(r["peakDbfs"]) + " dBFS  loud " + str(r["loudDbfs"]) + " dBFS", fill=(150, 155, 165), font=small)
        sheet.paste(waveform_panel(r["_audio"], 660, 30), (cx, cy + 36))
        sheet.paste(spectrogram_panel(r["_audio"], 660, 92), (cx, cy + 70))
    sheet.save(SHEET)


def catalog_entry(spec, info, kind_label):
    name = spec["name"] + ".wav"
    entry = {
        "id": spec["name"],
        "label": spec["name"],
        "path": "assets/sfx/" + name,
        "kind": spec["kind"],
        "kindLabel": kind_label,
        "role": spec["role"],
        "note": spec["note"],
        "duration": info["duration"],
        "origin": ORIGIN,
        "license": LICENSE,
        "author": AUTHOR,
        "neighbors": [],
        "ref": "catalog.json#sounds/" + name,
    }
    if spec.get("premium"):
        entry["premium"] = True
    if spec.get("selectionGroup"):
        entry["candidate"] = True
        entry["selectionGroup"] = spec["selectionGroup"]
    return name, entry


CATALOG_VERSION = 10
CATALOG_NOTE = ("Version 10 adds 30 owned selection candidates in six families "
                "(pop, mechanical, connector, reveal, riser, hit) for the Selection page. "
                "The 23 undocumented-licence creator-pack sounds stay retired under "
                "assets/sfx/_retired/.")


def write_catalog(entries):
    with open(CATALOG, "r", encoding="utf-8") as f:
        cat = json.load(f)
    for name, entry in entries:
        prev = cat["sounds"].get(name) or {}
        entry["kindLabel"] = KIND_LABELS.get(entry["kind"], entry["kind"])
        entry["neighbors"] = prev.get("neighbors", [])
        if "onsetSec" in prev:
            entry["onsetSec"] = prev["onsetSec"]
        cat["sounds"][name] = entry
    cat["version"] = CATALOG_VERSION
    cat["updatedAt"] = time.strftime("%Y-%m-%d")
    cat["note"] = CATALOG_NOTE
    with open(CATALOG, "w", encoding="utf-8", newline="\n") as f:
        json.dump(cat, f, indent=2, ensure_ascii=False)
        f.write("\n")
    with open(CATALOG_JS, "w", encoding="utf-8", newline="\r\n") as f:
        f.write("window.SFX_CATALOG = " + json.dumps(cat, indent=2, ensure_ascii=False) + ";\n")
    print("catalog: %d sounds (%d owned)" % (len(cat["sounds"]), len(entries)))


def export_pack(dest):
    import shutil
    os.makedirs(dest, exist_ok=True)
    with open(MANIFEST, "r", encoding="utf-8") as f:
        man = json.load(f)
    for sound in man["sounds"]:
        shutil.copy2(os.path.join(OUT_DIR, sound["file"]), os.path.join(dest, sound["file"]))
    shutil.copy2(MANIFEST, os.path.join(dest, "manifest.json"))
    shutil.copy2(SHEET, os.path.join(dest, "contact-sheet.png"))
    shutil.copy2(os.path.abspath(__file__), os.path.join(dest, "make_owned_sfx.py"))
    rows = "\n".join(
        "| `%s` | %s | %s | %.2f | %.1f | %.1f |" % (
            s["name"], s["kindLabel"], s["role"], s["duration"], s["peakDbfs"], s["loudDbfs"])
        for s in man["sounds"]
    )
    readme = """# Owned SFX pack

%d sounds generated from scratch (26 first-generation, 7 premium text candidates).
No recordings, samples, loops or third-party audio were used: every waveform comes from
the synthesis code in `make_owned_sfx.py` (oscillators, filtered noise, additive
partials, convolution reverb).

- Format: 48 kHz, 16-bit PCM WAV, stereo
- Loudness: short transients peak-normalised to -1 dBFS; longer sounds matched by
  100 ms max RMS between -14 and -18 dBFS
- Contents: %d files, 5 roles
- Source of truth: the trainer at
  `C:\\Users\\rafae\\Documents\\2-Areas\\video edting knowledge\\tools\\sfx-trainer`
- Regenerate: `python make_owned_sfx.py` (writes to the trainer) or
  `python make_owned_sfx.py --export "this folder"` from the trainer

`manifest.json` carries duration, peak, RMS, max-100 ms loudness, spectral centroid,
stereo correlation and sha256 for every file. `contact-sheet.png` shows waveform and
log-frequency spectrogram for each sound.

## Files

| File | Kind | Role | Seconds | Peak dBFS | Loud dBFS |
|------|------|------|---------|-----------|-----------|
%s

## Rights

Copyright (c) 2026 razlo digital. Original synthesis; no third-party samples are
embedded. Use, edit and render these sounds in your own work. Do not present them as
someone else's library. Add a public licence here before redistributing the pack.
""" % (len(man["sounds"]), len(man["sounds"]), rows)
    with open(os.path.join(dest, "README.md"), "w", encoding="utf-8") as f:
        f.write(readme)
    with open(os.path.join(dest, "LICENSE.txt"), "w", encoding="utf-8") as f:
        f.write("Copyright (c) 2026 razlo digital\n\n"
                "Original synthesis generated by make_owned_sfx.py. No third-party samples.\n"
                "All rights reserved. Add a public licence before redistributing.\n")
    total = sum(s["bytes"] for s in man["sounds"])
    print("exported %d sounds (%.1f MB) to %s" % (len(man["sounds"]), total / 1e6, dest))


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", help="render only names containing this substring")
    ap.add_argument("--catalog-only", action="store_true", help="rewrite catalog entries from the existing manifest")
    ap.add_argument("--sheet-only", action="store_true", help="rebuild the QC contact sheet from the manifest")
    ap.add_argument("--export", metavar="DIR", help="copy the rendered pack + docs to DIR")
    args = ap.parse_args(argv)

    os.makedirs(OUT_DIR, exist_ok=True)

    if args.export:
        export_pack(args.export)
        return 0

    if args.sheet_only:
        with open(MANIFEST, "r", encoding="utf-8") as f:
            man = json.load(f)
        results = []
        for s in man["sounds"]:
            audio, _ = sf.read(os.path.join(OUT_DIR, s["file"]), dtype="float32", always_2d=True)
            results.append({**s, "_audio": audio})
        contact_sheet(results)
        print("wrote", SHEET)
        return 0

    if args.catalog_only:
        with open(MANIFEST, "r", encoding="utf-8") as f:
            man = json.load(f)
        entries = []
        for s in man["sounds"]:
            spec = next(x for x in SPECS if x["name"] == s["name"])
            entries.append(catalog_entry(spec, s, ""))
        write_catalog(entries)
        return 0

    specs = [s for s in SPECS if not args.only or args.only in s["name"]]
    if not specs:
        raise SystemExit("no specs match " + str(args.only))

    results = []
    for spec in specs:
        rng = rng_for(spec["name"])
        x = as_stereo(spec["build"](rng))
        x = trim_head(x)
        x = fade_tail(x, 3.0)
        x = loudness_match(x, spec["target"])
        path = os.path.join(OUT_DIR, spec["name"] + ".wav")
        sf.write(path, x.astype(np.float32), SR, subtype="PCM_16")
        info = measure(x)
        data = np.fromfile(path, dtype=np.uint8)
        info.update({
            "name": spec["name"],
            "file": os.path.basename(path),
            "kind": spec["kind"],
            "role": spec["role"],
            "note": spec["note"],
            "targetLoudDbfs": spec["target"],
            "bytes": int(os.path.getsize(path)),
            "sha256": hashlib.sha256(data).hexdigest(),
        })
        info["kindLabel"] = KIND_LABELS[spec["kind"]]
        if spec.get("premium"):
            info["premium"] = True
        info["_audio"] = x
        results.append(info)
        print("%-22s %5.2fs  peak %6.2f  loud %6.2f  centroid %6.0f Hz" % (
            info["name"], info["duration"], info["peakDbfs"], info["loudDbfs"], info["centroidHz"]))

    manifest = {
        "version": 1,
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "generator": "model/make_owned_sfx.py",
        "sampleRate": SR,
        "subtype": "PCM_16",
        "origin": ORIGIN,
        "license": LICENSE,
        "author": AUTHOR,
        "sounds": [{k: v for k, v in r.items() if not k.startswith("_")} for r in results],
    }
    if not args.only:
        with open(MANIFEST, "w", encoding="utf-8") as f:
            json.dump(manifest, f, indent=2)
            f.write("\n")
        contact_sheet(results)
        write_catalog([catalog_entry(s, r, "") for s, r in zip(specs, results)])
        print("wrote", MANIFEST)
        print("wrote", SHEET)
    else:
        print("subset render only; manifest/catalog untouched")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
