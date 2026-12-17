"""Embedded local HTTP server for the Universal Board Assist website dashboard."""
import functools
import json
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable, Dict, Optional

from paths import site_path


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
        ".apk": "application/vnd.android.package-archive",
        ".ico": "image/x-icon",
        ".png": "image/png",
    }

    def __init__(self, *args, freefall_handler: Optional[Callable[[Dict[str, Any]], dict]] = None, **kwargs):
        self._freefall_handler = freefall_handler
        super().__init__(*args, **kwargs)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(204)
        self.end_headers()

    def do_POST(self) -> None:  # noqa: N802
        if self.path.split("?")[0] != "/api/freefall":
            self.send_error(404, "Not found")
            return
        try:
            length = min(65536, max(0, int(self.headers.get("Content-Length", "0"))))
            raw = self.rfile.read(length) if length else b"{}"
            payload = json.loads(raw.decode("utf-8") or "{}")
        except Exception:
            payload = {}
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
