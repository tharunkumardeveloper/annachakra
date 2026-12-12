"""
Give each sample photo its names and chips in every app language, so a judge who switches to Hindi
sees "अगेती झुलसा" rather than "Early blight" on a saved result.

usage: python scripts/localize_samples.py            (writes frontend/public/samples/index.json in place)

One text-model call per language, covering all samples. Only the short display fields are
translated; the English result stays the source of truth.
"""
import json, os, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
for line in (ROOT / ".env").read_text(encoding="utf-8").splitlines() if (ROOT / ".env").exists() else []:
    line = line.split(" #", 1)[0].strip()
    if line and not line.startswith("#") and "=" in line:
        k, v = line.split("=", 1); os.environ.setdefault(k.strip(), v.strip())
sys.path.insert(0, str(ROOT / "api"))
import chat  # noqa: E402

IDX = ROOT / "frontend" / "public" / "samples" / "index.json"
LANGS = {"hi-IN": "Hindi", "ta-IN": "Tamil", "te-IN": "Telugu", "kn-IN": "Kannada", "ml-IN": "Malayalam",
         "mr-IN": "Marathi", "gu-IN": "Gujarati", "bn-IN": "Bengali", "pa-IN": "Punjabi", "od-IN": "Odia"}
LIST_FIELDS = ("signs", "defects", "spoilage_signs")
TEXT_FIELDS = ("cause", "variety")


def source(s):
    c = s["cls"]
    out = {"name": c.get("issue") if c.get("mode") == "crop" else c.get("item")}
    if c.get("crop"):
        out["crop"] = c["crop"]
    for f in LIST_FIELDS:
        if c.get(f):
            out[f] = c[f]
    for f in TEXT_FIELDS:
        if c.get(f):
            out[f] = c[f]
    if (c.get("verify") or {}).get("other"):
        out["other"] = c["verify"]["other"]
    return out


def translate(lang_name, src):
    sys_text = (
        f"Translate these short farm-app labels into {lang_name}, in the plain everyday words a village farmer "
        "uses (a disease or crop name as farmers say it locally, not a literal or scientific translation; keep "
        "a Latin pathogen name as it is). Keep the same JSON shape: the same top-level ids, the same keys and "
        "the same number of list items. Reply ONLY with the JSON object."
    )
    raw, _ = chat._llm(sys_text, [{"role": "user", "content": json.dumps(src, ensure_ascii=False)}],
                       max_tokens=3000, temp=0.2, json_mode=True, timeout=60)
    return json.loads(raw)


def shape(c_en, d):
    """Map a translated block back onto the cls field names; drop anything malformed."""
    out = {}
    if isinstance(d.get("name"), str) and d["name"].strip():
        out["name_local"] = d["name"].strip()[:60]
    if isinstance(d.get("crop"), str) and d["crop"].strip():
        out["crop_local"] = d["crop"].strip()[:30]
    for f in LIST_FIELDS:
        v = d.get(f)
        if isinstance(v, list) and c_en.get(f) and len(v) == len(c_en[f]) and all(isinstance(x, str) for x in v):
            out[f] = [x.strip() for x in v]
    for f in TEXT_FIELDS + ("other",):
        if isinstance(d.get(f), str) and d[f].strip():
            out[f] = d[f].strip()
    return out


if __name__ == "__main__":
    data = json.loads(IDX.read_text(encoding="utf-8"))
    src = {s["id"]: source(s) for s in data}
    for code, name in LANGS.items():
        for attempt in range(3):
            try:
                got = translate(name, src)
                break
            except Exception as e:
                print(f"{code}: retry ({type(e).__name__})", flush=True)
                time.sleep(20)
        else:
            print(f"{code}: failed, left in English", flush=True)
            continue
        n = 0
        for s in data:
            loc = shape(s["cls"], got.get(s["id"]) or {})
            if loc:
                s.setdefault("local", {})[code] = loc
                n += 1
        print(f"{code}: {n}/{len(data)} samples", flush=True)
        time.sleep(8)                         # stay under the free per-minute token limit
    IDX.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("wrote", IDX, round(IDX.stat().st_size / 1024, 1), "KB")
