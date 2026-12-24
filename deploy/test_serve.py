"""Tests for the wrap library API. Run with: npm test"""
import functools
import http.client
import json
import os
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import mock

import serve

A, B = "aaaaaaaa", "bbbbbbbb"


def wrap(**changes):
    return {"title": "Our year", "subtitle": "", "owner": "", "period": "2026", "outro": "Bye", "note": "", "style": "modern",
            "theme": "default", "custom": {"accent": "#0a84ff", "second": "#ff9f0a", "background": "#0b0b0d"}, "format": "story", "pace": 4.5,
            "stats": [{"kind": "number", "label": "Miles", "value": "12", "unit": "mi", "caption": "", "items": []}], **changes}


class LibraryTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        (self.root / "dist").mkdir()
        (self.root / "dist" / "index.html").write_text("<p>app</p>")
        self.data = self.root / "data" / "wraps"
        self.saves = 0
        self.start(serve.Library(self.data))

    def start(self, library):
        handler = functools.partial(serve.Handler, directory=str(self.root / "dist"), library=library)
        httpd = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=httpd.serve_forever, args=(0.01,), daemon=True).start()
        self.addCleanup(httpd.server_close)
        self.addCleanup(httpd.shutdown)
        self.port = httpd.server_port

    def ask(self, method, path, body=None, headers=None, raw=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        self.addCleanup(c.close)
        data = raw if raw is not None else None if body is None else json.dumps(body).encode()
        base = {"Content-Type": "application/json", "X-Wrap-Anything": "1"} if method == "PUT" else {}
        merged = {k: v for k, v in {**base, **(headers or {})}.items() if v is not None}
        c.request(method, path, data, merged)
        r = c.getresponse()
        text = r.read()
        return r.status, json.loads(text) if r.headers.get_content_type() == "application/json" else text, r.headers

    def put(self, wrap_id, rev, **body):
        self.saves += 1
        body = {"rev": rev, "save": f"save{self.saves:06d}", **({} if body.get("deleted") else {"wrap": wrap()}), **body}
        return self.ask("PUT", f"/api/wraps/{wrap_id}", body)

    def list(self):
        return self.ask("GET", "/api/wraps")[1]["wraps"]

    def test_saves_and_lists(self):
        self.assertEqual(self.list(), [])
        self.assertEqual(self.put(A, 0, name="Ours", created=5, edited=9)[:2], (200, {"id": A, "rev": 1}))
        doc, = self.list()
        self.assertEqual((doc["id"], doc["rev"], doc["name"], doc["created"], doc["edited"], doc["wrap"]), (A, 1, "Ours", 5, 9, wrap()))

    def test_survives_a_restart(self):
        self.put(A, 0, wrap=wrap(note="Thanks, all 🎁 \ud83d"))
        self.start(serve.Library(self.data))
        self.assertEqual(self.list()[0]["wrap"]["note"], "Thanks, all 🎁 \ud83d")
        self.assertEqual([p.name for p in self.data.iterdir()], [A + ".json"])

    def test_an_edit_to_an_old_version_changes_nothing(self):
        self.put(A, 0)
        self.put(A, 1, wrap=wrap(title="First"))
        status, body, _ = self.put(A, 1, wrap=wrap(title="Second"))
        self.assertEqual((status, body["current"]["rev"], body["current"]["wrap"]["title"]), (409, 2, "First"))
        self.assertEqual(body["current"]["saves"], ["save000001", "save000002"])
        self.assertEqual(self.list()[0]["wrap"]["title"], "First")

    def test_simultaneous_edits_let_exactly_one_through(self):
        self.put(A, 0)
        results = []
        def edit(n):
            results.append(self.ask("PUT", f"/api/wraps/{A}", {"rev": 1, "save": f"edit{n:06d}", "wrap": wrap(title=str(n))})[0])
        threads = [threading.Thread(target=edit, args=(n,)) for n in range(8)]
        [t.start() for t in threads]
        [t.join() for t in threads]
        self.assertEqual(sorted(results), [200] + [409] * 7)

    def test_an_unknown_wrap_needs_revision_zero(self):
        self.assertEqual(self.put(A, 3)[:2], (409, {"error": "This wrap has changed since", "current": None}))
        self.assertEqual(self.list(), [])

    def test_delete_leaves_a_marker_and_can_be_undone(self):
        self.put(A, 0)
        self.assertEqual(self.put(A, 1, deleted=True)[:2], (200, {"id": A, "rev": 2}))
        marker, = self.list()
        self.assertEqual(set(marker), {"id", "rev", "saves", "deleted"})
        self.assertEqual(json.loads((self.data / f"{A}.json").read_text())["wrap"], wrap())
        self.assertEqual(self.put(A, 1)[0], 409)
        self.assertEqual(self.put(A, 2)[0], 200)
        self.assertNotIn("deleted", self.list()[0])
        self.assertEqual(self.put(B, 0, deleted=True)[0], 404)

    def test_old_deletions_lose_their_contents_but_not_their_marker(self):
        self.put(A, 0)
        self.put(A, 1, deleted=True)
        with mock.patch.object(serve, "KEEP_DELETED", -10_000):
            self.put(B, 0)
        self.assertNotIn("wrap", json.loads((self.data / f"{A}.json").read_text()))
        self.assertEqual({d["id"] for d in self.list()}, {A, B})

    def test_unchanged_list_is_not_sent_again(self):
        self.put(A, 0)
        tag = self.ask("GET", "/api/wraps")[2]["ETag"]
        self.assertEqual(self.ask("GET", "/api/wraps", headers={"If-None-Match": tag})[:2], (304, b""))
        self.put(A, 1)
        self.assertEqual(self.ask("GET", "/api/wraps", headers={"If-None-Match": tag})[0], 200)

    def test_refuses_what_is_not_a_wrap(self):
        stat = wrap()["stats"][0]
        bad = [None, [], {}, wrap(title=5), wrap(note="x" * 161), wrap(style="gothic"), wrap(pace=99), wrap(pace=True), wrap(stats=[]), wrap(stats=[stat] * 13),
               wrap(stats=[{**stat, "items": [{"name": "a", "value": "1"}] * 6}]), wrap(stats=[{**stat, "kind": "pie"}]), wrap(custom=None),
               wrap(stats=[{**stat, "object": {"modern": ["x"]}}]), wrap(extra="<script>")]
        for w in bad:
            self.assertEqual(self.put(A, 0, wrap=w)[0], 400, w)
        for body in ({"rev": -1}, {"rev": True}, {"rev": "0"}, {"save": "../../etc"}, {"name": "x" * 81}, {"edited": "now"}, {"other": 1}):
            self.assertEqual(self.put(A, **{"rev": 0, **body})[0], 400, body)
        self.assertEqual(self.list(), [])

    def test_accepts_the_largest_wrap_the_app_makes(self):
        stat = {"kind": "list", "label": "字" * 60, "value": "字" * 40, "unit": "字" * 16, "caption": "字" * 160,
                "items": [{"name": "字" * 48, "value": "字" * 24}] * 5, "object": {"modern": "bars", "classic": "books"}}
        big = wrap(title="字" * 80, subtitle="字" * 120, owner="字" * 48, outro="字" * 60, note="字" * 160, stats=[stat] * 12)
        self.assertEqual(self.put(A, 0, wrap=big)[0], 200)

    def test_refuses_bad_requests(self):
        path = f"/api/wraps/{A}"
        self.assertEqual(self.ask("PUT", path, raw=b"{nope")[0], 400)
        self.assertEqual(self.ask("PUT", path, raw=b"[" * 60_000)[0], 400)
        self.assertEqual(self.ask("PUT", path, raw=b" ", headers={"Content-Length": str(serve.MAX_BODY + 1)})[0], 413)
        self.assertEqual(self.ask("PUT", path, {}, {"Content-Type": "text/plain"})[0], 415)
        for bad in ("/api/wraps/..%2f..%2fetc", "/api/wraps/../../x", "/api/wraps/SHOUTING", "/api/wraps/a", "/api/other"):
            self.assertEqual(self.ask("PUT", bad, {})[0], 404, bad)
        self.assertEqual(self.ask("PUT", "/index.html", {})[0], 405)
        self.assertEqual(self.ask("GET", path)[0], 405)

    def test_other_websites_cannot_write(self):
        body = {"rev": 0, "save": "save000000", "wrap": wrap()}
        here = f"http://127.0.0.1:{self.port}"
        refused = [{"X-Wrap-Anything": None}, {"Origin": "https://evil.example"}, {"Origin": "null"}, {"Sec-Fetch-Site": "cross-site"},
                   {"Origin": "http://127.0.0.1:1"}, {"Origin": here, "Sec-Fetch-Site": "same-site"}, {"Host": "evil.example"}]
        for headers in refused:
            self.assertEqual(self.ask("PUT", f"/api/wraps/{A}", body, headers)[0], 403, headers)
        self.assertEqual(self.list(), [])
        preflight = self.ask("OPTIONS", f"/api/wraps/{A}", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "PUT"})
        self.assertGreaterEqual(preflight[0], 400)
        self.assertIsNone(preflight[2]["Access-Control-Allow-Origin"])
        self.assertEqual(self.ask("GET", "/api/wraps", headers={"Host": "evil.example"})[0], 403)
        self.assertEqual(self.ask("PUT", f"/api/wraps/{A}", body, {"Origin": here, "Sec-Fetch-Site": "same-origin"})[0], 200)
        tailnet = {"Host": "box.tail1234.ts.net:8447", "Origin": "https://box.tail1234.ts.net:8447", "Sec-Fetch-Site": "same-origin"}
        self.assertEqual(self.ask("PUT", f"/api/wraps/{B}", body, tailnet)[0], 200)

    def test_a_failed_write_keeps_the_old_version(self):
        self.put(A, 0)
        with mock.patch.object(os, "replace", side_effect=OSError(28, "No space left")), mock.patch("sys.stderr"):
            self.assertEqual(self.put(A, 1, wrap=wrap(title="New"))[0], 500)
        self.assertEqual(self.list()[0]["wrap"]["title"], "Our year")
        self.assertEqual([p.name for p in self.data.iterdir()], [A + ".json"])

    def test_a_damaged_file_hides_only_itself(self):
        self.put(A, 0)
        self.put(B, 0)
        (self.data / f"{A}.json").write_text('{"rev": 1, "wr')
        with mock.patch("sys.stderr"):
            self.assertEqual([d["id"] for d in self.list()], [B])
            self.assertEqual(self.put(A, 0)[0], 200)
        self.assertTrue((self.data / f"{A}.damaged").exists())
        self.assertEqual(len(self.list()), 2)

    def test_a_full_library_says_so_and_still_takes_edits(self):
        self.put(A, 0)
        with mock.patch.object(serve, "MAX_WRAPS", 1):
            self.assertEqual(self.put(B, 0)[0], 507)
            self.assertEqual(self.put(A, 1)[0], 200)

    def test_without_a_data_folder_there_is_no_library(self):
        self.start(None)
        self.assertEqual(self.ask("GET", "/api/wraps")[0], 404)
        self.assertEqual(self.put(A, 0)[0], 404)
        self.assertEqual(self.ask("GET", "/index.html")[:2], (200, b"<p>app</p>"))


if __name__ == "__main__":
    unittest.main()
