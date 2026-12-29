"""
One crop from seed to sale, as data the phone can draw: steps with dates, what is needed, and a typical harvest.
No AI. Every number is read off the crop's row in guide.json (tests check that) or off the pages named in TYPICAL.
"""
import datetime as dt, re
from . import guide

# days from: "sow" or "transplant"; first: the first picking, otherwise the end of the crop
HARVEST = {
    "okra": ("sow", 45, 50, 1), "tomato": ("transplant", 110, 115, 0), "brinjal": ("transplant", 55, 60, 1), "chilli": ("transplant", 75, 75, 1), "onion": ("sow", 140, 150, 0),
    "potato": ("sow", 120, 120, 0), "cucumber": ("sow", 45, 45, 1), "bottle gourd": ("sow", 60, 70, 1), "watermelon": ("sow", 95, 120, 0), "cowpea": ("sow", 40, 50, 1),
    "cluster bean": ("sow", 45, 45, 1), "green gram": ("sow", 55, 75, 0), "black gram": ("sow", 65, 90, 0), "sesame": ("sow", 75, 90, 0), "sunflower": ("sow", 85, 102, 0),
    "pearl millet": ("sow", 75, 90, 0), "sorghum": ("sow", 95, 105, 0), "finger millet": ("sow", 105, 125, 0), "turmeric": ("sow", 270, 270, 0), "coriander": ("sow", 30, 40, 1),
    "fodder maize": ("sow", 65, 70, 0), "rice": ("transplant", 93, 117, 0), "maize": ("sow", 85, 110, 0), "cotton": ("sow", 160, 180, 0), "groundnut": ("sow", 100, 130, 0),
}
MONTHS_LONG = {"sugarcane": (10, 12), "banana": (12, 15)}
# Two very different figures in the row: Punjab and Tamil Nadu. Elsewhere no harvest month is given
BY_REGION = {"wheat": {"north": (148, 152)}, "soybean": {"south": (90, 100), "north": (139, 144)}, "gram": {"south": (85, 85), "north": (153, 170)},
             "mustard": {"north": (136, 152)}, "tur": {"north": (132, 132), "south": (170, 180)}}
SEEDLINGS = {"tomato": (25, 35), "brinjal": (30, 35), "chilli": (40, 45), "rice": (25, 30)}          # rice: PAU kharif guide, "transplant 25-30 days old nursery"
SPACING = {"okra": (45, 15), "tomato": (60, 45), "brinjal": (60, 60), "chilli": (60, 45), "potato": (45, 20), "cowpea": (45, 15), "cluster bean": (45, 15), "green gram": (30, 10),
           "black gram": (30, 10), "pearl millet": (45, 15), "sorghum": (45, 15), "finger millet": (30, 10), "turmeric": (45, 15), "coriander": (20, 15), "maize": (60, 25), "groundnut": (30, 10),
           "gram": (30, 10), "rice": (20, 15), "sunflower": (60, 30), "tur": (50, 25), "banana": (150, 150)}
# (first watering after so many days, then every a to b days)
WATER = {"tomato": (0, 7, 7), "brinjal": (0, 7, 7), "chilli": (0, 7, 7), "onion": (0, 7, 7), "potato": (10, 7, 7), "okra": (5, 10, 12), "cucumber": (0, 7, 7), "bottle gourd": (0, 6, 7),
         "watermelon": (0, 7, 7), "cowpea": (3, 7, 7), "cluster bean": (0, 7, 7), "green gram": (3, 7, 10), "black gram": (3, 7, 10), "sunflower": (5, 7, 8), "sugarcane": (0, 8, 10),
         "banana": (4, 7, 7), "coriander": (3, 7, 10), "fodder maize": (3, 10, 10)}
# Tonnes per hectare in the Tamil Nadu Agricultural University crop guide, for a well kept crop. Farmers' fields often give less, and the phone says so
TNAU = "https://agritech.tnau.ac.in/pdf/HORTICULTURE.pdf"
TYPICAL = {"tomato": (36, 50), "brinjal": (25, 30), "chilli": (10, 15), "onion": (15, 18), "potato": (15, 20), "cucumber": (8, 10), "bottle gourd": (15, 20), "watermelon": (25, 30),
           "cluster bean": (5, 7), "turmeric": (25, 30), "coriander": (4, 5), "banana": (40, 50)}
TRAPS = {"tomato", "brinjal", "chilli", "okra", "cucumber", "bottle gourd", "watermelon", "cotton"}
MY_FARM = {"cucumber": "cucurbit", "bottle gourd": "cucurbit", "watermelon": "cucurbit", "fodder maize": "maize", **{c: c for c in
           "tomato potato brinjal chilli okra onion rice wheat maize cotton groundnut soybean gram mustard tur banana sugarcane".split()}}


def find(name):
    """The guide row for a crop named in English, in English letters or in an Indian script."""
    hit = guide.about(str(name or "")[:60])
    want = str(name or "").strip().lower()
    key = next((k for k in hit if k == want), None) or next(iter(sorted(hit, key=len, reverse=True)), None)
    return next((r for r in guide.rows() if r["crop"] == key), None)


def local_name(r, lang):
    return re.sub(r" \(.*", "", r.get("names", {}).get(lang) or r["crop"].capitalize())


def next_sowing(r, state, today):
    """The day to start: today if this is a sowing month here, otherwise the first of the next one. local: is that known for this part of India?"""
    by = r["sow"].get("regions") or {}
    here = by.get(guide.region(state))
    months = here or sorted({m for v in by.values() for m in v})
    if not months or today.month in months:
        return today, bool(here)
    ahead = min((m - today.month) % 12 for m in months)
    y, m = divmod(today.month - 1 + ahead, 12)
    return dt.date(today.year + y, m + 1, 1), bool(here)


def nice(n):
    """14,988 plants looks more exact than it is"""
    k = 10 ** max(0, len(str(int(n))) - 2)
    return int(round(n / k) * k)


def plan(name, state="", lang="en-IN", acres=1.0, start=None, today=None):
    r = find(name)
    if not r:
        return None
    today = today or dt.date.today()
    crop, (soon, here) = r["crop"], next_sowing(r, state, today)
    first = start or soon
    day = lambda n: (first + dt.timedelta(days=n)).isoformat()
    seed, gap = SEEDLINGS.get(crop), SPACING.get(crop)
    steps = [{"k": "field", "from": first.isoformat() if seed else max(today, first - dt.timedelta(days=14)).isoformat()}]
    if seed:
        steps += [{"k": "nursery", "from": first.isoformat()}, {"k": "transplant", "from": day(seed[0]), "to": day(seed[1]), "a": seed[0], "b": seed[1]}]
        steps[0], steps[1] = steps[1], steps[0]                                  # the seedlings grow while the field is made ready
    else:
        steps.append({"k": "plant" if crop in ("potato", "sugarcane", "banana", "turmeric") else "sow", "from": first.isoformat()})
    if gap:
        steps[-1].update(row=gap[0], gap=gap[1])
    w = WATER.get(crop)
    steps.append({"k": "water", **({"first": w[0], "a": w[1], "b": w[2]} if w else {})})
    steps.append({"k": "watch"})
    h = HARVEST.get(crop) or (("sow", *BY_REGION[crop][guide.region(state)], 0) if guide.region(state) in BY_REGION.get(crop, {}) else None)
    if h:
        add = seed or (0, 0) if h[0] == "transplant" else (0, 0)
        steps.append({"k": "harvest", "from": day(h[1] + add[0]), "to": day(h[2] + add[1]), "first": bool(h[3])})
    elif crop in MONTHS_LONG:
        a, b = MONTHS_LONG[crop]
        steps.append({"k": "harvest", "from": day(round(a * 30.4)), "to": day(round(b * 30.4)), "first": False})
    else:
        steps.append({"k": "harvest"})
    t = TYPICAL.get(crop)
    return {"available": True, "crop": crop, "name": local_name(r, lang), "start": first.isoformat(), "now": first <= today, "local_months": here, "acres": acres, "steps": steps,
            "plants_per_acre": nice(4046.86 / (gap[0] * gap[1] / 1e4)) if gap else None, "traps": crop in TRAPS, "farm_crop": MY_FARM.get(crop),
            "typical": {"low": round(t[0] * 4.047), "high": round(t[1] * 4.047), "url": TNAU} if t else None,
            "source": {"name": "PAU, Ludhiana" if "pau.edu" in r["url"] else "TNAU Agritech", "url": r["url"]}}


SOIL_WORDS = {"sandy": "sandy", "loam": "loam", "red": r"\bred\b", "black": "black", "clay": "clay|heavy"}


def fits(r, soil):
    """Does the crop guide name this soil as a good one? Only yes, or nothing: a guide that does not name it says nothing against it."""
    return bool(soil in SOIL_WORDS and re.search(SOIL_WORDS[soil], r.get("soil") or "", re.I))


def card(r, state, lang, soil=""):
    """What a farmer compares: how long, how often to water, whether the soil suits, and a typical harvest. A figure we do not have is left out."""
    c, seed = r["crop"], SEEDLINGS.get(r["crop"])
    h = HARVEST.get(c) or (("sow", *BY_REGION[c][guide.region(state)], 0) if guide.region(state) in BY_REGION.get(c, {}) else None)
    add = seed if h and h[0] == "transplant" and seed else (0, 0)
    days = [h[1] + add[0], h[2] + add[1]] if h else [round(x * 30.4) for x in MONTHS_LONG[c]] if c in MONTHS_LONG else None
    w, t = WATER.get(c), TYPICAL.get(c)
    return {"crop": c, "name": local_name(r, lang), "days": days, "first": bool(h and h[3]), "water": [w[1], w[2]] if w else None, "fit": fits(r, soil),
            "typical": [round(t[0] * 4.047), round(t[1] * 4.047)] if t else None, "url": r["url"]}


def now_here(month, state, lang, dry=False, soil=""):
    """Crops to choose from, with the names farmers use: what is sown in this part of India in this month, the ones their soil suits first.
    With fewer than five, the crops of the next months follow, marked with their month, so there is always something to compare."""
    by, out = {r["crop"]: r for r in guide.rows()}, []
    for m in ((month + k - 1) % 12 + 1 for k in range(9)):
        new = [c for c in guide.sown_in(m, state, dry, 12) if c != "fodder maize" and c not in {x["crop"] for x in out}]
        new = [{**card(by[c], state, lang, soil), "month": m} for c in new]
        out += sorted(new, key=lambda x: not x["fit"])
        if len(out) >= 5:
            break
    if len(out) < 4:                                                             # our guides say little about this part of India: what most of India sows, marked "not sure"
        seen, wide = {x["crop"] for x in out}, lambda r: sum(month in v for v in (r["sow"].get("regions") or {}).values())
        more = [r for r in by.values() if r["crop"] not in seen and r["crop"] != "fodder maize" and wide(r) >= 2 and not (dry and month not in guide.RAINY)]
        out += [{**card(r, state, lang, soil), "month": month, "unsure": True} for r in sorted(more, key=wide, reverse=True)][:6 - len(out)]
    return out[:8]
