"""
GET /api/prices?item=tomato&state=Maharashtra&district=Nashik

Today's wholesale mandi prices, straight from the Government of India's Agmarknet feed
("Current daily price of various commodities from various markets", data.gov.in).
Prices are Rs per quintal (100 kg); we also give Rs per kg.

Set DATA_GOV_API_KEY to your own free key from data.gov.in for higher limits;
without it we use data.gov.in's public sample key (10 records per call).

Relay: data.gov.in refuses connections from cloud data centres (Vercel's included), while
it answers browsers fine. So when our server can't reach it, GET answers {"relay": ...}: the
queries to run and the key (a free, read-only key for public data). The browser runs them
against data.gov.in itself and POSTs the raw records back here, and the same code below
picks the farmer's district, the freshest day, the best mandi and distances.
"""
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs, urlencode
import json, math, os, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor, wait
from datetime import datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lib import limit, paddy   # noqa: E402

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
    "groundnut": ["Groundnut"], "mustard": ["Mustard"], "gram": ["Bengal Gram(Gram)(Whole)"], "tur": ["Arhar (Tur/Red Gram)(Whole)"], "soybean": ["Soyabean"], "coconut": ["Coconut"], "watermelon": ["Water Melon"],
}
_cache = {}
_blocked_until = float("inf") if os.environ.get("PRICES_RELAY") == "1" else 0.0   # after a refused connection, go straight to the relay for a while (PRICES_RELAY=1 forces it, for testing)
BEST_KM = 100
FEED_STATE = {"Chhattisgarh": "Chattisgarh"}                 # the feed's own spelling
FIELDS = ("state", "district", "market", "commodity", "variety", "arrival_date", "min_price", "max_price", "modal_price")


def _qkey(commodity, state=None, district=None):
    return f"{commodity}|{state or ''}|{district or ''}"


def _plan(item, state="", district=""):
    """Every query prices() may need, in the order it would try them."""
    out = []
    for name in _commodities(item):
        steps = ([(state, district)] if state and district else []) + ([(state, "")] if state else []) + [("", "")]
        for st, di in steps:
            q = {"k": _qkey(name, st, di), "commodity": name, "state": FEED_STATE.get(st, st), "district": di}
            if q not in out:
                out.append(q)
    return out


def _relay(item, state, district):
    return {"found": False, "item": item, "relay": {"url": URL, "key": KEY, "queries": _plan(item, state, district)[:8]}}


def _commodities(item):
    t = re.sub(r"[^a-z ]", " ", str(item).lower()).strip()
    t = re.sub(r"\s+", " ", t)
    for key in sorted(ALIASES, key=len, reverse=True):
        if re.search(rf"\b{key}\b", t):
            return ALIASES[key]
    word = t.split(" ")[-1] if t else ""
    return [word.title()] if word else []


def _fetch(commodity, state=None, district=None):
    q = {"api-key": KEY, "format": "json", "limit": "300", "filters[commodity]": commodity}
    if state:
        q["filters[state]"] = FEED_STATE.get(state, state)
    if district:
        q["filters[district]"] = district
    key = json.dumps(q, sort_keys=True)
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < 1800:
        return hit[1]
    req = urllib.request.Request(f"{URL}?{urlencode(q)}", headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=8) as r:
        recs = json.loads(r.read()).get("records", [])
    _cache[key] = (time.time(), recs)
    return recs


_geo = {}
GEO_BUDGET = 2.5      # seconds for ALL outside map lookups: prices without some distances beat no prices at all
GEO = "https://geocoding-api.open-meteo.com/v1/search"


# Districts renamed recently, which the free geocoder does not know yet (district HQ coordinates)
RENAMED = {"bengaluru south|karnataka": (12.7209, 77.2799),    # was Ramanagara district (2025)
           "ramanagara|karnataka": (12.7209, 77.2799)}


def _known():
    """Coordinates we already ship with the forecasts, so most distances need no outside call."""
    if not _known.table:
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_model", "predict", "districts.json")
        with open(path, encoding="utf-8") as f:
            for d in json.load(f):
                _known.table[f"{d['name']}|{d['state']}".lower()] = (d["lat"], d["lon"])
    return _known.table


_known.table = {}


def _locate_all(places):
    """{(name, state): point or None}. Known districts at once, the rest together within GEO_BUDGET."""
    todo, out = [], {}
    for p in places:
        key = f"{p[0]}|{p[1]}".lower()
        out[p] = _known().get(key) or RENAMED.get(key) or _geo.get(key)
        if out[p] is None and key not in _geo:
            todo.append(p)
    if todo:
        ex = ThreadPoolExecutor(max_workers=12)
        jobs = {ex.submit(_locate, *p): p for p in todo[:24]}
        for j in wait(jobs, timeout=GEO_BUDGET).done:
            out[jobs[j]] = j.result()
        ex.shutdown(wait=False, cancel_futures=True)      # a slow lookup is left behind, never waited for
    return out


def _locate(district, state):
    """District HQ coordinates (Open-Meteo geocoder, no key). Good enough for 'how far is that mandi'."""
    key = f"{district}|{state}".lower()
    if key in _geo:
        return _geo[key]
    pt = RENAMED.get(key)
    if pt:
        _geo[key] = pt
        return pt
    try:
        q = urlencode({"name": district, "count": 10, "countryCode": "IN", "format": "json"})
        with urllib.request.urlopen(urllib.request.Request(f"{GEO}?{q}", headers={"User-Agent": UA}), timeout=2) as r:
            res = json.loads(r.read()).get("results") or []
        st = str(state).lower()
        # same state only: a namesake town in another state gives a wrong distance, which is worse than none
        hit = next((x for x in res if str(x.get("admin1", "")).lower() == st), None) if st else (res[0] if res else None)
        pt = (hit["latitude"], hit["longitude"]) if hit else None
    except Exception as e:
        print(f"[prices] geocode {district}: {type(e).__name__}", file=sys.stderr)
        return None                                       # a failed call is not an answer: ask again next time
    _geo[key] = pt
    return pt


def _km(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return round(6371 * 2 * math.asin(math.sqrt(h)) * 1.25)          # x1.25: roads are not straight lines


def _num(v):
    try:
        return float(str(v).replace(",", ""))
    except ValueError:
        return None


# Names the feed itself changed (seen on 27 December 2026). It answers the old name, with rows under the new one.
ALSO = {"Paddy(Dhan)(Common)": "Paddy(Common)", "Arhar (Tur/Red Gram)(Whole)": "Red gram/Arhar/Tur(whole)"}
SPELL = {"orissa": "odisha", "uttrakhand": "uttarakhand", "pondicherry": "puducherry", "chattisgarh": "chhattisgarh", "nctofdelhi": "delhi"}


def _same(a, b):
    a, b = (re.sub(r"[^a-z]", "", str(x or "").lower().replace("&", "and")) for x in (a, b))
    return SPELL.get(a, a) == SPELL.get(b, b)


def prices(item, state="", district="", lat=None, lon=None, fetch=None):
    ask = fetch or _fetch
    def _fetch_(name, st=None, di=None):
        """The feed matches any word: "Madhya Pradesh" also brings Uttar and Andhra Pradesh, tur brings gram and chilli. Keep only what was asked for."""
        rows = ask(name, st, di) if di else ask(name, st)
        return [r for r in rows if (_same(r.get("commodity", name), name) or _same(r.get("commodity"), ALSO.get(name, name))) and (not st or _same(r.get("state"), st)) and (not di or _same(r.get("district"), di))]
    names = _commodities(item)
    if not names:
        return {"found": False, "item": item}
    rows, scope, used = [], "", ""
    for name in names:
        if state and district:                       # the farmer's own district first
            try:
                local = [r for r in _fetch_(name, state, district)]
            except Exception:
                local = []
            if local:
                try:
                    rest = _fetch_(name, state)
                except Exception:
                    rest = []
                seen = {(r.get("market"), r.get("arrival_date")) for r in local}
                rows, scope, used = local + [r for r in rest if (r.get("market"), r.get("arrival_date")) not in seen], "state", name
                break
        for st in ([state, None] if state else [None]):
            try:
                recs = _fetch_(name, st)
            except Exception as e:
                print(f"[prices] {type(e).__name__}: {e}", file=sys.stderr)
                return {"found": False, "item": item, "error": "Mandi prices are not reachable right now.",
                        "unreachable": isinstance(e, OSError)}
            if recs:
                rows, scope, used = recs, ("state" if st else "india"), name
                break
        if rows:
            break
    if not rows:
        return {"found": False, "item": item, "commodity": names[0]}

    is_paddy = used.startswith("Paddy")
    if is_paddy:                                     # basmati is filed under common paddy too: a common grower cannot get that price
        rows = [r for r in rows if not paddy.premium(r.get("variety"))] or rows
    d = str(district or "").lower()
    out = []
    for r in rows:
        modal, lo, hi = _num(r.get("modal_price")), _num(r.get("min_price")), _num(r.get("max_price"))
        if not modal:
            continue
        out.append({"market": re.sub(r"\s*\(\s*(.*?)\s*\)", r" (\1)", str(r.get("market", ""))).strip(), "district": r.get("district", ""), "state": r.get("state", ""),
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
    near = next((x for x in fresh if x["near"]), None)
    # Premium lots filed as plain "Paddy" or "Other" cannot be told apart by name, only by a median far above the support price
    clean = not is_paddy or (latest != datetime.min and paddy.believable(median, f"{latest:%Y-%m}"))
    # Distance from the farm to each mandi, so "best price" can mean best after transport
    if lat is not None and lon is not None:
        town = lambda x: (re.sub(r"\s*\(.*?\)|\s*APMC\b.*", "", x["market"], flags=re.I).strip(), x["state"])
        # renamed districts ("Bengaluru South") are unknown to the geocoder: try the market's own town
        known = _known()
        pts = _locate_all(list(dict.fromkeys(p for x in fresh for p in ([(x["district"], x["state"])] if f"{x['district']}|{x['state']}".lower() in known else [(x["district"], x["state"]), town(x)]))))
        for x in fresh:
            pt = pts.get((x["district"], x["state"])) or pts.get(town(x))
            x["km"] = _km((lat, lon), pt) if pt else None
    # "Best price" only among mandis a farmer can actually take a load to: the same district, or within
    # BEST_KM by road-ish straight line. A higher price 500 km away is not a real option.
    reach = [x for x in fresh if x["near"] or (x.get("km") is not None and x["km"] <= BEST_KM)]
    best = max(reach, key=lambda x: x["modal"]) if reach else None
    # The floor: what today's weakest lots still fetched (median of the markets' minimum prices)
    mins = sorted(x["min"] for x in fresh if x.get("min"))
    floor = mins[len(mins) // 2] if mins else None
    return {
        "found": True, "item": item, "commodity": used, "scope": scope, "clean": clean,
        "state": fresh[0]["state"] if scope == "state" else "", "date": fresh[0]["date"],
        "unit": "Rs/quintal", "markets": fresh[:6], "count": len(fresh),
        "median": median, "median_per_kg": round(median / 100, 1),
        "best": best, "nearest": near, "floor": floor, "floor_per_kg": round(floor / 100, 1) if floor else None,
        "all": fresh[:12],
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
        if not limit.allow(self, "prices", 30):
            return self._send(429, {"error": limit.MESSAGE})
        global _blocked_until
        q = parse_qs(urlparse(self.path).query)
        g = lambda k: (q.get(k, [""])[0] or "")[:60]
        if not g("item"):
            return self._send(400, {"error": "item is required"})
        try:
            if time.time() < _blocked_until:
                return self._send(200, _relay(g("item"), g("state"), g("district")))
            f = lambda k: float(g(k)) if re.fullmatch(r"-?\d+(\.\d+)?", g(k)) else None
            res = prices(g("item"), g("state"), g("district"), f("lat"), f("lon"))
            if res.pop("unreachable", False):
                _blocked_until = time.time() + 600
                res = _relay(g("item"), g("state"), g("district"))
            self._send(200, res)
        except Exception as e:
            print(f"[prices] {type(e).__name__}: {e}", file=sys.stderr)
            self._send(500, {"found": False, "error": "Could not load prices."})

    def do_POST(self):
        """The browser's half of the relay: raw data.gov.in records in, the usual answer out."""
        if not limit.allow(self, "prices", 30):
            return self._send(429, {"error": limit.MESSAGE})
        try:
            n = int(self.headers.get("Content-Length") or 0)
            if not 0 < n <= 800_000:
                return self._send(413, {"found": False, "error": "Too much data."})
            body = json.loads(self.rfile.read(n))
            g = lambda k: str(body.get(k) or "")[:60]
            if not g("item"):
                return self._send(400, {"error": "item is required"})
            f = lambda k: float(body[k]) if isinstance(body.get(k), (int, float, str)) and re.fullmatch(r"-?\d+(\.\d+)?", str(body[k])) else None
            got, allowed = body.get("records") or {}, {q["k"] for q in _plan(g("item"), g("state"), g("district"))}
            table = {k: [{f_: str(r.get(f_, ""))[:80] for f_ in FIELDS} for r in v[:300] if isinstance(r, dict)]
                     for k, v in (got.items() if isinstance(got, dict) else []) if k in allowed and isinstance(v, list)}

            def lookup(commodity, state=None, district=None):
                return table[_qkey(commodity, state, district)]      # KeyError = the browser couldn't get it either
            res = prices(g("item"), g("state"), g("district"), f("lat"), f("lon"), fetch=lookup)
            res.pop("unreachable", None)
            self._send(200, res)
        except Exception as e:
            print(f"[prices] relay {type(e).__name__}: {e}", file=sys.stderr)
            self._send(500, {"found": False, "error": "Could not load prices."})

    def log_message(self, *_):
        pass
