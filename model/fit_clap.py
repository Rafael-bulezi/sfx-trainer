"""Local text <-> SFX fit scorer (CLAP HTSAT-unfused, quantized ONNX).

Emits ../fit-scores.js for the trainer and fit-scores.json for agents.
Centered cosine: each caption is scored against the library, then z-scored
across that library, so a fit is relative ("rank 2 of 10"), never absolute.

  python fit_clap.py                       # rebuild fit-scores.js + .json
  python fit_clap.py --text "WAIT FOR IT" --library assets/sfx --top 3
  python fit_clap.py --text "WAIT FOR IT" --sfx assets/sfx/hf-riser.wav
"""
import argparse
import json
import os
import re
import sys
import time

import numpy as np
import soundfile as sf
import librosa
import onnxruntime as ort
from transformers import ClapFeatureExtractor, AutoTokenizer

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.dirname(HERE)
INDEX = os.path.join(TOOL, "index.html")
CATALOG = os.path.join(TOOL, "catalog.json")
CATALOG_JS = os.path.join(TOOL, "catalog.js")
SFX_DIR = os.path.join(TOOL, "assets", "sfx")
CACHE_PATH = os.path.join(HERE, "embedding_cache.json")
SR = 48000

_fe = None
_tok = None
_audio_sess = None
_text_sess = None


def _models():
    global _fe, _tok, _audio_sess, _text_sess
    if _audio_sess is None:
        _fe = ClapFeatureExtractor.from_pretrained(HERE)
        _tok = AutoTokenizer.from_pretrained(HERE)
        _audio_sess = ort.InferenceSession(
            os.path.join(HERE, "onnx", "audio_model_quantized.onnx"),
            providers=["CPUExecutionProvider"])
        _text_sess = ort.InferenceSession(
            os.path.join(HERE, "onnx", "text_model_quantized.onnx"),
            providers=["CPUExecutionProvider"])
    return _fe, _tok, _audio_sess, _text_sess


def load_wav(path):
    y, sr = sf.read(path, dtype="float32", always_2d=False)
    if y.ndim > 1:
        y = y.mean(axis=1)
    if sr != SR:
        y = librosa.resample(y, orig_sr=sr, target_sr=SR)
    return np.asarray(y, dtype=np.float32)


def audio_embed(path):
    fe, _, sess, _ = _models()
    # pad with silence, not repeatpad: these SFX are 0.1-1s and repeating them
    # to 10s turns one pop into a rhythmic train the model no longer hears as a pop.
    x = np.asarray(fe(load_wav(path), sampling_rate=SR, return_tensors="np",
                      padding="pad")["input_features"], dtype=np.float32)
    if x.ndim == 3:
        x = x[:, None, :, :]
    return sess.run(None, {"input_features": x})[0][0]


def text_embed(texts):
    _, tok, _, sess = _models()
    enc = tok(texts, padding=True, truncation=True, return_tensors="np")
    return sess.run(None, {"input_ids": np.asarray(enc["input_ids"], dtype=np.int64)})[0]


def _cache_load():
    try:
        with open(CACHE_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {"audio": {}, "text": {}}


def _cache_save(cache):
    with open(CACHE_PATH, "w", encoding="utf-8") as f:
        json.dump(cache, f)


def embed_audio_cached(path, cache):
    key = os.path.abspath(path)
    st = os.stat(key)
    hit = cache["audio"].get(key)
    if hit and hit.get("size") == st.st_size and abs(hit.get("mtime", 0) - st.st_mtime) < 1e-6:
        return np.asarray(hit["vec"], dtype=np.float32)
    vec = audio_embed(key)
    cache["audio"][key] = {"size": st.st_size, "mtime": st.st_mtime,
                           "vec": [round(float(v), 6) for v in vec]}
    return vec


def embed_text_cached(texts, cache):
    missing = [t for t in texts if t not in cache["text"]]
    if missing:
        for t, v in zip(missing, text_embed(missing)):
            cache["text"][t] = [round(float(x), 6) for x in v]
    return np.stack([np.asarray(cache["text"][t], dtype=np.float32) for t in texts])


def normalize(m):
    m = np.asarray(m, dtype=np.float32)
    return m / np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)


def centered(audio, text, ref_text=None):
    """Normalize, remove the library mean from both sides, renormalize.

    A single query text is centered against the trainer's caption set, not
    against itself, so the score means the same thing offline and at runtime.
    """
    A = normalize(audio)
    T = normalize(text)
    Ac = A - A.mean(axis=0, keepdims=True)
    ref = normalize(ref_text if ref_text is not None else T)
    Tc = T - ref.mean(axis=0, keepdims=True)
    return normalize(Ac), normalize(Tc)


def _parse_string_array(block):
    out = []
    for line in block.splitlines():
        m = re.match(r"""^\s*(['"])(.*)\1,?\s*$""", line)
        if m:
            out.append(m.group(2))
    return out


def _load_catalog(index_path=INDEX):
    try:
        with open(CATALOG, "r", encoding="utf-8") as f:
            cat = json.load(f)
        if cat.get("captions") and cat.get("sounds"):
            return cat
    except (OSError, ValueError):
        pass
    html = open(index_path, "r", encoding="utf-8").read()
    cap_block = re.search(r"captions:\s*\[(.*?)\n\s*\],", html, re.S).group(1)
    snd_block = re.search(r"sounds:\s*\[(.*?)\n\s*\],", html, re.S).group(1)
    captions = [c.replace("[[", "").replace("]]", "") for c in _parse_string_array(cap_block)]
    return {"captions": [{"plain": c} for c in captions],
            "sounds": {s: {} for s in _parse_string_array(snd_block)}}


def read_captions(index_path=INDEX):
    return [c.get("plain") or c.get("raw", "").replace("[[", "").replace("]]", "")
            for c in _load_catalog(index_path)["captions"]]


def read_sounds(index_path=INDEX, sfx_dir=SFX_DIR):
    sounds = list(_load_catalog(index_path)["sounds"].keys())
    missing = [s for s in sounds if not os.path.exists(os.path.join(sfx_dir, s))]
    if missing:
        raise SystemExit("missing audio for: " + ", ".join(missing))
    return sounds


def read_config(index_path=INDEX, sfx_dir=SFX_DIR):
    return read_captions(index_path), read_sounds(index_path, sfx_dir)


def analyze(text, library_dir, extra_sfx=None):
    cache = _cache_load()
    files = sorted(f for f in os.listdir(library_dir) if f.lower().endswith((".wav", ".mp3", ".flac", ".ogg")))
    paths = [os.path.join(library_dir, f) for f in files]
    if extra_sfx and os.path.basename(extra_sfx) not in files:
        files = files + [os.path.basename(extra_sfx)]
        paths = paths + [extra_sfx]
    A = np.stack([embed_audio_cached(p, cache) for p in paths])
    T = embed_text_cached([text], cache)
    R = embed_text_cached(read_captions(), cache)
    Ac, Tc = centered(A, T, ref_text=R)
    cos = (Tc @ Ac.T)[0]
    z = (cos - cos.mean()) / max(cos.std(), 1e-9)
    order = np.argsort(-cos)
    _cache_save(cache)
    return files, cos, z, order


def write_neighbors(sounds, audio, min_cos=0.35):
    sim = normalize(audio) @ normalize(audio).T
    with open(CATALOG, "r", encoding="utf-8") as f:
        cat = json.load(f)
    changed = False
    for i, name in enumerate(sounds):
        neighbors = []
        for j in np.argsort(-sim[i]):
            if int(j) == i:
                continue
            cos = float(sim[i][j])
            if cos < min_cos or len(neighbors) == 3:
                break
            neighbors.append({"sound": sounds[int(j)], "cos": round(cos, 3)})
        entry = cat["sounds"].get(name)
        if entry is not None and entry.get("neighbors") != neighbors:
            entry["neighbors"] = neighbors
            changed = True
    if not changed:
        print("neighbors unchanged")
        return cat
    cat["updatedAt"] = time.strftime("%Y-%m-%d")
    with open(CATALOG, "w", encoding="utf-8") as f:
        json.dump(cat, f, indent=2, ensure_ascii=False)
        f.write("\n")
    with open(CATALOG_JS, "w", encoding="utf-8") as f:
        f.write("window.SFX_CATALOG = " + json.dumps(cat, indent=2, ensure_ascii=False) + ";\n")
    print("updated neighbors in catalog.json and catalog.js")
    return cat


def emit(index_path=INDEX, sfx_dir=SFX_DIR, out_js=os.path.join(TOOL, "fit-scores.js"),
         out_json=os.path.join(HERE, "fit-scores.json")):
    captions, sounds = read_config(index_path, sfx_dir)
    cache = _cache_load()
    A = np.stack([embed_audio_cached(os.path.join(sfx_dir, s), cache) for s in sounds])
    T = embed_text_cached(captions, cache)
    Ac, Tc = centered(A, T)
    if Tc.shape[1] != Ac.shape[1]:
        raise SystemExit("embedding dim mismatch: text %d vs audio %d" % (Tc.shape[1], Ac.shape[1]))
    S = Tc @ Ac.T
    _cache_save(cache)
    write_neighbors(sounds, A)

    data = {"model": "CLAP HTSAT-unfused q8", "method": "centered cosine, z per caption",
            "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
            "sounds": sounds, "captions": {}}
    for i, cap in enumerate(captions):
        z = (S[i] - S[i].mean()) / max(S[i].std(), 1e-9)
        order = np.argsort(-S[i])
        ranks = {sounds[j]: int(np.where(order == j)[0][0]) + 1 for j in range(len(sounds))}
        data["captions"][cap] = {
            "top": sounds[int(order[0])],
            "cos": {sounds[j]: round(float(S[i][j]), 4) for j in range(len(sounds))},
            "z": {sounds[j]: round(float(z[j]), 3) for j in range(len(sounds))},
            "ranks": ranks,
        }

    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)

    js = ["/* generated by model/fit_clap.py — do not edit */",
          "window.SFX_FIT = " + json.dumps(data, ensure_ascii=False, indent=1) + ";"]
    with open(out_js, "w", encoding="utf-8") as f:
        f.write("\n".join(js))

    print("wrote %s and %s" % (out_js, out_json))
    for cap in captions:
        d = data["captions"][cap]
        top3 = sorted(d["cos"], key=lambda s: -d["cos"][s])[:3]
        print("  %-30s -> %s" % (cap[:30], " | ".join("%s %+.3f" % (s, d["cos"][s]) for s in top3)))
    return data


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--emit", action="store_true", help="rebuild fit-scores.js/json (default)")
    ap.add_argument("--text")
    ap.add_argument("--sfx", help="single sound file to score against --text")
    ap.add_argument("--library", default=SFX_DIR)
    ap.add_argument("--top", type=int, default=3)
    ap.add_argument("--index", default=INDEX)
    ap.add_argument("--out", default=os.path.join(TOOL, "fit-scores.js"))
    args = ap.parse_args(argv)

    if args.text:
        files, cos, z, order = analyze(args.text, args.library, args.sfx)
        if args.sfx:
            name = os.path.basename(args.sfx)
            idx = files.index(name)
            print(json.dumps({"text": args.text, "sfx": name,
                              "cos": round(float(cos[idx]), 4), "z": round(float(z[idx]), 3),
                              "rank": int(np.where(order == idx)[0][0]) + 1,
                              "n": len(files)}, indent=2))
        else:
            print(json.dumps({"text": args.text, "top": [
                {"sfx": files[j], "cos": round(float(cos[j]), 4), "z": round(float(z[j]), 3)}
                for j in order[:args.top]]}, indent=2))
        return 0

    emit(args.index, SFX_DIR, args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
