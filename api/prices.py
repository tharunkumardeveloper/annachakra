"""
GET /api/prices?item=tomato&state=Maharashtra&district=Nashik

Today's wholesale mandi prices, straight from the Government of India's Agmarknet feed
("Current daily price of various commodities from various markets", data.gov.in).
Prices are Rs per quintal (100 kg); we also give Rs per kg.

Set DATA_GOV_API_KEY to your own free key from data.gov.in for higher limits;
without it we use data.gov.in's public sample key (10 records per call).
"""
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs, urlencode
import json, os, re, sys, time, urllib.request
from datetime import datetime

KEY = os.environ.get("DATA_GOV_API_KEY", "").strip() or "579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b"
URL = "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070"
UA = "AnnaChakra/1.0"

# Our item names → Agmarknet commodity names
ALIASES = {
    "tomato": ["Tomato"], "tomatoes": ["Tomato"], "onion": ["Onion"], "onions": ["Onion"],
    "potato": ["Potato"], "potatoes": ["Potato"], "banana": ["Banana", "Banana - Green"],
    "bananas": ["Banana", "Banana - Green"], "chilli": ["Green Chilli"], "green chilli": ["Green Chilli"],
    "chillies": ["Green Chilli"], "brinjal": ["Brinjal"], "eggplant": ["Brinjal"], "cabbage": ["Cabbage"],
    "cauliflower": ["Cauliflower"], "carrot": ["Carrot"], "okra": ["Bhindi(Ladies Finger)"],
    "ladies finger": ["Bhindi(Ladies Finger)"], "bhindi": ["Bhindi(Ladies Finger)"], "mango": ["Mango"],
    "apple": ["Apple"], "grapes": ["Grapes"], "pomegranate": ["Pomegranate"], "orange": ["Orange"],
    "papaya": ["Papaya"], "guava": ["Guava"], "lemon": ["Lemon"], "garlic": ["Garlic"], "ginger": ["Ginger(Green)"],
    "cucumber": ["Cucumbar(Kheera)"], "pumpkin": ["Pumpkin"], "beans": ["Beans"], "peas": ["Green Peas"],
    "capsicum": ["Capsicum"], "coriander": ["Coriander(Leaves)"], "spinach": ["Spinach"], "rice": ["Rice", "Paddy(Dhan)(Common)"],
    "paddy": ["Paddy(Dhan)(Common)"], "wheat": ["Wheat"], "maize": ["Maize"], "cotton": ["Cotton"],
    "groundnut": ["Groundnut"], "soybean": ["Soyabean"], "coconut": ["Coconut"], "watermelon": ["Water Melon"],
}
_cache = {}


def _commodities(item):
    t = re.sub(r"[^a-z ]", " ", str(item).lower()).strip()
    t = re.sub(r"\s+", " ", t)
    for key in sorted(ALIASES, key=len, reverse=True):
        if re.search(rf"\b{key}\b", t):
            return ALIASES[key]
    word = t.split(" ")[-1] if t else ""
    return [word.title()] if word else []


def _fetch(commodity, state=None, district=None):
    q = {"api-key": KEY, "format": "json", "limit": "100", "filters[commodity]": commodity}
    if state:
        q["filters[state]"] = state
    if district:
        q["filters[district]"] = district
    key = json.dumps(q, sort_keys=True)
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < 1800:
        return hit[1]
    req = urllib.request.Request(f"{URL}?{urlencode(q)}", headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=12) as r:
        recs = json.loads(r.read()).get("records", [])
    _cache[key] = (time.time(), recs)
    return recs


def _num(v):
    try:
        return float(str(v).replace(",", ""))
    except ValueError:
        return None


def prices(item, state="", district=""):
    names = _commodities(item)
    if not names:
        return {"found": False, "item": item}
    rows, scope, used = [], "", ""
    for name in names:
        if state and district:                       # the farmer's own district first
            try:
                local = [r for r in _fetch(name, state, district)]
            except Exception:
                local = []
            if local:
                try:
                    rest = _fetch(name, state)
                except Exception:
                    rest = []
                seen = {(r.get("market"), r.get("arrival_date")) for r in local}
                rows, scope, used = local + [r for r in rest if (r.get("market"), r.get("arrival_date")) not in seen], "state", name
                break
        for st in ([state, None] if state else [None]):
            try:
                recs = _fetch(name, st)
            except Exception as e:
                print(f"[prices] {type(e).__name__}: {e}", file=sys.stderr)
                return {"found": False, "item": item, "error": "Mandi prices are not reachable right now."}
            if recs:
                rows, scope, used = recs, ("state" if st else "india"), name
                break
        if rows:
            break
    if not rows:
        return {"found": False, "item": item, "commodity": names[0]}

    d = str(district or "").lower()
    out = []
    for r in rows:
        modal, lo, hi = _num(r.get("modal_price")), _num(r.get("min_price")), _num(r.get("max_price"))
        if not modal:
            continue
        out.append({"market": str(r.get("market", "")).strip(), "district": r.get("district", ""), "state": r.get("state", ""),
                    "variety": r.get("variety", ""), "date": r.get("arrival_date", ""),
                    "min": lo, "modal": modal, "max": hi, "near": bool(d) and d in str(r.get("district", "")).lower()})
    if not out:
        return {"found": False, "item": item, "commodity": used}

    def when(x):
        try:
            return datetime.strptime(x["date"], "%d/%m/%Y")
        except ValueError:
            return datetime.min
    latest = max(when(x) for x in out)
    fresh = [x for x in out if when(x) == latest] or out
    fresh.sort(key=lambda x: (not x["near"], -x["modal"]))
    modals = sorted(x["modal"] for x in fresh)
    median = modals[len(modals) // 2]
    best = max(fresh, key=lambda x: x["modal"])
    near = next((x for x in fresh if x["near"]), None)
    return {
        "found": True, "item": item, "commodity": used, "scope": scope,
        "state": fresh[0]["state"] if scope == "state" else "", "date": fresh[0]["date"],
        "unit": "Rs/quintal", "markets": fresh[:6], "count": len(fresh),
        "median": median, "median_per_kg": round(median / 100, 1),
        "best": best, "nearest": near,
        "source": "Agmarknet · data.gov.in", "source_url": "https://agmarknet.gov.in",
    }


class handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "public, s-maxage=1800, stale-while-revalidate=3600")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        q = parse_qs(urlparse(self.path).query)
        g = lambda k: (q.get(k, [""])[0] or "")[:60]
        if not g("item"):
            return self._send(400, {"error": "item is required"})
        try:
            self._send(200, prices(g("item"), g("state"), g("district")))
        except Exception as e:
            print(f"[prices] {type(e).__name__}: {e}", file=sys.stderr)
            self._send(500, {"found": False, "error": "Could not load prices."})

    def log_message(self, *_):
        pass
