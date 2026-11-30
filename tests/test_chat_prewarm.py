"""Exercise page ownership, matching and disposal without opening Chromium."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import sys
import threading
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine import MuseEngine


class ChatPrewarmTests(unittest.TestCase):
    def setUp(self):
        profile = TemporaryDirectory()
        self.addCleanup(profile.cleanup)
        self.engine = MuseEngine(SimpleNamespace(profile_dir=profile.name, chat_prewarm_ttl=60))
        self.engine.browser = Mock()
        self.addCleanup(self.engine._discard_prepared_chat_page)
        self.cookies = {"hatch_sess": "fixture"}
        self.expires = {"hatch_sess": 12345}
        self.open_page = Mock()
        self.claimed_page = Mock()
        self.claimed_page.js.return_value = "ready"
        reconnect = patch("engine.CDP", return_value=self.claimed_page)
        self.reconnect = reconnect.start()
        self.addCleanup(reconnect.stop)

        def load(cookies, expires, account_id, *, renew_session):
            self.assertFalse(renew_session)
            self.engine.page = self.open_page
            self.engine._ensure_local().page_ws_url = "ws://127.0.0.1:19210/devtools/page/fixture"
            self.engine.current_acc_id = account_id
            self.engine.current_context_id = "fixture-context"

        self.engine.ensure_page = Mock(side_effect=load)

    def test_only_one_request_can_consume_the_prepared_page(self):
        self.assertTrue(self.engine.prepare_chat_page("a", self.cookies, self.expires))
        self.assertIsNone(self.engine.page)

        def consume():
            result = self.engine._take_prepared_chat_page("a", self.cookies, self.expires)
            if result:
                self.assertIs(self.engine.page, self.claimed_page)
                self.engine.close_current_page()
            return result

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(lambda _: consume(), range(2))), [False, True])
        self.open_page.close.assert_called_once()
        self.reconnect.assert_called_once()
        self.claimed_page.close.assert_called_once()
        self.engine.browser.send.assert_called_once_with(
            "Target.disposeBrowserContext", {"browserContextId": "fixture-context"})

    def test_other_account_cannot_take_the_page(self):
        self.engine.prepare_chat_page("a", self.cookies, self.expires)
        self.assertFalse(self.engine._take_prepared_chat_page("b", self.cookies, self.expires))
        self.claimed_page.close.assert_not_called()
        self.reconnect.assert_not_called()
        self.assertTrue(self.engine._take_prepared_chat_page("a", self.cookies, self.expires))
        self.engine.close_current_page()

    def test_telemetry_cookie_changes_do_not_invalidate_the_session(self):
        self.engine.prepare_chat_page("a", self.cookies, self.expires)
        self.assertTrue(self.engine._take_prepared_chat_page(
            "a", {**self.cookies, "wd": "test"}, {**self.expires, "wd": 99999}))
        self.engine.close_current_page()

    def test_changed_credentials_or_proxy_and_stale_pages_are_discarded(self):
        for case in ("cookies", "expires", "proxy", "stale", "not_ready"):
            with self.subTest(case=case):
                self.reconnect.reset_mock()
                self.claimed_page.reset_mock()
                self.claimed_page.js.return_value = "composer" if case == "not_ready" else "ready"
                local = self.engine._ensure_local()
                local.proxy_snapshot = None
                self.engine.prepare_chat_page("a", self.cookies, self.expires)
                if case == "stale":
                    self.engine._prepared_chat_page.expires_at = 0
                if case == "proxy":
                    local.proxy_snapshot = {"server": "http://proxy.example.test"}
                cookies = {"hatch_sess": "changed"} if case == "cookies" else self.cookies
                expires = {"hatch_sess": 45678} if case == "expires" else self.expires
                self.assertFalse(self.engine._take_prepared_chat_page("a", cookies, expires))
                self.assertIsNone(self.engine.page)
                if case == "not_ready":
                    self.claimed_page.close.assert_called_once()
                else:
                    self.reconnect.assert_not_called()

    def test_parallel_preparation_has_single_slot(self):
        entered, release = threading.Event(), threading.Event()
        load = self.engine.ensure_page.side_effect

        def blocked_load(*args, **kwargs):
            entered.set()
            if not release.wait(2):
                raise AssertionError("fixture did not release page load")
            load(*args, **kwargs)

        self.engine.ensure_page.side_effect = blocked_load
        with ThreadPoolExecutor(max_workers=2) as pool:
            first = pool.submit(self.engine.prepare_chat_page, "a", self.cookies, self.expires)
            try:
                self.assertTrue(entered.wait(2))
                self.assertFalse(self.engine.prepare_chat_page("b", self.cookies, self.expires))
            finally:
                release.set()
            self.assertTrue(first.result(timeout=2))
        self.engine.ensure_page.assert_called_once()


if __name__ == "__main__":
    unittest.main(verbosity=2)
