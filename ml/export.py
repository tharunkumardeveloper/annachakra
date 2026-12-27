"""
Writes what the app ships: api/_model/predict/{districts,yields,prices,costs}.json, from everything measured so far.

    python ml/export.py
"""
import json, sys
from pathlib import Path
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
sys.path[:0] = [str(ROOT), str(ROOT.parent / "api")]
from _lib import predict_core as core   # noqa: E402
import train_price                       # noqa: E402

RAW, CACHE, OUT = ROOT / "data" / "raw", ROOT / "data" / "cache", ROOT.parent / "api" / "_model" / "predict"
QS = np.arange(0.05, 0.951, 0.05)
KEEP_YEARS = 15

# Government cost and support price, Rs per quintal. Cost = A2+FL: all paid-out costs plus unpaid family labour.
# Every row is checked below: (MSP - cost) / cost must equal the margin the release prints.
KHARIF = ("Kharif 2026-27", "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2260617")
RABI = ("Rabi 2027-28", "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2316941")
PIB = {"rice": (2441, 1627, 50, KHARIF), "maize": (2410, 1544, 56, KHARIF), "tur": (8450, 5496, 54, KHARIF), "groundnut": (7517, 5011, 50, KHARIF),
       "soybean": (5708, 3805, 50, KHARIF), "cotton": (8267, 5511, 50, KHARIF), "wheat": (2610, 1264, 106, RABI), "gram": (5958, 3751, 59, RABI),
       "mustard": (6613, 3367, 96, RABI)}
SURVEY = {"Paddy": "rice", "Wheat": "wheat", "Maize": "maize", "Cotton": "cotton", "Groundnut": "groundnut", "Soyabean": "soybean", "Gram": "gram",
          "Tur (Arhar)": "tur", "Rapeseed & Mustard (Toria/Taramira)": "mustard"}


def costs(y):
    """
    Cost per acre by state = the Cost of Cultivation survey's A2+FL per hectare (mean of 2019-20 to 2021-22), brought to
    today with (this season's all-India cost per quintal) / (the survey's all-India cost per quintal). States the
    survey does not visit get the all-India figure, and the app says so.
    """
    c = pd.read_csv(RAW / "cost.csv")
    c["yr"], c["crop"] = c.year.str[:4].astype(int), c.crop_name.map(SURVEY)
    c = c[c.crop.notna() & c.yr.between(2019, 2021)].copy()
    c["ha"] = c.cul_cost_a2 + c.opr_cost_hmn_lab_family
    c["q"] = c.ha * c.main_product_value / (c.main_product_value + c.by_product_value) / c.derived_yield
    grown = y[y.yr.between(2019, 2021)].groupby(["crop", "state"])[["prod", "area"]].sum()
    c["prod"] = [grown["prod"].get((a, b), 0) for a, b in zip(c.crop, c.state_name)]
    c["area"] = [grown["area"].get((a, b), 0) for a, b in zip(c.crop, c.state_name)]
    out = {}
    for crop, g in c.dropna(subset=["ha", "q"]).groupby("crop"):
        msp, cost, margin, src = PIB[crop]
        assert round((msp - cost) / cost * 100) == margin, f"{crop}: the PIB row does not add up"
        idx = cost / float((g.q * g["prod"]).sum() / g["prod"].sum())
        acre = lambda ha: int(round(ha * idx / core.ACRES_PER_HA, -2))
        out[crop] = {"msp": msp, "cost_q": cost, "season": src[0], "url": src[1], "index": round(idx, 3),
                     "india": acre((g.ha * g.area).sum() / g.area.sum()), "states": {s: acre(v) for s, v in g.groupby("state_name").ha.mean().items()}}
    return out


def link(y, p):
    """Do prices rise when a state's harvest is poor? Correlation of the yield surprise with the price move over the season."""
    s = y[y.yr >= 2010].groupby(["crop", "season", "state", "yr"])[["prod", "area"]].sum()
    s["v"] = s["prod"] / s["area"]
    s = s.reset_index()
    rows = []
    for (crop, season, st), g in s.groupby(["crop", "season", "state"]):
        g = g.set_index("yr").v
        m, _, n, _ = core.SEASONS[(crop, season)]
        for yr in range(2021, 2025):
            past = [g.get(k) for k in range(yr - 5, yr) if g.get(k)]
            if len(past) < 4 or not g.get(yr):
                continue
            sow = (yr + (m <= 3)) * 12 + m - 1
            x = p[(p.crop == crop) & (p.state == st) & (p.t == sow) & (p.h == min(round(n / 30.4), 8))]
            if len(x):
                rows.append((crop, g[yr] / np.mean(past) - 1, float(x.lr.iloc[0])))
    d = pd.DataFrame(rows, columns=["crop", "yield_dev", "lr"])
    d["lr"] -= d.groupby("crop").lr.transform("mean")
    r = float(np.corrcoef(d.yield_dev.clip(-.5, .5), d.lr)[0, 1])
    sure = abs(r) > 1.96 / np.sqrt(len(d))
    print(f"yield-price link: r = {r:+.2f} on {len(d)} state-seasons -> {'used' if sure and r < 0 else 'not clear, 0 used'}")
    return round(r, 2) if sure and r < 0 else 0.0


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    y, f = pd.read_pickle(CACHE / "yields.pkl"), pd.read_pickle(CACHE / "frame.pkl")
    res, pres = json.load(open(CACHE / "yield_results.json")), json.load(open(CACHE / "price_results.json"))
    irr = pd.read_pickle(CACHE / "irrigated.pkl")
    assert not any(r["ships"] for r in res.values()), "a model earned its place: export it (none did when this was written)"

    # Yields: the last 15 years of every series, and how far off the shipped baseline was in 2015-2024
    crops, series, names = {}, {}, y.drop_duplicates("dc").set_index("dc")
    for key, r in res.items():
        crop, season = key.split("|")
        g = f[(f.crop == crop) & (f.season == season) & f.yr.between(2015, 2024)]
        z = (g.q / g[r["shipped_baseline"]] - 1) / g.sig
        crops[key] = {"method": "baseline", "baseline": r["shipped_baseline"], "z": [round(float(v), 3) for v in np.quantile(z - np.median(z), QS)],
                      "mae": r["mae"], "mae_pct": r["mae_pct"], "coverage": r["coverage"]}
        for dc, h in y[(y.crop == crop) & (y.season == season)].groupby("dc"):
            if len(h) >= 8 and h.yr.max() >= 2020:
                h = h.tail(KEEP_YEARS)
                a = int(h.tail(3).area.mean())
                series.setdefault(str(dc), {})[key] = {"y": h.yr.tolist(), "q": [round(v, 2) for v in h.q], "ha": a}
    irrig = {}
    for (dc, crop), v in irr.items():
        if str(dc) in series:
            irrig.setdefault(str(dc), {})[crop] = round(float(v), 2)
    where = pd.read_csv(CACHE / "districts.csv").set_index("district_code")
    dist = [{"id": int(k), "name": names.district[int(k)], "state": names.state[int(k)],
             "lat": round(float(where.lat[int(k)]), 2), "lon": round(float(where.lon[int(k)]), 2)}
            for k in series if int(k) in where.index and where.lat[int(k)] == where.lat[int(k)]]
    dist.sort(key=lambda d: (d["state"], d["name"]))
    ids = {str(d["id"]) for d in dist}

    # Prices: how far prices moved over 1 to 8 months, for every state, 2021 to 2026
    p, m = pd.read_pickle(CACHE / "price_pairs.pkl"), pd.read_pickle(CACHE / "prices_month.pkl")
    lk = link(y, p)
    prices = {"link": lk, "data_to": m.ym.max(), "crops": {}}
    for crop, r in pres.items():
        g = p[(p.crop == crop) & (p.state != "India")]
        last = m[m.crop == crop].sort_values("ym").groupby("state").tail(1)
        prices["crops"][crop] = {"method": "model" if r["ships"] else "baseline", "coverage": r["coverage"], "mae_pct": r["mae_pct"],
                                 "ratio": {str(h): [round(float(np.exp(v)), 3) for v in np.quantile(x.lr - x.lr.median(), QS)] for h, x in g.groupby("h")},
                                 "last": {s: [int(v), t] for s, v, t in zip(last.state, last["median"], last.ym)}}

    def dump(name, obj):
        t = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
        (OUT / name).write_text(t, encoding="utf-8")
        print(f"{name}: {len(t) // 1024} kB")
    dump("districts.json", dist)
    dump("yields.json", {"data_to": int(y.yr.max()), "crops": crops, "series": {k: v for k, v in series.items() if k in ids}, "irrigated": {k: v for k, v in irrig.items() if k in ids}})
    dump("prices.json", prices)
    dump("costs.json", costs(y))
    print(len(dist), "districts,", sum(len(v) for v in series.values()), "district-crop series")
