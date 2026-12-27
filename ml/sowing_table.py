"""
Which sowing week does best? AquaCrop-OSPy (FAO crop-water model) run offline over 20 past years for a few districts.

    python -m venv ml/.venv-aqua && ml/.venv-aqua/Scripts/pip install aquacrop==3.1.2
    ml/.venv-aqua/Scripts/python ml/sowing_table.py        -> api/_model/predict/sowing.json

AquaCrop's crops are not tuned to local varieties and the soil is assumed, so only the difference from the best
week is kept, never a yield. A table ships only if it repeats what field agronomy already knows (see CHECKS).
"""
import json, os, sys, warnings
os.environ["DEVELOPMENT"] = "True"          # pure Python: no compiler needed
warnings.filterwarnings("ignore")
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
import pandas as pd
ROOT = Path(__file__).resolve().parent
sys.path[:0] = [str(ROOT), str(ROOT.parent / "api")]
from _lib import predict_core as core   # noqa: E402

OUT = ROOT.parent / "api" / "_model" / "predict" / "sowing.json"
Y0, Y1 = 2004, 2024
PLACES = [("Ludhiana", "Punjab"), ("Bulandshahr", "Uttar Pradesh"), ("Nalanda", "Bihar"), ("Nagpur", "Maharashtra")]
CROPS = {"wheat": ("WheatGDD", ["10/15", "10/22", "10/29", "11/05", "11/12", "11/19", "11/26", "12/03", "12/10", "12/17", "12/24"], "Loam"),
         "maize": ("MaizeGDD", ["06/04", "06/11", "06/18", "06/25", "07/02", "07/09", "07/16", "07/23"], "Loam")}


def weather(lat, lon):
    import fetch_weather as W
    d = pd.DataFrame(W.daily(W.cell(lat, lon)))
    d.columns = ["Date", "Precipitation", "MaxTemp", "MinTemp"]
    d["ReferenceET"] = [max(0.1, core.et0(a, b, lat, t.dayofyear)) for a, b, t in zip(d.MaxTemp, d.MinTemp, d.Date)]
    return d[["MinTemp", "MaxTemp", "Precipitation", "ReferenceET", "Date"]]


def run(job):
    name, wx, crop, day, water = job
    from aquacrop import AquaCropModel, Crop, InitialWaterContent, IrrigationManagement, Soil
    acn, _, soil = CROPS[crop]
    m = AquaCropModel(f"{Y0}/{day}", f"{Y1}/05/30", wx, Soil(soil), Crop(acn, planting_date=day), InitialWaterContent(value=["FC"]),
                      irrigation_management=IrrigationManagement(irrigation_method=1, SMT=[60] * 4) if water == "irrigated" else IrrigationManagement(irrigation_method=0))
    m.run_model(till_termination=True)
    r = m.get_simulation_results()
    return name, crop, water, day, float(r["Dry yield (tonne/ha)"].mean()), float(r["Seasonal irrigation (mm)"].mean()), len(r)


if __name__ == "__main__":
    D = json.load(open(ROOT.parent / "api" / "_model" / "predict" / "districts.json", encoding="utf-8"))
    ids = {(d["name"], d["state"]): d for d in D}
    jobs = [(p, weather(ids[p]["lat"], ids[p]["lon"]), c, day, w) for p in PLACES for c in CROPS for day in CROPS[c][1] for w in ("irrigated", "rainfed")]
    if "--quick" in sys.argv:
        jobs = jobs[:2]
    with ProcessPoolExecutor(6) as ex:
        res = list(ex.map(run, jobs))
    t = pd.DataFrame(res, columns=["place", "crop", "water", "day", "y", "irr", "n"])
    t["rel"] = t.y / t.groupby(["place", "crop", "water"]).y.transform("max") * 100
    t.to_pickle(ROOT / "data" / "cache" / "sowing.pkl")
    pd.set_option("display.width", 220)
    print(t.pivot_table(index=["crop", "water", "place"], columns="day", values="rel").round(0).to_string())
    print(t.groupby(["crop", "water", "place"])[["y", "irr", "n"]].mean().round(1).to_string())
