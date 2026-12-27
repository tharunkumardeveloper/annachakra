"""
Water or wait: a daily soil-water balance (FAO Irrigation and Drainage Paper 56, single crop coefficient). No network, no clock.

The soil is taken as full on the day the farmer last watered. Each day the crop takes Kc x ET0 out and rain puts
water back. Water is needed when the loss reaches the "readily available" part: p x (water held per metre) x (root depth).
Every number below is from the paper's tables 11, 12, 19 and 22, https://www.fao.org/4/x0490e/x0490e00.htm, except where marked OURS.

Crops we do not advise on: rice (standing water, another method), gram and onion (OURS: the sum asks for water far more often
than farms give it), okra and tur (not in the tables), and crops that stay in the field for years.
"""
SOURCE = {"name": "FAO Irrigation and Drainage Paper 56", "url": "https://www.fao.org/4/x0490e/x0490e00.htm"}
CRI_SOURCE = {"name": "Department of Agriculture, Himachal Pradesh: wheat water management", "url": "https://agriculture.hp.gov.in/?p=16855"}
# crop: (stage lengths in days: start, growth, middle, end), (Kc start, middle, end), smaller root depth in m, p
CROPS = {
    "wheat": ((15, 25, 50, 30), (0.3, 1.15, 0.33), 1.0, 0.55), "maize": ((20, 35, 40, 30), (0.3, 1.20, 0.48), 1.0, 0.55),
    "cotton": ((30, 50, 60, 55), (0.35, 1.18, 0.60), 1.0, 0.65), "groundnut": ((25, 35, 45, 25), (0.4, 1.15, 0.60), 0.5, 0.50),
    "soybean": ((15, 15, 40, 15), (0.4, 1.15, 0.50), 0.6, 0.50), "mustard": ((20, 35, 45, 25), (0.35, 1.08, 0.35), 1.0, 0.60),
    "tomato": ((30, 40, 40, 25), (0.6, 1.15, 0.80), 0.7, 0.40), "potato": ((25, 30, 38, 30), (0.5, 1.15, 0.75), 0.4, 0.35),
    "brinjal": ((30, 40, 40, 20), (0.6, 1.05, 0.90), 0.7, 0.45), "chilli": ((28, 35, 40, 20), (0.6, 1.05, 0.90), 0.5, 0.30),
    "cabbage": ((40, 60, 50, 15), (0.7, 1.05, 0.95), 0.5, 0.45), "cauliflower": ((35, 50, 40, 15), (0.7, 1.05, 0.95), 0.4, 0.45),
    "cucurbit": ((20, 30, 40, 15), (0.5, 1.00, 0.75), 0.6, 0.50),
}       # mustard: the paper has no rapeseed stage lengths, those of safflower (its nearest oil crop) are used
DAYS = {"tomato": 120, "potato": 100, "brinjal": 150, "chilli": 150, "cabbage": 100, "cauliflower": 100, "cucurbit": 90, "wheat": 120, "maize": 110,
        "cotton": 160, "groundnut": 110, "soybean": 100, "mustard": 125}      # same as DAYS in FarmBrief.jsx
SOILS = {"sandy": 80, "loam": 155}      # mm of water held per metre: middle of the ranges for sand, and for loam (clay is 160)
SEEDLING_ROOT = 0.3                      # OURS, m
LIKELY, SOAK = 60, 10                    # OURS: rain counts as coming at 60 % chance and 10 mm or more by tomorrow
LATE, MAX_BACK = 0.9, 60


def crop_day(crop, day):
    """-> (Kc, root depth in m) on this day after sowing. Stage lengths are stretched to the crop's usual length in the app."""
    (a, b, c, d), (k1, k2, k3), root, _ = CROPS[crop]
    x = day * (a + b + c + d) / DAYS[crop]
    kc = k1 if x <= a else k1 + (k2 - k1) * (x - a) / b if x <= a + b else k2 if x <= a + b + c else k2 + (k3 - k2) * min(1, (x - a - b - c) / d)
    return kc, SEEDLING_ROOT + (max(root, SEEDLING_ROOT) - SEEDLING_ROOT) * min(1, x / (a + b))


def limits(crop, day, soil, et0):
    """-> (mm the crop can use without stress, mm the root zone holds)"""
    kc, root = crop_day(crop, day)
    p = min(0.8, max(0.1, CROPS[crop][3] + 0.04 * (5 - kc * et0)))
    held = SOILS[soil] * root
    return p * held, held


def advise(crop, sown_ago, last_ago, soil, past, ahead, dry_ago=None):
    """
    sown_ago, last_ago: whole days since sowing and since the last watering (None: never since sowing).
    dry_ago: the farmer says no rain fell on the plot up to this many days ago (None: count all rain).
    past: (et0, rain) of each day, oldest first, ending yesterday.  ahead: (et0, rain, chance) from today on.
    -> {"say": water | soon | wait | rain, "days": n or None, ...figures in mm}
    """
    if crop not in CROPS:
        return {"available": False, "reason": "no_crop"}
    if sown_ago < 0:
        return {"available": False, "reason": "not_sown"}
    if sown_ago / DAYS[crop] > LATE:
        return {"available": False, "reason": "near_harvest"}
    n = sown_ago if last_ago is None or last_ago > sown_ago else last_ago
    if n > min(MAX_BACK, len(past)):
        return {"available": False, "reason": "too_long"}
    lost = used = rained = 0.0
    fell = lambda i: 0 if dry_ago is not None and i >= dry_ago else past[-i][1]
    for i in range(n, 0, -1):                                   # the watering day itself up to yesterday
        et0, rain = past[-i][0], fell(i)
        use, rain = crop_day(crop, sown_ago - i)[0] * et0, 0 if rain < 0.2 * et0 else rain
        used, rained = used + use, rained + rain
        lost = min(limits(crop, sown_ago - i, soil, et0)[1], max(0.0, lost + use - rain))
    ok, held = limits(crop, sown_ago, soil, ahead[0][0])
    out = {"available": True, "lost": round(lost), "ok": round(ok), "used": round(used), "rain": round(rained), "since": n, "why": "", "sources": [SOURCE]}

    def days_left():                                            # as if no rain comes: a wrong forecast must not dry the crop
        x = lost
        for i, (et0, _, _) in enumerate(ahead):
            if x >= limits(crop, sown_ago + i, soil, et0)[0]:
                return i
            x += crop_day(crop, sown_ago + i)[0] * et0
        return None                                             # not within the forecast

    recent = sum(fell(i) for i in range(1, min(7, len(past)) + 1))
    coming = sum(r for _, r, c in ahead[:2] if c >= LIKELY)
    first = crop == "wheat" and 18 <= sown_ago <= 28 and n >= sown_ago - 10 and recent < 20
    if first or lost >= ok:
        out["why"] = "first" if first else ""
        if first:
            out["sources"] = [SOURCE, CRI_SOURCE]
        soaks = coming >= max(SOAK, 0.5 * lost) and lost < (ok + held) / 2        # enough rain, and the crop can bear a day or two
        return {**out, "say": "rain" if soaks else "water", "days": 0, "coming": round(coming)}
    dry = days_left()
    if dry is not None and dry <= 2:
        return {**out, "say": "rain" if coming >= max(SOAK, 0.5 * lost) else "soon", "days": dry, "coming": round(coming)}
    return {**out, "say": "wait", "days": dry, "horizon": len(ahead), "coming": round(coming)}
