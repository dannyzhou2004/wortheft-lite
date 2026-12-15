"""Read-only preflight for the Lite APK. Does not verify rights or sound quality."""
import json
import argparse
import hashlib
from pathlib import Path
import xml.etree.ElementTree as ET
import sys
import unicodedata
import zipfile
from collections import Counter

ROOT = Path(__file__).resolve().parent

def verify_assets(z):
    """Match the source checkout, including generated license and release text."""
    names = z.namelist()
    if len(names) != len(set(names)):
        raise ValueError("duplicate APK entry")
    rows = json.loads((ROOT / "asset-lock.json").read_text("utf-8"))
    locked = {r["path"]:r["sha256"] for r in rows if r["path"].startswith("assets/")}
    generated = {"assets/version.js", "assets/local-tts-license.js"}
    for name in sorted(set(locked) - generated):
        with z.open(name) as stream:
            digest = hashlib.sha256()
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(chunk)
        if digest.hexdigest() != locked[name]:
            raise ValueError(f"{name} differs from asset-lock.json")
    for name in ("assets/agpl-license.js", "assets/priority.js", "assets/online-ui.js"):
        if name not in locked:
            raise ValueError(f"unregistered asset: {name}")
    def constant(file, key):
        script = z.read("assets/" + file + ".js").decode("utf-8-sig")
        marker = "const " + key + "="
        if script.count(marker) != 1:
            raise ValueError(f"missing or duplicate {key}")
        value = json.JSONDecoder().raw_decode(script.split(marker, 1)[1])[0]
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"empty {key}")
        return value.replace("\r\n", "\n")

    version = ET.parse(ROOT / "app/src/main/AndroidManifest.xml").getroot().get(
        "{http://schemas.android.com/apk/res/android}versionName")
    if constant("version", "wortheftVersion") != version:
        raise ValueError("displayed version differs from AndroidManifest.xml")
    notes = constant("version", "wortheftReleaseNotes")
    if notes != (ROOT / "CHANGELOG.md").read_text("utf-8"):
        raise ValueError("bundled changelog differs from CHANGELOG.md")
    if constant("agpl-license", "agplLicenseText").strip() != (ROOT / "LICENSE").read_text("utf-8").strip():
        raise ValueError("AGPL text differs from LICENSE")
    model = z.read("assets/local-tts/supertonic-license.txt").decode("utf-8-sig")
    if constant("local-tts-license", "supertonicLicenseText") != model.replace("\r\n", "\n"):
        raise ValueError("model license text mismatch")
    for part in ("AGENT-PROMPT.md", "SKILL.md", "references/format.md", "assets/template.json",
                 "scripts/book.mjs", "scripts/validator.cjs"):
        if not z.getinfo("assets/wortheft-book/" + part).file_size:
            raise ValueError(f"empty book tool: {part}")
    print("Verified locked assets, licenses, release notes and bundled book tools")

def norm(text):
    return " ".join(unicodedata.normalize("NFC", text).split())

def check(apk):
    with zipfile.ZipFile(apk) as z:
        verify_assets(z)
        def data(name, key):
            js = z.read("assets/" + name + ".js").decode("utf-8-sig")
            return json.JSONDecoder().raw_decode(js.split("const " + key, 1)[1].split("=", 1)[1].lstrip())[0]
        counts = Counter()
        required = set()
        books = data("goethe-books", "goetheBooks")
        for row in [r for rows in books.values() for r in rows] + data("cefr-book", "cefrBook"):
            if row[3] not in ("A1", "A2", "B1", "B2"):
                raise ValueError("unexpected level")
            if not norm(row[1]) or not norm(row[2]):
                raise ValueError("missing word or meaning")
            counts[row[3]] += 1
            required.add(norm(row[1]))
            if not all(norm(v) for v in row[6:8]) or len(row)<8:
                raise ValueError("missing bilingual example")
            if row[6]:
                required.add(norm(row[6]))
        print({level: counts[level] for level in ("A1","A2","B1","B2")})
        if len(counts) != 4:
            raise ValueError("missing built-in levels")
        bank = z.getinfo("assets/study-speech.bank")
        if bank.compress_type != zipfile.ZIP_STORED:
            raise ValueError("bank must be seekable")
        seen = set()
        with z.open(bank) as stream:
            for text, start, size, *_ in data("study-speech-index", "studySpeechClips"):
                if start != stream.tell() or not 32 < size <= 4194304 or norm(text) in seen:
                    raise ValueError("invalid index")
                clip = stream.read(size)
                if len(clip) != size or not clip.startswith(b"OggS") or b"OpusHead" not in clip[:64]:
                    raise ValueError("bad Opus clip")
                seen.add(norm(text))
            if stream.read(1) or required - seen:
                raise ValueError(f"unindexed bytes or missing clips: {len(required-seen)}")
        print("Verified", len(required), "unique study texts")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    args = parser.parse_args()
    try:
        check(args.apk)
    except (OSError, ValueError, KeyError, IndexError, TypeError, zipfile.BadZipFile) as exc:
        sys.exit("Not ready: " + str(exc))
