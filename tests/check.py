"""Validate a clean source checkout without downloading models."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
main = root / 'app/src/main'
assets = main / 'assets'

def require(condition, detail):
    if not condition:
        raise SystemExit(detail)

def text(path):
    return path.read_text(encoding='utf-8')

def data(file, name):
    return json.JSONDecoder().raw_decode(text(assets/file).split('const '+name+'=', 1)[1].lstrip())[0]

# Only check the repository rooted here. An exported source archive may live
# under another Git checkout, whose files must stay outside this check.
if (root / '.git').exists():
    tracked = subprocess.check_output(['git', 'ls-files', '-z'], cwd=root).decode('utf-8')
    blocked = re.compile(r'(^|/)(?:\.lite-signing/|\.env(?:\.|$)|signing-password\.txt$)|'
                         r'\.(?:apk|aab|p12|pfx|pem|jks|jceks|key|keystore|onnx|aar|so|hprof|voice\.json|pack\.json)$',
                         re.IGNORECASE)
    for name in tracked.split('\0'):
        require(not blocked.search(name), f'Private or generated path tracked: {name}')
        if name.lower().endswith('.bank'):
            require(name == 'app/src/main/assets/study-speech.bank', f'Unexpected bank: {name}')

rows = json.loads(text(root/'asset-lock.json'))
expected = {r['path']: r['sha256'] for r in rows}
actual = {f.relative_to(main).as_posix() for folder in ('assets', 'res')
          for f in (main/folder).rglob('*') if f.is_file()}
require(len(rows) == len(expected) == 50, 'Unexpected lock count or duplicate paths')
require(actual == set(expected), f'Unregistered or missing files: {actual ^ set(expected)}')
for name, digest in expected.items():
    path = main/name
    require(not path.is_symlink() and hashlib.sha256(path.read_bytes()).hexdigest() == digest, name)

html = text(assets/'index.html')
cards = json.loads(re.search(r'<script id="bank"[^>]*>(.*?)</script>', html, re.S)[1])
require(isinstance(cards, list) and len(cards) == 14, 'Daily deck mismatch')
books = data('goethe-books.js', 'goetheBooks')
require({level:len(words) for level,words in books.items()} ==
        {'A1':442,'A2':504,'B1':539,'B2':543}, 'Level counts mismatch')
bank = (assets/'study-speech.bank').read_bytes()
require(len(bank) == 34048634, 'Speech bank size mismatch')
cursor, seen = 0, set()
for token, start, size, voice in data('study-speech-index.js','studySpeechClips'):
    require(start == cursor and size > 32 and token not in seen and bank[start:start+4] == b'OggS'
            and b'OpusHead' in bank[start:start+64], f'Invalid clip at {cursor}')
    seen.add(token)
    cursor += size
require(cursor == len(bank) and len(seen) == 3973, 'Incomplete bank')
for level, words in books.items():
    for row in words:
        require(row[3] == level and all(row[i] for i in [1,2,6,7,8])
                and {row[1],row[6]} <= seen, f'Missing data or audio for {row[0]}')
def validator(path, end):
    content = text(path)
    start = content.index('  async function validateText(')
    return content[start:content.index(end,start)]
require(validator(assets/'pack.js','  function openDb(') ==
        validator(root/'skills/wortheft-book/scripts/validator.cjs','  return {validateText}'),
        'Import validators diverged')
privacy = text(assets/'priority.js')
hosts = set(re.findall(r"https://([a-z0-9.-]+)",text(assets/'online-ui.js')))
require(len(hosts)==9 and all(host in privacy for host in hosts), 'Privacy disclosures incomplete')
require('agpl-license.js' in html and 'agplLicenseText' in privacy and 'supertonicLicenseText' in privacy,
        'License UI missing')
subprocess.run(['node', 'tests/book.mjs'], cwd=root, check=True)
subprocess.run([sys.executable, '-B', 'tests/apk.py'], cwd=root, check=True)
print('PASS: 50 assets, 14 daily cards, 2028 graded cards, 3973 clips, validators, privacy and licenses')
