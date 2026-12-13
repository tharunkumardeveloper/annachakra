"""
Farm Passport — supply-chain transparency without a database or a blockchain.

A passport is a small JSON record (crop, farm, harvest date, AI grade, spray log with pre-harvest
intervals, and a chain of custody events) sealed with an HMAC-SHA256 signature. The whole record
travels inside the QR code / link itself, so it works on a printed sticker, survives with zero
server storage, and any edit — a changed date, a hidden pesticide spray — breaks the seal.

Each handover (farmer -> aggregator -> retailer) is appended and re-sealed, so the custody chain
grows link by link, like a ledger, but costs nothing to run.

Honesty rules (v2):
  * every claim carries its evidence: "self" (self-declared), "ai" (graded by our scanner, proven by
    a sealed receipt from /api/scan) or "signed" (the party signed it with a key held on their phone);
  * each event stores the hash of the one before it, so links cannot be dropped or reordered;
  * a handover cannot claim more kilograms than the previous holder had; any drop is recorded as loss;
  * each link can be handed on only once (Upstash counts what left each link), so two buyers can't both
    receive the same batch. A holder can split a lot: 500 kg -> 300 kg to one buyer and 200 kg to another,
    each with its own QR, and the kilos always add up. Without storage, handovers work as before.

  POST /api/passport {"action":"issue",  "data":{...}}               -> {"token","passport"}
  POST /api/passport {"action":"append", "token":"...","event":{...}} -> {"token","passport"}
  GET  /api/passport?t=<token>                                        -> {"valid","passport"}
"""
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
import datetime as dt, json, os, re, secrets, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lib import limit   # noqa: E402
from _lib import store   # noqa: E402
from _lib.seal import seal, unseal, unb64, short_hash, key_id, p256_verify   # noqa: E402

ROLES = ("farmer", "fpo", "aggregator", "transporter", "retailer", "processor", "food_bank", "consumer")
MAX_EVENTS = 10


def _s(v, n=60):
    return str(v or "").strip()[:n]


def _item_key(name):
    """'Tomatoes', 'tomato (hybrid)' and 'Tomato' are the same item; a receipt for tomatoes is not one for onions."""
    n = str(name or "").lower().strip()
    try:
        from _lib.agri import canon_crop
        c = canon_crop(n)
        if c:
            return c
    except Exception:
        pass
    n = n.split("(")[0].strip()
    return n[:-2] if n.endswith("es") else n[:-1] if n.endswith("s") else n


def _kg(v):
    m = re.search(r"\d+(\.\d+)?", str(v or ""))
    if not m:
        return None
    x = float(m.group()) * (100 if re.search(r"quintal|qtl", str(v), re.I) else 1000 if re.search(r"\bt(on|onne)?s?\b", str(v), re.I) else 1)
    return round(x, 1) if 0 < x < 1e7 else None


def _signed(sig_obj, msg):
    """-> key id if the phone's signature over msg checks out, else None."""
    if not isinstance(sig_obj, dict):
        return None
    try:
        pub, sig = unb64(sig_obj.get("pub", "")), unb64(sig_obj.get("sig", ""))
    except Exception:
        return None
    return key_id(pub) if p256_verify(pub, msg.encode(), sig) else None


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
    crop = _s(d.get("crop"), 40) or "Produce"
    qty_kg = _kg(d.get("qty"))
    # The grade counts as AI-checked only with a sealed receipt from our own scanner, for this item, this week
    grade, grade_ev = _s(d.get("grade"), 1).upper() or None, "self"
    rc, rc_ok = unseal(d.get("attest") or "")
    same_item = isinstance(rc, dict) and _item_key(rc.get("i")) == _item_key(crop)
    if grade and rc_ok and same_item and rc.get("g") == grade and time.time() - float(rc.get("t", 0)) < 7 * 86400:
        grade_ev = "ai"
    kid = _signed(d.get("sig"), f"issue|{crop}|{harvest}|{_s(d.get('qty'), 20)}|{by}")   # exact strings the phone signed
    pp = {
        "v": 2, "id": "AC-" + secrets.token_hex(3).upper(),
        "crop": crop, "variety": _s(d.get("variety"), 40),
        "qty": _s(d.get("qty"), 20), "qty_kg": qty_kg, "farmer": by, "place": _s(d.get("place"), 60),
        "harvest": harvest, "grade": grade, "grade_ev": grade_ev if grade else None,
        "shelf": {"a": d.get("shelf_ambient"), "c": d.get("shelf_cool")} if d.get("shelf_ambient") is not None else None,
        "practices": practices, "safe_after": safe_after,
        "phi_ok": (safe_after is None) or safe_after <= harvest,
        "events": [{"t": _now(), "e": "harvested", "by": by, "role": "farmer", "at": _s(d.get("place"), 60),
                    "kg": qty_kg, "ev": "signed" if kid else "self", "kid": kid}],
    }
    if pp["grade"]:
        pp["events"].append({"t": _now(), "e": "graded", "by": "AnnaChakra AI" if grade_ev == "ai" else by, "role": "ai" if grade_ev == "ai" else "farmer",
                             "note": f"Grade {pp['grade']}", "ev": grade_ev, "prev": short_hash(pp["events"][-1])})
    return pp


def held_kg(pp):
    """How much the current holder has: the last stated quantity along the chain."""
    for e in reversed(pp.get("events", [])):
        if e.get("kg") is not None:
            return e["kg"]
    return pp.get("qty_kg")


def _link(pp):
    return f"pp:{pp['id']}:{short_hash(pp['events'][-1])}"


def left_kg(pp):
    """What the current holder still has on this link after earlier splits, or None if unknown."""
    have = held_kg(pp)
    if have is None:
        return None
    u = store.used(_link(pp))
    return have if u is None else round(max(0.0, have - u), 1)


def append(token, ev):
    pp, ok = unseal(token)
    if not pp or not ok:
        return None, "This passport's seal is broken — it cannot be extended."
    if len(pp.get("events", [])) >= MAX_EVENTS:
        return None, "This passport's chain is full."
    role = _s(ev.get("role"), 20).lower()
    role = role if role in ROLES else "aggregator"
    by, at = _s(ev.get("by"), 40) or "Buyer", _s(ev.get("at"), 60)
    have = held_kg(pp)
    kg = _kg(ev.get("kg"))
    split = bool(ev.get("split"))
    left = left_kg(pp)                                   # after earlier splits of this same link
    if have is not None and left is not None and left <= 0.05:
        return None, "This batch was already handed on. Scan the newest QR."
    if kg is not None and left is not None and kg > left + 0.5:
        return None, f"Only {left:g} kg is in this batch — a handover cannot add more than was harvested."
    if split and (kg is None or left is None or kg >= left - 0.05):
        split = False                                    # a "split" of the whole rest is just a handover
    prev = short_hash(pp["events"][-1])
    # Count what leaves this link, so the same batch can't be handed to two buyers:
    # a split takes its kilos, a handover takes everything that is left (what didn't arrive is loss)
    taken = store.take(_link(pp), kg if split else (left if left is not None else 1), have if have is not None else 1)
    if taken is False:
        return None, "This batch was already handed on. Scan the newest QR."
    kid = _signed(ev.get("sig"), f"{pp['id']}|{prev}|{role}|{by}|{at}|{_s(ev.get('kg'), 12)}" + ("|split" if split else ""))
    e = {"t": _now(), "e": "received", "by": by, "role": role, "at": at, "note": _s(ev.get("note"), 80),
         "kg": kg, "prev": prev, "ev": "signed" if kid else "self", "kid": kid}
    if split:
        e["split_of"] = left                             # 300 kg of the 500 kg lot; the rest stays with the seller
    elif kg is not None and left is not None and left - kg > 0.05:
        e["loss_kg"] = round(left - kg, 1)               # spoiled, damaged or sold off on the way
    pp["events"].append({k: v for k, v in e.items() if v not in (None, "")})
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
        if not limit.allow(self, "passport", 60):
            return self._send(429, {"error": limit.MESSAGE})
        t = parse_qs(urlparse(self.path).query).get("t", [""])[0]
        if not t:
            return self.send_response(204) or self.end_headers()
        pp, ok = unseal(t)
        if not pp:
            return self._send(400, {"valid": False, "error": "Not a Farm Passport."})
        ev = pp.get("events") or [{}]
        self._send(200, {"valid": ok, "passport": pp, "held_kg": held_kg(pp), "prev": short_hash(ev[-1]),
                         "left_kg": left_kg(pp) if ok and pp.get("events") else None,
                         "locked": store.READY})

    def do_POST(self):
        if not limit.allow(self, "passport", 30):
            return self._send(429, {"error": limit.MESSAGE})
        try:
            n = int(self.headers.get("content-length", 0))
            d = json.loads(self.rfile.read(n) or b"{}")
            if d.get("action") == "append":
                pp, err = append(d.get("token", ""), d.get("event") or {})
                if err:
                    return self._send(400, {"error": err})
            else:
                pp = issue(d.get("data") or {})
            self._send(200, {"token": seal(pp), "passport": pp, "held_kg": held_kg(pp), "prev": short_hash(pp["events"][-1]),
                             "left_kg": held_kg(pp), "locked": store.READY})
        except Exception as e:
            print(f"[passport] {type(e).__name__}: {e}", file=sys.stderr)
            self._send(500, {"error": "Could not create the passport."})

    def log_message(self, *_):
        pass
