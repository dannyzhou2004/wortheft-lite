"""Read-only preflight for the Lite APK. Does not verify rights or sound quality."""
import json
import sys
import unicodedata
import zipfile
from collections import Counter

def norm(text):
    return " ".join(unicodedata.normalize("NFC", text).split())

def check(apk):
    with zipfile.ZipFile(apk) as z:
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
    try:
        check(sys.argv[1])
    except (ValueError, KeyError, IndexError, zipfile.BadZipFile) as exc:
        sys.exit("Not ready: " + str(exc))
