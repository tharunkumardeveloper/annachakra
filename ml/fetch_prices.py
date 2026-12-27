"""
Daily mandi prices for the forecast crops, streamed out of the India Data Portal's Agmarknet files
(ODC-BY). The files are 4.2 GB and 0.8 GB, so nothing is stored whole: each is read in byte ranges and
only the rows for our commodities are kept.

    python ml/fetch_prices.py        -> ml/data/raw/prices/<file>_<part>.csv   (finished parts are skipped)
"""
import re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

OUT = Path(__file__).resolve().parent / "data" / "raw" / "prices"
UA = "Mozilla/5.0 (compatible; research-client)"
BASE = "https://ckandev.indiadataportal.com/dataset/1749d812-35b4-4635-ac29-dd3116ed31b0/resource/"
FILES = {
    "old": BASE + "21ecb9f0-7bf9-42d0-af24-df2e230e4a0a/download/apmc-arrivals-and-prices-old-source.csv",
    "new": BASE + "078fd1ea-dab6-4aca-aed9-3a4b8b2c761d/download/apmc-arrivals-and-prices-new-source.csv",
}
PART = 270_000_000
KEEP = re.compile(rb'"(Paddy[^"]*|Rice|Wheat|Maize|Cotton|Groundnut|Soyabean|Soybean|Bengal Gram[^"]*|Mustard|'
                  rb'Arhar[^"]*|Tur[^"]*|Red Gram[^"]*)"', re.I)


def size(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Range": "bytes=0-99"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return int(r.headers["Content-Range"].split("/")[1])


def part(name, url, i, total):
    """One byte range. A line belongs to the part in which it starts."""
    out = OUT / f"{name}_{i:02d}.csv"
    if out.exists():
        return f"{out.name} cached"
    start, end = i * PART, min((i + 1) * PART, total)
    for attempt in range(4):
        try:
            tmp, pos, buf, first, kept = out.with_suffix(".tmp"), max(start - 1, 0), b"", start > 0, 0
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Range": f"bytes={pos}-{min(end + 4000, total) - 1}"})
            with urllib.request.urlopen(req, timeout=60) as r, open(tmp, "wb") as f:
                at = pos                                   # file offset of buf[0]
                while at < end:
                    chunk = r.read(1 << 20)
                    buf += chunk
                    cut = buf.rfind(b"\n") + 1
                    if not cut:
                        if not chunk:
                            break
                        continue
                    for line in buf[:cut].splitlines(keepends=True):
                        if first:                          # tail of a line owned by the previous part
                            first = False
                        elif at < end and KEEP.search(line):
                            f.write(line); kept += 1
                        at += len(line)
                    buf = buf[cut:]
                    if not chunk:
                        break
            if at < end and at < total:
                raise IOError(f"short read at {at}")
            tmp.rename(out)
            return f"{out.name} {kept} rows"
        except Exception as e:
            err = e
            time.sleep(5 * (attempt + 1))
    return f"{out.name} FAILED {type(err).__name__}: {err}"


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    jobs = []
    for name, url in FILES.items():
        total = size(url)
        jobs += [(name, url, i, total) for i in range((total + PART - 1) // PART)]
    with ThreadPoolExecutor(6) as ex:
        res = list(ex.map(lambda j: (print(part(*j), flush=True)), jobs))
    bad = [j for j in jobs if not (OUT / f"{j[0]}_{j[2]:02d}.csv").exists()]
    print("done" if not bad else f"MISSING {len(bad)} parts")
    sys.exit(1 if bad else 0)
