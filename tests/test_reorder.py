"""End-to-end Playwright tests for Habit Tap card reordering."""

from __future__ import annotations

import functools
import http.server
import pathlib
import threading
import unittest

from playwright.sync_api import Page, sync_playwright

ROOT_DIR = pathlib.Path(__file__).resolve().parent.parent


class _QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        pass


class ReorderTests(unittest.TestCase):
    server: http.server.ThreadingHTTPServer
    server_thread: threading.Thread
    base_url: str
    playwright = None
    browser = None

    @classmethod
    def setUpClass(cls) -> None:
        handler = functools.partial(_QuietHandler, directory=str(ROOT_DIR))
        cls.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        port = cls.server.server_address[1]
        cls.base_url = f"http://127.0.0.1:{port}"
        cls.server_thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.server_thread.start()

        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch()

    @classmethod
    def tearDownClass(cls) -> None:
        if cls.browser is not None:
            cls.browser.close()
        if cls.playwright is not None:
            cls.playwright.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self) -> None:
        self.context = self.browser.new_context(viewport={"width": 390, "height": 844})
        self.page = self.context.new_page()
        self.console_errors: list[str] = []
        self.page_errors: list[str] = []
        self.page.on("console", lambda msg: self.console_errors.append(msg.text) if msg.type == "error" else None)
        self.page.on("pageerror", lambda err: self.page_errors.append(str(err)))
        self.page.goto(self.base_url, wait_until="domcontentloaded")
        self.page.wait_for_selector(".card")

    def tearDown(self) -> None:
        self.context.close()
        self.assertEqual(self.page_errors, [], f"Unexpected page errors: {self.page_errors}")
        self.assertEqual(self.console_errors, [], f"Unexpected console errors: {self.console_errors}")

    def _card_names(self) -> list[str]:
        return self.page.locator(".card .name").all_text_contents()

    def _card_counts(self) -> list[str]:
        return self.page.locator(".card .count").all_text_contents()

    def _drag_handle(self, from_index: int, to_index: int, steps: int = 12) -> None:
        handles = self.page.locator(".card .handle")
        cards = self.page.locator(".card")
        src = handles.nth(from_index).bounding_box()
        dst = cards.nth(to_index).bounding_box()
        assert src is not None and dst is not None

        start_x = src["x"] + src["width"] / 2
        start_y = src["y"] + src["height"] / 2
        if to_index > from_index:
            end_y = dst["y"] + dst["height"] * 0.8
        else:
            end_y = dst["y"] + dst["height"] * 0.2

        self.page.mouse.move(start_x, start_y)
        self.page.mouse.down()
        self.page.mouse.move(start_x, end_y, steps=steps)
        self.page.mouse.up()

    def test_initial_cards_have_handles(self) -> None:
        self.assertEqual(self._card_names(), ["Drink water", "Pushup sets", "Read"])
        self.assertEqual(self.page.locator(".card .handle").count(), 3)

    def test_drag_down_reorders_without_increment_and_persists(self) -> None:
        self._drag_handle(0, 1)
        self.assertEqual(self._card_names(), ["Pushup sets", "Drink water", "Read"])
        self.assertEqual(self._card_counts(), ["0", "0", "0"])

        self.page.reload(wait_until="domcontentloaded")
        self.page.wait_for_selector(".card")
        self.assertEqual(self._card_names(), ["Pushup sets", "Drink water", "Read"])

    def test_drag_last_to_top_reorders_and_persists(self) -> None:
        self._drag_handle(2, 0, steps=18)
        self.assertEqual(self._card_names(), ["Read", "Drink water", "Pushup sets"])
        self.assertEqual(self._card_counts(), ["0", "0", "0"])

        self.page.reload(wait_until="domcontentloaded")
        self.page.wait_for_selector(".card")
        self.assertEqual(self._card_names(), ["Read", "Drink water", "Pushup sets"])

    def test_small_drag_on_handle_keeps_order_and_count(self) -> None:
        handle = self.page.locator(".card .handle").nth(0)
        box = handle.bounding_box()
        assert box is not None
        x = box["x"] + box["width"] / 2
        y = box["y"] + box["height"] / 2

        self.page.mouse.move(x, y)
        self.page.mouse.down()
        self.page.mouse.move(x, y + 6, steps=3)
        self.page.mouse.up()

        self.assertEqual(self._card_names(), ["Drink water", "Pushup sets", "Read"])
        self.assertEqual(self._card_counts(), ["0", "0", "0"])

    def test_keyboard_reorder_moves_card_keeps_focus_and_persists(self) -> None:
        first_handle = self.page.locator(".card .handle").nth(0)
        first_id = self.page.locator(".card").nth(0).get_attribute("data-id")
        first_handle.focus()

        # Boundary no-op at top.
        self.page.keyboard.press("ArrowUp")
        self.assertEqual(self._card_names(), ["Drink water", "Pushup sets", "Read"])

        # Move down twice.
        self.page.keyboard.press("ArrowDown")
        self.assertEqual(self._card_names(), ["Pushup sets", "Drink water", "Read"])
        focused_id = self.page.evaluate(
            "document.activeElement?.closest('.card')?.dataset.id || null"
        )
        self.assertEqual(focused_id, first_id)

        self.page.keyboard.press("ArrowDown")
        self.assertEqual(self._card_names(), ["Pushup sets", "Read", "Drink water"])

        # Boundary no-op at bottom.
        self.page.keyboard.press("ArrowDown")
        self.assertEqual(self._card_names(), ["Pushup sets", "Read", "Drink water"])

        # Move back up once.
        self.page.keyboard.press("ArrowUp")
        self.assertEqual(self._card_names(), ["Pushup sets", "Drink water", "Read"])

        self.page.reload(wait_until="domcontentloaded")
        self.page.wait_for_selector(".card")
        self.assertEqual(self._card_names(), ["Pushup sets", "Drink water", "Read"])

    def test_handle_press_does_not_open_edit_sheet(self) -> None:
        handle = self.page.locator(".card .handle").nth(0)
        box = handle.bounding_box()
        assert box is not None
        self.page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        self.page.mouse.down()
        self.page.wait_for_timeout(600)
        self.page.mouse.up()

        self.assertFalse(
            self.page.locator("#sheet").evaluate("el => el.classList.contains('open')")
        )
        self.assertEqual(self._card_counts(), ["0", "0", "0"])

    def test_tap_and_minus_still_work_after_reorder(self) -> None:
        self._drag_handle(0, 1)
        self.assertEqual(self._card_names(), ["Pushup sets", "Drink water", "Read"])

        # Tap moved card ("Drink water", now index 1) info area to increment.
        moved_card = self.page.locator(".card").nth(1)
        moved_card.locator(".info").click()
        self.assertEqual(self._card_counts(), ["0", "1", "0"])

        # Decrement back to 0 using minus button.
        moved_card.locator(".minus").click()
        self.assertEqual(self._card_counts(), ["0", "0", "0"])


if __name__ == "__main__":
    unittest.main()
