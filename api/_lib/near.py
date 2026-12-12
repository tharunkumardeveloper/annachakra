"""
Nearby disease sightings: when a scan confirms a crop disease, the server (not the phone) files an
anonymous sighting for a ~10 km grid cell. Other farms then see "Late blight on tomato, 3 farms within
25 km this week". No name, no exact location, no photo is kept: crop, problem, day and grid cell only.
Sightings come from the app's own scan answers, so a script cannot invent them without real photos,
and one device files at most one sighting per problem per cell per day.
"""
import hashlib, json, math, time
from . import store
from .agri import canon_crop, canon_issue

KEEP_DAYS = 45


def _cell(lat, lon):
    return round(float(lat) * 10), round(float(lon) * 10)       # 0.1 degree, about 11 km


def _today(off=0):
    return time.strftime("%Y-%m-%d", time.gmtime(time.time() - off * 86400))


def record(result, lat, lon, ip=""):
    """File a sighting for a confirmed crop problem. Quietly does nothing when it should not."""
    try:
        if not store.READY or lat is None or lon is None or result.get("mode") != "crop":
            return False
        if result.get("is_target") is False or result.get("issue_type") == "healthy" or result.get("unconfirmed"):
            return False
        if float(result.get("confidence") or 0) < 0.6 or (result.get("verify") or {}).get("agree") is False:
            return False
        crop = canon_crop(result.get("crop")) or str(result.get("crop") or "").lower()[:20]
        issue = canon_issue(result.get("issue"), result.get("crop"))
        if not crop or not issue or issue == "healthy":
            return False
        la, lo = _cell(lat, lon)
        dev = hashlib.sha256(f"{ip}|near".encode()).hexdigest()[:12]
        first = store.cmd("SET", f"nearseen:{dev}:{la}:{lo}:{issue}:{_today()}", "1", "NX", "EX", 86400)
        if first != "OK":
            return False
        entry = json.dumps({"d": _today(), "c": crop, "i": issue, "n": str(result.get("issue") or issue)[:40]}, separators=(",", ":"))
        key = f"near:{la}:{lo}"
        store.pipe([["LPUSH", key, entry], ["LTRIM", key, 0, 299], ["EXPIRE", key, KEEP_DAYS * 86400]])
        return True
    except Exception:
        return False


def nearby(lat, lon, crop="", km=25, days=14):
    """Sightings within km over the last days, grouped by problem, plus a per-day timeline."""
    if not store.READY:
        return {"enabled": False}
    la, lo = _cell(lat, lon)
    span = math.ceil(km / 11.1)
    cells = [(la + a, lo + b) for a in range(-span, span + 1) for b in range(-span, span + 1)]
    lists = store.pipe([["LRANGE", f"near:{a}:{b}", 0, 299] for a, b in cells])
    since = _today(days - 1)
    groups, timeline = {}, {_today(i): 0 for i in range(days)}
    for (a, b), items in zip(cells, lists):
        dist = math.hypot((a - la) * 11.1, (b - lo) * 11.1 * math.cos(math.radians(la / 10)))
        if dist > km + 6:
            continue
        for raw in items or []:
            try:
                e = json.loads(raw)
            except Exception:
                continue
            if e.get("d", "") < since:
                continue
            timeline[e["d"]] = timeline.get(e["d"], 0) + 1
            g = groups.setdefault((e["c"], e["i"]), {"crop": e["c"], "issue": e["i"], "name": e.get("n") or e["i"], "n": 0, "last": e["d"], "km": round(dist)})
            g["n"] += 1; g["last"] = max(g["last"], e["d"]); g["km"] = min(g["km"], round(dist))
    want = canon_crop(crop) if crop else None
    issues = sorted(groups.values(), key=lambda g: (g["crop"] != want, -g["n"], g["km"]))
    return {"enabled": True, "km": km, "days": days, "n": sum(g["n"] for g in issues),
            "issues": issues[:6], "timeline": [timeline[k] for k in sorted(timeline)]}
