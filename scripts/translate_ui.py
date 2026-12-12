"""
Generate frontend/src/locales/<lang>.json — the app's UI labels in 10 Indian languages — from the
English source in frontend/src/i18n.js, using the same LLM cascade as the app (api/chat.py).

    python scripts/translate_ui.py            # all languages
    python scripts/translate_ui.py ta-IN      # just one

Short, farmer-friendly words are asked for (what a KVK field officer would say), not literal
dictionary translations. Review the output with a native speaker before a release.
"""
import json, os, re, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
for line in (ROOT / ".env").read_text(encoding="utf-8").splitlines() if (ROOT / ".env").exists() else []:
    line = line.split(" #", 1)[0].strip()
    if line and not line.startswith("#") and "=" in line:
        k, v = line.split("=", 1); os.environ.setdefault(k.strip(), v.strip())
sys.path.insert(0, str(ROOT / "api"))
import chat  # noqa: E402

SRC = (ROOT / "frontend" / "src" / "i18n.js").read_text(encoding="utf-8")
block = SRC[SRC.index("export const EN = {") + len("export const EN = {"): SRC.index("\n}\n", SRC.index("export const EN"))]
EN = dict(re.findall(r"(\w+): '((?:[^'\\]|\\.)*)'", block))
OUT = ROOT / "frontend" / "src" / "locales"          # one file per language, loaded only when chosen
LANGS = {"hi-IN": "Hindi", "ta-IN": "Tamil", "te-IN": "Telugu", "kn-IN": "Kannada", "ml-IN": "Malayalam",
         "mr-IN": "Marathi", "gu-IN": "Gujarati", "bn-IN": "Bengali", "pa-IN": "Punjabi", "od-IN": "Odia"}


# Each language's own script; anything else (besides Latin, digits, punctuation, ₹ and emoji) is a
# model glitch: Korean in Kannada, Arabic in Punjabi, Tamil inside Malayalam all happened.
BLOCK = {"hi-IN": (0x900, 0x97F), "mr-IN": (0x900, 0x97F), "bn-IN": (0x980, 0x9FF), "pa-IN": (0xA00, 0xA7F),
         "gu-IN": (0xA80, 0xAFF), "od-IN": (0xB00, 0xB7F), "ta-IN": (0xB80, 0xBFF), "te-IN": (0xC00, 0xC7F),
         "kn-IN": (0xC80, 0xCFF), "ml-IN": (0xD00, 0xD7F)}
OK_EXTRA = set(range(0x200B, 0x2070)) | {0x20B9, 0x00B0, 0x00D7, 0x2026, 0x00B7, 0x0964, 0x0965}


def wrong_script(code, text):
    lo, hi = BLOCK[code]
    return any(ord(ch) > 0x24F and not (lo <= ord(ch) <= hi) and ord(ch) not in OK_EXTRA
               and not (0x1F000 <= ord(ch) <= 0x1FAFF) and not (0x2190 <= ord(ch) <= 0x27BF) for ch in str(text))


def translate(lang_name, src):
    sys_text = (
        f"You translate the user interface of AnnaChakra, a farming and food app for rural India, into {lang_name}. "
        "Use short, everyday words a village farmer would use and a Krishi Vigyan Kendra officer would say — not "
        "formal or literary language. Keep every label as short as the English (they sit on small buttons). "
        "Keep arrows (→), the ellipsis (…) and the brand names 'AnnaChakra' and 'WhatsApp' unchanged. "
        "'Farm Passport' is a QR record of a harvest; translate it naturally. "
        "Reply ONLY with a JSON object that has exactly the same keys as the input."
    )
    raw, prov = chat._llm(sys_text, [{"role": "user", "content": json.dumps(src, ensure_ascii=False)}],
                          max_tokens=4000, temp=0.2, json_mode=True, timeout=60)
    d = json.loads(raw)
    return {k: str(d[k]).strip() for k in src if isinstance(d.get(k), (str, int)) and str(d[k]).strip()}, prov


if __name__ == "__main__":
    data = {f.stem: json.loads(f.read_text(encoding="utf-8")) for f in OUT.glob("*.json")}
    full = "--all" in sys.argv
    picks = [a for a in sys.argv[1:] if not a.startswith("--")]
    for code, name in LANGS.items():
        if picks and code not in picks:
            continue
        have = {} if full else {k: v for k, v in data.get(code, {}).items() if k in EN and not wrong_script(code, v)}
        todo = [k for k in EN if k not in have]            # new, missing or wrong-script labels
        for rnd in range(3):                               # a glitchy answer is dropped and asked again
            keys = [k for k in EN if k not in have]
            for i in range(0, len(keys), 40):              # small batches stay within the output limit
                chunk = {k: EN[k] for k in keys[i:i + 40]}
                for attempt in range(3):
                    try:
                        d, prov = translate(name, chunk)
                        have.update({k: v for k, v in d.items() if not wrong_script(code, v)})
                        break
                    except Exception as e:
                        print(f"{code}: retry ({type(e).__name__})")
                        time.sleep(3)
            if all(k in have for k in EN):
                break
        data[code] = have
        print(f"{code}: {len(have)}/{len(EN)} labels ({len(todo)} new or fixed)")
        OUT.mkdir(exist_ok=True)
        (OUT / f"{code}.json").write_text(json.dumps(have, ensure_ascii=False, indent=1), encoding="utf-8")
