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
PLACES = [("Ludhiana", "Punjab"), ("Karnal", "Haryana"), ("Hisar", "Haryana"), ("Bulandshahr", "Uttar Pradesh"), ("Agra", "Uttar Pradesh")]
CROPS = {"wheat": ("WheatGDD", ["10/15", "10/22", "10/29", "11/05", "11/12", "11/19", "11/26", "12/03", "12/10", "12/17", "12/24"], "Loam")}

# Written before the first run. Irrigated wheat in the north-west: best when sown from late October to mid November,
# clearly worse in late December. If the simulator does not repeat this, nothing is shipped.
# Only irrigated wheat is run: it is the one case we have a check for. First run: Ludhiana and Bulandshahr, both passed.
BEST_WEEKS, LATE, LATE_AT_MOST = ("10/22", "11/19"), "12/24", 90


def weather(lat, lon):
    import fetch_weather as W
    c = W.cell(lat, lon)
    r = pd.read_csv(W.RAW / "power" / f"{c[0]}_{c[1]}.csv")
    r = r[r.YEAR.between(Y0, Y1)].replace(-999, np.nan).interpolate()
    d = pd.DataFrame({"Date": pd.to_datetime(r.YEAR.astype(int).astype(str) + r.DOY.astype(int).astype(str).str.zfill(3), format="%Y%j"),
                      "Precipitation": r.PRECTOTCORR, "MaxTemp": r.T2M_MAX, "MinTemp": r.T2M_MIN}).reset_index(drop=True)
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
    jobs = [(p[0], weather(ids[p]["lat"], ids[p]["lon"]), c, day, w) for p in PLACES for c in CROPS for day in CROPS[c][1] for w in ("irrigated",)]
    with ProcessPoolExecutor(6) as ex:
        res = list(ex.map(run, jobs))
    t = pd.DataFrame(res, columns=["place", "crop", "water", "day", "y", "irr", "n"])
    t["rel"] = t.y / t.groupby(["place", "crop", "water"]).y.transform("max") * 100
    t.to_pickle(ROOT / "data" / "cache" / "sowing.pkl")
    pd.set_option("display.width", 220)
    print(t.pivot_table(index=["crop", "water", "place"], columns="day", values="rel").round(0).to_string())
    print(t.groupby(["crop", "water", "place"])[["y", "irr", "n"]].mean().round(1).to_string())
    tables = {}
    for (place, crop, water), g in t.groupby(["place", "crop", "water"]):
        r = g.set_index("day").rel
        ok = BEST_WEEKS[0] <= r.idxmax() <= BEST_WEEKS[1] and r[LATE] <= LATE_AT_MOST
        print(place, crop, "best week", r.idxmax(), "| late December", round(r[LATE]), "->", "pass" if ok else "FAIL, not shipped")
        if ok:
            pid = next(d["id"] for k, d in ids.items() if k in PLACES and k[0] == place)
            tables[f"{pid}|{crop}|{water}"] = [{"day": x.day.replace("/", "-"), "harvest_pct": round(x.rel), "water_mm": round(x.irr, -1)} for x in g.itertuples()]
    about = {"method": "simulation", "years": [Y0, Y1 - 1], "sources": [{"name": "AquaCrop-OSPy 3.1.2 (FAO AquaCrop)", "url": "https://github.com/aquacropos/aquacrop"},
                                                                         {"name": "NASA POWER", "url": "https://power.larc.nasa.gov/"}]}
    OUT.write_text(json.dumps({"about": about, "tables": tables}, separators=(",", ":")), encoding="utf-8")
    print(OUT.name, len(tables), "tables")
