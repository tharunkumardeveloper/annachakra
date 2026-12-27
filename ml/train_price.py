"""
Price at harvest = today's price x a ratio learned from past years (state x crop x month).

    python ml/train_price.py      -> ml/data/cache/price_results.json, price_table.json

History: Agmarknet via the India Data Portal, January 2021 to May 2026. Target years up to 2024 train; months from
January 2025 on test, once. The rule to beat is "the price stays the same as today".
"""
import json, sys
from pathlib import Path
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
sys.path[:0] = [str(ROOT.parent / "api")]
from _lib import paddy, predict_core as core   # noqa: E402
CACHE = ROOT / "data" / "cache"
RAW = ROOT / "data" / "raw" / "prices"
NAMES = {"Paddy(Dhan)(Common)": "rice", "Paddy(Common)": "rice", "Wheat": "wheat", "Maize": "maize", "Cotton": "cotton", "Groundnut": "groundnut",
         "Soyabean": "soybean", "Bengal Gram(Gram)(Whole)": "gram", "Mustard": "mustard", "Arhar (Tur/Red Gram)(Whole)": "tur", "Red Gram/Arhar/Tur(Whole)": "tur"}
OLD = ["id", "date", "state", "sc", "district", "dc", "market", "mc", "lat", "lon", "type", "commodity", "variety", "origin", "arr", "au", "min", "max", "modal", "unit"]
NEW = ["id", "date", "state", "sc", "district", "dc", "market", "mc", "cat", "est", "lat", "lon", "commodity", "cid", "variety", "grade", "arr", "au", "min", "max", "modal", "unit"]
SPLIT, HMAX, NEED = "2025-01", 8, 0.05


def monthly():
    f = CACHE / "prices_month.pkl"
    if f.exists():
        return pd.read_pickle(f)
    use = ["date", "state", "mc", "commodity", "variety", "modal", "unit"]
    p = pd.concat([pd.read_csv(x, names=OLD if x.name.startswith("old") else NEW, usecols=use, dtype=str) for x in sorted(RAW.glob("*.csv"))])
    p = p[p.commodity.isin(NAMES) & p.unit.str.contains("uintal", na=False)]
    p["crop"], p["modal"], p["ym"] = p.commodity.map(NAMES), pd.to_numeric(p.modal, errors="coerce"), p.date.str[:7]
    p = p.dropna(subset=["modal"])
    mid = p.groupby("crop").modal.transform("median")
    n = len(p)
    p = p[(p.modal / mid).between(0.25, 4)]                       # Rs per kg typed as Rs per quintal, and the like
    print(f"dropped {n - len(p)} of {n} price rows as typing errors")
    # Common paddy only (see api/_lib/paddy.py): named premium types go, then every state-month that is still too dear
    rice = p.crop == "rice"
    bad = rice & p.variety.map({v: paddy.premium(v) for v in p.variety.unique()}).astype(bool)
    print(f"paddy: dropped {bad.sum()} of {rice.sum()} rows as premium varieties")
    p = p[~bad]
    r = p[p.crop == "rice"].groupby(["state", "ym", "mc"]).modal.median().groupby(["state", "ym"]).median()
    dear = {k for k, v in r.items() if not paddy.believable(v, k[1])}
    print(f"paddy: {len(dear)} of {len(r)} state-months are not clean:", pd.Series([k[0] for k in dear]).value_counts().to_dict())
    p = p[(p.crop != "rice") | ~pd.Series(list(zip(p.state, p.ym)), index=p.index).isin(dear)]
    # one vote per market, so a mandi that reports every day does not outweigh the rest
    m = p.groupby(["crop", "state", "ym", "mc"]).modal.median().groupby(["crop", "state", "ym"]).agg(["median", "size"]).reset_index()
    ind = p.groupby(["crop", "ym", "mc"]).modal.median().groupby(["crop", "ym"]).agg(["median", "size"]).reset_index()
    ind["state"] = "India"
    m = pd.concat([m[m["size"] >= 3], ind])
    m.to_pickle(f)
    return m


def pairs(m):
    """Every (now, h months later) pair of one crop in one state."""
    m = m.copy()
    m["t"] = m.ym.str[:4].astype(int) * 12 + m.ym.str[5:].astype(int) - 1
    out = []
    for h in range(1, HMAX + 1):
        b = m[["crop", "state", "t", "median"]].rename(columns={"median": "then"})
        b["t"] -= h
        x = m.merge(b, on=["crop", "state", "t"])
        x["h"], x["to"] = h, (x.t + h) % 12 + 1
        x["ym_to"] = [f"{(t + h) // 12}-{(t + h) % 12 + 1:02d}" for t in x.t]
        out.append(x)
    p = pd.concat(out)
    p["lr"] = np.log(p.then / p["median"])
    return p


def fit(p):
    """
    Seasonal log ratio for crop x month now x months ahead: the national median, moved towards the state's own
    median as far as the number of years behind it allows. Shrunk towards 0 (no change) as well: k = 2 years.
    """
    nat = p[p.state == "India"].groupby(["crop", "to", "h"]).lr.agg(["median", "size"])
    st = p[p.state != "India"].groupby(["crop", "state", "to", "h"]).lr.agg(["median", "size"])
    nat["r"] = nat["median"] * nat["size"] / (nat["size"] + 2)
    return nat, st


def predict(tabs, x):
    nat, st = tabs
    n = nat.r.reindex(pd.MultiIndex.from_frame(x[["crop", "to", "h"]])).fillna(0).values
    s = st.reindex(pd.MultiIndex.from_frame(x[["crop", "state", "to", "h"]]))
    k = s["size"].fillna(0).values
    return (n * 3 + s["median"].fillna(0).values * k) / (3 + k)


if __name__ == "__main__":
    m = monthly()
    p = pairs(m)
    tr, te = p[p.ym_to < SPLIT], p[(p.ym_to >= SPLIT) & (p.state != "India")]
    tabs = fit(tr)
    # honest residuals for the ranges: each past year predicted without itself
    cv = []
    for yr in range(2022, 2025):
        a, b = tr[~tr.ym_to.str.startswith(str(yr))], tr[tr.ym_to.str.startswith(str(yr)) & (tr.state != "India")]
        cv.append(b.assign(pred=predict(fit(a), b)))
    cv = pd.concat(cv)
    te = te.assign(pred=predict(tabs, te))
    res, table = {}, {}
    for crop, g in te.groupby("crop"):
        c = cv[cv.crop == crop]
        naive, model = float((g.then - g["median"]).abs().mean()), float((g.then - g["median"] * np.exp(g.pred)).abs().mean())
        # picked on the training years only, then judged on the test years
        cv_gain = 1 - float((c.then - c["median"] * np.exp(c.pred)).abs().mean() / (c.then - c["median"]).abs().mean())
        ships = model <= (1 - NEED) * naive and cv_gain > 0
        cp = c.pred if ships else 0 * c.pred
        hit = []
        for h, gh in g.groupby("h"):
            r = (c.lr - cp)[c.h == h]
            r = r - r.median()                          # the middle of the range is the tested rule itself
            lo, hi = np.quantile(r, [.1, .9])
            e = gh.lr.values - (gh.pred.values if ships else 0)
            hit += list((e >= lo) & (e <= hi))
        res[crop] = {"crop": crop, "states": int(g.state.nunique()), "n_test": len(g), "test_from": SPLIT, "test_to": p.ym_to.max(),
                     "naive_mae": round(naive), "model_mae": round(model), "gain_pct": round((1 - model / naive) * 100, 1), "ships": bool(ships),
                     "mae": round(model if ships else naive), "mae_pct": round((model if ships else naive) / g.then.mean() * 100, 1), "coverage": round(float(np.mean(hit)) * 100, 1)}
    json.dump(res, open(CACHE / "price_results.json", "w"), indent=1)
    print(pd.DataFrame(res.values()).to_string(index=False))
    p.to_pickle(CACHE / "price_pairs.pkl")
