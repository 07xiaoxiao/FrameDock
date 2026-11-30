"""The settings API reads only the release packaged with FrameDock."""
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
HOME = tempfile.TemporaryDirectory(prefix="framedock-release-test-")
os.environ.update(MUSE2API_HOME=HOME.name, MUSE2API_PROFILE_ROOT=HOME.name,
                  MUSE2API_KEY="release-fixture")
import app


class VersionReportingTests(unittest.TestCase):
    def test_version_uses_packaged_manifest_without_network(self):
        release = json.loads((ROOT / "framedock-release.json").read_text(encoding="utf-8"))
        with patch("requests.get") as get, patch.dict(os.environ, {"INVOCATION_ID": "fixture"}):
            result = app.admin_check_update()
        self.assertEqual(result["product"], "FrameDock")
        self.assertEqual(result["local_version"], release["version"])
        self.assertEqual(result["deployment"], "systemd")
        self.assertEqual(result["highlights"], release["highlights"])
        self.assertNotIn("remote_version", result)
        get.assert_not_called()

    def test_version_does_not_guess_when_manifest_is_missing(self):
        with patch.object(app, "BASE_DIR", HOME.name), self.assertRaises(app.HTTPException) as error:
            app.admin_check_update()
        self.assertEqual(error.exception.status_code, 503)

    def test_legacy_online_update_actions_are_blocked(self):
        with patch("requests.get") as get, self.assertRaises(app.HTTPException) as error:
            app.admin_external_update_disabled()
        self.assertEqual(error.exception.status_code, 409)
        get.assert_not_called()


if __name__ == "__main__":
    unittest.main(verbosity=2)
