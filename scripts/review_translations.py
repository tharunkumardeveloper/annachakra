"""
Second pass over machine translations: a reviewer model sees the English and the current translation side
by side and returns fixes only where the meaning is wrong or a farmer would not use the word (for example
"borer" translated as "kite", or "spraying" as "irrigation"). Crop and disease names must be the terms
used by Indian agriculture departments and KVKs.

usage: python scripts/review_translations.py [prefix ...]      (default: the labels added recently)
Writes the fixes into frontend/src/locales/*.json and prints every change, so a person can check them.
"""
import json, os, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
for line in (ROOT / ".env").read_text(encoding="utf-8").splitlines():
    line = line.split(" #", 1)[0].strip()
    if line and not line.startswith("#") and "=" in line:
        k, v = line.split("=", 1); os.environ.setdefault(k.strip(), v.strip())
sys.path.insert(0, str(ROOT / "api"))
import chat  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8")
LOC = ROOT / "frontend" / "src" / "locales"
LANGS = {"hi-IN": "Hindi", "ta-IN": "Tamil", "te-IN": "Telugu", "kn-IN": "Kannada", "ml-IN": "Malayalam",
         "mr-IN": "Marathi", "gu-IN": "Gujarati", "bn-IN": "Bengali", "pa-IN": "Punjabi", "od-IN": "Odia"}
PREFIXES = sys.argv[1:] or ["dz_", "near_", "nt_", "wa_", "fs_", "ft_", "fw_", "share_", "rem_", "wel_", "tab_", "ph_", "bt_reg", "lim_r_groq"]


def english():
    src = (ROOT / "frontend" / "src" / "i18n.js").read_text(encoding="utf-8")
    return {k: v.replace("\\'", "'") for k, v in re.findall(r"\b([a-z][a-z0-9_]*): '((?:[^'\\]|\\.)*)'", src)}


def review(lang, pairs):
    sys_text = (
        f"You review {lang} translations in a farming app used by small farmers in India. For each key you get "
        f"[English, current {lang}]. Return ONLY a JSON object of the keys whose {lang} text is WRONG: wrong meaning, "
        "a word farmers would not understand, a literal word-for-word disease name, or the wrong script. "
        "Crop disease and pest names must be the common terms used by Indian agriculture departments, KVKs and "
        "farmers (an English loan word in local script is fine when that is what farmers say). Keep every {placeholder} "
        "exactly, keep numbers as digits, keep it short. Do not return keys that are already fine. Value = corrected text.")
    raw, _ = chat._llm(sys_text, [{"role": "user", "content": json.dumps(pairs, ensure_ascii=False)}],
                       max_tokens=3000, temp=0.1, json_mode=True, timeout=45)
    out = chat._parse_json(raw)
    return {k: v for k, v in out.items() if k in pairs and isinstance(v, str) and v.strip()
            and set(re.findall(r"\{\w+\}", v)) == set(re.findall(r"\{\w+\}", pairs[k][0]))}


def main():
    en = english()
    keys = [k for k in en if any(k.startswith(p) for p in PREFIXES)]
    print(f"{len(keys)} labels to review in {len(LANGS)} languages")
    total = 0
    for code, lang in LANGS.items():
        path = LOC / f"{code}.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        fixes = {}
        for i in range(0, len(keys), 45):
            pairs = {k: [en[k], data.get(k, "")] for k in keys[i:i + 45] if data.get(k)}
            for attempt in range(2):
                try:
                    fixes.update(review(lang, pairs)); break
                except Exception as e:
                    print(f"  {code} batch {i}: {type(e).__name__}, retrying")
        for k, v in fixes.items():
            print(f"{code} {k}: {data.get(k)}  ->  {v}")
            data[k] = v
        total += len(fixes)
        path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"done: {total} fixes")


if __name__ == "__main__":
    main()
