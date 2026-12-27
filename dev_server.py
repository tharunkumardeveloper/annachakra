"""
Local server — the website (prebuilt in public/) + the exact same API handlers
Vercel runs, without the Vercel CLI or Node.

    python dev_server.py            # everything on http://localhost:3001
    cd frontend && npm run dev      # only when editing the UI: http://localhost:5173 (proxies /api -> 3001)

Keys are read from .env in the repo root (copy .env.example).
"""
import os, sys, types, importlib, mimetypes
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
PORT = int(os.environ.get("PORT", 3001))
SITE = ROOT / "public"          # Vite build output (committed)
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("application/manifest+json", ".webmanifest")

# Load .env BEFORE importing the handlers — they read keys at import time.
env = ROOT / ".env"
if env.exists():
    for line in env.read_text(encoding="utf-8").splitlines():
        line = line.split(" #", 1)[0].strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip())

sys.path.insert(0, str(ROOT / "api"))
HANDLERS = {name: importlib.import_module(name).handler
            for name in ("scan", "chat", "tts", "stt", "weather", "passport", "quota", "prices", "reports", "push", "backup", "predict")}


class Router(BaseHTTPRequestHandler):
    def _static(self, path):
        """Serve a file from public/; unknown paths get index.html (single-page app)."""
        f = (SITE / path.lstrip("/")).resolve()
        if not str(f).startswith(str(SITE.resolve())) or not f.is_file():
            f = SITE / "index.html"
        if not f.is_file():
            return self.send_error(404, "Website not built - run: cd frontend && npm run build")
        data = f.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(f.name)[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    def _dispatch(self, method):
        path  = urlparse(self.path).path
        parts = path.strip("/").split("/")
        if parts[0] != "api":
            return self._static(path) if method == "do_GET" else self.send_error(405)
        cls = HANDLERS.get(parts[1]) if len(parts) == 2 else None
        fn = getattr(cls, method, None) if cls else None
        if not fn:
            return self.send_error(404)
        self._send = types.MethodType(cls._send, self)
        fn(self)

    def do_GET(self):  self._dispatch("do_GET")
    def do_POST(self): self._dispatch("do_POST")

    def log_message(self, fmt, *args):
        print(f"  {self.command} {self.path} -> {args[1] if len(args) > 1 else ''}")


if __name__ == "__main__":
    keys = [k for k in ("GROQ_API_KEY", "GEMINI_API_KEY", "SARVAM_API_KEY") if os.environ.get(k)]
    print(f"AnnaChakra running on http://localhost:{PORT}")
    print(f"  keys loaded: {', '.join(keys) or 'none - offline ONNX model only, no voice'}")
    print("  press Ctrl+C to stop")
    try:
        ThreadingHTTPServer(("127.0.0.1", PORT), Router).serve_forever()
    except KeyboardInterrupt:
        pass
