"""District yields, irrigated area and farm costs from the India Data Portal (ODC-BY). Files already there are kept."""
import urllib.request
from pathlib import Path
RAW = Path(__file__).resolve().parent / "data" / "raw"
B = "https://ckandev.indiadataportal.com/dataset/"
FILES = {
    "apy_des.csv": "f2bbc28c-6c7c-462b-9064-ea4c4213d466/resource/f980409d-49a2-42ae-9eb0-182365005c04/download/crop-wise-area-production-yield.csv",
    "apy_upag.csv": "f2bbc28c-6c7c-462b-9064-ea4c4213d466/resource/6f70d961-3a4f-4caa-b08f-f72f708791e1/download/cropwise-area-production-yield-upag.csv",
    "cost.csv": "41388795-3e3d-4c7e-82dc-d36335ad18b9/resource/be22e37e-acfc-43a9-859c-d4a066489a69/download/cost-of-cultivation.csv",
    "irrigated.csv": "8742251a-5ca1-483d-936a-f68306663cc9/resource/0fb99c18-a1f7-46f0-b40d-ddffca021319/download/crop-wise-irrigated-area.csv",
}
RAW.mkdir(parents=True, exist_ok=True)
for name, path in FILES.items():
    if not (RAW / name).exists():
        req = urllib.request.Request(B + path, headers={"User-Agent": "Mozilla/5.0 (compatible; research-client)"})
        with urllib.request.urlopen(req, timeout=120) as r:
            (RAW / name).write_bytes(r.read())
    print(name, (RAW / name).stat().st_size // 1024, "kB")
