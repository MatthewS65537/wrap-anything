"""Serves the built app (dist/) and keeps the shared wrap library. Standard library only.

Binds to loopback; Tailscale Serve terminates TLS and exposes it to the tailnet.
Hashed assets are cached for a year, index.html is always revalidated.

The library is one JSON file per wrap in the data folder (--data, or systemd's StateDirectory). Without a
data folder there is no API, and the app keeps wraps in the browser alone.

    GET  /api/wraps        every wrap, plus a marker for each deleted one
    PUT  /api/wraps/<id>   {"rev": N, "save": "...", "wrap": {...}} creates or updates a wrap
                           {"rev": N, "save": "...", "deleted": true} deletes it

`rev` is the revision the change was made to (0 for a new wrap). If the wrap has moved on since, nothing is
written and the answer is 409 with the current version, so no device can overwrite an edit it hasn't seen.
"""
import argparse
import functools
import hashlib
import json
import os
import re
import sys
import tempfile
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

MAX_BODY = 64 * 1024
MAX_WRAPS = 1000
MAX_FILES = 5000
KEEP_SAVES = 20
KEEP_DELETED = 30 * 24 * 3600 * 1000
ID = re.compile(r"[a-z0-9]{8,32}")
LOCAL_HOSTS = ("localhost", "127.0.0.1", "::1", ".ts.net")

TEXT = {"title": 80, "subtitle": 120, "owner": 48, "period": 24, "outro": 60, "note": 160}
STAT_TEXT = {"label": 60, "value": 40, "unit": 16, "caption": 160}
ITEM_TEXT = {"name": 48, "value": 24}
CHOICES = {"style": ("modern", "classic"), "format": ("story", "square", "wide")}


class Refused(Exception):
    def __init__(self, status, message, **extra):
        super().__init__(message)
        self.status, self.body = status, {"error": message, **extra}


def now_ms():
    return int(time.time() * 1000)


def check_text(obj, limits, where):
    for key, limit in limits.items():
        value = obj.get(key, "")
        if not isinstance(value, str) or len(value) > limit:
            raise Refused(400, f"{where}{key} must be text of at most {limit} characters")


def check_keys(obj, allowed, where):
    if not isinstance(obj, dict):
        raise Refused(400, f"{where} must be an object")
    extra = set(obj) - set(allowed)
    if extra:
        raise Refused(400, f"{where} has unknown fields: {', '.join(sorted(extra))[:80]}")


def check_wrap(wrap):
    check_keys(wrap, [*TEXT, *CHOICES, "theme", "custom", "pace", "stats"], "wrap")
    check_text(wrap, {**TEXT, "theme": 32}, "")
    for key, allowed in CHOICES.items():
        if wrap.get(key) not in allowed:
            raise Refused(400, f"{key} must be one of {', '.join(allowed)}")
    pace = wrap.get("pace")
    if isinstance(pace, bool) or not isinstance(pace, (int, float)) or not 3 <= pace <= 8:
        raise Refused(400, "pace must be a number from 3 to 8")
    check_keys(wrap.get("custom"), ["accent", "second", "background"], "custom")
    check_text(wrap["custom"], {"accent": 9, "second": 9, "background": 9}, "custom ")
    stats = wrap.get("stats")
    if not isinstance(stats, list) or not 1 <= len(stats) <= 12:
        raise Refused(400, "stats must be a list of 1 to 12")
    for stat in stats:
        check_keys(stat, [*STAT_TEXT, "kind", "items", "object"], "stat")
        check_text(stat, STAT_TEXT, "stat ")
        if stat.get("kind") not in ("number", "percent", "list", "word"):
            raise Refused(400, "stat kind is not one the app knows")
        items = stat.get("items", [])
        if not isinstance(items, list) or len(items) > 5:
            raise Refused(400, "stat items must be a list of at most 5")
        for item in items:
            check_keys(item, ITEM_TEXT, "item")
            check_text(item, ITEM_TEXT, "item ")
        picks = stat.get("object", "")
        if isinstance(picks, str):
            picks = {"modern": picks}
        check_keys(picks, CHOICES["style"], "object")
        check_text(picks, {"modern": 32, "classic": 32}, "object ")


class Library:
    """One file per wrap. Files are read afresh each time, so a restored backup is picked up without a restart."""

    def __init__(self, folder):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.lock = threading.Lock()
        for old in self.folder.glob(".*.tmp"):
            old.unlink(missing_ok=True)

    def _path(self, wrap_id):
        return self.folder / f"{wrap_id}.json"

    def _read(self, path):
        try:
            doc = json.loads(path.read_bytes())
            if isinstance(doc, dict) and isinstance(doc.get("rev"), int) and (doc.get("deleted") or isinstance(doc.get("wrap"), dict)):
                return {**doc, "id": path.stem}
        except FileNotFoundError:
            return None
        except (OSError, ValueError) as e:
            print(f"wrap-anything: cannot read {path.name}: {e}", file=sys.stderr, flush=True)
            return None
        print(f"wrap-anything: {path.name} is not a saved wrap", file=sys.stderr, flush=True)
        return None

    def _write(self, path, doc):
        """Readers and crashes see the old file or the new one, never part of one."""
        fd, tmp = tempfile.mkstemp(prefix=".", suffix=".tmp", dir=self.folder)
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(json.dumps(doc, separators=(",", ":")).encode())
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, path)
        except BaseException:
            Path(tmp).unlink(missing_ok=True)
            raise
        folder = os.open(self.folder, os.O_RDONLY)
        try:
            os.fsync(folder)
        finally:
            os.close(folder)

    def _files(self):
        return sorted(p for p in self.folder.glob("*.json") if ID.fullmatch(p.stem))

    def tag(self):
        """Changes whenever any wrap does, without opening the files."""
        h = hashlib.sha256()
        for p in self._files():
            try:
                s = p.stat()
            except FileNotFoundError:
                continue
            h.update(f"{p.name} {s.st_mtime_ns} {s.st_size} {s.st_ino}\n".encode())
        return '"' + h.hexdigest()[:32] + '"'

    def all(self):
        docs = filter(None, map(self._read, self._files()))
        return [{k: d[k] for k in ("id", "rev", "saves", "deleted") if k in d} if d.get("deleted") else d for d in docs]

    def put(self, wrap_id, body):
        check_keys(body, ["rev", "save", "deleted", "wrap", "name", "created", "edited"], "request")
        rev, save, deleting = body.get("rev"), body.get("save"), body.get("deleted") is True
        if isinstance(rev, bool) or not isinstance(rev, int) or rev < 0:
            raise Refused(400, "rev must be a whole number")
        if not isinstance(save, str) or not ID.fullmatch(save):
            raise Refused(400, "save must be an id")
        check_text(body, {"name": 80}, "")
        now = now_ms()
        times = {}
        for key in ("created", "edited"):
            value = body.get(key, now)
            if isinstance(value, bool) or not isinstance(value, int) or value < 0:
                raise Refused(400, f"{key} must be a time in milliseconds")
            times[key] = min(value, now)
        if not deleting:
            check_wrap(body.get("wrap"))

        path = self._path(wrap_id)
        with self.lock:
            old = self._read(path)
            if rev != (old["rev"] if old else 0):
                raise Refused(409, "This wrap has changed since", current=old)
            if old is None:
                if deleting:
                    raise Refused(404, "No such wrap")
                if path.exists():
                    os.replace(path, path.with_suffix(".damaged"))
            if not deleting and (old is None or old.get("deleted")):
                self._make_room()
            doc = {**(old or {"id": wrap_id}), "rev": rev + 1, "saves": [*(old or {}).get("saves", []), save][-KEEP_SAVES:]}
            if deleting:
                doc["deleted"] = now
            else:
                doc.pop("deleted", None)
                doc.update(name=body.get("name", ""), wrap=body["wrap"], **times)
            self._write(path, doc)
        return {"id": wrap_id, "rev": doc["rev"]}

    def _make_room(self):
        files = self._files()
        live = 0
        for p in files:
            doc = self._read(p)
            if doc and not doc.get("deleted"):
                live += 1
            elif doc and "wrap" in doc and doc["deleted"] < now_ms() - KEEP_DELETED:
                self._write(p, {k: v for k, v in doc.items() if k != "wrap"})
        if live >= MAX_WRAPS or len(files) >= MAX_FILES:
            raise Refused(507, f"The library is full ({live} wraps). Delete some to make room")


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
                      ".woff2": "font/woff2", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json"}
    timeout = 30

    def __init__(self, *args, library=None, hosts=LOCAL_HOSTS, **kwargs):
        self.library, self.hosts = library, hosts
        super().__init__(*args, **kwargs)

    # ---------- the library API ----------

    def _host_allowed(self):
        """A name an attacker controls could be pointed at this machine, so only names we expect may use the API."""
        try:
            host = urlsplit("//" + self.headers.get("Host", "")).hostname or ""
        except ValueError:
            return False
        return any(host == h or (h.startswith(".") and host.endswith(h)) for h in self.hosts)

    def _own_page(self):
        """Whether a write comes from this app's own page. Other sites can't send the custom header without a
        preflight, which is never granted; the browser's own origin headers are checked as well."""
        origin = self.headers.get("Origin")
        return (self.headers.get("X-Wrap-Anything") == "1"
                and self.headers.get("Sec-Fetch-Site", "same-origin") == "same-origin"
                and (origin is None or urlsplit(origin).netloc.lower() == self.headers.get("Host", "").lower()))

    def _api(self, method):
        try:
            if self.library is None:
                raise Refused(404, "This server keeps no library")
            if not self._host_allowed():
                raise Refused(403, "This address may not use the library")
            path = urlsplit(self.path).path
            if path == "/api/wraps":
                if method != "GET":
                    raise Refused(405, "Method not allowed")
                tag = self.library.tag()
                if self.headers.get("If-None-Match") == tag:
                    return self._json(304, None, tag)
                return self._json(200, {"wraps": self.library.all()}, tag)
            wrap_id = path.removeprefix("/api/wraps/")
            if wrap_id == path or not ID.fullmatch(wrap_id):
                raise Refused(404, "Not found")
            if method != "PUT":
                raise Refused(405, "Method not allowed")
            if not self._own_page():
                raise Refused(403, "Only the app itself may change wraps")
            return self._json(200, self.library.put(wrap_id, self._body()))
        except Refused as e:
            return self._json(e.status, e.body)
        except OSError as e:
            print(f"wrap-anything: {method} {self.path[:80]} failed: {e}", file=sys.stderr, flush=True)
            return self._json(500, {"error": "The server could not write to its library"})

    def _body(self):
        if self.headers.get_content_type() != "application/json":
            raise Refused(415, "Send JSON")
        length = self.headers.get("Content-Length", "")
        if not (length.isascii() and length.isdigit()):
            raise Refused(411, "Length required")
        if int(length) > MAX_BODY:
            raise Refused(413, "This wrap is too large to save")
        try:
            return json.loads(self.rfile.read(int(length)))
        except (ValueError, RecursionError):
            raise Refused(400, "That is not valid JSON") from None

    def _json(self, status, body, tag=None):
        data = b"" if body is None else json.dumps(body, separators=(",", ":")).encode()
        self.send_response(status)
        if body is not None:
            self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        if tag:
            self.send_header("ETag", tag)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def _is_api(self):
        return self.path.split("?", 1)[0].startswith("/api/")

    def do_GET(self):
        return self._api("GET") if self._is_api() else super().do_GET()

    def do_PUT(self):
        return self._api("PUT") if self._is_api() else self.send_error(405)

    # ---------- static files ----------

    def end_headers(self):
        path = self.path.split("?", 1)[0]
        if path.startswith("/assets/"):
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8097)
    ap.add_argument("--bind", default="127.0.0.1")
    ap.add_argument("--dir", default=str(Path(__file__).resolve().parent.parent / "dist"))
    ap.add_argument("--data", default=os.environ.get("STATE_DIRECTORY"),
                    help="folder for the shared library (default: systemd's StateDirectory; without either there is no library)")
    ap.add_argument("--allow-host", action="append", default=[],
                    help="another host name the app is opened at; a leading dot allows every name under it")
    a = ap.parse_args()
    library = Library(Path(a.data) / "wraps") if a.data else None
    handler = functools.partial(Handler, directory=a.dir, library=library, hosts=(*LOCAL_HOSTS, *a.allow_host))
    with ThreadingHTTPServer((a.bind, a.port), handler) as httpd:
        httpd.serve_forever()


if __name__ == "__main__":
    main()
