"""
Farm Passport — supply-chain transparency without a database or a blockchain.

A passport is a small JSON record (crop, farm, harvest date, AI grade, spray log with pre-harvest
intervals, and a chain of custody events) sealed with an HMAC-SHA256 signature. The whole record
travels inside the QR code / link itself, so it works on a printed sticker, survives with zero
server storage, and any edit — a changed date, a hidden pesticide spray — breaks the seal.

Each handover (farmer -> aggregator -> retailer) is appended and re-sealed, so the custody chain
grows link by link, like a ledger, but costs nothing to run.

  POST /api/passport {"action":"issue",  "data":{...}}               -> {"token","passport"}
  POST /api/passport {"action":"append", "token":"...","event":{...}} -> {"token","passport"}
  GET  /api/passport?t=<token>                                        -> {"valid","passport"}
"""
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
import base64, datetime as dt, hashlib, hmac, json, os, secrets, sys

_seed = (os.environ.get("PASSPORT_SECRET") or os.environ.get("GROQ_API_KEY")
         or os.environ.get("GEMINI_API_KEY") or "annachakra-dev")
SECRET = hashlib.sha256(("annachakra-passport|" + _seed).encode()).digest()

ROLES = ("farmer", "fpo", "aggregator", "transporter", "retailer", "processor", "food_bank", "consumer")
MAX_EVENTS = 12


def _b64(b):  return base64.urlsafe_b64encode(b).rstrip(b"=").decode()
def _unb64(s): return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def _s(v, n=60):
    return str(v or "").strip()[:n]


def seal(p):
    body = json.dumps(p, separators=(",", ":"), ensure_ascii=False).encode()
    sig = hmac.new(SECRET, body, hashlib.sha256).digest()[:16]
    return _b64(body) + "." + _b64(sig)


def unseal(token):
    """-> (passport, valid). Never raises on bad input."""
    try:
        body_s, sig_s = str(token).split(".", 1)
        body = _unb64(body_s)
        good = hmac.compare_digest(hmac.new(SECRET, body, hashlib.sha256).digest()[:16], _unb64(sig_s))
        return json.loads(body), good
    except Exception:
        return None, False


def _now():
    return dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).strftime("%Y-%m-%dT%H:%M")


def _date(v):
    try:
        return dt.date.fromisoformat(str(v)[:10]).isoformat()
    except ValueError:
        return None


def issue(d):
    harvest = _date(d.get("harvest")) or _now()[:10]
    practices, safe_after = [], None
    for p in (d.get("practices") or [])[:8]:
        if not isinstance(p, dict) or not _s(p.get("what")):
            continue
        day = _date(p.get("date")) or harvest
        try:
            phi = max(0, min(90, int(p.get("phi") or 0)))
        except (TypeError, ValueError):
            phi = 0
        practices.append({"d": day, "what": _s(p.get("what"), 70), "organic": bool(p.get("organic")), "phi": phi})
        clear = (dt.date.fromisoformat(day) + dt.timedelta(days=phi)).isoformat()
        safe_after = max(safe_after or clear, clear)
    by = _s(d.get("farmer"), 40) or "Farmer"
    pp = {
        "v": 1, "id": "AC-" + secrets.token_hex(3).upper(),
        "crop": _s(d.get("crop"), 40) or "Produce", "variety": _s(d.get("variety"), 40),
        "qty": _s(d.get("qty"), 20), "farmer": by, "place": _s(d.get("place"), 60),
        "harvest": harvest, "grade": _s(d.get("grade"), 1).upper() or None,
        "shelf": {"a": d.get("shelf_ambient"), "c": d.get("shelf_cool")} if d.get("shelf_ambient") is not None else None,
        "practices": practices, "safe_after": safe_after,
        "phi_ok": (safe_after is None) or safe_after <= harvest,
        "events": [{"t": _now(), "e": "harvested", "by": by, "role": "farmer", "at": _s(d.get("place"), 60)}],
    }
    if pp["grade"]:
        pp["events"].append({"t": _now(), "e": "graded", "by": "AnnaChakra AI", "role": "ai",
                             "note": f"Grade {pp['grade']}"})
    return pp


def append(token, ev):
    pp, ok = unseal(token)
    if not pp or not ok:
        return None, "This passport's seal is broken — it cannot be extended."
    if len(pp.get("events", [])) >= MAX_EVENTS:
        return None, "This passport's chain is full."
    role = _s(ev.get("role"), 20).lower()
    pp["events"].append({"t": _now(), "e": "received", "by": _s(ev.get("by"), 40) or "Buyer",
                         "role": role if role in ROLES else "aggregator",
                         "at": _s(ev.get("at"), 60), "note": _s(ev.get("note"), 80)})
    return pp, None


class handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        t = parse_qs(urlparse(self.path).query).get("t", [""])[0]
        if not t:
            return self.send_response(204) or self.end_headers()
        pp, ok = unseal(t)
        if not pp:
            return self._send(400, {"valid": False, "error": "Not a Farm Passport."})
        self._send(200, {"valid": ok, "passport": pp})

    def do_POST(self):
        try:
            n = int(self.headers.get("content-length", 0))
            d = json.loads(self.rfile.read(n) or b"{}")
            if d.get("action") == "append":
                pp, err = append(d.get("token", ""), d.get("event") or {})
                if err:
                    return self._send(400, {"error": err})
            else:
                pp = issue(d.get("data") or {})
            self._send(200, {"token": seal(pp), "passport": pp})
        except Exception as e:
            print(f"[passport] {type(e).__name__}: {e}", file=sys.stderr)
            self._send(500, {"error": "Could not create the passport."})

    def log_message(self, *_):
        pass
