"""
Pure functions behind the harvest and price forecasts: no network, no clock, no files. The training scripts
in ml/ import this same module, so the numbers a model was trained on and the numbers the app computes can
never drift apart.

Rules this file keeps (see CLAUDE.md):
  * yields are quintals of what the farmer SELLS (paddy, not rice; seed cotton, not lint) per acre;
  * a forecast is always a range with low <= likely <= high;
  * cost per acre does not shrink when the harvest does.
"""
import math

ACRES_PER_HA = 2.4711
KG_PER_QUINTAL = 100
# What the government statistics count -> what is sold at the mandi (sources in ml/DATA.md)
PADDY_TO_RICE = 0.67        # 100 kg paddy gives 67 kg raw rice (Tariff Commission norm, CAG report 31 of 2015)
KAPAS_TO_LINT = 0.36        # average ginning out-turn in India (ITMF 2013). High end, so kapas is understated, not oversold
BALE_KG = 170               # DES counts cotton in bales of 170 kg although its unit column says tonnes
SOLD_AS = {"rice": 1 / PADDY_TO_RICE, "cotton": 1 / KAPAS_TO_LINT}


def q_per_acre(kg_per_ha, crop=""):
    """Official yield in kg/ha -> quintals per acre of the product the farmer sells. The only place units change."""
    return kg_per_ha / KG_PER_QUINTAL / ACRES_PER_HA * SOLD_AS.get(crop, 1.0)


# ── Seasons ──────────────────────────────────────────────────────────────────
# (crop, season) -> (usual sowing month, day, days to harvest, months in which sowing is normal)
# All-India norms, rounded: used to line weather up with crop stages, never shown as advice for one village.
SEASONS = {
    ("rice", "kharif"): (7, 1, 120, (6, 7, 8)), ("rice", "rabi"): (12, 1, 130, (11, 12)), ("rice", "zaid"): (1, 25, 115, (1, 2)),
    ("wheat", "rabi"): (11, 15, 130, (10, 11, 12)),
    ("maize", "kharif"): (6, 25, 100, (6, 7, 8)), ("maize", "rabi"): (11, 1, 130, (10, 11, 12)), ("maize", "zaid"): (2, 10, 100, (1, 2, 3)),
    ("cotton", "kharif"): (6, 15, 170, (4, 5, 6, 7)),
    ("groundnut", "kharif"): (6, 25, 115, (6, 7)), ("groundnut", "rabi"): (11, 15, 120, (10, 11, 12)), ("groundnut", "zaid"): (2, 1, 115, (1, 2, 3)),
    ("soybean", "kharif"): (6, 25, 100, (6, 7)),
    ("gram", "rabi"): (10, 25, 120, (10, 11, 12)),
    ("mustard", "rabi"): (10, 20, 125, (9, 10, 11)),
    ("tur", "kharif"): (6, 25, 180, (6, 7)),
}
CROPS = sorted({c for c, _ in SEASONS})
STAGE_CUTS = (0.0, 0.25, 0.55, 0.85, 1.0)      # early growth, growth, flowering and filling, ripening


def season_of(month):
    """The season a sowing month belongs to."""
    return "kharif" if 4 <= month <= 8 else "rabi" if month >= 9 else "zaid"


def season_for(crop, month):
    """The season of this crop that is sown in this month, or None when nobody sows it then."""
    for (c, s), (_, _, _, months) in SEASONS.items():
        if c == crop and month in months:
            return s
    return None


# ── Weather features ─────────────────────────────────────────────────────────
def et0(tmax, tmin, lat, doy):
    """Water demand in mm/day from temperature alone (Hargreaves 1985, as in FAO-56 eq. 52)."""
    phi, d = math.radians(lat), 0.409 * math.sin(2 * math.pi / 365 * doy - 1.39)
    ws = math.acos(max(-1.0, min(1.0, -math.tan(phi) * math.tan(d))))
    ra = 37.586 * (1 + 0.033 * math.cos(2 * math.pi / 365 * doy)) * (ws * math.sin(phi) * math.sin(d) + math.cos(phi) * math.cos(d) * math.sin(ws))
    return max(0.0, 0.0023 * 0.408 * ra * ((tmax + tmin) / 2 + 17.8) * math.sqrt(max(0.0, tmax - tmin)))


FEATURES = ("rain", "dry", "heavy", "heat", "temp", "need")


def stage_features(days, lat):
    """
    days: list of (rain_mm, tmax, tmin, day_of_year) from sowing to harvest, in order.
    -> 4 stages x (rain mm, longest dry spell, days of 50 mm or more, days of 35 C or more, mean temperature, water demand mm)
    """
    n, out = len(days), []
    for a, b in zip(STAGE_CUTS, STAGE_CUTS[1:]):
        part = days[int(round(a * n)):int(round(b * n))] or days[-1:]
        run = worst = 0
        for r, *_ in part:
            run = run + 1 if r < 2.5 else 0
            worst = max(worst, run)
        out += [sum(d[0] for d in part), worst, sum(d[0] >= 50 for d in part), sum(d[1] >= 35 for d in part),
                sum((d[1] + d[2]) / 2 for d in part) / len(part), sum(et0(d[1], d[2], lat, d[3]) for d in part)]
    return out


# ── Yield baselines ──────────────────────────────────────────────────────────
def last_year(hist):
    return hist[-1][1]


def five_year(hist):
    v = [y for _, y in hist[-5:]]
    return sum(v) / len(v)


TREND_YEARS, TREND_CAP = 15, 0.10


def trend(hist, year):
    """
    Straight line through the last 15 years, read at `year`. The line may move at most 10 % away from the
    five-year average: beyond the data a trend is a hope, not a fact.
    """
    h = hist[-TREND_YEARS:]
    base = five_year(hist)
    if len(h) < 6:
        return base
    mx, my = sum(y for y, _ in h) / len(h), sum(v for _, v in h) / len(h)
    sxx = sum((y - mx) ** 2 for y, _ in h)
    v = my + (sum((y - mx) * (v - my) for y, v in h) / sxx) * (year - mx)
    return min(max(v, base * (1 - TREND_CAP)), base * (1 + TREND_CAP))


BASELINES = {"last_year": lambda h, y: last_year(h), "five_year": lambda h, y: five_year(h), "trend": trend}


def spread(hist, usual=0.20, weight=8):
    """How much this district's yield moves from year to year (0.2 = 20 %), pulled towards a usual value when its record is short."""
    h, m = hist[-TREND_YEARS:], five_year(hist)
    dev = [v / m - 1 for _, v in h]
    mean = sum(dev) / len(dev)
    return math.sqrt((sum((d - mean) ** 2 for d in dev) + weight * usual ** 2) / (len(dev) + weight))


# ── Ranges ───────────────────────────────────────────────────────────────────
def ordered(low, likely, high, nd=1):
    """Rounded, never negative, and always low <= likely <= high."""
    a, b, c = sorted((max(0.0, low), max(0.0, likely), max(0.0, high)))
    m = min(max(max(0.0, likely), a), c)
    return round(a, nd), round(m, nd), round(c, nd)


def quantile(xs, q):
    s = sorted(xs)
    if not s:
        raise ValueError("no values")
    p = (len(s) - 1) * q
    i = int(p)
    return s[i] if i + 1 >= len(s) else s[i] + (s[i + 1] - s[i]) * (p - i)


def personal(rng, last_yield, past=None):
    """
    Shift a forecast part of the way towards what this farmer actually harvested last season.
    The farmer's own field tells us something, but one harvest is one year's luck, so it gets a weight of 0.4:
        factor = 1 + 0.4 * (last_yield / district_yield - 1), kept between 0.6 and 1.5
    """
    ref = past or rng[1]
    if not last_yield or ref <= 0:
        return rng, 1.0
    f = min(1.5, max(0.6, 1 + 0.4 * (last_yield / ref - 1)))
    return ordered(*(v * f for v in rng)), round(f, 3)


# ── Profit ───────────────────────────────────────────────────────────────────
def simulate(yields, prices, cost_per_acre, n=2000, link=0.0, seed=7):
    """
    n pairs of (yield, price) drawn from their ranges -> sorted profits per acre.

    yields, prices: 19 evenly spaced quantiles (5 % .. 95 %).
    link: correlation between the two draws (a Gaussian copula). In a bad year for a whole state prices tend to
    rise, which softens the loss; the value comes from the data (ml/train_price.py) and is 0 where it is unclear.
    cost_per_acre is fixed: seed, labour and fertilizer are spent before the harvest is known.
    """
    import random
    rnd, out = random.Random(seed), []
    phi = lambda z: 0.5 * (1 + math.erf(z / math.sqrt(2)))

    def pick(qs, u):
        p = min(max((u - 0.05) / 0.05, 0.0), len(qs) - 1)
        i = min(int(p), len(qs) - 2)
        return qs[i] + (qs[i + 1] - qs[i]) * (p - i)
    k = math.sqrt(max(0.0, 1 - link * link))
    for _ in range(n):
        a, b = rnd.gauss(0, 1), rnd.gauss(0, 1)
        out.append(pick(yields, phi(a)) * pick(prices, phi(link * a + k * b)) - cost_per_acre)
    out.sort()
    return out


def summary(profits):
    """The figures a card shows. Crops are ranked by `poor`: what is left in the worst year out of four."""
    loss = sum(p < 0 for p in profits) / len(profits)
    return {"low": round(quantile(profits, 0.10)), "poor": round(quantile(profits, 0.25)), "likely": round(quantile(profits, 0.5)),
            "high": round(quantile(profits, 0.90)), "loss_in_10": round(loss * 10), "loss_share": round(loss, 3)}


# ── Checking an AI explanation ───────────────────────────────────────────────
def numbers_in(text):
    """Every number in a text, with Indian commas and Indian-script digits understood."""
    import re, unicodedata
    t = "".join(str(unicodedata.digit(c)) if c.isdigit() and not c.isascii() else c for c in str(text))
    return [float(x.replace(",", "")) for x in re.findall(r"\d[\d,]*(?:\.\d+)?", t)]


def only_known_numbers(text, facts):
    """True when the text contains no number that is missing from the facts it was given."""
    known = set()

    def walk(v):
        if isinstance(v, dict):
            for x in v.values(): walk(x)
        elif isinstance(v, (list, tuple)):
            for x in v: walk(x)
        elif isinstance(v, bool) or v is None:
            return
        elif isinstance(v, (int, float)):
            known.add(round(abs(float(v)), 3))
        else:
            known.update(numbers_in(v))
    walk(facts)
    return all(round(n, 3) in known for n in numbers_in(text))
