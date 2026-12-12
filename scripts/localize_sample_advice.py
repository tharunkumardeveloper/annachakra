"""
Store each sample's advice in every app language, so a sample opened in Hindi shows Hindi advice
instantly and offline, instead of asking the AI each time (and falling back to English when it can't).

usage: python scripts/localize_sample_advice.py            (fills only missing languages)
       python scripts/localize_sample_advice.py --force    (redo every language)

One text-model call per sample per language. Numbers stay digits on screen; product names stay in
English letters; the remedy cards come from the same table the server uses, already translated.
"""
import json, os, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
for line in (ROOT / ".env").read_text(encoding="utf-8").splitlines() if (ROOT / ".env").exists() else []:
    line = line.split(" #", 1)[0].strip()
    if line and not line.startswith("#") and "=" in line:
        k, v = line.split("=", 1); os.environ.setdefault(k.strip(), v.strip())
sys.path.insert(0, str(ROOT / "api"))
import chat  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8")
IDX = ROOT / "frontend" / "public" / "samples" / "index.json"
LANGS = {"hi-IN": "Hindi", "ta-IN": "Tamil", "te-IN": "Telugu", "kn-IN": "Kannada", "ml-IN": "Malayalam",
         "mr-IN": "Marathi", "gu-IN": "Gujarati", "bn-IN": "Bengali", "pa-IN": "Punjabi", "od-IN": "Odia"}
TEXT = ("summary", "check_first", "act_or_watch", "why", "call_if", "recheck", "hazard_note", "route_reason", "storage", "speech")
LISTS = ("steps", "dont", "prevention", "value_ideas", "uses", "follow_ups")


def source(ana):
    src = {k: ana[k] for k in TEXT if isinstance(ana.get(k), str) and ana[k].strip()}
    src.update({k: ana[k] for k in LISTS if isinstance(ana.get(k), list) and ana[k]})
    if (ana.get("chemical") or {}).get("note"):
        src["chemical_note"] = ana["chemical"]["note"]
    return src


def translate(src, code):
    lang = LANGS[code]
    style = chat.LANG_STYLE.get(code, ("", ""))[1]
    sys_text = (
        f"Translate the JSON values from English into {lang} for small farmers and families. {style}\n"
        "Rules: keep every key and the same number of list items; translate meaning, not word by word; "
        "keep numbers as digits everywhere except the 'speech' value, where numbers are written as words; "
        "keep pesticide and product names (like Azoxystrobin 23% SC) in English letters; keep 1800-180-1551; "
        "never add a greeting. Reply ONLY with the translated JSON.")
    raw, _ = chat._llm(sys_text, [{"role": "user", "content": json.dumps(src, ensure_ascii=False)}],
                       max_tokens=3500, temp=0.2, json_mode=True, timeout=40)
    out = chat._parse_json(raw)
    for k, v in src.items():           # shape check: never store a half answer
        if k not in out or type(out[k]) is not type(v) or (isinstance(v, list) and len(out[k]) != len(v)):
            raise ValueError(f"{code}: bad '{k}'")
    return out


def main():
    force = "--force" in sys.argv
    data = json.loads(IDX.read_text(encoding="utf-8"))
    jobs = [(s, code) for s in data if s.get("ana") for code in LANGS if force or code not in (s.get("ana_local") or {})]
    print(f"{len(jobs)} translations to do")

    def run(job):
        s, code = job
        for attempt in range(3):
            try:
                t = translate(source(s["ana"]), code)
                a = {k: v for k, v in t.items() if k != "chemical_note"}
                if s["mode"] == "crop":
                    loc = {**s["cls"], **((s.get("local") or {}).get(code) or {})}
                    a["treat"] = chat._treat_items(loc, code)
                    if s["ana"].get("chemical"):
                        a["chemical_note"] = t.get("chemical_note", "")
                return s["id"], code, a
            except Exception as e:
                print(f"  {s['id']} {code}: {type(e).__name__} {str(e)[:80]}, retry {attempt + 1}")
                time.sleep(4 * (attempt + 1))
        return s["id"], code, None

    with ThreadPoolExecutor(max_workers=3) as ex:
        for sid, code, a in ex.map(run, jobs):
            if a:
                s = next(x for x in data if x["id"] == sid)
                s.setdefault("ana_local", {})[code] = a
                print(f"ok {sid} {code}")
    IDX.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    missing = [(s["id"], c) for s in data if s.get("ana") for c in LANGS if c not in (s.get("ana_local") or {})]
    print("missing:", missing or "none")


if __name__ == "__main__":
    main()
