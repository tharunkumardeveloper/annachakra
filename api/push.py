"""
Phone alerts while the app is closed (Web Push), once a day at 7 am India time.

  GET  /api/push                          -> {"enabled", "publicKey"}
  POST /api/push {"action":"subscribe", "sub":{...}, "farm":{...}, "lat", "lon", "texts":{...}}
  POST /api/push {"action":"unsubscribe", "endpoint"}
  POST /api/push {"action":"msg", "endpoint"}   -> today's message (the service worker asks for it)
  GET  /api/push?cron=1   (Vercel Cron, Authorization: Bearer CRON_SECRET) -> sends today's alerts

The push itself carries no data, so it needs no payload encryption: only a VAPID signature (ES256,
pure Python in _lib/seal.py). When it arrives, the service worker fetches the message text, which the
cron wrote in the farmer's own language from templates the phone sent when it subscribed.
Stored per phone: the push address, crop, sowing date, farming type, a ~10 km grid cell and those
templates. Nothing else; the entry expires after 90 days without a renewal.
"""
from http.server import BaseHTTPRequestHandler
import hashlib, hmac, json, os, re, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse, parse_qs

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lib import limit, store, near, seal   # noqa: E402
import weather   # noqa: E402

_VAPID = os.environ.get("VAPID_PRIVATE_KEY", "").strip()
CRON_SECRET = os.environ.get("CRON_SECRET", "").strip()
SITE = "https://annachakra-seven.vercel.app"
KEEP = 90 * 86400
try:
    _D = int.from_bytes(seal.unb64(_VAPID), "big") if _VAPID else 0
    PUBLIC = seal.b64(seal.p256_public(_D)) if _D else ""
except Exception:
    _D, PUBLIC = 0, ""
READY = bool(store.READY and _D)

ALERT_CROPS = {"late_blight": {"tomato", "potato"}, "blast": {"rice"}, "powdery_mildew": {"grape", "cucurbit", "chilli", "mango"},
               "sucking_pest": {"cotton", "chilli", "tomato", "okra"}}


def _id(endpoint):
    return hashlib.sha256(str(endpoint).encode()).hexdigest()[:24]


def _vapid_header(endpoint):
    u = urlparse(endpoint)
    head = seal.b64(json.dumps({"typ": "JWT", "alg": "ES256"}, separators=(",", ":")).encode())
    body = seal.b64(json.dumps({"aud": f"{u.scheme}://{u.netloc}", "exp": int(time.time()) + 12 * 3600, "sub": SITE},
                               separators=(",", ":")).encode())
    sig = seal.b64(seal.p256_sign(_D, f"{head}.{body}".encode()))
    return f"vapid t={head}.{body}.{sig}, k={PUBLIC}"


def send(endpoint):
    """An empty push: wakes the service worker. Returns the HTTP status (201 = queued, 404/410 = gone)."""
    req = urllib.request.Request(endpoint, b"", method="POST", headers={
        "TTL": "43200", "Urgency": "normal", "Content-Length": "0", "Authorization": _vapid_header(endpoint)})
    try:
        with urllib.request.urlopen(req, timeout=8) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code
    except Exception:
        return 0


def _fill(tpl, **kw):
    return re.sub(r"\{(\w+)\}", lambda m: str(kw.get(m.group(1), m.group(0))), str(tpl or ""))


def message(sub, wx, nb):
    """The one most useful line for this farm today, in the farmer's language, or None."""
    t, farm = sub.get("texts") or {}, sub.get("farm") or {}
    if str(farm.get("sown") or "") > time.strftime("%Y-%m-%d", time.gmtime(time.time() + 19800)):
        return None                                        # planned, not sown yet: nothing in the field to warn about
    crop, name = str(farm.get("crop") or ""), (t.get("crop") or farm.get("crop") or "")
    al = t.get("al") or {}
    if wx:
        for a in wx.get("alerts") or []:
            if crop in ALERT_CROPS.get(a["id"], ()) and a["level"] in ("high", "medium"):
                what = al.get(a["id"]) or a["id"].replace("_", " ")
                return {"title": _fill(t.get("nt_risk_t"), what=what, crop=name),
                        "body": _fill(t.get("nt_risk_b"), level=(t.get("lvl") or {}).get(a["level"], a["level"]))}
    if nb and nb.get("enabled"):
        week = time.strftime("%Y-%m-%d", time.gmtime(time.time() - 6 * 86400))
        for g in nb.get("issues") or []:
            if g["crop"] == crop and g["last"] >= week:
                return {"title": _fill(t.get("nt_near_t"), what=(t.get("dz") or {}).get(g["issue"]) or g["name"], crop=name),
                        "body": _fill(t.get("nt_near_b"), n=g["n"], km=nb.get("km", 25))}
    if wx and not wx["spray"]["ok_now"] and wx["spray"].get("reason_id") == "rain":
        return {"title": t.get("nt_rain") or "Rain is coming", "body": t.get("nt_rain_d") or ""}
    return None


def run_cron(max_subs=400):
    ids = list(store.cmd("SMEMBERS", "push:all") or [])[:max_subs]
    raws = store.pipe([["GET", f"push:{i}"] for i in ids])
    subs = []
    for i, raw in zip(ids, raws):
        if raw:
            try:
                subs.append((i, json.loads(raw)))
            except Exception:
                pass
        else:
            store.cmd("SREM", "push:all", i)               # expired
    cells = {(s["cell"][0], s["cell"][1]) for _, s in subs}

    def look(c):
        lat, lon = c[0] / 10, c[1] / 10
        try:
            wx = weather.forecast(lat, lon)
        except Exception:
            wx = None
        return c, wx, near.nearby(lat, lon)
    with ThreadPoolExecutor(max_workers=8) as ex:
        area = {c: (wx, nb) for c, wx, nb in ex.map(look, cells)}

    sent = gone = 0
    def deliver(item):
        i, s = item
        msg = message(s, *area.get((s["cell"][0], s["cell"][1]), (None, None)))
        if not msg or not msg.get("title"):
            return 0, 0
        store.cmd("SET", f"pushmsg:{i}", json.dumps(msg, ensure_ascii=False), "EX", 86400)
        code = send(s["sub"]["endpoint"])
        if code in (404, 410):
            store.pipe([["DEL", f"push:{i}"], ["SREM", "push:all", i]])
            return 0, 1
        return (1 if 200 <= code < 300 else 0), 0
    with ThreadPoolExecutor(max_workers=8) as ex:
        for a, b in ex.map(deliver, subs):
            sent += a; gone += b
    return {"subs": len(subs), "cells": len(cells), "sent": sent, "removed": gone}


class handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        try:
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        try:
            q = parse_qs(urlparse(self.path).query)
            if q.get("cron"):
                auth = self.headers.get("authorization", "")
                if not CRON_SECRET or not hmac.compare_digest(auth, f"Bearer {CRON_SECRET}"):
                    return self._send(401, {"error": "unauthorised"})
                if not READY:
                    return self._send(200, {"enabled": False})
                return self._send(200, run_cron())
            self._send(200, {"enabled": READY, "publicKey": PUBLIC if READY else ""})
        except Exception as e:
            print(f"[push] GET {type(e).__name__}: {e}", file=sys.stderr)
            self._send(500, {"error": "push failed"})

    def do_POST(self):
        try:
            if not limit.allow(self, "push", 20):
                return self._send(429, {"error": limit.MESSAGE})
            n = int(self.headers.get("content-length", 0))
            if not 0 < n <= 20000:
                return self._send(413, {"error": "too large"})
            d = json.loads(self.rfile.read(n))
            act = d.get("action")
            if not READY:
                return self._send(200, {"enabled": False})
            if act == "msg":
                raw = store.cmd("GET", f"pushmsg:{_id(d.get('endpoint'))}")
                return self._send(200, json.loads(raw) if raw else {})
            if act == "unsubscribe":
                i = _id(d.get("endpoint"))
                store.pipe([["DEL", f"push:{i}"], ["SREM", "push:all", i]])
                return self._send(200, {"ok": True})
            if act == "subscribe":
                sub = d.get("sub") if isinstance(d.get("sub"), dict) else {}
                ep = str(sub.get("endpoint") or "")
                if not ep.startswith("https://") or len(ep) > 600:
                    return self._send(400, {"error": "bad subscription"})
                lat, lon = float(d["lat"]), float(d["lon"])
                farm = d.get("farm") if isinstance(d.get("farm"), dict) else {}
                texts = d.get("texts") if isinstance(d.get("texts"), dict) else {}
                rec = {"sub": {"endpoint": ep}, "cell": [round(lat * 10), round(lon * 10)],
                       "farm": {k: str(farm.get(k) or "")[:20] for k in ("crop", "sown", "type")},
                       "texts": texts if len(json.dumps(texts, ensure_ascii=False)) < 6000 else {},
                       "at": int(time.time())}
                i = _id(ep)
                store.pipe([["SET", f"push:{i}", json.dumps(rec, ensure_ascii=False), "EX", KEEP], ["SADD", "push:all", i]])
                return self._send(200, {"ok": True})
            self._send(400, {"error": "unknown action"})
        except (KeyError, TypeError, ValueError):
            self._send(400, {"error": "bad request"})
        except Exception as e:
            print(f"[push] POST {type(e).__name__}: {e}", file=sys.stderr)
            self._send(500, {"error": "push failed"})

    def log_message(self, *_):
        pass
