import json
from pathlib import Path
from unittest import TestCase

ROOT = Path(__file__).resolve().parents[1]


class ExtensionReleaseTest(TestCase):
    def test_legacy_console_links_to_framedock_extension(self):
        manifest = json.loads((ROOT / 'framedock-extension' / 'manifest.json').read_text(encoding='utf-8'))
        html = (ROOT / 'admin.html').read_text(encoding='utf-8')
        self.assertTrue(manifest['name'].startswith('FrameDock'))
        self.assertIn('href="/admin/extension"', html)
        self.assertNotIn('extensionUpgradeNotice', html)
        self.assertNotIn('releases/download/', html)

    def test_uses_framedock_release_manifest(self):
        release = json.loads((ROOT / 'framedock-release.json').read_text(encoding='utf-8'))
        self.assertEqual(release['product'], 'FrameDock')
        self.assertFalse((ROOT / 'version.json').exists())
