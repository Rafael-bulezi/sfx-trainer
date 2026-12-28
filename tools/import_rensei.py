"""Import the two downloaded Rensei [FREE SFX PACK] subfolders as isolated
reference-only packs inside Sound Fit without modifying catalog.json (the 341
house sounds) or Trainer rounds.

Sources (already downloaded locally):
  - C:\\Users\\rafae\\Downloads\\rensei-most-used        (45 audio files)
  - C:\\Users\\rafae\\Downloads\\SFX Pack-20261227T231039Z-1-001.zip
                                                        (non-z_Other audio only)

Outputs:
  - assets/sfx/rensei-most-used/<slug>.<ext>
  - assets/sfx/rensei-pack/<cat-slug>/<slug>.<ext>
  - packs/rensei-most-used.json
  - packs/rensei-sfx-pack.json
  - packs/index.json
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import unicodedata
import zipfile
from collections import Counter
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
MOST_USED_SRC = Path(r"C:\Users\rafae\Downloads\rensei-most-used")
SFX_PACK_ZIP = Path(r"C:\Users\rafae\Downloads\SFX Pack-20261227T231039Z-1-001.zip")

MOST_USED_OUT = ROOT / "assets" / "sfx" / "rensei-most-used"
SFX_PACK_OUT = ROOT / "assets" / "sfx" / "rensei-pack"
PACKS_DIR = ROOT / "packs"

AUDIO_EXTS = {".wav", ".mp3", ".m4a", ".aac", ".ogg", ".flac", ".opus"}
REF_LICENSE = "Reference-only (Rensei Free SFX Pack - verify third-party terms before commercial use)"
KIND_LABELS = {
    "punctuation": "Text punctuation",
    "transition": "Transitions",
    "confirmation": "Confirmation",
    "texture": "Texture",
    "impact": "Impact",
}

CATEGORY_MAP = {
    "Whoosh": ("transition", "connector"),
    "Risers": ("transition", "riser"),
    "Keyboard & Mouse": ("punctuation", "mechanical"),
    "Mechanical": ("punctuation", "mechanical"),
    "Switch": ("punctuation", "mechanical"),
    "Button": ("punctuation", "mechanical"),
    "Gear": ("punctuation", "mechanical"),
    "Camera": ("punctuation", "mechanical"),
    "Money": ("punctuation", "mechanical"),
    "Beep": ("confirmation", "reveal"),
    "Bell": ("confirmation", "reveal"),
    "Chime": ("confirmation", "reveal"),
    "Alarm & Chime": ("confirmation", "reveal"),
    "Notifications": ("confirmation", "reveal"),
    "Positive": ("confirmation", "reveal"),
    "Ringtones": ("confirmation", "reveal"),
    "Phone": ("confirmation", "reveal"),
    "Action Sound": ("impact", "hit"),
    "Explosions": ("impact", "hit"),
    "Firearms": ("impact", "hit"),
    "Percussion": ("impact", "hit"),
    "Horn": ("impact", "hit"),
    "Sports": ("impact", "hit"),
    "Negative": ("texture", "connector"),
    "Sci-Fi": ("texture", "connector"),
    "Digital": ("texture", "connector"),
    "Games": ("texture", "connector"),
    "Arcade Noises": ("texture", "connector"),
    "Ambience": ("texture", "connector"),
    "Animals": ("texture", "connector"),
    "Bugs": ("texture", "connector"),
    "Construction & Tools": ("texture", "connector"),
    "Crowd & People": ("texture", "connector"),
    "Fart": ("texture", "connector"),
    "Fire & Fireworks": ("texture", "connector"),
    "Food": ("texture", "connector"),
    "Vehicles": ("texture", "connector"),
    "Water": ("texture", "connector"),
}


def slugify(text: str, max_len: int = 72) -> str:
    norm = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    norm = norm.lower().replace("&", " and ")
    norm = re.sub(r"[^a-z0-9]+", "-", norm).strip("-")
    if not norm:
        norm = "sfx"
    if len(norm) > max_len:
        norm = norm[:max_len].rstrip("-")
    return norm or "sfx"


def unique_filename(stem_slug: str, ext: str, used: set[str]) -> str:
    candidate = f"{stem_slug}{ext}"
    if candidate.lower() not in used:
        used.add(candidate.lower())
        return candidate
    idx = 2
    while True:
        candidate = f"{stem_slug}-{idx}{ext}"
        if candidate.lower() not in used:
            used.add(candidate.lower())
            return candidate
        idx += 1


def infer_kind_from_name(name: str) -> tuple[str, str]:
    s = name.lower()
    if re.search(r"riser|rise.?up|build.?up|tension|swell|power.?up", s):
        return "transition", "riser"
    if re.search(r"impact|sub|drop|boom|thud|slam|hit|punch|wobbler|shutter", s):
        return "impact", "hit"
    if re.search(r"whoosh|swoosh|swish|swipe|sweep|wipe|speed.?transform|move|warps", s):
        return "transition", "connector"
    if re.search(r"glitch|flicker|combo|granular.*transform|splash", s):
        return "texture", "connector"
    if re.search(r"chime|bell|ding|ping|notify|confirm|approve|correct", s):
        return "confirmation", "reveal"
    if re.search(r"button|select|click|type|enter|count|number|delete|beatbox", s):
        return "punctuation", "mechanical"
    return "punctuation", "pop"


def infer_most_used_category(name: str) -> str:
    s = name.lower()
    if "riser" in s:
        return "Risers"
    if "impact" in s or "drop" in s:
        return "Impacts"
    if "glitch" in s or "flicker" in s:
        return "Glitch & Text"
    if "granular combo" in s:
        return "Granular Combos"
    if "granular, button" in s:
        return "Granular UI"
    if "granular, transform" in s or "speed transform" in s or "gradient wipe" in s:
        return "Transitions & Motion"
    if "count" in s or "number" in s or "sliding count" in s:
        return "Counters & Numbers"
    if "type" in s or "enter" in s or "beatbox" in s:
        return "Typing & Clicks"
    if "power up" in s:
        return "Accents"
    return "General"


def third_party_flag(name: str) -> str:
    if re.search(r"(^|[\\/])ES_|epidemic", name, re.I):
        return "epidemic"
    if re.search(r"y2mate|youtube", name, re.I):
        return "youtube_rip"
    return ""


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def measure_audio(path: Path, full_onset: bool = False) -> tuple[float | None, float, bool]:
    duration: float | None = None
    onset = 0.0
    onset_measured = False
    try:
        info = sf.info(str(path))
        if info.duration and info.duration > 0:
            duration = round(float(info.duration), 3)
    except Exception:
        duration = None

    if full_onset:
        try:
            data, rate = sf.read(str(path), dtype="float32", always_2d=True)
            mono = data.mean(axis=1)
            if len(mono) > 0 and rate > 0:
                if duration is None:
                    duration = round(len(mono) / float(rate), 3)
                hop = max(1, int(rate * 0.005))
                if len(mono) >= hop * 2:
                    usable = (len(mono) // hop) * hop
                    env = np.sqrt(np.mean(mono[:usable].reshape(-1, hop) ** 2, axis=1))
                    peak = float(env.max())
                    if peak > 0:
                        idx = int(np.argmax(env > peak * 0.1))
                        start = idx * hop
                        window = mono[start : start + hop]
                        wmax = float(np.abs(window).max())
                        above = np.nonzero(np.abs(window) > wmax * 0.1)[0]
                        refine = int(above[0]) if len(above) else 0
                        onset = round((start + refine) / float(rate), 3)
                        onset_measured = True
                else:
                    onset_measured = True
        except Exception:
            onset_measured = False
    return duration, onset, onset_measured


def build_most_used() -> dict:
    if not MOST_USED_SRC.is_dir():
        raise FileNotFoundError(f"Missing source folder: {MOST_USED_SRC}")
    if MOST_USED_OUT.exists():
        shutil.rmtree(MOST_USED_OUT)
    MOST_USED_OUT.mkdir(parents=True, exist_ok=True)

    files = sorted(
        (p for p in MOST_USED_SRC.iterdir() if p.is_file() and p.suffix.lower() in AUDIO_EXTS),
        key=lambda p: p.name.lower(),
    )
    used_names: set[str] = set()
    seen_hashes: dict[str, str] = {}
    sounds: dict[str, dict] = {}
    total_bytes = 0
    dup_count = 0
    dur_missing = 0

    for src in files:
        ext = src.suffix.lower()
        stem_slug = slugify(src.stem)
        fname = unique_filename(stem_slug, ext, used_names)
        dest = MOST_USED_OUT / fname
        raw = src.read_bytes()
        dest.write_bytes(raw)
        total_bytes += len(raw)

        digest = sha256_bytes(raw)
        duration, onset, onset_measured = measure_audio(dest, full_onset=True)
        if duration is None:
            dur_missing += 1

        kind, group = infer_kind_from_name(src.name)
        category = infer_most_used_category(src.name)
        flag = third_party_flag(src.name)
        key = f"rensei-most-used/{fname}"
        rel_path = f"assets/sfx/rensei-most-used/{fname}"

        dup_of = seen_hashes.get(digest, "")
        if dup_of:
            dup_count += 1
        else:
            seen_hashes[digest] = key

        notes = [f"Rensei uses the most · {category}."]
        if "wyx" in src.name.lower():
            notes.append("Creator tag: wyx.motion.")
        if dup_of:
            notes.append(f"Byte-identical duplicate of {dup_of.split('/')[-1]}.")
        if flag == "epidemic":
            notes.append("Filename suggests Epidemic Sound — verify licence.")
        elif flag == "youtube_rip":
            notes.append("Filename suggests YouTube rip — reference only.")

        sounds[key] = {
            "id": key,
            "label": src.stem,
            "originalName": src.name,
            "path": rel_path,
            "kind": kind,
            "kindLabel": KIND_LABELS[kind],
            "selectionGroup": group,
            "category": category,
            "role": src.stem[:48],
            "note": " ".join(notes),
            "duration": duration,
            "onsetSec": onset,
            "onsetMeasured": onset_measured,
            "sizeBytes": len(raw),
            "sha256": digest[:16],
            "duplicateOf": dup_of or None,
            "thirdPartyFlag": flag or None,
            "origin": "rensei_most_used",
            "batch": "Rensei — Most Used",
            "license": REF_LICENSE,
            "ref": f"packs/rensei-most-used.json#sounds/{key}",
        }

    cats = Counter(s["category"] for s in sounds.values())
    manifest = {
        "id": "rensei-most-used",
        "name": "Rensei — Most Used",
        "shortName": "Rensei 45",
        "source": "Google Drive / Rensei [FREE SFX PACK] / Rensei uses the most",
        "driveFolderId": "1NJJweWqWULuhMuGBkYZ5tqHCnCtni9lr",
        "license": REF_LICENSE,
        "referenceOnly": True,
        "count": len(sounds),
        "sizeBytes": total_bytes,
        "sizeMB": round(total_bytes / (1024 * 1024), 2),
        "duplicates": dup_count,
        "durationMissing": dur_missing,
        "categories": [{"name": k, "count": v} for k, v in sorted(cats.items())],
        "sounds": sounds,
    }
    return manifest


def build_sfx_pack() -> dict:
    if not SFX_PACK_ZIP.is_file():
        raise FileNotFoundError(f"Missing zip archive: {SFX_PACK_ZIP}")
    if SFX_PACK_OUT.exists():
        shutil.rmtree(SFX_PACK_OUT)
    SFX_PACK_OUT.mkdir(parents=True, exist_ok=True)

    sounds: dict[str, dict] = {}
    used_by_cat: dict[str, set[str]] = {}
    seen_hashes: dict[str, str] = {}
    total_bytes = 0
    skipped_z_other = 0
    skipped_non_audio = 0
    dup_count = 0
    dur_missing = 0
    flag_counts: Counter[str] = Counter()

    with zipfile.ZipFile(SFX_PACK_ZIP, "r") as zf:
        entries = sorted(zf.infolist(), key=lambda info: info.filename.lower())
        for info in entries:
            if info.is_dir():
                continue
            parts = info.filename.split("/")
            if len(parts) < 3:
                skipped_non_audio += 1
                continue
            category = parts[1]
            if category == "z_Other":
                skipped_z_other += 1
                continue
            raw_name = "/".join(parts[2:])
            base_name = parts[-1]
            ext = Path(base_name).suffix.lower()
            if ext not in AUDIO_EXTS:
                skipped_non_audio += 1
                continue

            cat_slug = slugify(category, max_len=36)
            cat_dir = SFX_PACK_OUT / cat_slug
            cat_dir.mkdir(parents=True, exist_ok=True)
            used = used_by_cat.setdefault(cat_slug, set())

            stem_raw = Path(base_name).stem
            # Preserve any nested subfolder prefix inside category if present
            if len(parts) > 3:
                sub_prefix = "-".join(slugify(p, 24) for p in parts[2:-1])
                stem_slug = slugify(f"{sub_prefix}-{stem_raw}", max_len=72)
            else:
                stem_slug = slugify(stem_raw, max_len=72)

            fname = unique_filename(stem_slug, ext, used)
            dest = cat_dir / fname
            raw = zf.read(info)
            dest.write_bytes(raw)
            total_bytes += len(raw)

            digest = sha256_bytes(raw)
            # Full onset decode for WAVs (24 files); fast header duration for MP3s (2,900 files)
            duration, onset, onset_measured = measure_audio(dest, full_onset=(ext == ".wav"))
            if duration is None:
                dur_missing += 1

            kind, group = CATEGORY_MAP.get(category, infer_kind_from_name(base_name))
            flag = third_party_flag(raw_name)
            if flag:
                flag_counts[flag] += 1

            key = f"rensei-pack/{cat_slug}/{fname}"
            rel_path = f"assets/sfx/rensei-pack/{cat_slug}/{fname}"

            dup_of = seen_hashes.get(digest, "")
            if dup_of:
                dup_count += 1
            else:
                seen_hashes[digest] = key

            notes = [f"Rensei SFX Pack · {category}."]
            if flag == "epidemic":
                notes.append("Epidemic-named file — reference only.")
            elif flag == "youtube_rip":
                notes.append("YouTube-rip filename — reference only.")
            if dup_of:
                notes.append(f"Duplicate audio of {dup_of.split('/')[-1]}.")

            sounds[key] = {
                "id": key,
                "label": stem_raw,
                "originalName": base_name,
                "path": rel_path,
                "kind": kind,
                "kindLabel": KIND_LABELS[kind],
                "selectionGroup": group,
                "category": category,
                "role": category,
                "note": " ".join(notes),
                "duration": duration,
                "onsetSec": onset,
                "onsetMeasured": onset_measured,
                "sizeBytes": len(raw),
                "sha256": digest[:16],
                "duplicateOf": dup_of or None,
                "thirdPartyFlag": flag or None,
                "origin": "rensei_sfx_pack",
                "batch": "Rensei — SFX Pack",
                "license": REF_LICENSE,
                "ref": f"packs/rensei-sfx-pack.json#sounds/{key}",
            }

    cats = Counter(s["category"] for s in sounds.values())
    manifest = {
        "id": "rensei-sfx-pack",
        "name": "Rensei — SFX Pack",
        "shortName": "Rensei Pack",
        "source": "Google Drive / Rensei [FREE SFX PACK] / SFX Pack (excluding z_Other)",
        "driveFolderId": "1NJJweWqWULuhMuGBkYZ5tqHCnCtni9lr",
        "license": REF_LICENSE,
        "referenceOnly": True,
        "count": len(sounds),
        "sizeBytes": total_bytes,
        "sizeMB": round(total_bytes / (1024 * 1024), 2),
        "duplicates": dup_count,
        "durationMissing": dur_missing,
        "skippedZOther": skipped_z_other,
        "skippedNonAudio": skipped_non_audio,
        "thirdPartyFlags": dict(flag_counts),
        "categories": [{"name": k, "count": v} for k, v in sorted(cats.items())],
        "sounds": sounds,
    }
    return manifest


def main() -> None:
    PACKS_DIR.mkdir(parents=True, exist_ok=True)
    most_used = build_most_used()
    sfx_pack = build_sfx_pack()

    (PACKS_DIR / "rensei-most-used.json").write_text(
        json.dumps(most_used, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    (PACKS_DIR / "rensei-sfx-pack.json").write_text(
        json.dumps(sfx_pack, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
        newline="\n",
    )

    index = {
        "version": 1,
        "packs": [
            {
                "id": p["id"],
                "name": p["name"],
                "shortName": p["shortName"],
                "manifest": f"packs/{p['id']}.json",
                "count": p["count"],
                "sizeMB": p["sizeMB"],
                "referenceOnly": True,
                "license": p["license"],
                "categories": p["categories"],
            }
            for p in (most_used, sfx_pack)
        ],
    }
    (PACKS_DIR / "index.json").write_text(
        json.dumps(index, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )

    print(
        f"rensei-most-used: {most_used['count']} files, {most_used['sizeMB']} MB, "
        f"{most_used['duplicates']} dups, {most_used['durationMissing']} missing dur"
    )
    print(
        f"rensei-sfx-pack: {sfx_pack['count']} files, {sfx_pack['sizeMB']} MB, "
        f"{sfx_pack['duplicates']} dups, {sfx_pack['durationMissing']} missing dur, "
        f"skipped z_Other={sfx_pack['skippedZOther']}, non-audio={sfx_pack['skippedNonAudio']}, "
        f"flags={sfx_pack['thirdPartyFlags']}"
    )
    for p in ("rensei-most-used.json", "rensei-sfx-pack.json", "index.json"):
        sz = (PACKS_DIR / p).stat().st_size
        print(f"  packs/{p}: {sz:,} bytes")


if __name__ == "__main__":
    main()
