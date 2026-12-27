"""Writes frontend/public/prediction_accuracy.json, the page judges and farmers can read. Never edit that file by hand."""
import json
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent
C = ROOT / "data" / "cache"
Y, P = json.load(open(C / "yield_results.json")), json.load(open(C / "price_results.json"))
KEYS = ("crop", "season", "districts", "n_test", "mean_yield", "best_baseline", "best_baseline_mae", "shipped_baseline", "model", "model_mae", "gain_pct", "ships",
        "mae", "mae_pct", "r2_anomaly", "coverage")
out = {
    "date": date.today().isoformat(), "test_years": [2019, 2024], "train_years": [1997, 2014], "data_to": json.load(open(ROOT.parent / "api" / "_model" / "predict" / "yields.json"))["data_to"], "range_target": 80, "must_beat_pct": 5,
    "yields": [{k: r[k] for k in KEYS} for r in sorted(Y.values(), key=lambda r: r["mae_pct"])],
    "yield_models_shipped": sum(r["ships"] for r in Y.values()),
    "prices": sorted(P.values(), key=lambda r: r["mae_pct"]), "price_models_shipped": sum(r["ships"] for r in P.values()),
    "n_yield_tests": sum(r["n_test"] for r in Y.values()), "n_price_tests": sum(r["n_test"] for r in P.values()),
    "sources": [{"name": "District yields: DES and UPAg, Ministry of Agriculture, via India Data Portal", "url": "https://ckandev.indiadataportal.com/dataset/area-production-yield-apy"},
                {"name": "Mandi prices: Agmarknet, via India Data Portal", "url": "https://ckandev.indiadataportal.com/dataset/agriculture-marketing"},
                {"name": "Weather: NASA POWER", "url": "https://power.larc.nasa.gov/"}],
    "script": "https://github.com/tharunkumardeveloper/annachakra/tree/main/ml",
}
f = ROOT.parent / "frontend" / "public" / "prediction_accuracy.json"
f.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"{f.name}: {len(out['yields'])} crop seasons, {out['n_yield_tests']} harvest and {out['n_price_tests']} price forecasts tested")
