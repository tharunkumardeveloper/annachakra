"""
District coordinates, then daily weather for every grid cell they fall in.

Weather: NASA POWER daily (MERRA-2, 0.5 x 0.625 degrees, free, no key). One call returns 30 years, so all
districts take minutes; the Open-Meteo archive counts such a call as hundreds, and its free daily limit would
be used up by about twenty districts. The app reads the same source at run time, so the model sees the same
kind of numbers it was trained on.

    python ml/fetch_weather.py      cached in ml/data/raw/power/, safe to stop and run again
"""
import csv, json, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlencode
import pandas as pd

ROOT = Path(__file__).resolve().parent
RAW, CACHE = ROOT / "data" / "raw", ROOT / "data" / "cache"
UA = "Mozilla/5.0 (compatible; research-client)"
START, END = "19970101", "20261220"
INDIA = (6.0, 38.0, 68.0, 98.0)


def get(url, timeout=60):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=timeout) as r:
        return r.read()


def cell(lat, lon):
    """Centre of the MERRA-2 cell: the same cell always gives the same weather."""
    return round(round(lat / 0.5) * 0.5, 3), round(round(lon / 0.625) * 0.625, 3)


def districts():
    out = CACHE / "districts.csv"
    if out.exists():
        return pd.read_csv(out)
    d = pd.concat([pd.read_csv(RAW / "apy_des.csv", usecols=["state_name", "district_name", "district_code", "year"]),
                   pd.read_csv(RAW / "apy_upag.csv", usecols=["state_name", "district_name", "district_code", "year"])])
    d = d.dropna(subset=["district_code"]).sort_values("year").drop_duplicates("district_code", keep="last").drop(columns="year")
    # markets carry coordinates and the same LGD district code: the median market is a good centre
    pts = {}
    for f in sorted((RAW / "prices").glob("old_*.csv")):
        for r in csv.reader(open(f, encoding="utf-8", errors="ignore")):
            try:
                la, lo = float(r[8]), float(r[9])
            except (ValueError, IndexError):
                continue
            if INDIA[0] < la < INDIA[1] and INDIA[2] < lo < INDIA[3]:
                pts.setdefault(r[5], {})[r[7]] = (la, lo)
    med = {k: (pd.Series([p[0] for p in v.values()]).median(), pd.Series([p[1] for p in v.values()]).median()) for k, v in pts.items()}

    def geo(row):
        code = str(int(row.district_code))
        if code in med:
            return (*med[code], "markets")
        try:
            q = urlencode({"name": row.district_name, "count": 10, "countryCode": "IN"})
            res = json.loads(get("https://geocoding-api.open-meteo.com/v1/search?" + q, 20)).get("results") or []
            hit = next((x for x in res if str(x.get("admin1", "")).lower() == row.state_name.lower()), None)
            return (hit["latitude"], hit["longitude"], "geocoder") if hit else (None, None, "")
        except Exception:
            return (None, None, "error")
    with ThreadPoolExecutor(5) as ex:
        d[["lat", "lon", "src"]] = list(ex.map(geo, d.itertuples()))
    d.to_csv(out, index=False)
    return d


def fetch(c):
    f = RAW / "power" / f"{c[0]}_{c[1]}.csv"
    if f.exists():
        return True
    q = urlencode({"parameters": "PRECTOTCORR,T2M_MAX,T2M_MIN", "community": "AG", "latitude": c[0], "longitude": c[1],
                   "start": START, "end": END, "format": "CSV"})
    for a in range(4):
        try:
            t = get("https://power.larc.nasa.gov/api/temporal/daily/point?" + q).decode()
            t = t[t.index("YEAR,DOY"):]
            if t.count("\n") < 10000:
                raise ValueError("short")
            f.write_text(t)
            return True
        except Exception as e:
            time.sleep(4 * (a + 1))
    print("failed", c, flush=True)
    return False


if __name__ == "__main__":
    CACHE.mkdir(exist_ok=True); (RAW / "power").mkdir(parents=True, exist_ok=True)
    d = districts()
    print(d.groupby("src", dropna=False).size().to_dict(), "of", len(d), "districts")
    print("no coordinates:", d[d.lat.isna()].district_name.tolist())
    cells = sorted({cell(a, b) for a, b in zip(d.lat, d.lon) if a == a})
    print(len(cells), "weather cells", flush=True)
    with ThreadPoolExecutor(5) as ex:
        ok = list(ex.map(fetch, cells))
    print("weather done" if all(ok) else f"MISSING {ok.count(False)}")
    sys.exit(0 if all(ok) else 1)
