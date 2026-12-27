"""
Joins official district yields, weather and irrigation into one table:

    ml/data/cache/yields.pkl     district x crop x season x year, quintals per acre of what the farmer sells
    ml/data/cache/features.pkl   the same rows with weather features (anomalies against the district's own past)

    python ml/build_dataset.py
"""
import json, sys
from concurrent.futures import ProcessPoolExecutor
from datetime import date
from pathlib import Path
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
sys.path[:0] = [str(ROOT), str(ROOT.parent / "api")]
from _lib import predict_core as core   # noqa: E402
from fetch_weather import cell          # noqa: E402

RAW, CACHE = ROOT / "data" / "raw", ROOT / "data" / "cache"
DES = {"Rice": "rice", "Wheat": "wheat", "Maize": "maize", "Cotton(Lint)": "cotton", "Groundnut": "groundnut", "Soyabean": "soybean",
       "Gram": "gram", "Rapeseed &Mustard": "mustard", "Arhar/Tur": "tur"}
UPAG = {"Rice": "rice", "Wheat": "wheat", "Maize": "maize", "Cotton": "cotton", "Groundnut": "groundnut", "Soybean": "soybean",
        "Gram": "gram", "Rapeseed & Mustard": "mustard", "Tur": "tur"}
IRR = {"Rice": "rice", "Wheat": "wheat", "Maize": "maize", "Cotton": "cotton", "Groundnut": "groundnut", "Soyabean": "soybean", "Gram": "gram",
       "Rapeseed and Mustard": "mustard", "Arhar(Tur)": "tur"}
SEASON = {"Autumn": "kharif", "Kharif": "kharif", "Winter": "kharif", "Rabi": "rabi", "Summer": "zaid"}
WINTER_IS_RABI = {"maize", "groundnut", "wheat", "gram", "mustard"}
MIN_AREA = 200           # hectares: below this, the "district yield" is a handful of fields


def season(crop, s):
    return "rabi" if s == "Winter" and crop in WINTER_IS_RABI else SEASON.get(s)


def load_yields():
    cols = ["yr", "state", "sc", "district", "dc", "crop", "season", "area", "prod"]

    def tidy(d, names, area, prod):
        d = d[d.crop_name.isin(names) & d.season.isin(SEASON)].dropna(subset=["district_code"]).copy()
        d["crop"], d["yr"] = d.crop_name.map(names), d.year.str[:4].astype(int)
        d["season"] = [season(c, s) for c, s in zip(d.crop, d.season)]
        d["area"], d["prod"] = d[area], d[prod]
        d = d.rename(columns={"state_name": "state", "state_code": "sc", "district_name": "district", "district_code": "dc"})
        d["dc"] = d.dc.astype(int)
        return d[cols].groupby(["yr", "state", "sc", "district", "dc", "crop", "season"], as_index=False)[["area", "prod"]].sum()
    des = tidy(pd.read_csv(RAW / "apy_des.csv"), DES, "area", "production")
    des.loc[des.crop == "cotton", "prod"] *= core.BALE_KG / 1000            # bales -> tonnes
    up = tidy(pd.read_csv(RAW / "apy_upag.csv"), UPAG, "area", "production")
    # UPAG adds 2023 and 2024. A series is extended only where the two sources agree on area for the years both
    # cover (UPAG's "Kharif" rice leaves out autumn and winter rice in some states).
    key = ["dc", "crop", "season"]
    both = des[des.yr >= 2018].merge(up, on=["yr"] + key, suffixes=("", "_u"))
    agree = (both.area_u / both.area).groupby([both[k] for k in key]).median().between(0.95, 1.05)
    add = up[up.yr > des.yr.max()].set_index(key)
    add = add[add.index.isin(agree[agree].index)].reset_index()
    y = pd.concat([des, add[cols]], ignore_index=True)
    print(f"rows: {len(des)} from DES 1997-{des.yr.max()}, {len(add)} added from UPAG to {up.yr.max()}")
    names = y.sort_values("yr").drop_duplicates("dc", keep="last").set_index("dc")[["district", "state"]]
    y["district"], y["state"] = y.dc.map(names.district), y.dc.map(names.state)
    n0 = len(y)
    y = y[(y.area >= MIN_AREA) & (y["prod"] > 0)].copy()
    print(f"dropped {n0 - len(y)} rows: under {MIN_AREA} ha or no production")
    y["kg_ha"] = y["prod"] / y.area * 1000
    med = y.groupby(key).kg_ha.transform("median")
    odd = ~(y.kg_ha / med).between(1 / 4, 4)
    print(f"dropped {odd.sum()} outliers: more than 4x away from the district's own median")
    y = y[~odd]
    same = y.sort_values("yr").groupby(key).kg_ha.diff().eq(0)
    print(f"note: {same.sum()} rows repeat the year before exactly (kept)")
    y["q"] = [core.q_per_acre(v, c) for v, c in zip(y.kg_ha, y.crop)]
    y = y[[(c, s) in core.SEASONS for c, s in zip(y.crop, y.season)]]
    return y.sort_values(key + ["yr"]).reset_index(drop=True)


def irrigated():
    i = pd.read_csv(RAW / "irrigated.csv", low_memory=False).dropna(subset=["district_code", "area"])
    i = i[i.crop_name.isin(IRR)]
    i["crop"], i["yr"], i["dc"] = i.crop_name.map(IRR), i.year.str[:4].astype(int), i.district_code.astype(int)
    i["season"] = [season(c, s) if isinstance(s, str) else None for c, s in zip(i.crop, i.season)]
    return i


def cell_features(args):
    """All seasons of one weather cell. -> {(crop, season, year): 24 numbers}"""
    c, lat = args
    w = pd.read_csv(RAW / "power" / f"{c[0]}_{c[1]}.csv").replace(-999, np.nan).interpolate(limit=5)
    base = date(1997, 1, 1).toordinal()
    v = list(zip(w.PRECTOTCORR, w.T2M_MAX, w.T2M_MIN, w.DOY))
    out = {}
    for (crop, s), (m, d, n, _) in core.SEASONS.items():
        for yr in range(1997, 2026):
            a = date(yr + (m <= 3), m, d).toordinal() - base         # crop year 1997 = July 1997 to June 1998
            part = v[a:a + n]
            if len(part) == n and not any(x != x for r in part for x in r):
                out[(crop, s, yr)] = core.stage_features(part, lat)
    return c, out


if __name__ == "__main__":
    y = load_yields()
    irr = irrigated()
    y.to_pickle(CACHE / "yields.pkl")
    print(y.groupby(["crop", "season"]).agg(rows=("q", "size"), districts=("dc", "nunique"), first=("yr", "min"), last=("yr", "max"),
                                            q_per_acre=("q", "median")).round(1).to_string())
    # irrigated share of each crop's area, from the land-use statistics (last five reported years)
    tot = y.groupby(["dc", "crop", "yr"]).area.sum()
    ia = irr.groupby(["dc", "crop", "yr"])["area"].sum()
    sh = (ia / tot).dropna()
    sh = sh[sh.between(0, 1.1)].clip(upper=1).reset_index(name="share").sort_values("yr").groupby(["dc", "crop"]).tail(5)
    sh = sh.groupby(["dc", "crop"]).share.median()
    sh.to_pickle(CACHE / "irrigated.pkl")
    print("irrigated share, median district:", sh.groupby("crop").median().round(2).to_dict())

    d = pd.read_csv(CACHE / "districts.csv").dropna(subset=["lat"])
    d["dc"] = d.district_code.astype(int)
    d["cell"] = [cell(a, b) for a, b in zip(d.lat, d.lon)]
    d = d[[(RAW / "power" / f"{c[0]}_{c[1]}.csv").exists() for c in d.cell]]
    cells = sorted(set(d.cell))
    with ProcessPoolExecutor(max_workers=6) as ex:
        feats = dict(ex.map(cell_features, [(c, c[0]) for c in cells], chunksize=8))
    where = d.set_index("dc").cell.to_dict()
    y = y[y.dc.isin(where)].copy()
    F = [feats[where[dc]].get((c, s, yr)) for dc, c, s, yr in zip(y.dc, y.crop, y.season, y.yr)]
    keep = [f is not None for f in F]
    print(f"{len(y) - sum(keep)} rows without a full season of weather")
    y = y[keep].reset_index(drop=True)
    names = [f"s{i + 1}_{n}" for i in range(4) for n in core.FEATURES]
    y[names] = np.array([f for f in F if f is not None])
    y.to_pickle(CACHE / "features.pkl")
    pd.to_pickle(feats, CACHE / "cell_features.pkl")
    print(len(y), "rows with weather,", len(cells), "cells")
    # ten random rows, checked against the raw files by re-reading them
    raw = pd.concat([pd.read_csv(RAW / "apy_des.csv")])
    raw["yr"] = raw.year.str[:4].astype(int)
    print("\nhand check: 10 random rows, raw file -> quintals per acre")
    for r in y[y.yr <= 2022].sample(10, random_state=11).itertuples():
        x = raw[(raw.district_code == r.dc) & (raw.yr == r.yr) & (raw.crop_name.map(DES) == r.crop) & raw.season.isin(SEASON)]
        x = x[[season(r.crop, s) == r.season for s in x.season]]
        print(f"  {r.district}, {r.crop} {r.season} {r.yr}: area {x.area.tolist()} production {x.production.tolist()} raw yield {x['yield'].tolist()} -> {r.q:.2f}")
