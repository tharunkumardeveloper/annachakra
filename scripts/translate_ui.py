"""
Generate frontend/src/i18n.json — the app's UI labels in 10 Indian languages — from the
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
OUT = ROOT / "frontend" / "src" / "i18n.json"
LANGS = {"hi-IN": "Hindi", "ta-IN": "Tamil", "te-IN": "Telugu", "kn-IN": "Kannada", "ml-IN": "Malayalam",
         "mr-IN": "Marathi", "gu-IN": "Gujarati", "bn-IN": "Bengali", "pa-IN": "Punjabi", "od-IN": "Odia"}


def translate(lang_name):
    sys_text = (
        f"You translate the user interface of AnnaChakra, a farming and food app for rural India, into {lang_name}. "
        "Use short, everyday words a village farmer would use and a Krishi Vigyan Kendra officer would say — not "
        "formal or literary language. Keep every label as short as the English (they sit on small buttons). "
        "Keep arrows (→), the ellipsis (…) and the brand names 'AnnaChakra' and 'WhatsApp' unchanged. "
        "'Farm Passport' is a QR record of a harvest; translate it naturally. "
        "Reply ONLY with a JSON object that has exactly the same keys as the input."
    )
    raw, prov = chat._llm(sys_text, [{"role": "user", "content": json.dumps(EN, ensure_ascii=False)}],
                          max_tokens=4000, temp=0.2, json_mode=True, timeout=60)
    d = json.loads(raw)
    return {k: str(d[k]).strip() for k in EN if isinstance(d.get(k), (str, int)) and str(d[k]).strip()}, prov


if __name__ == "__main__":
    data = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    for code, name in LANGS.items():
        if len(sys.argv) > 1 and code not in sys.argv[1:]:
            continue
        for attempt in range(3):
            try:
                d, prov = translate(name)
                data[code] = d
                print(f"{code}: {len(d)}/{len(EN)} labels via {prov}")
                break
            except Exception as e:
                print(f"{code}: retry ({type(e).__name__})")
                time.sleep(3)
        OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
