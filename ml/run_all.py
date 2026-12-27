"""One command from downloaded files to shipped forecasts: python ml/run_all.py  (add --fetch to download first)."""
import subprocess, sys
from pathlib import Path
here = Path(__file__).resolve().parent
steps = (["fetch_yields.py", "fetch_prices.py", "fetch_weather.py", "hq.py", "fetch_weather.py"] if "--fetch" in sys.argv else []) + \
        ["build_dataset.py", "train_yield.py", "train_price.py", "export.py", "evaluate.py"]
for s in steps:
    print(f"\n== {s}", flush=True)
    subprocess.run([sys.executable, str(here / s)], check=True)
