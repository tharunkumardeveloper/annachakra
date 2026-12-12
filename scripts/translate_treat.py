"""
Translate the treatment cards (api/_lib/treat.py ITEMS: name, what, use, dose) into every app language,
once, into api/_lib/treat_i18n.json. The server then answers in the farmer's language at no extra cost.

usage: python scripts/translate_treat.py          (only languages or items that are missing)
       python scripts/translate_treat.py --all    (redo everything)
Doses, numbers and units must survive unchanged; product names (Trichoderma, NSKE, Bt) stay as they are.
"""
import json, os, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
for line in (ROOT / ".env").read_text(encoding="utf-8").splitlines() if (ROOT / ".env").exists() else []:
    line = line.split(" #", 1)[0].strip()
    if line and not line.startswith("#") and "=" in line:
        k, v = line.split("=", 1); os.environ.setdefault(k.strip(), v.strip())
sys.path.insert(0, str(ROOT / "api"))
import chat  # noqa: E402
from _lib.treat import ITEMS  # noqa: E402

OUT = ROOT / "api" / "_lib" / "treat_i18n.json"
LANGS = {"hi-IN": "Hindi", "ta-IN": "Tamil", "te-IN": "Telugu", "kn-IN": "Kannada", "ml-IN": "Malayalam",
         "mr-IN": "Marathi", "gu-IN": "Gujarati", "bn-IN": "Bengali", "pa-IN": "Punjabi", "od-IN": "Odia"}
FIELDS = ("name", "what", "use", "dose")
NUM = re.compile(r"\d+(?:[.,]\d+)?")
# Doses keep 0-9 digits in every language (Marathi/Bengali/Gujarati/Odia/Punjabi/Tamil... digits → ASCII)
DIGITS = {}
for zero in (0x0966, 0x09E6, 0x0A66, 0x0AE6, 0x0B66, 0x0BE6, 0x0C66, 0x0CE6, 0x0D66):
    for i in range(10): DIGITS[zero + i] = str(i)
ascii_digits = lambda t: t.translate(DIGITS)


def ask(lang, items):
    src = {k: {f: v[f] for f in FIELDS} for k, v in items.items()}
    sys_text = (f"Translate these farm treatment cards into simple, everyday {lang} that a farmer speaks, in {lang} script. "
                "Keep every number, unit (g, kg, ml, L, °C, %, acre, ha) and product name (Trichoderma, Pseudomonas, NSKE, Bt, "
                "HaNPV, Beauveria, Azadirachtin, Ampelomyces, Bacillus subtilis, Trichogramma, Chrysoperla, FYM) exactly as written. "
                "Return JSON with the same keys and fields, nothing else.")
    raw, _ = chat._llm(sys_text, [{"role": "user", "content": json.dumps(src, ensure_ascii=False)}], max_tokens=6000, temp=0.2, json_mode=True, timeout=90)
    out = json.loads(raw)
    if isinstance(out, dict) and len(out) == 1 and isinstance(next(iter(out.values())), dict) and next(iter(out)) not in src:
        out = next(iter(out.values()))          # {"cards": {...}} → {...}
    if isinstance(out, list):                   # [{"id": ..., ...}] → {id: {...}}
        out = {x.get("id"): x for x in out if isinstance(x, dict)}
    if not isinstance(out, dict):
        return {}
    good = {}
    for k, v in out.items():
        if k not in src or not isinstance(v, dict): continue
        if not all(isinstance(v.get(f), str) and v[f].strip() for f in FIELDS): continue
        v = {f: ascii_digits(v[f]).strip() for f in FIELDS}
        if sorted(NUM.findall(v["dose"])) == sorted(NUM.findall(src[k]["dose"])):
            good[k] = v
    return good


def main():
    data = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() and "--all" not in sys.argv else {}
    for code, lang in LANGS.items():
        have = data.setdefault(code, {})
        for attempt in range(3):
            todo = {k: v for k, v in ITEMS.items() if k not in have}
            if not todo: break
            keys = list(todo)
            for i in range(0, len(keys), 9):     # small batches: long replies get cut off
                try:
                    have.update(ask(lang, {k: todo[k] for k in keys[i:i + 9]}))
                except Exception as e:
                    print(code, "retry", type(e).__name__)
        print(f"{code}: {len(have)}/{len(ITEMS)}")
        OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
