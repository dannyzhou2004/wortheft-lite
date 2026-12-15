"""Exercise APK content checks with a local ZIP fixture, without an Android SDK."""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import json
import tempfile
import unittest
from unittest.mock import patch
import zipfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
spec = spec_from_file_location("apk_check", ROOT / "check-apk.py")
checker = module_from_spec(spec)
spec.loader.exec_module(checker)


class PackagedAssets(unittest.TestCase):
    def test_release_contract(self):
        main = ROOT / "app/src/main"
        version = ET.parse(main / "AndroidManifest.xml").getroot().get(
            "{http://schemas.android.com/apk/res/android}versionName")
        notes = (ROOT / "CHANGELOG.md").read_text("utf-8")
        generated = {
            "assets/version.js": "const wortheftVersion=" + json.dumps(version)
                + ";const wortheftReleaseNotes=" + json.dumps(notes) + ";",
            "assets/local-tts-license.js": 'const supertonicLicenseText="fixture";',
            "assets/local-tts/supertonic-license.txt": "fixture",
        }
        with tempfile.TemporaryDirectory() as tmp:
            archive = Path(tmp) / "fixture.zip"
            with zipfile.ZipFile(archive, "w") as out:
                for path in (main / "assets").rglob("*"):
                    name = path.relative_to(main).as_posix()
                    if path.is_file() and name not in generated:
                        out.write(path, name)
                for name, value in generated.items():
                    out.writestr(name, value)
                for path in (ROOT / "skills").rglob("*"):
                    if path.is_file():
                        out.write(path, "assets/" + path.relative_to(ROOT / "skills").as_posix())
            checker.check(archive)
            with zipfile.ZipFile(archive) as apk:
                for name in ("assets/agpl-license.js", "assets/priority.js",
                             "assets/online-ui.js", "assets/local-tts/supertonic-license.txt",
                             "assets/wortheft-book/scripts/validator.cjs"):
                    with self.subTest(name=name):
                        getinfo = apk.getinfo
                        def missing(key):
                            if key == name:
                                raise KeyError(key)
                            return getinfo(key)
                        with patch.object(apk, "getinfo", side_effect=missing):
                            with self.assertRaises(KeyError):
                                checker.verify_assets(apk)


if __name__ == "__main__":
    unittest.main()
