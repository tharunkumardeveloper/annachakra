"""
GET /api/reports?lat=..&lon=..&crop=tomato  ->  disease sightings within 25 km over 14 days
(see _lib/near.py). {"enabled": false} when shared storage is not set up.
"""
from http.server import BaseHTTPRequestHandler
import json, os, re, sys
from urllib.parse import urlparse, parse_qs

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lib import limit, near   # noqa: E402


class handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "public, max-age=300")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        try:
            if not limit.allow(self, "reports", 30):
                return self._send(429, {"error": limit.MESSAGE})
            q = parse_qs(urlparse(self.path).query)
            g = lambda k: (q.get(k, [""])[0] or "")[:40]
            num = lambda k: float(g(k)) if re.fullmatch(r"-?\d+(\.\d+)?", g(k)) else None
            lat, lon = num("lat"), num("lon")
            if lat is None or lon is None or not (-90 <= lat <= 90 and -180 <= lon <= 180):
                return self._send(400, {"error": "lat and lon are required"})
            self._send(200, near.nearby(lat, lon, g("crop")))
        except Exception as e:
            print(f"[reports] {type(e).__name__}: {e}", file=sys.stderr)
            self._send(500, {"enabled": False, "error": "Could not load reports."})

    def log_message(self, *_):
        pass
