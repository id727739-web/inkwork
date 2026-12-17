"""Embedded local HTTP server for the Universal Board Assist website dashboard."""
import functools
import json
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
from typing import Any, Callable, Dict, Optional

from paths import PRACTICE_FILES, practice_path, site_path


class _QuietHandler(SimpleHTTPRequestHandler):
    """Static-file handler with no-cache headers, Freefall POST bridge, and silent logging."""

    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript; charset=utf-8",
        ".mjs": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".webmanifest": "application/manifest+json; charset=utf-8",
        ".svg": "image/svg+xml",
        ".wasm": "application/wasm",
        ".woff2": "font/woff2",
        ".apk": "application/vnd.android.package-archive",
        ".ico": "image/x-icon",
        ".png": "image/png",
    }

    def __init__(self, *args, freefall_handler: Optional[Callable[[Dict[str, Any]], dict]] = None, **kwargs):
        self._freefall_handler = freefall_handler
        super().__init__(*args, **kwargs)

    def send_head(self):
        path = unquote(urlsplit(self.path).path)
        if path.startswith("/practice/"):
            name = path.removeprefix("/practice/") or "index.html"
            if name in PRACTICE_FILES:
                self.path = "/" + name
                self.directory = str(practice_path())
            elif name.startswith("assist/") and not any(part.startswith(".") for part in name.split("/")):
                self.path = "/" + name.removeprefix("assist/")
            else:
                self.send_error(404, "Not found")
                return None
        return super().send_head()

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def do_POST(self) -> None:  # noqa: N802
        if self.path.split("?")[0] != "/api/freefall":
            self.send_error(404, "Not found")
            return
        port = self.server.server_address[1]
        host = self.headers.get("Host", "")
        if host not in (f"127.0.0.1:{port}", f"localhost:{port}") or self.headers.get("Origin") != f"http://{host}":
            self.send_error(403, "Freefall requires its local dashboard")
            return
        if self.headers.get_content_type() != "application/json":
            self.send_error(415, "JSON required")
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 65536:
                raise ValueError("Invalid body length")
            payload = json.loads(self.rfile.read(length))
            if not isinstance(payload, dict):
                raise ValueError("JSON object required")
        except (ValueError, UnicodeDecodeError):
            self.send_error(400, "Invalid command")
            return
        if self._freefall_handler is None:
            resp = {"ok": False, "message": "Freefall bridge not attached"}
            status = 503
        else:
            try:
                resp = self._freefall_handler(payload)
                status = 200
            except Exception as exc:
                resp = {"ok": False, "message": str(exc)}
                status = 500
        body = json.dumps(resp, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        return


class DashboardServer:
    """Threaded local static server bound to an ephemeral loopback port."""

    def __init__(
        self,
        root: Optional[Path] = None,
        host: str = "127.0.0.1",
        port: int = 0,
        freefall_handler: Optional[Callable[[Dict[str, Any]], dict]] = None,
    ):
        self.root = Path(root) if root is not None else site_path()
        if freefall_handler is not None and host not in ("127.0.0.1", "localhost"):
            raise ValueError("The desktop Freefall dashboard must bind to loopback")
        self.host = host
        self._requested_port = int(port)
        self._freefall_handler = freefall_handler
        self._httpd: Optional[ThreadingHTTPServer] = None
        self._thread: Optional[threading.Thread] = None
        self._started = threading.Event()

    @property
    def running(self) -> bool:
        return self._thread is not None and self._thread.is_alive()

    @property
    def port(self) -> int:
        if self._httpd is None:
            return 0
        return int(self._httpd.server_address[1])

    @property
    def url(self) -> str:
        return f"http://{self.host}:{self.port}/index.html"

    @property
    def origin(self) -> str:
        return f"http://{self.host}:{self.port}"

    @property
    def practice_url(self) -> str:
        return self.origin + "/practice/#freefall"

    def start(self) -> "DashboardServer":
        if self.running:
            return self
        if not self.root.is_dir():
            raise FileNotFoundError(f"Site directory not found: {self.root}")
        handler = functools.partial(
            _QuietHandler, directory=str(self.root), freefall_handler=self._freefall_handler
        )
        httpd = ThreadingHTTPServer((self.host, self._requested_port), handler)
        httpd.daemon_threads = True
        self._httpd = httpd
        self._thread = threading.Thread(target=httpd.serve_forever, name="dashboard-server", daemon=True)
        self._thread.start()
        self._started.wait(0.05)
        return self

    def stop(self) -> None:
        httpd, thread = self._httpd, self._thread
        self._httpd = None
        self._thread = None
        if httpd is not None:
            try:
                httpd.shutdown()
            except Exception:
                pass
            try:
                httpd.server_close()
            except Exception:
                pass
        if thread is not None and thread.is_alive():
            thread.join(timeout=2.0)

    def __enter__(self) -> "DashboardServer":
        return self.start()

    def __exit__(self, exc_type, exc, tb) -> None:
        self.stop()
