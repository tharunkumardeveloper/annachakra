"""
District yield forecasts: three simple baselines first, then ridge regression and gradient-boosted trees.

    python ml/train_yield.py      -> ml/data/cache/yield_results.json

Protocol, fixed before any test result was looked at:
  * target years up to 2014 train, 2015-2018 calibrate the ranges and pick the model type, 2019-2024 test once;
  * official yields arrive about two years late, so a forecast for year t may only use yields up to t-2;
  * the model predicts the percentage difference from the district's own trend, never the raw yield;
  * weather is compared with the district's own 1997-2014 normal; no area or production is ever a feature;
  * a model ships for a crop only if its test error is at least 5 % lower than the best baseline ON THE TEST YEARS.
"""
import json, sys, warnings
from pathlib import Path
import lightgbm as lgb
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
sys.path[:0] = [str(ROOT), str(ROOT.parent / "api")]
from _lib import predict_core as core   # noqa: E402
warnings.filterwarnings("ignore")

CACHE = ROOT / "data" / "cache"
LAG, MIN_HIST = 2, 8
TRAIN_TO, CAL, TEST = 2014, (2015, 2018), (2019, 2024)
NEED = 0.05                                             # a model must beat the best baseline by this much
WX = [f"s{i + 1}_{n}" for i in range(4) for n in core.FEATURES]
FEATS = [f"z_{c}" for c in WX] + [f"dryland_{c}" for c in WX if c.endswith(("rain", "dry", "need"))] + ["irr", "recent", "last"]


def frame():
    """One row per forecast that could have been made: baselines, features, target."""
    y = pd.read_pickle(CACHE / "features.pkl")
    irr = pd.read_pickle(CACHE / "irrigated.pkl")
    norm = y[y.yr <= TRAIN_TO].groupby(["dc", "crop", "season"])[WX].agg(["mean", "std"])
    rows = []
    for key, g in y.groupby(["dc", "crop", "season"], sort=False):
        if key not in norm.index:
            continue
        mu, sd = norm.loc[key].xs("mean", level=1).values, norm.loc[key].xs("std", level=1).values
        hist = list(zip(g.yr, g.q))
        share = float(irr.get(key[:2], np.nan))
        W = g[WX].values
        for i, (t, q) in enumerate(hist):
            h = [x for x in hist if x[0] <= t - LAG]
            if len(h) < MIN_HIST or h[-1][0] < t - LAG - 2:
                continue
            z = np.clip((W[i] - mu) / np.where(sd > 1e-6, sd, 1), -4, 4)
            z[np.isnan(z)] = 0
            tr = core.trend(h, t)
            rows.append((*key, t, q, core.last_year(h), core.five_year(h), tr, core.spread(h), share, *z))
    f = pd.DataFrame(rows, columns=["dc", "crop", "season", "yr", "q", "last_year", "five_year", "trend", "sig", "irr"] + [f"z_{c}" for c in WX])
    med = f.groupby("crop").irr.transform("median")
    f["irr"] = f.irr.fillna(med).fillna(0.5)
    for c in WX:
        if f"dryland_{c}" in FEATS:
            f[f"dryland_{c}"] = f[f"z_{c}"] * (1 - f.irr)
    f["recent"], f["last"] = f.five_year / f.trend - 1, f.last_year / f.trend - 1
    f["target"] = f.q / f.trend - 1
    return f


class Ridge:
    """Closed form, so the shipped version is a dot product."""
    def __init__(self, lam): self.lam = lam

    def fit(self, X, y):
        self.mu, self.sd = X.mean(0), X.std(0) + 1e-9
        Z = (X - self.mu) / self.sd
        self.b0 = y.mean()
        self.w = np.linalg.solve(Z.T @ Z + self.lam * len(Z) * np.eye(Z.shape[1]), Z.T @ (y - self.b0))
        return self

    def predict(self, X): return self.b0 + ((X - self.mu) / self.sd) @ self.w


class Trees:
    def __init__(self, leaves): self.leaves = leaves

    def fit(self, X, y):
        self.m = lgb.LGBMRegressor(objective="mae", n_estimators=250, learning_rate=0.03, num_leaves=self.leaves, min_child_samples=60,
                                   subsample=0.8, subsample_freq=1, colsample_bytree=0.6, reg_lambda=5, random_state=0, n_jobs=4, verbose=-1).fit(X, y)
        return self

    def predict(self, X): return self.m.predict(X)


MODELS = {"ridge": [lambda l=l: Ridge(l) for l in (0.03, 0.3, 3.0)], "trees": [lambda n=n: Trees(n) for n in (7, 15)]}


def mae(a, b): return float(np.mean(np.abs(np.asarray(a) - np.asarray(b))))


def tune(tr, make):
    """Pick a setting with two forward-in-time folds inside the training years."""
    best = None
    for k, mk in enumerate(make):
        e = []
        for cut in (2010, 2012):
            a, b = tr[tr.yr <= cut], tr[(tr.yr > cut) & (tr.yr <= cut + 2)]
            if len(a) < 200 or len(b) < 50:
                continue
            p = mk().fit(a[FEATS].values, a.target.clip(-.6, .6).values).predict(b[FEATS].values)
            e.append(mae(b.q, b.trend * (1 + p)))
        s = np.mean(e) if e else np.inf
        if best is None or s < best[0]:
            best = (s, k)
    return make[best[1]], best[1]


if __name__ == "__main__":
    f = frame()
    f.to_pickle(CACHE / "frame.pkl")
    out = {}
    for (crop, season), g in f.groupby(["crop", "season"]):
        tr, ca, te = g[g.yr <= TRAIN_TO], g[g.yr.between(*CAL)], g[g.yr.between(*TEST)]
        if te.dc.nunique() < 15 or len(ca) < 100:
            print(f"skip {crop} {season}: {te.dc.nunique()} test districts")
            continue
        base_ca = {b: mae(ca.q, ca[b]) for b in core.BASELINES}
        base_te = {b: mae(te.q, te[b]) for b in core.BASELINES}
        use_base = min(base_ca, key=base_ca.get)                     # the baseline we would ship: chosen before the test years
        cand = {}
        for name, make in MODELS.items() if len(tr) >= 400 else ():       # too few rows to learn from: baseline only
            mk, setting = tune(tr, make)
            m = mk().fit(tr[FEATS].values, tr.target.clip(-.6, .6).values)
            cand[name] = (mae(ca.q, ca.trend * (1 + m.predict(ca[FEATS].values))), m, mk, setting)
        name = min(cand, key=lambda k: cand[k][0]) if cand else None
        _, m, mk, setting = cand[name] if cand else (0, None, None, None)
        dev = m.predict(te[FEATS].values) if cand else te[use_base].values / te.trend.values - 1
        e_model, e_best = mae(te.q, te.trend * (1 + dev)), min(base_te.values())
        ships = bool(cand) and e_model <= (1 - NEED) * e_best
        pc = ca.trend * (1 + m.predict(ca[FEATS].values)) if ships else ca[use_base]
        pt = te.trend * (1 + dev) if ships else te[use_base]
        r = ((ca.q / pc - 1) / ca.sig).values
        r = r - np.median(r)                                          # the middle of the range is the tested forecast itself
        lo, hi = np.quantile(r, [0.10, 0.90])
        cover = float(((te.q >= pt * (1 + lo * te.sig)) & (te.q <= pt * (1 + hi * te.sig))).mean())
        actual = te.target.values
        out[f"{crop}|{season}"] = {
            "crop": crop, "season": season, "districts": int(te.dc.nunique()), "n_train": len(tr), "n_test": len(te), "test_years": list(TEST),
            "baselines": {k: round(v, 3) for k, v in base_te.items()}, "best_baseline": min(base_te, key=base_te.get), "best_baseline_mae": round(e_best, 3),
            "shipped_baseline": use_base, "shipped_baseline_mae": round(base_te[use_base], 3),
            "model": name, "setting": setting, "model_mae": round(e_model, 3) if cand else None, "gain_pct": round((1 - e_model / e_best) * 100, 1) if cand else None,
            "ships": bool(ships), "mae": round(mae(te.q, pt), 3), "mae_pct": round(mae(te.q, pt) / te.q.mean() * 100, 1), "mean_yield": round(te.q.mean(), 2),
            "r2_anomaly": None if not cand else round(1 - float(((actual - dev) ** 2).sum() / ((actual - actual.mean()) ** 2).sum()), 3), "coverage": round(cover * 100, 1)}
    json.dump(out, open(CACHE / "yield_results.json", "w"), indent=1)
    t = pd.DataFrame(out.values())
    print(t[["crop", "season", "districts", "n_test", "mean_yield", "best_baseline", "best_baseline_mae", "model", "model_mae", "gain_pct", "ships", "mae", "mae_pct",
             "r2_anomaly", "coverage"]].to_string(index=False))
