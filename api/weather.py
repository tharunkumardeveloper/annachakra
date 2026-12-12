"""
GET /api/weather?lat=12.9&lon=80.2

Turns a raw forecast (Open-Meteo, free, no key) into the two answers a farmer actually needs
before acting on a diagnosis:

  spray   Is it safe to spray now? If not, when is the next good window?
          A window = daylight, wind under 12 km/h, rain chance under 30 %, no rain in the next
          4 hours (so the spray is not washed off) and below 35 °C (less evaporation and leaf burn).
  risk    Fungal-disease pressure for the next 48 h: hours of leaf wetness (humidity >= 85 %)
          at 18-30 °C — the classic infection band for blights, mildews and leaf spots.
"""
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
import os, json, sys, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lib import limit   # noqa: E402

UA = "AnnaChakra/1.0"
URL = ("https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
       "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weather_code"
       "&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,"
       "wind_speed_10m,is_day&forecast_days=3&timezone=auto")


def _hour_ok(h):
    return (h["day"] and h["wind"] < 12 and h["pop"] < 30 and h["rain"] < 0.2 and h["temp"] < 35)


def disease_alerts(hours):
    """
    Named disease and pest pressure for the next 48 h, from long-standing weather rules:
      late blight  Smith period: a day with min temp >= 10 C and >= 11 h at RH >= 90 %; two in a row = high.
      rice blast   long leaf wetness at night: hours with RH >= 90 % at 20-28 C after dark.
      powdery mildew  warm, humid-but-dry weather: 20-30 C, RH 50-85 %, little rain.
      mites/thrips/whitefly  hot dry spells: >= 33 C with RH < 50 %.
    """
    out = []
    days = [hours[i:i + 24] for i in (0, 24) if hours[i:i + 24]]
    smith = [len(d) >= 20 and min(h["temp"] for h in d) >= 10 and sum(h["rh"] >= 90 for h in d) >= 11 for d in days]
    if any(smith):
        out.append({"id": "late_blight", "level": "high" if all(smith) and len(smith) == 2 else "medium",
                    "crops": ["tomato", "potato"], "basis": "smith"})
    night_wet = sum(1 for h in hours if not h["day"] and h["rh"] >= 90 and 20 <= h["temp"] <= 28)
    if night_wet >= 8:
        out.append({"id": "blast", "level": "high" if night_wet >= 16 else "medium", "crops": ["rice"], "basis": "night_wet"})
    rain48 = sum(h["rain"] for h in hours)
    pm = sum(1 for h in hours if 20 <= h["temp"] <= 30 and 50 <= h["rh"] <= 85)
    if pm >= 18 and rain48 < 2:
        out.append({"id": "powdery_mildew", "level": "high" if pm >= 30 else "medium",
                    "crops": ["grape", "cucurbit", "chilli", "mango"], "basis": "warm_dry"})
    hot = sum(1 for h in hours if h["temp"] >= 33 and h["rh"] < 50)
    if hot >= 8:
        out.append({"id": "sucking_pest", "level": "high" if hot >= 16 else "medium",
                    "crops": ["cotton", "chilli", "tomato", "okra"], "basis": "hot_dry"})
    rank = {"high": 0, "medium": 1}
    return sorted(out, key=lambda a: rank[a["level"]])


def analyse(fc):
    hr = fc["hourly"]
    hours = [{"t": t, "temp": hr["temperature_2m"][i] or 0, "rh": hr["relative_humidity_2m"][i] or 0,
              "pop": hr["precipitation_probability"][i] or 0, "rain": hr["precipitation"][i] or 0,
              "wind": hr["wind_speed_10m"][i] or 0, "day": bool(hr["is_day"][i])}
             for i, t in enumerate(hr["time"])]
    now_t = fc["current"]["time"][:13]               # local "YYYY-MM-DDTHH"
    start = next((i for i, h in enumerate(hours) if h["t"][:13] >= now_t), 0)
    hours = hours[start:start + 48]

    def dry_after(i):                                  # no rain for 4 h after spraying
        return all(h["pop"] < 50 and h["rain"] < 0.5 for h in hours[i:i + 4])

    ok = [_hour_ok(h) and dry_after(i) for i, h in enumerate(hours)]
    window = None
    for i in range(len(ok) - 1):
        if ok[i] and ok[i + 1]:
            j = i
            while j + 1 < len(ok) and ok[j + 1]:
                j += 1
            window = {"start": hours[i]["t"], "end": hours[min(j + 1, len(hours) - 1)]["t"], "hours": j - i + 1}
            break

    h0 = hours[0] if hours else {}
    if ok and ok[0]:
        reason, rid = "calm, dry and daylight", "ok"
    elif not h0.get("day", True):
        reason, rid = "it is dark — spray in daylight", "dark"
    elif h0.get("wind", 0) >= 12:
        reason, rid = f"too windy ({round(h0['wind'])} km/h) — spray will drift", "windy"
    elif not dry_after(0) or h0.get("pop", 0) >= 30:
        reason, rid = "rain is likely soon — it would wash the spray off", "rain"
    elif h0.get("temp", 0) >= 35:
        reason, rid = "too hot — spray evaporates and can burn leaves", "hot"
    else:
        reason, rid = "conditions are not ideal", "other"

    wet = sum(1 for h in hours if h["rh"] >= 85 and 18 <= h["temp"] <= 30)
    risk = "high" if wet >= 10 else "medium" if wet >= 4 else "low"
    rain24 = round(sum(h["rain"] for h in hours[:24]), 1)
    c = fc["current"]
    return {
        "now": {"temp": c.get("temperature_2m"), "humidity": c.get("relative_humidity_2m"),
                "wind": c.get("wind_speed_10m"), "rain": c.get("precipitation"),
                "code": c.get("weather_code"), "time": c.get("time")},
        "spray": {"ok_now": bool(ok and ok[0]), "reason": reason, "reason_id": rid, "window": window},
        "fungal_risk": {"level": risk, "wet_hours": wet},
        "alerts": disease_alerts(hours),
        "rain_24h_mm": rain24,
        "max_rain_chance_24h": max((h["pop"] for h in hours[:24]), default=0),
        "timezone": fc.get("timezone"),
    }


def forecast(lat, lon):
    req = urllib.request.Request(URL.format(lat=lat, lon=lon), headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=10) as r:
        return analyse(json.loads(r.read()))


class handler(BaseHTTPRequestHandler):
    def _send(self, code, obj, cache=0):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        if cache:
            self.send_header("Cache-Control", f"public, s-maxage={cache}")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if not limit.allow(self, "weather", 30):
            return self._send(429, {"error": limit.MESSAGE})
        q = parse_qs(urlparse(self.path).query)
        if q.get("where"):
            # Network location: Vercel's edge already knows the rough city of the connection, so the
            # app can show weather and prices at once, before (or without) asking for GPS.
            from urllib.parse import unquote
            h = self.headers
            try:
                lat = round(float(h.get("x-vercel-ip-latitude", "")), 2)
                lon = round(float(h.get("x-vercel-ip-longitude", "")), 2)
            except ValueError:
                return self._send(404, {"error": "no network location"})
            city = unquote(h.get("x-vercel-ip-city", "") or "")
            region = unquote(h.get("x-vercel-ip-country-region", "") or "")
            return self._send(200, {"lat": lat, "lon": lon, "name": ", ".join(x for x in (city, region) if x) or f"{lat}, {lon}",
                                    "approx": True})
        try:
            lat = round(float(q["lat"][0]), 2)       # ~1 km: enough for weather, kinder to privacy
            lon = round(float(q["lon"][0]), 2)
            if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                raise ValueError
        except (KeyError, ValueError, IndexError):
            return self._send(400, {"error": "lat and lon are required"})
        try:
            self._send(200, forecast(lat, lon), cache=900)
        except Exception as e:
            print(f"[weather] {type(e).__name__}: {e}", file=sys.stderr)
            self._send(502, {"error": "Weather service unavailable"})

    def log_message(self, *_):
        pass
