"""
POST /api/backup  {"action": "save", "data": {...}}  ->  {"code": "K7QM-4TZP"}
POST /api/backup  {"action": "load", "code": "K7QM-4TZP"}  ->  {"data": {...}}

A farmer's plots, spray log and settings, kept for 180 days under a short code they can write down, so a
lost or new phone gets everything back without an account. The code is the only key: no name, number or
login is stored. Off ({"enabled": false}) when shared storage is not set up; the backup file still works.
"""
from http.server import BaseHTTPRequestHandler
import json, os, re, secrets, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lib import limit, store   # noqa: E402

ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"        # no 0/O or 1/I/L to misread
KEEP = 180 * 86400
MAX = 200_000                                    # bytes: plots and logs, never photos


def _code():
    raw = "".join(secrets.choice(ALPHA) for _ in range(8))
    return raw[:4] + "-" + raw[4:]


def _norm(code):
    c = re.sub(r"[^A-Z0-9]", "", str(code).upper())
    return c[:4] + "-" + c[4:] if len(c) == 8 and all(ch in ALPHA for ch in c) else ""


class handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self._send(200, {"enabled": store.READY})

    def do_POST(self):
        try:
            if not limit.allow(self, "backup", 10):
                return self._send(429, {"error": limit.MESSAGE})
            if not store.READY:
                return self._send(200, {"enabled": False})
            n = int(self.headers.get("content-length", 0))
            if n > MAX:
                return self._send(413, {"error": "Backup too large."})
            d = json.loads(self.rfile.read(n) or b"{}")
            if d.get("action") == "save" and isinstance(d.get("data"), dict):
                for _ in range(3):
                    code = _code()
                    if store.cmd("SET", f"backup:{code}", json.dumps(d["data"], ensure_ascii=False), "NX", "EX", KEEP) == "OK":
                        return self._send(200, {"code": code, "days": KEEP // 86400})
                return self._send(503, {"error": "Could not save. Try again."})
            if d.get("action") == "load":
                code = _norm(d.get("code", ""))
                raw = store.cmd("GET", f"backup:{code}") if code else None
                if not raw:
                    return self._send(404, {"error": "No backup with that code."})
                return self._send(200, {"data": json.loads(raw)})
            self._send(400, {"error": "Unknown action."})
        except Exception as e:
            print(f"[backup] {type(e).__name__}: {e}", file=sys.stderr)
            self._send(500, {"error": "Backup failed. Try again."})

    def log_message(self, *_):
        pass
